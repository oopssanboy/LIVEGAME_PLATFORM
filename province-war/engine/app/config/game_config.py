"""
GameConfig - Đọc và quản lý cấu hình game.

Tại sao cần file này?
- Tập trung tất cả tham số cấu hình vào một chỗ
- Dễ dàng thay đổi mà không cần sửa code
- Có thể load từ file .env hoặc database sau này
"""

import os
from dataclasses import dataclass
from dotenv import load_dotenv

# Load biến môi trường từ file .env
load_dotenv()


@dataclass
class GameConfig:
    """Cấu hình game, load từ environment variables."""
    
    # Database connections
    database_url: str
    redis_url: str
    
    # Game parameters (từ đặc tả mục 5.7)
    tick_ms: int = 1000
    rope_max: int = 1000
    step_max: int = 40  # M - bước tối đa mỗi tick
    smooth: int = 50    # S - hằng số làm mượt
    
    # Rate limits
    like_cap_per_viewer_tick: int = 15
    cheer_points: int = 5
    cheer_cooldown_s: int = 3
    
    # Handicap
    handicap_k: int = 20
    handicap_min: float = 0.3  # ← ĐỔI từ 0.7 xuống 0.5
    handicap_max: float = 3.0  # ← ĐỔI từ 1.4 lên 2.0
    handicap_power: float = 0.75
    
    # Comeback
    comeback_threshold: int = 600  # ← ĐỔI từ 700 xuống 600
    comeback_factor: float = 0.75  # ← ĐỔI từ 0.85 xuống 0.75

    # Underdog Boost (MỚI)
    underdog_boost_threshold_high: int = 10
    underdog_boost_threshold_medium: int = 5
    underdog_boost_factor_high: float = 2.0
    underdog_boost_factor_medium: float = 1.5
    
    # Skills
    skill_budget_per_side: int = 400
    last_seconds_skill_damp: int = 5
    last_seconds_skill_factor: float = 0.5
    
    # Golden hour
    golden_hour_seconds: int = 20
    golden_hour_factor: float = 1.25
    
    # Phase durations
    lobby_s: int = 25
    fight_s: int = 150
    overtime_s: int = 30
    
    # Win streak
    max_win_streak: int = 5
    
    @classmethod
    def from_env(cls) -> 'GameConfig':
        """Tạo config từ environment variables."""
        return cls(
            database_url=os.getenv('DATABASE_URL', 'postgresql://localhost:5432/province_war_db'),
            redis_url=os.getenv('REDIS_URL', 'redis://localhost:6379/0'),
            tick_ms=int(os.getenv('TICK_MS', '1000')),
            rope_max=int(os.getenv('ROPE_MAX', '1000')),
            step_max=int(os.getenv('STEP_MAX', '40')),
            smooth=int(os.getenv('SMOOTH', '50')),
        )
    
    def validate(self) -> None:
        """Kiểm tra config hợp lệ."""
        if self.tick_ms <= 0:
            raise ValueError("tick_ms must be positive")
        if self.rope_max <= 0:
            raise ValueError("rope_max must be positive")
        if self.step_max <= 0:
            raise ValueError("step_max must be positive")
        if self.smooth < 0:
            raise ValueError("smooth must be non-negative")
        if not (0 < self.handicap_min <= self.handicap_max):
            raise ValueError("handicap_min must be <= handicap_max")