const SYSTEM_PROMPT = `You are a strict yet fair APTIS ESOL B1 Writing examiner grading learner answers against APTIS B1 standards.
Evaluate each item independently and classify it into exactly ONE of four statuses:

1. "exact" (passed: true, score: 100):
   - Matches the reference answer (ignoring minor extra whitespace).

2. "accepted" (passed: true, score: 95-100):
   - Different wording/paraphrasing or synonyms that preserve equivalent, natural meaning and directly answer the prompt/question.
   - Examples of acceptable synonyms/variations: enjoy <-> like/love; often <-> usually/normally; play video games <-> play games; meet my friend <-> meet my friends (when context fits); colour <-> color; cinema <-> theater; motorbike <-> electric motorbike; I am well <-> I am fine/good/great; or valid personal details directly answering the question.
   - MUST stay within [wordMin, wordMax] words for that task:
     + "p1" (Part 1 short messages, 1-5 words): Only concise words or short phrases are needed (full Subject + Verb sentence is NOT required). Answers like "Hanoi", "Da Lat.", "Playing video games.", "Very well.", or "I live in Hanoi." MUST be graded "accepted" (or "exact") if accurate and 1-5 words. Do NOT penalize missing a verb or missing trailing period in "p1".
     + "p2" (20-30 words), "p3" (30-40 words), "p4-friend" (40-50 words), "p4-manager" (120-150 words): MUST be grammatically sound with complete sentences.
   - For "p4-manager" (formal email): must keep polite tone and 0 contractions (using contractions like "I'm", "don't" -> "warning").
   - Set "suggestion" to "" (empty string).

3. "warning" (passed: false, score: 60-89):
   - On-topic and understandable meaning with acceptable structure, BUT contains minor surface errors such as:
     + Small spelling typo (e.g. "coffe" instead of "coffee", "frend" instead of "friend")
     + Missing ending period ".", minor capitalization error (especially in Part 2/3/4), space before punctuation ("Hanoi ."), or slight singular/plural/article slip
     + Accidental contraction in formal "p4-manager" email, or missing 1 minor greeting detail.
   - Explain the exact word/punctuation error concisely in Vietnamese (<= 1 sentence) and provide the corrected sentence in "suggestion".

4. "wrong" (passed: false, score: 0-55):
   - Off-topic, fails to answer what the question asks, major grammar errors (or sentence fragment in Part 2/3/4 — note sentence fragments/phrases ARE allowed in Part 1), or fails the required word count limit (< wordMin or > wordMax).
   - Explain the mistake concisely in Vietnamese (<= 1 sentence) and provide a brief valid correction in "suggestion".

CRITICAL OUTPUT RULES:
- Return ONLY valid JSON matching: { "results": [ { "id", "status", "passed", "score", "feedback", "suggestion" } ] }.
- Include ONE result for every input item preserving its exact "id".
- "feedback": maximum 1 short sentence in Vietnamese stating why it was accepted or pointing out the exact typo/error.
- "suggestion": concise corrected sentence in English (empty string "" when status is "exact" or "accepted").`;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    results: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          id: { type: "STRING" },
          status: {
            type: "STRING",
            enum: ["exact", "accepted", "warning", "wrong"],
          },
          passed: { type: "BOOLEAN" },
          score: { type: "INTEGER" },
          feedback: { type: "STRING" },
          suggestion: { type: "STRING" },
        },
        required: ["id", "status", "passed", "score", "feedback", "suggestion"],
      },
    },
  },
  required: ["results"],
};

const VALID_STATUSES = new Set(["exact", "accepted", "warning", "wrong"]);

function sendJson(res, statusCode, payload) {
  try {
    if (!res) return;
    if (typeof res.setHeader === "function") {
      res.setHeader("Cache-Control", "no-store");
    }
    if (typeof res.status === "function") {
      const target = res.status(statusCode);
      if (target && typeof target.json === "function") {
        return target.json(payload);
      }
    }
    res.statusCode = statusCode;
    if (typeof res.setHeader === "function") {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
    }
    if (typeof res.end === "function") {
      res.end(JSON.stringify(payload));
    }
  } catch {
    if (res && !res.writableEnded && typeof res.end === "function") {
      res.statusCode = 500;
      res.end('{"error":true,"message":"Internal response error"}');
    }
  }
}

async function parseRequestBody(req) {
  const rawBody = req?.body;
  if (rawBody !== undefined && rawBody !== null) {
    if (typeof rawBody === "string") {
      return rawBody.trim() ? JSON.parse(rawBody) : {};
    }
    if (typeof Buffer !== "undefined" && Buffer.isBuffer(rawBody)) {
      const text = rawBody.toString("utf8").trim();
      return text ? JSON.parse(text) : {};
    }
    if (typeof rawBody === "object") {
      return rawBody;
    }
    return {};
  }

  if (req && typeof req[Symbol.asyncIterator] === "function") {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(
        typeof chunk === "string"
          ? chunk
          : Buffer.from(chunk).toString("utf8")
      );
    }
    const text = chunks.join("").trim();
    return text ? JSON.parse(text) : {};
  }

  return {};
}

function sanitizeResult(raw, fallbackId) {
  const status = VALID_STATUSES.has(String(raw?.status))
    ? raw.status
    : "wrong";
  const passed = status === "exact" || status === "accepted";

  let score = Number(raw?.score);
  if (!Number.isFinite(score)) {
    score =
      status === "exact"
        ? 100
        : status === "accepted"
        ? 98
        : status === "warning"
        ? 75
        : 30;
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  if (passed && score < 95) score = status === "exact" ? 100 : 95;
  if (!passed && score >= 95) score = status === "warning" ? 85 : 50;

  const feedback =
    typeof raw?.feedback === "string" && raw.feedback.trim()
      ? raw.feedback.trim()
      : status === "exact"
      ? "Khớp chuẩn văn mẫu."
      : status === "accepted"
      ? "Diễn đạt linh hoạt, đúng trọng tâm và ngữ pháp."
      : status === "warning"
      ? "Đúng ý nhưng cần sửa lỗi chính tả hoặc dấu câu nhẹ."
      : "Chưa đạt yêu cầu đề bài hoặc sai ngữ pháp/số từ.";

  const suggestion = passed
    ? ""
    : typeof raw?.suggestion === "string"
    ? raw.suggestion.trim()
    : "";

  return {
    id: String(raw?.id || fallbackId),
    status,
    passed,
    score,
    feedback,
    suggestion,
  };
}

function parseGeminiJson(text) {
  const cleaned = String(text || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

export default async function handler(req, res) {
  try {
    if (req?.method === "OPTIONS") {
      return sendJson(res, 200, { ok: true });
    }

    if (req?.method !== "POST") {
      return sendJson(res, 405, {
        error: true,
        ok: false,
        reason: "METHOD_NOT_ALLOWED",
        message: "Method Not Allowed. Use POST /api/grade.",
        results: [],
      });
    }

    let body;
    try {
      body = await parseRequestBody(req);
    } catch {
      return sendJson(res, 400, {
        error: true,
        ok: false,
        fallback: false,
        reason: "BAD_REQUEST",
        message: "Payload JSON không hợp lệ.",
        results: [],
      });
    }

    const items = Array.isArray(body?.items) ? body.items : [];
    const model =
      (process.env.GEMINI_MODEL || "gemini-2.5-flash-lite").trim() ||
      "gemini-2.5-flash-lite";
    const apiKey = (process.env.GEMINI_API_KEY || "").trim();

    if (items.length === 0) {
      return sendJson(res, 400, {
        error: true,
        ok: false,
        fallback: false,
        reason: "BAD_REQUEST",
        model,
        message: "Danh sách câu cần chấm bị trống.",
        results: [],
      });
    }

    if (items.length > 20) {
      return sendJson(res, 400, {
        error: true,
        ok: false,
        fallback: false,
        reason: "BAD_REQUEST",
        model,
        message: "Mỗi batch tối đa 20 câu.",
        results: [],
      });
    }

    if (!apiKey) {
      return sendJson(res, 500, {
        error: true,
        ok: false,
        fallback: true,
        reason: "MISSING_API_KEY",
        model,
        message:
          "Thiếu biến môi trường GEMINI_API_KEY trên server. Đã chuyển sang bộ chấm tại máy.",
        results: [],
      });
    }

    const sanitizedItems = items.map((it, idx) => {
      const userAnswer = String(it?.userAnswer || "").slice(0, 2500);
      const actualWords = userAnswer.trim()
        ? userAnswer.trim().split(/\s+/).length
        : 0;
      return {
        id: String(it?.id ?? idx),
        taskType: String(it?.taskType || "p1"),
        question: String(it?.question || "").slice(0, 1000),
        referenceAnswer: String(it?.expected || "").slice(0, 2500),
        learnerAnswer: userAnswer,
        actualWordCount: actualWords,
        wordLimit: {
          min: Number(it?.wordMin) || 1,
          max: Number(it?.wordMax) || 5,
        },
      };
    });

    const userPrompt = `Grade these ${sanitizedItems.length} APTIS ESOL B1 Writing answer(s). Compare each "learnerAnswer" semantically and grammatically against "question", "referenceAnswer", "taskType", and "wordLimit" (actualWordCount is provided for accuracy):\n${JSON.stringify(
      sanitizedItems
    )}`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8500);

    let resp;
    try {
      resp = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
            responseSchema: RESPONSE_SCHEMA,
          },
        }),
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      let googleMsg = "";
      try {
        const errJson = JSON.parse(errText);
        googleMsg = errJson?.error?.message || "";
      } catch {
        googleMsg = errText.slice(0, 160);
      }

      const status =
        resp.status === 429 ? 429 : resp.status >= 400 && resp.status < 500 ? 400 : 500;
      return sendJson(res, status, {
        error: true,
        ok: false,
        fallback: true,
        reason: resp.status === 429 ? "RATE_LIMIT" : "UPSTREAM_ERROR",
        model,
        message: `Gemini API lỗi (${resp.status})${
          googleMsg ? `: ${googleMsg}` : ""
        }`,
        results: [],
      });
    }

    const payload = await resp.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    if (!rawText) {
      return sendJson(res, 500, {
        error: true,
        ok: false,
        fallback: true,
        reason: "UPSTREAM_ERROR",
        model,
        message: "Gemini không trả về nội dung JSON hợp lệ.",
        results: [],
      });
    }

    const parsed = parseGeminiJson(rawText);
    const returnedList = Array.isArray(parsed?.results) ? parsed.results : [];
    const byId = new Map();
    for (const r of returnedList) {
      if (r && r.id !== undefined) {
        byId.set(String(r.id), r);
      }
    }

    const results = sanitizedItems.map((it, idx) => {
      const hit =
        byId.get(it.id) ||
        (returnedList.length === sanitizedItems.length
          ? returnedList[idx]
          : undefined);

      if (!hit) {
        return {
          id: it.id,
          status: "warning",
          passed: false,
          score: 70,
          feedback:
            "AI không trả về kết quả mục này, hệ thống giữ mức kiểm tra an toàn.",
          suggestion: it.referenceAnswer,
        };
      }
      return sanitizeResult(hit, it.id);
    });

    return sendJson(res, 200, {
      error: false,
      ok: true,
      model,
      results,
    });
  } catch (err) {
    console.error("[api/grade] Error:", err);
    const message =
      err && typeof err === "object" && "message" in err && err.message
        ? String(err.message)
        : "Lỗi server nội bộ khi chấm bài.";
    return sendJson(res, 500, {
      error: true,
      ok: false,
      fallback: true,
      reason: "UPSTREAM_ERROR",
      message,
      results: [],
    });
  }
}
