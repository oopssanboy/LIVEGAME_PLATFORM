-- ============================================================
-- Province War - Seed Regions
-- Migration: 002
-- Description: Nạp dữ liệu tỉnh thành mẫu cho phát triển
-- 
-- LƯU Ý QUAN TRỌNG (theo đặc tả mục 4.5 và quyết định D1):
-- Dữ liệu này chỉ dùng cho phát triển. Trước khi chạy thật,
-- phải đối chiếu với nguồn chính thức về đơn vị hành chính.
-- Không nhập từ trí nhớ.
-- ============================================================

-- Xóa dữ liệu cũ nếu có (cho môi trường dev)
TRUNCATE region_aliases, region_adjacency, regions RESTART IDENTITY CASCADE;

-- ============================================================
-- 63 TỈNH THÀNH (mẫu rút gọn - thực tế cần đối chiếu nguồn chính thức)
-- ============================================================

INSERT INTO regions (code, name, short_name, macro_region, status) VALUES
  ('hanoi', 'Hà Nội', 'HN', 'north', 'active'),
  ('hcm', 'Thành phố Hồ Chí Minh', 'TP.HCM', 'south', 'active'),
  ('danang', 'Đà Nẵng', 'ĐN', 'central', 'active'),
  ('cantho', 'Cần Thơ', 'CT', 'south', 'active'),
  ('haiphong', 'Hải Phòng', 'HP', 'north', 'active'),
  ('hue', 'Thừa Thiên Huế', 'Huế', 'central', 'active'),
  ('khanhhoa', 'Khánh Hòa', 'KH', 'central', 'active'),
  ('lamdong', 'Lâm Đồng', 'LĐ', 'central', 'active'),
  ('binhduong', 'Bình Dương', 'BD', 'south', 'active'),
  ('dongnai', 'Đồng Nai', 'ĐN', 'south', 'active'),
  ('longan', 'Long An', 'LA', 'south', 'active'),
  ('angiang', 'An Giang', 'AG', 'south', 'active'),
  ('bariavungtau', 'Bà Rịa - Vũng Tàu', 'VT', 'south', 'active'),
  ('bacgiang', 'Bắc Giang', 'BG', 'north', 'active'),
  ('backan', 'Bắc Kạn', 'BK', 'north', 'active'),
  ('baclieu', 'Bạc Liêu', 'BL', 'south', 'active'),
  ('bacninh', 'Bắc Ninh', 'BN', 'north', 'active'),
  ('bentre', 'Bến Tre', 'BT', 'south', 'active'),
  ('binhdinh', 'Bình Định', 'BĐ', 'central', 'active'),
  ('binhphuoc', 'Bình Phước', 'BP', 'south', 'active'),
  ('binhthuan', 'Bình Thuận', 'BTh', 'central', 'active'),
  ('camau', 'Cà Mau', 'CM', 'south', 'active'),
  ('caobang', 'Cao Bằng', 'CB', 'north', 'active'),
  ('daklak', 'Đắk Lắk', 'ĐL', 'central', 'active'),
  ('daknong', 'Đắk Nông', 'ĐN', 'central', 'active'),
  ('dienbien', 'Điện Biên', 'ĐB', 'north', 'active'),
  ('dongthap', 'Đồng Tháp', 'ĐT', 'south', 'active'),
  ('gialai', 'Gia Lai', 'GL', 'central', 'active'),
  ('hagiang', 'Hà Giang', 'HG', 'north', 'active'),
  ('hanam', 'Hà Nam', 'HNa', 'north', 'active'),
  ('hatinh', 'Hà Tĩnh', 'HT', 'central', 'active'),
  ('haiduong', 'Hải Dương', 'HD', 'north', 'active'),
  ('haugiang', 'Hậu Giang', 'HGi', 'south', 'active'),
  ('hoabinh', 'Hòa Bình', 'HB', 'north', 'active'),
  ('hungyen', 'Hưng Yên', 'HY', 'north', 'active'),
  ('kiengiang', 'Kiên Giang', 'KG', 'south', 'active'),
  ('kontum', 'Kon Tum', 'KT', 'central', 'active'),
  ('laichau', 'Lai Châu', 'LC', 'north', 'active'),
  ('langson', 'Lạng Sơn', 'LS', 'north', 'active'),
  ('laocai', 'Lào Cai', 'LCa', 'north', 'active'),
  ('namdinh', 'Nam Định', 'NĐ', 'north', 'active'),
  ('nghean', 'Nghệ An', 'NA', 'central', 'active'),
  ('ninhbinh', 'Ninh Bình', 'NB', 'north', 'active'),
  ('ninhthuan', 'Ninh Thuận', 'NT', 'central', 'active'),
  ('phutho', 'Phú Thọ', 'PT', 'north', 'active'),
  ('phuyen', 'Phú Yên', 'PY', 'central', 'active'),
  ('quangbinh', 'Quảng Bình', 'QB', 'central', 'active'),
  ('quangnam', 'Quảng Nam', 'QNa', 'central', 'active'),
  ('quangngai', 'Quảng Ngãi', 'QNg', 'central', 'active'),
  ('quangninh', 'Quảng Ninh', 'QN', 'north', 'active'),
  ('quangtri', 'Quảng Trị', 'QT', 'central', 'active'),
  ('soctrang', 'Sóc Trăng', 'ST', 'south', 'active'),
  ('sonla', 'Sơn La', 'SL', 'north', 'active'),
  ('tayninh', 'Tây Ninh', 'TN', 'south', 'active'),
  ('thaibinh', 'Thái Bình', 'TB', 'north', 'active'),
  ('thainguyen', 'Thái Nguyên', 'TNg', 'north', 'active'),
  ('thanhhoa', 'Thanh Hóa', 'TH', 'central', 'active'),
  ('tiengiang', 'Tiền Giang', 'TG', 'south', 'active'),
  ('travinh', 'Trà Vinh', 'TV', 'south', 'active'),
  ('tuyenquang', 'Tuyên Quang', 'TQ', 'north', 'active'),
  ('vinhlong', 'Vĩnh Long', 'VL', 'south', 'active'),
  ('vinhphuc', 'Vĩnh Phúc', 'VP', 'north', 'active'),
  ('yenbai', 'Yên Bái', 'YB', 'north', 'active');

-- ============================================================
-- ALIASES (tên gọi khác, viết tắt, tên cũ)
-- ============================================================

INSERT INTO region_aliases (region_id, alias_normalized, is_legacy) 
SELECT id, 'hanoi', FALSE FROM regions WHERE code = 'hanoi'
UNION ALL
SELECT id, 'ha noi', FALSE FROM regions WHERE code = 'hanoi'
UNION ALL
SELECT id, 'hn', FALSE FROM regions WHERE code = 'hanoi'
UNION ALL
SELECT id, 'thang long', TRUE FROM regions WHERE code = 'hanoi'
UNION ALL
SELECT id, 'hcm', FALSE FROM regions WHERE code = 'hcm'
UNION ALL
SELECT id, 'ho chi minh', FALSE FROM regions WHERE code = 'hcm'
UNION ALL
SELECT id, 'sai gon', TRUE FROM regions WHERE code = 'hcm'
UNION ALL
SELECT id, 'saigon', TRUE FROM regions WHERE code = 'hcm'
UNION ALL
SELECT id, 'sg', TRUE FROM regions WHERE code = 'hcm'
UNION ALL
SELECT id, 'tp hcm', FALSE FROM regions WHERE code = 'hcm'
UNION ALL
SELECT id, 'tphcm', FALSE FROM regions WHERE code = 'hcm'
UNION ALL
SELECT id, 'thanh pho ho chi minh', FALSE FROM regions WHERE code = 'hcm'
UNION ALL
SELECT id, 'danang', FALSE FROM regions WHERE code = 'danang'
UNION ALL
SELECT id, 'da nang', FALSE FROM regions WHERE code = 'danang'
UNION ALL
SELECT id, 'dn', FALSE FROM regions WHERE code = 'danang'
UNION ALL
SELECT id, 'cantho', FALSE FROM regions WHERE code = 'cantho'
UNION ALL
SELECT id, 'can tho', FALSE FROM regions WHERE code = 'cantho'
UNION ALL
SELECT id, 'ct', FALSE FROM regions WHERE code = 'cantho'
UNION ALL
SELECT id, 'haiphong', FALSE FROM regions WHERE code = 'haiphong'
UNION ALL
SELECT id, 'hai phong', FALSE FROM regions WHERE code = 'haiphong'
UNION ALL
SELECT id, 'hp', FALSE FROM regions WHERE code = 'haiphong'
UNION ALL
SELECT id, 'hue', FALSE FROM regions WHERE code = 'hue'
UNION ALL
SELECT id, 'thua thien hue', FALSE FROM regions WHERE code = 'hue'
UNION ALL
SELECT id, 'thanhhoa', FALSE FROM regions WHERE code = 'thanhhoa'
UNION ALL
SELECT id, 'thanh hoa', FALSE FROM regions WHERE code = 'thanhhoa'
UNION ALL
SELECT id, 'nghean', FALSE FROM regions WHERE code = 'nghean'
UNION ALL
SELECT id, 'nghe an', FALSE FROM regions WHERE code = 'nghean'
UNION ALL
SELECT id, 'vinh', TRUE FROM regions WHERE code = 'nghean'
ON CONFLICT (alias_normalized) DO NOTHING;

-- ============================================================
-- CẶP TỈNH GIÁP RANH (mẫu nhỏ cho Phase 2)
-- ============================================================

INSERT INTO region_adjacency (region_a, region_b)
SELECT r1.id, r2.id 
FROM regions r1, regions r2
WHERE (r1.code = 'hanoi' AND r2.code = 'vinhphuc')
   OR (r1.code = 'hanoi' AND r2.code = 'hungyen')
   OR (r1.code = 'hanoi' AND r2.code = 'hanam')
   OR (r1.code = 'hanoi' AND r2.code = 'hoabinh')
   OR (r1.code = 'hanoi' AND r2.code = 'thainguyen')
   OR (r1.code = 'hanoi' AND r2.code = 'bacninh')
   OR (r1.code = 'hcm' AND r2.code = 'binhduong')
   OR (r1.code = 'hcm' AND r2.code = 'dongnai')
   OR (r1.code = 'hcm' AND r2.code = 'longan')
   OR (r1.code = 'hcm' AND r2.code = 'tayninh')
   OR (r1.code = 'hcm' AND r2.code = 'baclieu')
ON CONFLICT DO NOTHING;

DO $$
DECLARE
  region_count INT;
  alias_count INT;
BEGIN
  SELECT COUNT(*) INTO region_count FROM regions;
  SELECT COUNT(*) INTO alias_count FROM region_aliases;
  RAISE NOTICE 'Migration 002 completed: % regions, % aliases', region_count, alias_count;
END $$;