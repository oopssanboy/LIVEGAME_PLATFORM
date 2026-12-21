"""
Formulas package - Các công thức tính toán cốt lõi.
Nguồn duy nhất cho mọi công thức game, dùng chung bởi engine và simulator.
"""
from .handicap import calculate_handicap, calculate_underdog_boost
from .delta_p import calculate_delta_p, clamp_rope_position
from .balance import apply_comeback, apply_golden_hour, apply_overtime_multiplier

__all__ = [
    'calculate_handicap',
    'calculate_underdog_boost',
    'calculate_delta_p',
    'clamp_rope_position',
    'apply_comeback',
    'apply_golden_hour',
    'apply_overtime_multiplier',
]