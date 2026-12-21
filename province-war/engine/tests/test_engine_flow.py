"""
Test end-to-end (không cần Redis/PostgreSQL thật) cho WarEngine:
- Bể chờ tim, chọn phe qua tên tỉnh, cổ vũ +5 / cooldown 3s.
- Chống spam bình luận (trùng 10s, tối đa 20/phút).
- !que, !theo, !bxh, !status, !help, follow/share.
- Quà tặng tier 4 đẩy dây.
- Vòng đời LOBBY -> COUNTDOWN -> FIGHTING -> OVERTIME -> RESULT.
- Lệnh Admin: pause/resume/cancel + ack, chống trùng command_id.
- Snapshot extras: viewers, banned, champion, winner.
"""
import asyncio
import json
import time
import pytest

from app.config.game_config import GameConfig
from app.core.enums import MatchPhase, Side as SideEnum, EndReason
from app.core.region_resolver import RegionResolver
from app.core.viewer import ViewerState
from app.engine.war_engine import WarEngine


class FakeRedis:
    def __init__(self):
        self.data = {}
        self.sets = {}
        self.published = []
        self.lists = {}
        self.streams = []

    async def get(self, key):
        return self.data.get(key)

    async def set(self, key, value, ex=None, nx=False):
        if nx and key in self.data:
            return False
        self.data[key] = value
        return True

    async def delete(self, key):
        self.data.pop(key, None)

    async def publish(self, channel, message):
        self.published.append((channel, json.loads(message)))

    async def sismember(self, key, member):
        return member in self.sets.get(key, set())

    async def sadd(self, key, member):
        self.sets.setdefault(key, set()).add(member)

    async def lpop(self, key):
        queue = self.lists.get(key) or []
        return queue.pop(0) if queue else None

    async def xread(self, streams, count=1000, block=None):
        if not self.streams:
            return []
        batch, self.streams = self.streams, []
        return [("pw:s1:events", batch)]


class FakeRepo:
    def __init__(self):
        self.saved = []
        self.pg_snapshot = None
        self.profiles = None

    async def connect(self):
        pass

    async def close(self):
        pass

    async def load_regions(self):
        return [
            {"id": 1, "code": "HN", "name": "Hà Nội"},
            {"id": 2, "code": "HCM", "name": "TP.HCM"},
            {"id": 3, "code": "DN", "name": "Đà Nẵng"},
        ]

    async def load_region_aliases(self):
        return [
            {"region_id": 1, "alias_normalized": "ha noi"},
            {"region_id": 2, "alias_normalized": "tphcm"},
        ]

    async def load_match(self, match_id):
        return {
            "region_a_id": 1, "region_a_code": "HN", "region_a_name": "Hà Nội",
            "region_b_id": 2, "region_b_code": "HCM", "region_b_name": "TP.HCM",
            "account_id": 99,
        }

    async def update_config_snapshot(self, *a):
        pass

    async def update_match_started(self, *a):
        pass

    async def save_match_result(self, match):
        self.saved.append(("result", match.winner))

    async def save_contributions(self, match):
        self.saved.append(("contrib", match.match_id))

    async def save_skill_activations(self, match, activations, states):
        self.saved.append(("skills", len(activations)))

    async def upsert_viewer_profiles(self, account_id, profiles):
        self.profiles = profiles

    async def save_pg_snapshot(self, match_id, snapshot):
        self.pg_snapshot = snapshot

    async def load_pg_snapshot(self, match_id):
        return self.pg_snapshot


def make_engine():
    cfg = GameConfig(database_url="", redis_url="redis://localhost:6379/0",
                     min_active_viewers=0)
    eng = WarEngine("s1", "m1", cfg)
    eng.redis = FakeRedis()
    eng.repo = FakeRepo()
    eng.snapshot_manager.redis = eng.redis
    eng.resolver = RegionResolver(
        [(1, "HN", "Hà Nội"), (2, "HCM", "TP.HCM"), (3, "DN", "Đà Nẵng")],
        [],
    )
    eng.region_side = {1: SideEnum.A, 2: SideEnum.B}
    eng.region_codes = {1: "HN", 2: "HCM"}
    eng.match.side_a.region_id, eng.match.side_a.region_name = 1, "Hà Nội"
    eng.match.side_b.region_id, eng.match.side_b.region_name = 2, "TP.HCM"
    eng.match.config_snapshot = eng._config_snapshot()
    return eng


def ev(event_type, viewer_id, payload=None, event_id=None, name=None):
    return {
        "type": event_type,
        "event_id": event_id or f"e-{time.time_ns()}",
        "viewer": {"platform_user_id": viewer_id,
                   "display_name": name or viewer_id},
        "payload": payload or {},
    }


def start_fighting(eng):
    eng.match.transition_to(MatchPhase.FIGHTING, 150)
    eng.fight_started_at = time.time()


class TestViewerFlow:
    def test_like_no_side_goes_to_pending_pool(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng._apply_event(ev("like", "u1", {"count": 10}))
        v = eng.viewers["u1"]
        assert v.side is None and v.pending_likes == 10
        assert eng.match.side_a.total_likes == 0

    def test_pending_pool_cap_100(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng._apply_event(ev("like", "u1", {"count": 150}))
        assert eng.viewers["u1"].pending_likes == 100

    def test_comment_province_joins_and_flushes_pending(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng._apply_event(ev("like", "u1", {"count": 8}))
        eng._apply_event(ev("comment", "u1", {"text": "hà nội"}))
        v = eng.viewers["u1"]
        assert v.side == "A" and v.home_region_id == 1
        assert v.pending_likes == 0
        assert eng.match.side_a.total_likes == 8
        assert "u1" in eng.match.side_a.viewers

    def test_comment_alias_and_fuzzy(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng._apply_event(ev("comment", "u1", {"text": "TpHCM"}))
        assert eng.viewers["u1"].side == "B"
        eng._apply_event(ev("comment", "u2", {"text": "ha noi"}))
        assert eng.viewers["u2"].side == "A"
        # Sai 1 ký tự, tên đủ dài
        eng._apply_event(ev("comment", "u3", {"text": "Hà Nộj"}))
        assert eng.viewers["u3"].side == "A"

    def test_non_region_comment_ignored(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng._apply_event(ev("comment", "u1", {"text": "xin chào cả nhà"}))
        assert "u1" not in eng.viewers or eng.viewers["u1"].side is None

    def test_cheer_plus_5_and_cooldown_3s(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        start_fighting(eng)
        eng._apply_event(ev("comment", "u1", {"text": "Hà Nội"}))
        base = eng.match.side_a.raw_force
        eng._apply_event(ev("comment", "u1", {"text": "HN"}))
        assert eng.match.side_a.raw_force == base + 5
        eng._apply_event(ev("comment", "u1", {"text": "ha noi"}))
        assert eng.match.side_a.raw_force == base + 5  # cooldown 3s

    def test_duplicate_comment_content_within_10s_ignored(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng._apply_event(ev("comment", "u1", {"text": "Hà Nội"}))
        merged = eng.spectate = None
        eng._apply_event(ev("comment", "u1", {"text": "hà nội"}))
        assert eng.viewers["u1"].recent_comments["ha noi"] > 0

    def test_comment_rate_limit_20_per_minute(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        v = eng._get_viewer("u1")
        for i in range(25):
            eng._apply_event(ev("comment", "u1",
                                {"text": f"Hà Nội {i}"}))
        assert len(v.comment_times) <= 20

    def test_follow_and_share_once(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng._apply_event(ev("comment", "u1", {"text": "Hà Nội"}))
        base = eng.match.side_a.raw_force
        eng._apply_event(ev("follow", "u1"))
        eng._apply_event(ev("follow", "u1"))
        assert eng.match.side_a.raw_force == base + 50
        eng._apply_event(ev("share", "u1"))
        eng._apply_event(ev("share", "u1"))
        assert eng.match.side_a.raw_force == base + 150

    def test_like_cap_15_per_tick(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng._apply_event(ev("comment", "u1", {"text": "Hà Nội"}))
        start_fighting(eng)
        eng.match.side_a.reset_tick()
        eng._apply_event(ev("like", "u1", {"count": 20}))
        eng._apply_event(ev("like", "u1", {"count": 20}))
        assert eng.match.side_a.raw_force == 15

    def test_gift_tier4_pushes_rope(self):
        eng = make_engine()
        start_fighting(eng)
        eng._apply_event(ev("comment", "u1", {"text": "Hà Nội"}))
        eng.match.rope.position = 500
        eng._apply_event(ev("gift", "u1", {"coins": 500}, event_id="g1"))
        assert eng.match.rope.position == pytest.approx(620.0)
        assert eng.match.side_a.viewer_contributions["u1"]["gift_coins"] == 500
        asyncio.run(eng._flush_outbox())
        skill_events = [e for _, e in eng.redis.published
                        if e["type"] == "war.skill.activated"]
        assert len(skill_events) == 1 and skill_events[0]["tier"] == 4

    def test_cmd_theo_in_lobby(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng._apply_event(ev("comment", "u1", {"text": "!theo B"}))
        assert eng.viewers["u1"].side == "B"

    def test_cmd_theo_switch_once_in_first_20s(self):
        eng = make_engine()
        start_fighting(eng)
        eng._apply_event(ev("comment", "u1", {"text": "Hà Nội"}))
        assert eng.viewers["u1"].side == "A"
        eng._apply_event(ev("comment", "u1", {"text": "!theo B"}))
        assert eng.viewers["u1"].side == "B"
        assert "u1" not in eng.match.side_a.viewers
        assert "u1" in eng.match.side_b.viewers
        # Không thể đổi lần 2
        eng._apply_event(ev("comment", "u1", {"text": "!theo A"}))
        assert eng.viewers["u1"].side == "B"
        # Sau 20s cũng không thể đổi
        eng.fight_started_at = time.time() - 30
        eng.viewers["u1"].side_change_used = False
        eng._apply_event(ev("comment", "u1", {"text": "!theo A"}))
        assert eng.viewers["u1"].side == "B"

    def test_cmd_que_sets_home_and_joins(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng._apply_event(ev("comment", "u1", {"text": "!que Đà Nẵng"}))
        v = eng.viewers["u1"]
        assert v.home_region_id == 3 and v.side is None
        eng._apply_event(ev("comment", "u2", {"text": "!que Hà Nội"}))
        assert eng.viewers["u2"].side == "A"

    def test_cmd_que_cooldown_24h(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng._apply_event(ev("comment", "u1", {"text": "!que Hà Nội"}))
        eng._apply_event(ev("comment", "u1", {"text": "!que Đà Nẵng"}))
        assert eng.viewers["u1"].home_region_id == 1
        eng.viewers["u1"].home_changed_at -= 25 * 3600
        eng._apply_event(ev("comment", "u1", {"text": "!que Đà Nẵng"}))
        assert eng.viewers["u1"].home_region_id == 3

    def test_cmd_bxh_status_help(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng._apply_event(ev("comment", "u1", {"text": "!help"}))
        eng._apply_event(ev("comment", "u1", {"text": "!status"}))
        eng._apply_event(ev("comment", "u1", {"text": "!bxh"}))
        asyncio.run(eng._flush_outbox())
        kinds = [e["kind"] for _, e in eng.redis.published
                 if e["type"] == "war.notice"]
        assert {"help", "status", "leaderboard"} <= set(kinds)

    def test_banned_viewer_ignored(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng.banned_viewers.add("u1")
        eng._apply_event(ev("comment", "u1", {"text": "Hà Nội"}))
        assert "u1" not in eng.viewers


class TestLifecycle:
    def test_transitions(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.LOBBY, 25)
        eng.match.time_left = 0
        asyncio.run(eng._advance_phase())
        assert eng.match.phase == MatchPhase.COUNTDOWN
        eng.match.time_left = 0
        asyncio.run(eng._advance_phase())
        assert eng.match.phase == MatchPhase.FIGHTING
        # Hết giờ gần giữa -> OVERTIME
        eng.match.time_left = 0
        eng.match.rope.position = 50
        asyncio.run(eng._check_end_conditions())
        assert eng.match.phase == MatchPhase.OVERTIME
        # Hết hiệp phụ -> RESULT
        eng.match.time_left = 0
        eng.match.rope.position = 80
        asyncio.run(eng._check_end_conditions())
        assert eng.match.phase == MatchPhase.RESULT
        assert eng.match.winner == SideEnum.A
        assert eng.match.end_reason == EndReason.OVERTIME_TIMEOUT
        assert eng.champion["region_id"] == 1

    def test_timeout_outside_center_ends_directly(self):
        eng = make_engine()
        start_fighting(eng)
        eng.match.time_left = 0
        eng.match.rope.position = -300
        asyncio.run(eng._check_end_conditions())
        assert eng.match.phase == MatchPhase.RESULT
        assert eng.match.winner == SideEnum.B
        assert eng.match.end_reason == EndReason.TIMEOUT

    def test_ko_ends_match(self):
        eng = make_engine()
        start_fighting(eng)
        eng.match.rope.position = 1000
        asyncio.run(eng._check_end_conditions())
        assert eng.match.phase == MatchPhase.RESULT
        assert eng.match.winner == SideEnum.A
        assert eng.match.end_reason == EndReason.KO

    def test_events_ignored_in_result(self):
        eng = make_engine()
        eng.match.transition_to(MatchPhase.RESULT, 12)
        eng._apply_event(ev("comment", "u1", {"text": "Hà Nội"}))
        assert "u1" not in eng.viewers

    def test_result_persists_and_deletes_snapshot(self):
        eng = make_engine()
        asyncio.run(eng.redis.set("pw:s1:snapshot", "x"))
        start_fighting(eng)
        eng.match.rope.position = 1000
        asyncio.run(eng._check_end_conditions())
        assert ("result", SideEnum.A) in eng.repo.saved
        assert any(s[0] == "contrib" for s in eng.repo.saved)
        assert asyncio.run(eng.redis.get("pw:s1:snapshot")) is None

    def test_cancel_does_not_touch_champion(self):
        eng = make_engine()
        start_fighting(eng)
        asyncio.run(eng._cancel_match(EndReason.ADMIN_CANCEL))
        assert eng.match.phase == MatchPhase.CANCELLED
        assert eng.champion["region_id"] is None
        assert any(e["type"] == "war.match.ended"
                   for _, e in eng.redis.published)

    def test_snapshot_restore_extras(self):
        eng = make_engine()
        eng.viewers["u1"] = ViewerState(
            viewer_id="u1", display_name="An", home_region_id=1, side="A",
            pending_likes=0,
        )
        eng.banned_viewers.add("bad")
        eng.match.transition_to(MatchPhase.FIGHTING, 100)
        asyncio.run(eng._snapshot_now())
        eng.repo.pg_snapshot["match_id"] = "m1"

        eng2 = make_engine()
        eng2._restore_extras(eng.repo.pg_snapshot)
        assert eng2.viewers["u1"].side == "A"
        assert "bad" in eng2.banned_viewers

    def test_winner_restored_from_snapshot(self):
        eng = make_engine()
        start_fighting(eng)
        eng.match.rope.position = 1000
        asyncio.run(eng._check_end_conditions())
        snap = eng.snapshot_manager.build_snapshot(
            eng.match, eng.last_stream_id, eng.skill_manager.to_dict(),
            eng._snapshot_extras(),
        )
        eng2 = make_engine()
        eng2.match, _, states = eng2.snapshot_manager.restore_match(snap)
        eng2._restore_extras(snap)
        assert eng2.match.winner == SideEnum.A
        assert eng2.match.end_reason == EndReason.KO


class TestAdminCommands:
    def _command(self, eng, cmd):
        eng.redis.lists.setdefault("pw:s1:commands", []).append(
            json.dumps(cmd))

    def test_pause_resume(self):
        eng = make_engine()
        start_fighting(eng)
        eng.match.time_left = 80
        self._command(eng, {"command_id": "c1", "type": "war.match.pause"})
        asyncio.run(eng._process_commands())
        assert eng.match.phase == MatchPhase.PAUSED
        self._command(eng, {"command_id": "c2", "type": "war.match.resume"})
        asyncio.run(eng._process_commands())
        assert eng.match.phase == MatchPhase.FIGHTING
        assert eng.match.time_left == 80
        acks = [e for _, e in eng.redis.published
                if e["type"] == "war.command.ack"]
        assert [a["status"] for a in acks] == ["ok", "ok"]

    def test_duplicate_command_id_ignored(self):
        eng = make_engine()
        start_fighting(eng)
        self._command(eng, {"command_id": "c1", "type": "war.match.pause"})
        self._command(eng, {"command_id": "c1", "type": "war.match.pause"})
        asyncio.run(eng._process_commands())
        acks = [e for _, e in eng.redis.published
                if e["type"] == "war.command.ack"]
        assert len(acks) == 1
        assert eng.match.phase == MatchPhase.PAUSED

    def test_cancel_and_ban(self):
        eng = make_engine()
        start_fighting(eng)
        eng._apply_event(ev("comment", "u1", {"text": "Hà Nội"}))
        self._command(eng, {"command_id": "c1", "type": "war.viewer.ban",
                            "payload": {"viewer_id": "u1"}})
        asyncio.run(eng._process_commands())
        assert "u1" in eng.banned_viewers
        assert "u1" not in eng.match.side_a.viewers
        self._command(eng, {"command_id": "c2", "type": "war.match.cancel"})
        asyncio.run(eng._process_commands())
        assert eng.match.phase == MatchPhase.CANCELLED
        assert eng._stop_requested

    def test_config_update_writes_next_config(self):
        eng = make_engine()
        self._command(eng, {"command_id": "c1", "type": "war.config.update",
                            "payload": {"config": {"fight_s": 120,
                                                   "database_url": "x"}}})
        asyncio.run(eng._process_commands())
        raw = asyncio.run(eng.redis.get("pw:s1:next_config"))
        saved = json.loads(raw)
        assert saved["fight_s"] == 120 and "database_url" not in saved
