"""
Unit test cho các công thức tính toán.

Tại sao file này quan trọng?
- Các công thức là nghiệp vụ cốt lõi của game
- Nếu handicap hay delta_p sai, game mất công bằng
- Test dựa trên ví dụ từ đặc tả mục 5.6 để đảm bảo đúng yêu cầu
"""

import pytest
from app.formulas import calculate_handicap, calculate_delta_p, clamp_rope_position


class TestHandicap:
    """Test công thức handicap từ đặc tả mục 5.3."""

    def test_example_from_spec(self):
        """
        Ví dụ từ đặc tả mục 5.6:
        Phe A có 200 viewer, phe B có 50 viewer.
        H_A = sqrt(70/220) ≈ 0.56 → kẹp lên 0.7
        H_B = sqrt(220/70) ≈ 1.77 → kẹp xuống 1.4
        """
        h_a = calculate_handicap(200, 50)
        h_b = calculate_handicap(50, 200)

        assert h_a == pytest.approx(0.7, abs=0.01), \
            f"Phe đông (200 viewer) phải bị kẹp ở 0.7, nhận được {h_a}"
        assert h_b == pytest.approx(1.4, abs=0.01), \
            f"Phe ít (50 viewer) phải được kẹp ở 1.4, nhận được {h_b}"

    def test_equal_viewers_no_handicap(self):
        """Hai phe bằng nhau → handicap = 1.0 (không bù trừ)."""
        result = calculate_handicap(100, 100)
        assert result == pytest.approx(1.0, abs=0.001)

    def test_handicap_never_below_min(self):
        """Handicap không bao giờ thấp hơn handicap_min."""
        # Phe cực đông vs phe cực ít
        result = calculate_handicap(10000, 1, handicap_min=0.7, handicap_max=1.4)
        assert result >= 0.7

    def test_handicap_never_above_max(self):
        """Handicap không bao giờ vượt handicap_max."""
        # Phe cực ít vs phe cực đông
        result = calculate_handicap(1, 10000, handicap_min=0.7, handicap_max=1.4)
        assert result <= 1.4

    def test_handicap_k_stabilizes_small_numbers(self):
        """
        Hằng k=20 giúp công thức ổn định khi số người nhỏ.
        1 viewer vs 2 viewer không nên có handicap quá lớn.
        """
        result = calculate_handicap(1, 2, handicap_k=20)
        # Nếu không có k: sqrt(2/1) = 1.41 (quá lớn)
        # Với k=20: sqrt(22/21) ≈ 1.02 (hợp lý)
        assert 1.0 <= result <= 1.1, \
            f"Hằng k phải làm ổn định handicap khi số người nhỏ, nhận {result}"

    def test_larger_phe_gets_lower_handicap(self):
        """Phe đông hơn luôn có handicap thấp hơn hoặc bằng."""
        h_small = calculate_handicap(50, 200)
        h_large = calculate_handicap(200, 50)
        assert h_small >= h_large

    def test_zero_viewers(self):
        """Trường hợp biên: 0 viewer vẫn không gây lỗi."""
        result = calculate_handicap(0, 0)
        # (0+20)/(0+20) = 1, sqrt(1) = 1
        assert result == pytest.approx(1.0)


class TestDeltaP:
    """Test công thức delta P từ đặc tả mục 5.2."""

    def test_example_from_spec(self):
        """
        Ví dụ từ đặc tả mục 5.6:
        F_A = 105, F_B = 126, M = 40, S = 50
        ΔP = 40 × (105 − 126) / (105 + 126 + 50) = 40 × (−21) / 281 ≈ −2.99
        """
        delta = calculate_delta_p(105, 126, step_max=40, smooth=50)
        assert delta == pytest.approx(-2.99, abs=0.01), \
            f"Delta P phải ≈ -2.99 theo đặc tả, nhận {delta}"

    def test_equal_force_no_movement(self):
        """Hai phe lực bằng nhau → dây không di chuyển."""
        delta = calculate_delta_p(100, 100)
        assert delta == pytest.approx(0.0)

    def test_zero_force_no_movement(self):
        """Không có lực → dây không di chuyển."""
        delta = calculate_delta_p(0, 0)
        assert delta == pytest.approx(0.0)

    def test_delta_bounded_by_step_max(self):
        """Delta P không bao giờ vượt quá step_max."""
        # Phe A cực mạnh, phe B không có lực
        delta = calculate_delta_p(10000, 0, step_max=40, smooth=50)
        assert delta <= 40.0
        assert delta > 0  # Vẫn phải dương về phía A

    def test_smooth_dampens_small_forces(self):
        """
        Hằng số S làm mượt khi lực nhỏ.
        Với S=50, vài đơn vị lực không làm dây nhảy mạnh.
        """
        delta = calculate_delta_p(5, 0, step_max=40, smooth=50)
        # Không có S: 40 × 5/5 = 40 (quá lớn)
        # Với S=50: 40 × 5/55 ≈ 3.6 (mượt hơn)
        assert delta < 5.0, f"S phải làm mượt lực nhỏ, nhận {delta}"

    def test_direction_positive_when_a_stronger(self):
        """Phe A mạnh hơn → delta dương (dây về phía A)."""
        delta = calculate_delta_p(200, 100)
        assert delta > 0

    def test_direction_negative_when_b_stronger(self):
        """Phe B mạnh hơn → delta âm (dây về phía B)."""
        delta = calculate_delta_p(100, 200)
        assert delta < 0


class TestRopeClamp:
    """Test clamp vị trí dây trong biên [-rope_max, rope_max]."""

    def test_normal_movement(self):
        """Di chuyển bình thường trong biên."""
        result = clamp_rope_position(0, 50, rope_max=1000)
        assert result == 50

    def test_clamp_positive_boundary(self):
        """Không vượt quá +rope_max."""
        result = clamp_rope_position(980, 50, rope_max=1000)
        assert result == 1000

    def test_clamp_negative_boundary(self):
        """Không vượt quá -rope_max."""
        result = clamp_rope_position(-980, -50, rope_max=1000)
        assert result == -1000

    def test_property_always_in_bounds(self):
        """
        Property test: Với mọi giá trị đầu vào hợp lệ,
        kết quả luôn nằm trong [-rope_max, rope_max].
        """
        import random
        for _ in range(1000):
            current = random.uniform(-1000, 1000)
            delta = random.uniform(-100, 100)
            result = clamp_rope_position(current, delta, rope_max=1000)
            assert -1000 <= result <= 1000, \
                f"Dây vượt biên: current={current}, delta={delta}, result={result}"