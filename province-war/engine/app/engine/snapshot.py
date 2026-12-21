"""
Snapshot Manager - Lưu và khôi phục trạng thái trận.

Tại sao cần file này?
- Đảm bảo trận không mất khi Engine crash
- Cho phép restart Engine mà không mất tiến trình trận
- Đáp ứng AC-04: "Dừng engine giữa trận rồi khởi động lại, trận phục hồi đúng"

Cách hoạt động:
- Mỗi 5 giây, Engine gọi save_snapshot() để lưu trạng thái vào Redis
- Khi Engine khởi động, nó thử load_snapshot() để khôi phục trận
- Nếu có snapshot, Engine tiếp tục từ vị trí đó
- Nếu không có snapshot, Engine bắt đầu trận mới
"""

import json
from typing import Optional, Dict, Any
from datetime import datetime
from redis.asyncio import Redis
from app.core.match import Match
from app.core.side import Side
from app.core.rope import Rope
from app.core.enums import MatchPhase, Side as SideEnum
from app.engine.skill_manager import SkillManager


class SnapshotManager:
    """Quản lý snapshot của trận đấu."""
    
    def __init__(self, redis: Redis):
        """
        Khởi tạo SnapshotManager.
        
        Args:
            redis: Redis client (async)
        """
        self.redis = redis
    
    async def save_snapshot(
        self, 
        match: Match, 
        last_stream_id: str,
        skill_states: dict,
    ) -> None:
        """
        Lưu snapshot vào Redis.
        
        Args:
            match: Trận đấu hiện tại
            last_stream_id: ID của sự kiện cuối đã xử lý
        """
        snapshot = {
            "match_id": match.match_id,
            "session_id": match.session_id,
            "phase": match.phase.name,
            "time_left": match.time_left,
            "rope_position": match.rope.position,
            "rope_max": match.rope.rope_max,
            "version": match.version,
            "last_stream_id": last_stream_id,
            "side_a": self._serialize_side(match.side_a),
            "side_b": self._serialize_side(match.side_b),
            "saved_at": datetime.now().isoformat(),
            "skill_states": skill_states,
        }
        
        key = f"pw:{match.session_id}:snapshot"
        await self.redis.set(
            key,
            json.dumps(snapshot, ensure_ascii=False),
            ex=3600  # TTL 1 giờ
        )
        
        print(f"💾 Đã lưu snapshot (version={match.version}, time_left={match.time_left}s)")
    
    def _serialize_side(self, side: Side) -> Dict[str, Any]:
        """
        Serialize Side object thành dict.
        
        Args:
            side: Side object
        
        Returns:
            Dict chứa dữ liệu của side
        """
        return {
            "side": side.side.value,
            "region_id": side.region_id,
            "region_name": side.region_name,
            "active_viewers": side.active_viewers,
            "raw_force": side.raw_force,
            "effective_force": side.effective_force,
            "total_likes": side.total_likes,
            "total_cheers": side.total_cheers,
            "total_points": side.total_points,
            "skill_budget_used": side.skill_budget_used,
            "viewer_contributions": side.viewer_contributions,
            "active_skills": side.active_skills
        }
    
    async def load_snapshot(self, session_id: str) -> Optional[Dict[str, Any]]:
        """
        Đọc snapshot từ Redis.
        
        Args:
            session_id: ID của live session
        
        Returns:
            Dict chứa snapshot, hoặc None nếu không có
        """
        key = f"pw:{session_id}:snapshot"
        data = await self.redis.get(key)
        if data is None:
            return None
        return json.loads(data)
    
    def restore_match(self, snapshot: Dict[str, Any]) -> tuple[Match, str]:
        """
        Khôi phục Match object từ snapshot.
        
        Args:
            snapshot: Dict chứa snapshot
        
        Returns:
            Tuple (Match object, last_stream_id)
        """
        # Khôi phục side A
        side_a_data = snapshot["side_a"]
        side_a = Side(
            side=SideEnum.A,
            region_id=side_a_data["region_id"],
            region_name=side_a_data["region_name"]
        )
        side_a.active_viewers = side_a_data["active_viewers"]
        side_a.raw_force = side_a_data["raw_force"]
        side_a.effective_force = side_a_data["effective_force"]
        side_a.total_likes = side_a_data["total_likes"]
        side_a.total_cheers = side_a_data["total_cheers"]
        side_a.total_points = side_a_data["total_points"]
        side_a.skill_budget_used = side_a_data["skill_budget_used"]
        side_a.viewer_contributions = side_a_data["viewer_contributions"]
        side_a.active_skills = side_a_data["active_skills"]
        
        # Khôi phục side B
        side_b_data = snapshot["side_b"]
        side_b = Side(
            side=SideEnum.B,
            region_id=side_b_data["region_id"],
            region_name=side_b_data["region_name"]
        )
        side_b.active_viewers = side_b_data["active_viewers"]
        side_b.raw_force = side_b_data["raw_force"]
        side_b.effective_force = side_b_data["effective_force"]
        side_b.total_likes = side_b_data["total_likes"]
        side_b.total_cheers = side_b_data["total_cheers"]
        side_b.total_points = side_b_data["total_points"]
        side_b.skill_budget_used = side_b_data["skill_budget_used"]
        side_b.viewer_contributions = side_b_data["viewer_contributions"]
        side_b.active_skills = side_b_data["active_skills"]
        
        # Khôi phục rope
        rope = Rope(rope_max=snapshot["rope_max"])
        rope.position = snapshot["rope_position"]
        
        # Khôi phục match
        match = Match(
            match_id=snapshot["match_id"],
            session_id=snapshot["session_id"],
            side_a=side_a,
            side_b=side_b,
            rope=rope
        )
        match.phase = MatchPhase[snapshot["phase"]]
        match.time_left = snapshot["time_left"]
        match.version = snapshot["version"]
        
        last_stream_id = snapshot["last_stream_id"]
        skill_states = snapshot.get("skill_states", None)
        
        return match, last_stream_id, skill_states