import React from "react";
import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, 
  Package, 
  Users, 
  HardHat, 
  Wallet, 
  BarChart3, 
  ScanLine,
  Menu,
  Scissors,
  LogOut,
  Trash2,
  AlertTriangle,
  Printer,
  Ruler,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useCurrency, type Currency } from "@/lib/currency";
import { useAuth } from "@/lib/auth";
import { getStoredToken } from "@/lib/auth";
import { getPaperWidthMm, setPaperWidthMm } from "@/components/print-label";
import { useQueryClient } from "@tanstack/react-query";
import { apiUrl } from "@/lib/api-base";

const NAV_ITEMS = [
  { href: "/", label: "لوحة التحكم", icon: LayoutDashboard },
  { href: "/orders", label: "الطلبيات", icon: Package },
  { href: "/customers", label: "الزبائن", icon: Users },
  { href: "/workers", label: "العمال", icon: HardHat },
  { href: "/payments", label: "المدفوعات", icon: Wallet },
  { href: "/reports", label: "التقارير", icon: BarChart3 },
  { href: "/scan",    label: "مسح الباركود", icon: ScanLine },
  { href: "/tafseel", label: "التفصيل",      icon: Ruler },
];

const CURRENCIES: { value: Currency; label: string; sub: string }[] = [
  { value: "LBP", label: "ل.ل", sub: "ليرة لبنانية" },
  { value: "USD", label: "$", sub: "دولار أمريكي" },
];

function CurrencyToggle() {
  const { currency, setCurrency } = useCurrency();
  return (
    <div className="flex rounded-xl overflow-hidden border border-sidebar-border">
      {CURRENCIES.map((c) => (
        <button
          key={c.value}
          onClick={() => setCurrency(c.value)}
          className={cn(
            "flex-1 py-1.5 text-xs font-bold transition-colors",
            currency === c.value
              ? "bg-sidebar-primary text-sidebar-primary-foreground"
              : "text-sidebar-foreground/60 hover:bg-sidebar-accent/50"
          )}
          title={c.sub}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}

function LogoutButton() {
  const { logout } = useAuth();
  return (
    <button
      onClick={async () => { await logout(); window.location.href = "/login"; }}
      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground transition-colors"
    >
      <LogOut className="w-4 h-4" />
      تسجيل الخروج
    </button>
  );
}

function PaperWidthDialog() {
  const [open, setOpen] = React.useState(false);
  const [width, setWidth] = React.useState<58 | 80>(() => getPaperWidthMm());

  function handleSelect(w: 58 | 80) {
    setPaperWidthMm(w);
    setWidth(w);
    setOpen(false);
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground transition-colors"
      >
        <Printer className="w-4 h-4" />
        ورق الطابعة: {width}mm
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="max-w-xs">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Printer className="w-4 h-4" />
              عرض ورق الطابعة
            </DialogTitle>
            <DialogDescription>
              اختر عرض ورق طابعة الفواتير. الأكثر شيوعاً للطابعات الحرارية هو 80mm.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-1">
            {([80, 58] as const).map((w) => (
              <button
                key={w}
                onClick={() => handleSelect(w)}
                className={cn(
                  "w-full flex items-center gap-3 p-3 rounded-lg border transition-colors text-right",
                  width === w
                    ? "border-sidebar-primary bg-sidebar-primary/10 font-semibold"
                    : "border-border hover:bg-muted/40"
                )}
              >
                <span className="font-mono font-bold text-lg w-14">{w}mm</span>
                <span className="text-sm text-muted-foreground">
                  {w === 80 ? "الأكثر شيوعاً — طابعات 80mm" : "الحجم الصغير — طابعات 58mm"}
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ResetDataDialog() {
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [done, setDone] = React.useState(false);

  const [sel, setSel] = React.useState({
    orders: true,
    workerHours: true,
    customers: false,
    workers: false,
  });

  const noneSelected = !sel.orders && !sel.workerHours && !sel.customers && !sel.workers;

  function toggle(k: keyof typeof sel) {
    setSel(p => ({ ...p, [k]: !p[k] }));
  }

  async function handleReset() {
    setLoading(true);
    setError("");
    try {
      const token = getStoredToken();
      const res = await fetch(apiUrl("/api/admin/reset"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(sel),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? "فشل الحذف");
      }
      await queryClient.invalidateQueries();
      setDone(true);
    } catch (e: any) {
      setError(e.message ?? "حدث خطأ");
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setOpen(false);
    setConfirm(false);
    setError("");
    setDone(false);
    setSel({ orders: true, workerHours: true, customers: false, workers: false });
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors"
      >
        <Trash2 className="w-4 h-4" />
        مسح البيانات
      </button>

      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent dir="rtl" className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-500">
              <AlertTriangle className="w-5 h-5" />
              مسح البيانات
            </DialogTitle>
            <DialogDescription>
              اختر ما تريد حذفه. هذا الإجراء <strong>لا يمكن التراجع عنه</strong>.
            </DialogDescription>
          </DialogHeader>

          {done ? (
            <div className="py-6 text-center">
              <p className="text-emerald-500 font-semibold text-lg">✓ تم المسح بنجاح</p>
              <p className="text-muted-foreground text-sm mt-1">تم حذف البيانات المختارة</p>
            </div>
          ) : (
            <>
              <div className="space-y-3 py-2">
                {([
                  { key: "orders",      label: "الطلبيات والمدفوعات", desc: "كل الطلبيات ومبالغ الدفع" },
                  { key: "workerHours", label: "ساعات العمال",         desc: "سجل ساعات العمل والرواتب" },
                  { key: "customers",   label: "الزبائن",               desc: "جميع بيانات الزبائن" },
                  { key: "workers",     label: "العمال",                desc: "جميع بيانات العمال" },
                ] as { key: keyof typeof sel; label: string; desc: string }[]).map(item => (
                  <div
                    key={item.key}
                    onClick={() => toggle(item.key)}
                    className={cn(
                      "flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                      sel[item.key] ? "border-rose-500/50 bg-rose-500/5" : "border-border hover:bg-muted/40"
                    )}
                  >
                    <Checkbox
                      checked={sel[item.key]}
                      onCheckedChange={() => toggle(item.key)}
                      className="mt-0.5"
                    />
                    <div>
                      <p className="font-medium text-sm">{item.label}</p>
                      <p className="text-xs text-muted-foreground">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div
                onClick={() => setConfirm(p => !p)}
                className={cn(
                  "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors mt-1",
                  confirm ? "border-rose-500 bg-rose-500/10" : "border-dashed border-border hover:bg-muted/30"
                )}
              >
                <Checkbox checked={confirm} onCheckedChange={() => setConfirm(p => !p)} />
                <p className="text-sm font-medium">أفهم أن هذا الإجراء لا يمكن التراجع عنه</p>
              </div>

              {error && <p className="text-rose-500 text-sm text-center">{error}</p>}
            </>
          )}

          <DialogFooter className="gap-2 flex-row-reverse sm:flex-row-reverse">
            <Button variant="outline" onClick={handleClose} disabled={loading}>
              {done ? "إغلاق" : "إلغاء"}
            </Button>
            {!done && (
              <Button
                variant="destructive"
                onClick={handleReset}
                disabled={loading || !confirm || noneSelected}
              >
                {loading ? "جار الحذف..." : "حذف نهائي"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SidebarContent({ currentLocation, onNavigate }: { currentLocation: string, onNavigate?: () => void }) {
  return (
    <div className="flex flex-col h-full bg-gradient-to-b from-sidebar to-sidebar/95 border-l border-sidebar-border text-sidebar-foreground">
      <div className="p-6 flex items-center gap-3 border-b border-sidebar-border/60">
        <div className="bg-sidebar-primary text-sidebar-primary-foreground p-2.5 rounded-2xl shadow-lg shadow-black/20">
          <Scissors className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-sidebar-primary tracking-tight">محل الخياطة</h1>
          <p className="text-xs text-sidebar-foreground/70">نظام الإدارة</p>
        </div>
      </div>

      <nav className="flex-1 px-4 space-y-1 mt-4">
        {NAV_ITEMS.map((item) => {
          const isActive = currentLocation === item.href || (item.href !== "/" && currentLocation.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 px-3 py-3 rounded-xl transition-colors font-medium",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                  : "hover:bg-sidebar-accent/50 text-sidebar-foreground/80 hover:text-sidebar-foreground"
              )}
            >
              <item.icon className={cn("w-5 h-5", isActive && "text-sidebar-primary")} />
              {item.label}
              {isActive && <span className="mr-auto w-1.5 h-1.5 rounded-full bg-sidebar-primary" />}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-sidebar-border space-y-3">
        <CurrencyToggle />
        <PaperWidthDialog />
        <LogoutButton />
        <ResetDataDialog />
        <div className="text-xs text-sidebar-foreground/50 text-center">
          الإصدار 1.0.0
        </div>
      </div>
    </div>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [isMobileOpen, setIsMobileOpen] = React.useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground flex w-full">
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-64 fixed inset-y-0 right-0 z-20">
        <SidebarContent currentLocation={location} />
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:mr-64 flex flex-col min-h-screen transition-all">
        {/* Mobile Header */}
        <header className="md:hidden flex items-center justify-between p-4 bg-gradient-to-l from-sidebar to-sidebar/95 text-sidebar-foreground border-b-2 border-sidebar-primary/40 shadow-md sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <div className="bg-sidebar-primary text-sidebar-primary-foreground p-1.5 rounded-xl">
              <Scissors className="w-4 h-4" />
            </div>
            <span className="font-bold text-sidebar-primary">محل الخياطة</span>
          </div>
          <Sheet open={isMobileOpen} onOpenChange={setIsMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="text-sidebar-foreground hover:bg-sidebar-accent">
                <Menu className="w-6 h-6" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="p-0 w-64 border-l-0">
              <SidebarContent currentLocation={location} onNavigate={() => setIsMobileOpen(false)} />
            </SheetContent>
          </Sheet>
        </header>

        <div className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full">
          {children}
        </div>
      </main>
    </div>
  );
}