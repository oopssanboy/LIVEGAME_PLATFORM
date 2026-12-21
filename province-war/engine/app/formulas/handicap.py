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
    handicap_max: float = 1.4,
    handicap_power: float = 0.5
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
    handicap = math.pow(ratio, handicap_power)
    
    # Kẹp vào khoảng cho phép
    return max(handicap_min, min(handicap_max, handicap))

def calculate_underdog_boost(
    active_viewers_a: int,
    active_viewers_b: int,
    boost_threshold_high: int = 10,
    boost_threshold_medium: int = 5,
    boost_factor_high: float = 2.5,
    boost_factor_medium: float = 1.5
) -> tuple[float, float]:
    """
    Tính hệ số boost cho phe ít người khi chênh lệch quá lớn.
    
    Đây là lớp bảo vệ bổ sung ngoài handicap, chỉ kích hoạt khi
    tỉ lệ viewer vượt ngưỡng. Giúp các trận chênh lệch cực lớn
    vẫn có kịch tính.
    
    Args:
        active_viewers_a: Số viewer hoạt động của phe A
        active_viewers_b: Số viewer hoạt động của phe B
        boost_threshold_high: Ngưỡng tỉ lệ cao (mặc định 10:1)
        boost_threshold_medium: Ngưỡng tỉ lệ trung bình (mặc định 5:1)
        boost_factor_high: Hệ số boost khi vượt ngưỡng cao
        boost_factor_medium: Hệ số boost khi vượt ngưỡng trung bình
    
    Returns:
        Tuple (boost_a, boost_b): hệ số nhân thêm cho mỗi phe
    
    Example:
        >>> calculate_underdog_boost(10, 1000)
        (1.5, 1.0)  # Phe A được boost 1.5 lần
        >>> calculate_underdog_boost(50, 200)
        (1.3, 1.0)  # Phe A được boost 1.3 lần
        >>> calculate_underdog_boost(100, 100)
        (1.0, 1.0)  # Không boost
    """
    if active_viewers_a == 0 or active_viewers_b == 0:
        return 1.0, 1.0
    
    ratio = max(active_viewers_a, active_viewers_b) / min(active_viewers_a, active_viewers_b)
    
    if ratio > boost_threshold_high:
        # Chênh lệch cực lớn
        if active_viewers_a < active_viewers_b:
            return boost_factor_high, 1.0
        else:
            return 1.0, boost_factor_high
    elif ratio > boost_threshold_medium:
        # Chênh lệch lớn
        if active_viewers_a < active_viewers_b:
            return boost_factor_medium, 1.0
        else:
            return 1.0, boost_factor_medium
    else:
        # Chênh lệch bình thường
        return 1.0, 1.0