# Part 13: Desktop Agent Hub

```bash
npm run hub        # ya: cd desktop-server && node server.mjs   (Node 20+, koi dependency nahi)
```
Browser me http://localhost:8790, token `desktop-server/owner-token.txt` me. Agent add karo, phir `connector/README.md`. Android tablet par Termux (`pkg install nodejs`) me hub chal sakta hai (test nahi hua).

- Routing: `@naam`, `@all`, groups; bina mention sirf default agent. Modes: silent, suggest, collab.
- MCP tools: check_inbox, reply, suggest, remember, recall. REST: `POST /api {action}` (owner: add_agent, remove_agent, new_token, send, accept, verify, forget, state).
- Security: sirf 127.0.0.1, host/origin check, 30 din ke agent token (hash me save), audit. Data `hub-data.json` (unencrypted). Internet par bina HTTPS gateway ke mat kholo.
- Kaam pull-based hai: agent ko inbox check karne ko kehna padta hai. Provider ki apni memory sync nahi hoti.

Abhi nahi bana: auto-wake, WebSocket, desktop installer/GUI app, OAuth/remote connector, app ke Teams me hub agents, contradiction detection, database.
