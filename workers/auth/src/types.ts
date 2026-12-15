export interface Env {
  DB: D1Database;
  /** 密碼登入失敗次數（依 IP 限流） */
  OAUTH_KV: KVNamespace;
  /** 站長登入密碼（wrangler secret put ADMIN_PASSWORD） */
  ADMIN_PASSWORD?: string;
  /** 例：`.peachspring.cc`；本機可填 `localhost`（不寫 Domain 屬性） */
  COOKIE_DOMAIN: string;
  SESSION_DAYS?: string;
  ALLOWED_ORIGINS: string;
  ALLOWED_RETURN_PREFIXES: string;
  /** 逗號分隔；第一個信箱是站長帳號，可存取 font-admin */
  AUTH_ADMIN_EMAILS?: string;
  /** 「申請通關文牒」寄信用；wrangler.toml 的 send_email 綁定已鎖定只能寄給 PASS_NOTIFY_EMAIL */
  EMAIL?: SendEmailBinding;
  PASS_NOTIFY_EMAIL?: string;
  PASS_FROM_EMAIL?: string;
}

export interface SendEmailBinding {
  send(message: {
    to: string | { email: string; name: string };
    from: string | { email: string; name: string };
    subject: string;
    text?: string;
    html?: string;
  }): Promise<{ messageId: string }>;
}

export type UserRow = {
  id: string;
  email: string;
  name: string | null;
  picture: string | null;
  created_at: number;
};

export type RoleRow = {
  role: string;
  app_id: string;
};

export type AppRoomMember = {
  userId: string;
  playerIndex: number;
  email: string;
  name: string | null;
  picture: string | null;
  joinedAt: number;
};

export type AppRoomRow = {
  app_id: string;
  room_code: string;
  host_user_id: string;
  player_count: number;
  version: number;
  snapshot_json: string;
  created_at: number;
  updated_at: number;
  last_active_at: number;
};

export type AppRoomSnapshot = Record<string, unknown> & {
  hostUserId: string;
  members: AppRoomMember[];
};
