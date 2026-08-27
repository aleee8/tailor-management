/**
 * Where the API server lives.
 *
 * In development this is empty, so requests stay relative (`/api/...`) and
 * Vite's dev proxy forwards them to localhost:8080.
 *
 * In a GitHub Pages build the UI is served from github.io while the API runs
 * on a different host, so `VITE_API_URL` is baked in at build time and every
 * request becomes absolute. Auth rides on the `Authorization: Bearer` header
 * (see lib/auth.tsx), not cookies, which is what makes this cross-origin setup
 * work without third-party-cookie problems.
 */
export const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

/** Prefix an API path with the API host. Pass paths starting with `/api`. */
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}
