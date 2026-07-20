---
name: Auth system conventions
description: Session-based auth: how admin and worker sessions work, what's protected, and pitfalls
---

Rule: Two session types stored in an in-memory Map (`artifacts/api-server/src/lib/sessions.ts`):
- `{ role: "admin" }` — full API access
- `{ role: "worker", workerId, workerName }` — restricted to own worker data + PATCH /orders/:id (status only)

**How to log in:**
- Admin: POST /api/auth/login with `{ password }` checked against ADMIN_PASSWORD env var (default "admin" if not set — warn on startup)
- Worker: POST /api/auth/login with `{ workerCode: "WRK-012" }` → worker session for that worker's ID

**Protected routes (middleware in `src/middleware/auth.ts`):**
- Public: POST/GET /api/auth/*, GET /api/healthz
- Worker-accessible: GET /workers/:id (own), GET /workers/:id/orders (own), GET /worker-hours (own workerId query), PATCH /orders/:id (status field only, enforced in route handler)
- Admin only: everything else → 403

**Frontend (src/lib/auth.tsx):**
- `AuthProvider` wraps the app, calls GET /api/auth/me on load
- `useAuth()` returns `{ user, logout }` where user is undefined (loading), null (not authed), or AuthUser
- Guards: `RequireAdmin` and `RequireAuth` use `useEffect` for navigation — never call navigate() directly in render
- Login page auto-detects WRK-XXX codes; barcode scanner sends Enter so it auto-submits

**Why:**
Sessions are in-memory → restart clears all sessions (users must re-login). Acceptable for a local network shop app. If persistence is needed in the future, use a DB-backed store.

**Pitfall:**
esbuild bundles the API server. After code changes, the server must be rebuilt (workflow restart). Changes to sessions.ts or auth routes take effect only after restart. If /api/auth/me returns 500 with "getSession is not defined", the server has stale build — restart it.

**How to change the admin password:**
Set ADMIN_PASSWORD in Replit Secrets (environment-secrets skill). The server reads it on startup and warns if not set.
