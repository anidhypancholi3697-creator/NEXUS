# Part 10: Monitoring

Backend dobara deploy karo (token usage ke liye). App → Connect tab me neeche Monitoring.

- Calls, success/fail, average/median time, error codes, tokens (jo provider bheje), activity, CSV/JSON copy.
- Cost = aapke daale hue price x tokens. Ye estimate hai, bill nahi. Price provider ki pricing page se lo.
- Monthly budget: 80% par in-app warning (calls rokta nahi).
- Data device par, last 1000 calls; message text ya keys save nahi hoti.

Sirf Chat aur Teams ki calls gini jati hain; Automations, embeddings aur plugins nahi.

Abhi nahi bana: server database, WebSockets, CPU/memory metrics, traces, dead-letter queue, push alerts, roles.

Testing: `npm test` (mock). Real provider par test nahi hua.
