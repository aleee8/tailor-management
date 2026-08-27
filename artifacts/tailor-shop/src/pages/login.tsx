import React, { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Scissors, Lock, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { storeToken } from "@/lib/auth";
import { apiUrl } from "@/lib/api-base";

type AuthUser =
  | { role: "admin" }
  | { role: "reception" }
  | { role: "worker" }
  | { role: "delivery" };

const ROLE_LABELS: Record<string, string> = {
  admin:     "مدير",
  reception: "استلام",
  worker:    "عامل",
  delivery:  "توصيل",
};

export default function Login() {
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();

  useEffect(() => { inputRef.current?.focus(); }, []);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const password = value.trim();
    if (!password) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(apiUrl("/api/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "كلمة المرور غير صحيحة");
        setValue("");
        return;
      }

      const user: AuthUser & { token: string } = await res.json();
      storeToken(user.token);
      queryClient.setQueryData(["auth", "me"], user);

      if (user.role === "admin")     navigate("/");
      else if (user.role === "reception") navigate("/reception");
      else if (user.role === "delivery")  navigate("/delivery");
      else navigate("/work");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center space-y-2">
          <div className="relative inline-flex items-center justify-center w-20 h-20 bg-primary rounded-2xl shadow-lg border-2 border-secondary/40 mb-2">
            <Scissors className="w-10 h-10 text-secondary" />
            <span className="absolute -top-1 -left-1 w-3.5 h-3.5 bg-secondary rounded-full ring-2 ring-slate-900" />
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">محل الخياطة</h1>
          <p className="text-slate-400 text-sm">نظام الإدارة</p>
        </div>

        <div className="bg-white/5 backdrop-blur border border-white/10 rounded-2xl p-6 shadow-xl space-y-5">
          <h2 className="text-white font-semibold text-center text-base">تسجيل الدخول</h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <Input
                ref={inputRef}
                type="password"
                value={value}
                onChange={e => { setValue(e.target.value); setError(null); }}
                placeholder="كلمة المرور"
                className="pr-10 h-12 text-center rounded-xl bg-white/10 border-white/20 text-white placeholder:text-slate-400 focus:border-primary text-base"
                autoComplete="current-password"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                disabled={loading}
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 text-rose-400 text-sm bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            <Button
              type="submit"
              className="w-full h-12 text-base gap-2 rounded-xl bg-gradient-to-l from-primary to-primary/85 border-0 shadow-md shadow-primary/20 hover:shadow-lg transition-shadow"
              disabled={loading || !value.trim()}
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "دخول"}
            </Button>
          </form>
        </div>

        {/* Password hints — dev only, never shown in production */}
        {import.meta.env.DEV && (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 shadow-lg space-y-2 text-xs" dir="rtl">
            {[
              { label: "مدير",   hint: "admin",     color: "text-amber-400" },
              { label: "استلام", hint: "reception",  color: "text-sky-400" },
              { label: "عامل",   hint: "worker",     color: "text-emerald-400" },
              { label: "توصيل",  hint: "delivery",   color: "text-orange-400" },
            ].map(r => (
              <div key={r.label} className="flex items-center justify-between">
                <span className="text-slate-400">{r.label}:</span>
                <span className={`font-mono font-bold tracking-widest select-all ${r.color}`}>{r.hint}</span>
              </div>
            ))}
            <p className="text-slate-600 text-center pt-1">غيّر كلمات المرور من الـ Secrets</p>
          </div>
        )}
      </div>
    </div>
  );
}
