"""
Rope - Quản lý vị trí dây kéo co.

Tại sao cần class Rope?
- Tập trung logic của dây (vị trí, KO, hiệp phụ)
- Dễ dàng test và mở rộng
- Tách biệt với logic của phe
"""

from dataclasses import dataclass


@dataclass
class Rope:
    """Vị trí và trạng thái của dây kéo co."""
    
    position: float = 0.0  # Vị trí hiện tại (-1000 đến +1000)
    rope_max: int = 1000   # Biên tối đa
    
    @property
    def is_ko(self) -> bool:
        """Kiểm tra có hạ gục không."""
        return abs(self.position) >= self.rope_max
    
    @property
    def winning_side(self) -> str:
        """Phe đang dẫn (A nếu P > 0, B nếu P < 0, None nếu bằng 0)."""
        if self.position > 0:
            return 'A'
        elif self.position < 0:
            return 'B'
        return None
    
    @property
    def is_near_center(self) -> bool:
        """Kiểm tra dây có gần giữa không (để quyết định hiệp phụ)."""
        # Theo đặc tả: |P| < 100 thì vào hiệp phụ
        return abs(self.position) < 100
    
    def update(self, delta_p: float) -> None:
        """Cập nhật vị trí dây."""
        self.position = max(-self.rope_max, min(self.rope_max, self.position + delta_p))
    
    def reset(self) -> None:
        """Reset dây về giữa."""
        self.position = 0.0