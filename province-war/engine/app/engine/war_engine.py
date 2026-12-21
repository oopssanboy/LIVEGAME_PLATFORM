"""
War Engine - Authoritative Server của trận đấu.

Đặc tả: Đại Chiến Tỉnh Thành – Đặc tả thiết kế Game Module.

Chức năng:
- Vòng đời: LOBBY -> COUNTDOWN -> FIGHTING -> (OVERTIME) -> RESULT
  -> INTERMISSION. Admin có thể PAUSED từ LOBBY/FIGHTING... và CANCELLED.
- Tick 1 giây: gom sự kiện, tính lực, cập nhật dây (mục 5).
- Quê quán, chọn phe, lệnh bình luận (mục 4.3, 4.4).
- Chống trùng sự kiện (mục 9.6), chống spam bình luận (mục 13).
- Kỹ năng quà 5 cấp (mục 5.4), ngân sách 400 (mục 5.4).
- Snapshot + phục hồi (mục 14.2), fallback PostgreSQL.
- Lệnh Admin qua Redis list pw:{sid}:commands (mục 9.3).
"""
import asyncio
import json
import sys
import time
from dataclasses import asdict
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv
import redis.asyncio as aioredis

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from app.core.match import Match
from app.core.side import Side
from app.core.rope import Rope
from app.core.viewer import ViewerState
from app.core.region_resolver import RegionResolver, normalize_text
from app.core.enums import MatchPhase, Side as SideEnum, EndReason
from app.formulas import (
    calculate_handicap,
    calculate_underdog_boost,
    calculate_delta_p,
    apply_comeback,
    apply_golden_hour,
    apply_overtime_multiplier,
)
from app.config.game_config import GameConfig
from app.repository.postgres_repo import PostgresRepository
from app.engine.snapshot import SnapshotManager
from app.engine.skill_manager import SkillManager

load_dotenv()

ADMIN_COMMANDS = {
    "war.match.create",
    "war.match.start",
    "war.match.pause",
    "war.match.resume",
    "war.match.cancel",
    "war.config.update",
    "war.viewer.ban",
}

HELP_TEXT = (
    "Gõ tên tỉnh của bạn để chọn phe | !theo A/B | !que <tỉnh> | "
    "!bxh | !status | !help"
)


class WarEngine:
    """Quản lý vòng đời và logic của một trận đấu."""

    def __init__(self, session_id: str, match_id: str, config: GameConfig,
                 resolver: RegionResolver = None):
        self.session_id = session_id
        self.match_id = match_id
        self.config = config

        self.redis = aioredis.from_url(config.redis_url, decode_responses=True)
        self.repo = PostgresRepository(config.database_url)
        self.snapshot_manager = SnapshotManager(self.redis)
        self.skill_manager = SkillManager(config)

        self.match = Match(
            match_id=match_id,
            session_id=session_id,
            side_a=Side(SideEnum.A, 1, "Hà Nội"),
            side_b=Side(SideEnum.B, 2, "TP.HCM"),
            rope=Rope(rope_max=config.rope_max),
        )

        self.stream_key = f"pw:{session_id}:events"
        self.seen_key = f"pw:{session_id}:seen"
        self.commands_key = f"pw:{session_id}:commands"
        self.champion_key = f"pw:{session_id}:champion"
        self.next_config_key = f"pw:{session_id}:next_config"

        self.last_stream_id = '0-0'
        self.tick_count = 0

        self._current_h_a = 1.0
        self._current_h_b = 1.0
        self._current_boost_a = 1.0
        self._current_boost_b = 1.0

        # Lớp người chơi / chuẩn hóa tên tỉnh
        self.resolver = resolver or RegionResolver()
        self.region_side = {}          # region_id -> SideEnum
        self.region_codes = {}         # region_id -> code
        self.viewers = {}              # viewer_id -> ViewerState
        self.banned_viewers = set()

        # Vòng đời / phục hồi
        self.fight_started_at = None
        self.paused_phase = None
        self.paused_time_left = 0
        self.paused_at = None
        self.champion = {"region_id": None, "region_name": None,
                         "streak": 0, "must_rest": False}
        self.account_id = None
        self._stop_requested = False
        self._outbox = []

    # ================================================================
    # KHỞI ĐỘNG / PHỤC HỒI
    # ================================================================

    def _config_snapshot(self) -> dict:
        data = asdict(self.config)
        data.pop("database_url", None)
        data.pop("redis_url", None)
        return data

    async def _load_context(self):
        """Nạp thông tin trận + danh sách tỉnh/alias từ PostgreSQL."""
        try:
            regions = await self.repo.load_regions()
            aliases = await self.repo.load_region_aliases()
            if regions:
                self.resolver = RegionResolver(
                    [(r["id"], r["code"], r["name"]) for r in regions],
                    [(a["region_id"], a["alias_normalized"]) for a in aliases],
                )
        except Exception as e:
            print(f"⚠️  Không nạp được regions/aliases: {e}")

        try:
            row = await self.repo.load_match(self.match_id)
        except Exception as e:
            print(f"⚠️  Không đọc được trận từ DB: {e}")
            row = None

        if row:
            self.account_id = row.get("account_id")
            self.region_codes = {
                row["region_a_id"]: row["region_a_code"],
                row["region_b_id"]: row["region_b_code"],
            }
            self.match.side_a = Side(SideEnum.A, row["region_a_id"],
                                     row["region_a_name"])
            self.match.side_b = Side(SideEnum.B, row["region_b_id"],
                                     row["region_b_name"])

        self.region_side = {
            self.match.side_a.region_id: SideEnum.A,
            self.match.side_b.region_id: SideEnum.B,
        }
        self.match.config_snapshot = self._config_snapshot()

        # Nạp champion từ Redis (chuỗi thắng, mục 4.6)
        try:
            raw = await self.redis.get(self.champion_key)
            if raw:
                self.champion.update(json.loads(raw))
        except Exception:
            pass

    def _region_code(self, region_id: int) -> str:
        return self.region_codes.get(region_id, "")

    def _restore_extras(self, snapshot: dict) -> None:
        """Khôi phục registry viewer + các trường phụ từ snapshot."""
        snap = snapshot.get("extras") or snapshot
        viewers = snap.get("viewers") or {}
        self.viewers = {
            vid: ViewerState.from_dict(v)
            for vid, v in viewers.items()
        }
        self.banned_viewers = set(snap.get("banned_viewers") or [])
        if snap.get("champion"):
            self.champion.update(snap["champion"])
        if snap.get("config_snapshot"):
            self.match.config_snapshot = snap["config_snapshot"]
        self.fight_started_at = snap.get("fight_started_at")
        self.paused_phase = snap.get("paused_phase")
        self.paused_time_left = snap.get("paused_time_left", 0)
        self.paused_at = snap.get("paused_at")
        self.tick_count = snap.get("tick_count", 0)
        self.region_codes.update({
            int(k): v for k, v in (snap.get("region_codes") or {}).items()
        })
        if snap.get("region_codes"):
            self.region_side = {
                self.match.side_a.region_id: SideEnum.A,
                self.match.side_b.region_id: SideEnum.B,
            }
        # Khôi phục kết quả nếu snapshot ở phase RESULT
        winner = snap.get("winner")
        end_reason = snap.get("end_reason")
        if winner:
            try:
                self.match.winner = SideEnum[winner] if isinstance(winner, str) else winner
            except KeyError:
                pass
        if end_reason:
            try:
                self.match.end_reason = EndReason[end_reason]
            except KeyError:
                pass

    def _snapshot_extras(self) -> dict:
        return {
            "viewers": {vid: v.to_dict() for vid, v in self.viewers.items()},
            "banned_viewers": list(self.banned_viewers),
            "champion": self.champion,
            "config_snapshot": self.match.config_snapshot,
            "fight_started_at": self.fight_started_at,
            "paused_phase": self.paused_phase.name if self.paused_phase else None,
            "paused_time_left": self.paused_time_left,
            "paused_at": self.paused_at,
            "tick_count": self.tick_count,
            "region_codes": {str(k): v for k, v in self.region_codes.items()},
            "winner": self.match.winner.name if self.match.winner else None,
            "end_reason": self.match.end_reason.name if self.match.end_reason else None,
        }

    async def _snapshot_now(self) -> None:
        """Lưu snapshot Redis + bản dự phòng PostgreSQL."""
        extra = self._snapshot_extras()
        try:
            snapshot = await self.snapshot_manager.save_snapshot(
                self.match, self.last_stream_id,
                self.skill_manager.to_dict(), extra,
            )
        except Exception as e:
            print(f"⚠️  Lỗi lưu snapshot Redis: {e}")
            snapshot = self.snapshot_manager.build_snapshot(
                self.match, self.last_stream_id,
                self.skill_manager.to_dict(), extra,
            )
        try:
            await self.repo.save_pg_snapshot(self.match_id, snapshot)
        except Exception as e:
            print(f"⚠️  Lỗi lưu snapshot PostgreSQL: {e}")

    async def start(self):
        """Khởi động Engine: nạp trận, phục hồi nếu có, chạy vòng lặp."""
        print(f"⚙️  War Engine khởi động cho session: {self.session_id}")
        print(f"📋 Match ID: {self.match_id}")

        await self.repo.connect()
        print("✓ Đã kết nối PostgreSQL repository")

        await self._load_context()

        snapshot = None
        try:
            snapshot = await self.snapshot_manager.load_snapshot(self.session_id)
            if snapshot and snapshot.get("match_id") != self.match_id:
                snapshot = None
        except Exception as e:
            print(f"⚠️  Không đọc được snapshot Redis: {e}")

        if snapshot is None:
            try:
                snapshot = await self.repo.load_pg_snapshot(self.match_id)
                if snapshot and snapshot.get("match_id") != self.match_id:
                    snapshot = None
            except Exception as e:
                print(f"⚠️  Không đọc được snapshot PostgreSQL: {e}")

        if snapshot:
            age = SnapshotManager.snapshot_age_seconds(snapshot)
            if age > self.config.recovery_max_downtime_s:
                print(f"⚠️  Snapshot quá cũ ({age:.0f}s > "
                      f"{self.config.recovery_max_downtime_s}s) -> hủy trận")
                self.match, self.last_stream_id, skill_states = \
                    self.snapshot_manager.restore_match(snapshot)
                if skill_states:
                    self.skill_manager = SkillManager.from_dict(
                        skill_states, self.config)
                self._restore_extras(snapshot)
                await self._cancel_match(EndReason.CANCELLED,
                                         announce=False)
                await self.repo.close()
                return

            print(f"🔄 Tìm thấy snapshot ({age:.1f}s), khôi phục trận...")
            self.match, self.last_stream_id, skill_states = \
                self.snapshot_manager.restore_match(snapshot)
            if skill_states:
                self.skill_manager = SkillManager.from_dict(skill_states,
                                                            self.config)
            self._restore_extras(snapshot)
            # Thời gian engine downtime không tính vào giờ chơi
            if self.fight_started_at:
                self.fight_started_at += age
            print(f"✓ Đã khôi phục trận (phase={self.match.phase.name}, "
                  f"time_left={self.match.time_left}s)")
            await self._publish_event("war.notice", {
                "kind": "recovered",
                "text": "Trận đấu đã được phục hồi.",
            })
            if self.match.phase == MatchPhase.PAUSED:
                await self._resume_from_pause()
            else:
                await self._publish_event("war.phase.changed", {
                    "phase": self.match.phase.name,
                    "duration": self.match.time_left,
                })
        else:
            print("🆕 Không có snapshot, bắt đầu trận mới ở LOBBY")
            self.match.transition_to(MatchPhase.LOBBY, self.config.lobby_s)
            try:
                await self.repo.update_config_snapshot(
                    self.match_id, self.match.config_snapshot)
            except Exception as e:
                print(f"⚠️  Không ghi được config_snapshot: {e}")
            await self._publish_event("war.lobby.opened", {
                "phase": "LOBBY",
                "duration": self.config.lobby_s,
                "mode": "manual",
                "side_a": {
                    "region": self._region_code(self.match.side_a.region_id),
                    "name": self.match.side_a.region_name,
                    "region_id": self.match.side_a.region_id,
                },
                "side_b": {
                    "region": self._region_code(self.match.side_b.region_id),
                    "name": self.match.side_b.region_name,
                    "region_id": self.match.side_b.region_id,
                },
                "help": HELP_TEXT,
            })
            await self._snapshot_now()

        print(f"⚔️  TRẬN ĐẤU: {self.match.side_a.region_name} vs "
              f"{self.match.side_b.region_name}")
        print("-" * 80)

        try:
            await self._tick_loop()
        except asyncio.CancelledError:
            print("\n⚠️  Nhận tín hiệu dừng đột ngột, đang lưu snapshot cứu hộ...")
            try:
                await self._snapshot_now()
                print("✓ Đã lưu snapshot cứu hộ thành công.")
            except Exception as e:
                print(f"❌ Lỗi khi lưu snapshot cứu hộ: {e}")
        finally:
            await self.repo.close()
            print("✓ Đã đóng kết nối PostgreSQL repository")

    # ================================================================
    # VÒNG LẶP CHÍNH
    # ================================================================

    async def _tick_loop(self):
        """Vòng lặp chính, xử lý theo phase hiện tại."""
        while not self._stop_requested:
            tick_start = time.time()

            await self._process_commands()
            if self._stop_requested:
                break

            phase = self.match.phase

            if phase == MatchPhase.PAUSED:
                await self._sleep_remaining(tick_start)
                continue

            if phase in (MatchPhase.LOBBY, MatchPhase.COUNTDOWN,
                         MatchPhase.RESULT, MatchPhase.INTERMISSION):
                await self._consume_events()
                await self._flush_outbox()

                if phase == MatchPhase.LOBBY:
                    active = self._count_active_participants()
                    if active < self.config.min_active_viewers:
                        # Chưa đủ người: giữ LOBBY, không đếm ngược
                        await self._sleep_remaining(tick_start)
                        continue

                self.match.tick()
                if self.match.phase != MatchPhase.INTERMISSION:
                    self.match.version += 0  # version đã tăng trong tick()
                if self.match.time_left <= 0:
                    await self._advance_phase()

            elif phase in (MatchPhase.FIGHTING, MatchPhase.OVERTIME):
                self.match.side_a.reset_tick()
                self.match.side_b.reset_tick()

                pending_a = self.skill_manager.get_pending_cheer(SideEnum.A)
                pending_b = self.skill_manager.get_pending_cheer(SideEnum.B)
                self.match.side_a.raw_force += pending_a
                self.match.side_b.raw_force += pending_b

                await self._consume_events()
                await self._flush_outbox()

                if self.match.phase in (MatchPhase.FIGHTING, MatchPhase.OVERTIME):
                    self._process_tick()
                    self._print_state()
                    await self._publish_tick()
                    await self._check_end_conditions()

                if self.match.phase in (MatchPhase.FIGHTING, MatchPhase.OVERTIME):
                    self.match.tick()
                    self.skill_manager.tick()
                    if self.tick_count % 5 == 0:
                        await self._snapshot_now()

            elif phase in (MatchPhase.CANCELLED,):
                break

            await self._sleep_remaining(tick_start)

    async def _sleep_remaining(self, tick_start: float):
        elapsed = time.time() - tick_start
        sleep_time = max(0.0, (self.config.tick_ms / 1000.0) - elapsed)
        await asyncio.sleep(sleep_time)

    def _count_active_participants(self) -> int:
        now = time.time()
        cutoff = now - self.config.active_viewer_window_s
        return sum(
            1 for v in self.viewers.values()
            if v.last_activity_at >= cutoff
        )

    async def _advance_phase(self):
        """Chuyển phase khi hết thời gian của phase hiện tại."""
        phase = self.match.phase
        if phase == MatchPhase.LOBBY:
            self.match.transition_to(MatchPhase.COUNTDOWN,
                                     self.config.countdown_s)
            await self._publish_event("war.phase.changed", {
                "phase": "COUNTDOWN",
                "duration": self.config.countdown_s,
            })
            await self._snapshot_now()
        elif phase == MatchPhase.COUNTDOWN:
            await self._start_fighting()
        elif phase == MatchPhase.RESULT:
            self.match.transition_to(MatchPhase.INTERMISSION,
                                     self.config.intermission_s)
            await self._publish_event("war.phase.changed", {
                "phase": "INTERMISSION",
                "duration": self.config.intermission_s,
            })
        elif phase == MatchPhase.INTERMISSION:
            self._stop_requested = True

    async def _start_fighting(self):
        self.match.transition_to(MatchPhase.FIGHTING, self.config.fight_s)
        self.fight_started_at = time.time()
        await self._publish_event("war.match.started", {
            "phase": "FIGHTING",
            "duration": self.config.fight_s,
            "side_a": {
                "region": self._region_code(self.match.side_a.region_id),
                "name": self.match.side_a.region_name,
            },
            "side_b": {
                "region": self._region_code(self.match.side_b.region_id),
                "name": self.match.side_b.region_name,
            },
        })
        try:
            await self.repo.update_match_started(self.match_id)
        except Exception as e:
            print(f"⚠️  Không cập nhật được started_at: {e}")
        await self._snapshot_now()

    async def _enter_result(self, winner, reason: EndReason):
        """Kết thúc trận: RESULT (hoặc CANCELLED), lưu DB, xét chuỗi thắng."""
        if winner is None:
            self.match.winner = None
            self.match.end_reason = reason
            self.match.transition_to(MatchPhase.RESULT, self.config.result_s)
        else:
            self.match.set_winner(winner, reason)
            self.match.time_left = self.config.result_s

        await self._publish_match_ended()
        await self._flush_outbox()
        await self._update_champion(winner)
        await self._persist_result()
        try:
            await self.snapshot_manager.delete_snapshot(self.session_id)
        except Exception:
            pass

    async def _cancel_match(self, reason: EndReason, announce: bool = True):
        """Hủy trận: không tính thắng thua, không ảnh hưởng chuỗi thắng."""
        self.match.winner = None
        self.match.end_reason = reason
        self.match.phase = MatchPhase.CANCELLED
        self.match.time_left = 0
        self.match.version += 1
        if announce:
            await self._publish_match_ended()
            await self._flush_outbox()
        await self._persist_result()
        try:
            await self.snapshot_manager.delete_snapshot(self.session_id)
        except Exception:
            pass
        self._stop_requested = True

    async def _update_champion(self, winner):
        """Cập nhật chuỗi thắng (champion stays, mục 4.6)."""
        if winner is None or self.match.end_reason not in (
                EndReason.KO, EndReason.TIMEOUT, EndReason.OVERTIME_TIMEOUT):
            return
        side = self.match.get_side(winner)
        if (self.champion.get("region_id") == side.region_id):
            self.champion["streak"] = self.champion.get("streak", 0) + 1
        else:
            self.champion = {
                "region_id": side.region_id,
                "region_name": side.region_name,
                "streak": 1,
                "must_rest": False,
            }
        if self.champion["streak"] >= self.config.max_win_streak:
            self.champion["must_rest"] = True
        try:
            await self.redis.set(self.champion_key,
                                  json.dumps(self.champion, ensure_ascii=False))
        except Exception:
            pass
        await self._publish_event("war.champion.changed", {
            "champion": self.champion,
            "max_win_streak": self.config.max_win_streak,
        })

    # ================================================================
    # SỰ KIỆN VÀO
    # ================================================================

    async def _consume_events(self):
        """Đọc lô sự kiện từ Redis Stream (non-blocking) + chống trùng."""
        try:
            streams = await self.redis.xread(
                {self.stream_key: self.last_stream_id},
                count=1000,
                block=None,
            )
        except Exception as e:
            print(f"⚠️  Lỗi đọc stream: {e}")
            return
        if not streams:
            return

        for _stream_key, messages in streams:
            for msg_id, msg_data in messages:
                self.last_stream_id = msg_id
                raw = msg_data.get('data') if isinstance(msg_data, dict) else None
                if raw is None:
                    continue
                try:
                    event = json.loads(raw)
                except (TypeError, json.JSONDecodeError):
                    continue
                event_id = event.get('event_id')
                if not event_id:
                    continue

                try:
                    seen = await self.redis.sismember(self.seen_key, event_id)
                except Exception:
                    seen = False
                if seen:
                    continue

                try:
                    self._apply_event(event)
                finally:
                    try:
                        await self.redis.sadd(self.seen_key, event_id)
                    except Exception:
                        pass

    def _emit(self, event_type: str, data: dict):
        self._outbox.append((event_type, data))

    async def _flush_outbox(self):
        if not self._outbox:
            return
        pending, self._outbox = self._outbox, []
        for event_type, data in pending:
            await self._publish_event(event_type, data)

    def _notice(self, viewer_id: str, kind: str, text: str, **extra):
        self._emit("war.notice", {
            "viewer_id": viewer_id,
            "kind": kind,
            "text": text,
            **extra,
        })

    # ================================================================
    # NGƯỜI CHƠI
    # ================================================================

    def _get_viewer(self, viewer_id: str, display_name: str = "") -> ViewerState:
        viewer = self.viewers.get(viewer_id)
        if viewer is None:
            viewer = ViewerState(viewer_id=viewer_id,
                                 display_name=display_name or viewer_id)
            self.viewers[viewer_id] = viewer
        elif display_name and viewer.display_name != display_name:
            viewer.display_name = display_name
        return viewer

    def _side(self, side_enum: SideEnum) -> Side:
        return self.match.side_a if side_enum == SideEnum.A else self.match.side_b

    def _wrong_phase_for_actions(self) -> bool:
        return self.match.phase in (MatchPhase.PAUSED, MatchPhase.CANCELLED,
                                    MatchPhase.RESULT, MatchPhase.INTERMISSION)

    def _join_side(self, viewer: ViewerState, target: SideEnum,
                   now: float, reason: str = "region_name"):
        old = viewer.side
        if old == target.value:
            return
        side = self._side(target)
        if old is not None:
            self._side(SideEnum(old)).remove_viewer(viewer.viewer_id)
            viewer.side_change_used = True
            viewer.side_changed_at = now
        else:
            viewer.joined_at = now
        viewer.side = target.value
        side.add_viewer(viewer.viewer_id)

        # Xả bể chờ tim (nếu còn trong cửa sổ 20 giây)
        if viewer.pending_likes > 0:
            if now - viewer.pending_since <= self.config.pending_like_pool_window_s:
                side.raw_force += viewer.pending_likes
                side.total_likes += viewer.pending_likes
                side.record_like(viewer.viewer_id, viewer.pending_likes)
            viewer.pending_likes = 0
            viewer.pending_since = 0.0

        side.record_action(viewer.viewer_id)
        viewer.last_activity_at = now
        self._emit("war.viewer.joined", {
            "viewer_id": viewer.viewer_id,
            "display_name": viewer.display_name,
            "side": target.value,
            "region_id": viewer.home_region_id,
            "reason": reason,
        })

    def _in_first_fight_window(self, now: float) -> bool:
        return (
            self.match.phase == MatchPhase.FIGHTING
            and self.fight_started_at is not None
            and (now - self.fight_started_at) <= self.config.side_change_window_s
        )

    # ================================================================
    # ÁP DỤNG SỰ KIỆN
    # ================================================================

    def _apply_event(self, event: dict):
        """Áp dụng một sự kiện vào trạng thái trận."""
        event_type = event.get('type')
        viewer_data = event.get('viewer') or {}
        viewer_id = viewer_data.get('platform_user_id')
        if not viewer_id or viewer_id in self.banned_viewers:
            return
        if self._wrong_phase_for_actions():
            return

        display_name = viewer_data.get('display_name', '')
        viewer = self._get_viewer(viewer_id, display_name)
        now = time.time()
        payload = event.get('payload') or {}

        if event_type == 'like':
            viewer.last_activity_at = now
            count = max(0, int(payload.get('count', 1) or 0))
            if count <= 0:
                return
            if viewer.side is None:
                # Bể chờ tim 20 giây, tối đa 100
                window = self.config.pending_like_pool_window_s
                if viewer.pending_since == 0.0 or (now - viewer.pending_since) > window:
                    viewer.pending_since = now
                    viewer.pending_likes = 0
                room = max(0, self.config.pending_like_pool_max - viewer.pending_likes)
                viewer.pending_likes += min(count, room)
                return

            side = self._side(SideEnum(viewer.side))
            current = side.viewer_likes_this_tick.get(viewer_id, 0)
            allowed = min(count,
                          self.config.like_cap_per_viewer_tick - current)
            if allowed > 0:
                side.raw_force += allowed
                side.viewer_likes_this_tick[viewer_id] = current + allowed
                side.total_likes += allowed
                side.record_like(viewer_id, allowed)

        elif event_type == 'comment':
            viewer.last_activity_at = now
            text = payload.get('text', '') or ''
            self._handle_comment(viewer, text, now)

        elif event_type == 'follow':
            viewer.last_activity_at = now
            if viewer.side is not None and not viewer.follow_counted:
                side = self._side(SideEnum(viewer.side))
                side.raw_force += self.config.follow_points
                side.record_action(viewer_id)
                viewer.follow_counted = True

        elif event_type == 'share':
            viewer.last_activity_at = now
            if viewer.side is not None and not viewer.share_counted:
                side = self._side(SideEnum(viewer.side))
                side.raw_force += self.config.share_points
                side.record_action(viewer_id)
                viewer.share_counted = True

        elif event_type == 'gift':
            viewer.last_activity_at = now
            self._handle_gift(event, viewer, payload)

    # ---------------- Bình luận / lệnh ----------------

    def _handle_comment(self, viewer: ViewerState, text: str, now: float):
        text = (text or '').strip()
        if not text:
            return
        if text.startswith('!'):
            self._handle_command(viewer, text, now)
            return

        norm = normalize_text(text)
        if not norm:
            return

        # Chống spam: bỏ trùng nội dung 10s, tối đa 20 bình luận/phút
        viewer.recent_comments = {
            k: v for k, v in viewer.recent_comments.items()
            if now - v < self.config.duplicate_comment_window_s
        }
        if norm in viewer.recent_comments:
            return
        viewer.comment_times = [
            t for t in viewer.comment_times if now - t < 60.0
        ]
        if len(viewer.comment_times) >= self.config.max_comments_per_minute:
            return
        viewer.comment_times.append(now)
        viewer.recent_comments[norm] = now

        region_id = self.resolver.resolve(text)
        if region_id is None:
            return

        if viewer.home_region_id is None:
            viewer.home_region_id = region_id

        target_side = self.region_side.get(region_id)
        if target_side is None:
            # Quê không thuộc trận: cổ động viên tự do
            return

        if viewer.side is None:
            self._join_side(viewer, target_side, now, reason='region_name')
            return

        if SideEnum(viewer.side) != target_side:
            return

        # Cổ vũ: +5 điểm, cooldown 3 giây mỗi viewer
        if now - viewer.last_cheer_at < self.config.cheer_cooldown_s:
            return
        side = self._side(target_side)
        side.raw_force += self.config.cheer_points
        side.total_cheers += 1
        side.record_cheer(viewer.viewer_id)
        viewer.last_cheer_at = now

    def _handle_command(self, viewer: ViewerState, text: str, now: float):
        parts = text.split(None, 1)
        cmd = parts[0].lower()
        arg = parts[1].strip() if len(parts) > 1 else ""

        # Rate limit chung cho bình luận lệnh
        viewer.comment_times = [
            t for t in viewer.comment_times if now - t < 60.0
        ]
        if len(viewer.comment_times) >= self.config.max_comments_per_minute:
            return
        viewer.comment_times.append(now)

        if cmd == '!help':
            self._notice(viewer.viewer_id, 'help', HELP_TEXT)
        elif cmd == '!theo':
            self._cmd_theo(viewer, arg, now)
        elif cmd == '!que':
            self._cmd_que(viewer, arg, now)
        elif cmd == '!bxh':
            self._cmd_bxh(viewer)
        elif cmd == '!status':
            self._cmd_status(viewer)
        else:
            self._notice(viewer.viewer_id, 'help',
                         f"Không rõ lệnh. {HELP_TEXT}")

    def _cmd_theo(self, viewer: ViewerState, arg: str, now: float):
        if not arg:
            self._notice(viewer.viewer_id, 'help',
                         "Dùng: !theo A, !theo B hoặc !theo <tên tỉnh>")
            return

        target = None
        low = arg.strip().lower()
        if low in ('a', 'b'):
            target = SideEnum.A if low == 'a' else SideEnum.B
        else:
            rid = self.resolver.resolve(arg)
            if rid is not None and rid in self.region_side:
                target = self.region_side[rid]
        if target is None:
            self._notice(viewer.viewer_id, 'theo',
                         "Không tìm thấy tỉnh đang thi đấu.")
            return

        phase = self.match.phase
        in_lobby = phase in (MatchPhase.LOBBY, MatchPhase.COUNTDOWN)
        in_first = self._in_first_fight_window(now)
        if not (in_lobby or in_first):
            self._notice(viewer.viewer_id, 'theo',
                         "Đã khóa phe. Hãy gõ tên tỉnh của bạn để tham gia!")
            return

        if viewer.side == target.value:
            self._notice(viewer.viewer_id, 'theo',
                         "Bạn đã ở phe này rồi.")
            return

        if viewer.side is not None:
            # Đổi phe: chỉ một lần, trong 20 giây đầu FIGHTING
            if not in_first or viewer.side_change_used:
                self._notice(viewer.viewer_id, 'theo',
                             "Bạn đã dùng lượt đổi phe.")
                return
        elif not (in_lobby or in_first):
            return

        self._join_side(viewer, target, now, reason='!theo')
        self._notice(viewer.viewer_id, 'theo',
                     f"Bạn đã vào phe {self._side(target).region_name}!")

    def _cmd_que(self, viewer: ViewerState, arg: str, now: float):
        if not arg:
            self._notice(viewer.viewer_id, 'que',
                         "Dùng: !que <tên tỉnh>")
            return
        rid = self.resolver.resolve(arg)
        if rid is None:
            self._notice(viewer.viewer_id, 'que',
                         "Không tìm thấy tỉnh này.")
            return
        if (viewer.home_changed_at > 0
                and now - viewer.home_changed_at < self.config.home_change_cooldown_s):
            remain = int(self.config.home_change_cooldown_s
                         - (now - viewer.home_changed_at))
            hours = remain // 3600
            minutes = (remain % 3600) // 60
            self._notice(viewer.viewer_id, 'que',
                         f"Chỉ đổi quê 1 lần/24 giờ. Thử lại sau {hours}h{minutes:02d}p.")
            return

        viewer.home_region_id = rid
        viewer.home_changed_at = now
        viewer.last_activity_at = now
        region_name = self.resolver.region_name(rid) or str(rid)
        self._notice(viewer.viewer_id, 'que',
                     f"Đã đặt quê quán: {region_name}")

        # Tự động vào phe nếu quê thuộc trận và viewer chưa có phe
        target = self.region_side.get(rid)
        if target is not None and viewer.side is None:
            self._join_side(viewer, target, now, reason='!que')

    def _leaderboard(self, limit: int = 3):
        rows = []
        for side_enum, side in ((SideEnum.A, self.match.side_a),
                                (SideEnum.B, self.match.side_b)):
            for vid, contrib in side.viewer_contributions.items():
                if contrib.get('points', 0) <= 0:
                    continue
                viewer = self.viewers.get(vid)
                rows.append({
                    "viewer_id": vid,
                    "display_name": viewer.display_name if viewer else vid,
                    "side": side_enum.value,
                    "points": contrib.get('points', 0),
                    "likes": contrib.get('likes', 0),
                    "cheers": contrib.get('cheers', 0),
                    "gifts": contrib.get('gifts', 0),
                })
        rows.sort(key=lambda r: r['points'], reverse=True)
        return rows[:limit]

    def _cmd_bxh(self, viewer: ViewerState):
        top = self._leaderboard(3)
        if not top:
            self._notice(viewer.viewer_id, 'leaderboard',
                         "Chưa có ai ghi điểm cổ động.")
            return
        lines = [
            f"{i + 1}. {r['display_name']} ({r['side']}) - {r['points']} điểm"
            for i, r in enumerate(top)
        ]
        self._notice(viewer.viewer_id, 'leaderboard',
                     "BXH cổ động: " + " | ".join(lines),
                     entries=top)

    def _cmd_status(self, viewer: ViewerState):
        rope = self.match.rope.position
        text_only = (
            f"{self.match.side_a.region_name} {self.match.side_a.active_viewers} người "
            f"| Dây {rope:+.0f} | Còn {self.match.time_left}s "
            f"({self.match.phase.name}) "
            f"| {self.match.side_b.region_name} {self.match.side_b.active_viewers} người"
        )
        self._notice(viewer.viewer_id, 'status', text_only, status={
            "rope": round(rope, 2),
            "time_left": self.match.time_left,
            "phase": self.match.phase.name,
            "active_a": self.match.side_a.active_viewers,
            "active_b": self.match.side_b.active_viewers,
            "side_a": self.match.side_a.region_name,
            "side_b": self.match.side_b.region_name,
        })

    # ---------------- Quà ----------------

    def _handle_gift(self, event: dict, viewer: ViewerState, payload: dict):
        if viewer.side is None:
            return
        side_enum = SideEnum(viewer.side)
        side = self._side(side_enum)

        gift_event_id = event.get('event_id', '')
        coins = int(payload.get('coins', 0) or 0)
        quantity = int(payload.get('quantity', 1) or 1)
        total_coins = coins * quantity
        if total_coins <= 0:
            return

        tier = self.skill_manager.coins_to_tier(total_coins)
        if tier <= 0:
            return

        result = self.skill_manager.apply_gift(
            tier=tier,
            side=side_enum,
            viewer_id=viewer.viewer_id,
            gift_event_id=gift_event_id,
            coins=total_coins,
            match_time_left=self.match.time_left,
        )

        if result['displacement'] > 0:
            push = result['displacement']
            if side_enum == SideEnum.A:
                self.match.rope.update(push)
            else:
                self.match.rope.update(-push)

        side.record_gift(viewer.viewer_id, total_coins,
                         points=tier * 10)
        side.record_action(viewer.viewer_id)
        viewer.last_activity_at = time.time()

        self._emit("war.skill.activated", {
            "side": result['side'],
            "tier": result['tier'],
            "skill": result['skill_name'],
            "display_name": result['display_name'],
            "viewer_id": viewer.viewer_id,
            "viewer_name": viewer.display_name,
            "displacement": result['displacement'],
            "applied": result['applied'],
            "coins": total_coins,
        })

        status = "✓" if result['applied'] else "✗ (không áp dụng)"
        print(f"  🎁 {viewer.display_name} tặng {result['display_name']} "
              f"(Tier {tier})! Phe {side_enum.value} - {total_coins} xu {status}")

    # ================================================================
    # LỆNH ADMIN (Redis list pw:{sid}:commands)
    # ================================================================

    async def _process_commands(self):
        """Đọc lệnh Admin từ Redis, chống trùng theo command_id."""
        for _ in range(20):
            try:
                raw = await self.redis.lpop(self.commands_key)
            except Exception:
                return
            if not raw:
                return
            try:
                command = json.loads(raw)
            except (TypeError, json.JSONDecodeError):
                continue
            command_id = command.get('command_id')
            if not command_id:
                continue
            try:
                fresh = await self.redis.set(
                    f"pw:{self.session_id}:cmd:{command_id}",
                    '1', nx=True, ex=3600,
                )
            except Exception:
                fresh = True
            if not fresh:
                continue
            await self._handle_admin_command(command)

    async def _handle_admin_command(self, command: dict):
        cmd_type = command.get('type') or command.get('command')
        payload = command.get('payload') or {}
        command_id = command.get('command_id')
        status = 'ok'
        message = ''

        try:
            if cmd_type == 'war.match.start':
                if self.match.phase == MatchPhase.LOBBY:
                    self.match.transition_to(MatchPhase.COUNTDOWN,
                                             self.config.countdown_s)
                    await self._publish_event("war.phase.changed", {
                        "phase": "COUNTDOWN",
                        "duration": self.config.countdown_s,
                    })
                elif self.match.phase == MatchPhase.COUNTDOWN:
                    await self._start_fighting()
                else:
                    status, message = 'ignored', f"Không thể start từ {self.match.phase.name}"

            elif cmd_type == 'war.match.pause':
                if self.match.phase in (MatchPhase.LOBBY, MatchPhase.COUNTDOWN,
                                        MatchPhase.FIGHTING, MatchPhase.OVERTIME):
                    self.paused_phase = self.match.phase
                    self.paused_time_left = self.match.time_left
                    self.paused_at = time.time()
                    self.match.phase = MatchPhase.PAUSED
                    self.match.version += 1
                    await self._publish_event("war.phase.changed", {
                        "phase": "PAUSED",
                        "duration": self.paused_time_left,
                    })
                    await self._snapshot_now()
                else:
                    status, message = 'ignored', f"Không thể pause từ {self.match.phase.name}"

            elif cmd_type == 'war.match.resume':
                if self.match.phase == MatchPhase.PAUSED:
                    await self._resume_from_pause()
                    await self._snapshot_now()
                else:
                    status, message = 'ignored', "Trận không ở trạng thái PAUSED"

            elif cmd_type == 'war.match.cancel':
                await self._cancel_match(EndReason.ADMIN_CANCEL)
                message = "Đã hủy trận"

            elif cmd_type == 'war.config.update':
                cfg = payload.get('config') or payload
                allowed = {k: v for k, v in cfg.items()
                           if k in GameConfig.__dataclass_fields__
                           and k not in ('database_url', 'redis_url')}
                try:
                    await self.redis.set(
                        self.next_config_key,
                        json.dumps(allowed, ensure_ascii=False),
                    )
                except Exception:
                    pass
                message = "Cấu hình có hiệu lực từ trận kế"

            elif cmd_type == 'war.viewer.ban':
                vid = payload.get('viewer_id') or payload.get('platform_user_id')
                if vid:
                    self.banned_viewers.add(vid)
                    viewer = self.viewers.get(vid)
                    if viewer and viewer.side:
                        self._side(SideEnum(viewer.side)).remove_viewer(vid)
                    message = f"Đã chặn {vid}"
                else:
                    status, message = 'error', "Thiếu viewer_id"

            elif cmd_type == 'war.match.create':
                status, message = 'ignored', "Tạo trận do Orchestrator/Laravel xử lý"

            else:
                status, message = 'error', f"Lệnh không hỗ trợ: {cmd_type}"
        except Exception as e:
            status, message = 'error', str(e)

        await self._publish_event("war.command.ack", {
            "command_id": command_id,
            "command": cmd_type,
            "status": status,
            "message": message,
        })
        if cmd_type == 'war.match.cancel':
            await self._flush_outbox()

    async def _resume_from_pause(self):
        if self.match.phase != MatchPhase.PAUSED or not self.paused_phase:
            return
        if self.paused_at:
            paused_for = time.time() - self.paused_at
            if self.fight_started_at:
                self.fight_started_at += paused_for
        self.match.phase = self.paused_phase
        self.match.time_left = self.paused_time_left
        self.match.version += 1
        phase = self.match.phase
        self.paused_phase = None
        self.paused_at = None
        await self._publish_event("war.phase.changed", {
            "phase": phase.name,
            "duration": self.match.time_left,
        })

    # ================================================================
    # TÍNH TOÁN MỖI TICK
    # ================================================================

    def _process_tick(self):
        """Tính toán lực, handicap, skill, comeback và cập nhật dây."""
        self.tick_count += 1
        is_overtime = self.match.phase == MatchPhase.OVERTIME
        is_fighting = self.match.phase == MatchPhase.FIGHTING

        active_a = self.match.side_a.count_active_viewers(
            self.config.active_viewer_window_s
        )
        active_b = self.match.side_b.count_active_viewers(
            self.config.active_viewer_window_s
        )
        self.match.side_a.update_active_viewers(active_a)
        self.match.side_b.update_active_viewers(active_b)

        raw_a = self.match.side_a.raw_force
        raw_b = self.match.side_b.raw_force
        self.match.side_a.raw_force_total += raw_a
        self.match.side_b.raw_force_total += raw_b

        if is_fighting:
            raw_a = apply_golden_hour(
                raw_a, self.match.time_left,
                self.config.golden_hour_seconds, self.config.golden_hour_factor,
            )
            raw_b = apply_golden_hour(
                raw_b, self.match.time_left,
                self.config.golden_hour_seconds, self.config.golden_hour_factor,
            )

        h_a = calculate_handicap(
            active_a, active_b,
            self.config.handicap_k, self.config.handicap_min,
            self.config.handicap_max, self.config.handicap_power,
        )
        h_b = calculate_handicap(
            active_b, active_a,
            self.config.handicap_k, self.config.handicap_min,
            self.config.handicap_max, self.config.handicap_power,
        )

        boost_a, boost_b = calculate_underdog_boost(
            active_a, active_b,
            self.config.underdog_boost_threshold_high,
            self.config.underdog_boost_threshold_medium,
            self.config.underdog_boost_factor_high,
            self.config.underdog_boost_factor_medium,
        )

        skill_mult_a = self.skill_manager.get_force_multiplier(SideEnum.A)
        skill_mult_b = self.skill_manager.get_force_multiplier(SideEnum.B)

        f_a = raw_a * h_a * skill_mult_a * boost_a
        f_b = raw_b * h_b * skill_mult_b * boost_b

        f_a, f_b = apply_comeback(
            f_a, f_b, self.match.rope.position,
            self.config.comeback_threshold, self.config.comeback_factor,
        )

        f_a = apply_overtime_multiplier(f_a, is_overtime,
                                        self.config.overtime_multiplier)
        f_b = apply_overtime_multiplier(f_b, is_overtime,
                                        self.config.overtime_multiplier)

        delta_p = calculate_delta_p(f_a, f_b, self.config.step_max,
                                    self.config.smooth)
        self.match.rope.update(delta_p)

        self.match.side_a.effective_force = f_a
        self.match.side_b.effective_force = f_b
        self._current_h_a = h_a
        self._current_h_b = h_b
        self._current_boost_a = boost_a
        self._current_boost_b = boost_b

    def _active_effects(self):
        """Danh sách hiệu ứng đang có (đặc tả 9.2: type/side/value/duration)."""
        effects = []
        for side_enum, label in ((SideEnum.A, 'A'), (SideEnum.B, 'B')):
            state = self.skill_manager.states[side_enum]
            if state.shield_on_opponent > 0:
                effects.append({
                    "type": "shield", "side": label,
                    "value": 0.7, "duration": state.shield_on_opponent,
                })
            if state.buff_remaining > 0 and state.buff_multiplier > 1.0:
                if state.buff_multiplier >= 1.5:
                    kind, value = "mascot", 1.5
                else:
                    kind, value = "boost", 1.3
                effects.append({
                    "type": kind, "side": label,
                    "value": value, "duration": state.buff_remaining,
                })
        return effects

    def _print_state(self):
        rope = self.match.rope.position
        bar_len = 40
        center = bar_len // 2
        pos = int(center + (rope / self.config.rope_max) * center)
        pos = max(0, min(bar_len, pos))
        visual_rope = ' ' * pos + '🟥' + ' ' * (bar_len - pos)

        print(f"Tick {self.tick_count:3d} | {self.match.phase.name:9s} | "
              f"Time: {self.match.time_left:3d}s | "
              f"Rope: {rope:+7.2f} | "
              f"A: {self.match.side_a.effective_force:6.1f} "
              f"(H={self._current_h_a:.2f}, V={self.match.side_a.active_viewers}) | "
              f"B: {self.match.side_b.effective_force:6.1f} "
              f"(H={self._current_h_b:.2f}, V={self.match.side_b.active_viewers})")
        print(f"[{visual_rope}]")

    async def _check_end_conditions(self):
        """Kiểm tra KO hoặc hết giờ (mục 5.5)."""
        if self.match.rope.is_ko:
            winner = SideEnum.A if self.match.rope.position > 0 else SideEnum.B
            await self._enter_result(winner, EndReason.KO)
            return

        if self.match.time_left > 0:
            return

        if self.match.phase == MatchPhase.FIGHTING:
            if self.match.rope.is_near_center:
                self.match.transition_to(MatchPhase.OVERTIME,
                                         self.config.overtime_s)
                print("\n⏰ HẾT GIỜ! DÂY GẦN GIỮA -> VÀO HIỆP PHỤ!")
                await self._publish_event("war.phase.changed", {
                    "phase": "OVERTIME",
                    "duration": self.config.overtime_s,
                })
                await self._snapshot_now()
            else:
                pos = self.match.rope.position
                winner = SideEnum.A if pos > 0 else (SideEnum.B if pos < 0 else None)
                await self._enter_result(winner, EndReason.TIMEOUT)

        elif self.match.phase == MatchPhase.OVERTIME:
            pos = self.match.rope.position
            winner = SideEnum.A if pos > 0 else (SideEnum.B if pos < 0 else None)
            await self._enter_result(winner, EndReason.OVERTIME_TIMEOUT)

    # ================================================================
    # SỰ KIỆN RA
    # ================================================================

    async def _publish_tick(self):
        await self._publish_event("war.tick", {
            "phase": self.match.phase.name,
            "time_left": self.match.time_left,
            "rope": round(self.match.rope.position, 2),
            "sides": {
                "A": {
                    "region": self._region_code(self.match.side_a.region_id),
                    "region_name": self.match.side_a.region_name,
                    "active": self.match.side_a.active_viewers,
                    "active_viewers": self.match.side_a.active_viewers,
                    "force": round(self.match.side_a.effective_force, 1),
                    "effective_force": round(self.match.side_a.effective_force, 1),
                    "handicap": round(self._current_h_a, 2),
                },
                "B": {
                    "region": self._region_code(self.match.side_b.region_id),
                    "region_name": self.match.side_b.region_name,
                    "active": self.match.side_b.active_viewers,
                    "active_viewers": self.match.side_b.active_viewers,
                    "force": round(self.match.side_b.effective_force, 1),
                    "effective_force": round(self.match.side_b.effective_force, 1),
                    "handicap": round(self._current_h_b, 2),
                },
            },
            "effects": self._active_effects(),
        })

    async def _publish_match_ended(self):
        winner_side = (self.match.get_side(self.match.winner)
                       if self.match.winner else None)
        await self._publish_event("war.match.ended", {
            "winner": self.match.winner.value if self.match.winner else None,
            "winner_name": winner_side.region_name if winner_side else None,
            "end_reason": self.match.end_reason.name if self.match.end_reason else None,
            "final_rope": round(self.match.rope.position, 2),
            "leaderboard": self._leaderboard(3),
            "champion": self.champion,
        })

    async def _persist_result(self):
        """Lưu kết quả, đóng góp, kích hoạt kỹ năng, hồ sơ viewer."""
        try:
            await self.repo.save_match_result(self.match)
            await self.repo.save_contributions(self.match)
            await self.repo.save_skill_activations(
                self.match,
                self.skill_manager.activations,
                self.skill_manager.to_dict(),
            )
            # Hồ sơ viewer: quê quán + điểm tích lũy
            points = {}
            for side in (self.match.side_a, self.match.side_b):
                for vid, contrib in side.viewer_contributions.items():
                    points[vid] = points.get(vid, 0) + contrib.get('points', 0)
            profiles = {}
            for vid, viewer in self.viewers.items():
                if viewer.home_region_id is not None:
                    profiles[vid] = {
                        "home_region_id": viewer.home_region_id,
                        "points": points.get(vid, 0),
                    }
            if profiles:
                await self.repo.upsert_viewer_profiles(self.account_id,
                                                      profiles)
            print("✓ Đã persist kết quả trận vào PostgreSQL")
        except Exception as e:
            print(f"❌ Lỗi khi persist kết quả: {e}")

    async def _publish_event(self, event_type: str, data: dict):
        channel = f"pw:{self.session_id}:gateway"
        event = {
            "type": event_type,
            "session_id": self.session_id,
            "match_id": self.match.match_id,
            "version": self.match.version,
            "timestamp": time.time(),
            **data,
        }
        try:
            await self.redis.publish(channel, json.dumps(event, ensure_ascii=False))
        except Exception as e:
            print(f"⚠️  Lỗi publish event {event_type}: {e}")


async def main():
    if len(sys.argv) < 3:
        print("❌ Thiếu tham số.")
        print("Cách dùng: python -m app.engine.war_engine <session_id> <match_id>")
        sys.exit(1)

    session_id = sys.argv[1]
    match_id = sys.argv[2]

    config = GameConfig.from_env()
    config.validate()
    engine = WarEngine(session_id, match_id, config)
    try:
        await engine.start()
    finally:
        await engine.redis.aclose()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n" + "=" * 80)
        print("🛑 ENGINE ĐÃ TẮT AN TOÀN (GRACEFUL SHUTDOWN)")
        print("💾 Trạng thái trận đấu đã được bảo toàn.")
        print("=" * 80)
