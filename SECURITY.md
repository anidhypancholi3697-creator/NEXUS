# Security

- Provider API keys sirf backend environment variables me. App, APK ya repo me nahi.
- Har API route ko `APP_ACCESS_TOKEN` chahiye. User ye token app me type karta hai; APK me packaged nahi. Ye device ke app storage (localStorage, unencrypted) me rehta hai, shared device par use mat karo. Leak ho to backend par badal do.
- Ye single-user setup hai. Multiple users ke liye proper login chahiye.
- Provider ka raw error text app ko nahi bheja jata; headers/keys log nahi hote.
- Request size, message count, model name aur rate limit check hote hain. CORS allow-list hai.
- Plugins sirf data: koi code execute nahi hota, permissions allow-list se. Abhi permissions declarative hain, koi plugin keys ya chat access nahi karta.
- Chat history device par localStorage me (last 200 messages) save hoti hai. Jis agent ko mention karte ho, uske provider ko shared context bheja jata hai. `/private` message doosre agents ko nahi jata.
