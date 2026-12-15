import { corsAllowOrigin, parseCommaList } from "./config";
import { isSecureRequest } from "./cookies";
import { randomBytesUrlSafe } from "./crypto";
import { accountForUser, currentUser, isGlobalAdmin } from "./password";
import type { Env } from "./types";

const EVENT_PASS_APPS = ["ji-zhu"] as const;
/** 去掉易混淆字元 0/O、1/I/L，方便老師寫在黑板上讓學生抄打 */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** 同教室多台平板常共用出口 IP，設定合理門檻避免誤封 */
const FAIL_LIMIT = 30;
const FAIL_WINDOW_SEC = 15 * 60;
const MAX_DURATION_SEC = 30 * 24 * 60 * 60;

type EventPassRecord = {
  id: string;
  code: string;
  normalized: string;
  cookieToken: string;
  label: string;
  createdAt: number;
  expiresAt: number | null;
  createdBy: string;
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

function cookieName(appId: string): string {
  return `pb_ev_${appId.replace(/[^a-z0-9]/g, "_")}`;
}

function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get("Cookie");
  if (!raw) return null;
  const prefix = `${name}=`;
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

function buildEventCookie(
  name: string,
  value: string,
  domain: string,
  maxAgeSec: number,
  secure: boolean
): string {
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${maxAgeSec}`,
    "HttpOnly",
    secure ? "SameSite=None" : "SameSite=Lax",
  ];
  if (secure) attrs.push("Secure");
  if (domain && domain !== "localhost") attrs.push(`Domain=${domain}`);
  return attrs.join("; ");
}

function timingSafeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  const len = Math.max(ea.length, eb.length);
  for (let i = 0; i < len; i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

function normalizeCode(raw: string): string {
  return raw.trim().replace(/[\s\-—_]+/g, "").toUpperCase();
}

function generateEventCode(prefix: string): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  }
  return `${prefix}-${suffix}`;
}

function kvKey(appId: string): string {
  return `evpass:${appId}`;
}

async function readActiveRecord(env: Env, appId: string, nowSec: number): Promise<EventPassRecord | null> {
  const raw = await env.OAUTH_KV.get(kvKey(appId));
  if (!raw) return null;
  try {
    const rec = JSON.parse(raw) as EventPassRecord;
    if (!rec || !rec.cookieToken || !rec.normalized) return null;
    if (rec.expiresAt !== null && rec.expiresAt <= nowSec) {
      await env.OAUTH_KV.delete(kvKey(appId));
      return null;
    }
    return rec;
  } catch {
    return null;
  }
}

async function getManager(
  request: Request,
  env: Env
): Promise<{ name: string; role: string } | null> {
  const row = await currentUser(request, env);
  if (!row) return null;
  const acc = await accountForUser(env, row.user.id);
  const admin = isGlobalAdmin(env, row.user, row.roles);
  if (!admin && acc?.role !== "teacher") return null;
  return {
    name: acc?.displayName || row.user.name || "開發者",
    role: admin ? "admin" : "teacher",
  };
}

function clientIp(request: Request): string {
  return request.headers.get("CF-Connecting-IP") || "local";
}

async function tooManyFailures(env: Env, appId: string, ip: string): Promise<boolean> {
  const n = Number((await env.OAUTH_KV.get(`evfail:${appId}:${ip}`)) || "0");
  return n >= FAIL_LIMIT;
}

async function recordFailure(env: Env, appId: string, ip: string): Promise<void> {
  const key = `evfail:${appId}:${ip}`;
  const n = Number((await env.OAUTH_KV.get(key)) || "0");
  await env.OAUTH_KV.put(key, String(n + 1), { expirationTtl: FAIL_WINDOW_SEC });
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/**
 * 每次活動開放密碼 API：
 * - GET  /event-pass/:appId/status  檢查進入權限（開發者／老師直接放行並回傳目前活動密碼）
 * - POST /event-pass/:appId/verify  訪客輸入本次活動密碼驗證並核發通行 Cookie
 * - POST /event-pass/:appId/manage  開發者／老師生成、更換或關閉本次活動密碼
 */
export async function tryEventPass(
  request: Request,
  env: Env,
  path: string,
  method: string
): Promise<Response | null> {
  const m = path.match(/^\/event-pass\/([a-z0-9-]+)\/(status|verify|manage)$/);
  if (!m) return null;

  const appId = m[1]!;
  const action = m[2]!;
  const corsOrigin = corsAllowOrigin(request, parseCommaList(env.ALLOWED_ORIGINS));

  if (!(EVENT_PASS_APPS as readonly string[]).includes(appId)) {
    return json({ ok: false, error: "unknown_app" }, 404, corsOrigin);
  }

  const now = Math.floor(Date.now() / 1000);
  const manager = await getManager(request, env);
  const rec = await readActiveRecord(env, appId, now);

  if (action === "status" && method === "GET") {
    if (manager) {
      return json(
        {
          ok: true,
          allowed: true,
          isManager: true,
          manager: { name: manager.name, role: manager.role },
          active: Boolean(rec),
          current: rec
            ? {
                code: rec.code,
                label: rec.label,
                createdAt: rec.createdAt,
                expiresAt: rec.expiresAt,
                createdBy: rec.createdBy,
              }
            : null,
        },
        200,
        corsOrigin
      );
    }

    const token = readCookie(request, cookieName(appId));
    const hasPass = Boolean(rec && token && timingSafeEqual(token, rec.cookieToken));
    return json(
      {
        ok: true,
        allowed: hasPass,
        isManager: false,
        active: Boolean(rec),
        label: rec?.label || "",
        expiresAt: rec?.expiresAt ?? null,
      },
      200,
      corsOrigin
    );
  }

  if (method !== "POST") {
    return json({ ok: false, error: "method_not_allowed" }, 405, corsOrigin);
  }
  if (!(request.headers.get("Content-Type") || "").includes("application/json")) {
    return json({ ok: false, error: "json_required" }, 415, corsOrigin);
  }

  const body = await readJsonBody(request);

  if (action === "verify") {
    if (manager) {
      return json({ ok: true, allowed: true, isManager: true }, 200, corsOrigin);
    }

    const ip = clientIp(request);
    if (await tooManyFailures(env, appId, ip)) {
      return json({ ok: false, error: "too_many_attempts" }, 429, corsOrigin);
    }
    if (!rec) {
      return json({ ok: false, error: "event_closed" }, 403, corsOrigin);
    }

    const rawPw = String(body.password ?? "").trim();
    if (!rawPw) {
      return json({ ok: false, error: "password_required" }, 400, corsOrigin);
    }

    if (!timingSafeEqual(normalizeCode(rawPw), rec.normalized)) {
      await recordFailure(env, appId, ip);
      return json({ ok: false, error: "wrong_password" }, 401, corsOrigin);
    }

    const maxAge =
      rec.expiresAt !== null ? Math.max(60, rec.expiresAt - now) : 7 * 24 * 60 * 60;
    const cookie = buildEventCookie(
      cookieName(appId),
      rec.cookieToken,
      env.COOKIE_DOMAIN,
      maxAge,
      isSecureRequest(request)
    );
    return json(
      { ok: true, allowed: true, label: rec.label, expiresAt: rec.expiresAt },
      200,
      corsOrigin,
      { "Set-Cookie": cookie }
    );
  }

  if (action === "manage") {
    if (!manager) {
      return json({ ok: false, error: "forbidden" }, 403, corsOrigin);
    }

    const op = String(body.action ?? "open");
    if (op === "close") {
      await env.OAUTH_KV.delete(kvKey(appId));
      return json({ ok: true, active: false, current: null }, 200, corsOrigin);
    }

    if (op !== "open") {
      return json({ ok: false, error: "invalid_action" }, 400, corsOrigin);
    }

    const rawCode = String(body.code ?? "").trim();
    const code = rawCode ? rawCode.slice(0, 24) : generateEventCode("ZHU");
    const normalized = normalizeCode(code);
    if (normalized.length < 4) {
      return json({ ok: false, error: "code_too_short" }, 400, corsOrigin);
    }

    const label = String(body.label ?? "").trim().slice(0, 40);
    const rawHours = body.durationHours;
    let expiresAt: number | null = null;
    if (rawHours !== null && rawHours !== undefined && rawHours !== "" && Number(rawHours) > 0) {
      const durSec = Math.min(Math.round(Number(rawHours) * 3600), MAX_DURATION_SEC);
      expiresAt = now + Math.max(300, durSec);
    }

    const nextRec: EventPassRecord = {
      id: randomBytesUrlSafe(12),
      code,
      normalized,
      cookieToken: randomBytesUrlSafe(24),
      label,
      createdAt: now,
      expiresAt,
      createdBy: manager.name,
    };

    const putOpt = expiresAt !== null ? { expiration: expiresAt } : undefined;
    await env.OAUTH_KV.put(kvKey(appId), JSON.stringify(nextRec), putOpt);

    return json(
      {
        ok: true,
        active: true,
        current: {
          code: nextRec.code,
          label: nextRec.label,
          createdAt: nextRec.createdAt,
          expiresAt: nextRec.expiresAt,
          createdBy: nextRec.createdBy,
        },
      },
      200,
      corsOrigin
    );
  }

  return json({ ok: false, error: "not_found" }, 404, corsOrigin);
}
