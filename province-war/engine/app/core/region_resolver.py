"""
Chuẩn hóa và nhận diện tên tỉnh thành (đặc tả mục 4.5).

Quy trình:
1. Chuyển chữ thường, bỏ dấu tiếng Việt (đ -> d).
2. Bỏ tiền tố thừa: tp, thanh pho, tinh.
3. Tra alias (khớp chính xác, cả có dấu cách lẫn không dấu cách).
4. Nếu không khớp và tên đủ dài: cho phép sai đúng 1 ký tự, chỉ nhận
   khi có đúng một kết quả. Nhiều kết quả -> bỏ qua (không đoán).
"""
import re
import unicodedata
from typing import Dict, Iterable, Optional, Tuple

_PREFIXES = ("thanh pho ", "tp ", "tinh ", "thi xa ", "tx ")


def normalize_text(text: str) -> str:
    """Chuẩn hóa chuỗi: thường, không dấu, chỉ giữ a-z0-9 và khoảng trắng đơn."""
    if not text:
        return ""
    s = text.strip().lower().replace("đ", "d")
    s = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def strip_prefix(normalized: str) -> str:
    """Bỏ tiền tố hành chính thừa."""
    for prefix in _PREFIXES:
        if normalized.startswith(prefix):
            return normalized[len(prefix):].strip()
    return normalized


class RegionResolver:
    """Tra tên tỉnh từ text người xem gõ."""

    def __init__(self, regions: Iterable[Tuple[int, str, str]] = (),
                 aliases: Iterable[Tuple[int, str]] = ()):
        """
        Args:
            regions: (region_id, code, name)
            aliases: (region_id, alias_normalized)
        """
        self._exact: Dict[str, int] = {}
        self._names: Dict[int, str] = {}
        for region_id, code, name in regions:
            self._names[region_id] = name
            for raw in (code, name):
                self.add_alias(region_id, raw)
        for region_id, alias in aliases:
            if region_id in self._names:
                self.add_alias(region_id, alias)

    def add_alias(self, region_id: int, raw: str) -> None:
        norm = normalize_text(raw)
        if not norm:
            return
        self._exact[norm] = region_id
        compact = norm.replace(" ", "")
        if compact:
            self._exact[compact] = region_id
        stripped = strip_prefix(norm)
        if stripped and stripped != norm:
            self._exact[stripped] = region_id

    def region_name(self, region_id: int) -> Optional[str]:
        return self._names.get(region_id)

    def resolve(self, text: str) -> Optional[int]:
        norm = normalize_text(text)
        if not norm:
            return None

        # 1) Khớp chính xác (kể cả bỏ tiền tố / bỏ dấu cách)
        for cand in (norm, strip_prefix(norm), norm.replace(" ", "")):
            if cand and cand in self._exact:
                return self._exact[cand]

        # 2) Sai 1 ký tự, chỉ khi tên đủ dài và kết quả duy nhất
        compact = norm.replace(" ", "")
        candidates = set()
        if len(norm) >= 4:
            for key, rid in self._exact.items():
                if len(key) == len(norm):
                    diff = sum(1 for a, b in zip(key, norm) if a != b)
                    if diff == 1:
                        candidates.add(rid)
        if len(compact) >= 4:
            for key, rid in self._exact.items():
                key_c = key.replace(" ", "")
                if len(key_c) == len(compact):
                    diff = sum(1 for a, b in zip(key_c, compact) if a != b)
                    if diff == 1:
                        candidates.add(rid)
        if len(candidates) == 1:
            return next(iter(candidates))
        return None
