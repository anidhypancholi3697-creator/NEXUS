# Part 9: Knowledge Base

Backend dobara deploy karo. Memory tab → Knowledge Base banao → agent ko permission do → file upload → (optional) Semantic index → chat me `@Gemini /docs sawal`.

- Formats: DOCX, TXT, MD, CSV, JSON, HTML (2 MB, 200k characters).
- Search: keyword, aur index ke baad meaning-based (hybrid). Jawab ke neeche Sources app khud jodta hai.
- Storage: device ka IndexedDB (unencrypted). Indexing me text embedding provider ko jata hai.
- API: `POST /api/embed {texts: string[] (max 20)}` → `{model, vectors}`.
- Permissions app me check hoti hain (single user).

Abhi nahi bana: PDF, XLSX, OCR, server database/migrations, background workers, auto summary/comparison/extraction, original file open, retrieval logs.

Testing: `npm test` (mock API). Device aur real provider par test nahi hua.
