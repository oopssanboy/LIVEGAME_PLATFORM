"""
Side - Đại diện cho một phe trong trận đấu.

Tại sao cần class Side?
- Tập trung dữ liệu và logic của một phe
- Dễ dàng mở rộng (thêm kỹ năng, buff, v.v.)
- Tách biệt logic của hai phe
"""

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
    viewers: Set[str] = field(default_factory=set)  # platform_user_id
    active_viewers: int = 0  # Số viewer hoạt động trong 60 giây gần nhất
    
    # Force
    raw_force: float = 0.0  # Lực thô trong tick hiện tại
    effective_force: float = 0.0  # Lực thực (sau handicap, kỹ năng)
    
    # Skills
    skill_budget_used: float = 0.0  # Ngân sách kỹ năng đã dùng
    active_skills: Dict[str, float] = field(default_factory=dict)  # skill_name -> remaining_seconds
    
    # Stats
    total_likes: int = 0
    total_cheers: int = 0
    total_points: int = 0
    
    # Rate limiting
    viewer_cheer_cooldown: Dict[str, float] = field(default_factory=dict)  # viewer_id -> last_cheer_time
    viewer_likes_this_tick: Dict[str, int] = field(default_factory=dict)  # viewer_id -> likes_count
    
    def add_viewer(self, viewer_id: str) -> None:
        """Thêm viewer vào phe."""
        self.viewers.add(viewer_id)
    
    def remove_viewer(self, viewer_id: str) -> None:
        """Xóa viewer khỏi phe."""
        self.viewers.discard(viewer_id)
    
    def has_viewer(self, viewer_id: str) -> bool:
        """Kiểm tra viewer có trong phe không."""
        return viewer_id in self.viewers
    
    def reset_tick(self) -> None:
        """Reset dữ liệu tick (gọi mỗi tick)."""
        self.raw_force = 0.0
        self.effective_force = 0.0
        self.viewer_likes_this_tick.clear()
    
    def update_active_viewers(self, active_viewers: int) -> None:
        """Cập nhật số viewer hoạt động."""
        self.active_viewers = active_viewers