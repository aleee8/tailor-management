import React, { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Scissors, Lock, Barcode, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type AuthUser =
  | { role: "admin" }
  | { role: "worker"; workerId: number; workerName: string };

export default function Login() {
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();

  // Focus on mount — barcode scanner can fire immediately
  useEffect(() => { inputRef.current?.focus(); }, []);

  // Auto-detect WRK-XXX and submit immediately (barcode sends Enter after code)
  const isWorkerCode = (v: string) => /^WRK-?\d+$/i.test(v.trim());

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const code = value.trim();
    if (!code) return;

    setLoading(true);
    setError(null);

    try {
      const isWorker = isWorkerCode(code);
      const body = isWorker
        ? { workerCode: code }
        : { password: code };

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "فشل تسجيل الدخول");
        setValue("");
        return;
      }

      const user: AuthUser = await res.json();
      queryClient.setQueryData(["auth", "me"], user);

      if (user.role === "worker") {
        navigate(`/worker/${user.workerId}`);
      } else {
        navigate("/");
      }
    } finally {
      setLoading(false);
    }
  };

  const isWorker = isWorkerCode(value);

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm space-y-8">
        {/* Logo / Title */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-primary rounded-2xl shadow-2xl mb-2">
            <Scissors className="w-10 h-10 text-primary-foreground" />
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">محل الخياطة</h1>
          <p className="text-slate-400 text-sm">نظام الإدارة</p>
        </div>

        {/* Card */}
        <div className="bg-white/5 backdrop-blur border border-white/10 rounded-2xl p-6 shadow-2xl space-y-5">
          <h2 className="text-white font-semibold text-center text-base">تسجيل الدخول</h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                {isWorker
                  ? <Barcode className="w-5 h-5 text-primary" />
                  : <Lock className="w-5 h-5" />
                }
              </div>
              <Input
                ref={inputRef}
                type={isWorker ? "text" : "password"}
                value={value}
                onChange={e => { setValue(e.target.value); setError(null); }}
                placeholder="كلمة المرور أو امسح بطاقتك"
                className="pr-10 h-12 text-center bg-white/10 border-white/20 text-white placeholder:text-slate-400 focus:border-primary text-base"
                autoComplete="current-password"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                disabled={loading}
              />
            </div>

            {/* Hint label */}
            {value && (
              <p className={`text-xs text-center ${isWorker ? "text-primary" : "text-slate-400"}`}>
                {isWorker ? `تسجيل دخول كعامل` : "تسجيل دخول كمدير"}
              </p>
            )}

            {error && (
              <div className="flex items-center gap-2 text-rose-400 text-sm bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            <Button
              type="submit"
              className="w-full h-12 text-base gap-2"
              disabled={loading || !value.trim()}
            >
              {loading
                ? <Loader2 className="w-5 h-5 animate-spin" />
                : "دخول"
              }
            </Button>
          </form>
        </div>

        <div className="text-center space-y-1">
          <p className="text-slate-500 text-xs">العمال: امسح الباركود أو اكتب <span style={{ fontFamily: "Arial, sans-serif" }} className="text-slate-300 font-bold">WRK-012</span></p>
          <p className="text-slate-600 text-xs">
            كلمة المرور الافتراضية للمدير:{" "}
            <span className="text-slate-300 font-bold tracking-widest select-all" style={{ fontFamily: "Arial, sans-serif" }}>admin</span>
          </p>
        </div>
      </div>
    </div>
  );
}
