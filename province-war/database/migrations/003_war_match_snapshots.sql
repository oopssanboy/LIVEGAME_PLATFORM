-- ============================================================
-- Province War - Recovery snapshots in PostgreSQL
-- Migration: 003
-- Description: Lưu snapshot dự phòng khi Redis mất dữ liệu
--              (đặc tả mục 14.2: dùng bản ghi cuối trong PostgreSQL).
-- ============================================================

CREATE TABLE IF NOT EXISTS war_match_snapshots (
  match_id UUID PRIMARY KEY REFERENCES war_matches(id) ON DELETE CASCADE,
  snapshot JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
