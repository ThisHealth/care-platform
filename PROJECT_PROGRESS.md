# Progress
## Completed
Login, password change, admin password reset; user editing, activation, roles and editable permissions; patients and records; notes and care plans; appointments (reschedule, cancel, no-show, local time display, 30 minute overlap check); care team; billing with manual payments and billing totals; care services; progress measures and trends; assistant lifecycle, reference text, assignment, chat, daily limit, token and cost tracking; analytics; settings; audit log; backup script; basic security headers.

## Pending
Self-service password reset by email; OpenAI/self-hosted providers (add to PROVIDERS in server.js, plus a per-agent provider field); payment gateway (not designed yet); editing care plans and service details in place; invoice editing and date filter; browser and mobile testing.

## Needs external infrastructure or professional review
HTTPS, encryption at rest, scheduled off-site backups, email/SMS, security testing, regulatory and clinical safety review.

## Known bugs and limits
- Account editor sets at most two roles; saving it drops a third.
- Appointments made before this version have no time zone.
- Analytics date ranges use UTC dates (schedule uses local dates).
- Login rate limit resets on restart.
- Audit log records changes and patient record views, not logins or list views.

## Settings (environment)
ANTHROPIC_API_KEY, AI_MODELS, AI_DAILY_LIMIT (default 50 messages per patient), AI_PRICES (JSON, USD per million tokens: {"model-id":[input,output]}), SECURE=1.

## Latest batch
Knowledge upload (PDF, DOCX, TXT, MD, CSV) with full-text search; five server-run agent tools; doctor approval of AI suggestions; care plan editing that keeps earlier versions; per-assistant usage.

## Still open from this batch
- Admin view of conversations is deliberately absent: admins have no clinical record access. Doctors see conversations.
- Search is keyword based, not semantic. Scanned PDFs have no OCR. PDF needs poppler-utils.
- Uploading or deleting documents does not return an assistant to draft.
- Tool record_progress trusts the model to copy the value the patient stated; doctors should check readings.
- Browser test does not cover creating assistants, uploading, chat, or buttons on populated screens. Next step: extend browser_test.py.
- Live Claude API (including tool use) never called: no key.

## Tests
`node test.js`: PASS (AI stubbed; includes retrieval, a tool call and approval). `python3 browser_test.py`: PASS (login, account creation, patient registration, each menu screen; phone width overflow check).

## Multi-tenant batch (latest; overrides older notes above)
Done: one database per organization (care.db is "main"; others in care.db.orgs/); platform operator (super admin of main) creates organizations, sets user and monthly AI-call limits, sees usage and estimated AI cost; optional semantic search with re-index; per-assistant reply length and history; 24 hour in-app appointment reminders; patient-message alerts; multi-organization backup; patients now land on My care.

Semantic search: set EMBEDDINGS_URL (full OpenAI-compatible embeddings endpoint), EMBEDDINGS_KEY, EMBEDDINGS_MODEL, then use Re-index (also after changing model). Without it, keyword search. Vectors are stored in SQLite and compared in memory (fine for small libraries, not pgvector scale). Patient messages and documents are sent to that provider.

Not done: organization subscription plans, organization invoices and AI charging, payment gateway, email/SMS integration, follow-up reminders separate from appointments, assistant version history and conversation settings, named shared knowledge bases, care team in browser test, organization suspension/deletion, rate limiting beyond login and patient chat.
Limits: organization ID is typed at sign-in; one process only; the same email can exist in several organizations.

Tests (all pass): node test.js; node search_test.js; python3 browser_test.py (journey with stub AI; patient at phone width). Live Claude and live embeddings never called.

## SaaS batch (latest; overrides older notes above)
Done: editable plans with monthly/annual prices and user, patient and AI limits; 14 day trial once; plan change, cancel, renewal invoices with extra AI call charges, block after 7 days overdue (new users and AI only; records stay readable); Razorpay orders, verification, webhook, refunds; published assistant versions with rollback; AI retry on 429/5xx; connection test; subscription data in the main database.

Rules to know: upgrades apply when paid (no proration); a refund does not change the subscription; an "AI call" is one model request (tool use and admin tests count); knowledge documents are not versioned; plan changes reach existing subscribers only when they next pay.

Environment: ANTHROPIC_API_KEY; EMBEDDINGS_URL, EMBEDDINGS_KEY, EMBEDDINGS_MODEL; RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET; SECURE=1 behind HTTPS. Webhook URL: https://your-host/api/webhooks/razorpay (events payment.captured, order.paid, payment.failed, refund.processed).

Tests (all pass, providers simulated): node test.js; node search_test.js; node saas_test.js; python3 browser_test.py.
Not tested: any live provider (Claude, embeddings, Razorpay sandbox); renewal/overdue job; full restore onto a running server; payment window, plan editing, refund and version buttons in a browser.

Pending: email, SMS, password reset email, follow-up reminders, delivery tracking; pgvector (vectors persist in SQLite, ranking happens in memory); object storage, job queue, central logging and monitoring, deployment config; agent access rules per role and conversation settings; GST tax invoices; proration.

Open security risks: no encryption at rest; no MFA; rate limits only on login and patient chat, held in memory; inline scripts allowed by content policy; audit log can be altered by anyone with server access; no independent penetration test or regulatory review.

## Communications and security batch (latest)
Done: persistent email queue with retries (Resend adapter), generic notification emails, payment receipt and renewal emails, delivery log and opt-out; emailed password reset; authenticator-app sign in with admin reset; request rate limit; patient AI consent (existing patients must agree before chatting; care team can read chats); patient data download; DEPLOY.md.

Tests (all pass, providers simulated): test.js, search_test.js, saas_test.js, ops_test.js, browser_test.py (platform admin, organization admin, doctor, care team, patient).
Live tests: none; no credentials were configured. "accepted" email status is not proof of delivery.

Pending: SMS (India needs DLT registration and approved templates); delivery webhooks; email verification; editable templates; follow-up reminders; payment status polling, AI usage aggregation and scheduled reports; data retention rules; DPDP and ABDM work; monitoring; managed database, object storage and separate worker.
Security gaps: two-step sign in is optional and its secrets are stored unencrypted; no recovery codes; no encryption at rest; rate limit is per address and in memory; inline scripts allowed; no independent security review.

## Hardening batch (latest; see DEPLOY.md and PRIVACY.md)
Done: field encryption and upgrade of existing data; encrypted backup and restore; required two-step sign in for staff with recovery codes; hashed session tokens with 30 minute idle expiry; proxy-aware rate limit; fixes for role-name bypass and staff-patients seeing their own internal notes; consent history; erasure; chat retention; /health; production config check; JSON error log; indexes and WAL.
Tests (all pass, providers simulated): upgrade_test.js, test.js, search_test.js, saas_test.js, ops_test.js, security_test.js, browser_test.py. Tests other than security_test turn required two-step sign in off.
Live tests: none (no credentials).
Not done: follow-up reminders, email templates and delivery webhooks, per-type notification preferences, document retention, key rotation, audit log of list views and denied requests, load and large-upload testing, error tracking service, ABDM.
Not browser-tested: required-setup screen, recovery code sign-in, password reset page, erase, payment window, rescheduling.

## Staging validation batch (latest)
Done: DATA_KEY rotation; wider audit; follow-up date and reminder; per-organization email subject and text; signed Resend delivery webhook; verify.js; erasure screen fixed (was unreachable for administrators).
Tests, all pass with simulated providers: upgrade_test, test, search_test, saas_test, ops_test, security_test, reliability_test (.js); browser_test, browser_security_test (.py). Load figure is from the build sandbox with 30 patients: 500 list requests, 25 concurrent, median 28 ms, p95 55 ms. Crash test kills the process after writes finish, not mid-write.
Live tests: none (no credentials when last checked).
Not done: app-level encryption of names, emails, birth dates, readings, documents, invoices (needs blind index for email lookup and a different search design for documents); per-type notification preferences (on/off only); consent versioning; combined clinical activity timeline; error tracking service; database health beyond /health; large-upload and realistic-size load tests; no document download endpoint exists.

## Product gaps batch (latest)
Done: patient notification categories (appointment, follow-up, billing, AI; care updates always on); versioned consent with material changes forcing renewal and full history; role-filtered activity timeline (latest 200 entries); care plan milestones; follow-up status with care team completion; four assistant templates.
Tests, all pass, providers simulated: features_test plus the nine earlier suites. Live tests: none, no credentials.
Not done: dashboard redesign per role (no super admin health panel, doctor home or care team task list); care team task assignment and discussion; progress charts beyond trend lines; milestone and plan editing together; exhaustive click-through of every button, filter, empty and error state; consent wording review; automatic backup expiry; timeline in the data download; app-level encryption of names, emails, birth dates, readings, documents, invoices.

## Dashboards and collaboration batch (latest)
Done: Home dashboard for platform operator, organization admin, doctor, care team and patient; tasks and clinical review requests with priority, due date, comments, status and overdue alerts (assignee must be the patient's doctor or care team member); urgent AI suggestions first, dismissal reason required; added reports with CSV export; automatic backup expiry and per-organization chat retention.
Tests, all pass, providers simulated: dash_test, features_test and the eight earlier .js suites; browser_test and browser_security_test. Live tests: none, no credentials.
Not done: review or suggestion assignment to another doctor; approval reason; dashboard charts and date filter on Home; care-team comments outside tasks; server-side export audit; agent performance beyond counts; secure wipe and off-site expiry.
Reading the numbers: workload and performance figures are raw counts, not quality measures. CSV downloads are not audit logged.
