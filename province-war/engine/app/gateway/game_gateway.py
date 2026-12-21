"""
Game Gateway - WebSocket server phân phối sự kiện từ War Engine đến Unity và Admin.

Tại sao cần file này?
- Tách biệt Engine (nghiệp vụ) và client (hiển thị)
- Quản lý authentication và authorization
- Phân phối sự kiện hiệu quả qua WebSocket
- Hỗ trợ nhiều client kết nối đồng thời

Cách hoạt động:
1. Subscribe Redis Pub/Sub channels
2. Accept WebSocket connections từ Unity và Admin
3. Filter events theo quyền hạn
4. Broadcast events đến clients phù hợp
"""

import asyncio
import json
import logging
import os
from typing import Dict, Set, Optional, Any
from dataclasses import dataclass, field
from enum import Enum
import websockets
import redis.asyncio as aioredis

logger = logging.getLogger(__name__)


class ClientRole(Enum):
    """Vai trò của client kết nối."""
    UNITY = "unity"      # Unity renderer - nhận tất cả events
    ADMIN = "admin"      # Admin dashboard - nhận tất cả events
    VIEWER = "viewer"    # Viewer app - nhận limited events (Phase 2)


@dataclass
class ConnectedClient:
    """Thông tin một client đang kết nối."""
    websocket: Any
    session_id: str
    role: ClientRole
    client_id: str
    connected_at: float


class GameGateway:
    """
    WebSocket Gateway cho Province War.
    
    Responsibilities:
    - Quản lý WebSocket connections
    - Subscribe Redis channels
    - Forward events từ Redis đến WebSocket clients
    - Authentication (đơn giản cho MVP, JWT cho production)
    """
    
    def __init__(self, redis_url: str, host: str = "0.0.0.0", port: int = 8765,
                 auth_token: Optional[str] = None):
        self.redis_url = redis_url
        self.host = host
        self.port = port
        # Token dùng chung cho client (lấy từ env nếu không truyền).
        # Nếu None/rong -> chế độ dev, chấp nhận tất cả (ghi cảnh báo).
        self.auth_token = auth_token or os.getenv("GW_AUTH_TOKEN") or None
        
        # Redis connection
        self.redis: Optional[aioredis.Redis] = None
        self.pubsub: Optional[aioredis.client.PubSub] = None
        
        # Connected clients: session_id -> set of ConnectedClient
        self.clients: Dict[str, Dict[str, ConnectedClient]] = {}
        
        # Server state
        self._running = False
        self._server = None
    
    async def start(self):
        """Khởi động Gateway."""
        logger.info(f"🚀 Khởi động Game Gateway trên {self.host}:{self.port}")
        
        # Kết nối Redis
        self.redis = aioredis.from_url(self.redis_url, decode_responses=True)
        self.pubsub = self.redis.pubsub()
        
        # Subscribe tất cả channels liên quan đến Province War
        # Pattern: pw:*:events (sẽ filter trong handler)
        await self.pubsub.psubscribe("pw:*:gateway")
        logger.info("✓ Đã subscribe Redis Pub/Sub channels")
        
        # Khởi động WebSocket server
        self._running = True
        self._server = await websockets.serve(
            self._handle_client,
            self.host,
            self.port,
            ping_interval=20,
            ping_timeout=10,
            max_size=10 * 1024 * 1024,  # 10MB max message size
        )
        logger.info(f"✓ WebSocket server đang lắng nghe tại ws://{self.host}:{self.port}")
        
        # Chạy song song: Redis listener + WebSocket server
        await asyncio.gather(
            self._redis_listener(),
            self._server.wait_closed()
        )
    
    async def stop(self):
        """Dừng Gateway."""
        logger.info("🛑 Đang dừng Game Gateway...")
        self._running = False
        
        # Đóng tất cả client connections
        for session_clients in self.clients.values():
            for client in session_clients.values():  # ← THÊM .values()
                try:
                    await client.websocket.close(1001, "Gateway shutting down")
                except Exception:
                    pass
        self.clients.clear()
        
        # Đóng Redis
        if self.pubsub:
            await self.pubsub.unsubscribe()
            await self.pubsub.close()
        if self.redis:
            await self.redis.close()
        
        # Đóng WebSocket server
        if self._server:
            self._server.close()
            await self._server.wait_closed()
        
        logger.info("✓ Gateway đã dừng")
    
    async def _handle_client(self, websocket, path=None):
        """
        Xử lý một WebSocket connection mới.
        
        Tương thích với cả websockets cũ (2 params) và mới (1 param).
        """
        client_info = None
        try:
            from urllib.parse import urlparse, parse_qs
            
            # === LẤY PATH AN TOÀN (tương thích mọi version) ===
            ws_path = "/"
            
            # Cách 1: Thử lấy từ tham số path (websockets cũ)
            if path is not None:
                ws_path = path
            # Cách 2: Thử websocket.path (deprecated nhưng vẫn hoạt động)
            elif hasattr(websocket, 'path'):
                try:
                    ws_path = websocket.path
                except Exception:
                    pass
            # Cách 3: Thử websocket.request (websockets mới)
            elif hasattr(websocket, 'request') and websocket.request is not None:
                req = websocket.request
                # Request object có .target hoặc .uri, KHÔNG phải .path
                for attr in ('target', 'uri', 'path', 'url'):
                    if hasattr(req, attr):
                        ws_path = getattr(req, attr)
                        break
            
            logger.info(f"📥 Connection nhận được, path: {ws_path}")
            
            # Parse query parameters
            parsed = urlparse(ws_path)
            params = parse_qs(parsed.query)
            
            session_id = params.get("session_id", [None])[0]
            role_str = params.get("role", ["viewer"])[0]
            token = params.get("token", [None])[0]
            
            logger.info(f"📋 Params: session_id={session_id}, role={role_str}")
            
            if not session_id:
                await websocket.close(4000, "Missing session_id")
                return
            
            try:
                role = ClientRole(role_str)
            except ValueError:
                await websocket.close(4001, f"Invalid role: {role_str}")
                return
            
            # Authentication: nếu cấu hình token thì bắt buộc phải khớp
            if self.auth_token and token != self.auth_token:
                logger.warning(f"Từ chối kết nối role={role_str}: token không hợp lệ")
                await websocket.close(4003, "Unauthorized")
                return
            if not self.auth_token:
                logger.warning("GW_AUTH_TOKEN chưa cấu hình - chạy chế độ dev (accept all)")

            client_id = f"{role.value}_{id(websocket)}"
            
            # Tạo client info
            client_info = ConnectedClient(
                websocket=websocket,
                session_id=session_id,
                role=role,
                client_id=client_id,
                connected_at=asyncio.get_event_loop().time()
            )
            
            # Đăng ký client
            if session_id not in self.clients:
                self.clients[session_id] = {}
            self.clients[session_id][client_id] = client_info
            
            logger.info(f"✓ Client kết nối: {client_id} (session={session_id[:8]}..., role={role.value})")
            
            # Gửi welcome message
            welcome_msg = json.dumps({
                "type": "gateway.welcome",
                "session_id": session_id,
                "role": role.value,
                "client_id": client_id,
                "message": "Connected to Province War Gateway"
            })
            await websocket.send(welcome_msg)
            logger.info(f"✓ Đã gửi welcome message đến {client_id}")
            
            # Giữ connection alive, lắng nghe messages từ client
            try:
                async for message in websocket:
                    logger.debug(f"Nhận message từ {client_id}: {str(message)[:100]}")
            except websockets.exceptions.ConnectionClosed:
                logger.info(f"Client {client_id} đóng kết nối")
                
        except Exception as e:
            logger.error(f"❌ LỖI xử lý client: {type(e).__name__}: {e}", exc_info=True)
            # Cố gắng đóng kết nối gracefully
            try:
                await websocket.close(1011, str(e)[:100])
            except Exception:
                pass
                
        finally:
            # Deregister client
            if client_info and client_info.session_id in self.clients:
                self.clients[client_info.session_id].pop(client_info.client_id, None)
                if not self.clients[client_info.session_id]:
                    del self.clients[client_info.session_id]
                logger.info(f"✗ Client rời: {client_info.client_id}")
    
    async def _redis_listener(self):
        """Lắng nghe events từ Redis Pub/Sub và forward đến WebSocket clients."""
        logger.info("🔄 Bắt đầu lắng nghe Redis Pub/Sub...")
        
        try:
            async for message in self.pubsub.listen():
                if not self._running:
                    break
                
                if message["type"] != "pmessage":
                    continue
                
                # Channel format: pw:{session_id}:gateway
                channel = message["channel"]
                if not channel.startswith("pw:") or not channel.endswith(":gateway"):
                    continue
                
                # Extract session_id từ channel
                parts = channel.split(":")
                if len(parts) != 3:
                    continue
                session_id = parts[1]
                
                # Parse event data
                try:
                    event_data = json.loads(message["data"])
                except json.JSONDecodeError:
                    logger.warning(f"Invalid JSON in Redis message: {message['data'][:100]}")
                    continue
                
                # Forward đến tất cả clients của session này
                await self._broadcast_to_session(session_id, event_data)
        
        except asyncio.CancelledError:
            logger.info("Redis listener bị cancel")
        except Exception as e:
            logger.error(f"Lỗi Redis listener: {e}")

    async def _broadcast_to_session(self, session_id: str, event_data: dict):
        """Gửi event đến tất cả clients của một session."""
        if session_id not in self.clients:
            return
        
        message = json.dumps(event_data, ensure_ascii=False)
        allowed_roles = self._get_allowed_roles(event_data.get("type", "unknown"))
        
        disconnected_ids = []
        
        # Dùng list() để copy danh sách keys, tránh lỗi "dictionary changed size during iteration"
        for client_id, client in list(self.clients[session_id].items()):
            if client.role not in allowed_roles:
                continue
            
            try:
                await client.websocket.send(message)
            except Exception:
                disconnected_ids.append(client_id)
        
        # Dọn dẹp disconnected clients
        for cid in disconnected_ids:
            self.clients[session_id].pop(cid, None)
            
        if session_id in self.clients and not self.clients[session_id]:
            del self.clients[session_id]
    
    def _get_allowed_roles(self, event_type: str) -> Set[ClientRole]:
        """Xác định roles nào được nhận event type này."""
        # Tất cả events hiện tại đều gửi cho Unity và Admin
        # Phase 2: thêm VIEWER role cho một số events
        return {ClientRole.UNITY, ClientRole.ADMIN}
    
    def get_stats(self) -> dict:
        """Thống kê hiện tại của Gateway."""
        total_clients = sum(len(clients) for clients in self.clients.values())
        return {
            "total_sessions": len(self.clients),
            "total_clients": total_clients,
            "sessions": {
                sid: {
                    "client_count": len(clients),
                    "roles": [c.role.value for c in clients.values()]  # ← THÊM .values()
                }
                for sid, clients in self.clients.items()
            }
        }


async def main():
    """Entry point cho Game Gateway."""
    import os
    from dotenv import load_dotenv
    load_dotenv()

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
    )

    redis_url = os.getenv("REDIS_URL", "redis://127.0.0.1:6379/0")
    host = os.getenv("GATEWAY_HOST", "0.0.0.0")
    port = int(os.getenv("GATEWAY_PORT", "8765"))

    gateway = GameGateway(redis_url, host, port)
    try:
        await gateway.start()
    except (KeyboardInterrupt, asyncio.CancelledError):
        logger.info("Nhận tín hiệu dừng, đang tắt gateway...")
    finally:
        await gateway.stop()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        # asyncio.run luôn re-raise KeyboardInterrupt sau khi hủy task;
        # chặn ở lớp ngoài cùng để kết thúc sạch, đóng đúng close frame.
        print("\n🛑 Gateway đã tắt an toàn.")