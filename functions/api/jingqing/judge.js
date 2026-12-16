/**
 * 荊卿十年：句子翻譯評閱（Cloudflare Pages Function）
 * 呼叫 DeepSeek，只回「通過」或「不通過」：整句順序正確，關鍵詞譯出或譯成接近合理的意思，就通過。
 * Pages 未設定 DEEPSEEK_API_KEY 時，交給 workers/enjoyread-quiz 的 /chat（同一套評閱標準）。
 */

const WORKER_BASE = "https://peachblossom-enjoyread-quiz.shirlyspeaking.workers.dev";

const SYSTEM_PROMPT =
  "你是文言文翻譯評閱員，評閱13到14歲學生把一句《史記》譯成白話。結果只分兩種：通過 (pass: true) 或不通過 (pass: false)，不要打分數。" +
  "通過要同時做到：一、整句順序和主客關係正確（誰對誰做了什麼、事情先後，都跟原文一致）；二、關鍵詞都譯出來，或譯成接近、合理的意思（同義改寫、口語說法都算）。" +
  "不必逐字對應參考譯文，少掉次要修飾也可以通過。" +
  "參考譯法只是其中一種合理理解：學生對字詞的解釋只要與參考譯法相近，或是課本、注本常見而說得通的另一種講法（例如「術」譯成劍術、本領或治國之術），都算譯對。" +
  "不通過：主客顛倒、順序錯亂、關鍵詞漏譯或譯錯、意思說反、離題，或整句仍是文言原文。" +
  "hint 用繁體中文。通過時 12 字以內肯定，不要寫出參考譯文。不通過時 20 字以內點出最關鍵的一個問題，不要寫出整句正確答案。" +
  '只回 JSON：{"pass":true,"hint":"..."}';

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

/** 舊版評閱只回分數。60 分以上，或評語已說意思差不多，都算通過。 */
function fromLegacy(data) {
  const reply = clipChars(data.reply || data.hint || "", 36);
  const score = Number(data.score);
  const saidClose = /意思差不多|大致正確|意思對/.test(reply);
  const pass = data.pass === true || data.ok === true || saidClose || (Number.isFinite(score) && score >= 45);
  const failHint = reply.replace(/原文是[^。]{0,40}。?/g, "").replace(/[，,]\s*$/, "").trim();
  const hint = pass
    ? data.ok === true && reply
      ? reply
      : "意思差不多，這句通過。"
    : failHint || "意思還不對，再看這句在說什麼。";
  return {
    ok: true,
    pass,
    verdict: pass ? "通過" : "不通過",
    hint: clipChars(hint, 28),
  };
}

async function callDeepSeek(env, userContent) {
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
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
      temperature: 0.1,
      max_tokens: 80,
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

async function judgeViaChat(payload) {
  const res = await fetch(`${WORKER_BASE}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      articleTitle: "《史記・刺客列傳》翻譯評閱",
      articleContent: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userContentOf(payload) + "\n請依上面的評閱標準判定，只回 JSON。" }],
    }),
  });
  if (!res.ok) throw new Error(`chat_${res.status}`);
  const d = await res.json();
  const parsed = extractJson(d.answer || "");
  if (typeof parsed.pass !== "boolean") throw new Error("chat_bad_json");
  return parsed;
}

async function forwardToWorker(payload) {
  try {
    const parsed = await judgeViaChat(payload);
    return json({ ...verdictOf(parsed), provider: "deepseek-worker-chat" });
  } catch {
    /* 交回舊的分數接口 */
  }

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
  return json({ ...fromLegacy(fd), provider: "deepseek-worker-rushi" });
}

function userContentOf({ original, reference, answer }) {
  return `原文：${original}\n參考譯法（僅供對照意思，勿要求逐字相同、勿複述）：${reference || "（無）"}\n學生譯文：${answer}`;
}

function verdictOf(parsed) {
  const pass = parsed.pass === true;
  const hint = clipChars(typeof parsed.hint === "string" ? parsed.hint : "", 28);
  return {
    ok: true,
    pass,
    verdict: pass ? "通過" : "不通過",
    hint: hint || (pass ? "順序和關鍵詞都對，通過。" : "順序或關鍵詞還不對，再看一次。"),
  };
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
  const answer = clipPlain(body.answer, 200);
  if (!original || !answer) return json({ ok: false, error: "需要原文和翻譯內容" }, 400);

  if (!env.DEEPSEEK_API_KEY) {
    try {
      return await forwardToWorker({ original, reference, answer });
    } catch (e) {
      return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
    }
  }

  try {
    const raw = await callDeepSeek(env, userContentOf({ original, reference, answer }));
    return json({ ...verdictOf(extractJson(raw)), provider: "deepseek-pages" });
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
