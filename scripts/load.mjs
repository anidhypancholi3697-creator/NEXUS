// Local load test: real backend code, MOCK AI provider (no network, no cost). Run: npm run load
import { createServer } from "../server/index.mjs";
const token = "load-test-token-1234567890";
const mock = async () => new Response(JSON.stringify({ content: [{ type: "text", text: "ok" }] }));
const server = createServer({ APP_ACCESS_TOKEN: token, ANTHROPIC_API_KEY: "x", RATE_LIMIT_PER_MINUTE: "1000000" }, mock);
await new Promise(r => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/api/chat`;
const total = 1000, concurrency = 50, times = [];
let next = 0, errors = 0;
const start = performance.now();
await Promise.all(Array.from({ length: concurrency }, async () => {
  while (next < total) {
    const id = next++, t = performance.now();
    const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ provider: "claude", requestId: String(id), messages: [{ role: "user", content: "नमस्ते ".repeat(200) }] }) });
    await res.text();
    if (!res.ok) errors++;
    times.push(performance.now() - t);
  }
}));
const seconds = (performance.now() - start) / 1000;
times.sort((a, b) => a - b);
const p = q => times[Math.ceil(q * times.length) - 1].toFixed(1);
console.log(`requests=${total} concurrency=${concurrency} errors=${errors} throughput=${(total / seconds).toFixed(0)}/s avg=${(times.reduce((a, b) => a + b) / total).toFixed(1)}ms p50=${p(0.5)}ms p95=${p(0.95)}ms p99=${p(0.99)}ms rss=${(process.memoryUsage().rss / 1e6).toFixed(0)}MB`);
server.close();
