import { gradeItemsWithGemini, type GradeBatchItemInput } from "./_gemini";

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  let body: { items?: GradeBatchItemInput[] } | null = null;
  try {
    body = (await request.json()) as { items?: GradeBatchItemInput[] };
  } catch {
    return jsonResponse(
      {
        error: "INVALID_JSON",
        fallback: true,
        message: "Payload JSON không hợp lệ.",
      },
      400
    );
  }

  const items = Array.isArray(body?.items) ? body.items : [];
  const outcome = await gradeItemsWithGemini(items);

  if (!outcome.ok) {
    return jsonResponse(
      {
        ok: false,
        error: outcome.reason || "UPSTREAM_ERROR",
        reason: outcome.reason || "UPSTREAM_ERROR",
        fallback: Boolean(outcome.fallback),
        model: outcome.model,
        message: outcome.message || "Không thể chấm bằng AI, chuyển sang local.",
        results: [],
      },
      outcome.httpStatus
    );
  }

  return jsonResponse(
    {
      ok: true,
      model: outcome.model,
      results: outcome.results || [],
    },
    200
  );
}

export async function GET(): Promise<Response> {
  return jsonResponse({ error: "Method Not Allowed. Use POST /api/grade." }, 405);
}
