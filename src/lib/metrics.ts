export type Call = { time: string; provider: string; project: string; model: string; ok: boolean; ms: number; code?: string; input?: number; output?: number };
export type Price = { input: number; output: number }; // USD per 1M tokens, entered by the user
export type Settings = { prices: Record<string, Price | undefined>; budget: number };

/** null = not measurable (no price set or provider gave no usage). Never guessed. */
export function costOf(c: Call, prices: Settings["prices"]): number | null {
  const p = prices[c.provider];
  return p && c.input !== undefined && c.output !== undefined ? (c.input * p.input + c.output * p.output) / 1e6 : null;
}

export function summarize(calls: Call[], prices: Settings["prices"]) {
  const ok = calls.filter(c => c.ok);
  const times = ok.map(c => c.ms).sort((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  const costs = ok.map(c => costOf(c, prices));
  const errors: Record<string, number> = {};
  calls.forEach(c => { if (!c.ok) errors[c.code ?? "unknown"] = (errors[c.code ?? "unknown"] ?? 0) + 1; });
  return {
    total: calls.length, ok: ok.length, failed: calls.length - ok.length,
    errorRate: calls.length ? (calls.length - ok.length) / calls.length : 0,
    avgMs: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null,
    medianMs: times.length ? (times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2) : null,
    input: ok.reduce((a, c) => a + (c.input ?? 0), 0), output: ok.reduce((a, c) => a + (c.output ?? 0), 0),
    noUsage: ok.filter(c => c.input === undefined).length,
    cost: costs.reduce<number>((a, c) => a + (c ?? 0), 0), unpriced: costs.filter(c => c === null).length,
    errors
  };
}

export function alerts(calls: Call[], s: Settings, now = new Date()): string[] {
  const out: string[] = [];
  const month = summarize(calls.filter(c => c.time.startsWith(now.toISOString().slice(0, 7))), s.prices);
  if (s.budget > 0 && month.cost >= s.budget * 0.8) out.push(`Budget: is mahine $${month.cost.toFixed(4)} / $${s.budget}`);
  const recent = calls.slice(0, 10);
  const failed = recent.filter(c => !c.ok).length;
  if (recent.length >= 5 && failed / recent.length >= 0.5) out.push(`High error rate: pichli ${recent.length} me ${failed} fail`);
  if (recent.some(c => c.code === "rate_limit")) out.push("Rate limit aayi hai.");
  return out;
}

export const toCsv = (calls: Call[]) => ["time,provider,project,model,ok,ms,code,input,output",
  ...calls.map(c => [c.time, c.provider, c.project, c.model, c.ok, c.ms, c.code, c.input, c.output]
    // Quote every cell and neutralise spreadsheet formulas.
    .map(v => { const s = String(v ?? ""); return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; }).join(","))].join("\n");

export const loadCalls = (): Call[] => { try { return JSON.parse(localStorage.getItem("ainexus.calls.v1") ?? "[]"); } catch { return []; } };
export function record(c: Call) { try { localStorage.setItem("ainexus.calls.v1", JSON.stringify([c, ...loadCalls()].slice(0, 1000))); } catch { /* full */ } }
export const loadSettings = (): Settings => { try { return JSON.parse(localStorage.getItem("ainexus.pricing.v1") ?? "") as Settings; } catch { return { prices: {}, budget: 0 }; } };
export const saveSettings = (s: Settings) => localStorage.setItem("ainexus.pricing.v1", JSON.stringify(s));
