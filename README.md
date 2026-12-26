# AI Nexus v0.4.0 (Parts 1–4)

Ek shared chat jisme Gemini, ChatGPT aur Claude ko @mention karke baat karte hain.

`App (APK) → HTTPS → aapka backend (keys yahan) → Gemini / OpenAI / Anthropic`

## 1. GitHub par upload
Tablet se `.github` folder aksar upload nahi hota, isliye Codespaces use karo:
1. Repo me ZIP upload karke commit karo, phir Codespace kholo.
2. Terminal me:
```bash
unzip -o AI-Nexus-Part-4.zip && rm AI-Nexus-Part-4.zip
git add -A && git commit -m "Part 4" && git push
```

## 2. APK
Actions → **Build AI Nexus APK** → run complete hone par artifact `AI-Nexus-debug-APK` download karo.
`main` par push karte hi build chalti hai; manual Run workflow bhi hai.
Note: har CI build ki debug signing key alag hoti hai, to install fail ho to purani app uninstall karo.

## 3. Backend (Render)
1. render.com → New → Blueprint → ye repo chuno (`render.yaml` use hoga).
2. Environment variables bharo:
   - `APP_ACCESS_TOKEN`: khud ka lamba random password (16+ characters)
   - `GEMINI_API_KEY`: aistudio.google.com
   - `OPENAI_API_KEY`: platform.openai.com
   - `ANTHROPIC_API_KEY`: console.anthropic.com
3. Jo provider nahi chahiye uski key khaali chhodo.
4. App → Connections → Render ka `https://` URL aur token daalo → Save & check → Connect.

API usage provider ke hisaab se paid ho sakta hai (ChatGPT Plus / Claude Pro subscription me API shamil nahi hota). Render free service idle hone par so jati hai, pehli request slow hogi.

Local backend: `cp .env.example server/.env` phir `node --env-file=server/.env server/index.mjs`

## Use
- `@Gemini explain AI` → sirf Gemini
- `@Claude @ChatGPT compare` → dono, ek ke baad ek
- `/private @Claude ...` → sirf Claude ke context me
- Bina mention → save hota hai, kisi ko call nahi jaata

## Folder structure
```text
.github/workflows/build-apk.yml
src/            App.tsx, components/Connections.tsx, lib/{routing,context,plugins,api}.ts, types.ts, styles.css
server/         index.mjs, adapters/{base,gemini,openai,claude}.mjs
tests/          app.test.mjs, server.test.mjs
examples/plugins/
capacitor.config.ts, render.yaml, .env.example, SECURITY.md
```

## Testing
`npm test` (Node 22.6+) — routing, context, plugin manifest, adapters, invalid key / API errors, backend auth.
Ye tests **mock provider** se chalte hain. Real API keys ke saath abhi test nahi hua.

## Naya provider jodna
`server/adapters/` me nayi file, `server/index.mjs` me register, `Connections.tsx` ki `PROVIDERS` list aur `App.tsx` me agent add karo.
