"""
Test công thức cân bằng (đặc tả 5.2, 5.5).
Đảm bảo engine và simulator dùng chung một logic.
"""
import pytest
from app.formulas.balance import apply_comeback, apply_golden_hour, apply_overtime_multiplier


class TestComeback:
    """Đặc tả 5.2: khi |P| > 700, CHỈ phe dẫn bị nhân 0.85 lực."""

    def test_no_comeback_below_threshold(self):
        f_a, f_b = apply_comeback(100, 90, 500)
        assert f_a == 100
        assert f_b == 90

    def test_reduces_only_leader_when_a_leads(self):
        f_a, f_b = apply_comeback(100, 90, 750)
        assert f_a == pytest.approx(85.0)
        assert f_b == pytest.approx(90.0)  # phe đuổi KHÔNG bị giảm

    def test_reduces_only_leader_when_b_leads(self):
        f_a, f_b = apply_comeback(100, 90, -750)
        assert f_a == pytest.approx(100.0)  # phe đuổi KHÔNG bị giảm
        assert f_b == pytest.approx(76.5)

    def test_comeback_narrows_force_gap(self):
        """Hồi sức phải thu hẹp khoảng cách lực, không nới rộng."""
        f_a, f_b = apply_comeback(200, 50, 800)
        assert (f_a - f_b) < (200 - 50)


class TestGoldenHour:
    """Đặc tả 5.5: 20s cuối FIGHTING, lực từ tim ×1.25."""

    def test_no_boost_outside_golden_hour(self):
        assert apply_golden_hour(100, 30) == 100

    def test_boost_inside_golden_hour(self):
        result = apply_golden_hour(100, 15)
        assert result == pytest.approx(125.0)

    def test_boost_at_exact_boundary(self):
        result = apply_golden_hour(100, 20)
        assert result == pytest.approx(125.0)

    def test_boost_at_zero_time(self):
        result = apply_golden_hour(100, 0)
        assert result == pytest.approx(125.0)


class TestOvertimeMultiplier:
    """Đặc tả 5.5: OVERTIME nhân thêm 1.25."""

    def test_no_multiplier_outside_overtime(self):
        assert apply_overtime_multiplier(100, False) == 100

    def test_multiplier_during_overtime(self):
        result = apply_overtime_multiplier(100, True)
        assert result == pytest.approx(125.0)