import http from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";
import { GeminiAdapter } from "./adapters/gemini.mjs";
import { OpenAIAdapter } from "./adapters/openai.mjs";
import { ClaudeAdapter } from "./adapters/claude.mjs";
import { ProviderError } from "./adapters/base.mjs";
import { can, createAuth } from "./auth.mjs";
import { embed } from "./embed.mjs";
import { runConnector } from "./connector.mjs";
import { createAutomations } from "./automations.mjs";

const NAMES = { gemini: "Gemini", chatgpt: "ChatGPT", claude: "Claude" };
const sha = s => createHash("sha256").update(s).digest();

export function createServer(env = process.env, fetchImpl = fetch) {
  const make = (Adapter, key, model) => Adapter({ apiKey: env[key], fetchImpl, ...(env[model] ? { model: env[model] } : {}) });
  const adapters = {
    gemini: make(GeminiAdapter, "GEMINI_API_KEY", "GEMINI_MODEL"),
    chatgpt: make(OpenAIAdapter, "OPENAI_API_KEY", "OPENAI_MODEL"),
    claude: make(ClaudeAdapter, "ANTHROPIC_API_KEY", "ANTHROPIC_MODEL")
  };
  const origins = (env.ALLOWED_ORIGINS || "https://localhost,capacitor://localhost,http://localhost:5173").split(",").map(s => s.trim());
  const seen = new Map(); // requestId -> time, blocks duplicate processing
  let windowStart = Date.now(), count = 0;

  const autos = createAutomations({ adapters, file: env.DATA_FILE, maxRunsPerDay: Number(env.MAX_RUNS_PER_DAY || 20) });
  const timer = setInterval(() => autos.tick(), 30000);
  timer.unref();

  const auth = createAuth({ setupToken: env.APP_ACCESS_TOKEN, file: env.AUTH_FILE });

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && origins.includes(origin)) {
      res.setHeader("access-control-allow-origin", origin);
      res.setHeader("access-control-allow-headers", "authorization, content-type");
      res.setHeader("vary", "Origin");
    }
    const send = (status, data) => { res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(data)); };
    const fail = (status, code, message) => send(status, { error: { code, message } });
    try {
      if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
      if (req.url === "/health") return send(200, { ok: true });

      if (req.method === "POST" && req.url.startsWith("/hook/")) {
        if (Date.now() - windowStart > 60000) { windowStart = Date.now(); count = 0; }
        if (++count > Number(env.RATE_LIMIT_PER_MINUTE || 60)) return fail(429, "rate_limit");
        const status = autos.hook(req.url.slice(6), req.headers["x-webhook-secret"] || "");
        return send(status, { status });
      }
      const secret = env.APP_ACCESS_TOKEN || "";
      if (secret.length < 16) return fail(503, "config_required", "Set APP_ACCESS_TOKEN (16+ characters).");
      if (Date.now() - windowStart > 60000) { windowStart = Date.now(); count = 0; }
      if (++count > Number(env.RATE_LIMIT_PER_MINUTE || 60)) return fail(429, "rate_limit");
      const given = (req.headers.authorization || "").replace(/^Bearer /, "");
      if (req.method === "POST" && req.url === "/api/auth") {
        let text = "";
        for await (const chunk of req) { text += chunk; if (text.length > 3000) return fail(413, "bad_request", "Request too large."); }
        let data;
        try { data = JSON.parse(text); } catch { return fail(400, "bad_request", "Invalid JSON."); }
        return send(200, await auth.action(data ?? {}, given));
      }
      // APP_ACCESS_TOKEN keeps full access (server owner); everyone else needs a session with the right role.
      if (!timingSafeEqual(sha(given), sha(secret))) {
        const user = auth.session(given);
        if (!user) return fail(401, "unauthorized");
        const need = req.url === "/api/providers" ? "view" : req.url === "/api/automations" ? "automation" : "ai";
        if (!can(user.role, need)) return fail(403, "account", "Aapke role ko iski permission nahi hai.");
      }

      if (req.method === "GET" && req.url === "/api/providers") {
        return send(200, { providers: Object.fromEntries(Object.entries(adapters).map(([id, a]) => [id, { configured: a.configured, model: a.model }])) });
      }
      if (req.url === "/api/automations") {
        if (req.method === "POST") {
          let text = "";
          for await (const chunk of req) { text += chunk; if (text.length > 50000) return fail(413, "bad_request", "Request too large."); }
          let data;
          try { data = JSON.parse(text); } catch { return fail(400, "bad_request", "Invalid JSON."); }
          await autos.action(data ?? {});
        }
        return send(200, autos.state());
      }
      if (req.method === "POST" && req.url === "/api/plugin") {
        let text = "";
        for await (const chunk of req) { text += chunk; if (text.length > 5000) return fail(413, "bad_request", "Request too large."); }
        let data;
        try { data = JSON.parse(text); } catch { return fail(400, "bad_request", "Invalid JSON."); }
        return send(200, await runConnector(data, env, fetchImpl));
      }
      if (req.method === "POST" && req.url === "/api/embed") {
        let text = "";
        for await (const chunk of req) { text += chunk; if (text.length > 200000) return fail(413, "bad_request", "Request too large."); }
        let data;
        try { data = JSON.parse(text); } catch { return fail(400, "bad_request", "Invalid JSON."); }
        return send(200, await embed(data, env, fetchImpl));
      }
      if (req.method !== "POST" || !["/api/test", "/api/chat"].includes(req.url)) return fail(404, "bad_request", "Unknown route.");

      let raw = "";
      for await (const chunk of req) { raw += chunk; if (raw.length > 200000) return fail(413, "bad_request", "Request too large."); }
      let body;
      try { body = JSON.parse(raw); } catch { return fail(400, "bad_request", "Invalid JSON."); }
      if (!body || !Object.hasOwn(adapters, body.provider)) return fail(400, "bad_request", "Unknown provider.");
      const adapter = adapters[body.provider];
      if (req.url === "/api/test") return send(200, await adapter.test(body.model));

      const { messages, requestId } = body;
      const valid = Array.isArray(messages) && messages.length > 0 && messages.length <= 50 &&
        messages.every(m => ["user", "assistant"].includes(m?.role) && typeof m.content === "string" && m.content);
      if (!valid || typeof requestId !== "string" || !requestId) return fail(400, "bad_request", "Invalid messages.");
      for (const [id, t] of seen) if (Date.now() - t > 600000) seen.delete(id);
      if (seen.has(requestId)) return fail(409, "duplicate");
      seen.set(requestId, Date.now());
      const system = `You are ${NAMES[body.provider]} inside AI Nexus, a shared workspace with a user and possibly other AI agents. Lines starting with [Name]: show who spoke. Reply only as yourself.`;
      try {
        return send(200, await adapter.chat(messages.map(({ role, content }) => ({ role, content })), body.model, system));
      } catch (e) { seen.delete(requestId); throw e; }
    } catch (e) {
      if (e.http) return fail(e.http, e.code === "account" ? "account" : "bad_request", e.message);
      if (e instanceof ProviderError) return fail(e.status, e.code);
      console.error("Server error:", e.name); // never log headers, bodies or keys
      return fail(500, "unavailable");
    }
  });
  server.on("close", () => clearInterval(timer));
  return server;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 8787);
  createServer().listen(port, () => console.log(`AI Nexus backend on :${port}`));
}
