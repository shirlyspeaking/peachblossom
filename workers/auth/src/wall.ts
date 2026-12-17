import { corsAllowOrigin, parseCommaList } from "./config";
import { accountForUser, currentUser, isGlobalAdmin } from "./password";
import { wendieForUser } from "./wendie";
import type { Env, UserRow } from "./types";
import JingqingData from "../../../jingqing/js/data.js";
import JingQingNewData from "../../../jing-qing/js/data.js";
import JingkeNeiceData from "../../../jingke-neice/js/data.js";
import JingqingGrade from "../../../jingqing/js/grade.js";
import JingkeNeiceGrade from "../../../jingke-neice/js/grade.js";

/** 荊卿十年譯牆：跟遊戲同一套，意思差不多對才收。評閱服務連不上時交回關鍵詞判讀。 */
async function jingqingMeaningPass(
  passage: { original?: string; reference?: string },
  text: string
): Promise<boolean | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch("https://peachspring.cc/api/jingqing/judge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        original: passage.original || "",
        reference: passage.reference || "",
        answer: text,
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { pass?: boolean };
    return typeof data.pass === "boolean" ? data.pass : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const APPS: Record<string, { passages: Record<string, unknown>; order: string[] }> = {
  jingqing: { passages: JingqingData.byId, order: JingqingData.order },
  "jing-qing": { passages: JingQingNewData.byId, order: JingQingNewData.order },
  "jingke-neice": { passages: JingkeNeiceData.byId, order: JingkeNeiceData.order },
};
const PHASES = ["submit", "vote", "final"] as const;
type Phase = (typeof PHASES)[number];
const REASONS = ["準確", "通順", "關鍵詞到位", "有文采"];
const VOTES_PER_PASSAGE = 3;
const MAX_LEN = 80;
const NOTE_MAX_LEN = 60;
const BLOCKED = /幹你|操你|靠北|去死|白痴|智障|三小|fuck|shit/i;
const SAVE_MAX = 80_000;

let gameSaveTable: Promise<void> | null = null;
function ensureGameSaves(env: Env): Promise<void> {
  if (!gameSaveTable) {
    gameSaveTable = env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS game_saves (
        app_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        body TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (app_id, user_id)
      )`
    )
      .run()
      .then(() => undefined)
      .catch((err) => {
        gameSaveTable = null;
        throw err;
      });
  }
  return gameSaveTable;
}

type Viewer = {
  user: UserRow;
  name: string;
  group: string;
  petalStyle: string | null;
  isTeacher: boolean;
};

function json(data: unknown, status: number, corsOrigin: string | null): Response {
  const headers = new Headers();
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  if (corsOrigin) {
    headers.set("Access-Control-Allow-Origin", corsOrigin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Vary", "Origin");
  }
  return new Response(JSON.stringify(data), { status, headers });
}

async function viewer(request: Request, env: Env): Promise<Viewer | null> {
  const row = await currentUser(request, env);
  if (!row) return null;
  const acc = await accountForUser(env, row.user.id);
  const wendie = acc ? null : await wendieForUser(env, row.user.id);
  const admin = isGlobalAdmin(env, row.user, row.roles);
  return {
    user: row.user,
    name: wendie?.handle || acc?.displayName || row.user.name || "站長",
    group: wendie?.groupName ?? acc?.groupName ?? "",
    petalStyle: wendie?.petalStyle ?? null,
    isTeacher: admin || acc?.role === "teacher" || wendie?.role === "teacher",
  };
}

async function phaseOf(env: Env, appId: string, group: string): Promise<Phase> {
  const row = await env.DB.prepare(`SELECT phase FROM wall_phases WHERE app_id = ? AND group_name = ?`)
    .bind(appId, group)
    .first<{ phase: Phase }>();
  return row?.phase ?? "submit";
}

/** 老師可指定任一班；學生只能看自己的班 */
function targetGroup(v: Viewer, url: URL): string {
  if (v.isTeacher && url.searchParams.has("group")) return url.searchParams.get("group") || "";
  return v.group;
}

async function listGroups(env: Env, appId: string): Promise<string[]> {
  const res = await env.DB.prepare(
    `SELECT group_name FROM password_accounts WHERE role = 'student' AND disabled_at IS NULL
     UNION
     SELECT group_name FROM wendie_accounts WHERE role = 'student' AND disabled_at IS NULL
     UNION
     SELECT group_name FROM wall_translations WHERE app_id = ?
     UNION
     SELECT group_name FROM wall_notes WHERE app_id = ?
     UNION
     SELECT group_name FROM wall_progress WHERE app_id = ?
     ORDER BY group_name`
  )
    .bind(appId, appId, appId)
    .all<{ group_name: string }>();
  return (res.results || []).map((r) => r.group_name);
}

export async function tryWall(
  request: Request,
  env: Env,
  path: string,
  method: string
): Promise<Response | null> {
  const m = path.match(/^\/wall\/([a-z0-9-]+)(\/.*)?$/);
  if (!m) return null;
  const corsOrigin = corsAllowOrigin(request, parseCommaList(env.ALLOWED_ORIGINS));
  const appId = m[1]!;
  const sub = m[2] || "/";
  const app = APPS[appId];
  if (!app) return json({ ok: false, error: "unknown_app" }, 404, corsOrigin);

  const v = await viewer(request, env);
  if (!v) return json({ ok: false, error: "unauthorized" }, 401, corsOrigin);
  if (method === "POST" && !(request.headers.get("Content-Type") || "").includes("application/json")) {
    return json({ ok: false, error: "json_required" }, 415, corsOrigin);
  }
  const url = new URL(request.url);
  const now = Math.floor(Date.now() / 1000);
  const body = method === "POST" ? ((await request.json().catch(() => ({}))) as Record<string, unknown>) : {};

  if (appId === "jingqing" && sub === "/save" && (method === "GET" || method === "POST")) {
    await ensureGameSaves(env);
    if (method === "GET") {
      const row = await env.DB.prepare(`SELECT body, updated_at FROM game_saves WHERE app_id = ? AND user_id = ?`)
        .bind(appId, v.user.id)
        .first<{ body: string; updated_at: number }>();
      if (!row) return json({ ok: true, state: null, savedAt: 0 }, 200, corsOrigin);
      let state: unknown = null;
      try {
        state = JSON.parse(row.body);
      } catch {
        state = null;
      }
      const savedAt =
        state && typeof state === "object" && typeof (state as { savedAt?: unknown }).savedAt === "number"
          ? (state as { savedAt: number }).savedAt
          : row.updated_at * 1000;
      return json({ ok: true, state, savedAt }, 200, corsOrigin);
    }
    const state = body.state;
    if (!state || typeof state !== "object" || Array.isArray(state)) {
      return json({ ok: false, error: "bad_save" }, 400, corsOrigin);
    }
    const raw = JSON.stringify(state);
    if (raw.length > SAVE_MAX) return json({ ok: false, error: "save_too_large" }, 413, corsOrigin);
    await env.DB.prepare(
      `INSERT INTO game_saves (app_id, user_id, body, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(app_id, user_id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`
    )
      .bind(appId, v.user.id, raw, now)
      .run();
    return json({ ok: true }, 200, corsOrigin);
  }

  if (sub === "/state" && method === "GET") {
    const group = targetGroup(v, url);
    const phase = await phaseOf(env, appId, group);
    const mine = await env.DB.prepare(
      `SELECT id, passage_id, body, score, updated_at FROM wall_translations WHERE app_id = ? AND user_id = ?`
    )
      .bind(appId, v.user.id)
      .all<{ id: string; passage_id: string; body: string; score: number; updated_at: number }>();
    const counts = await env.DB.prepare(
      `SELECT passage_id, COUNT(*) AS n FROM wall_translations WHERE app_id = ? AND group_name = ? GROUP BY passage_id`
    )
      .bind(appId, group)
      .all<{ passage_id: string; n: number }>();
    const passages: Record<string, { mine: unknown; count: number }> = {};
    for (const pid of app.order) passages[pid] = { mine: null, count: 0 };
    for (const r of mine.results || []) {
      if (passages[r.passage_id]) passages[r.passage_id]!.mine = { id: r.id, text: r.body, score: r.score, updatedAt: r.updated_at };
    }
    for (const r of counts.results || []) if (passages[r.passage_id]) passages[r.passage_id]!.count = r.n;
    return json(
      {
        ok: true,
        me: { id: v.user.id, name: v.name, group: v.group, petalStyle: v.petalStyle, isTeacher: v.isTeacher },
        group,
        phase,
        passages,
        groups: v.isTeacher ? await listGroups(env, appId) : undefined,
      },
      200,
      corsOrigin
    );
  }

  if (sub === "/passage" && method === "GET") {
    const pid = url.searchParams.get("pid") || "";
    if (!app.passages[pid]) return json({ ok: false, error: "unknown_passage" }, 400, corsOrigin);
    const group = targetGroup(v, url);
    const phase = await phaseOf(env, appId, group);
    const rows = await env.DB.prepare(
      `SELECT t.id, t.user_id, t.body, t.hidden, t.updated_at,
              COALESCE(wa.handle, pa.display_name, u.name, '') AS author,
              wa.petal_style AS petal_style
       FROM wall_translations t
       JOIN users u ON u.id = t.user_id
       LEFT JOIN password_accounts pa ON pa.user_id = t.user_id
       LEFT JOIN wendie_accounts wa ON wa.user_id = t.user_id
       WHERE t.app_id = ? AND t.group_name = ? AND t.passage_id = ?
       ORDER BY t.created_at`
    )
      .bind(appId, group, pid)
      .all<{
        id: string;
        user_id: string;
        body: string;
        hidden: number;
        updated_at: number;
        author: string;
        petal_style: string | null;
      }>();
    const votes = await env.DB.prepare(
      `SELECT translation_id, voter_id, reason FROM wall_votes WHERE app_id = ? AND group_name = ? AND passage_id = ?`
    )
      .bind(appId, group, pid)
      .all<{ translation_id: string; voter_id: string; reason: string }>();
    const fin = await env.DB.prepare(
      `SELECT translation_id, chosen_by FROM wall_finals WHERE app_id = ? AND group_name = ? AND passage_id = ?`
    )
      .bind(appId, group, pid)
      .first<{ translation_id: string; chosen_by: string }>();

    const showAll = v.isTeacher || phase !== "submit";
    const showCounts = v.isTeacher || phase === "final";
    const myVotes: Record<string, string> = {};
    const tally: Record<string, { n: number; reasons: Record<string, number> }> = {};
    for (const vt of votes.results || []) {
      if (vt.voter_id === v.user.id) myVotes[vt.translation_id] = vt.reason;
      const t = (tally[vt.translation_id] ||= { n: 0, reasons: {} });
      t.n += 1;
      t.reasons[vt.reason] = (t.reasons[vt.reason] || 0) + 1;
    }
    const cards = (rows.results || [])
      .filter((r) => showAll || r.user_id === v.user.id)
      .filter((r) => v.isTeacher || !r.hidden || r.user_id === v.user.id)
      .map((r) => ({
        id: r.id,
        author: r.author,
        petalStyle: r.petal_style || null,
        text: r.body,
        mine: r.user_id === v.user.id,
        hidden: !!r.hidden,
        myVote: myVotes[r.id] || null,
        votes: showCounts ? tally[r.id]?.n || 0 : undefined,
        reasons: showCounts ? tally[r.id]?.reasons || {} : undefined,
        final: fin?.translation_id === r.id,
      }));
    return json(
      {
        ok: true,
        pid,
        group,
        phase,
        total: (rows.results || []).length,
        cards,
        votesLeft: VOTES_PER_PASSAGE - Object.keys(myVotes).length,
        final: fin ? { id: fin.translation_id, chosenBy: fin.chosen_by } : null,
      },
      200,
      corsOrigin
    );
  }

  if (sub === "/translations" && method === "POST") {
    const pid = String(body.pid || "");
    const passage = app.passages[pid];
    if (!passage) return json({ ok: false, error: "unknown_passage" }, 400, corsOrigin);
    const text = String(body.text || "").trim();
    if (!text) return json({ ok: false, error: "empty" }, 400, corsOrigin);
    if (text.length > MAX_LEN) return json({ ok: false, error: "too_long" }, 400, corsOrigin);
    if (BLOCKED.test(text)) return json({ ok: false, error: "blocked_words" }, 400, corsOrigin);
    const phase = await phaseOf(env, appId, v.group);
    if (phase !== "submit") return json({ ok: false, error: "wall_closed", phase }, 409, corsOrigin);
    let score = 100;
    if (appId === "jing-qing" || appId === "jingqing" || appId === "jingke-neice") {
      const gradeApi = appId === "jingke-neice" ? JingkeNeiceGrade : JingqingGrade;
      const origNorm = gradeApi.norm((passage as { original?: string }).original || "");
      if (origNorm && gradeApi.norm(text).includes(origNorm)) {
        return json({ ok: false, error: "not_passed", reason: "copy" }, 422, corsOrigin);
      }
      if (appId === "jingqing" || appId === "jingke-neice") {
        const judged = await jingqingMeaningPass(passage as { original?: string; reference?: string }, text);
        if (judged === false) return json({ ok: false, error: "not_passed", reason: "miss" }, 422, corsOrigin);
        if (judged === null) {
          const result = gradeApi.grade(passage, text) as { ok: boolean; score?: number; reason: string };
          if (!result.ok) return json({ ok: false, error: "not_passed", reason: result.reason }, 422, corsOrigin);
          score = result.score ?? 0;
        }
      }
    } else {
      const result = JingqingGrade.grade(passage, text) as { ok: boolean; score?: number; reason: string };
      if (!result.ok) return json({ ok: false, error: "not_passed", reason: result.reason }, 422, corsOrigin);
      score = result.score ?? 0;
    }
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO wall_translations (id, app_id, group_name, passage_id, user_id, body, score, hidden, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
       ON CONFLICT(app_id, passage_id, user_id) DO UPDATE SET body = excluded.body, score = excluded.score,
         group_name = excluded.group_name, updated_at = excluded.updated_at`
    )
      .bind(id, appId, v.group, pid, v.user.id, text, score, now, now)
      .run();
    return json({ ok: true }, 200, corsOrigin);
  }

  if (sub === "/votes" && method === "POST") {
    const tid = String(body.translationId || "");
    const t = await env.DB.prepare(
      `SELECT id, user_id, group_name, passage_id, hidden FROM wall_translations WHERE id = ? AND app_id = ?`
    )
      .bind(tid, appId)
      .first<{ id: string; user_id: string; group_name: string; passage_id: string; hidden: number }>();
    if (!t || t.hidden) return json({ ok: false, error: "not_found" }, 404, corsOrigin);
    if (t.group_name !== v.group) return json({ ok: false, error: "other_group" }, 403, corsOrigin);
    if (t.user_id === v.user.id) return json({ ok: false, error: "self_vote" }, 400, corsOrigin);
    const phase = await phaseOf(env, appId, v.group);
    if (phase !== "vote") return json({ ok: false, error: "not_voting", phase }, 409, corsOrigin);

    if (body.reason === null) {
      await env.DB.prepare(`DELETE FROM wall_votes WHERE translation_id = ? AND voter_id = ?`).bind(tid, v.user.id).run();
      return json({ ok: true }, 200, corsOrigin);
    }
    const reason = String(body.reason || "");
    if (!REASONS.includes(reason)) return json({ ok: false, error: "reason_required" }, 400, corsOrigin);
    const used = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM wall_votes WHERE app_id = ? AND passage_id = ? AND voter_id = ? AND translation_id != ?`
    )
      .bind(appId, t.passage_id, v.user.id, tid)
      .first<{ n: number }>();
    if ((used?.n || 0) >= VOTES_PER_PASSAGE) return json({ ok: false, error: "no_votes_left" }, 409, corsOrigin);
    await env.DB.prepare(
      `INSERT INTO wall_votes (translation_id, voter_id, app_id, group_name, passage_id, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(translation_id, voter_id) DO UPDATE SET reason = excluded.reason`
    )
      .bind(tid, v.user.id, appId, v.group, t.passage_id, reason, now)
      .run();
    return json({ ok: true }, 200, corsOrigin);
  }

  if (sub === "/notes" && method === "GET") {
    const pid = url.searchParams.get("pid") || "";
    if (!app.passages[pid]) return json({ ok: false, error: "unknown_passage" }, 400, corsOrigin);
    const group = targetGroup(v, url);
    const rows = await env.DB.prepare(
      `SELECT n.id, n.user_id, n.body, n.hidden,
              COALESCE(wa.handle, pa.display_name, u.name, '') AS author,
              wa.petal_style AS petal_style
       FROM wall_notes n
       JOIN users u ON u.id = n.user_id
       LEFT JOIN password_accounts pa ON pa.user_id = n.user_id
       LEFT JOIN wendie_accounts wa ON wa.user_id = n.user_id
       WHERE n.app_id = ? AND n.group_name = ? AND n.passage_id = ?
       ORDER BY n.updated_at DESC LIMIT 200`
    )
      .bind(appId, group, pid)
      .all<{
        id: string;
        user_id: string;
        body: string;
        hidden: number;
        author: string;
        petal_style: string | null;
      }>();
    const notes = (rows.results || [])
      .filter((r) => v.isTeacher || !r.hidden || r.user_id === v.user.id)
      .map((r) => ({
        id: r.id,
        author: r.author,
        petalStyle: r.petal_style || null,
        text: r.body,
        mine: r.user_id === v.user.id,
        hidden: !!r.hidden,
      }));
    return json({ ok: true, pid, group, notes }, 200, corsOrigin);
  }

  if (sub === "/notes" && method === "POST") {
    const pid = String(body.pid || "");
    if (!app.passages[pid]) return json({ ok: false, error: "unknown_passage" }, 400, corsOrigin);
    const text = String(body.text || "").trim();
    if (!text) return json({ ok: false, error: "empty" }, 400, corsOrigin);
    if (text.length > NOTE_MAX_LEN) return json({ ok: false, error: "note_too_long" }, 400, corsOrigin);
    if (BLOCKED.test(text)) return json({ ok: false, error: "blocked_words" }, 400, corsOrigin);
    await env.DB.prepare(
      `INSERT INTO wall_notes (id, app_id, group_name, passage_id, user_id, body, hidden, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
       ON CONFLICT(app_id, passage_id, user_id) DO UPDATE SET body = excluded.body,
         group_name = excluded.group_name, updated_at = excluded.updated_at`
    )
      .bind(crypto.randomUUID(), appId, v.group, pid, v.user.id, text, now, now)
      .run();
    return json({ ok: true }, 200, corsOrigin);
  }

  if (sub === "/progress" && method === "POST") {
    const passedIds = Array.isArray(body.passed) ? (body.passed as unknown[]).map(String).filter((p) => app.passages[p]) : [];
    const coins = Math.max(0, Math.min(999, Math.floor(Number(body.coins) || 0)));
    const best = body.bonusBest == null ? null : Math.max(0, Math.min(99, Math.floor(Number(body.bonusBest) || 0)));
    const mistakes = Math.max(0, Math.min(999, Math.floor(Number(body.mistakes) || 0)));
    await env.DB.prepare(
      `INSERT INTO wall_progress (app_id, user_id, group_name, coins, passed_json, bonus_best, mistakes, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(app_id, user_id) DO UPDATE SET group_name = excluded.group_name, coins = excluded.coins,
         passed_json = excluded.passed_json, bonus_best = excluded.bonus_best, mistakes = excluded.mistakes,
         updated_at = excluded.updated_at`
    )
      .bind(appId, v.user.id, v.group, coins, JSON.stringify(passedIds), best, mistakes, now)
      .run();
    return json({ ok: true }, 200, corsOrigin);
  }

  if (sub.startsWith("/teacher/")) {
    if (!v.isTeacher) return json({ ok: false, error: "forbidden" }, 403, corsOrigin);
    const group = String(body.group ?? url.searchParams.get("group") ?? "");

    if (sub === "/teacher/phase" && method === "POST") {
      const phase = String(body.phase) as Phase;
      if (!PHASES.includes(phase)) return json({ ok: false, error: "bad_phase" }, 400, corsOrigin);
      await env.DB.prepare(
        `INSERT INTO wall_phases (app_id, group_name, phase, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(app_id, group_name) DO UPDATE SET phase = excluded.phase, updated_at = excluded.updated_at`
      )
        .bind(appId, group, phase, now)
        .run();
      if (phase === "final") await autoPickFinals(env, appId, group, app.order, now);
      return json({ ok: true, phase }, 200, corsOrigin);
    }

    if (sub === "/teacher/final" && method === "POST") {
      const pid = String(body.pid || "");
      const tid = String(body.translationId || "");
      if (!app.passages[pid]) return json({ ok: false, error: "unknown_passage" }, 400, corsOrigin);
      const t = await env.DB.prepare(
        `SELECT id FROM wall_translations WHERE id = ? AND app_id = ? AND group_name = ? AND passage_id = ?`
      )
        .bind(tid, appId, group, pid)
        .first();
      if (!t) return json({ ok: false, error: "not_found" }, 404, corsOrigin);
      await env.DB.prepare(
        `INSERT INTO wall_finals (app_id, group_name, passage_id, translation_id, chosen_by, created_at)
         VALUES (?, ?, ?, ?, 'teacher', ?)
         ON CONFLICT(app_id, group_name, passage_id) DO UPDATE SET translation_id = excluded.translation_id,
           chosen_by = 'teacher', created_at = excluded.created_at`
      )
        .bind(appId, group, pid, tid, now)
        .run();
      return json({ ok: true }, 200, corsOrigin);
    }

    if (sub === "/teacher/hide" && method === "POST") {
      const tid = String(body.translationId || "");
      await env.DB.prepare(`UPDATE wall_translations SET hidden = ? WHERE id = ? AND app_id = ?`)
        .bind(body.hidden ? 1 : 0, tid, appId)
        .run();
      return json({ ok: true }, 200, corsOrigin);
    }

    if (sub === "/teacher/stats" && method === "GET") {
      const students = await env.DB.prepare(
        `WITH members AS (
           SELECT pa.user_id, pa.display_name AS name, 'password' AS auth_type, NULL AS petal_style
           FROM password_accounts pa
           WHERE pa.group_name = ? AND pa.role = 'student' AND pa.disabled_at IS NULL
           UNION
           SELECT wa.user_id, wa.handle AS name, 'wendie' AS auth_type, wa.petal_style AS petal_style
           FROM wendie_accounts wa
           WHERE wa.group_name = ? AND wa.role = 'student' AND wa.disabled_at IS NULL
         )
         SELECT m.user_id, m.name AS display_name, m.auth_type, m.petal_style,
                pr.coins, pr.passed_json, pr.bonus_best, pr.mistakes, pr.updated_at,
                (SELECT COUNT(*) FROM wall_translations t WHERE t.app_id = ? AND t.user_id = m.user_id) AS pushed,
                (SELECT COUNT(*) FROM wall_notes n WHERE n.app_id = ? AND n.user_id = m.user_id) AS notes
         FROM members m
         LEFT JOIN wall_progress pr ON pr.app_id = ? AND pr.user_id = m.user_id
         ORDER BY m.name`
      )
        .bind(group, group, appId, appId, appId)
        .all<{
          user_id: string;
          display_name: string;
          auth_type: string;
          petal_style: string | null;
          coins: number | null;
          passed_json: string | null;
          bonus_best: number | null;
          mistakes: number | null;
          updated_at: number | null;
          pushed: number;
          notes: number;
        }>();
      const notes = await env.DB.prepare(
        `SELECT n.id, n.passage_id, n.body, n.hidden,
                COALESCE(wa.handle, pa.display_name, u.name, '') AS author
         FROM wall_notes n
         JOIN users u ON u.id = n.user_id
         LEFT JOIN password_accounts pa ON pa.user_id = n.user_id
         LEFT JOIN wendie_accounts wa ON wa.user_id = n.user_id
         WHERE n.app_id = ? AND n.group_name = ?
         ORDER BY n.updated_at DESC`
      )
        .bind(appId, group)
        .all<{ id: string; passage_id: string; body: string; hidden: number; author: string }>();
      return json(
        {
          ok: true,
          group,
          students: (students.results || []).map((r) => ({
            name: r.display_name,
            authType: r.auth_type,
            petalStyle: r.petal_style,
            coins: r.coins,
            passed: r.passed_json ? (JSON.parse(r.passed_json) as string[]) : [],
            bonusBest: r.bonus_best,
            mistakes: r.mistakes,
            updatedAt: r.updated_at,
            pushed: r.pushed,
            notes: r.notes,
          })),
          notes: (notes.results || []).map((r) => ({ id: r.id, pid: r.passage_id, text: r.body, hidden: !!r.hidden, author: r.author })),
        },
        200,
        corsOrigin
      );
    }

    if (sub === "/teacher/note-hide" && method === "POST") {
      await env.DB.prepare(`UPDATE wall_notes SET hidden = ? WHERE id = ? AND app_id = ?`)
        .bind(body.hidden ? 1 : 0, String(body.noteId || ""), appId)
        .run();
      return json({ ok: true }, 200, corsOrigin);
    }

    if (sub === "/teacher/export" && method === "GET") {
      const res = await env.DB.prepare(
        `SELECT t.passage_id, COALESCE(wa.handle, pa.display_name, u.name, '') AS author, t.body, t.hidden,
                (SELECT COUNT(*) FROM wall_votes v WHERE v.translation_id = t.id) AS votes,
                CASE WHEN f.translation_id = t.id THEN 1 ELSE 0 END AS is_final
         FROM wall_translations t
         JOIN users u ON u.id = t.user_id
         LEFT JOIN password_accounts pa ON pa.user_id = t.user_id
         LEFT JOIN wendie_accounts wa ON wa.user_id = t.user_id
         LEFT JOIN wall_finals f ON f.app_id = t.app_id AND f.group_name = t.group_name AND f.passage_id = t.passage_id
         WHERE t.app_id = ? AND t.group_name = ?
         ORDER BY t.passage_id, votes DESC`
      )
        .bind(appId, group)
        .all<{ passage_id: string; author: string; body: string; hidden: number; votes: number; is_final: number }>();
      const order = app.order;
      const rows = (res.results || []).sort((a, b) => order.indexOf(a.passage_id) - order.indexOf(b.passage_id));
      const cell = (s: unknown) => `"${String(s).replace(/"/g, '""')}"`;
      const lines = [["句子", "作者", "譯文", "票數", "班級定本", "已隱藏"].map(cell).join(",")];
      for (const r of rows) {
        const p = app.passages[r.passage_id] as { original?: string } | undefined;
        lines.push(
          [p?.original || r.passage_id, r.author, r.body, r.votes, r.is_final ? "是" : "", r.hidden ? "是" : ""]
            .map(cell)
            .join(",")
        );
      }
      const headers = new Headers({
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="wall-${appId}.csv"`,
      });
      if (corsOrigin) {
        headers.set("Access-Control-Allow-Origin", corsOrigin);
        headers.set("Access-Control-Allow-Credentials", "true");
        headers.set("Vary", "Origin");
      }
      return new Response("\ufeff" + lines.join("\n"), { status: 200, headers });
    }
  }

  return json({ ok: false, error: "not_found" }, 404, corsOrigin);
}

/** 進入定本階段時，沒有老師指定的句子由最高票（同票取先交者）當班級定本 */
async function autoPickFinals(env: Env, appId: string, group: string, order: string[], now: number): Promise<void> {
  for (const pid of order) {
    const has = await env.DB.prepare(
      `SELECT 1 FROM wall_finals WHERE app_id = ? AND group_name = ? AND passage_id = ?`
    )
      .bind(appId, group, pid)
      .first();
    if (has) continue;
    const top = await env.DB.prepare(
      `SELECT t.id, (SELECT COUNT(*) FROM wall_votes v WHERE v.translation_id = t.id) AS n
       FROM wall_translations t
       WHERE t.app_id = ? AND t.group_name = ? AND t.passage_id = ? AND t.hidden = 0
       ORDER BY n DESC, t.created_at ASC LIMIT 1`
    )
      .bind(appId, group, pid)
      .first<{ id: string; n: number }>();
    if (!top) continue;
    await env.DB.prepare(
      `INSERT INTO wall_finals (app_id, group_name, passage_id, translation_id, chosen_by, created_at)
       VALUES (?, ?, ?, ?, 'vote', ?)`
    )
      .bind(appId, group, pid, top.id, now)
      .run();
  }
}
