"""
Định nghĩa trạng thái một viewer trong trận (registry).

Tại sao cần?
- Quê quán, phe, bể chờ tim, cooldown cổ vũ, chống spam, follow/share
  đều là trạng thái theo viewer; đặc tả mục 4.3, 4.4, 5.1, 13.
- Cần serialize để đưa vào snapshot (mục 14.2).
"""
from dataclasses import dataclass, field, asdict
from typing import Dict, List, Optional


@dataclass
class ViewerState:
    viewer_id: str
    display_name: str = ""
    home_region_id: Optional[int] = None
    home_changed_at: float = 0.0          # lần đổi quê gần nhất bằng !que
    side: Optional[str] = None            # 'A' / 'B' / None (cổ động viên tự do)
    joined_at: float = 0.0
    side_change_used: bool = False        # đã dùng lượt đổi phe trong 20s đầu chưa
    side_changed_at: float = 0.0

    # Bể chờ tim cho viewer chưa chọn phe (đặc tả 4.3)
    pending_likes: int = 0
    pending_since: float = 0.0

    # Chống spam (đặc tả 5.1, 13)
    last_cheer_at: float = 0.0
    recent_comments: Dict[str, float] = field(default_factory=dict)
    comment_times: List[float] = field(default_factory=list)

    # Ưu đãi một lần
    follow_counted: bool = False
    share_counted: bool = False

    # Hoạt động gần nhất (cho lobby / min_active_viewers)
    last_activity_at: float = 0.0

    def to_dict(self) -> dict:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict) -> "ViewerState":
        known = {f for f in cls.__dataclass_fields__}
        return cls(**{k: v for k, v in data.items() if k in known})
