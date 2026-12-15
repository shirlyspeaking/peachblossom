import { corsAllowOrigin, parseCommaList } from "./config";
import { buildSetSessionCookie, isSecureRequest } from "./cookies";
import { randomBytesUrlSafe } from "./crypto";
import { createSession } from "./db";
import {
  clientIp,
  currentUser,
  hashSecret,
  isGlobalAdmin,
  newSalt,
  timingSafeEqual,
} from "./password";
import type { Env } from "./types";

export const PETAL_STYLES = ["peach", "cinnabar", "ivory", "gold", "jade"] as const;
export type PetalStyle = (typeof PETAL_STYLES)[number];

/** 文牒登入保持 90 天，並於 /auth/session 自動滑動續期，避免每次重新輸入口令 */
export const WENDIE_SESSION_DAYS = 90;
const FAIL_LIMIT = 10;
const FAIL_WINDOW_SEC = 15 * 60;
const REG_LIMIT = 20;
const REG_WINDOW_SEC = 60 * 60;
const HANDLE_MIN = 2;
const HANDLE_MAX = 20;
const PASS_MIN = 4;
const PASS_MAX = 64;
const GROUP_MAX = 30;
const BLOCKED = /幹你|操你|靠北|去死|白痴|智障|三小|fuck|shit/i;
const ROLES = ["student", "teacher"] as const;

export type WendieInfo = {
  id: string;
  handle: string;
  groupName: string;
  petalStyle: PetalStyle;
  role: string;
  createdAt: number;
};

function json(
  data: unknown,
  status = 200,
  corsOrigin: string | null = null,
  extra?: HeadersInit
): Response {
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

function normalizeHandle(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, "");
}

function cleanPetalStyle(raw: unknown): PetalStyle {
  const s = String(raw || "peach").trim();
  return (PETAL_STYLES as readonly string[]).includes(s) ? (s as PetalStyle) : "peach";
}

function validateHandle(raw: string): { ok: true; handle: string; norm: string } | { ok: false; error: string } {
  const handle = raw.trim().replace(/\s+/g, " ");
  const len = Array.from(handle).length;
  if (len < HANDLE_MIN) return { ok: false, error: "handle_too_short" };
  if (len > HANDLE_MAX) return { ok: false, error: "handle_too_long" };
  if (/[\x00-\x1f\x7f<>@/\\]/.test(handle)) return { ok: false, error: "handle_invalid" };
  if (BLOCKED.test(handle)) return { ok: false, error: "blocked_words" };
  const norm = normalizeHandle(handle);
  if (!norm) return { ok: false, error: "handle_invalid" };
  return { ok: true, handle, norm };
}

function validatePassphrase(raw: string): { ok: true; pass: string } | { ok: false; error: string } {
  const pass = raw.trim();
  const len = Array.from(pass).length;
  if (len < PASS_MIN) return { ok: false, error: "passphrase_too_short" };
  if (len > PASS_MAX) return { ok: false, error: "passphrase_too_long" };
  return { ok: true, pass };
}

function validateGroup(raw: unknown): { ok: true; group: string } | { ok: false; error: string } {
  const group = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (Array.from(group).length > GROUP_MAX) return { ok: false, error: "group_too_long" };
  if (/[\x00-\x1f\x7f<>]/.test(group)) return { ok: false, error: "group_invalid" };
  if (group && BLOCKED.test(group)) return { ok: false, error: "blocked_words" };
  return { ok: true, group };
}

async function isRateLimited(env: Env, key: string, limit: number): Promise<boolean> {
  const n = Number((await env.OAUTH_KV.get(key)) || "0");
  return n >= limit;
}

async function bumpCounter(env: Env, key: string, ttlSec: number): Promise<void> {
  const n = Number((await env.OAUTH_KV.get(key)) || "0");
  await env.OAUTH_KV.put(key, String(n + 1), { expirationTtl: ttlSec });
}

export async function wendieForUser(env: Env, userId: string): Promise<WendieInfo | null> {
  const row = await env.DB.prepare(
    `SELECT id, handle, group_name, petal_style, role, created_at
     FROM wendie_accounts
     WHERE user_id = ? AND disabled_at IS NULL`
  )
    .bind(userId)
    .first<{
      id: string;
      handle: string;
      group_name: string;
      petal_style: string;
      role: string;
      created_at: number;
    }>();
  if (!row) return null;
  return {
    id: row.id,
    handle: row.handle,
    groupName: row.group_name,
    petalStyle: cleanPetalStyle(row.petal_style),
    role: row.role,
    createdAt: row.created_at,
  };
}

export async function tryWendieAuth(
  request: Request,
  env: Env,
  path: string,
  method: string
): Promise<Response | null> {
  if (!path.startsWith("/auth/wendie") && !path.startsWith("/auth/admin/wendie")) return null;
  const corsOrigin = corsAllowOrigin(request, parseCommaList(env.ALLOWED_ORIGINS));

  if (path.startsWith("/auth/admin/wendie")) {
    return handleAdminWendie(request, env, path, method);
  }

  if (method !== "POST") {
    return json({ ok: false, error: "method_not_allowed" }, 405, corsOrigin);
  }
  if (!(request.headers.get("Content-Type") || "").includes("application/json")) {
    return json({ ok: false, error: "json_required" }, 415, corsOrigin);
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const ip = clientIp(request);
  const now = Math.floor(Date.now() / 1000);

  if (path === "/auth/wendie/register") {
    const regKey = `wdreg:${ip}`;
    if (await isRateLimited(env, regKey, REG_LIMIT)) {
      return json({ ok: false, error: "too_many_attempts" }, 429, corsOrigin);
    }

    const hv = validateHandle(String(body.handle ?? ""));
    if (!hv.ok) return json({ ok: false, error: hv.error }, 400, corsOrigin);

    const pv = validatePassphrase(String(body.passphrase ?? ""));
    if (!pv.ok) return json({ ok: false, error: pv.error }, 400, corsOrigin);

    const gv = validateGroup(body.group);
    if (!gv.ok) return json({ ok: false, error: gv.error }, 400, corsOrigin);

    const petalStyle = cleanPetalStyle(body.petalStyle);

    const exists = await env.DB.prepare(`SELECT 1 FROM wendie_accounts WHERE handle_norm = ?`)
      .bind(hv.norm)
      .first();
    if (exists) {
      return json({ ok: false, error: "handle_taken" }, 409, corsOrigin);
    }

    const salt = newSalt();
    const hash = await hashSecret(pv.pass, salt);
    const id = crypto.randomUUID();
    const userId = crypto.randomUUID();
    const email = `wd-${id.slice(0, 12)}@wendie.peachspring.cc`;

    try {
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO users (id, email, name, picture, created_at) VALUES (?, ?, ?, NULL, ?)`).bind(
          userId,
          email,
          hv.handle,
          now
        ),
        env.DB.prepare(
          `INSERT INTO wendie_accounts (id, user_id, handle, handle_norm, passphrase_hash, salt, group_name, petal_style, role, created_at, last_login_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'student', ?, ?)`
        ).bind(id, userId, hv.handle, hv.norm, hash, salt, gv.group, petalStyle, now, now),
      ]);
    } catch {
      return json({ ok: false, error: "handle_taken" }, 409, corsOrigin);
    }

    await bumpCounter(env, regKey, REG_WINDOW_SEC);

    const sessionId = randomBytesUrlSafe(32);
    const maxAge = WENDIE_SESSION_DAYS * 24 * 60 * 60;
    await createSession(env.DB, userId, sessionId, now + maxAge, now);
    const cookie = buildSetSessionCookie(sessionId, env.COOKIE_DOMAIN, maxAge, isSecureRequest(request));

    return json(
      {
        ok: true,
        token: sessionId,
        wendie: {
          id,
          handle: hv.handle,
          group: gv.group,
          petalStyle,
          role: "student",
          createdAt: now,
        },
      },
      200,
      corsOrigin,
      { "Set-Cookie": cookie }
    );
  }

  if (path === "/auth/wendie/login") {
    const failKey = `wdfail:${ip}`;
    if (await isRateLimited(env, failKey, FAIL_LIMIT)) {
      return json({ ok: false, error: "too_many_attempts" }, 429, corsOrigin);
    }

    const rawHandle = String(body.handle ?? "").trim();
    const rawPass = String(body.passphrase ?? "").trim();
    if (!rawHandle || !rawPass) {
      return json({ ok: false, error: "credentials_required" }, 400, corsOrigin);
    }

    const norm = normalizeHandle(rawHandle);
    const row = await env.DB.prepare(
      `SELECT id, user_id, handle, passphrase_hash, salt, group_name, petal_style, role, created_at, disabled_at
       FROM wendie_accounts
       WHERE handle_norm = ?`
    )
      .bind(norm)
      .first<{
        id: string;
        user_id: string;
        handle: string;
        passphrase_hash: string;
        salt: string;
        group_name: string;
        petal_style: string;
        role: string;
        created_at: number;
        disabled_at: number | null;
      }>();

    if (!row) {
      await bumpCounter(env, failKey, FAIL_WINDOW_SEC);
      return json({ ok: false, error: "wrong_credentials" }, 401, corsOrigin);
    }
    if (row.disabled_at) {
      return json({ ok: false, error: "account_disabled" }, 403, corsOrigin);
    }

    const hash = await hashSecret(rawPass, row.salt);
    if (!timingSafeEqual(hash, row.passphrase_hash)) {
      await bumpCounter(env, failKey, FAIL_WINDOW_SEC);
      return json({ ok: false, error: "wrong_credentials" }, 401, corsOrigin);
    }

    await env.DB.prepare(`UPDATE wendie_accounts SET last_login_at = ? WHERE id = ?`).bind(now, row.id).run();

    const sessionId = randomBytesUrlSafe(32);
    const maxAge = WENDIE_SESSION_DAYS * 24 * 60 * 60;
    await createSession(env.DB, row.user_id, sessionId, now + maxAge, now);
    const cookie = buildSetSessionCookie(sessionId, env.COOKIE_DOMAIN, maxAge, isSecureRequest(request));

    return json(
      {
        ok: true,
        token: sessionId,
        wendie: {
          id: row.id,
          handle: row.handle,
          group: row.group_name,
          petalStyle: cleanPetalStyle(row.petal_style),
          role: row.role,
          createdAt: row.created_at,
        },
      },
      200,
      corsOrigin,
      { "Set-Cookie": cookie }
    );
  }

  if (path === "/auth/wendie/profile") {
    const cur = await currentUser(request, env);
    if (!cur) return json({ ok: false, error: "unauthorized" }, 401, corsOrigin);

    const row = await env.DB.prepare(
      `SELECT id, user_id, handle, passphrase_hash, salt, group_name, petal_style, role, created_at, disabled_at
       FROM wendie_accounts WHERE user_id = ?`
    )
      .bind(cur.user.id)
      .first<{
        id: string;
        user_id: string;
        handle: string;
        passphrase_hash: string;
        salt: string;
        group_name: string;
        petal_style: string;
        role: string;
        created_at: number;
        disabled_at: number | null;
      }>();

    if (!row || row.disabled_at) return json({ ok: false, error: "not_wendie_account" }, 400, corsOrigin);

    let nextGroup = row.group_name;
    let nextPetal = cleanPetalStyle(row.petal_style);
    let nextHash = row.passphrase_hash;
    let nextSalt = row.salt;

    if (body.group !== undefined) {
      const gv = validateGroup(body.group);
      if (!gv.ok) return json({ ok: false, error: gv.error }, 400, corsOrigin);
      nextGroup = gv.group;
    }

    if (body.petalStyle !== undefined) {
      nextPetal = cleanPetalStyle(body.petalStyle);
    }

    if (body.newPassphrase !== undefined && String(body.newPassphrase).trim() !== "") {
      const oldPass = String(body.oldPassphrase ?? "").trim();
      if (!oldPass) return json({ ok: false, error: "old_passphrase_required" }, 400, corsOrigin);
      const oldHash = await hashSecret(oldPass, row.salt);
      if (!timingSafeEqual(oldHash, row.passphrase_hash)) {
        return json({ ok: false, error: "wrong_credentials" }, 401, corsOrigin);
      }
      const pv = validatePassphrase(String(body.newPassphrase));
      if (!pv.ok) return json({ ok: false, error: pv.error }, 400, corsOrigin);
      nextSalt = newSalt();
      nextHash = await hashSecret(pv.pass, nextSalt);
    }

    const stmts = [
      env.DB.prepare(
        `UPDATE wendie_accounts SET group_name = ?, petal_style = ?, passphrase_hash = ?, salt = ? WHERE id = ?`
      ).bind(nextGroup, nextPetal, nextHash, nextSalt, row.id),
    ];
    if (nextGroup !== row.group_name) {
      stmts.push(
        env.DB.prepare(`UPDATE wall_progress SET group_name = ? WHERE user_id = ?`).bind(nextGroup, row.user_id),
        env.DB.prepare(`UPDATE wall_notes SET group_name = ? WHERE user_id = ?`).bind(nextGroup, row.user_id)
      );
    }
    await env.DB.batch(stmts);

    return json(
      {
        ok: true,
        wendie: {
          id: row.id,
          handle: row.handle,
          group: nextGroup,
          petalStyle: nextPetal,
          role: row.role,
          createdAt: row.created_at,
        },
      },
      200,
      corsOrigin
    );
  }

  return json({ ok: false, error: "not_found" }, 404, corsOrigin);
}

/** 站長管理自建文牒帳號（/auth/admin/wendie*） */
async function handleAdminWendie(
  request: Request,
  env: Env,
  path: string,
  method: string
): Promise<Response> {
  const cur = await currentUser(request, env);
  if (!cur || !isGlobalAdmin(env, cur.user, cur.roles)) {
    return json({ ok: false, error: "forbidden" }, 403);
  }

  if (path === "/auth/admin/wendie" && method === "GET") {
    const res = await env.DB.prepare(
      `SELECT id, user_id, handle, group_name, petal_style, role, created_at, disabled_at, last_login_at
       FROM wendie_accounts ORDER BY group_name, handle`
    ).all<{
      id: string;
      user_id: string;
      handle: string;
      group_name: string;
      petal_style: string;
      role: string;
      created_at: number;
      disabled_at: number | null;
      last_login_at: number | null;
    }>();
    return json({ ok: true, accounts: res.results || [] });
  }

  const m = path.match(/^\/auth\/admin\/wendie\/([a-z0-9-]+)\/(disable|enable|delete|update|reset)$/);
  if (m && method === "POST") {
    if (!(request.headers.get("Content-Type") || "").includes("application/json")) {
      return json({ ok: false, error: "json_required" }, 415);
    }
    const id = m[1]!;
    const action = m[2]!;
    const row = await env.DB.prepare(`SELECT id, user_id FROM wendie_accounts WHERE id = ?`)
      .bind(id)
      .first<{ id: string; user_id: string }>();
    if (!row) return json({ ok: false, error: "not_found" }, 404);
    const now = Math.floor(Date.now() / 1000);

    if (action === "disable") {
      await env.DB.batch([
        env.DB.prepare(`UPDATE wendie_accounts SET disabled_at = ? WHERE id = ?`).bind(now, id),
        env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(row.user_id),
      ]);
      return json({ ok: true });
    }
    if (action === "enable") {
      await env.DB.prepare(`UPDATE wendie_accounts SET disabled_at = NULL WHERE id = ?`).bind(id).run();
      return json({ ok: true });
    }
    if (action === "delete") {
      await env.DB.prepare(`DELETE FROM users WHERE id = ?`).bind(row.user_id).run();
      return json({ ok: true });
    }
    if (action === "reset") {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const pv = validatePassphrase(String(body.passphrase ?? ""));
      if (!pv.ok) return json({ ok: false, error: pv.error }, 400);
      const salt = newSalt();
      const hash = await hashSecret(pv.pass, salt);
      await env.DB.batch([
        env.DB.prepare(`UPDATE wendie_accounts SET passphrase_hash = ?, salt = ? WHERE id = ?`).bind(hash, salt, id),
        env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(row.user_id),
      ]);
      return json({ ok: true });
    }
    if (action === "update") {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const gv = validateGroup(body.group);
      if (!gv.ok) return json({ ok: false, error: gv.error }, 400);
      const role = ROLES.includes(String(body.role) as (typeof ROLES)[number]) ? String(body.role) : "student";
      await env.DB.batch([
        env.DB.prepare(`UPDATE wendie_accounts SET group_name = ?, role = ? WHERE id = ?`).bind(gv.group, role, id),
        env.DB.prepare(`UPDATE wall_translations SET group_name = ? WHERE user_id = ?`).bind(gv.group, row.user_id),
        env.DB.prepare(`UPDATE wall_notes SET group_name = ? WHERE user_id = ?`).bind(gv.group, row.user_id),
        env.DB.prepare(`UPDATE wall_progress SET group_name = ? WHERE user_id = ?`).bind(gv.group, row.user_id),
      ]);
      return json({ ok: true });
    }
  }

  return json({ ok: false, error: "not_found" }, 404);
}
