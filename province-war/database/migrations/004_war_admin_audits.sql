-- ============================================================
-- Province War - Admin audit log
-- Migration: 004
-- Description: Ghi lại mọi lệnh Admin gửi tới War Engine
--              (đặc tả mục 13: audit log thao tác quản trị).
-- ============================================================

CREATE TABLE IF NOT EXISTS war_admin_audits (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID REFERENCES war_matches(id) ON DELETE SET NULL,
  session_id UUID,
  user_id BIGINT,
  command_id VARCHAR(80) NOT NULL,
  command_type VARCHAR(60) NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}',
  result VARCHAR(20) NOT NULL DEFAULT 'queued',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_war_admin_audits_match
  ON war_admin_audits(match_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_war_admin_audits_created
  ON war_admin_audits(created_at DESC);
