import React, { createContext, useContext } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

export type AuthUser =
  | { role: "admin" }
  | { role: "worker"; workerId: number; workerName: string };

const AuthContext = createContext<{
  user: AuthUser | null | undefined; // undefined = loading
  logout: () => Promise<void>;
} | null>(null);

async function fetchMe(): Promise<AuthUser> {
  const res = await fetch("/api/auth/me", { credentials: "include" });
  if (!res.ok) throw new Error("unauthenticated");
  return res.json();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const { data: user, isLoading } = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: fetchMe,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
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
