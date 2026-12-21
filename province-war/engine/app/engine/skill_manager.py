"""
Skill Manager - Quản lý kỹ năng quà tặng.

Tại sao cần file này?
- Tách biệt logic kỹ năng khỏi logic trận đấu chính
- Dễ test, dễ bảo trì
- Theo đặc tả mục 5.4: 5 cấp kỹ năng với ngân sách 400 đơn vị

Cách hoạt động:
- Mỗi khi có quà, Publisher đẩy event vào Redis
- Engine đọc event, xác định tier từ số xu
- SkillManager áp dụng hiệu ứng tương ứng
- Hiệu ứng có thời gian (buff, shield) được tick mỗi giây
"""

from dataclasses import dataclass
from typing import Dict, List, Tuple, Optional
from app.core.enums import Side as SideEnum


@dataclass
class SkillState:
    """
    Trạng thái kỹ năng của một phe.
    
    Tại sao cần dataclass riêng?
    - Tập trung tất cả trạng thái kỹ năng vào một chỗ
    - Dễ serialize/deserialize cho snapshot
    - Dễ test độc lập
    """
    buff_multiplier: float = 1.0       # Hệ số nhân lực (tier 2, 5)
    buff_remaining: int = 0            # Số giây còn lại của buff
    shield_on_opponent: int = 0        # Số giây đối phương bị giảm lực (tier 3)
    pending_cheer: float = 0.0         # Lực cộng tick kế tiếp (tier 1)
    budget_used: float = 0.0           # Ngân sách dịch chuyển đã dùng
    mascot_used: bool = False          # Linh vật chỉ 1 lần/trận (tier 5)
    
    def to_dict(self) -> dict:
        """Serialize để lưu snapshot."""
        return {
            "buff_multiplier": self.buff_multiplier,
            "buff_remaining": self.buff_remaining,
            "shield_on_opponent": self.shield_on_opponent,
            "pending_cheer": self.pending_cheer,
            "budget_used": self.budget_used,
            "mascot_used": self.mascot_used,
        }
    
    @classmethod
    def from_dict(cls, data: dict) -> 'SkillState':
        """Deserialize từ snapshot."""
        state = cls()
        state.buff_multiplier = data.get("buff_multiplier", 1.0)
        state.buff_remaining = data.get("buff_remaining", 0)
        state.shield_on_opponent = data.get("shield_on_opponent", 0)
        state.pending_cheer = data.get("pending_cheer", 0.0)
        state.budget_used = data.get("budget_used", 0.0)
        state.mascot_used = data.get("mascot_used", False)
        return state
    
    def tick(self) -> None:
        """
        Cập nhật trạng thái sau mỗi tick (1 giây).
        Giảm thời gian buff/shield, reset multiplier khi hết thời gian.
        """
        if self.buff_remaining > 0:
            self.buff_remaining -= 1
            if self.buff_remaining == 0:
                self.buff_multiplier = 1.0
        if self.shield_on_opponent > 0:
            self.shield_on_opponent -= 1


class SkillManager:
    """
    Quản lý kỹ năng quà tặng cho cả trận đấu.
    
    Tại sao cần class này?
    - Tập trung logic xác định tier và áp dụng hiệu ứng
    - Theo dõi ngân sách kỹ năng của cả hai phe
    - Lưu danh sách activations để persist sau trận
    """
    
    # Định nghĩa các cấp kỹ năng theo đặc tả mục 5.4
    # (tier, min_coins, max_coins, skill_name, display_name)
    TIER_DEFINITIONS = [
        (1, 1, 9, 'cheer', 'Cổ vũ'),
        (2, 10, 49, 'boost', 'Tăng lực'),
        (3, 50, 199, 'shield', 'Khiên'),
        (4, 200, 999, 'storm', 'Bão tố'),
        (5, 1000, 999999, 'mascot', 'Linh vật'),
    ]
    
    def __init__(self, config):
        """
        Khởi tạo SkillManager.
        
        Args:
            config: GameConfig chứa skill_budget_per_side và last_seconds_skill_*
        """
        self.config = config
        self.states: Dict[SideEnum, SkillState] = {
            SideEnum.A: SkillState(),
            SideEnum.B: SkillState(),
        }
        self.activations: List[dict] = []  # Lưu để persist sau trận
    
    def coins_to_tier(self, coins: int) -> int:
        """
        Xác định tier dựa trên số xu.
        
        Args:
            coins: Tổng số xu của quà (coins × quantity)
        
        Returns:
            Tier (1-5) hoặc 0 nếu không hợp lệ
        """
        for tier, min_c, max_c, _, _ in self.TIER_DEFINITIONS:
            if min_c <= coins <= max_c:
                return tier
        return 0
    
    def get_tier_info(self, tier: int) -> Tuple[str, str]:
        """Lấy skill_name và display_name của tier."""
        for t, _, _, skill_name, display_name in self.TIER_DEFINITIONS:
            if t == tier:
                return skill_name, display_name
        return '', ''
    
    def apply_gift(
        self,
        tier: int,
        side: SideEnum,
        viewer_id: str,
        gift_event_id: str,
        coins: int,
        match_time_left: int,
    ) -> dict:
        """
        Áp dụng một quà tặng.
        
        Args:
            tier: Cấp kỹ năng (1-5)
            side: Phe nhận quà
            viewer_id: ID người tặng
            gift_event_id: ID duy nhất của event quà (để chống trùng)
            coins: Tổng số xu
            match_time_left: Thời gian còn lại của trận (để kiểm tra 5 giây cuối)
        
        Returns:
            Dict chứa thông tin kích hoạt:
            {
                'tier': int,
                'skill_name': str,
                'display_name': str,
                'displacement': float,  # Độ dịch chuyển tức thì (tier 4)
                'applied': bool,  # Có được áp dụng không
                'budget_remaining': float,
                'viewer_id': str,
                'gift_event_id': str,
                'side': str,
                'coins': int,
            }
        """
        state = self.states[side]
                
        skill_name, display_name = self.get_tier_info(tier)
        is_last_seconds = match_time_left <= self.config.last_seconds_skill_damp
        
        result = {
            'tier': tier,
            'skill_name': skill_name,
            'display_name': display_name,
            'displacement': 0.0,
            'applied': True,
            'budget_remaining': self.config.skill_budget_per_side - state.budget_used,
            'viewer_id': viewer_id,
            'gift_event_id': gift_event_id,
            'side': side.value,
            'coins': coins,
        }
        
        if tier == 1:
            # Cổ vũ: +40 lực thô tick kế tiếp
            state.pending_cheer += 40.0
            
        elif tier == 2:
            # Tăng lực: ×1.3 trong 8 giây
            # Không cộng dồn: kích hoạt lại chỉ làm mới thời gian.
            # Không được hạ thấp buff mạnh hơn đang có (Linh vật ×1.5).
            if state.buff_multiplier > 1.3 and state.buff_remaining > 0:
                # Đang có buff mạnh hơn (Linh vật ×1.5) — không hạ xuống/hết sớm
                pass
            else:
                state.buff_multiplier = max(state.buff_multiplier, 1.3)
                state.buff_remaining = 8

        elif tier == 3:
            # Khiên: đối phương ×0.7 trong 6 giây.
            # Cờ shield_on_opponent đặt trên state của phe cast; với mỗi phe,
            # get_force_multiplier kiểm tra cờ của ĐỐI PHƯƠNG để giảm lực.
            state.shield_on_opponent = 6
            
        elif tier == 4:
            # Bão tố: đẩy dây +120 tức thì
            push = 120.0
            if is_last_seconds:
                # 5 giây cuối: giảm một nửa để chống "bắn quà" lật kết quả
                push *= self.config.last_seconds_skill_factor
            
            # Kiểm tra ngân sách
            remaining_budget = self.config.skill_budget_per_side - state.budget_used
            if remaining_budget <= 0:
                # Hết ngân sách: hiệu ứng hình ảnh vẫn chiếu nhưng không đẩy
                result['applied'] = False
                result['displacement'] = 0.0
            else:
                applied_push = min(push, remaining_budget)
                state.budget_used += applied_push
                result['displacement'] = applied_push
                result['budget_remaining'] = self.config.skill_budget_per_side - state.budget_used
            
        elif tier == 5:
            # Linh vật: ×1.5 trong 12 giây, chỉ 1 lần mỗi trận
            if state.mascot_used:
                # Đã dùng rồi, không áp dụng
                result['applied'] = False
            else:
                state.mascot_used = True
                state.buff_multiplier = max(state.buff_multiplier, 1.5)
                state.buff_remaining = 12
        
        # Lưu vào danh sách activations để persist sau
        self.activations.append(result)
        return result
    
    def tick(self) -> None:
        """Cập nhật trạng thái kỹ năng sau mỗi tick (gọi cuối mỗi tick)."""
        for state in self.states.values():
            state.tick()
    
    def get_force_multiplier(self, side: SideEnum) -> float:
        """
        Lấy hệ số nhân lực của một phe.
        Bao gồm buff của mình và shield từ đối phương.
        
        Ví dụ:
        - Phe A có buff ×1.3, phe B có khiên → A bị ×0.7
        - Kết quả: 1.3 × 0.7 = 0.91
        """
        state = self.states[side]
        multiplier = state.buff_multiplier
        
        # Kiểm tra Khiên từ đối phương (cờ lưu trên state phe cast)
        opponent = SideEnum.B if side == SideEnum.A else SideEnum.A
        if self.states[opponent].shield_on_opponent > 0:
            multiplier *= 0.7
        
        return multiplier
    
    def get_pending_cheer(self, side: SideEnum) -> float:
        """
        Lấy lực cộng thêm từ kỹ năng Cổ vũ (tier 1).
        Sau khi lấy, reset về 0 (vì đã dùng).
        """
        cheer = self.states[side].pending_cheer
        self.states[side].pending_cheer = 0.0
        return cheer
    
    def to_dict(self) -> dict:
        """Serialize để lưu snapshot."""
        return {
            'A': self.states[SideEnum.A].to_dict(),
            'B': self.states[SideEnum.B].to_dict(),
        }
    
    @classmethod
    def from_dict(cls, data: dict, config) -> 'SkillManager':
        """Deserialize từ snapshot."""
        manager = cls(config)
        if 'A' in data:
            manager.states[SideEnum.A] = SkillState.from_dict(data['A'])
        if 'B' in data:
            manager.states[SideEnum.B] = SkillState.from_dict(data['B'])
        return manager