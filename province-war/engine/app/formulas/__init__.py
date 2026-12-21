"""
Formulas package - Các công thức tính toán cốt lõi.

Tại sao tách thành package riêng?
- Các công thức là nghiệp vụ cốt lõi, cần được test kỹ
- Tách riêng để dễ test unit, không phụ thuộc vào các thành phần khác
- Có thể tái sử dụng trong simulator, admin tool, v.v.
"""

from .handicap import calculate_handicap, calculate_underdog_boost
from .delta_p import calculate_delta_p, clamp_rope_position

__all__ = [
    'calculate_handicap',
    'calculate_underdog_boost',  # ← THÊM
    'calculate_delta_p',
    'clamp_rope_position',
]