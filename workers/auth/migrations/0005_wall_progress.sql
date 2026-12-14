-- 老師後台統計：學生登入時由遊戲回報的進度摘要（金餅由前端計算，僅供課堂參考）
CREATE TABLE IF NOT EXISTS wall_progress (
  app_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  group_name TEXT NOT NULL DEFAULT '',
  coins INTEGER NOT NULL DEFAULT 0,
  passed_json TEXT NOT NULL DEFAULT '[]',
  bonus_best INTEGER,
  mistakes INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (app_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_wall_progress_group ON wall_progress (app_id, group_name);
