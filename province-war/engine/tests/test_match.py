"""
Test vòng đời trận đấu và logic Rope.
"""

import pytest
from app.core.match import Match
from app.core.side import Side
from app.core.rope import Rope
from app.core.enums import MatchPhase, Side as SideEnum, EndReason


class TestRope:
    """Test logic dây kéo co."""

    def test_initial_position(self):
        """Dây bắt đầu ở giữa (0)."""
        rope = Rope()
        assert rope.position == 0.0

    def test_ko_at_positive_boundary(self):
        """Đạt +1000 là KO."""
        rope = Rope(rope_max=1000)
        rope.update(1000)
        assert rope.is_ko
        assert rope.winning_side == 'A'

    def test_ko_at_negative_boundary(self):
        """Đạt -1000 là KO."""
        rope = Rope(rope_max=1000)
        rope.update(-1000)
        assert rope.is_ko
        assert rope.winning_side == 'B'

    def test_not_ko_below_boundary(self):
        """Chưa đến biên thì chưa KO."""
        rope = Rope(rope_max=1000)
        rope.update(999)
        assert not rope.is_ko

    def test_near_center(self):
        """|P| < 100 được coi là gần giữa (để vào hiệp phụ)."""
        rope = Rope()
        rope.update(50)
        assert rope.is_near_center

        rope.update(100)  # P = 150
        assert not rope.is_near_center

    def test_reset(self):
        """Reset đưa dây về giữa."""
        rope = Rope()
        rope.update(500)
        rope.reset()
        assert rope.position == 0.0


class TestMatch:
    """Test vòng đời trận."""

    @pytest.fixture
    def sample_match(self):
        """Tạo match mẫu để test."""
        return Match(
            match_id="test-001",
            session_id="session-001",
            side_a=Side(SideEnum.A, 1, "Hà Nội"),
            side_b=Side(SideEnum.B, 2, "TP.HCM"),
        )

    def test_initial_phase_is_lobby(self, sample_match):
        """Trận mới bắt đầu ở LOBBY."""
        assert sample_match.phase == MatchPhase.LOBBY

    def test_transition_to_fighting(self, sample_match):
        """Chuyển sang FIGHTING với thời gian."""
        sample_match.transition_to(MatchPhase.FIGHTING, duration=150)
        assert sample_match.phase == MatchPhase.FIGHTING
        assert sample_match.time_left == 150

    def test_tick_decreases_time(self, sample_match):
        """Mỗi tick giảm 1 giây."""
        sample_match.transition_to(MatchPhase.FIGHTING, duration=10)
        sample_match.tick()
        assert sample_match.time_left == 9

    def test_tick_does_not_go_negative(self, sample_match):
        """Thời gian không âm."""
        sample_match.transition_to(MatchPhase.FIGHTING, duration=0)
        sample_match.tick()
        assert sample_match.time_left == 0

    def test_version_increments(self, sample_match):
        """Version tăng sau mỗi thay đổi."""
        v1 = sample_match.version
        sample_match.tick()
        assert sample_match.version == v1 + 1

    def test_set_winner_ends_match(self, sample_match):
        """Đặt kết quả chuyển trận sang RESULT."""
        sample_match.set_winner(SideEnum.A, EndReason.KO)
        assert sample_match.is_finished()
        assert sample_match.winner == SideEnum.A
        assert sample_match.end_reason == EndReason.KO

    def test_get_side(self, sample_match):
        """Lấy đúng Side theo enum."""
        side_a = sample_match.get_side(SideEnum.A)
        assert side_a.region_name == "Hà Nội"

        side_b = sample_match.get_side(SideEnum.B)
        assert side_b.region_name == "TP.HCM"


class TestSide:
    """Test logic phe."""

    @pytest.fixture
    def side(self):
        return Side(SideEnum.A, 1, "Hà Nội")

    def test_add_viewer(self, side):
        """Thêm viewer vào phe."""
        side.add_viewer("user1")
        assert side.has_viewer("user1")

    def test_remove_viewer(self, side):
        """Xóa viewer khỏi phe."""
        side.add_viewer("user1")
        side.remove_viewer("user1")
        assert not side.has_viewer("user1")

    def test_reset_tick(self, side):
        """Reset tick xóa dữ liệu tạm."""
        side.raw_force = 100
        side.effective_force = 95
        side.viewer_likes_this_tick["user1"] = 10
        side.reset_tick()

        assert side.raw_force == 0.0
        assert side.effective_force == 0.0
        assert len(side.viewer_likes_this_tick) == 0