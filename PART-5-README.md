# Part 5: AI Teams

Teams tab: team banao → steps (agent, role, instructions, dependencies) → task likho → **Approve & run**.

- Jin steps ki dependency poori hai wo parallel chalte hain; `approval` wale step rukte hain; `review gate` wala APPROVE na de to aage ke steps nahi chalte.
- Limits: 8 steps, max API calls, ek saath agents. Sirf rate-limit par 1 retry.
- Cancel naya call rokta hai (chalu request poori hoti hai). Resume sirf bache steps chalata hai.
- Teams aur last 20 tasks device par save hote hain. Backend badalne ki zarurat nahi.

Security: agent outputs "data only" label ke saath aage jaate hain (prompt injection se poori guarantee nahi). AI review fact-check nahi hai.

Testing: `npm test` mock provider se. Real provider test nahi hua.

Abhi nahi bana: automatic AI task planning, drag-and-drop, token/cost tracking, task budget in money, server-side database/audit logs, context editing.
