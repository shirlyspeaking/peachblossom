import { corsAllowOrigin, isAllowedReturnTo, parseCommaList } from "./config";
import {
  buildClearSessionCookie,
  buildSetSessionCookie,
  isSecureRequest,
  readSessionToken,
} from "./cookies";
import { deleteSession, extendSession, findSessionWithUser, hasFontAdminAccess } from "./db";
import { tryEventPass } from "./event-pass";
import { tryMonopolyRooms } from "./monopoly-rooms";
import {
  accountForUser,
  adminEmails,
  handleLoginPage,
  handlePassApply,
  handlePasswordLogin,
  isGlobalAdmin,
  tryPasswordAdmin,
} from "./password";
import { tryWall } from "./wall";
import { tryWendieAuth, WENDIE_SESSION_DAYS, wendieForUser } from "./wendie";
import type { Env } from "./types";

const APP_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** 僅允許已知 appId 走中央登入，避免任意字串濫用 auth 端點 */
const LOGIN_APPS = ["font-admin", "peachspring-home", "shanhaijing-monopoly", "jingqing", "jing-qing", "jingke-neice", "ji-zhu"];

function json(
  data: unknown,
  status = 200,
  corsOrigin: string | null = null,
  extra?: HeadersInit
): Response {
  const headers = new Headers(extra);
  headers.set("Content-Type", "application/json; charset=utf-8");
  if (corsOrigin) {
    headers.set("Access-Control-Allow-Origin", corsOrigin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Vary", "Origin");
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function redirect(url: string, headers?: HeadersInit): Response {
  return new Response(null, { status: 302, headers: { Location: url, ...headers } });
}


export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await handleRequest(request, env);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "internal_error";
      return json({ ok: false, error: msg }, 500, null);
    }
  },
};

async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method;

  if (method === "OPTIONS") {
    const origin = corsAllowOrigin(request, parseCommaList(env.ALLOWED_ORIGINS));
    if (!origin) return new Response(null, { status: 403 });
    const allowHeaders =
      request.headers.get("Access-Control-Request-Headers") || "Content-Type, Cookie, Authorization";
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
        "Access-Control-Allow-Headers": allowHeaders,
        "Access-Control-Max-Age": "86400",
        Vary: "Origin",
      },
    });
  }

  if (path === "/auth/health" && method === "GET") {
    return json({ ok: true, service: "peachblossom-auth" });
  }

  const allowedOrigins = parseCommaList(env.ALLOWED_ORIGINS);
  const corsOrigin = corsAllowOrigin(request, allowedOrigins);

  const monopolyRes = await tryMonopolyRooms(request, env, path, method);
  if (monopolyRes) return monopolyRes;

  const eventPassRes = await tryEventPass(request, env, path, method);
  if (eventPassRes) return eventPassRes;

  const wallRes = await tryWall(request, env, path, method);
  if (wallRes) return wallRes;

  const wendieRes = await tryWendieAuth(request, env, path, method);
  if (wendieRes) return wendieRes;

  const adminRes = await tryPasswordAdmin(request, env, path, method);
  if (adminRes) return adminRes;

  if (path === "/auth/password/login" && method === "POST") {
    return handlePasswordLogin(request, env);
  }

  if (path === "/auth/pass/apply" && method === "POST") {
    return handlePassApply(request, env);
  }

  if (path === "/auth/session" && method === "GET") {
    return handleSession(request, env, corsOrigin);
  }

  if (path === "/auth/me" && method === "GET") {
    return handleSession(request, env, corsOrigin);
  }

  const accessMatch = path.match(/^\/auth\/apps\/([^/]+)\/access$/);
  if (accessMatch && method === "GET") {
    return handleAppAccess(request, env, accessMatch[1]!, corsOrigin);
  }

  const loginMatch = path.match(/^\/auth\/apps\/([^/]+)\/login$/);
  if (loginMatch && method === "GET") {
    const appId = loginMatch[1]!;
    if (!APP_ID_RE.test(appId) || !LOGIN_APPS.includes(appId)) {
      return json({ ok: false, error: "unknown_app_id" }, 404, null);
    }
    return handleLoginPage(request, env, appId);
  }

  const logoutMatch = path.match(/^\/auth\/apps\/([^/]+)\/logout$/);
  if (logoutMatch && (method === "GET" || method === "POST")) {
    return handleLogout(request, env, logoutMatch[1]!, method);
  }

  return json({ ok: false, error: "not_found" }, 404, corsOrigin);
}

async function handleSession(
  request: Request,
  env: Env,
  corsOrigin: string | null
): Promise<Response> {
  const sid = readSessionToken(request);
  if (!sid) {
    return json({ authenticated: false, user: null, roles: [] }, 200, corsOrigin);
  }
  const now = Math.floor(Date.now() / 1000);
  const row = await findSessionWithUser(env.DB, sid, now);
  if (!row) {
    return json({ authenticated: false, user: null, roles: [] }, 200, corsOrigin);
  }
  const admins = adminEmails(env);
  const account = await accountForUser(env, row.user.id);
  const wendie = account ? null : await wendieForUser(env, row.user.id);
  const admin = isGlobalAdmin(env, row.user, row.roles);

  let extraHeaders: HeadersInit | undefined;
  if (wendie) {
    const maxAge = WENDIE_SESSION_DAYS * 24 * 60 * 60;
    const renewThreshold = 60 * 24 * 60 * 60;
    if (row.expiresAt - now < renewThreshold) {
      await extendSession(env.DB, sid, now + maxAge);
      extraHeaders = {
        "Set-Cookie": buildSetSessionCookie(sid, env.COOKIE_DOMAIN, maxAge, isSecureRequest(request)),
      };
    }
  }

  return json(
    {
      authenticated: true,
      user: {
        id: row.user.id,
        email: row.user.email,
        name: wendie?.handle || account?.displayName || row.user.name,
        handle: wendie?.handle ?? null,
        petalStyle: wendie?.petalStyle ?? null,
        authType: admin ? "admin" : wendie ? "wendie" : "password",
        createdAt: wendie?.createdAt ?? row.user.created_at,
        picture: row.user.picture,
        group: wendie?.groupName ?? account?.groupName ?? null,
        role: admin ? "admin" : wendie?.role || account?.role || "student",
      },
      roles: row.roles,
      appAccess: {
        "font-admin": hasFontAdminAccess(row.user.email, row.roles, admins),
      },
    },
    200,
    corsOrigin,
    extraHeaders
  );
}

async function handleAppAccess(
  request: Request,
  env: Env,
  appId: string,
  corsOrigin: string | null
): Promise<Response> {
  if (appId === "peachspring-home") {
    const sid = readSessionToken(request);
    if (!sid) {
      return json({ allowed: false, reason: "no_session" }, 200, corsOrigin);
    }
    const now = Math.floor(Date.now() / 1000);
    const row = await findSessionWithUser(env.DB, sid, now);
    if (!row) {
      return json({ allowed: false, reason: "invalid_session" }, 200, corsOrigin);
    }
    return json({ allowed: true, appId }, 200, corsOrigin);
  }

  const sid = readSessionToken(request);
  if (!sid) {
    return json({ allowed: false, reason: "no_session" }, 200, corsOrigin);
  }
  const now = Math.floor(Date.now() / 1000);
  const row = await findSessionWithUser(env.DB, sid, now);
  if (!row) {
    return json({ allowed: false, reason: "invalid_session" }, 200, corsOrigin);
  }
  const admins = adminEmails(env);

  if (appId === "font-admin") {
    const allowed = hasFontAdminAccess(row.user.email, row.roles, admins);
    return json({ allowed, appId }, 200, corsOrigin);
  }

  if (appId === "shanhaijing-monopoly" || appId === "jingqing" || appId === "jing-qing" || appId === "jingke-neice") {
    return json({ allowed: true, appId }, 200, corsOrigin);
  }

  return json({ allowed: false, reason: "unknown_app", appId }, 200, corsOrigin);
}

async function handleLogout(
  request: Request,
  env: Env,
  appId: string,
  method: string
): Promise<Response> {
  if (!APP_ID_RE.test(appId)) {
    return json({ ok: false, error: "invalid_app_id" }, 400, null);
  }

  const url = new URL(request.url);
  let returnTo = url.searchParams.get("returnTo") || "";
  if (method === "POST") {
    try {
      const ct = request.headers.get("Content-Type") || "";
      if (ct.includes("application/json")) {
        const body = (await request.json()) as { returnTo?: string };
        if (body.returnTo) returnTo = body.returnTo;
      } else if (ct.includes("application/x-www-form-urlencoded")) {
        const text = await request.text();
        const p = new URLSearchParams(text);
        const r = p.get("returnTo");
        if (r) returnTo = r;
      }
    } catch {
      /* ignore */
    }
  }

  const prefixes = parseCommaList(env.ALLOWED_RETURN_PREFIXES);
  if (returnTo && !isAllowedReturnTo(returnTo, prefixes)) {
    return json({ ok: false, error: "invalid_return_to" }, 400, null);
  }

  const sid = readSessionToken(request);
  if (sid) await deleteSession(env.DB, sid);

  const secure = isSecureRequest(request);
  const clear = buildClearSessionCookie(env.COOKIE_DOMAIN, secure);

  if (returnTo) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: returnTo,
        "Set-Cookie": clear,
      },
    });
  }

  const headers = new Headers();
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.append("Set-Cookie", clear);
  const corsOrigin = corsAllowOrigin(request, parseCommaList(env.ALLOWED_ORIGINS));
  if (corsOrigin) {
    headers.set("Access-Control-Allow-Origin", corsOrigin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Vary", "Origin");
  }
  return new Response(JSON.stringify({ ok: true, logged_out: true }), { status: 200, headers });
}
