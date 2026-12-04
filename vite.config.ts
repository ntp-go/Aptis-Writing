import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

interface IncomingStreamLike {
  method?: string;
  setEncoding?: (encoding: string) => void;
  on?: (event: string, listener: (chunk?: unknown) => void) => void;
}

function localApiGradePlugin(env: Record<string, string>): Plugin {
  return {
    name: "local-api-grade",
    configureServer(server) {
      server.middlewares.use("/api/grade", (rawReq, res, next) => {
        const req = rawReq as unknown as IncomingStreamLike;
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(
            JSON.stringify({
              ok: false,
              error: "METHOD_NOT_ALLOWED",
              message: "Method Not Allowed. Use POST.",
            })
          );
          return;
        }

        const chunks: string[] = [];
        req.setEncoding?.("utf8");
        req.on?.("data", (chunk) => {
          if (typeof chunk === "string") chunks.push(chunk);
        });
        req.on?.("end", async () => {
          try {
            const parsed = JSON.parse(chunks.join("") || "{}") as { items?: unknown[] };
            const items = Array.isArray(parsed.items) ? parsed.items : [];

            const mod = (await server.ssrLoadModule("/api/_gemini.ts")) as {
              gradeItemsWithGemini: (
                items: unknown[],
                envOverride?: Record<string, string | undefined>
              ) => Promise<{
                ok: boolean;
                httpStatus: number;
                model: string;
                results?: unknown[];
                fallback?: boolean;
                reason?: string;
                message?: string;
              }>;
            };

            const outcome = await mod.gradeItemsWithGemini(items, env);
            res.statusCode = outcome.httpStatus;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(
              JSON.stringify(
                outcome.ok
                  ? {
                      ok: true,
                      model: outcome.model,
                      results: outcome.results || [],
                    }
                  : {
                      ok: false,
                      error: outcome.reason || "UPSTREAM_ERROR",
                      reason: outcome.reason || "UPSTREAM_ERROR",
                      fallback: Boolean(outcome.fallback),
                      model: outcome.model,
                      message:
                        outcome.message ||
                        "Không thể chấm bằng AI, chuyển sang local.",
                      results: [],
                    }
              )
            );
          } catch {
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(
              JSON.stringify({
                ok: false,
                error: "INVALID_JSON",
                fallback: true,
                message: "Payload JSON không hợp lệ.",
                results: [],
              })
            );
          }
        });
        req.on?.("error", () => next());
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
    plugins: [react(), localApiGradePlugin(env)],
    server: {
      port: 5173,
      open: false,
    },
  };
});
