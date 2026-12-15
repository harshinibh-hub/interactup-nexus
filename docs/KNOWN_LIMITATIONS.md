# InteractUp Nexus — Known Limitations & Scope Boundaries

1. **Announcements Backend Endpoints Not Implemented Yet:**
   - The frontend includes the public Announcements page (`/announcements`, `src/pages/Announcements.tsx`) and Admin publishing panel (`src/components/admin/AdminAnnouncementsPanel.tsx`) calling `/api/v1/announcements` and `/api/v1/admin/announcements`.
   - The FastAPI backend does not currently define `announcements` models, Alembic migrations, or `/api/v1/announcements` / `/api/v1/admin/announcements` routes; `GET /api/v1/announcements` returns HTTP `404`, which the frontend handles gracefully by showing the empty state on `/announcements` and a status notice in the Admin Announcements panel.

2. **In-Memory Rate Limiter Scope:**
   - `SlidingWindowRateLimiter` stores sliding-window timestamps in process memory. In multi-worker or multi-container production deployments, rate-limit counters are per-worker rather than globally shared; swap to a Redis-backed limiter before scaling beyond 1 worker.

3. **No Email / Webhook Notification Delivery:**
   - Public inquiry submissions persist durably in MySQL and return a server-generated `reference_code` (`IU-2026-...`), but outbound SMTP confirmation emails or WhatsApp/Slack webhooks are not configured because no mail/messaging credentials exist in the project.

4. **Frontend Public Links & Legacy Scroll-Spy Hook:**
   - Community initiative cards link externally to Google Forms and WhatsApp groups (`target="_blank" rel="noopener noreferrer"`).
   - `src/hooks/useScrollSpy.ts` remains in the repository from the earlier single-page homepage architecture; multi-page navigation in `src/components/Navbar.tsx` + `src/components/Effects.tsx` now uses `src/lib/router.ts` (`useLocation()` / `navigate()`).

5. **Vercel API Reverse Proxy Destination Depends on Backend URL:**
   - `vercel.json` ships ready for Vercel Vite builds, security headers, and SPA direct-route fallbacks (`/admin`, `/team/dashboard`, `/ecosystem`, `/streak`, etc.). Before going live, either add your deployed backend host as `/api/:path*` and `/health` rewrites in `vercel.json` (recommended for same-origin cookies) or configure `VITE_API_BASE_URL` with same-parent subdomains + `COOKIE_DOMAIN`.
