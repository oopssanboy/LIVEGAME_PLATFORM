"""
Unit test cho hệ thống kỹ năng quà tặng.
Test theo đặc tả mục 5.4.
"""

import pytest
from app.engine.skill_manager import SkillManager, SkillState
from app.config.game_config import GameConfig
from app.core.enums import Side as SideEnum


@pytest.fixture
def config():
    return GameConfig(database_url="", redis_url="")


@pytest.fixture
def skill_manager(config):
    return SkillManager(config)


class TestCoinsToTier:
    """Test xác định tier từ số xu."""
    
    def test_tier_1(self, skill_manager):
        assert skill_manager.coins_to_tier(1) == 1
        assert skill_manager.coins_to_tier(5) == 1
        assert skill_manager.coins_to_tier(9) == 1
    
    def test_tier_2(self, skill_manager):
        assert skill_manager.coins_to_tier(10) == 2
        assert skill_manager.coins_to_tier(49) == 2
    
    def test_tier_3(self, skill_manager):
        assert skill_manager.coins_to_tier(50) == 3
        assert skill_manager.coins_to_tier(199) == 3
    
    def test_tier_4(self, skill_manager):
        assert skill_manager.coins_to_tier(200) == 4
        assert skill_manager.coins_to_tier(999) == 4
    
    def test_tier_5(self, skill_manager):
        assert skill_manager.coins_to_tier(1000) == 5
        assert skill_manager.coins_to_tier(5000) == 5
    
    def test_invalid_zero(self, skill_manager):
        assert skill_manager.coins_to_tier(0) == 0


class TestSkillEffects:
    """Test hiệu ứng của từng tier."""
    
    def test_tier1_cheer_adds_pending(self, skill_manager):
        """Tier 1: Cổ vũ cộng 40 lực tick kế tiếp."""
        result = skill_manager.apply_gift(
            tier=1, side=SideEnum.A, viewer_id="v1",
            gift_event_id="g1", coins=5, match_time_left=100
        )
        assert skill_manager.states[SideEnum.A].pending_cheer == 40.0
        assert result['skill_name'] == 'cheer'
        assert result['applied'] == True
    
    def test_tier2_boost_sets_multiplier(self, skill_manager):
        """Tier 2: Tăng lực ×1.3 trong 8 giây."""
        result = skill_manager.apply_gift(
            tier=2, side=SideEnum.A, viewer_id="v1",
            gift_event_id="g1", coins=20, match_time_left=100
        )
        assert skill_manager.states[SideEnum.A].buff_multiplier == 1.3
        assert skill_manager.states[SideEnum.A].buff_remaining == 8
        assert result['skill_name'] == 'boost'
    
    def test_tier3_shield_on_opponent(self, skill_manager):
        """Tier 3: Khiên giảm lực đối phương ×0.7 trong 6 giây."""
        result = skill_manager.apply_gift(
            tier=3, side=SideEnum.A, viewer_id="v1",
            gift_event_id="g1", coins=100, match_time_left=100
        )
        # Khiên áp lên đối phương (B), không phải phe A
        assert skill_manager.states[SideEnum.A].shield_on_opponent == 6
        assert skill_manager.states[SideEnum.B].shield_on_opponent == 0
        assert result['skill_name'] == 'shield'
    
    def test_tier4_storm_displacement(self, skill_manager):
        """Tier 4: Bão tố đẩy dây +120 tức thì."""
        result = skill_manager.apply_gift(
            tier=4, side=SideEnum.A, viewer_id="v1",
            gift_event_id="g1", coins=500, match_time_left=100
        )
        assert result['displacement'] == 120.0
        assert skill_manager.states[SideEnum.A].budget_used == 120.0
        assert result['skill_name'] == 'storm'
    
    def test_tier4_storm_dampened_last_seconds(self, skill_manager):
        """Tier 4 trong 5 giây cuối: displacement × 0.5."""
        result = skill_manager.apply_gift(
            tier=4, side=SideEnum.A, viewer_id="v1",
            gift_event_id="g1", coins=500, match_time_left=3  # < 5 giây
        )
        assert result['displacement'] == pytest.approx(60.0, abs=0.1)  # 120 * 0.5
    
    def test_tier5_mascot_one_time_only(self, skill_manager):
        """Tier 5: Linh vật chỉ kích hoạt 1 lần mỗi trận."""
        result1 = skill_manager.apply_gift(
            tier=5, side=SideEnum.A, viewer_id="v1",
            gift_event_id="g1", coins=1000, match_time_left=100
        )
        assert result1['applied'] == True
        assert skill_manager.states[SideEnum.A].buff_multiplier == 1.5
        assert skill_manager.states[SideEnum.A].mascot_used == True
        
        # Lần thứ 2: không áp dụng
        result2 = skill_manager.apply_gift(
            tier=5, side=SideEnum.A, viewer_id="v2",
            gift_event_id="g2", coins=1000, match_time_left=90
        )
        assert result2['applied'] == False
        # Buff vẫn giữ nguyên từ lần 1
        assert skill_manager.states[SideEnum.A].buff_multiplier == 1.5
    
    def test_budget_limit(self, skill_manager):
        """Ngân sách 400: vượt quá thì không cộng thêm displacement."""
        # Dùng 350/400 ngân sách
        skill_manager.states[SideEnum.A].budget_used = 350.0
        
        # Tier 4 muốn đẩy 120, nhưng chỉ còn 50
        result = skill_manager.apply_gift(
            tier=4, side=SideEnum.A, viewer_id="v1",
            gift_event_id="g1", coins=500, match_time_left=100
        )
        assert result['displacement'] == 50.0
        assert skill_manager.states[SideEnum.A].budget_used == 400.0
        
        # Hết ngân sách: displacement = 0
        result2 = skill_manager.apply_gift(
            tier=4, side=SideEnum.A, viewer_id="v2",
            gift_event_id="g2", coins=500, match_time_left=90
        )
        assert result2['displacement'] == 0.0
        assert result2['applied'] == False


class TestSkillTick:
    """Test cập nhật trạng thái mỗi tick."""
    
    def test_buff_expires(self, skill_manager):
        """Buff hết thời gian → multiplier về 1.0."""
        skill_manager.states[SideEnum.A].buff_multiplier = 1.3
        skill_manager.states[SideEnum.A].buff_remaining = 1
        
        skill_manager.tick()
        
        assert skill_manager.states[SideEnum.A].buff_multiplier == 1.0
        assert skill_manager.states[SideEnum.A].buff_remaining == 0
    
    def test_shield_expires(self, skill_manager):
        """Shield hết thời gian → về 0."""
        skill_manager.states[SideEnum.A].shield_on_opponent = 1
        
        skill_manager.tick()
        
        assert skill_manager.states[SideEnum.A].shield_on_opponent == 0
    
    def test_force_multiplier_with_shield(self, skill_manager):
        """get_force_multiplier tính cả shield từ đối phương."""
        skill_manager.states[SideEnum.B].shield_on_opponent = 3
        
        mult_a = skill_manager.get_force_multiplier(SideEnum.A)
        mult_b = skill_manager.get_force_multiplier(SideEnum.B)
        
        assert mult_a == pytest.approx(0.7)  # A bị giảm vì B có khiên
        assert mult_b == 1.0  # B không bị ảnh hưởng
    
    def test_force_multiplier_with_buff_and_shield(self, skill_manager):
        """Buff của mình và shield từ đối phương nhân với nhau."""
        skill_manager.states[SideEnum.A].buff_multiplier = 1.3
        skill_manager.states[SideEnum.B].shield_on_opponent = 3
        
        mult_a = skill_manager.get_force_multiplier(SideEnum.A)
        
        # 1.3 × 0.7 = 0.91
        assert mult_a == pytest.approx(0.91, abs=0.01)


class TestSkillSerialization:
    """Test serialize/deserialize cho snapshot."""
    
    def test_roundtrip(self, config):
        """Serialize rồi deserialize phải giữ nguyên giá trị."""
        sm = SkillManager(config)
        
        sm.states[SideEnum.A].buff_multiplier = 1.3
        sm.states[SideEnum.A].buff_remaining = 5
        sm.states[SideEnum.A].budget_used = 100.0
        sm.states[SideEnum.A].mascot_used = True
        sm.states[SideEnum.B].shield_on_opponent = 3
        
        data = sm.to_dict()
        sm2 = SkillManager.from_dict(data, config)
        
        assert sm2.states[SideEnum.A].buff_multiplier == 1.3
        assert sm2.states[SideEnum.A].buff_remaining == 5
        assert sm2.states[SideEnum.A].budget_used == 100.0
        assert sm2.states[SideEnum.A].mascot_used == True
        assert sm2.states[SideEnum.B].shield_on_opponent == 3