---
name: Auth system conventions
description: Session-based auth: three roles (admin/reception/worker), shared passwords, what's protected, and pitfalls
---

Rule: Three roles stored in an in-memory Map (`artifacts/api-server/src/lib/sessions.ts`):
- `{ role: "admin" }` — full API access
- `{ role: "reception" }` — order creation, price edits, status changes, customer management
- `{ role: "worker" }` — restricted; can only hit dedicated worker-facing endpoints

**How to log in:**
- All roles: POST /api/auth/login with `{ password }` checked against the role's env var.
- ADMIN_PASSWORD, RECEPTION_PASSWORD, WORKER_PASSWORD — set via Replit Secrets.
- In production (NODE_ENV=production), server refuses to start if any of these env vars are missing (calls process.exit(1)).
- In dev, missing vars fall back to "admin"/"reception"/"worker" with a console.warn.

**Protected routes (middleware in `src/middleware/auth.ts`):**
- Public: POST/GET /api/auth/*, GET /api/healthz
- Worker-accessible: dedicated worker endpoints only (e.g. /orders/:id/status, /orders/:id/assign)
- Reception: order CRUD, customer management, price edits
- Admin only: everything else → 403

**Frontend (src/lib/auth.tsx):**
- `AuthProvider` wraps the app, calls GET /api/auth/me on load
- `useAuth()` returns `{ user, logout }` where user is undefined (loading), null (not authed), or AuthUser
- Login page handles all three roles via shared password input

**Why:**
Sessions are in-memory → restart clears all sessions (users must re-login). Acceptable for a local network shop app.

**Pitfall:**
esbuild bundles the API server. After code changes, the server must be rebuilt (workflow restart). If /api/auth/me returns 500, the server has a stale build — restart it.

**How to change passwords:**
Set ADMIN_PASSWORD / RECEPTION_PASSWORD / WORKER_PASSWORD in Replit Secrets and restart the API server workflow.
