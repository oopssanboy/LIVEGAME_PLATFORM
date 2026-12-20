"""
Match - Trạng thái của một trận đấu.

Tại sao cần class Match?
- Tập trung toàn bộ trạng thái của trận
- Quản lý vòng đời (phase transition)
- Phối hợp giữa Side, Rope, Timer
"""

from dataclasses import dataclass, field
from typing import Optional, Dict
from datetime import datetime, timedelta
from .enums import MatchPhase, Side as SideEnum, EndReason
from .side import Side
from .rope import Rope


@dataclass
class Match:
    """Trạng thái của một trận đấu."""
    
    match_id: str
    session_id: str
    
    # Hai phe
    side_a: Side
    side_b: Side
    
    # Dây
    rope: Rope = field(default_factory=Rope)
    
    # Vòng đời
    phase: MatchPhase = MatchPhase.LOBBY
    phase_started_at: datetime = field(default_factory=datetime.now)
    time_left: int = 0  # giây
    
    # Kết quả
    winner: Optional[SideEnum] = None
    end_reason: Optional[EndReason] = None
    
    # Config snapshot
    config_snapshot: Dict = field(default_factory=dict)
    
    # Version (tăng sau mỗi thay đổi)
    version: int = 0
    
    def get_side(self, side_enum: SideEnum) -> Side:
        """Lấy Side theo enum."""
        return self.side_a if side_enum == SideEnum.A else self.side_b
    
    def transition_to(self, new_phase: MatchPhase, duration: int = 0) -> None:
        """Chuyển sang phase mới."""
        self.phase = new_phase
        self.phase_started_at = datetime.now()
        self.time_left = duration
        self.version += 1
    
    def tick(self) -> None:
        """Xử lý một tick (1 giây)."""
        if self.time_left > 0:
            self.time_left -= 1
        
        self.version += 1
    
    def is_finished(self) -> bool:
        """Kiểm tra trận đã kết thúc chưa."""
        return self.phase in [MatchPhase.RESULT, MatchPhase.CANCELLED]
    
    def set_winner(self, winner: SideEnum, reason: EndReason) -> None:
        """Đặt kết quả trận."""
        self.winner = winner
        self.end_reason = reason
        self.transition_to(MatchPhase.RESULT)