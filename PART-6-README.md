# Part 6: Memory

- Memory tab: project, category aur access (shared / ek agent / private) ke saath save, search, edit (history), delete, export.
- Chat me kisi message ke neeche **Remember** dabao.
- TXT / MD / CSV import: hisson me bat kar source (file, section) ke saath save.
- Agent ko bhejte waqt sirf match karne wali, permitted memory jaati hai (max 8, 3000 characters).
- Short-term: chat history (purane messages ka trimmed digest). Long-term: sirf aapki save ki hui memory.

Limits: storage is device (localStorage, unencrypted, max 500 records), single user. Permissions app me enforce hote hain, backend par nahi. Search keyword based hai.

Abhi nahi bana: PDF/DOCX/OCR, semantic search, server database aur migrations, AI summarization, contradiction detection, retention rules, audit logs.

Testing: `npm test`. Real device/provider par test nahi hua.
