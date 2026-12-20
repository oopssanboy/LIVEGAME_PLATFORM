"""
Simulator - Chạy trận giả lập với dữ liệu giả.

Tại sao cần simulator?
- Test War Engine mà không cần TikTok thật
- Kiểm tra công thức có hoạt động đúng không
- Cân bằng game trước khi deploy
"""

import asyncio
import random
from datetime import datetime
from app.core.match import Match
from app.core.side import Side
from app.core.enums import Side as SideEnum, MatchPhase
from app.formulas import calculate_handicap, calculate_delta_p, clamp_rope_position
from app.config.game_config import GameConfig


async def generate_mock_events(match: Match, tick_count: int):
    """
    Sinh sự kiện giả lập cho một tick.
    
    Trong thực tế, sự kiện đến từ Redis Stream.
    Ở đây, chúng ta sinh ngẫu nhiên để test.
    """
    # Sinh số viewer hoạt động ngẫu nhiên
    viewers_a = random.randint(50, 300)
    viewers_b = random.randint(50, 300)
    
    match.side_a.update_active_viewers(viewers_a)
    match.side_b.update_active_viewers(viewers_b)
    
    # Sinh lực thô ngẫu nhiên
    likes_a = random.randint(50, 200)
    cheers_a = random.randint(0, 10)
    match.side_a.raw_force = likes_a + cheers_a * 5
    
    likes_b = random.randint(50, 200)
    cheers_b = random.randint(0, 10)
    match.side_b.raw_force = likes_b + cheers_b * 5


async def run_tick(match: Match, config: GameConfig, tick_number: int):
    """Chạy một tick."""
    # Reset dữ liệu tick
    match.side_a.reset_tick()
    match.side_b.reset_tick()
    
    # Sinh sự kiện giả
    await generate_mock_events(match, tick_number)
    
    # Tính handicap
    handicap_a = calculate_handicap(
        match.side_a.active_viewers,
        match.side_b.active_viewers,
        config.handicap_k,
        config.handicap_min,
        config.handicap_max
    )
    
    handicap_b = calculate_handicap(
        match.side_b.active_viewers,
        match.side_a.active_viewers,
        config.handicap_k,
        config.handicap_min,
        config.handicap_max
    )
    
    # Tính lực thực
    match.side_a.effective_force = match.side_a.raw_force * handicap_a
    match.side_b.effective_force = match.side_b.raw_force * handicap_b
    
    # Tính delta P
    delta_p = calculate_delta_p(
        match.side_a.effective_force,
        match.side_b.effective_force,
        config.step_max,
        config.smooth
    )
    
    # Cập nhật dây
    old_position = match.rope.position
    match.rope.update(delta_p)
    
    # Tick match
    match.tick()
    
    # Log
    print(f"Tick {tick_number:3d} | Phase: {match.phase.name:12s} | "
          f"Time: {match.time_left:3d}s | "
          f"Rope: {match.rope.position:7.2f} (Δ{delta_p:+6.2f}) | "
          f"A: {match.side_a.active_viewers:3d} viewers, "
          f"force={match.side_a.effective_force:6.1f} (H={handicap_a:.2f}) | "
          f"B: {match.side_b.active_viewers:3d} viewers, "
          f"force={match.side_b.effective_force:6.1f} (H={handicap_b:.2f})")
    
    # Kiểm tra KO
    if match.rope.is_ko:
        winner = SideEnum.A if match.rope.position > 0 else SideEnum.B
        match.set_winner(winner, 'KO')
        print(f"\n🏆 KO! Phe {winner.value} thắng!")
        return False
    
    # Kiểm tra hết giờ
    if match.time_left <= 0:
        if match.phase == MatchPhase.FIGHTING:
            if match.rope.is_near_center:
                # Vào hiệp phụ
                match.transition_to(MatchPhase.OVERTIME, config.overtime_s)
                print(f"\n⏰ Vào hiệp phụ! ({config.overtime_s} giây)")
            else:
                # Kết thúc trận
                winner = SideEnum.A if match.rope.position > 0 else SideEnum.B
                match.set_winner(winner, 'TIMEOUT')
                print(f"\n🏆 Hết giờ! Phe {winner.value} thắng!")
                return False
        elif match.phase == MatchPhase.OVERTIME:
            # Hết hiệp phụ
            if match.rope.position > 0:
                winner = SideEnum.A
            elif match.rope.position < 0:
                winner = SideEnum.B
            else:
                winner = None  # Hòa
            match.set_winner(winner, 'OVERTIME_TIMEOUT')
            if winner:
                print(f"\n🏆 Hết hiệp phụ! Phe {winner.value} thắng!")
            else:
                print(f"\n🤝 Hòa!")
            return False
    
    return True


async def run_simulation():
    """Chạy mô phỏng một trận đấu."""
    print("=" * 100)
    print("ĐẠI CHIẾN TỈNH THÀNH - MÔ PHỎNG TRẬN ĐẤU")
    print("=" * 100)
    print()
    
    # Load config
    config = GameConfig.from_env()
    config.validate()
    
    # Tạo match
    match = Match(
        match_id="test-match-001",
        session_id="test-session-001",
        side_a=Side(SideEnum.A, 1, "Hà Nội"),
        side_b=Side(SideEnum.B, 2, "TP.HCM"),
        config_snapshot={'tick_ms': config.tick_ms}
    )
    
    # Bắt đầu trận
    match.transition_to(MatchPhase.COUNTDOWN, 5)
    print(f"📢 COUNTDOWN: {match.side_a.region_name} vs {match.side_b.region_name}")
    print()
    
    # Đếm ngược
    for i in range(5, 0, -1):
        print(f"  {i}...")
        await asyncio.sleep(1)
    
    print()
    match.transition_to(MatchPhase.FIGHTING, config.fight_s)
    print(f"⚔️  FIGHTING! ({config.fight_s} giây)")
    print("-" * 100)
    
    # Vòng lặp tick
    tick_number = 0
    while not match.is_finished():
        tick_number += 1
        should_continue = await run_tick(match, config, tick_number)
        
        if not should_continue:
            break
        
        # Chờ 1 giây (trong thực tế, tick loop sẽ chạy chính xác hơn)
        await asyncio.sleep(1)
    
    print()
    print("=" * 100)
    print(f"KẾT QUẢ: {match.side_a.region_name} vs {match.side_b.region_name}")
    print(f"Vị trí dây cuối: {match.rope.position:.2f}")
    if match.winner:
        winner_side = match.get_side(match.winner)
        print(f"Người thắng: {winner_side.region_name} (phe {match.winner.value})")
    else:
        print("Hòa!")
    print(f"Lý do kết thúc: {match.end_reason}")
    print("=" * 100)


if __name__ == "__main__":
    asyncio.run(run_simulation())