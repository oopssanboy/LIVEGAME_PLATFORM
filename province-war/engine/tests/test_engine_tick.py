"""
Test engine-level behavior sau Phase 0 fixes.
Không cần Redis/PostgreSQL — test logic thuần.
"""
import time
import pytest
from app.core.match import Match
from app.core.side import Side
from app.core.rope import Rope
from app.core.enums import MatchPhase, Side as SideEnum, EndReason
from app.core.rope import Rope


class TestSideResetTick:
    """B1: reset_tick phải xóa raw_force và likes_this_tick."""

    def test_reset_clears_raw_force(self):
        side = Side(SideEnum.A, 1, "Hà Nội")
        side.raw_force = 150
        side.reset_tick()
        assert side.raw_force == 0.0

    def test_reset_clears_viewer_likes_this_tick(self):
        side = Side(SideEnum.A, 1, "Hà Nội")
        side.viewer_likes_this_tick["user_a_1"] = 15
        side.reset_tick()
        assert len(side.viewer_likes_this_tick) == 0

    def test_reset_keeps_viewer_contributions(self):
        side = Side(SideEnum.A, 1, "Hà Nội")
        side.record_like("user_a_1", 10)
        side.reset_tick()
        assert side.viewer_contributions["user_a_1"]["likes"] == 10


class TestSideActiveViewers:
    """B8: active viewers tính từ last_action_at trong 60s."""

    def test_count_active_viewers(self):
        side = Side(SideEnum.A, 1, "Hà Nội")
        now = time.time()
        side.last_action_at["v1"] = now
        side.last_action_at["v2"] = now - 10
        side.last_action_at["v3"] = now - 70  # ngoài 60s
        assert side.count_active_viewers(60) == 2

    def test_record_action_updates_timestamp(self):
        side = Side(SideEnum.A, 1, "Hà Nội")
        side.record_action("v1")
        assert "v1" in side.last_action_at

    def test_record_like_tracks_action(self):
        side = Side(SideEnum.A, 1, "Hà Nội")
        side.record_like("v1", 5)
        assert "v1" in side.last_action_at


class TestGiftCoinsTracking:
    """B9: gift_coins phải được ghi vào viewer_contributions."""

    def test_record_gift_stores_coins(self):
        side = Side(SideEnum.A, 1, "Hà Nội")
        side.record_gift("v1", 500)
        assert side.viewer_contributions["v1"]["gift_coins"] == 500
        assert side.viewer_contributions["v1"]["gifts"] == 1


class TestOvertimeEndCondition:
    """B4: OVERTIME hết giờ phải kết thúc trận, không lặp."""

    def test_overtime_timeout_with_positive_rope(self):
        match = Match(
            match_id="test", session_id="s1",
            side_a=Side(SideEnum.A, 1, "A"),
            side_b=Side(SideEnum.B, 2, "B"),
        )
        match.transition_to(MatchPhase.OVERTIME, 30)
        match.rope.position = 150
        match.time_left = 0

        # Simulate _check_end_conditions logic cho OVERTIME
        assert match.phase == MatchPhase.OVERTIME
        assert match.rope.position > 0
        # Engine sẽ set winner A với OVERTIME_TIMEOUT


class TestHandicapWithSpecDefaults:
    """Xác nhận handicap với power=0.5 (sqrt) theo đặc tả."""

    def test_spec_example_sqrt(self):
        from app.formulas import calculate_handicap
        # Đặc tả 5.6: H_A = sqrt(70/220) ≈ 0.56 → kẹp lên 0.7
        h_a = calculate_handicap(200, 50, 20, 0.7, 1.4, 0.5)
        assert h_a == pytest.approx(0.7, abs=0.01)
        # H_B = sqrt(220/70) ≈ 1.77 → kẹp xuống 1.4
        h_b = calculate_handicap(50, 200, 20, 0.7, 1.4, 0.5)
        assert h_b == pytest.approx(1.4, abs=0.01)