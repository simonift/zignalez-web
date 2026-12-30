CREATE TABLE IF NOT EXISTS content_items (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('spotify', 'tiktok', 'instagram')),
  external_id TEXT NOT NULL,
  title TEXT NOT NULL,
  artist TEXT,
  url TEXT NOT NULL,
  image_url TEXT,
  media_type TEXT,
  published_at TEXT,
  views INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  popularity INTEGER NOT NULL DEFAULT 0,
  rank_score INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS content_items_platform_external_id
  ON content_items(platform, external_id);
CREATE INDEX IF NOT EXISTS content_items_platform_rank
  ON content_items(platform, rank_score DESC, published_at DESC);
