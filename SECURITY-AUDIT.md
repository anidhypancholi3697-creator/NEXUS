# Security review (Part 12)

Self-review by the code's author (AI), focused on the backend and build. Not an independent audit or penetration test.

## Fixed
| Severity | Issue | Fix |
|---|---|---|
| High | One global rate limit: any anonymous caller could block all users | Per-client limit (`TRUST_PROXY=1` behind a proxy) |
| Medium | Any `member` could use a plugin that carries a server secret | developer role or higher required |
| Medium (bug) | Multi-byte text (Hindi) could be corrupted across network chunks | Byte-limited reader, single decode |
| Medium | Daily automation cap reset by deleting an automation | Separate counter |
| Medium | Android backup could copy the session token | `allowBackup=false` in CI |
| Low | No nosniff header, no graceful shutdown, CI token permissions not restricted | Added |

## Still open
- No password reset or 2FA. Email-based lockout can be abused to lock a user out for 15 minutes.
- Session token, chat and memory are unencrypted in app storage.
- App-side permissions (Knowledge Base, tools) are not enforced by the backend.
- Automation list (with webhook secrets) is visible to every developer+ user.
- Prompt injection can be reduced, not eliminated.
- JSON file storage: no encryption at rest, no locking, single instance only. Back up `AUTH_FILE` and `DATA_FILE` by copying them while the server is stopped; restore by copying back.
- No lockfile (commit `package-lock.json` after `npm install`). `npm audit` is report-only and was not run here.
