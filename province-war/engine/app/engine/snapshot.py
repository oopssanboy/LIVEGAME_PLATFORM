"""
Snapshot Manager - Lưu và khôi phục trạng thái trận.

Tại sao cần file này?
- Đảm bảo trận không mất khi Engine crash (đặc tả mục 14.2, AC-04)
- Cho phép restart Engine mà không mất tiến trình trận
- Lưu cả trạng thái người chơi (registry viewer), thời điểm, champion,
  lệnh đã xử lý và bộ đếm thời gian để phục hồi đầy đủ.

Tập `pw:{session_id}:seen` và `pw:{session_id}:cmd:*` nằm độc lập trong Redis
nên vẫn còn sau khi engine restart.
"""

import json
import time
from typing import Optional, Dict, Any
from datetime import datetime
from redis.asyncio import Redis
from app.core.match import Match
from app.core.side import Side
from app.core.rope import Rope
from app.core.enums import MatchPhase, Side as SideEnum, EndReason
from app.engine.skill_manager import SkillManager


class SnapshotManager:
    """Quản lý snapshot của trận đấu."""

    def __init__(self, redis: Redis):
        self.redis = redis

    def snapshot_key(self, session_id: str) -> str:
        return f"pw:{session_id}:snapshot"

    def build_snapshot(
        self,
        match: Match,
        last_stream_id: str,
        skill_states: dict,
        extra: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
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
            "saved_ts": time.time(),
            "skill_states": skill_states,
        }
        if extra:
            snapshot.update(extra)
        return snapshot

    async def save_snapshot(
        self,
        match: Match,
        last_stream_id: str,
        skill_states: dict,
        extra: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Lưu snapshot vào Redis. TTL = thời gian còn lại + 10 phút."""
        snapshot = self.build_snapshot(
            match, last_stream_id, skill_states, extra
        )
        ttl = max(600, int(match.time_left) + 600)
        key = self.snapshot_key(match.session_id)
        await self.redis.set(
            key,
            json.dumps(snapshot, ensure_ascii=False),
            ex=ttl,
        )
        print(f"💾 Đã lưu snapshot (version={match.version}, "
              f"phase={match.phase.name}, time_left={match.time_left}s)")
        return snapshot

    async def delete_snapshot(self, session_id: str) -> None:
        """Xóa snapshot sau khi trận kết thúc (tránh replay/persist lặp)."""
        await self.redis.delete(self.snapshot_key(session_id))

    def _serialize_side(self, side: Side) -> Dict[str, Any]:
        return {
            "side": side.side.value,
            "region_id": side.region_id,
            "region_name": side.region_name,
            "active_viewers": side.active_viewers,
            "active_viewers_peak": side.active_viewers_peak,
            "raw_force": side.raw_force,
            "effective_force": side.effective_force,
            "raw_force_total": side.raw_force_total,
            "total_likes": side.total_likes,
            "total_cheers": side.total_cheers,
            "total_points": side.total_points,
            "skill_budget_used": side.skill_budget_used,
            "viewer_contributions": side.viewer_contributions,
            "active_skills": side.active_skills,
            "last_action_at": side.last_action_at,
            "viewer_cheer_cooldown": side.viewer_cheer_cooldown,
        }

    async def load_snapshot(self, session_id: str) -> Optional[Dict[str, Any]]:
        key = self.snapshot_key(session_id)
        data = await self.redis.get(key)
        if data is None:
            return None
        return json.loads(data)

    def restore_match(self, snapshot: Dict[str, Any]) -> tuple:
        """Khôi phục Match từ snapshot. Trả về (match, last_stream_id, skill_states)."""
        side_a = self._deserialize_side(SideEnum.A, snapshot["side_a"])
        side_b = self._deserialize_side(SideEnum.B, snapshot["side_b"])

        rope = Rope(rope_max=snapshot.get("rope_max", 1000))
        rope.position = snapshot.get("rope_position", 0.0)

        match = Match(
            match_id=snapshot["match_id"],
            session_id=snapshot["session_id"],
            side_a=side_a,
            side_b=side_b,
            rope=rope,
        )
        match.phase = MatchPhase[snapshot["phase"]]
        match.time_left = snapshot.get("time_left", 0)
        match.version = snapshot.get("version", 0)

        last_stream_id = snapshot.get("last_stream_id", "0-0")
        skill_states = snapshot.get("skill_states", None)
        return match, last_stream_id, skill_states

    def _deserialize_side(self, side_enum: SideEnum, data: Dict[str, Any]) -> Side:
        side = Side(
            side=side_enum,
            region_id=data["region_id"],
            region_name=data["region_name"],
        )
        side.active_viewers = data.get("active_viewers", 0)
        side.active_viewers_peak = data.get(
            "active_viewers_peak", side.active_viewers
        )
        side.raw_force = data.get("raw_force", 0.0)
        side.effective_force = data.get("effective_force", 0.0)
        side.raw_force_total = data.get("raw_force_total", 0.0)
        side.total_likes = data.get("total_likes", 0)
        side.total_cheers = data.get("total_cheers", 0)
        side.total_points = data.get("total_points", 0)
        side.skill_budget_used = data.get("skill_budget_used", 0.0)
        side.viewer_contributions = data.get("viewer_contributions", {})
        side.active_skills = data.get("active_skills", {})
        side.last_action_at = data.get("last_action_at", {})
        side.viewer_cheer_cooldown = data.get("viewer_cheer_cooldown", {})
        return side

    @staticmethod
    def snapshot_age_seconds(snapshot: Dict[str, Any]) -> float:
        """Tuổi của snapshot tính bằng giây (0 nếu không xác định được)."""
        ts = snapshot.get("saved_ts")
        if ts is not None:
            return max(0.0, time.time() - float(ts))
        saved_at = snapshot.get("saved_at")
        if saved_at:
            try:
                return max(0.0, (datetime.now() - datetime.fromisoformat(saved_at)).total_seconds())
            except ValueError:
                return 0.0
        return 0.0
