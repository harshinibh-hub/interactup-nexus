# InteractUp Nexus — Known Limitations & Scope Boundaries

1. **Host MySQL Port 3306 Credentials Not Provisioned in Workspace:**
   - Local MySQL Server `8.0.46` is installed and listening on `127.0.0.1:3306`, but its existing credentials are private to the host machine and not stored in Git.
   - Automated MySQL verification during development executed against an isolated temporary MySQL `8.0.46` instance on port `3307` in scratch storage. To run the backend against your primary MySQL `3306` service, execute the SQL setup in `docs/ENVIRONMENT_SETUP.md` and populate `backend/.env`.

2. **In-Memory Rate Limiter Scope:**
   - `SlidingWindowRateLimiter` stores sliding-window timestamps in process memory. In multi-worker or multi-container production deployments, rate-limit counters are per-worker rather than globally shared; swap to a Redis-backed limiter before scaling horizontally.

3. **No Email / Webhook Notification Delivery:**
   - Public inquiry submissions persist durably in MySQL and return a server-generated `reference_code` (`IU-2026-...`), but outbound SMTP confirmation emails or WhatsApp/Slack webhooks are not configured because no mail/messaging credentials exist in the project.

4. **No Public Frontend Admin UI (Intentional Security Boundary):**
   - Staff inquiry triage (`GET/PATCH /api/v1/admin/inquiries`, `GET /api/v1/admin/audit-logs`) is implemented exclusively on the backend API behind JWT Bearer auth + RBAC. No admin dashboard UI is bundled into the public Vite app.

5. **Static External Content & Missing Local Track Photos:**
   - Community initiative cards link externally to Google Forms and WhatsApp groups, and `public/images/live-projects/*.jpg` images are absent in the original frontend (handled gracefully via `hideBrokenImage` on `onError`).
   - Features referenced in general architecture guidelines that do not exist in this repository (Speaker Studio, Gallery, Announcements, Governance page, Member Portal) were intentionally not fabricated.
