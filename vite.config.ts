import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

interface IncomingStreamLike {
  method?: string;
  body?: unknown;
  setEncoding?: (encoding: string) => void;
  on?: (event: string, listener: (chunk?: unknown) => void) => void;
}

function localApiGradePlugin(env: Record<string, string>): Plugin {
  return {
    name: "local-api-grade",
    configureServer(server) {
      // Inject .env / .env.local keys into runtime env if not already set in shell
      const procEnv = (
        globalThis as { process?: { env?: Record<string, string | undefined> } }
      ).process?.env;
      if (procEnv) {
        if (env.GEMINI_API_KEY !== undefined && procEnv.GEMINI_API_KEY === undefined) {
          procEnv.GEMINI_API_KEY = env.GEMINI_API_KEY;
        }
        if (env.GEMINI_MODEL !== undefined && procEnv.GEMINI_MODEL === undefined) {
          procEnv.GEMINI_MODEL = env.GEMINI_MODEL;
        }
      }

      server.middlewares.use("/api/grade", (rawReq, res, next) => {
        const req = rawReq as unknown as IncomingStreamLike;
        const method = req.method || "GET";

        if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
          void (async () => {
            try {
              const mod = (await server.ssrLoadModule("/api/grade.js")) as {
                default: (r: unknown, s: unknown) => Promise<void>;
              };
              await mod.default(req, res);
            } catch {
              next();
            }
          })();
          return;
        }

        const chunks: string[] = [];
        req.setEncoding?.("utf8");
        req.on?.("data", (chunk) => {
          if (typeof chunk === "string") chunks.push(chunk);
        });
        req.on?.("end", async () => {
          try {
            req.body = chunks.join("");
            const mod = (await server.ssrLoadModule("/api/grade.js")) as {
              default: (r: unknown, s: unknown) => Promise<void>;
            };
            await mod.default(req, res);
          } catch (err) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(
              JSON.stringify({
                error: true,
                ok: false,
                fallback: true,
                message: err instanceof Error ? err.message : "Dev server error",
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
