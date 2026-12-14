/**
 * 「摸魚」俱樂部 AI 出題（Pages Function）。
 * 與 workers/enjoyread-quiz 的題型一致：主題 → 接句 → 詞語。
 * 需要在 Cloudflare Pages 專案設定環境變數 DEEPSEEK_API_KEY。
 */

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function extractChatCompletionText(data) {
  const msg = data?.choices?.[0]?.message;
  if (!msg || typeof msg !== "object") return "";
  const c = msg.content;
  if (typeof c === "string") return c.trim();
  if (Array.isArray(c)) {
    return c
      .map((p) => {
        if (typeof p === "string") return p;
        if (p && typeof p === "object" && typeof p.text === "string") return p.text;
        return "";
      })
      .join("")
      .trim();
  }
  return "";
}

function extractJson(text) {
  const match = String(text || "").match(/\{[\s\S]*\}/);
  if (!match) return { summary: "", questions: [] };
  try {
    return JSON.parse(match[0]);
  } catch {
    return { summary: "", questions: [] };
  }
}

function normalizeQuestion(q) {
  if (!q || typeof q.question !== "string") return null;
  let options = Array.isArray(q.options) ? q.options.map((o) => String(o || "").trim()) : [];
  while (options.length < 4) options.push(`選項 ${options.length + 1}`);
  options = options.slice(0, 4);
  let correctIndex = Number(q.correctIndex);
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) correctIndex = 0;
  const explanation = typeof q.explanation === "string" ? q.explanation.trim() : "";
  return { question: q.question.trim(), options, correctIndex, explanation };
}

function normalizeQuizPayload(parsed, fallbackSummary) {
  const summary =
    typeof parsed.summary === "string" && parsed.summary.trim()
      ? parsed.summary.trim()
      : String(fallbackSummary || "").trim();
  let questions = Array.isArray(parsed.questions) ? parsed.questions : [];
  questions = questions.map(normalizeQuestion).filter(Boolean);
  if (questions.length < 3) {
    return { summary, questions: [], error: "模型回傳題目不足 3 題，請按「重新出題」再試。" };
  }
  return { summary, questions: questions.slice(0, 3) };
}

async function chatDeepSeek(env, systemPrompt, userContent, regenerate) {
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
        { role: "user", content: `材料內容：\n${userContent}` },
      ],
      temperature: regenerate ? 0.9 : 0.55,
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`DeepSeek HTTP ${res.status}: ${t.slice(0, 500)}`);
  }
  const data = await res.json();
  const text = extractChatCompletionText(data);
  if (!text) throw new Error("DeepSeek 回傳為空");
  return text;
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch (_) {
    return json({ error: "Invalid JSON" }, 400);
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const summary = typeof body.summary === "string" ? body.summary.trim() : "";
  const regenerate = Boolean(body.regenerate);
  const generationId =
    typeof body.generationId === "string" ? body.generationId : String(Date.now());

  if (!summary && !title) {
    return json({ error: "需要提供 title 或 summary" }, 400);
  }

  if (!env.DEEPSEEK_API_KEY) {
    // Pages 未設金鑰時，轉打已部署的 Worker（同樣題型：主題／接句／詞語）
    const upstream = await fetch(
      "https://peachblossom-enjoyread-quiz.shirlyspeaking.workers.dev/",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, summary, regenerate, generationId }),
      }
    );
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  const content = [title ? `標題：${title}` : "", summary ? `摘要與要點：\n${summary}` : ""]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 8000);

  const systemPrompt = `你是一位中學教育專家。請根據以下材料（可能僅有新聞標題與短摘要）：
1. 撰寫一篇 400 字以內的精華短文，幫助中學生理解主題，用詞淺白；若資訊不足請合理推展，但不要捏造具體數據或引述。
2. 根據這篇精華短文出剛好 3 題選擇題，每題 4 個選項，標記正確答案索引（0-3），並提供簡短解析。
3. 三題題型必須依序固定為：
   - 第 1 題：整篇文章主題／主旨的選擇題（問這篇在說什麼、核心重點是什麼）。
   - 第 2 題：給前半句接後半句（題幹是文章內容的前半句＋「_____」，四個選項是可能的後半句；正確答案須符合精華短文事實）。
   - 第 3 題：詞語使用（挑出精華短文中的關鍵詞／成語／專有名詞，問意思或用法）。
4. ${
    regenerate
      ? `這是重新出題，批次代號：${generationId}。請重新設計題幹與選項，避免與常見模板重複，但仍維持上述三種題型順序。`
      : "首次出題請題目清楚、選項具辨析度。"
  }

請以 JSON 格式回傳，格式如下：
{
  "summary": "精華短文內容",
  "questions": [
    {
      "question": "題目",
      "options": ["A. 選項1", "B. 選項2", "C. 選項3", "D. 選項4"],
      "correctIndex": 0,
      "explanation": "解析說明"
    }
  ]
}

只回傳 JSON，不要其他文字。questions 必須恰好 3 筆，且依序對應主題、接句、詞語三題。`;

  try {
    const raw = await chatDeepSeek(env, systemPrompt, content, regenerate);
    const parsed = extractJson(raw);
    const normalized = normalizeQuizPayload(parsed, summary);
    return json({ ...normalized, provider: "deepseek-pages" });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return json({
      summary: summary.slice(0, 400) + (summary.length > 400 ? "…" : ""),
      questions: [],
      error: msg,
    });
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
