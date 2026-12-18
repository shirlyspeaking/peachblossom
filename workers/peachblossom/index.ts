/**
 * peachblossom Worker（Workers Builds 從倉庫根目錄部署）
 * 桃花源全站帳號：老師發的使用者名稱＋密碼（荊卿十年先用上，首頁與其他 App 共用同一張登入）。
 * 可自己改密碼、用重設碼找回；老師可批次簽發、一鍵重設。
 * 登入後的 token 走 Authorization: Bearer，譯牆沿用 workers/auth 的 wall.ts。
 */
import { tryWall } from "../auth/src/wall";
import type { Env as AuthEnv } from "../auth/src/types";

type Env = AuthEnv;

const PBKDF2_ITERATIONS = 100000;
const SESSION_DAYS = 30;
const FAIL_LIMIT = 8;
const LOCK_SEC = 10 * 60;
const PW_MIN = 4;
const PW_MAX = 40;
const NAME_MAX = 20;
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const WORDS = ["yishui", "jingke", "yanshi", "jizhu", "taohua", "handan", "yuci", "tianguang"];

type Account = {
  username: string;
  user_id: string;
  pw_hash: string;
  pw_salt: string;
  reset_hash: string;
  reset_salt: string;
  fail_count: number;
  locked_until: number;
};

type Me = {
  userId: string;
  username: string;
  name: string;
  group: string;
  role: string;
};

function allowedOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  const list = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (list.includes(origin)) return origin;
  try {
    const u = new URL(origin);
    if (u.protocol === "https:" && (u.hostname === "peachspring.cc" || u.hostname.endsWith(".peachspring.cc"))) return origin;
    if (u.protocol === "https:" && u.hostname.endsWith(".pages.dev")) return origin;
  } catch {
    return null;
  }
  return null;
}

function withCors(res: Response, origin: string | null): Response {
  if (!origin) return res;
  const out = new Response(res.body, res);
  out.headers.set("Access-Control-Allow-Origin", origin);
  out.headers.set("Access-Control-Allow-Credentials", "true");
  out.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  out.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  out.headers.set("Access-Control-Expose-Headers", "Content-Disposition");
  out.headers.set("Vary", "Origin");
  return out;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomToken(n: number): string {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b64url(b);
}

function randomChars(n: number): string {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  let s = "";
  for (let i = 0; i < n; i++) s += ALPHABET[b[i]! % ALPHABET.length];
  return s;
}

function newSalt(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]!);
  return btoa(s);
}

async function hashSecret(secret: string, saltB64: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveBits"]);
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return b64url(new Uint8Array(bits));
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function cleanUsername(raw: unknown): string {
  return String(raw || "").trim().toLowerCase().slice(0, 32);
}

function cleanPassword(raw: unknown): string {
  return String(raw || "").trim();
}

function cleanResetCode(raw: unknown): string {
  return String(raw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function bearer(request: Request): string | null {
  const h = request.headers.get("Authorization") || "";
  if (!/^Bearer\s+/i.test(h)) return null;
  const t = h.replace(/^Bearer\s+/i, "").trim();
  return t && t.length <= 256 ? t : null;
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function accountByName(env: Env, username: string): Promise<Account | null> {
  return env.DB.prepare(`SELECT * FROM jq_accounts WHERE username = ?`).bind(username).first<Account>();
}

async function meFor(env: Env, userId: string): Promise<Me | null> {
  const row = await env.DB.prepare(
    `SELECT a.username, a.user_id, p.display_name, p.group_name, p.role
     FROM jq_accounts a JOIN password_accounts p ON p.user_id = a.user_id
     WHERE a.user_id = ? AND p.disabled_at IS NULL`
  )
    .bind(userId)
    .first<{ username: string; user_id: string; display_name: string; group_name: string; role: string }>();
  if (!row) return null;
  return { userId: row.user_id, username: row.username, name: row.display_name, group: row.group_name, role: row.role };
}

async function sessionMe(request: Request, env: Env): Promise<Me | null> {
  const token = bearer(request);
  if (!token) return null;
  const now = Math.floor(Date.now() / 1000);
  const s = await env.DB.prepare(`SELECT user_id FROM sessions WHERE id = ? AND expires_at > ?`)
    .bind(token, now)
    .first<{ user_id: string }>();
  if (!s) return null;
  return meFor(env, s.user_id);
}

function publicUser(me: Me) {
  return { username: me.username, name: me.name, group: me.group, role: me.role, isTeacher: me.role === "teacher" };
}

async function checkSecret(acc: Account, field: "pw" | "reset", given: string): Promise<boolean> {
  const salt = field === "pw" ? acc.pw_salt : acc.reset_salt;
  const want = field === "pw" ? acc.pw_hash : acc.reset_hash;
  return sameString(await hashSecret(given, salt), want);
}

async function noteFailure(env: Env, acc: Account, now: number): Promise<void> {
  const fails = acc.fail_count + 1;
  const lock = fails >= FAIL_LIMIT ? now + LOCK_SEC : 0;
  await env.DB.prepare(`UPDATE jq_accounts SET fail_count = ?, locked_until = ? WHERE username = ?`)
    .bind(lock ? 0 : fails, lock, acc.username)
    .run();
}

function validNewPassword(pw: string): string | null {
  if (pw.length < PW_MIN) return "password_too_short";
  if (pw.length > PW_MAX) return "password_too_long";
  return null;
}

async function setPassword(env: Env, username: string, pw: string, now: number): Promise<void> {
  const salt = newSalt();
  const hash = await hashSecret(pw, salt);
  await env.DB.prepare(
    `UPDATE jq_accounts SET pw_hash = ?, pw_salt = ?, fail_count = 0, locked_until = 0, updated_at = ? WHERE username = ?`
  )
    .bind(hash, salt, now, username)
    .run();
}

function tempPassword(): string {
  const b = new Uint8Array(1);
  crypto.getRandomValues(b);
  const digits = String(1000 + (crypto.getRandomValues(new Uint16Array(1))[0]! % 9000));
  return WORDS[b[0]! % WORDS.length] + digits;
}

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const ISSUE_LIMIT = 20;

function randomFrom(alphabet: string, n: number): string {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  let s = "";
  for (let i = 0; i < n; i++) s += alphabet[b[i]! % alphabet.length];
  return s;
}

function cleanPrefix(raw: unknown): string {
  const s = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 12);
  return s || "s";
}

function validUsername(name: string): boolean {
  return /^[a-z0-9][a-z0-9]{1,19}$/.test(name);
}

function looksLikeUsername(token: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9]{1,19}$/.test(token);
}

type Draft = { name: string; username: string };

/** 一行一個。`王小明` 自動編號；`王小明 c03` 或 `王小明, c03` 指定帳號。 */
function parseDrafts(body: Record<string, unknown>): Draft[] {
  const text = String(body.names ?? "");
  const lines = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("#"));
  const drafts: Draft[] = [];
  for (const line of lines) {
    const comma = line
      .split(/[,，\t]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (comma.length >= 2 && looksLikeUsername(comma[1]!)) {
      drafts.push({ name: comma[0]!.slice(0, NAME_MAX), username: comma[1]!.toLowerCase() });
      continue;
    }
    const bits = line.split(/\s+/);
    const last = bits[bits.length - 1] || "";
    if (bits.length >= 2 && looksLikeUsername(last)) {
      drafts.push({
        name: bits.slice(0, -1).join(" ").slice(0, NAME_MAX),
        username: last.toLowerCase(),
      });
      continue;
    }
    drafts.push({ name: line.slice(0, NAME_MAX), username: "" });
  }
  if (!drafts.length && String(body.name || "").trim()) {
    drafts.push({
      name: String(body.name).trim().slice(0, NAME_MAX),
      username: cleanUsername(body.username),
    });
  }
  return drafts.filter((d) => d.name);
}

async function uniquePassCode(env: Env): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = randomFrom(CODE_ALPHABET, 4);
    const taken = await env.DB.prepare(`SELECT 1 FROM password_accounts WHERE code = ?`).bind(code).first();
    if (!taken) return code;
  }
  throw new Error("code_collision");
}

async function nextUsername(env: Env, prefix: string): Promise<string> {
  const rows = await env.DB.prepare(`SELECT username FROM jq_accounts WHERE username LIKE ?`)
    .bind(`${prefix}%`)
    .all<{ username: string }>();
  let max = 0;
  for (const row of rows.results || []) {
    if (!row.username.startsWith(prefix)) continue;
    const rest = row.username.slice(prefix.length);
    if (!/^[0-9]+$/.test(rest)) continue;
    const n = Number.parseInt(rest, 10);
    if (n > max) max = n;
  }
  for (let n = max + 1; n < max + 1000; n++) {
    const username = prefix + String(n).padStart(Math.max(2, String(n).length), "0");
    if (username.length > 20) break;
    if (!(await accountByName(env, username))) return username;
  }
  throw new Error("username_exhausted");
}

async function handleAccounts(request: Request, env: Env, path: string): Promise<Response | null> {
  const method = request.method;
  const now = Math.floor(Date.now() / 1000);

  if (path === "/jq/login" && method === "POST") {
    const body = await readJson(request);
    const username = cleanUsername(body.username);
    const pw = cleanPassword(body.password);
    if (!username || !pw) return json({ ok: false, error: "missing_fields" }, 400);
    const acc = await accountByName(env, username);
    if (!acc) return json({ ok: false, error: "wrong_password" }, 401);
    if (acc.locked_until > now) return json({ ok: false, error: "too_many_attempts" }, 429);
    if (!(await checkSecret(acc, "pw", pw))) {
      await noteFailure(env, acc, now);
      return json({ ok: false, error: "wrong_password" }, 401);
    }
    const me = await meFor(env, acc.user_id);
    if (!me) return json({ ok: false, error: "account_disabled" }, 403);
    const token = randomToken(32);
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`)
        .bind(token, acc.user_id, now + SESSION_DAYS * 86400, now),
      env.DB.prepare(`UPDATE jq_accounts SET fail_count = 0, locked_until = 0, last_login_at = ? WHERE username = ?`)
        .bind(now, username),
    ]);
    return json({ ok: true, token, user: publicUser(me) });
  }

  if (path === "/jq/reset" && method === "POST") {
    const body = await readJson(request);
    const username = cleanUsername(body.username);
    const code = cleanResetCode(body.resetCode);
    const pw = cleanPassword(body.newPassword);
    if (!username || !code || !pw) return json({ ok: false, error: "missing_fields" }, 400);
    const bad = validNewPassword(pw);
    if (bad) return json({ ok: false, error: bad }, 400);
    const acc = await accountByName(env, username);
    if (!acc) return json({ ok: false, error: "wrong_reset_code" }, 401);
    if (acc.locked_until > now) return json({ ok: false, error: "too_many_attempts" }, 429);
    if (!(await checkSecret(acc, "reset", code))) {
      await noteFailure(env, acc, now);
      return json({ ok: false, error: "wrong_reset_code" }, 401);
    }
    await setPassword(env, username, pw, now);
    await env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(acc.user_id).run();
    return json({ ok: true });
  }

  if (!path.startsWith("/jq/")) return null;
  const me = await sessionMe(request, env);

  if (path === "/jq/session") {
    return json(me ? { ok: true, authenticated: true, user: publicUser(me) } : { ok: true, authenticated: false });
  }
  if (!me) return json({ ok: false, error: "unauthorized" }, 401);

  if (path === "/jq/logout" && method === "POST") {
    const token = bearer(request);
    if (token) await env.DB.prepare(`DELETE FROM sessions WHERE id = ?`).bind(token).run();
    return json({ ok: true });
  }

  if (path === "/jq/password" && method === "POST") {
    const body = await readJson(request);
    const oldPw = cleanPassword(body.oldPassword);
    const pw = cleanPassword(body.newPassword);
    const bad = validNewPassword(pw);
    if (bad) return json({ ok: false, error: bad }, 400);
    const acc = await accountByName(env, me.username);
    if (!acc) return json({ ok: false, error: "unauthorized" }, 401);
    if (!(await checkSecret(acc, "pw", oldPw))) return json({ ok: false, error: "wrong_old_password" }, 401);
    await setPassword(env, me.username, pw, now);
    const token = bearer(request);
    await env.DB.prepare(`DELETE FROM sessions WHERE user_id = ? AND id != ?`).bind(me.userId, token).run();
    return json({ ok: true });
  }

  if (path === "/jq/profile" && method === "POST") {
    const body = await readJson(request);
    const name = String(body.name || "").trim().slice(0, NAME_MAX);
    if (!name) return json({ ok: false, error: "name_required" }, 400);
    await env.DB.batch([
      env.DB.prepare(`UPDATE password_accounts SET display_name = ? WHERE user_id = ?`).bind(name, me.userId),
      env.DB.prepare(`UPDATE users SET name = ? WHERE id = ?`).bind(name, me.userId),
    ]);
    return json({ ok: true, user: publicUser({ ...me, name }) });
  }

  if (path.startsWith("/jq/admin/")) {
    if (me.role !== "teacher") return json({ ok: false, error: "forbidden" }, 403);

    if (path === "/jq/admin/users" && method === "GET") {
      const res = await env.DB.prepare(
        `SELECT a.username, p.display_name, p.group_name, p.role, a.last_login_at, a.locked_until
         FROM jq_accounts a JOIN password_accounts p ON p.user_id = a.user_id
         ORDER BY p.role DESC, a.username`
      ).all<{ username: string; display_name: string; group_name: string; role: string; last_login_at: number | null; locked_until: number }>();
      return json({
        ok: true,
        users: (res.results || []).map((r) => ({
          username: r.username,
          name: r.display_name,
          group: r.group_name,
          role: r.role,
          lastLoginAt: r.last_login_at,
          locked: r.locked_until > now,
        })),
      });
    }

    if (path === "/jq/admin/issue" && method === "POST") {
      const body = await readJson(request);
      const group = String(body.group ?? "").trim().slice(0, NAME_MAX);
      const prefix = cleanPrefix(body.prefix);
      const role = body.role === "teacher" ? "teacher" : "student";
      const drafts = parseDrafts(body);
      if (!drafts.length) return json({ ok: false, error: "names_required" }, 400);
      if (drafts.length > ISSUE_LIMIT) return json({ ok: false, error: "too_many" }, 400);

      const created: { name: string; username: string; password: string; resetCode: string; group: string; role: string }[] = [];
      const failed: { name: string; username: string; error: string }[] = [];

      for (const draft of drafts) {
        let username = draft.username;
        try {
          if (username && !validUsername(username)) {
            failed.push({ name: draft.name, username, error: "bad_username" });
            continue;
          }
          if (!username) username = await nextUsername(env, prefix);
          if (await accountByName(env, username)) {
            failed.push({ name: draft.name, username, error: "username_taken" });
            continue;
          }
          const email = `${username}@jq.peachspring.cc`;
          const emailTaken = await env.DB.prepare(`SELECT 1 FROM users WHERE email = ?`).bind(email).first();
          if (emailTaken) {
            failed.push({ name: draft.name, username, error: "username_taken" });
            continue;
          }
          const password = tempPassword();
          const resetCode = randomChars(6);
          const pwSalt = newSalt();
          const resetSalt = newSalt();
          const passSalt = newSalt();
          const pwHash = await hashSecret(password, pwSalt);
          const resetHash = await hashSecret(resetCode, resetSalt);
          const passHash = await hashSecret(randomToken(18), passSalt);
          const userId = crypto.randomUUID();
          const code = await uniquePassCode(env);
          await env.DB.batch([
            env.DB.prepare(`INSERT INTO users (id, email, name, picture, created_at) VALUES (?, ?, ?, NULL, ?)`)
              .bind(userId, email, draft.name, now),
            env.DB.prepare(
              `INSERT INTO password_accounts (code, user_id, secret_hash, salt, display_name, group_name, role, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
            ).bind(code, userId, passHash, passSalt, draft.name, group, role, now),
            env.DB.prepare(
              `INSERT INTO jq_accounts (username, user_id, pw_hash, pw_salt, reset_hash, reset_salt, fail_count, locked_until, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`
            ).bind(username, userId, pwHash, pwSalt, resetHash, resetSalt, now, now),
          ]);
          created.push({ name: draft.name, username, password, resetCode, group, role });
        } catch (err) {
          console.error("issue failed", username, err);
          failed.push({ name: draft.name, username, error: "server_error" });
        }
      }
      return json({ ok: true, created, failed });
    }

    if (path === "/jq/admin/reset" && method === "POST") {
      const body = await readJson(request);
      const username = cleanUsername(body.username);
      const acc = await accountByName(env, username);
      if (!acc) return json({ ok: false, error: "no_such_user" }, 404);
      const pw = tempPassword();
      const code = randomChars(6);
      const salt = newSalt();
      await setPassword(env, username, pw, now);
      await env.DB.batch([
        env.DB.prepare(`UPDATE jq_accounts SET reset_hash = ?, reset_salt = ? WHERE username = ?`)
          .bind(await hashSecret(code, salt), salt, username),
        env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(acc.user_id),
      ]);
      return json({ ok: true, username, password: pw, resetCode: code });
    }

    if (path === "/jq/admin/update" && method === "POST") {
      const body = await readJson(request);
      const username = cleanUsername(body.username);
      const acc = await accountByName(env, username);
      if (!acc) return json({ ok: false, error: "no_such_user" }, 404);
      const name = String(body.name || "").trim().slice(0, NAME_MAX);
      const group = String(body.group ?? "").trim().slice(0, NAME_MAX);
      if (!name) return json({ ok: false, error: "name_required" }, 400);
      await env.DB.batch([
        env.DB.prepare(`UPDATE password_accounts SET display_name = ?, group_name = ? WHERE user_id = ?`).bind(name, group, acc.user_id),
        env.DB.prepare(`UPDATE users SET name = ? WHERE id = ?`).bind(name, acc.user_id),
        env.DB.prepare(`UPDATE wall_progress SET group_name = ? WHERE user_id = ?`).bind(group, acc.user_id),
      ]);
      return json({ ok: true });
    }
  }

  return json({ ok: false, error: "not_found" }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = allowedOrigin(request, env);
    if (request.method === "OPTIONS") return withCors(new Response(null, { status: 204 }), origin);
    try {
      const acc = await handleAccounts(request, env, url.pathname);
      if (acc) return withCors(acc, origin);
      const wall = await tryWall(request, env, url.pathname, request.method);
      if (wall) return withCors(wall, origin);
    } catch (e) {
      console.error(e);
      return withCors(json({ ok: false, error: "server_error" }, 500), origin);
    }
    return new Response("桃花源網站由 Cloudflare Pages 提供。這個 Worker 提供荊卿十年的登入與譯牆。", {
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  },
};
