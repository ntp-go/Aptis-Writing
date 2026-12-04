export interface GradeBatchItemInput {
  id: string;
  taskType: "p1" | "p2" | "p3" | "p4-friend" | "p4-manager";
  question: string;
  expected: string;
  userAnswer: string;
  wordMin: number;
  wordMax: number;
}

export interface GeminiGradeItemResult {
  id: string;
  status: "exact" | "accepted" | "warning" | "wrong";
  passed: boolean;
  score: number;
  feedback: string;
  suggestion: string;
}

export interface GradeApiOutcome {
  ok: boolean;
  httpStatus: number;
  model: string;
  results?: GeminiGradeItemResult[];
  fallback?: boolean;
  reason?: "MISSING_API_KEY" | "RATE_LIMIT" | "UPSTREAM_ERROR" | "BAD_REQUEST";
  message?: string;
}

const SYSTEM_PROMPT = `You are a strict yet fair APTIS ESOL B1 Writing examiner grading learner answers against APTIS B1 standards.
Evaluate each item independently and classify it into exactly ONE of four statuses:

1. "exact" (passed: true, score: 100):
   - Matches the reference answer (ignoring minor extra whitespace).

2. "accepted" (passed: true, score: 95-100):
   - Different wording/paraphrasing or synonyms that preserve equivalent, natural meaning and directly answer the prompt/question.
   - Examples of acceptable synonyms/variations: enjoy <-> like/love; often <-> usually/normally; play video games <-> play games; meet my friend <-> meet my friends (when context fits); colour <-> color; cinema <-> theater; motorbike <-> electric motorbike; I am well <-> I am fine/good/great; or valid personal details (e.g., Hanoi, Da Lat, football, chicken, red) directly answering the question.
   - MUST be grammatically sound, MUST have full Subject + Verb (especially Part 1: sentence fragments like "Vietnamese." or "In Da Lat." are STRICTLY FORBIDDEN -> mark "wrong"), and MUST stay within [wordMin, wordMax] words (Part 1: 2-10 words).
   - For "p4-manager" (formal email): must keep polite tone and 0 contractions (using contractions like "I'm", "don't" -> "warning").
   - Set "suggestion" to "" (empty string).

3. "warning" (passed: false, score: 60-89):
   - On-topic and understandable meaning with acceptable sentence structure, BUT contains minor surface errors such as:
     + Small spelling typo (e.g. "coffe" instead of "coffee", "frend" instead of "friend")
     + Missing ending period ".", minor capitalization error, space before punctuation ("Hanoi ."), or slight singular/plural/article slip
     + Accidental contraction in formal "p4-manager" email, or slightly missing 1 minor secondary greeting detail.
   - Explain the exact word/punctuation error concisely in Vietnamese (<= 1 sentence) and provide the corrected sentence in "suggestion".

4. "wrong" (passed: false, score: 0-55):
   - Off-topic, fails to answer what the question asks, major grammar errors, sentence fragment without Subject + Verb (Part 1), or fails the required word count limit (< wordMin or > wordMax).
   - Explain the mistake concisely in Vietnamese (<= 1 sentence) and provide a brief valid model/correction in "suggestion".

CRITICAL OUTPUT RULES:
- Return ONLY valid JSON matching: { "results": [ { "id", "status", "passed", "score", "feedback", "suggestion" } ] }.
- Include ONE result for every input item preserving its exact "id".
- "feedback": maximum 1 short, clear sentence in Vietnamese stating why it was accepted or pointing out the exact typo/error.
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

function sanitizeResult(
  raw: Partial<GeminiGradeItemResult>,
  fallbackId: string
): GeminiGradeItemResult {
  const validStatuses = new Set(["exact", "accepted", "warning", "wrong"]);
  const status = validStatuses.has(String(raw.status))
    ? (raw.status as GeminiGradeItemResult["status"])
    : "wrong";
  const passed = status === "exact" || status === "accepted";
  let score = Number(raw.score);
  if (!Number.isFinite(score)) {
    score = status === "exact" ? 100 : status === "accepted" ? 98 : status === "warning" ? 75 : 30;
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  if (passed && score < 95) score = status === "exact" ? 100 : 95;
  if (!passed && score >= 95) score = status === "warning" ? 85 : 50;

  const feedback =
    typeof raw.feedback === "string" && raw.feedback.trim()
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
    : typeof raw.suggestion === "string"
    ? raw.suggestion.trim()
    : "";

  return {
    id: String(raw.id || fallbackId),
    status,
    passed,
    score,
    feedback,
    suggestion,
  };
}

function parseJsonResponse(text: string): { results?: Partial<GeminiGradeItemResult>[] } {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned) as { results?: Partial<GeminiGradeItemResult>[] };
}

export function getRuntimeEnv(): Record<string, string | undefined> {
  const g = globalThis as { process?: { env?: Record<string, string | undefined> } };
  return g.process?.env ?? {};
}

export async function gradeItemsWithGemini(
  items: GradeBatchItemInput[],
  envOverride?: Record<string, string | undefined>
): Promise<GradeApiOutcome> {
  const env = { ...getRuntimeEnv(), ...(envOverride || {}) };
  const apiKey = (env.GEMINI_API_KEY || "").trim();
  const model = (env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim() || "gemini-3.5-flash-lite";

  if (!Array.isArray(items) || items.length === 0) {
    return {
      ok: false,
      httpStatus: 400,
      model,
      fallback: false,
      reason: "BAD_REQUEST",
      message: "Danh sách câu cần chấm bị trống.",
    };
  }

  if (items.length > 20) {
    return {
      ok: false,
      httpStatus: 400,
      model,
      fallback: false,
      reason: "BAD_REQUEST",
      message: "Mỗi batch tối đa 20 câu.",
    };
  }

  if (!apiKey) {
    return {
      ok: false,
      httpStatus: 503,
      model,
      fallback: true,
      reason: "MISSING_API_KEY",
      message: "Chưa cấu hình GEMINI_API_KEY ở backend. Đã chuyển sang bộ chấm đồng nghĩa local.",
    };
  }

  const sanitizedItems = items.map((it) => {
    const userAnswer = String(it.userAnswer || "").slice(0, 2500);
    const actualWords = userAnswer.trim() ? userAnswer.trim().split(/\s+/).length : 0;
    return {
      id: String(it.id),
      taskType: it.taskType,
      question: String(it.question || "").slice(0, 1000),
      referenceAnswer: String(it.expected || "").slice(0, 2500),
      learnerAnswer: userAnswer,
      actualWordCount: actualWords,
      wordLimit: { min: Number(it.wordMin) || 2, max: Number(it.wordMax) || 10 },
    };
  });

  const userPrompt = `Grade these ${sanitizedItems.length} APTIS ESOL B1 Writing answer(s). Compare each "learnerAnswer" semantically and grammatically against "question", "referenceAnswer", "taskType", and "wordLimit" (actualWordCount is provided for accuracy):\n${JSON.stringify(sanitizedItems)}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 16000);

    let resp: Response;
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

    if (resp.status === 429) {
      return {
        ok: false,
        httpStatus: 429,
        model,
        fallback: true,
        reason: "RATE_LIMIT",
        message: "Gemini API tạm hết hạn mức lượt gọi (429). Đã chuyển sang bộ chấm đồng nghĩa local.",
      };
    }

    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      return {
        ok: false,
        httpStatus: 502,
        model,
        fallback: true,
        reason: "UPSTREAM_ERROR",
        message: `Gemini API lỗi (${resp.status})${errText ? ": " + errText.slice(0, 120) : ""}. Đã dùng bộ chấm local.`,
      };
    }

    const payload = (await resp.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text || "";
    if (!rawText) {
      return {
        ok: false,
        httpStatus: 502,
        model,
        fallback: true,
        reason: "UPSTREAM_ERROR",
        message: "Gemini không trả về nội dung JSON hợp lệ. Đã dùng bộ chấm local.",
      };
    }

    const parsed = parseJsonResponse(rawText);
    const returnedList = Array.isArray(parsed.results) ? parsed.results : [];
    const byId = new Map<string, Partial<GeminiGradeItemResult>>();
    for (const r of returnedList) {
      if (r && r.id) byId.set(String(r.id), r);
    }

    // Ensure every input item has a result (matching by id, or index fallback if count matches)
    const results: GeminiGradeItemResult[] = sanitizedItems.map((it, idx) => {
      const hit = byId.get(it.id) || (returnedList.length === sanitizedItems.length ? returnedList[idx] : undefined);
      if (!hit) {
        return {
          id: it.id,
          status: "warning",
          passed: false,
          score: 70,
          feedback: "AI không trả về mục này, hệ thống giữ mức kiểm tra an toàn.",
          suggestion: it.referenceAnswer,
        };
      }
      return sanitizeResult(hit, it.id);
    });

    return {
      ok: true,
      httpStatus: 200,
      model,
      results,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    return {
      ok: false,
      httpStatus: 502,
      model,
      fallback: true,
      reason: "UPSTREAM_ERROR",
      message: `Không kết nối được Gemini API (${msg}). Đã chuyển sang bộ chấm đồng nghĩa local.`,
    };
  }
}
