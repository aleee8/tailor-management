import React, { createContext, useContext } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { setAuthTokenGetter } from "@workspace/api-client-react";

const TOKEN_KEY = "tailor_auth_token";

export type AuthUser =
  | { role: "admin" }
  | { role: "worker"; workerId: number; workerName: string };

/** Read the stored token (localStorage) */
export function getStoredToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

/** Save the token after login */
export function storeToken(token: string): void {
  try { localStorage.setItem(TOKEN_KEY, token); } catch { /* noop */ }
}

/** Clear the token on logout */
export function clearToken(): void {
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* noop */ }
}

// ── Register the token getter immediately at module load time ──
// This ensures ALL generated API hooks include the Bearer header from the first call.
setAuthTokenGetter(() => getStoredToken());

/** Fetch current user — always sends token via Authorization header */
async function fetchMe(): Promise<AuthUser> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch("/api/auth/me", { headers });
  if (!res.ok) throw new Error("unauthenticated");
  return res.json();
}

const AuthContext = createContext<{
  user: AuthUser | null | undefined; // undefined = loading
  logout: () => Promise<void>;
} | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const { data: user, isLoading } = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: fetchMe,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const logout = async () => {
    const token = getStoredToken();
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    await fetch("/api/auth/logout", { method: "POST", headers }).catch(() => {});
    clearToken();
    queryClient.setQueryData(["auth", "me"], null);
    queryClient.clear();
  };

  return (
    <AuthContext.Provider value={{ user: isLoading ? undefined : (user ?? null), logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
