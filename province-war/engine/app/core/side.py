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
    
    # Force
    raw_force: float = 0.0
    effective_force: float = 0.0
    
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
    
    # ✅ MỚI: Đóng góp tổng hợp của từng viewer (không reset)
    viewer_contributions: Dict[str, Dict[str, int]] = field(default_factory=dict)
    
    def add_viewer(self, viewer_id: str) -> None:
        """Thêm viewer vào phe."""
        self.viewers.add(viewer_id)
        if viewer_id not in self.viewer_contributions:
            self.viewer_contributions[viewer_id] = {
                'likes': 0,
                'cheers': 0,
                'gifts': 0,
                'points': 0
            }
    
    def record_like(self, viewer_id: str, count: int) -> None:
        """Ghi nhận lượt like của viewer."""
        if viewer_id not in self.viewer_contributions:
            self.add_viewer(viewer_id)
        self.viewer_contributions[viewer_id]['likes'] += count
        self.viewer_contributions[viewer_id]['points'] += count
    
    def record_cheer(self, viewer_id: str) -> None:
        """Ghi nhận lượt cổ vũ của viewer."""
        if viewer_id not in self.viewer_contributions:
            self.add_viewer(viewer_id)
        self.viewer_contributions[viewer_id]['cheers'] += 1
        self.viewer_contributions[viewer_id]['points'] += 5
    
    def record_gift(self, viewer_id: str, coins: int) -> None:
        """Ghi nhận quà tặng của viewer."""
        if viewer_id not in self.viewer_contributions:
            self.add_viewer(viewer_id)
        self.viewer_contributions[viewer_id]['gifts'] += 1
        self.viewer_contributions[viewer_id]['points'] += coins // 10
    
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
        # KHÔNG clear viewer_contributions - đây là dữ liệu suốt trận
    
    def update_active_viewers(self, active_viewers: int) -> None:
        """Cập nhật số viewer hoạt động."""
        self.active_viewers = active_viewers