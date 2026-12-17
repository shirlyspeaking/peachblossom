-- 荊卿十年：登入帳號上的整份遊戲存檔（換裝置打開可接著玩）
CREATE TABLE IF NOT EXISTS game_saves (
  app_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  body TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (app_id, user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
