"""
Mock Event Publisher - Đóng vai TikTok Connector + Event Processor.
Bơm sự kiện giả (like, comment) vào Redis Stream để War Engine xử lý.

Cách sử dụng:
    python scripts/mock_event_publisher.py <session_id>
"""

import asyncio
import sys
import random
import time
import json
import uuid
import redis.asyncio as aioredis
from dotenv import load_dotenv
import os

load_dotenv()

async def publish_events(session_id: str):
    """Liên tục sinh sự kiện và đẩy vào Redis Stream."""
    redis_url = os.getenv('REDIS_URL', 'redis://127.0.0.1:6379/0')
    r = aioredis.from_url(redis_url, decode_responses=True)
    
    stream_key = f"pw:{session_id}:events"
    print(f"🚀 Bắt đầu bơm sự kiện vào stream: {stream_key}")
    print("Nhấn Ctrl+C để dừng.\n")
    
    # Giả lập 50 viewer của phe A (Hà Nội) và 30 viewer của phe B (TP.HCM)
    viewers_a = [f"user_a_{i}" for i in range(50)]
    viewers_b = [f"user_b_{i}" for i in range(30)]
    
    event_count = 0
    try:
        while True:
            # Mỗi vòng lặp giả lập 100ms (sinh sự kiện liên tục)
            await asyncio.sleep(0.1)
            
            # 1. Sinh sự kiện LIKE (tim)
            if random.random() < 0.8: # 80% cơ hội có tim
                viewer = random.choice(viewers_a + viewers_b)
                side = 'A' if viewer.startswith('user_a') else 'B'
                event = {
                    "event_id": str(uuid.uuid4()),
                    "session_id": session_id,
                    "type": "like",
                    "viewer": {"platform_user_id": viewer, "display_name": f"Viewer {side}"},
                    "payload": {"count": random.randint(1, 5)},
                    "received_at": time.time()
                }
                await r.xadd(stream_key, {'data': json.dumps(event)})
                event_count += 1
            
            # 2. Sinh sự kiện COMMENT (cổ vũ)
            if random.random() < 0.1: # 10% cơ hội có comment
                viewer = random.choice(viewers_a + viewers_b)
                side = 'A' if viewer.startswith('user_a') else 'B'
                text = "hà nội" if side == 'A' else "hcm"
                event = {
                    "event_id": str(uuid.uuid4()),
                    "session_id": session_id,
                    "type": "comment",
                    "viewer": {"platform_user_id": viewer, "display_name": f"Viewer {side}"},
                    "payload": {"text": text},
                    "received_at": time.time()
                }
                await r.xadd(stream_key, {'data': json.dumps(event)})
                event_count += 1

            if random.random() < 0.02:  # 2% cơ hội có quà
                viewer = random.choice(viewers_a + viewers_b)
                side = 'A' if viewer.startswith('user_a') else 'B'
                
                # Phân phối xác suất các tier (giống balance_sim.py)
                tier_roll = random.random()
                if tier_roll < 0.50:
                    coins = random.randint(1, 9)      # Tier 1: Cổ vũ
                elif tier_roll < 0.80:
                    coins = random.randint(10, 49)    # Tier 2: Tăng lực
                elif tier_roll < 0.92:
                    coins = random.randint(50, 199)   # Tier 3: Khiên
                elif tier_roll < 0.98:
                    coins = random.randint(200, 999)  # Tier 4: Bão tố
                else:
                    coins = random.randint(1000, 2000)  # Tier 5: Linh vật (hiếm)
                
                event = {
                    "event_id": str(uuid.uuid4()),
                    "session_id": session_id,
                    "type": "gift",
                    "viewer": {
                        "platform_user_id": viewer, 
                        "display_name": f"Viewer {side}"
                    },
                    "payload": {
                        "gift_id": f"gift_{coins}",
                        "coins": coins,
                        "quantity": 1,
                    },
                    "received_at": time.time()
                }
                await r.xadd(stream_key, {'data': json.dumps(event)})
                event_count += 1
                
            if event_count % 100 == 0:
                print(f"  📤 Đã bơm {event_count} sự kiện...")
                
    except KeyboardInterrupt:
        print(f"\n🛑 Đã dừng. Tổng cộng {event_count} sự kiện được bơm.")
    finally:
        await r.aclose()

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("❌ Thiếu session_id.")
        print("Cách dùng: python scripts/mock_event_publisher.py <session_id>")
        print("Hãy copy session_id từ kết quả của script setup_test_session.py")
        sys.exit(1)
        
    session_id = sys.argv[1]
    asyncio.run(publish_events(session_id))