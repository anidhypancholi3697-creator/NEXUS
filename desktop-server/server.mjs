import http from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHub, fail } from "./hub.mjs";
import { handleMcp } from "./mcp.mjs";

const here = f => fileURLToPath(new URL(f, import.meta.url));

export function createHubServer({ ownerToken, file, allowedHosts = [] }) {
  const hub = createHub({ ownerToken, file });
  const hosts = ["localhost", "127.0.0.1", ...allowedHosts];
  const origins = ["https://localhost", "capacitor://localhost"];
  return http.createServer(async (req, res) => {
    const send = (status, data, type = "application/json") => { res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" }); res.end(type === "application/json" ? JSON.stringify(data) : data); };
    try {
      const host = (req.headers.host || "").replace(/:\d+$/, "");
      if (!hosts.includes(host)) throw fail("Host allowed nahi.", 403); // blocks DNS rebinding
      const origin = req.headers.origin;
      if (origin && origins.includes(origin)) { res.setHeader("access-control-allow-origin", origin); res.setHeader("access-control-allow-headers", "authorization, content-type"); }
      else if (origin && new URL(origin).host !== req.headers.host) throw fail("Origin allowed nahi.", 403);
      if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
      if (req.method === "GET" && req.url === "/") return send(200, readFileSync(here("./dashboard.html")), "text/html; charset=utf-8");
      if (req.method === "GET" && req.url === "/connector/bridge.mjs") {
        res.setHeader("content-disposition", "attachment; filename=bridge.mjs");
        return send(200, readFileSync(here("../connector/bridge.mjs")), "text/javascript");
      }
      if (req.method !== "POST" || !["/api", "/mcp", "/pair"].includes(req.url)) throw fail("Not found", 404);
      const chunks = [];
      let size = 0;
      for await (const c of req) { if ((size += c.length) > 100000) throw fail("Too large", 413); chunks.push(c); }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw fail("Invalid JSON"); }
      if (req.url === "/pair") return send(200, hub.pair(body ?? {}));
      const token = (req.headers.authorization || "").replace(/^Bearer /, "");
      if (req.url === "/api") return send(200, hub.run(token, body?.action, body ?? {}));
      hub.auth(token);
      const reply = handleMcp(hub, token, body);
      if (!reply) { res.writeHead(202); return res.end(); }
      return send(200, reply);
    } catch (e) { send(e.http || 500, { error: { code: "account", message: e.http ? e.message : "Hub error" } }); }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  let ownerToken = process.env.HUB_TOKEN;
  const tokenFile = here("./owner-token.txt");
  if (!ownerToken) try { ownerToken = readFileSync(tokenFile, "utf8").trim(); }
  catch { ownerToken = randomBytes(24).toString("hex"); writeFileSync(tokenFile, ownerToken, { mode: 0o600 }); }
  const port = Number(process.env.HUB_PORT || 8790);
  createHubServer({ ownerToken, file: here("./hub-data.json"), allowedHosts: (process.env.HUB_ALLOWED_HOSTS || "").split(",").filter(Boolean) })
    .listen(port, "127.0.0.1", () => console.log(`Hub: http://localhost:${port}\nOwner token: desktop-server/owner-token.txt`));
}
