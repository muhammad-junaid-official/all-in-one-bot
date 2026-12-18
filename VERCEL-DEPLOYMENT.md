# Vercel deployment
The source archive remains the canonical portable application. Root `npm run build` extracts the vetted bundled worker and produces Vercel Build Output API v3. No source archive is served publicly by this build. The Vercel function always forces Firebase Auth, never trusts hosted identity headers, and requires a persistent D1 database and secure vault.

## Required production environment variables
- `CF_ACCOUNT_ID` (Cloudflare account ID)
- `CF_D1_DATABASE_ID` (UUID for a **new, separate** D1 database)
- `CF_D1_TOKEN` (Cloudflare token restricted to the required D1 access in the intended account; keep secret)
- `FIREBASE_API_KEY` (Firebase Authentication project's web API key; enable email/password auth and authorized domain)
- `SAAS_ADMIN_EMAIL` (verified designated admin email)
- `VAULT_KEY` (random 32-byte base64 string, secret; keep a secure backup)
- `SAAS_SIGNUP_ENABLED=false` (start closed; only enable after production checks and administrator verification)

The runtime bootstraps idempotent schema migrations into the configured database. Create the administrator in Firebase and verify their email. Then redeploy after setting the variables, visit /api/health, and test sign-in and account isolation. This is a separate deployment, not a migration of private ChatGPT Site state; reconnect repository and provider credentials after authentication. Never add production keys or live data to GitHub. Do not use an existing database with unknown schema. Manual/durable publishing is gated by credentials and external scheduled GitHub actions.

A deployed setup page and health status are not proof of working product authentication or database; verify with configured services. Public registration, commercial hosting terms, quotas, privacy, rate limits, and third-party credentials require review before commercial launch.
