"""
Test client kết nối Game Gateway.
Cách dùng: python scripts/test_gateway_client.py <session_id>
"""
import asyncio
import sys
import json
import websockets

async def test_client(session_id: str):
    uri = f"ws://localhost:8765/ws?session_id={session_id}&role=unity"
    
    print(f"🔌 Đang kết nối đến {uri}...")
    
    try:
        async with websockets.connect(uri) as websocket:
            print("✓ Đã kết nối!")
            welcome = await websocket.recv()
            print(f"Welcome: {json.loads(welcome)}")
            print("\n📡 Đang lắng nghe events (Ctrl+C để dừng)...\n")
            async for message in websocket:
                event = json.loads(message)
                event_type = event.get("type", "unknown")

                if event_type == "war.tick":
                    rope = event.get("rope", 0)
                    time_left = event.get("time_left", 0)
                    phase = event.get("phase", "?")
                    side_a = event.get("sides", {}).get("A", {})
                    side_b = event.get("sides", {}).get("B", {})
                    print(f"[{phase}] Time: {time_left:3d}s | "
                          f"Rope: {rope:+8.2f} | "
                          f"A({side_a.get('region_name', '?')}): "
                          f"{side_a.get('effective_force', 0):6.1f} | "
                          f"B({side_b.get('region_name', '?')}): "
                          f"{side_b.get('effective_force', 0):6.1f}")
                elif event_type == "war.match.started":
                    print(f"\n⚔️  TRẬN BẮT ĐẦU!")
                    print(f"   {event['side_a']['name']} vs {event['side_b']['name']}")
                    print(f"   Duration: {event['duration']}s\n")
                elif event_type == "war.match.ended":
                    print(f"\n🏁 TRẬN KẾT THÚC!")
                    print(f"   Winner: {event.get('winner_name', 'Hòa')}")
                    print(f"   Reason: {event.get('end_reason', '?')}")
                    print(f"   Final rope: {event.get('final_rope', 0)}\n")
                elif event_type == "war.skill.activated":
                    # Engine gửi 'display_name' — KHÔNG có trường 'skill_name'
                    print(f"🎁 {event.get('display_name')} "
                          f"(Tier {event.get('tier')}) by {event.get('viewer_id')}")
                elif event_type == "war.phase.changed":
                    print(f"🔁 Phase: {event.get('phase')} "
                          f"({event.get('duration')}s)\n")
                else:
                    print(f"[{event_type}] {json.dumps(event, indent=2)[:200]}")
    except websockets.exceptions.ConnectionClosed as e:
        print(f"\n🔌 Kết nối đóng: {e}")
    except KeyboardInterrupt:
        print("\n🛑 Đã dừng")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Cách dùng: python scripts/test_gateway_client.py <session_id>")
        sys.exit(1)
    
    asyncio.run(test_client(sys.argv[1]))