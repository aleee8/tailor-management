import React, { createContext, useContext } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { apiUrl } from "@/lib/api-base";

const TOKEN_KEY = "tailor_auth_token";

export type AuthUser =
  | { role: "admin" }
  | { role: "reception" }
  | { role: "worker" }
  | { role: "delivery" };

export function getStoredToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function storeToken(token: string): void {
  try { localStorage.setItem(TOKEN_KEY, token); } catch {}
}
export function clearToken(): void {
  try { localStorage.removeItem(TOKEN_KEY); } catch {}
}

// Register token getter at module load — all generated hooks include Bearer header
setAuthTokenGetter(() => getStoredToken());

async function fetchMe(): Promise<AuthUser> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(apiUrl("/api/auth/me"), { headers });
  if (!res.ok) throw new Error("unauthenticated");
  return res.json();
}

const AuthContext = createContext<{
  user: AuthUser | null | undefined;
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
    await fetch(apiUrl("/api/auth/logout"), { method: "POST", headers }).catch(() => {});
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
