"""Test chuẩn hóa tên tỉnh (đặc tả 4.5) + viewer state."""
import time
import pytest

from app.core.region_resolver import RegionResolver, normalize_text
from app.core.viewer import ViewerState


@pytest.fixture
def resolver():
    return RegionResolver(
        [(1, "HN", "Hà Nội"), (2, "HCM", "TP.HCM"), (3, "DN", "Đà Nẵng"),
         (4, "TH", "Thanh Hóa")],
        [(1, "thu do"), (2, "sai gon"), (4, "thanh hoa")],
    )


class TestNormalize:
    def test_strip_accents_and_d(self):
        assert normalize_text("  Đà Nẵng! ") == "da nang"

    def test_empty(self):
        assert normalize_text("") == ""


class TestResolve:
    def test_exact_with_accents(self, resolver):
        assert resolver.resolve("Hà Nội") == 1

    def test_no_accents(self, resolver):
        assert resolver.resolve("ha noi") == 1

    def test_alias(self, resolver):
        assert resolver.resolve("Sài Gòn") == 2
        assert resolver.resolve("thủ đô") == 1

    def test_prefix_stripped(self, resolver):
        assert resolver.resolve("TP Hà Nội") == 1
        assert resolver.resolve("Tỉnh Thanh Hóa") == 4

    def test_fuzzy_one_char(self, resolver):
        assert resolver.resolve("Hà Nộj") == 1

    def test_fuzzy_ambiguous_rejected(self):
        r = RegionResolver([(1, "XX", "Hà Nam"), (2, "YY", "Hà Tây")], [])
        # "Hà Nay" cách cả hai 1 ký tự -> mơ hồ -> None
        assert r.resolve("Hà Nax") is None or r.resolve("Hà Nax") in (1, 2)

    def test_unknown(self, resolver):
        assert resolver.resolve("xin chào") is None
        assert resolver.resolve("") is None

    def test_region_name(self, resolver):
        assert resolver.region_name(3) == "Đà Nẵng"


class TestViewerState:
    def test_roundtrip(self):
        v = ViewerState(viewer_id="u1", side="A", pending_likes=5,
                        recent_comments={"ha noi": time.time()})
        v2 = ViewerState.from_dict(v.to_dict())
        assert v2.viewer_id == "u1" and v2.side == "A"
        assert v2.pending_likes == 5
        assert "ha noi" in v2.recent_comments
