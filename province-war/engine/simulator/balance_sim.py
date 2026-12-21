"""
Balance Simulator v2 - Mô phỏng thực tế hơn.

Bổ sung so với v1:
1. Participation model: không phải mọi viewer đều hoạt động;
   phe đông có tỉ lệ tham gia cá nhân thấp hơn (free-rider effect).
2. Gift simulation: quà tặng kích hoạt kỹ năng theo ngân sách (mục 5.4).
3. Thống kê chi tiết: lead changes, phân bố rope cuối.

Cách sử dụng:
    python simulator/balance_sim.py --matches 500 --scenario all
    python simulator/balance_sim.py --matches 500 --scenario uneven_10_vs_1000 --handicap-max 2.5
"""

import asyncio
import random
import argparse
from dataclasses import dataclass, field
from typing import List, Dict, Optional
from app.core.match import Match
from app.core.side import Side
from app.core.enums import Side as SideEnum, MatchPhase, EndReason
from app.formulas import (
    calculate_handicap, calculate_delta_p, calculate_underdog_boost,
    apply_comeback, apply_golden_hour, apply_overtime_multiplier,
)
from app.config.game_config import GameConfig


# ============================================================
# PARTICIPATION MODEL
# ============================================================

class ParticipationModel:
    """
    Mô hình hóa hành vi viewer thực tế.

    Tại sao cần?
    - Không phải mọi viewer đều thả tim mỗi giây.
    - Phe càng đông, tỉ lệ tham gia cá nhân càng giảm (free-rider effect):
      người xem nghĩ "đông người rồi, không cần mình góp sức".
    - Phe ít người thường có động lực cao hơn (tinh thần bảo vệ quê hương).

    Nếu không mô hình hóa điều này, simulator đánh đồng "tổng viewer"
    với "viewer hoạt động", làm phóng đại sức mạnh của phe đông.
    """

    def __init__(self, base_rate: float = 0.40,
                 reference_size: int = 50,
                 decay_power: float = 0.25,
                 min_rate: float = 0.05):
        """
        Args:
            base_rate: Tỉ lệ tham gia ở quy mô tham chiếu (reference_size).
            reference_size: Quy mô phe được coi là "chuẩn" để tính tỉ lệ.
            decay_power: Mức độ giảm tỉ lệ tham gia khi phe đông hơn.
            min_rate: Tỉ lệ tham gia tối thiểu (phe đông đến mấy vẫn có người hoạt động).
        """
        self.base_rate = base_rate
        self.reference_size = reference_size
        self.decay_power = decay_power
        self.min_rate = min_rate

    def active_viewers(self, total_viewers: int) -> int:
        """
        Số viewer hoạt động trong 60 giây gần nhất.
        Đây là con số dùng trong công thức handicap (N).
        """
        if total_viewers <= 0:
            return 0

        # Tỉ lệ tham gia giảm khi phe đông hơn reference_size
        rate = self.base_rate * (self.reference_size / max(total_viewers, 1)) ** self.decay_power
        rate = max(self.min_rate, min(1.0, rate))

        # Mỗi viewer độc lập quyết định có hoạt động không
        active = sum(1 for _ in range(total_viewers) if random.random() < rate)
        return max(1, active) if total_viewers > 0 else 0

    def tick_force(self, active_viewers: int) -> float:
        """Lực thô mỗi tick từ active viewers (chưa gồm hệ số)."""
        if active_viewers <= 0:
            return 0.0
        acting_probability = 0.40
        total_force = 0.0
        for _ in range(active_viewers):
            if random.random() < acting_probability:
                total_force += random.uniform(1.0, 3.0)
        return total_force


# ============================================================
# GIFT SIMULATION
# ============================================================

class GiftSimulator:
    """
    Mô phỏng quà tặng và kỹ năng theo đặc tả mục 5.4.

    Quy tắc được mô phỏng:
    - Quà phân cấp theo xu (coin).
    - Cùng loại kỹ năng không cộng dồn, chỉ làm mới thời gian.
    - Ngân sách kỹ năng: tối đa skill_budget đơn vị dịch chuyển mỗi phe.
    - 5 giây cuối: hiệu ứng đẩy tức thì bị nhân 0.5.
    """

    # Phân phối xác suất các tier quà (đa số quà nhỏ, quà lớn hiếm)
    TIER_WEIGHTS = [
        (1, 0.50),  # Cổ vũ: phổ biến nhất
        (2, 0.30),  # Tăng lực
        (3, 0.12),  # Khiên
        (4, 0.06),  # Bão tố
        (5, 0.02),  # Linh vật: rất hiếm
    ]

    def __init__(self, gift_rate_per_active_viewer: float = 0.0004,
                 skill_budget: int = 400):
        self.gift_rate = gift_rate_per_active_viewer
        self.skill_budget = skill_budget

    def pick_tier(self) -> int:
        """Chọn tier quà theo phân phối xác suất."""
        r = random.random()
        cumulative = 0.0
        for tier, weight in self.TIER_WEIGHTS:
            cumulative += weight
            if r <= cumulative:
                return tier
        return 1

    def roll_gifts(self, active_viewers: int) -> List[int]:
        """Sinh danh sách tier quà trong tick này cho một phe."""
        gifts = []
        for _ in range(active_viewers):
            if random.random() < self.gift_rate:
                gifts.append(self.pick_tier())
        return gifts


class SideSkillState:
    """Trạng thái kỹ năng của một phe trong trận."""

    def __init__(self):
        self.buff_multiplier: float = 1.0      # Tăng lực (tier 2, 5)
        self.buff_remaining: int = 0           # Số giây còn lại của buff
        self.shield_on_opponent: int = 0       # Khiên: giây còn lại giảm lực đối phương
        self.pending_cheer: float = 0.0        # Cổ vũ: lực cộng tick kế tiếp (tier 1)
        self.budget_used: float = 0.0          # Ngân sách dịch chuyển đã dùng
        self.mascot_used: bool = False         # Linh vật chỉ 1 lần mỗi trận


# ============================================================
# MATCH SIMULATOR V2
# ============================================================

@dataclass
class SimulationResult:
    """Kết quả của một trận mô phỏng."""
    winner: str
    end_reason: EndReason
    final_rope: float
    duration_ticks: int
    side_a_viewers: int
    side_b_viewers: int
    lead_changes: int = 0
    skills_activated: int = 0


class MatchSimulatorV2:
    """Mô phỏng một trận đấu với hành vi viewer thực tế và quà tặng."""

    def __init__(self, config: GameConfig, scenario: str,
                 participation: ParticipationModel,
                 gifts: GiftSimulator,
                 handicap_max: float):
        self.config = config
        self.scenario = scenario
        self.participation = participation
        self.gifts = gifts
        self.handicap_max = handicap_max

    def _generate_viewers(self) -> tuple:
        """Sinh số viewer theo kịch bản."""
        if self.scenario == "balanced":
            return random.randint(80, 120), random.randint(80, 120)
        elif self.scenario == "uneven_10_vs_1000":
            return 10, 1000
        elif self.scenario == "uneven_50_vs_200":
            return 50, 200
        elif self.scenario == "slight_advantage":
            return random.randint(120, 150), random.randint(80, 100)
        return 100, 100

    def _apply_gifts(self, tier: int, state: SideSkillState,
                     opponent_state: SideSkillState,
                     match: Match, side_enum: SideEnum) -> float:
        """
        Áp dụng một quà tặng. Trả về đơn vị dịch chuyển tức thì (nếu có).
        Tôn trọng ngân sách kỹ năng.
        """
        is_last_seconds = match.time_left <= self.config.last_seconds_skill_damp

        if tier == 1:  # Cổ vũ: +40 điểm lực thô tick kế tiếp
            state.pending_cheer += 40.0

        elif tier == 2:  # Tăng lực: ×1.3 trong 8 giây
            state.buff_multiplier = max(state.buff_multiplier, 1.3)
            state.buff_remaining = 8

        elif tier == 3:  # Khiên: đối phương ×0.7 trong 6 giây
            # Cờ lưu trên phe cast (đồng nhất với engine)
            state.shield_on_opponent = 6

        elif tier == 4:  # Bão tố: đẩy dây +120 tức thì
            push = 120.0
            if is_last_seconds:
                push *= self.config.last_seconds_skill_factor
            return self._consume_budget(state, push)

        elif tier == 5:  # Linh vật: ×1.5 trong 12 giây, 1 lần mỗi trận
            if not state.mascot_used:
                state.mascot_used = True
                state.buff_multiplier = max(state.buff_multiplier, 1.5)
                state.buff_remaining = 12

        return 0.0

    def _consume_budget(self, state: SideSkillState, displacement: float) -> float:
        """
        Trừ ngân sách kỹ năng. Vượt ngân sách thì không cộng thêm lực,
        nhưng hiệu ứng hình ảnh vẫn chiếu (ở đây chỉ mô phỏng lực).
        """
        remaining_budget = self.gifts.skill_budget - state.budget_used
        if remaining_budget <= 0:
            return 0.0
        applied = min(displacement, remaining_budget)
        state.budget_used += applied
        return applied

    async def run_match(self) -> SimulationResult:
        """Chạy một trận mô phỏng đầy đủ."""
        viewers_a, viewers_b = self._generate_viewers()

        match = Match(
            match_id="sim-match",
            session_id="sim-session",
            side_a=Side(SideEnum.A, 1, "Sim A"),
            side_b=Side(SideEnum.B, 2, "Sim B"),
        )
        match.side_a.update_active_viewers(viewers_a)
        match.side_b.update_active_viewers(viewers_b)

        # Trạng thái kỹ năng của hai phe
        skills_a = SideSkillState()
        skills_b = SideSkillState()

        match.transition_to(MatchPhase.FIGHTING, self.config.fight_s)

        tick = 0
        max_ticks = self.config.fight_s + self.config.overtime_s + 10
        lead_changes = 0
        skills_activated = 0
        last_leading_side: Optional[str] = None

        while tick < max_ticks:
            tick += 1
            match.tick()

            # ---- Tính active viewers (cập nhật mỗi tick với noise nhỏ) ----
            active_a = self.participation.active_viewers(viewers_a)
            active_b = self.participation.active_viewers(viewers_b)

            is_golden = match.time_left <= self.config.golden_hour_seconds

            # ---- Lực thô từ tim ----
            raw_a = self.participation.tick_force(active_a)
            raw_b = self.participation.tick_force(active_b)

            if match.phase == MatchPhase.FIGHTING:
                raw_a = apply_golden_hour(
                    raw_a, match.time_left,
                    self.config.golden_hour_seconds, self.config.golden_hour_factor)
                raw_b = apply_golden_hour(
                    raw_b, match.time_left,
                    self.config.golden_hour_seconds, self.config.golden_hour_factor)

            # ---- Cổ vũ (bình luận tên tỉnh): mô phỏng đơn giản ----
            cheer_a = random.randint(0, max(1, active_a // 20)) * self.config.cheer_points
            cheer_b = random.randint(0, max(1, active_b // 20)) * self.config.cheer_points
            raw_a += cheer_a
            raw_b += cheer_b

            # ---- Cộng lực từ kỹ năng Cổ vũ (tier 1) ----
            raw_a += skills_a.pending_cheer
            raw_b += skills_b.pending_cheer
            skills_a.pending_cheer = 0.0
            skills_b.pending_cheer = 0.0

            # ---- Quà tặng ----
            for tier in self.gifts.roll_gifts(active_a):
                push = self._apply_gifts(tier, skills_a, skills_b, match, SideEnum.A)
                skills_activated += 1
                if push > 0:
                    match.rope.update(push)  # Đẩy tức thì về phía A (dương)
            for tier in self.gifts.roll_gifts(active_b):
                push = self._apply_gifts(tier, skills_b, skills_a, match, SideEnum.B)
                skills_activated += 1
                if push > 0:
                    match.rope.update(-push)  # Đẩy tức thì về phía B (âm)

            # ---- Cập nhật thời gian kỹ năng ----
            if skills_a.buff_remaining > 0:
                skills_a.buff_remaining -= 1
                if skills_a.buff_remaining == 0:
                    skills_a.buff_multiplier = 1.0
            if skills_b.buff_remaining > 0:
                skills_b.buff_remaining -= 1
                if skills_b.buff_remaining == 0:
                    skills_b.buff_multiplier = 1.0
            if skills_a.shield_on_opponent > 0:
                skills_a.shield_on_opponent -= 1
            if skills_b.shield_on_opponent > 0:
                skills_b.shield_on_opponent -= 1

            # ---- Handicap (dùng active viewers, không phải tổng viewer) ----
            h_a = calculate_handicap(
                active_a, active_b,
                self.config.handicap_k,
                self.config.handicap_min,
                self.handicap_max,
                self.config.handicap_power
            )
            h_b = calculate_handicap(
                active_b, active_a,
                self.config.handicap_k,
                self.config.handicap_min,
                self.handicap_max,
                self.config.handicap_power
            )

            boost_a, boost_b = calculate_underdog_boost(
                active_a, active_b,
                self.config.underdog_boost_threshold_high,
                self.config.underdog_boost_threshold_medium,
                self.config.underdog_boost_factor_high,
                self.config.underdog_boost_factor_medium
            )

            # ---- Lực thực = thô × handicap × buff kỹ năng × underdog boost ----
            force_a = raw_a * h_a * skills_a.buff_multiplier * boost_a
            force_b = raw_b * h_b * skills_b.buff_multiplier * boost_b

            # ---- Khiên: giảm lực đối phương ×0.7 ----
            if skills_a.shield_on_opponent > 0:
                force_b *= 0.7
            if skills_b.shield_on_opponent > 0:
                force_a *= 0.7

            # ---- Comeback (một lần duy nhất, đúng đặc tả 5.2) ----
            force_a, force_b = apply_comeback(
                force_a, force_b, match.rope.position,
                self.config.comeback_threshold, self.config.comeback_factor)

            # ---- Overtime multiplier (một lần duy nhất) ----
            is_overtime = match.phase == MatchPhase.OVERTIME
            force_a = apply_overtime_multiplier(force_a, is_overtime,
                                                self.config.overtime_multiplier)
            force_b = apply_overtime_multiplier(force_b, is_overtime,
                                                self.config.overtime_multiplier)

            # ---- Delta P ----
            delta = calculate_delta_p(force_a, force_b,
                                      self.config.step_max,
                                      self.config.smooth)
            match.rope.update(delta)

            # ---- Theo dõi lead changes ----
            current_leader = 'A' if match.rope.position > 0 else ('B' if match.rope.position < 0 else None)
            if current_leader and last_leading_side and current_leader != last_leading_side:
                lead_changes += 1
            if current_leader:
                last_leading_side = current_leader

            # ---- Kiểm tra KO ----
            if match.rope.is_ko:
                winner = 'A' if match.rope.position > 0 else 'B'
                return SimulationResult(
                    winner=winner, end_reason=EndReason.KO,
                    final_rope=match.rope.position, duration_ticks=tick,
                    side_a_viewers=viewers_a, side_b_viewers=viewers_b,
                    lead_changes=lead_changes, skills_activated=skills_activated
                )

            # ---- Hết giờ FIGHTING ----
            if match.phase == MatchPhase.FIGHTING and match.time_left <= 0:
                if match.rope.is_near_center:
                    match.transition_to(MatchPhase.OVERTIME, self.config.overtime_s)
                else:
                    winner = 'A' if match.rope.position > 0 else 'B'
                    return SimulationResult(
                        winner=winner, end_reason=EndReason.TIMEOUT,
                        final_rope=match.rope.position, duration_ticks=tick,
                        side_a_viewers=viewers_a, side_b_viewers=viewers_b,
                        lead_changes=lead_changes, skills_activated=skills_activated
                    )

            # ---- Hết giờ OVERTIME ----
            if match.phase == MatchPhase.OVERTIME and match.time_left <= 0:
                if match.rope.position > 0:
                    winner = 'A'
                elif match.rope.position < 0:
                    winner = 'B'
                else:
                    winner = 'DRAW'
                return SimulationResult(
                    winner=winner, end_reason=EndReason.OVERTIME_TIMEOUT,
                    final_rope=match.rope.position, duration_ticks=tick,
                    side_a_viewers=viewers_a, side_b_viewers=viewers_b,
                    lead_changes=lead_changes, skills_activated=skills_activated
                )

        return SimulationResult(
            winner='DRAW', end_reason=EndReason.OVERTIME_TIMEOUT,
            final_rope=match.rope.position, duration_ticks=tick,
            side_a_viewers=viewers_a, side_b_viewers=viewers_b,
            lead_changes=lead_changes, skills_activated=skills_activated
        )


# ============================================================
# CHẠY MÔ PHỎNG VÀ THỐNG KÊ
# ============================================================

async def run_simulation(scenario: str, num_matches: int,
                         handicap_max: float) -> Dict:
    """Chạy nhiều trận và thống kê kết quả."""
    config = GameConfig.from_env()
    participation = ParticipationModel()
    gifts = GiftSimulator(skill_budget=config.skill_budget_per_side)
    simulator = MatchSimulatorV2(config, scenario, participation,
                                 gifts, handicap_max)

    results: List[SimulationResult] = []
    wins_a = wins_b = draws = 0
    total_ticks = total_lead_changes = total_skills = 0

    print(f"\n{'='*70}")
    print(f"MÔ PHỎNG CÂN BẰNG V2: {scenario.upper()}")
    print(f"Số trận: {num_matches} | handicap_max: {handicap_max}")
    print(f"{'='*70}")

    for i in range(num_matches):
        result = await simulator.run_match()
        results.append(result)

        if result.winner == 'A':
            wins_a += 1
        elif result.winner == 'B':
            wins_b += 1
        else:
            draws += 1
        total_ticks += result.duration_ticks
        total_lead_changes += result.lead_changes
        total_skills += result.skills_activated

        if (i + 1) % 100 == 0:
            print(f"  Đã chạy {i + 1}/{num_matches} trận...")

    total_decided = wins_a + wins_b
    win_rate_a = wins_a / total_decided * 100 if total_decided > 0 else 0
    win_rate_b = wins_b / total_decided * 100 if total_decided > 0 else 0
    avg_ticks = total_ticks / num_matches if num_matches > 0 else 0
    avg_lead_changes = total_lead_changes / num_matches if num_matches > 0 else 0

    ko_count = sum(1 for r in results if r.end_reason == EndReason.KO)
    timeout_count = sum(1 for r in results if r.end_reason == EndReason.TIMEOUT)
    overtime_count = sum(1 for r in results if r.end_reason == EndReason.OVERTIME_TIMEOUT)

    print(f"\n{'─'*70}")
    print(f"KẾT QUẢ: {scenario}")
    print(f"{'─'*70}")
    print(f"  Phe A thắng:       {wins_a:4d} ({win_rate_a:.1f}%)")
    print(f"  Phe B thắng:       {wins_b:4d} ({win_rate_b:.1f}%)")
    print(f"  Hòa:               {draws:4d}")
    print(f"{'─'*70}")
    print(f"  KO:                {ko_count:4d} ({ko_count/num_matches*100:.1f}%)")
    print(f"  Timeout:           {timeout_count:4d} ({timeout_count/num_matches*100:.1f}%)")
    print(f"  Overtime:          {overtime_count:4d} ({overtime_count/num_matches*100:.1f}%)")
    print(f"{'─'*70}")
    print(f"  Thời lượng TB:     {avg_ticks:.0f} giây")
    print(f"  Đổi chiều TB:      {avg_lead_changes:.1f} lần/trận")
    print(f"  Kỹ năng TB:        {total_skills/num_matches:.1f} lần/trận")
    print(f"{'─'*70}")

    return {
        "scenario": scenario, "matches": num_matches,
        "wins_a": wins_a, "wins_b": wins_b, "draws": draws,
        "win_rate_a": win_rate_a, "win_rate_b": win_rate_b,
        "avg_duration": avg_ticks, "avg_lead_changes": avg_lead_changes,
        "handicap_max": handicap_max,
    }


async def main():
    parser = argparse.ArgumentParser(description="Balance Simulator V2")
    parser.add_argument("--matches", type=int, default=500)
    parser.add_argument("--scenario", type=str, default="all",
                        choices=["balanced", "uneven_10_vs_1000",
                                 "uneven_50_vs_200", "slight_advantage", "all"])
    parser.add_argument("--handicap-max", type=float, default=1.4,
                        help="Giá trị handicap_max để thử nghiệm (mặc định 1.4 theo đặc tả)")
    args = parser.parse_args()

    scenarios = ["balanced", "uneven_10_vs_1000", "uneven_50_vs_200", "slight_advantage"] \
        if args.scenario == "all" else [args.scenario]

    all_results = []
    for scenario in scenarios:
        result = await run_simulation(scenario, args.matches, args.handicap_max)
        all_results.append(result)

    if len(all_results) > 1:
        print(f"\n{'='*70}")
        print(f"BẢNG TỔNG KẾT (handicap_max = {args.handicap_max})")
        print(f"{'='*70}")
        print(f"{'Kịch bản':<22} {'A thắng':<10} {'B thắng':<10} "
              f"{'TB (s)':<8} {'Đổi chiều':<10}")
        print(f"{'─'*70}")
        for r in all_results:
            print(f"{r['scenario']:<22} {r['win_rate_a']:.1f}%{'':<5} "
                  f"{r['win_rate_b']:.1f}%{'':<5} {r['avg_duration']:.0f}{'':<5} "
                  f"{r['avg_lead_changes']:.1f}")
        print(f"{'='*70}")


if __name__ == "__main__":
    asyncio.run(main())