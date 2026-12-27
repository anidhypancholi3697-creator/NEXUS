# Part 11: Accounts and roles

Backend dobara deploy karo. Connect tab → Account → Backend URL, email, password; **pehle account** me Invite code ki jagah `APP_ACCESS_TOKEN` daalo (wo owner banega). Baaki log owner/admin ke diye invite code se.

Roles: owner, admin (sab), developer (AI + automations), member (AI), viewer (sirf provider status). Backend har route par check karta hai.

API: `POST /api/auth {action}`: register, login, me, logout, logout_all, invite, revoke_invites, set_role, remove, change_password, export, delete_account.

Security: scrypt password hash, 7 din sessions, 5 galat login par 15 minute lock, audit (last 500). `APP_ACCESS_TOKEN` ab bhi poora access deta hai, kisi ko mat do.

`AUTH_FILE` persistent disk par rakho, warna restart par accounts mit jayenge aur dobara owner banana padega.

Limits: ek backend = ek workspace. Chat, memory, teams device par hi hain aur account ke hisaab se alag nahi hote.

Abhi nahi bana: email verification, password reset, 2FA, multiple workspaces, project/agent permissions, profile image, database.
