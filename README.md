# Patient care MVP
Needs Node 22.13+. No packages. Use synthetic data only.

    ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='10+ characters' ANTHROPIC_API_KEY=... node server.js
    node test.js

Open http://localhost:3000. The admin variables create the first account only. Without an API key, AI calls report that they are not configured.
Optional: AI_MODELS, DB, PORT, HOST, SECURE=1 (behind HTTPS).

See PROJECT_PROGRESS.md.
