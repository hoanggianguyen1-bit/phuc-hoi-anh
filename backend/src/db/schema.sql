-- Schema PostgreSQL cho Studio Phục Hồi & Ảnh Thẻ AI
-- Tương thích PostgreSQL 14+ (Local, Docker, Neon, Render, Supabase)

CREATE TABLE IF NOT EXISTS photo_jobs (
  id UUID PRIMARY KEY,
  mode VARCHAR(20) NOT NULL CHECK (mode IN ('restore', 'idphoto')),
  original_filename VARCHAR(255) NOT NULL DEFAULT 'untitled.png',
  original_width INTEGER NOT NULL DEFAULT 0,
  original_height INTEGER NOT NULL DEFAULT 0,
  options JSONB NOT NULL DEFAULT '{}'::jsonb,
  custom_prompt TEXT NOT NULL DEFAULT '',
  final_prompt TEXT NOT NULL,
  original_image TEXT,
  processed_image TEXT,
  model_used VARCHAR(100),
  status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('processing', 'completed', 'failed')),
  error_message TEXT,
  processing_ms INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_photo_jobs_created_at ON photo_jobs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_photo_jobs_mode ON photo_jobs (mode);

CREATE TABLE IF NOT EXISTS prompt_presets (
  id UUID PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  mode VARCHAR(20) NOT NULL CHECK (mode IN ('restore', 'idphoto')),
  options JSONB NOT NULL DEFAULT '{}'::jsonb,
  custom_prompt TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prompt_presets_mode ON prompt_presets (mode);

CREATE TABLE IF NOT EXISTS api_key_usage (
  key_fingerprint VARCHAR(64) PRIMARY KEY,
  key_label VARCHAR(40) NOT NULL DEFAULT 'server-default',
  total_requests INTEGER NOT NULL DEFAULT 0,
  image_requests INTEGER NOT NULL DEFAULT 0,
  vision_requests INTEGER NOT NULL DEFAULT 0,
  today_date DATE NOT NULL DEFAULT CURRENT_DATE,
  today_requests INTEGER NOT NULL DEFAULT 0,
  today_image_requests INTEGER NOT NULL DEFAULT 0,
  prompt_tokens BIGINT NOT NULL DEFAULT 0,
  output_tokens BIGINT NOT NULL DEFAULT 0,
  total_tokens BIGINT NOT NULL DEFAULT 0,
  estimated_cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  quota_status VARCHAR(32) NOT NULL DEFAULT 'unknown',
  last_error TEXT,
  retry_after TIMESTAMPTZ,
  daily_limit_hint INTEGER NOT NULL DEFAULT 50,
  last_used_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
