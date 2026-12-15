-- 自助「文牒」帳號系統（供「荊卿」等互動平台使用，參與者自行立牒與持牒登入，不需站長統一發密碼）

CREATE TABLE IF NOT EXISTS wendie_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL UNIQUE,
  handle TEXT NOT NULL,
  handle_norm TEXT NOT NULL UNIQUE,
  passphrase_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT '',
  petal_style TEXT NOT NULL DEFAULT 'peach',
  role TEXT NOT NULL DEFAULT 'student',
  created_at INTEGER NOT NULL,
  disabled_at INTEGER,
  last_login_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_wendie_accounts_group ON wendie_accounts(group_name);
