"""
GameConfig - Đọc và quản lý cấu hình game.

Tập trung tất cả tham số vào một chỗ. Mặc định theo đặc tả mục 5.7.
Mọi thay đổi phải có lý do và được ghi chú — không sửa ngầm định.
"""
import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()


@dataclass
class GameConfig:
    """Cấu hình game. Mặc định = đặc tả mục 5.7."""

    # Database connections
    database_url: str
    redis_url: str

    # Game parameters (đặc tả 5.7)
    tick_ms: int = 1000
    rope_max: int = 1000
    step_max: int = 40      # M
    smooth: int = 50        # S

    # Rate limits (đặc tả 5.1)
    like_cap_per_viewer_tick: int = 15
    cheer_points: int = 5
    cheer_cooldown_s: int = 3

    # Handicap (đặc tả 5.3)
    handicap_k: int = 20
    handicap_min: float = 0.7
    handicap_max: float = 1.4
    handicap_power: float = 0.5   # sqrt theo đặc tả

    # Comeback (đặc tả 5.2)
    comeback_threshold: int = 700
    comeback_factor: float = 0.85

    # Golden hour (đặc tả 5.5)
    golden_hour_seconds: int = 20
    golden_hour_factor: float = 1.25

    # Overtime (đặc tả 5.5)
    overtime_multiplier: float = 1.25

    # Underdog boost (MỞ RỘNG - không có trong đặc tả)
    # Mặc định TẮT (factor = 1.0). Chỉ bật khi có dữ liệu cân bằng chứng minh cần.
    underdog_boost_threshold_high: int = 10
    underdog_boost_threshold_medium: int = 5
    underdog_boost_factor_high: float = 1.0
    underdog_boost_factor_medium: float = 1.0

    # Skills (đặc tả 5.4)
    skill_budget_per_side: int = 400
    last_seconds_skill_damp: int = 5
    last_seconds_skill_factor: float = 0.5

    # Phase durations (đặc tả 4.2)
    lobby_s: int = 25
    countdown_s: int = 5
    fight_s: int = 150
    overtime_s: int = 30
    result_s: int = 12
    intermission_s: int = 8

    # Win streak
    max_win_streak: int = 5

    # Viewer activity tracking
    active_viewer_window_s: int = 60
    side_change_window_s: int = 20

    # Lobby / automation (đặc tả mục 12)
    min_active_viewers: int = 3

    # Anti-spam bình luận (đặc tả mục 13)
    duplicate_comment_window_s: int = 10
    max_comments_per_minute: int = 20

    # Bể chờ tim cho viewer chưa chọn phe (đặc tả 4.3)
    pending_like_pool_max: int = 100
    pending_like_pool_window_s: int = 20

    # Follow / share (đặc tả 5.1)
    follow_points: int = 50
    share_points: int = 100

    # Đổi quê quán (đặc tả 4.3)
    home_change_cooldown_s: int = 24 * 3600

    # Phục hồi sau khi engine restart (đặc tả 14.2)
    recovery_max_downtime_s: int = 30

    @classmethod
    def from_env(cls) -> 'GameConfig':
        """Tạo config từ environment variables, fallback về mặc định đặc tả."""
        return cls(
            database_url=os.getenv(
                'DATABASE_URL',
                'postgresql://province_war:pw_secret_2026@localhost:5433/province_war_db',
            ),
            redis_url=os.getenv('REDIS_URL', 'redis://localhost:6379/0'),
            tick_ms=int(os.getenv('TICK_MS', '1000')),
            rope_max=int(os.getenv('ROPE_MAX', '1000')),
            step_max=int(os.getenv('STEP_MAX', '40')),
            smooth=int(os.getenv('SMOOTH', '50')),
            like_cap_per_viewer_tick=int(os.getenv('LIKE_CAP_PER_VIEWER_TICK', '15')),
            cheer_points=int(os.getenv('CHEER_POINTS', '5')),
            cheer_cooldown_s=int(os.getenv('CHEER_COOLDOWN_S', '3')),
            handicap_k=int(os.getenv('HANDICAP_K', '20')),
            handicap_min=float(os.getenv('HANDICAP_MIN', '0.7')),
            handicap_max=float(os.getenv('HANDICAP_MAX', '1.4')),
            handicap_power=float(os.getenv('HANDICAP_POWER', '0.5')),
            comeback_threshold=int(os.getenv('COMEBACK_THRESHOLD', '700')),
            comeback_factor=float(os.getenv('COMEBACK_FACTOR', '0.85')),
            golden_hour_seconds=int(os.getenv('GOLDEN_HOUR_SECONDS', '20')),
            golden_hour_factor=float(os.getenv('GOLDEN_HOUR_FACTOR', '1.25')),
            overtime_multiplier=float(os.getenv('OVERTIME_MULTIPLIER', '1.25')),
            skill_budget_per_side=int(os.getenv('SKILL_BUDGET_PER_SIDE', '400')),
            last_seconds_skill_damp=int(os.getenv('LAST_SECONDS_SKILL_DAMP', '5')),
            last_seconds_skill_factor=float(os.getenv('LAST_SECONDS_SKILL_FACTOR', '0.5')),
            lobby_s=int(os.getenv('LOBBY_S', '25')),
            countdown_s=int(os.getenv('COUNTDOWN_S', '5')),
            fight_s=int(os.getenv('FIGHT_S', '150')),
            overtime_s=int(os.getenv('OVERTIME_S', '30')),
            result_s=int(os.getenv('RESULT_S', '12')),
            intermission_s=int(os.getenv('INTERMISSION_S', '8')),
            max_win_streak=int(os.getenv('MAX_WIN_STREAK', '5')),
            min_active_viewers=int(os.getenv('MIN_ACTIVE_VIEWERS', '3')),
            recovery_max_downtime_s=int(os.getenv('RECOVERY_MAX_DOWNTIME_S', '30')),
        )

    def validate(self) -> None:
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