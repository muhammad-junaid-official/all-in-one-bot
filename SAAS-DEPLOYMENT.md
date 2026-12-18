# All-in-One Bot — self-hosting and SaaS operation

This is the source of the private SEO publishing dashboard, including its existing Zavron adapter. The source does not contain customer data, API tokens, service-account keys or runtime database records.

## Hosted and self-hosted authentication

The existing private ChatGPT Site uses verified ChatGPT identity and its original data. In that environment, a first-time visitor explicitly creates their own profile after signing in. The migration assigns the original existing workspace owner the super-admin role; new accounts have the user role.

For a separate Cloudflare Workers deployment, configure Firebase Authentication in your own Firebase project: enable Email/Password sign-in, set your approved domains and configure verification/password-reset emails. Set the server's AUTH_MODE to firebase. Signup/login use the Firebase Identity Toolkit endpoints, require email verification, and hold an HttpOnly Secure SameSite=Lax session cookie for up to one hour. Firebase manages passwords. No local password database. The verified email matching SAAS_ADMIN_EMAIL becomes initial super admin. Never deploy with a trusted-identity-header mode outside the managed Sites gateway.

## Deploy from source

- Use Node 22 or later, Python 3, Wrangler and your own Cloudflare account. Build with `python3 scripts/embed.py && npm run build`.
- Create your own D1 database. Copy wrangler.toml.example to wrangler.toml and set the returned D1 database ID. Keep AUTH_MODE=firebase for self-hosting. Apply migrations with `npx wrangler d1 migrations apply DB --remote` after reviewing the target.
- Generate your own random 32-byte base64 VAULT_KEY (for example openssl rand -base64 32). Configure it as a Worker secret; never commit it. Set FIREBASE_API_KEY and SAAS_ADMIN_EMAIL through Worker secrets. A new database intentionally has no migrated customer data. Keep VAULT_KEY backed up securely: losing it makes encrypted integration credentials unreadable.
- Deploy using `npx wrangler deploy`. After verifying Firebase email flow, admin bootstrap, user isolation, database backup, abuse/rate limits, privacy/terms and email delivery, set SAAS_SIGNUP_ENABLED=true and redeploy. Provision the designated admin account in the Firebase console and verify its email, or temporarily enable registration in a restricted staging deployment so the designated administrator can register and verify their own email. Existing registered accounts remain isolated. Enable public signups only after production checks.
- Manually run the full regression suite: `for f in scripts/test*.mjs; do node "$f" || exit 1; done` (Node 24+ for SQLite-based tests).

## Product functionality and boundaries

- Users connect GitHub/Vercel sites using repository-scoped tokens and their own Gemini keys. Generic repository publishing supports generated HTML/Markdown and requires a site that serves the configured output folder; Zavron's existing native integration remains specific to Zavron Solutions.
- Admin can see account and website inventory, assign Free/Advance/Premium and enable or disable feature permissions, suspend accounts, and see audit events. Admin cannot read user secrets or impersonate tenants. Billing, quotas and payment processors are future work. External GitHub Actions already installed by a customer must be paused in their repository; suspension does not remotely disable independently running workflows.
- Website-based keyword candidates derive from public homepage metadata, headings and configured niche. Gemini enriches suggestions using these facts; suggestions are not measured volumes. Related keywords are retained in the content metadata, including new native Zavron bot articles.
- Traffic analytics: connect a numeric GA4 property ID and service account JSON key (Viewer permission, Analytics Data API enabled). Install a real GA4 tag on the website. The dashboard uses GA4 Data API page views by published article path and country, filtering by the connected domain. Missing credentials or reports are not invented traffic; GA4 privacy thresholds and API limits apply.
- Backlink tracker exposes source URLs, actual target URLs, anchor, rel and last verification. Verified evidence is retained when the dashboard imports completed reports; download all saved history as CSV. Social shares are tracked separately. The monitor checks only legitimate public sources, with recurring schedule and custom check count. It does not spam external sites or guarantee ranking credit. Existing source cap applies to active monitoring (50 manual, 250 recent social URLs); saved verified history can persist beyond that.
- Facebook/Instagram native direct connectors already exist for Zavron and do not use Upload-Post. Other tenant social adapters and LinkedIn company API authorization are not yet generalized/approved. Do not claim universal social posting.
- SEO: original useful content, semantic keywords, descriptive metadata, canonical URL, HTML article structured data when supported, internal links in Zavron native mode; technical crawlability and accurate content help search engines and AI search but indexing, ranking, autosuggest, AI citations and traffic cannot be guaranteed.
- Keep all tokens, application keys and analytics credentials in the runtime encrypted vault. Never copy the private live database into a public repository. Review legal/privacy terms and security before public release.

To upgrade an already-installed article workflow without resetting its schedule or counters, use Publishing Schedule → Update engine only and approve the repository code commit.
