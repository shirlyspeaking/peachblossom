/**
 * 「荊卿」漫畫填空翻譯評閱（Cloudflare Pages Function）
 * 呼叫 DeepSeek API，只回傳二元結果：「通過」或「不通過」（pass: true / false）與簡短提示。
 * 只要主要字詞意思出來、故事句子合理即可通過。
 * 若 Pages 專案未設定 DEEPSEEK_API_KEY，則轉打已部署的 workers/enjoyread-quiz。
 */

const WORKER_BASE = "https://peachblossom-enjoyread-quiz.shirlyspeaking.workers.dev";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

function clipPlain(value, max) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function clipChars(text, max) {
  const cleaned = String(text || "")
    .replace(/^["「『""]+/, "")
    .replace(/["」』""]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(cleaned).slice(0, max).join("");
}

function extractChatCompletionText(data) {
  const msg = data?.choices?.[0]?.message;
  if (!msg || typeof msg !== "object") return "";
  const c = msg.content;
  if (typeof c === "string") return c.trim();
  if (Array.isArray(c)) {
    return c
      .map((p) => (typeof p === "string" ? p : p && typeof p.text === "string" ? p.text : ""))
      .join("")
      .trim();
  }
  return "";
}

function extractJson(text) {
  const match = String(text || "").match(/\{[\s\S]*\}/);
  if (!match) return {};
  try {
    return JSON.parse(match[0]);
  } catch {
    return {};
  }
}

async function callDeepSeek(env, systemPrompt, userContent) {
  const baseUrl = (env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/$/, "");
  const model = env.DEEPSEEK_MODEL || "deepseek-chat";
  const res = await fetch(`${baseUrl}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
      temperature: 0.15,
      max_tokens: 120,
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`DeepSeek HTTP ${res.status}: ${t.slice(0, 300)}`);
  }
  const data = await res.json();
  const text = extractChatCompletionText(data);
  if (!text) throw new Error("DeepSeek 回傳為空");
  return text;
}

async function forwardToWorker(payload) {
  const first = await fetch(`${WORKER_BASE}/jing-qing/judge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (first.ok) {
    const d = await first.json();
    const pass = !!d.pass;
    return json({
      ok: true,
      pass,
      verdict: pass ? "通過" : "不通過",
      hint: clipChars(d.hint || d.reply || "", 28),
      provider: "deepseek-worker",
    });
  }

  // 若 workers/enjoyread-quiz 尚未重部署 /jing-qing/judge，自動改打已上線的 /rushi/judge
  const fallback = await fetch(`${WORKER_BASE}/rushi/judge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      original: payload.original,
      reference: payload.reference,
      answer: payload.answer,
    }),
  });
  if (!fallback.ok) {
    const t = await fallback.text();
    return json({ ok: false, error: `upstream_${fallback.status}: ${t.slice(0, 120)}` }, 502);
  }
  const fd = await fallback.json();
  const reply = String(fd.reply || "");
  const score = Number(fd.score);
  const pass = Boolean(
    fd.pass === true ||
      fd.ok ||
      /意思差不多|大致正確|意思對/.test(reply) ||
      (Number.isFinite(score) && score >= 45)
  );
  return json({
    ok: true,
    pass,
    verdict: pass ? "通過" : "不通過",
    hint: clipChars(
      pass && !fd.ok ? "意思差不多，這句通過。" : reply || (pass ? "意思差不多，這句通過。" : "意思還不對，再看這句在說什麼。"),
      28
    ),
    provider: "deepseek-worker-rushi",
  });
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON" }, 400);
  }

  const original = clipPlain(body.original, 100);
  const reference = clipPlain(body.reference, 140);
  const keypoints = clipPlain(body.keypoints, 80);
  const comicSetup = clipPlain(body.comicSetup, 140);
  const answer = clipPlain(body.answer, 200);

  if (!original || !answer) {
    return json({ ok: false, error: "需要原文和翻譯內容" }, 400);
  }

  if (!env.DEEPSEEK_API_KEY) {
    try {
      return await forwardToWorker({ original, reference, keypoints, comicSetup, answer });
    } catch (e) {
      return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
    }
  }

  const systemPrompt =
    "你是中學生《史記》漫畫填空的評閱老師。學生先找到對應原文，再把白話翻譯填進漫畫對話或旁白框。" +
    "判定只分「通過」(pass: true) 與「不通過」(pass: false)。" +
    "通過：整句意思跟原文差不多對，讀的人能懂這句在說什麼。換句話說、少掉次要修飾、口語或角色口吻，都算通過。不要求每個字詞都出現。" +
    "不通過：意思明顯不對、說反了、離題，或整句仍是文言原文。" +
    "hint 用繁體中文：通過時 12 字以內肯定（不要貼出標準譯文）；不通過時 20 字以內點出一個最關鍵的偏差，嚴禁寫出整句正確答案。" +
    '只回傳 JSON：{"pass":true,"hint":"..."}';

  const userContent =
    `漫畫情境：${comicSetup || "（史記刺客列傳）"}\n` +
    `原文：${original}\n` +
    `主要字詞要點：${keypoints || "（依原文核心詞義）"}\n` +
    `參考譯法（僅供參考，勿要求逐字相同、勿複述）：${reference}\n` +
    `學生填入漫畫的翻譯：${answer}`;

  try {
    const raw = await callDeepSeek(env, systemPrompt, userContent);
    const parsed = extractJson(raw);
    const pass = Boolean(parsed.pass);
    const hint = clipChars(
      typeof parsed.hint === "string" ? parsed.hint : "",
      28
    );
    return json({
      ok: true,
      pass,
      verdict: pass ? "通過" : "不通過",
      hint: hint || (pass ? "主要意思到位，放進漫畫很貼切！" : "還有關鍵字詞沒翻出來，再看一次原文。"),
      provider: "deepseek-pages",
    });
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
