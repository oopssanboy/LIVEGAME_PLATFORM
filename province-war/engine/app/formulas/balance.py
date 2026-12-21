"""
Công thức cân bằng trận đấu (đặc tả mục 5.2 và 5.5).

Tại sao tách file này?
- Trước đây comeback/golden hour/overtime chỉ tồn tại trong simulator,
  không có trong engine. Kết quả mô phỏng KHÔNG đại diện cho game thật.
- File này là NGUỒN DUY NHẤT (single source of truth) cho cả engine
  lẫn simulator. Sửa một chỗ, cả hai cùng đúng.
"""


def apply_comeback(
    force_a: float,
    force_b: float,
    rope_position: float,
    threshold: int = 700,
    factor: float = 0.85,
) -> tuple[float, float]:
    """
    Giảm lực của phe DẪN trước khi dây lệch quá xa (đặc tả 5.2).

    Nhận cả hai lực cùng lúc để đảm bảo CHỈ phe dẫn bị giảm.
    Thiết kế cũ (nhận 1 lực) đã gây bug giảm cả hai phe.

    Args:
        force_a: Lực thực phe A (sau handicap và kỹ năng).
        force_b: Lực thực phe B.
        rope_position: Vị trí dây hiện tại (dương = A dẫn).
        threshold: Ngưỡng |P| kích hoạt (đặc tả: 700).
        factor: Hệ số nhân cho phe dẫn (đặc tả: 0.85).

    Returns:
        (force_a, force_b) đã điều chỉnh.
    """
    if abs(rope_position) <= threshold:
        return force_a, force_b
    if rope_position > 0:
        # Phe A đang dẫn → chỉ giảm lực A
        return force_a * factor, force_b
    # Phe B đang dẫn → chỉ giảm lực B
    return force_a, force_b * factor


def apply_golden_hour(
    raw_force: float,
    time_left: int,
    golden_hour_seconds: int = 20,
    factor: float = 1.25,
) -> float:
    """
    Giờ vàng: nhân lực thô trong những giây cuối của FIGHTING.

    Đặc tả 5.5: "Trong 20 giây cuối của FIGHTING có Giờ vàng:
    lực từ tim ×1.25, nhằm kích thích người xem thả tim đúng lúc cao điểm."

    Lưu ý: chỉ áp dụng trong phase FIGHTING, không áp dụng trong
    OVERTIME (OVERTIME đã có multiplier riêng 1.25).

    Args:
        raw_force: Lực thô của phe (trước handicap).
        time_left: Số giây còn lại của trận.
        golden_hour_seconds: Số giây cuối được coi là giờ vàng.
        factor: Hệ số nhân (mặc định 1.25).

    Returns:
        Lực thô đã nhân hệ số nếu đang trong giờ vàng.
    """
    if time_left <= golden_hour_seconds:
        return raw_force * factor
    return raw_force


def apply_overtime_multiplier(force: float, is_overtime: bool, factor: float = 1.25) -> float:
    """
    Nhân lực trong hiệp phụ để dây di chuyển nhanh hơn.

    Đặc tả 5.5: "Trong OVERTIME mọi hệ số lực nhân thêm 1.25
    để dây di chuyển nhanh hơn và kịch tính hơn."

    Args:
        force: Lực thực của phe.
        is_overtime: Trận đang trong OVERTIME không.
        factor: Hệ số nhân (mặc định 1.25).

    Returns:
        Lực đã nhân nếu đang overtime.
    """
    if is_overtime:
        return force * factor
    return force