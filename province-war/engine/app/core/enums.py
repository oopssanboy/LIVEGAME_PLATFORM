"""
Enums - Các hằng số và enum dùng trong game.

Tại sao dùng enum thay vì string?
- Tránh lỗi chính tả (PYTHON sẽ báo lỗi nếu dùng sai tên enum)
- IDE hỗ trợ autocomplete
- Dễ dàng tìm tất cả chỗ sử dụng một giá trị
"""

from enum import Enum, auto


class MatchPhase(Enum):
    """Giai đoạn của trận đấu."""
    LOBBY = auto()
    COUNTDOWN = auto()
    FIGHTING = auto()
    OVERTIME = auto()
    RESULT = auto()
    INTERMISSION = auto()
    PAUSED = auto()
    CANCELLED = auto()


class Side(Enum):
    """Phe trong trận đấu."""
    A = 'A'
    B = 'B'


class EndReason(Enum):
    """Lý do kết thúc trận."""
    KO = auto()           # Hạ gục (|P| = 1000)
    TIMEOUT = auto()      # Hết giờ
    OVERTIME_TIMEOUT = auto()  # Hết hiệp phụ
    ADMIN_CANCEL = auto() # Admin hủy
    CANCELLED = auto()    # Hủy do phục hồi thất bại / lỗi (không tính thắng thua)