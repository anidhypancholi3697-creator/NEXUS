# Part 8: API Plugins

Backend dobara deploy karo. Plugins tab → Install sample → agent ko permission do → Test → chat me `@Gemini /use wiki-search black holes`.

Connector = sirf data: ek https GET URL jisme `{query}` ho (`examples/plugins/wiki-search.ainexus.json`). Koi uploaded code nahi chalta.

Naya host: backend me `ALLOWED_PLUGIN_HOSTS`. Bearer key: `PLUGIN_<NAME>_KEY` aur `PLUGIN_<NAME>_HOST`, manifest me `"secretName": "<NAME>"`.

Limits: agent permissions app me check hoti hain (single user), backend par host allow-list, token, rate limit, 15s timeout, 200KB.

Abhi nahi bana: online marketplace, OAuth, POST requests, plugin webhooks, rollback, Teams/Automations me plugin steps, database.

Testing: `npm test` (mock API). Real Wikipedia/AI call test nahi hua.
