-- ============================================================
-- Province War - Initial Schema
-- Migration: 001
-- Description: Tạo các bảng nền tảng tối thiểu và bảng game
-- 
-- LƯU Ý: Vì chưa có LiveGame Platform, chúng ta tạo các bảng
-- "platform stub" để War Engine chạy độc lập. Sau này tích hợp
-- vào nền tảng thật, các bảng stub sẽ được thay thế.
-- ============================================================

-- Bật extension cần thiết
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";  -- Cho fuzzy matching tên tỉnh

-- ============================================================
-- PLATFORM STUBS (sẽ thay thế bằng bảng thật của nền tảng)
-- ============================================================

-- Tài khoản TikTok (stub)
CREATE TABLE IF NOT EXISTS tiktok_accounts (
  id BIGSERIAL PRIMARY KEY,
  username VARCHAR(160) NOT NULL UNIQUE,
  display_name VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Phiên LIVE (stub)
CREATE TABLE IF NOT EXISTS live_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id BIGINT NOT NULL REFERENCES tiktok_accounts(id),
  platform_live_id VARCHAR(180),
  status VARCHAR(20) NOT NULL DEFAULT 'created',
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Người xem (stub)
CREATE TABLE IF NOT EXISTS live_viewers (
  id BIGSERIAL PRIMARY KEY,
  platform_user_id VARCHAR(160) NOT NULL,
  display_name VARCHAR(255),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (platform_user_id)
);

-- Sự kiện thô từ TikTok (stub - nền tảng thật sẽ có bảng này)
-- Giữ 7 ngày theo đặc tả mục 13
CREATE TABLE IF NOT EXISTS live_events (
  id BIGSERIAL PRIMARY KEY,
  event_id VARCHAR(180) NOT NULL,
  session_id UUID NOT NULL REFERENCES live_sessions(id),
  event_type VARCHAR(20) NOT NULL,
  viewer_id BIGINT REFERENCES live_viewers(id),
  payload JSONB NOT NULL DEFAULT '{}',
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, event_id)
);

CREATE INDEX idx_live_events_session_time 
  ON live_events(session_id, received_at DESC);

-- ============================================================
-- PROVINCE WAR TABLES (theo đặc tả mục 8.2)
-- ============================================================

-- Danh sách tỉnh thành
CREATE TABLE regions (
  id SMALLSERIAL PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  short_name VARCHAR(60) NOT NULL,
  macro_region VARCHAR(20),
  mascot_asset VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tên gọi khác, viết tắt, tên cũ
CREATE TABLE region_aliases (
  id BIGSERIAL PRIMARY KEY,
  region_id SMALLINT NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
  alias_normalized VARCHAR(120) NOT NULL UNIQUE,
  is_legacy BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_region_aliases_lookup 
  ON region_aliases(alias_normalized);

-- Cặp tỉnh giáp ranh (Phase 2)
CREATE TABLE region_adjacency (
  region_a SMALLINT NOT NULL REFERENCES regions(id),
  region_b SMALLINT NOT NULL REFERENCES regions(id),
  PRIMARY KEY (region_a, region_b),
  CHECK (region_a < region_b)
);

-- Mùa giải (Phase 2)
CREATE TABLE war_seasons (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id BIGINT NOT NULL REFERENCES tiktok_accounts(id),
  name VARCHAR(160) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  config JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Lãnh thổ mùa giải (Phase 2)
CREATE TABLE war_season_territories (
  season_id UUID NOT NULL REFERENCES war_seasons(id) ON DELETE CASCADE,
  region_id SMALLINT NOT NULL REFERENCES regions(id),
  tiles INT NOT NULL DEFAULT 3 CHECK (tiles >= 0),
  wins INT NOT NULL DEFAULT 0,
  losses INT NOT NULL DEFAULT 0,
  points BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (season_id, region_id)
);

-- Trận đấu
CREATE TABLE war_matches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID NOT NULL REFERENCES live_sessions(id),
  season_id UUID REFERENCES war_seasons(id),
  mode VARCHAR(20) NOT NULL DEFAULT 'manual',
  status VARCHAR(20) NOT NULL DEFAULT 'LOBBY',
  region_a_id SMALLINT NOT NULL REFERENCES regions(id),
  region_b_id SMALLINT NOT NULL REFERENCES regions(id),
  rope_final NUMERIC(8,3),
  winner_side CHAR(1) CHECK (winner_side IN ('A','B')),
  end_reason VARCHAR(20),
  config_snapshot JSONB NOT NULL DEFAULT '{}',
  version INT NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Chỉ mục: một phiên chỉ có một trận đang chạy
CREATE UNIQUE INDEX uq_war_active_match ON war_matches(session_id)
  WHERE status IN ('LOBBY','COUNTDOWN','FIGHTING','OVERTIME','PAUSED');

CREATE INDEX idx_war_matches_session 
  ON war_matches(session_id, created_at DESC);

CREATE INDEX idx_war_matches_status 
  ON war_matches(status);

-- Hai phe của trận
CREATE TABLE war_match_sides (
  match_id UUID NOT NULL REFERENCES war_matches(id) ON DELETE CASCADE,
  side CHAR(1) NOT NULL CHECK (side IN ('A','B')),
  region_id SMALLINT NOT NULL REFERENCES regions(id),
  active_viewers_peak INT NOT NULL DEFAULT 0,
  raw_force_total BIGINT NOT NULL DEFAULT 0,
  skill_displacement NUMERIC(8,3) NOT NULL DEFAULT 0,
  PRIMARY KEY (match_id, side)
);

-- Đóng góp của viewer trong trận
CREATE TABLE war_contributions (
  match_id UUID NOT NULL REFERENCES war_matches(id) ON DELETE CASCADE,
  viewer_id BIGINT NOT NULL REFERENCES live_viewers(id),
  side CHAR(1) NOT NULL CHECK (side IN ('A','B')),
  likes INT NOT NULL DEFAULT 0,
  cheers INT NOT NULL DEFAULT 0,
  gifts INT NOT NULL DEFAULT 0,
  gift_coins INT NOT NULL DEFAULT 0,
  points BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (match_id, viewer_id)
);

CREATE INDEX idx_war_contributions_match_points 
  ON war_contributions(match_id, points DESC);

-- Kích hoạt kỹ năng quà
CREATE TABLE war_skill_activations (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES war_matches(id) ON DELETE CASCADE,
  side CHAR(1) NOT NULL CHECK (side IN ('A','B')),
  viewer_id BIGINT REFERENCES live_viewers(id),
  gift_event_id VARCHAR(180) NOT NULL,
  coins INT NOT NULL DEFAULT 0,
  tier SMALLINT NOT NULL,
  skill VARCHAR(30) NOT NULL,
  applied BOOLEAN NOT NULL DEFAULT TRUE,
  displacement NUMERIC(8,3) NOT NULL DEFAULT 0,
  activated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id, gift_event_id)
);

CREATE INDEX idx_war_skill_activations_match 
  ON war_skill_activations(match_id, activated_at);

-- Hồ sơ viewer: quê quán và điểm tích lũy
CREATE TABLE war_viewer_profiles (
  account_id BIGINT NOT NULL REFERENCES tiktok_accounts(id),
  platform_user_id VARCHAR(160) NOT NULL,
  home_region_id SMALLINT REFERENCES regions(id),
  home_changed_at TIMESTAMPTZ,
  total_points BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, platform_user_id)
);

CREATE INDEX idx_war_viewer_profiles_region 
  ON war_viewer_profiles(home_region_id);

-- ============================================================
-- DỮ LIỆU MẪU CHO PHÁT TRIỂN
-- ============================================================

-- Tạo tài khoản TikTok mẫu
INSERT INTO tiktok_accounts (username, display_name)
VALUES ('demo_account', 'Tài khoản Demo')
ON CONFLICT (username) DO NOTHING;

-- Tạo viewer mẫu
INSERT INTO live_viewers (platform_user_id, display_name)
VALUES 
  ('viewer_001', 'Người xem 1'),
  ('viewer_002', 'Người xem 2'),
  ('viewer_003', 'Người xem 3')
ON CONFLICT (platform_user_id) DO NOTHING;

-- Thông báo hoàn thành
DO $$
BEGIN
  RAISE NOTICE 'Migration 001 completed successfully!';
END $$;