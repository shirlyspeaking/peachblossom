-- 荊卿十年：老師發的簡單帳號（使用者名稱＋密碼），寫在 peachblossom-auth 資料庫。
-- 顯示名稱、班級、角色沿用 password_accounts（code = 'jq-' || username），譯牆就認得這些人。
-- 密碼與重設碼都只存 PBKDF2-SHA256（100000 次）雜湊。

CREATE TABLE IF NOT EXISTS jq_accounts (
  username TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL UNIQUE,
  pw_hash TEXT NOT NULL,
  pw_salt TEXT NOT NULL,
  reset_hash TEXT NOT NULL,
  reset_salt TEXT NOT NULL,
  fail_count INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_login_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
