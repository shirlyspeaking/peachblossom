-- 到此一言：每人每站一句評語，同班互看
CREATE TABLE IF NOT EXISTS wall_notes (
  id TEXT PRIMARY KEY,
  app_id TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT '',
  passage_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (app_id, passage_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_wall_notes_group ON wall_notes (app_id, group_name, passage_id);
