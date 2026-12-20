"""
Handicap formula - Cân bằng lực kéo theo quy mô phe.

Công thức từ đặc tả mục 5.3:
H_T = clamp( sqrt( (N_đối + 20) / (N_T + 20) ), 0.7, 1.4 )

Tại sao cần handicap?
- Tỉnh đông dân luôn có nhiều viewer hơn
- Nếu chỉ cộng lực thô thì kết quả gần như định sẵn
- Handicap bù một phần chênh lệch, giúp trận công bằng hơn

Tại sao dùng căn bậc hai?
- Căn bậc hai làm handicap chỉ bù một phần
- Phe đông vẫn có lợi thế tự nhiên, nhưng không áp đảo
- Tránh biến thành lợi thế ngược (phe ít người quá mạnh)

Tại sao kẹp từ 0.7 đến 1.4?
- Giới hạn trên (1.4): phe ít người không được quá mạnh
- Giới hạn dưới (0.7): phe đông người không bị phạt quá nặng
- Đây là sự đánh đổi giữa công bằng và tự nhiên
"""

import math


def calculate_handicap(
    active_viewers: int,
    opponent_viewers: int,
    handicap_k: int = 20,
    handicap_min: float = 0.7,
    handicap_max: float = 1.4
) -> float:
    """
    Tính hệ số handicap cho một phe.
    
    Args:
        active_viewers: Số viewer hoạt động của phe này (trong 60 giây gần nhất)
        opponent_viewers: Số viewer hoạt động của phe đối thủ
        handicap_k: Hằng số trong công thức (mặc định 20)
        handicap_min: Giới hạn dưới của handicap
        handicap_max: Giới hạn trên của handicap
    
    Returns:
        Hệ số handicap trong khoảng [handicap_min, handicap_max]
    
    Example:
        >>> calculate_handicap(200, 50)
        0.7  # Phe đông người bị kẹp ở giới hạn dưới
        >>> calculate_handicap(50, 200)
        1.4  # Phe ít người được kẹp ở giới hạn trên
        >>> calculate_handicap(100, 100)
        1.0  # Hai phe bằng nhau
    """
    # Công thức: sqrt( (N_đối + k) / (N_T + k) )
    # Hằng k (mặc định 20) giúp công thức ổn định khi số người còn nhỏ
    numerator = opponent_viewers + handicap_k
    denominator = active_viewers + handicap_k
    
    if denominator == 0:
        # Tránh chia cho 0 (không nên xảy ra vì có + k)
        return 1.0
    
    ratio = numerator / denominator
    handicap = math.sqrt(ratio)
    
    # Kẹp vào khoảng cho phép
    return max(handicap_min, min(handicap_max, handicap))