"""
Test kết nối Redis.
Chạy: pytest tests/test_redis_connection.py -v
"""

import pytest
import asyncio
from app.repository.redis_repo import RedisRepository


@pytest.fixture
def redis_repo():
    """Tạo Redis repository cho test."""
    return RedisRepository("redis://localhost:6379/0")


@pytest.mark.asyncio
async def test_redis_connection(redis_repo):
    """Test kết nối Redis."""
    await redis_repo.connect()
    await redis_repo.close()


@pytest.mark.asyncio
async def test_event_stream_roundtrip(redis_repo):
    """Test ghi và đọc sự kiện từ stream."""
    session_id = "test-session-001"
    
    try:
        # Ghi sự kiện
        event = {
            "event_id": "test-001",
            "type": "like",
            "viewer": {"platform_user_id": "u123"},
            "payload": {"count": 5}
        }
        entry_id = await redis_repo.publish_event(session_id, event)
        assert entry_id is not None
        
        # Đọc sự kiện
        events = await redis_repo.read_events(session_id, '0-0')
        assert len(events) == 1
        assert events[0]['data']['event_id'] == "test-001"
        assert events[0]['data']['payload']['count'] == 5
        
    finally:
        # Dọn dẹp
        await redis_repo.cleanup_session(session_id)
        await redis_repo.close()


@pytest.mark.asyncio
async def test_seen_set(redis_repo):
    """Test chống trùng lặp với seen set."""
    session_id = "test-session-002"
    
    try:
        # Ban đầu chưa seen
        assert not await redis_repo.is_event_seen(session_id, "evt-1")
        
        # Đánh dấu seen
        await redis_repo.mark_event_seen(session_id, "evt-1")
        
        # Bây giờ đã seen
        assert await redis_repo.is_event_seen(session_id, "evt-1")
        
        # Event khác chưa seen
        assert not await redis_repo.is_event_seen(session_id, "evt-2")
        
    finally:
        await redis_repo.cleanup_session(session_id)
        await redis_repo.close()


@pytest.mark.asyncio
async def test_snapshot_roundtrip(redis_repo):
    """Test lưu và đọc snapshot."""
    session_id = "test-session-003"
    
    try:
        snapshot = {
            "match_id": "match-001",
            "phase": "FIGHTING",
            "rope_position": 125.5,
            "time_left": 87,
            "version": 42,
            "stream_last_id": "1234567890-0"
        }
        
        # Lưu snapshot
        await redis_repo.save_snapshot(session_id, snapshot)
        
        # Đọc lại
        loaded = await redis_repo.get_snapshot(session_id)
        assert loaded is not None
        assert loaded["match_id"] == "match-001"
        assert loaded["rope_position"] == 125.5
        assert loaded["version"] == 42
        
    finally:
        await redis_repo.cleanup_session(session_id)
        await redis_repo.close()