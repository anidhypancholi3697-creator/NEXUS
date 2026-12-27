# Part 12: Security and reliability

See `SECURITY-AUDIT.md`. Tests: `npm test` (33, mocked providers). Load test: `npm run load`.

## Measured result
1000 requests, 50 concurrent, mock provider, 1-CPU container, client and server in one process: 0 errors, ~765 req/s, p50 40ms, p95 215ms, p99 657ms, 127MB RSS.
This measures only backend overhead. Real AI calls take seconds and have their own rate limits.

Not done: end-to-end UI tests, lint, circuit breaker, dead-letter queue, health dashboard, database. **Not production-ready.**
