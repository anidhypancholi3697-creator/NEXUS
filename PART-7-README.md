# Part 7: Automations

Backend ko **dobara deploy** karo, phir app ke Auto tab me automation banao.

Triggers: manual, ek baar, roz, har X minute (15+), webhook. 1–5 sequential steps. Approval, pause, history (last 50), daily run limit (20).

## Zaruri limitation
- Render **free** service so jati hai: sote waqt schedule nahi chalta.
- Free service ka disk restart/deploy par saaf ho jata hai: automations mit jayenge.
- Bharosemand schedule ke liye always-on server chahiye jisme persistent disk ho, aur `DATA_FILE` us disk par ho.
- `DATA_FILE` set nahi to data sirf memory me rehta hai. Ek hi server instance chalao. DST handle nahi hota.

Abhi nahi bana: visual node builder, conditions/branches, parallel steps, event triggers, memory integration, push notifications, cost budget, database migrations.

Testing: `npm test` (mock AI). Real deploy par test nahi hua.
