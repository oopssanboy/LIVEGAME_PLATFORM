"""
Side - Trạng thái của một phe trong trận đấu.

Thay đổi Phase 0:
- Thêm last_action_at để tính active viewers thực trong 60s
  (thay hardcode +10/+5 ở war_engine cũ).
- Ghi gift_coins vào viewer_contributions (trước đây luôn = 0).
"""
import time
from dataclasses import dataclass, field
from typing import Dict, Set

from .enums import Side as SideEnum


@dataclass
class Side:
    """Trạng thái của một phe trong trận đấu."""

    side: SideEnum
    region_id: int
    region_name: str

    # Viewer
    viewers: Set[str] = field(default_factory=set)
    active_viewers: int = 0
    active_viewers_peak: int = 0

    # Force
    raw_force: float = 0.0
    effective_force: float = 0.0
    raw_force_total: float = 0.0

    # Skills
    skill_budget_used: float = 0.0
    active_skills: Dict[str, float] = field(default_factory=dict)

    # Stats
    total_likes: int = 0
    total_cheers: int = 0
    total_points: int = 0

    # Rate limiting (reset mỗi tick)
    viewer_cheer_cooldown: Dict[str, float] = field(default_factory=dict)
    viewer_likes_this_tick: Dict[str, int] = field(default_factory=dict)

    # Đóng góp tổng hợp từng viewer (KHÔNG reset - tồn tại suốt trận)
    viewer_contributions: Dict[str, Dict[str, int]] = field(default_factory=dict)

    # Thời điểm hành động gần nhất (cho active viewer tracking)
    last_action_at: Dict[str, float] = field(default_factory=dict)

    def add_viewer(self, viewer_id: str) -> None:
        """Thêm viewer vào phe."""
        self.viewers.add(viewer_id)
        if viewer_id not in self.viewer_contributions:
            self.viewer_contributions[viewer_id] = {
                'likes': 0,
                'cheers': 0,
                'gifts': 0,
                'gift_coins': 0,
                'points': 0,
            }

    def record_action(self, viewer_id: str) -> None:
        """
        Ghi nhận viewer vừa hành động (like, cheer, gift...).

        Dùng để tính active viewers thực trong 60s gần nhất,
        thay vì hardcode như trước. Gọi mỗi lần viewer tương tác.
        """
        self.last_action_at[viewer_id] = time.time()

    def count_active_viewers(self, window_seconds: int = 60) -> int:
        """
        Đếm viewer hoạt động trong window gần nhất.

        Đây là con số N dùng trong công thức handicap (đặc tả 5.3):
        "N là số viewer hoạt động của phe trong 60 giây gần nhất".
        """
        now = time.time()
        cutoff = now - window_seconds
        return sum(
            1 for ts in self.last_action_at.values()
            if ts >= cutoff
        )

    def record_like(self, viewer_id: str, count: int) -> None:
        """Ghi nhận lượt like của viewer."""
        if viewer_id not in self.viewer_contributions:
            self.add_viewer(viewer_id)
        self.viewer_contributions[viewer_id]['likes'] += count
        self.viewer_contributions[viewer_id]['points'] += count
        self.record_action(viewer_id)

    def record_cheer(self, viewer_id: str) -> None:
        """Ghi nhận lượt cổ vũ của viewer."""
        if viewer_id not in self.viewer_contributions:
            self.add_viewer(viewer_id)
        self.viewer_contributions[viewer_id]['cheers'] += 1
        self.viewer_contributions[viewer_id]['points'] += 3  # đặc tả 6.4
        self.record_action(viewer_id)

    def record_gift(self, viewer_id: str, coins: int, points: int = None) -> None:
        """Ghi nhận quà tặng của viewer, bao gồm gift_coins.

        points: điểm chiến công theo cấp kỹ năng (đặc tả 6.4).
                 Nếu không truyền, dùng coins // 10 như cũ.
        """
        if viewer_id not in self.viewer_contributions:
            self.add_viewer(viewer_id)
        self.viewer_contributions[viewer_id]['gifts'] += 1
        self.viewer_contributions[viewer_id]['gift_coins'] += coins
        self.viewer_contributions[viewer_id]['points'] += (
            points if points is not None else coins // 10
        )
        self.record_action(viewer_id)

    def remove_viewer(self, viewer_id: str) -> None:
        self.viewers.discard(viewer_id)

    def has_viewer(self, viewer_id: str) -> bool:
        return viewer_id in self.viewers

    def reset_tick(self) -> None:
        """
        Reset dữ liệu tick (gọi MỖI tick ở đầu vòng lặp).

        Nếu KHÔNG gọi: raw_force cộng dồn vô hạn qua các tick,
        viewer_likes_this_tick không reset khiến like cap chặn vĩnh viễn.
        Đây là bug B1 đã sửa trong Phase 0.
        """
        self.raw_force = 0.0
        self.effective_force = 0.0
        self.viewer_likes_this_tick.clear()
        # KHÔNG clear viewer_contributions, last_action_at,
        # viewer_cheer_cooldown — đây là dữ liệu suốt trận hoặc cooldown.

    def update_active_viewers(self, active_viewers: int) -> None:
        self.active_viewers = active_viewers
        if active_viewers > self.active_viewers_peak:
            self.active_viewers_peak = active_viewers