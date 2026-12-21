"""
Redis Repository - Quản lý kết nối và thao tác Redis.

Theo đặc tả mục 8.3, các key Redis:
- pw:{sid}:events    - Stream sự kiện
- pw:{sid}:state     - Hash trạng thái nóng
- pw:{sid}:snapshot  - String snapshot JSON
- pw:{sid}:viewers   - Hash quê quán và phe
- pw:{sid}:seen      - Set event_id đã xử lý
- pw:{sid}:cmd:{id}  - String dấu hiệu lệnh đã xử lý

Tại sao cần class này?
- Tập trung tất cả thao tác Redis vào một chỗ
- Dễ dàng mock khi test
- Quản lý connection lifecycle
"""

import json
from typing import Optional, Dict, List, Any, Set
from redis.asyncio import Redis


class RedisRepository:
    """Repository cho các thao tác Redis của War Engine."""
    
    def __init__(self, redis_url: str):
        """
        Khởi tạo Redis repository.
        
        Args:
            redis_url: URL kết nối Redis, ví dụ redis://localhost:6379/0
        """
        self.redis: Redis = Redis.from_url(
            redis_url,
            decode_responses=True,  # Tự động decode bytes sang str
            max_connections=10
        )
    
    async def connect(self) -> None:
        """Kiểm tra kết nối Redis."""
        await self.redis.ping()
    
    async def close(self) -> None:
        """Đóng kết nối."""
        await self.redis.aclose()
    
    # ============================================================
    # EVENT STREAM (pw:{sid}:events)
    # ============================================================
    
    async def publish_event(self, session_id: str, event: Dict[str, Any]) -> str:
        """
        Ghi sự kiện vào stream.
        
        Args:
            session_id: ID của live session
            event: Dữ liệu sự kiện
        
        Returns:
            Stream entry ID
        """
        key = f"pw:{session_id}:events"
        
        # Redis Stream yêu cầu giá trị là string
        # Chuyển dict thành JSON string
        entry_id = await self.redis.xadd(
            key,
            {'data': json.dumps(event, ensure_ascii=False)},
            maxlen=10000,  # Giới hạn stream 10k entries
            approximate=True
        )
        return entry_id
    
    async def read_events(
        self, 
        session_id: str, 
        last_id: str = '0-0',
        count: Optional[int] = None,
        block_ms: int = 0
    ) -> List[Dict[str, Any]]:
        """
        Đọc sự kiện từ stream kể từ last_id.
        
        Args:
            session_id: ID của live session
            last_id: ID của sự kiện cuối đã đọc ('0-0' để đọc từ đầu)
            count: Số lượng tối đa (None = không giới hạn)
            block_ms: Thời gian chờ nếu không có sự kiện mới
        
        Returns:
            Danh sách sự kiện, mỗi phần tử có 'id' và 'data'
        """
        key = f"pw:{session_id}:events"
        
        # XREAD trả về [(stream_key, [(entry_id, {fields}), ...])]
        result = await self.redis.xread(
            {key: last_id},
            count=count,
            block=block_ms
        )
        
        events = []
        for stream_key, entries in result:
            for entry_id, fields in entries:
                data = json.loads(fields['data'])
                events.append({
                    'id': entry_id,
                    'data': data
                })
        
        return events
    
    async def get_stream_length(self, session_id: str) -> int:
        """Lấy số lượng sự kiện trong stream."""
        key = f"pw:{session_id}:events"
        return await self.redis.xlen(key)
    
    # ============================================================
    # SEEN SET (pw:{sid}:seen) - Chống trùng lặp
    # ============================================================
    
    async def is_event_seen(self, session_id: str, event_id: str) -> bool:
        """Kiểm tra sự kiện đã được xử lý chưa."""
        key = f"pw:{session_id}:seen"
        return await self.redis.sismember(key, event_id)
    
    async def mark_event_seen(self, session_id: str, event_id: str) -> None:
        """Đánh dấu sự kiện đã xử lý."""
        key = f"pw:{session_id}:seen"
        await self.redis.sadd(key, event_id)
    
    async def mark_events_seen(self, session_id: str, event_ids: List[str]) -> None:
        """Đánh dấu nhiều sự kiện đã xử lý (batch)."""
        if event_ids:
            key = f"pw:{session_id}:seen"
            await self.redis.sadd(key, *event_ids)
    
    async def get_seen_count(self, session_id: str) -> int:
        """Lấy số sự kiện đã xử lý."""
        key = f"pw:{session_id}:seen"
        return await self.redis.scard(key)
    
    # ============================================================
    # STATE (pw:{sid}:state) - Trạng thái nóng
    # ============================================================
    
    async def set_state(self, session_id: str, state: Dict[str, Any]) -> None:
        """Lưu trạng thái trận."""
        key = f"pw:{session_id}:state"
        # Chuyển tất cả giá trị sang string cho Redis Hash
        hash_data = {k: json.dumps(v, ensure_ascii=False) for k, v in state.items()}
        await self.redis.delete(key)
        if hash_data:
            await self.redis.hset(key, mapping=hash_data)
    
    async def get_state(self, session_id: str) -> Optional[Dict[str, Any]]:
        """Đọc trạng thái trận."""
        key = f"pw:{session_id}:state"
        data = await self.redis.hgetall(key)
        if not data:
            return None
        return {k: json.loads(v) for k, v in data.items()}
    
    async def update_state_field(self, session_id: str, field: str, value: Any) -> None:
        """Cập nhật một trường trong state."""
        key = f"pw:{session_id}:state"
        await self.redis.hset(key, field, json.dumps(value, ensure_ascii=False))
    
    # ============================================================
    # SNAPSHOT (pw:{sid}:snapshot)
    # ============================================================
    
    async def save_snapshot(self, session_id: str, snapshot: Dict[str, Any]) -> None:
        """Lưu snapshot."""
        key = f"pw:{session_id}:snapshot"
        await self.redis.set(
            key,
            json.dumps(snapshot, ensure_ascii=False),
            ex=3600  # TTL 1 giờ
        )
    
    async def get_snapshot(self, session_id: str) -> Optional[Dict[str, Any]]:
        """Đọc snapshot gần nhất."""
        key = f"pw:{session_id}:snapshot"
        data = await self.redis.get(key)
        if data is None:
            return None
        return json.loads(data)
    
    # ============================================================
    # VIEWERS (pw:{sid}:viewers) - Quê quán và phe
    # ============================================================
    
    async def set_viewer_side(self, session_id: str, viewer_id: str, side: str) -> None:
        """Đặt phe cho viewer."""
        key = f"pw:{session_id}:viewers"
        await self.redis.hset(key, viewer_id, side)
    
    async def get_viewer_side(self, session_id: str, viewer_id: str) -> Optional[str]:
        """Lấy phe của viewer."""
        key = f"pw:{session_id}:viewers"
        return await self.redis.hget(key, viewer_id)
    
    async def get_all_viewers(self, session_id: str) -> Dict[str, str]:
        """Lấy tất cả viewer và phe."""
        key = f"pw:{session_id}:viewers"
        return await self.redis.hgetall(key)
    
    async def count_viewers_by_side(self, session_id: str) -> Dict[str, int]:
        """Đếm số viewer mỗi phe."""
        viewers = await self.get_all_viewers(session_id)
        counts = {'A': 0, 'B': 0}
        for side in viewers.values():
            if side in counts:
                counts[side] += 1
        return counts
    
    # ============================================================
    # ADMIN COMMANDS (pw:{sid}:cmd:{command_id})
    # ============================================================
    
    async def is_command_processed(self, session_id: str, command_id: str) -> bool:
        """Kiểm tra lệnh đã xử lý chưa."""
        key = f"pw:{session_id}:cmd:{command_id}"
        return await self.redis.exists(key) > 0
    
    async def mark_command_processed(self, session_id: str, command_id: str) -> None:
        """Đánh dấu lệnh đã xử lý."""
        key = f"pw:{session_id}:cmd:{command_id}"
        await self.redis.set(key, '1', ex=3600)  # TTL 1 giờ
    
    # ============================================================
    # CLEANUP
    # ============================================================
    
    async def cleanup_session(self, session_id: str) -> None:
        """Xóa tất cả key của session (sau khi trận kết thúc + 10 phút)."""
        pattern = f"pw:{session_id}:*"
        keys = []
        async for key in self.redis.scan_iter(pattern):
            keys.append(key)
        if keys:
            await self.redis.delete(*keys)