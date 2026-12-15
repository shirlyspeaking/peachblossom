import { corsAllowOrigin, isAllowedReturnTo, parseCommaList, sessionDaysFromEnv } from "./config";
import { base64UrlEncode, randomBytesUrlSafe } from "./crypto";
import { buildSetSessionCookie, isSecureRequest, readSessionToken } from "./cookies";
import { createSession, findSessionWithUser } from "./db";
import { adminPageHtml, loginPageHtml } from "./pages";
import type { Env, UserRow } from "./types";

/** 去掉易混淆的 0/O、1/I/L */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LEN = 4;
const SECRET_LEN = 8;
/** Workers 的 PBKDF2 上限是 100000 次 */
const PBKDF2_ITERATIONS = 100000;
const FAIL_LIMIT = 10;
const FAIL_WINDOW_SEC = 15 * 60;
const ROLES = ["student", "teacher"] as const;

export type AccountInfo = {
  code: string;
  displayName: string;
  groupName: string;
  role: string;
};

function json(data: unknown, status = 200, corsOrigin: string | null = null, extra?: HeadersInit): Response {
  const headers = new Headers(extra);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  if (corsOrigin) {
    headers.set("Access-Control-Allow-Origin", corsOrigin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Vary", "Origin");
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function html(body: string): Response {
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    },
  });
}

function randomChars(n: number): string {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  let s = "";
  for (let i = 0; i < n; i++) s += ALPHABET[bytes[i]! % ALPHABET.length];
  return s;
}

export function formatPassword(code: string, secret: string): string {
  return `${code}-${secret.slice(0, 4)}-${secret.slice(4)}`;
}

function normalizePassword(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export async function hashSecret(secret: string, saltB64: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, [
    "deriveBits",
  ]);
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    key,
    256
  );
  return base64UrlEncode(new Uint8Array(bits));
}

export function newSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function timingSafeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  const len = Math.max(ea.length, eb.length);
  for (let i = 0; i < len; i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

export function clientIp(request: Request): string {
  return request.headers.get("CF-Connecting-IP") || "local";
}

async function tooManyFailures(env: Env, ip: string): Promise<boolean> {
  const n = Number((await env.OAUTH_KV.get(`pwfail:${ip}`)) || "0");
  return n >= FAIL_LIMIT;
}

async function recordFailure(env: Env, ip: string): Promise<void> {
  const key = `pwfail:${ip}`;
  const n = Number((await env.OAUTH_KV.get(key)) || "0");
  await env.OAUTH_KV.put(key, String(n + 1), { expirationTtl: FAIL_WINDOW_SEC });
}

export function adminEmails(env: Env): string[] {
  return parseCommaList(env.AUTH_ADMIN_EMAILS).map((e) => e.toLowerCase());
}

/** 站長用 ADMIN_PASSWORD 登入時對應的帳號：沿用 AUTH_ADMIN_EMAILS 第一個信箱，font-admin 權限照舊 */
async function ensureOwnerUser(env: Env, nowSec: number): Promise<UserRow> {
  const email = adminEmails(env)[0] || "owner@peachspring.cc";
  let user = await env.DB.prepare(`SELECT id, email, name, picture, created_at FROM users WHERE email = ?`)
    .bind(email)
    .first<UserRow>();
  if (!user) {
    const id = crypto.randomUUID();
    await env.DB.prepare(`INSERT INTO users (id, email, name, picture, created_at) VALUES (?, ?, ?, NULL, ?)`)
      .bind(id, email, "站長", nowSec)
      .run();
    user = { id, email, name: "站長", picture: null, created_at: nowSec };
  }
  await env.DB.prepare(
    `INSERT OR IGNORE INTO user_roles (user_id, role, app_id) VALUES (?, 'global_admin', '')`
  )
    .bind(user.id)
    .run();
  return user;
}

async function verifyAccountPassword(
  env: Env,
  normalized: string,
  nowSec: number
): Promise<{ userId: string } | null> {
  if (normalized.length !== CODE_LEN + SECRET_LEN) return null;
  const code = normalized.slice(0, CODE_LEN);
  const secret = normalized.slice(CODE_LEN);
  const row = await env.DB.prepare(
    `SELECT user_id, secret_hash, salt, disabled_at FROM password_accounts WHERE code = ?`
  )
    .bind(code)
    .first<{ user_id: string; secret_hash: string; salt: string; disabled_at: number | null }>();
  if (!row || row.disabled_at) return null;
  const hash = await hashSecret(secret, row.salt);
  if (!timingSafeEqual(hash, row.secret_hash)) return null;
  await env.DB.prepare(`UPDATE password_accounts SET last_login_at = ? WHERE code = ?`).bind(nowSec, code).run();
  return { userId: row.user_id };
}

export async function accountForUser(env: Env, userId: string): Promise<AccountInfo | null> {
  const row = await env.DB.prepare(
    `SELECT code, display_name, group_name, role FROM password_accounts WHERE user_id = ? AND disabled_at IS NULL`
  )
    .bind(userId)
    .first<{ code: string; display_name: string; group_name: string; role: string }>();
  if (!row) return null;
  return { code: row.code, displayName: row.display_name, groupName: row.group_name, role: row.role };
}

export async function currentUser(
  request: Request,
  env: Env
): Promise<{ user: UserRow; roles: { role: string; app_id: string }[] } | null> {
  const sid = readSessionToken(request);
  if (!sid) return null;
  return findSessionWithUser(env.DB, sid, Math.floor(Date.now() / 1000));
}

export function isGlobalAdmin(
  env: Env,
  user: UserRow,
  roles: { role: string; app_id: string }[]
): boolean {
  if (adminEmails(env).includes(user.email.toLowerCase())) return true;
  return roles.some((r) => r.role === "global_admin" && r.app_id === "");
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const ct = request.headers.get("Content-Type") || "";
  if (ct.includes("application/json")) {
    try {
      return (await request.json()) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (ct.includes("application/x-www-form-urlencoded")) {
    const out: Record<string, unknown> = {};
    new URLSearchParams(await request.text()).forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  return {};
}

export function handleLoginPage(request: Request, env: Env, appId: string): Response {
  const url = new URL(request.url);
  const returnTo = url.searchParams.get("returnTo") || "";
  const prefixes = parseCommaList(env.ALLOWED_RETURN_PREFIXES);
  if (!isAllowedReturnTo(returnTo, prefixes)) {
    return json({ ok: false, error: "invalid_return_to" }, 400);
  }
  return html(loginPageHtml(appId, returnTo));
}

/** 學生、老師用發到手上的密碼；站長用 ADMIN_PASSWORD。JSON 呼叫回 JSON，表單送出則轉回 returnTo */
export async function handlePasswordLogin(request: Request, env: Env): Promise<Response> {
  const corsOrigin = corsAllowOrigin(request, parseCommaList(env.ALLOWED_ORIGINS));
  const isJson = (request.headers.get("Content-Type") || "").includes("application/json");
  const body = await readBody(request);
  const raw = String(body.password ?? "").trim();
  const returnTo = String(body.returnTo ?? "");
  const ip = clientIp(request);

  if (await tooManyFailures(env, ip)) {
    return json({ ok: false, error: "too_many_attempts" }, 429, corsOrigin);
  }
  if (!raw) return json({ ok: false, error: "password_required" }, 400, corsOrigin);

  const now = Math.floor(Date.now() / 1000);
  let userId: string | null = null;
  if (env.ADMIN_PASSWORD && timingSafeEqual(raw, env.ADMIN_PASSWORD)) {
    userId = (await ensureOwnerUser(env, now)).id;
  } else {
    const hit = await verifyAccountPassword(env, normalizePassword(raw), now);
    userId = hit?.userId ?? null;
  }

  if (!userId) {
    await recordFailure(env, ip);
    return json({ ok: false, error: "wrong_password" }, 401, corsOrigin);
  }

  const sessionId = randomBytesUrlSafe(32);
  const maxAge = sessionDaysFromEnv(env.SESSION_DAYS) * 24 * 60 * 60;
  await createSession(env.DB, userId, sessionId, now + maxAge, now);
  const cookie = buildSetSessionCookie(sessionId, env.COOKIE_DOMAIN, maxAge, isSecureRequest(request));

  if (!isJson && returnTo) {
    const prefixes = parseCommaList(env.ALLOWED_RETURN_PREFIXES);
    if (!isAllowedReturnTo(returnTo, prefixes)) {
      return json({ ok: false, error: "invalid_return_to" }, 400, corsOrigin);
    }
    return new Response(null, { status: 302, headers: { Location: returnTo, "Set-Cookie": cookie } });
  }
  return json({ ok: true, token: sessionId }, 200, corsOrigin, { "Set-Cookie": cookie });
}

async function requireAdmin(request: Request, env: Env): Promise<UserRow | null> {
  const row = await currentUser(request, env);
  if (!row || !isGlobalAdmin(env, row.user, row.roles)) return null;
  return row.user;
}

function requireJsonPost(request: Request): boolean {
  return (request.headers.get("Content-Type") || "").includes("application/json");
}

type AccountRow = {
  code: string;
  user_id: string;
  display_name: string;
  group_name: string;
  role: string;
  created_at: number;
  disabled_at: number | null;
  last_login_at: number | null;
};

async function createAccount(
  env: Env,
  displayName: string,
  groupName: string,
  role: string,
  nowSec: number
): Promise<{ code: string; password: string }> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = randomChars(CODE_LEN);
    const taken = await env.DB.prepare(`SELECT 1 FROM password_accounts WHERE code = ?`).bind(code).first();
    if (taken) continue;
    const secret = randomChars(SECRET_LEN);
    const salt = newSalt();
    const hash = await hashSecret(secret, salt);
    const userId = crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO users (id, email, name, picture, created_at) VALUES (?, ?, ?, NULL, ?)`).bind(
        userId,
        `${code.toLowerCase()}@pass.peachspring.cc`,
        displayName,
        nowSec
      ),
      env.DB.prepare(
        `INSERT INTO password_accounts (code, user_id, secret_hash, salt, display_name, group_name, role, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(code, userId, hash, salt, displayName, groupName, role, nowSec),
    ]);
    return { code, password: formatPassword(code, secret) };
  }
  throw new Error("code_collision");
}

/** /auth/admin 頁面與 /auth/admin/accounts* API（同網域呼叫，只收 JSON） */
export async function tryPasswordAdmin(
  request: Request,
  env: Env,
  path: string,
  method: string
): Promise<Response | null> {
  if (path === "/auth/admin" && method === "GET") return html(adminPageHtml());
  if (!path.startsWith("/auth/admin/")) return null;

  const admin = await requireAdmin(request, env);
  if (!admin) return json({ ok: false, error: "forbidden" }, 403);
  if (method === "POST" && !requireJsonPost(request)) return json({ ok: false, error: "json_required" }, 415);

  const now = Math.floor(Date.now() / 1000);

  if (path === "/auth/admin/accounts" && method === "GET") {
    const res = await env.DB.prepare(
      `SELECT code, user_id, display_name, group_name, role, created_at, disabled_at, last_login_at
       FROM password_accounts ORDER BY group_name, display_name`
    ).all<AccountRow>();
    return json({ ok: true, me: { name: admin.name }, accounts: res.results || [] });
  }

  if (path === "/auth/admin/accounts" && method === "POST") {
    const body = await readBody(request);
    const names = String(body.names ?? "")
      .split(/\r?\n/)
      .map((s) => s.trim().slice(0, 40))
      .filter(Boolean);
    const groupName = String(body.group ?? "").trim().slice(0, 40);
    const role = ROLES.includes(String(body.role) as (typeof ROLES)[number]) ? String(body.role) : "student";
    if (!names.length) return json({ ok: false, error: "names_required" }, 400);
    if (names.length > 60) return json({ ok: false, error: "too_many_names" }, 400);
    const created: { name: string; group: string; role: string; code: string; password: string }[] = [];
    for (const name of names) {
      const acc = await createAccount(env, name, groupName, role, now);
      created.push({ name, group: groupName, role, ...acc });
    }
    return json({ ok: true, created });
  }

  const m = path.match(/^\/auth\/admin\/accounts\/([A-Z0-9]{4})\/(reset|disable|enable|delete|update)$/);
  if (m && method === "POST") {
    const code = m[1]!;
    const action = m[2]!;
    const row = await env.DB.prepare(`SELECT user_id FROM password_accounts WHERE code = ?`)
      .bind(code)
      .first<{ user_id: string }>();
    if (!row) return json({ ok: false, error: "not_found" }, 404);

    if (action === "reset") {
      const secret = randomChars(SECRET_LEN);
      const salt = newSalt();
      const hash = await hashSecret(secret, salt);
      await env.DB.batch([
        env.DB.prepare(`UPDATE password_accounts SET secret_hash = ?, salt = ? WHERE code = ?`).bind(hash, salt, code),
        env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(row.user_id),
      ]);
      return json({ ok: true, code, password: formatPassword(code, secret) });
    }
    if (action === "disable") {
      await env.DB.batch([
        env.DB.prepare(`UPDATE password_accounts SET disabled_at = ? WHERE code = ?`).bind(now, code),
        env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(row.user_id),
      ]);
      return json({ ok: true });
    }
    if (action === "enable") {
      await env.DB.prepare(`UPDATE password_accounts SET disabled_at = NULL WHERE code = ?`).bind(code).run();
      return json({ ok: true });
    }
    if (action === "delete") {
      await env.DB.prepare(`DELETE FROM users WHERE id = ?`).bind(row.user_id).run();
      return json({ ok: true });
    }
    if (action === "update") {
      const body = await readBody(request);
      const name = String(body.name ?? "").trim().slice(0, 40);
      const group = String(body.group ?? "").trim().slice(0, 40);
      const role = ROLES.includes(String(body.role) as (typeof ROLES)[number]) ? String(body.role) : "student";
      if (!name) return json({ ok: false, error: "name_required" }, 400);
      await env.DB.batch([
        env.DB.prepare(
          `UPDATE password_accounts SET display_name = ?, group_name = ?, role = ? WHERE code = ?`
        ).bind(name, group, role, code),
        env.DB.prepare(`UPDATE users SET name = ? WHERE id = ?`).bind(name, row.user_id),
        env.DB.prepare(`UPDATE wall_translations SET group_name = ? WHERE user_id = ?`).bind(group, row.user_id),
      ]);
      return json({ ok: true });
    }
  }

  return json({ ok: false, error: "not_found" }, 404);
}
