# Part 14

- Chat: har AI ki alag history (dropdown). Provider fail/limit par doosre connected AI se poochhne ka option; "Auto switch" on karo to bina poochhe. `/private` message kabhi switch nahi hota. Quota transfer nahi hota; doosre AI ki apni limit/bill lagta hai.
- Pairing: Hub dashboard → Pair phone → code app me daalo. Code 5 minute, ek baar. Device token 30 din, revoke ho sakta hai, sirf task bhej/padh sakta hai.
- Connector: app me "Copy connector", Hub me download link.
- Remote access: sirf HTTPS tunnel se (Tailscale/Cloudflare), aur hostname `HUB_ALLOWED_HOSTS` me daalo. Seedha port internet par mat kholo.

**Public release ke liye tayyar nahi:** har user ko apna backend aur Hub chahiye; ek device par account badalne se local chat/memory alag nahi hoti; database, password reset, 2FA aur independent security review baaki hain.

## Verified build report
- `npm test` (mock providers) pass.
- APK build, asli AI provider, Android par pairing, remote tunnel: **test nahi hua**.
