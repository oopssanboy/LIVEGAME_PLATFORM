"""
War Engine - Authoritative Server của trận đấu.
Đọc sự kiện từ Redis Stream, xử lý tick 1 giây, cập nhật trạng thái.

Cách sử dụng:
    python -m app.engine.war_engine <session_id>
"""

import asyncio
import sys
import os
import json
import time
from pathlib import Path
from dotenv import load_dotenv
import redis.asyncio as aioredis

# Thêm đường dẫn để import các module core
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from app.core.match import Match
from app.core.side import Side
from app.core.rope import Rope
from app.core.enums import MatchPhase, Side as SideEnum, EndReason
from app.formulas import calculate_handicap, calculate_delta_p
from app.config.game_config import GameConfig
from app.repository.postgres_repo import PostgresRepository
from app.engine.snapshot import SnapshotManager
from app.engine.skill_manager import SkillManager

load_dotenv()

class WarEngine:
    """Quản lý vòng đời và logic của một trận đấu."""
    
    def __init__(self, session_id: str, match_id: str, config: GameConfig):
        self.session_id = session_id
        self.match_id = match_id  # ← Nhận từ bên ngoài
        self.config = config
        self.redis = aioredis.from_url(config.redis_url, decode_responses=True)
        self.repo = PostgresRepository(config.database_url)
        self.snapshot_manager = SnapshotManager(self.redis)
        self.skill_manager = SkillManager(config)
        
        # Khởi tạo trạng thái trận với match_id từ database
        self.match = Match(
            match_id=match_id,
            session_id=session_id,
            side_a=Side(SideEnum.A, 1, "Hà Nội"),
            side_b=Side(SideEnum.B, 2, "TP.HCM"),
            rope=Rope(rope_max=config.rope_max)
        )
        
        self.stream_key = f"pw:{session_id}:events"
        self.seen_key = f"pw:{session_id}:seen"
        self.last_stream_id = '0-0'
        self.tick_count = 0
        
    async def start(self):
        """Khởi động Engine và chuyển sang FIGHTING."""
        print(f"⚙️  War Engine khởi động cho session: {self.session_id}")
        print(f"📋 Match ID: {self.match_id}")
        
        await self.repo.connect()
        print("✓ Đã kết nối PostgreSQL repository")
        
        # Khôi phục hoặc bắt đầu trận mới
        snapshot = await self.snapshot_manager.load_snapshot(self.session_id)
        if snapshot:
            print("🔄 Tìm thấy snapshot, đang khôi phục trận...")
            self.match, self.last_stream_id, skill_states = self.snapshot_manager.restore_match(snapshot)
            print(f"✓ Đã khôi phục trận (phase={self.match.phase.name}, time_left={self.match.time_left}s)")
            print(f"✓ Rope position: {self.match.rope.position:.2f}")
            print(f"✓ Last stream ID: {self.last_stream_id}")
            if skill_states:
                self.skill_manager = SkillManager.from_dict(skill_states, self.config)
                print("✓ Đã khôi phục trạng thái kỹ năng")
        else:
            print("🆕 Không có snapshot, bắt đầu trận mới")
            self.match.transition_to(MatchPhase.FIGHTING, self.config.fight_s)
            await self._publish_event("war.match.started", {
                "phase": "FIGHTING",
                "duration": self.config.fight_s,
                "side_a": {"region": "hanoi", "name": self.match.side_a.region_name},
                "side_b": {"region": "hcm", "name": self.match.side_b.region_name},
            })
            await self.repo.update_match_started(self.match_id)
            print("✓ Đã cập nhật started_at trong database")
        
        print(f"⚔️  TRẬN ĐẤU: {self.match.side_a.region_name} vs {self.match.side_b.region_name}")
        print("-" * 80)
        
        # ✅ GIẢI PHÁP CROSS-PLATFORM: Không dùng add_signal_handler
        # Thay vào đó, dựa vào try/finally để đảm bảo cleanup
        try:
            await self._tick_loop()
        except asyncio.CancelledError:
            # Bắt sự kiện Ctrl+C trên Windows để lưu snapshot cứu hộ
            print("\n⚠️  Nhận tín hiệu dừng đột ngột, đang lưu snapshot cứu hộ...")
            try:
                await self.snapshot_manager.save_snapshot(self.match, self.last_stream_id)
                print("✓ Đã lưu snapshot cứu hộ thành công. Không mất dữ liệu!")
            except Exception as e:
                print(f"❌ Lỗi khi lưu snapshot cứu hộ: {e}")
        finally:
            await self.repo.close()
            print("✓ Đã đóng kết nối PostgreSQL repository")
        
    async def _tick_loop(self):
        """Vòng lặp chính: Chờ 1 giây, đọc sự kiện, tính toán, cập nhật."""
        while not self.match.is_finished():
            tick_start = time.time()
            
            # 1. Đọc sự kiện từ Redis Stream
            await self._consume_events()
            
            # 2. Tính toán lực và cập nhật dây
            self._process_tick()
            
            # 3. In trạng thái
            self._print_state()

            # Publish tick event qua Gateway
            await self._publish_event("war.tick", {
                "phase": self.match.phase.name,
                "time_left": self.match.time_left,
                "rope": round(self.match.rope.position, 2),
                "sides": {
                    "A": {
                        "region": "hanoi",
                        "region_name": self.match.side_a.region_name,
                        "active_viewers": self.match.side_a.active_viewers,
                        "effective_force": round(self.match.side_a.effective_force, 1),
                        "handicap": round(self._current_h_a, 2),
                    },
                    "B": {
                        "region": "hcm",
                        "region_name": self.match.side_b.region_name,
                        "active_viewers": self.match.side_b.active_viewers,
                        "effective_force": round(self.match.side_b.effective_force, 1),
                        "handicap": round(self._current_h_b, 2),
                    }
                },
                "effects": [],  # TODO: active skill effects
            })
            
            # 4. Kiểm tra điều kiện kết thúc
            await self._check_end_conditions()
            
            # 5. Tick thời gian
            self.match.tick()

            self.skill_manager.tick()
            
            if self.tick_count % 5 == 0:
                await self.snapshot_manager.save_snapshot(
                    self.match, 
                    self.last_stream_id,
                    self.skill_manager.to_dict()  # ← THÊM
                )
            
            # Đảm bảo tick chính xác 1 giây
            elapsed = time.time() - tick_start
            sleep_time = max(0, 1.0 - elapsed)
            await asyncio.sleep(sleep_time)
        
        print("\n" + "=" * 80)
        print("🏁 TRẬN ĐẤU KẾT THÚC")
        if self.match.winner:
            winner_side = self.match.get_side(self.match.winner)
            print(f"🏆 Người thắng: {winner_side.region_name} (Phe {self.match.winner.value})")
        else:
            print("🤝 Hòa!")
        print(f"Lý do: {self.match.end_reason}")
        print("=" * 80)
        
        await self._persist_result()

    async def _consume_events(self):
        """Đọc và xử lý lô sự kiện từ Redis Stream."""
        streams = await self.redis.xread({self.stream_key: self.last_stream_id}, count=1000, block=0)
        
        if not streams:
            return
            
        for stream_key, messages in streams:
            for msg_id, msg_data in messages:
                self.last_stream_id = msg_id
                event = json.loads(msg_data['data'])
                event_id = event.get('event_id')
                
                if await self.redis.sismember(self.seen_key, event_id):
                    continue
                    
                self._apply_event(event)
                
                await self.redis.sadd(self.seen_key, event_id)

    def _apply_event(self, event: dict):
        """Áp dụng một sự kiện vào trạng thái trận."""
        event_type = event.get('type')
        viewer_id = event['viewer']['platform_user_id']
        
        if viewer_id.startswith('user_a'):
            side = self.match.side_a
        elif viewer_id.startswith('user_b'):
            side = self.match.side_b
        else:
            return
        
        side.add_viewer(viewer_id)
        
        if event_type == 'like':
            count = event['payload'].get('count', 1)
            # Rate limit: max 15 likes/tick/viewer
            current_likes = side.viewer_likes_this_tick.get(viewer_id, 0)
            allowed = min(count, self.config.like_cap_per_viewer_tick - current_likes)
            if allowed > 0:
                side.raw_force += allowed
                side.viewer_likes_this_tick[viewer_id] = current_likes + allowed
                side.total_likes += allowed
                side.record_like(viewer_id, allowed)
                
        elif event_type == 'comment':
            if viewer_id not in side.viewer_cheer_cooldown:
                side.raw_force += self.config.cheer_points
                side.total_cheers += 1
                side.viewer_cheer_cooldown[viewer_id] = time.time()
                side.record_cheer(viewer_id)

        elif event_type == 'gift':
            gift_event_id = event.get('event_id', '')
            coins = event.get('payload', {}).get('coins', 0)
            quantity = event.get('payload', {}).get('quantity', 1)
            
            # Tổng số xu (có thể có quà combo)
            total_coins = coins * quantity
            tier = self.skill_manager.coins_to_tier(total_coins)
            
            if tier > 0:
                # Xác định phe
                side_enum = SideEnum.A if side == self.match.side_a else SideEnum.B
                
                result = self.skill_manager.apply_gift(
                    tier=tier,
                    side=side_enum,
                    viewer_id=viewer_id,
                    gift_event_id=gift_event_id,
                    coins=total_coins,
                    match_time_left=self.match.time_left,
                )
                
                # Nếu có displacement (tier 4), áp dụng vào dây
                if result['displacement'] > 0:
                    push = result['displacement']
                    if side_enum == SideEnum.A:
                        self.match.rope.update(push)
                    else:
                        self.match.rope.update(-push)
                
                # Log
                status = "✓" if result['applied'] else "✗ (vượt ngân sách)"
                print(f"  🎁 {result['display_name']} (Tier {tier})! "
                    f"Phe {side_enum.value} - {total_coins} xu {status}")
                
                # Ghi nhận contribution
                side.record_gift(viewer_id, total_coins)

    def _process_tick(self):
        """Tính toán lực, handicap, skill và cập nhật dây."""
        self.tick_count += 1
        
        # Giả lập active viewers
        self.match.side_a.update_active_viewers(
            len(self.match.side_a.viewer_likes_this_tick) + 
            len(self.match.side_a.viewer_cheer_cooldown) + 10
        )
        self.match.side_b.update_active_viewers(
            len(self.match.side_b.viewer_likes_this_tick) + 
            len(self.match.side_b.viewer_cheer_cooldown) + 5
        )
        
        # ← THÊM: Áp dụng pending cheer (tier 1) vào raw_force
        self.match.side_a.raw_force += self.skill_manager.get_pending_cheer(SideEnum.A)
        self.match.side_b.raw_force += self.skill_manager.get_pending_cheer(SideEnum.B)
        
        # Tính Handicap
        h_a = calculate_handicap(
            self.match.side_a.active_viewers, 
            self.match.side_b.active_viewers,
            self.config.handicap_k, self.config.handicap_min, self.config.handicap_max,
            self.config.handicap_power
        )
        h_b = calculate_handicap(
            self.match.side_b.active_viewers, 
            self.match.side_a.active_viewers,
            self.config.handicap_k, self.config.handicap_min, self.config.handicap_max,
            self.config.handicap_power
        )

        from app.formulas import calculate_underdog_boost
        boost_a, boost_b = calculate_underdog_boost(
            self.match.side_a.active_viewers,
            self.match.side_b.active_viewers,
            self.config.underdog_boost_threshold_high,
            self.config.underdog_boost_threshold_medium,
            self.config.underdog_boost_factor_high,
            self.config.underdog_boost_factor_medium
        )
        
        # ← THÊM: Lấy skill multiplier
        skill_mult_a = self.skill_manager.get_force_multiplier(SideEnum.A)
        skill_mult_b = self.skill_manager.get_force_multiplier(SideEnum.B)
        
        # Lực thực = raw × handicap × skill_multiplier
        f_a = self.match.side_a.raw_force * h_a * skill_mult_a * boost_a
        f_b = self.match.side_b.raw_force * h_b * skill_mult_b * boost_b
        
        # Delta P
        delta_p = calculate_delta_p(f_a, f_b, self.config.step_max, self.config.smooth)
        self.match.rope.update(delta_p)
        
        # Lưu handicap để in log
        self.match.side_a.effective_force = f_a
        self.match.side_b.effective_force = f_b
        self._current_h_a = h_a
        self._current_h_b = h_b
        self._current_boost_a = boost_a  # ← THÊM
        self._current_boost_b = boost_b  # ← THÊM

    def _print_state(self):
        """In trạng thái hiện tại ra console."""
        rope = self.match.rope.position
        bar_len = 40
        center = bar_len // 2
        pos = int(center + (rope / self.config.rope_max) * center)
        pos = max(0, min(bar_len, pos))
        
        visual_rope = ' ' * pos + '🟥' + ' ' * (bar_len - pos)

        boost_a_str = f" B={self._current_boost_a:.2f}" if self._current_boost_a > 1.0 else ""
        boost_b_str = f" B={self._current_boost_b:.2f}" if self._current_boost_b > 1.0 else ""
        
        print(f"Tick {self.tick_count:3d} | Time: {self.match.time_left:3d}s | "
            f"Rope: {rope:+7.2f} | "
            f"A(HN): {self.match.side_a.effective_force:6.1f} (H={self._current_h_a:.2f}{boost_a_str}) | "
            f"B(HCM): {self.match.side_b.effective_force:6.1f} (H={self._current_h_b:.2f}{boost_b_str})")
        print(f"[{visual_rope}]")

    async def _check_end_conditions(self):
        """Kiểm tra KO hoặc hết giờ."""
        if self.match.rope.is_ko:
            winner = SideEnum.A if self.match.rope.position > 0 else SideEnum.B
            self.match.set_winner(winner, EndReason.KO)
            await self._publish_event("war.match.ended", {
                "winner": self.match.winner.value if self.match.winner else None,
                "winner_name": self.match.get_side(self.match.winner).region_name if self.match.winner else None,
                "end_reason": self.match.end_reason.name if self.match.end_reason else None,
                "final_rope": round(self.match.rope.position, 2),
            })
            return
            
        if self.match.time_left <= 0:
            if self.match.rope.is_near_center:
                self.match.transition_to(MatchPhase.OVERTIME, self.config.overtime_s)
                print("\n⏰ HẾT GIỜ! DÂY GẦN GIỮA -> VÀO HIỆP PHỤ!")
            else:
                winner = SideEnum.A if self.match.rope.position > 0 else SideEnum.B
                self.match.set_winner(winner, EndReason.TIMEOUT)
                await self._publish_event("war.match.ended", {
                    "winner": self.match.winner.value if self.match.winner else None,
                    "winner_name": self.match.get_side(self.match.winner).region_name if self.match.winner else None,
                    "end_reason": self.match.end_reason.name if self.match.end_reason else None,
                    "final_rope": round(self.match.rope.position, 2),
                })
    
    async def _persist_result(self):
        """Lưu kết quả trận vào database."""
        try:
            await self.repo.save_match_result(self.match)
            await self.repo.save_contributions(self.match)
            await self.repo.save_skill_activations(  # ← THÊM
                self.match, 
                self.skill_manager.activations
            )
            print("✓ Đã persist kết quả trận vào PostgreSQL")
        except Exception as e:
            print(f"❌ Lỗi khi persist kết quả: {e}")
    
    async def _graceful_shutdown(self):
        """Xử lý Ctrl+C: lưu snapshot cuối cùng rồi thoát."""
        print("\n⚠️  Nhận tín hiệu dừng, đang lưu snapshot cuối cùng...")
        await self.snapshot_manager.save_snapshot(
            self.match, 
            self.last_stream_id,
            self.skill_manager.to_dict()  # ← THÊM
        )
        print("✓ Đã lưu snapshot cuối cùng. Hẹn gặp lại!")
        self.match.set_winner(None, EndReason.ADMIN_CANCEL)
    
    async def _publish_event(self, event_type: str, data: dict):
        """Publish event qua Redis Pub/Sub để Gateway phân phối."""
        channel = f"pw:{self.session_id}:gateway"
        event = {
            "type": event_type,
            "session_id": self.session_id,
            "match_id": self.match.match_id,
            "version": self.match.version,
            "timestamp": time.time(),
            **data
        }
        try:
            await self.redis.publish(channel, json.dumps(event, ensure_ascii=False))
        except Exception as e:
            print(f"⚠️  Lỗi publish event {event_type}: {e}")

async def main():
    if len(sys.argv) < 3:
        print("❌ Thiếu tham số.")
        print("Cách dùng: python -m app.engine.war_engine <session_id> <match_id>")
        print("Ví dụ: python -m app.engine.war_engine 6f800500-... cd1400c6-...")
        sys.exit(1)
        
    session_id = sys.argv[1]
    match_id = sys.argv[2] 
    config = GameConfig.from_env()
    
    engine = WarEngine(session_id, match_id, config)
    try:
        await engine.start()
    finally:
        await engine.redis.aclose()

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        # Chặn traceback xấu xí của Python, in thông báo thân thiện
        print("\n" + "="*80)
        print("🛑 ENGINE ĐÃ TẮT AN TOÀN (GRACEFUL SHUTDOWN)")
        print("💾 Trạng thái trận đấu đã được bảo toàn. Hẹn gặp lại!")
        print("="*80)