-- Splitpal card XP sync (spec B1). Additive and idempotent: safe to re-run,
-- and existing code keeps working against the new columns.

ALTER TABLE xp_entries ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';
ALTER TABLE xp_entries ADD COLUMN IF NOT EXISTS external_id text;
ALTER TABLE xp_entries ADD COLUMN IF NOT EXISTS post_window_start date;
ALTER TABLE xp_entries ADD COLUMN IF NOT EXISTS post_window_end date;
ALTER TABLE xp_entries ADD COLUMN IF NOT EXISTS at_risk boolean NOT NULL DEFAULT false;
ALTER TABLE xp_entries ADD COLUMN IF NOT EXISTS details jsonb;
ALTER TABLE xp_entries ADD COLUMN IF NOT EXISTS locked boolean NOT NULL DEFAULT false;
ALTER TABLE xp_entries ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false;
ALTER TABLE xp_entries ADD COLUMN IF NOT EXISTS last_synced_at timestamptz;

-- Manual rows have a NULL external_id; NULLs never conflict, so this only
-- constrains synced rows.
CREATE UNIQUE INDEX IF NOT EXISTS xp_entries_user_external_id_idx
  ON xp_entries (user_id, external_id);

ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS splitpal_base_url text;
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS splitpal_token text;
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS splitpal_last_sync_at timestamptz;
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS splitpal_last_sync_status text;
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS splitpal_etag text;
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS splitpal_card_migration text;
