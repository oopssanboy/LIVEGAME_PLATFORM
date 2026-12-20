"""
Delta P formula - Tính độ dịch chuyển của dây mỗi tick.

Công thức từ đặc tả mục 5.2:
ΔP = M × (F_A − F_B) / (F_A + F_B + S)
P = clamp(P + ΔP, -1000, +1000)

Tại sao cần công thức này?
- Chuyển đổi lực kéo thành độ dịch chuyển của dây
- Đảm bảo dây không vượt quá biên [-1000, 1000]
- Tạo cảm giác kéo co tự nhiên

Tại sao có S (smooth)?
- Khi ít người tương tác, F_A + F_B nhỏ
- Nếu không có S, vài lượt tim lẻ có thể làm dây giật mạnh
- S = 50 khiến dây nhích nhẹ khi ít người, mượt mà hơn

Tại sao có M (step_max)?
- Giới hạn độ dịch chuyển tối đa mỗi tick
- Với M = 40, một phe thắng áp đảo cần tối thiểu 25 giây để KO
- Tránh trận kết thúc quá nhanh
"""


def calculate_delta_p(
    force_a: float,
    force_b: float,
    step_max: int = 40,
    smooth: int = 50
) -> float:
    """
    Tính độ dịch chuyển của dây trong một tick.
    
    Args:
        force_a: Lực kéo của phe A (sau khi áp dụng handicap và kỹ năng)
        force_b: Lực kéo của phe B (sau khi áp dụng handicap và kỹ năng)
        step_max: Bước tối đa mỗi tick (M)
        smooth: Hằng số làm mượt (S)
    
    Returns:
        Độ dịch chuyển của dây (dương về phía A, âm về phía B)
    
    Example:
        >>> calculate_delta_p(105, 126)
        -2.99  # Dây nhích về phía B
        >>> calculate_delta_p(200, 100)
        13.33  # Dây nhích mạnh về phía A
        >>> calculate_delta_p(0, 0)
        0.0    # Không có lực, dây không di chuyển
    """
    # Tổng lực
    total_force = force_a + force_b + smooth
    
    if total_force == 0:
        # Tránh chia cho 0 (không nên xảy ra vì có + smooth)
        return 0.0
    
    # Chênh lệch lực
    force_diff = force_a - force_b
    
    # Tính delta P
    delta_p = step_max * force_diff / total_force
    
    return delta_p


def clamp_rope_position(current_p: float, delta_p: float, rope_max: int = 1000) -> float:
    """
    Cập nhật vị trí dây và kẹp vào biên cho phép.
    
    Args:
        current_p: Vị trí hiện tại của dây
        delta_p: Độ dịch chuyển trong tick này
        rope_max: Biên tối đa của dây (mặc định 1000)
    
    Returns:
        Vị trí mới của dây, nằm trong khoảng [-rope_max, rope_max]
    
    Example:
        >>> clamp_rope_position(0, 50)
        50
        >>> clamp_rope_position(980, 50)
        1000  # Bị kẹp ở biên
        >>> clamp_rope_position(-980, -50)
        -1000  # Bị kẹp ở biên
    """
    new_p = current_p + delta_p
    return max(-rope_max, min(rope_max, new_p))