-- 改用管理員發放的個人密碼登入；譯牆（自譯、互評、班級定本）

-- 密碼格式 XXXX-XXXX-XXXX：前四碼是帳號代碼（查詢用），後八碼只存 PBKDF2 雜湊
CREATE TABLE IF NOT EXISTS password_accounts (
  code TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL UNIQUE,
  secret_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  display_name TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'student',
  created_at INTEGER NOT NULL,
  disabled_at INTEGER,
  last_login_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_password_accounts_group ON password_accounts(group_name);

CREATE TABLE IF NOT EXISTS wall_phases (
  app_id TEXT NOT NULL,
  group_name TEXT NOT NULL,
  phase TEXT NOT NULL DEFAULT 'submit',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (app_id, group_name)
);

CREATE TABLE IF NOT EXISTS wall_translations (
  id TEXT PRIMARY KEY NOT NULL,
  app_id TEXT NOT NULL,
  group_name TEXT NOT NULL,
  passage_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  body TEXT NOT NULL,
  score INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (app_id, passage_id, user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_wall_translations_group ON wall_translations(app_id, group_name, passage_id);

CREATE TABLE IF NOT EXISTS wall_votes (
  translation_id TEXT NOT NULL,
  voter_id TEXT NOT NULL,
  app_id TEXT NOT NULL,
  group_name TEXT NOT NULL,
  passage_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (translation_id, voter_id),
  FOREIGN KEY (translation_id) REFERENCES wall_translations(id) ON DELETE CASCADE,
  FOREIGN KEY (voter_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_wall_votes_voter ON wall_votes(app_id, passage_id, voter_id);

CREATE TABLE IF NOT EXISTS wall_finals (
  app_id TEXT NOT NULL,
  group_name TEXT NOT NULL,
  passage_id TEXT NOT NULL,
  translation_id TEXT NOT NULL,
  chosen_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (app_id, group_name, passage_id),
  FOREIGN KEY (translation_id) REFERENCES wall_translations(id) ON DELETE CASCADE
);
