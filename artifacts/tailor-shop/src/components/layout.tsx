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
  LogOut
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useCurrency, type Currency } from "@/lib/currency";
import { useAuth } from "@/lib/auth";

const NAV_ITEMS = [
  { href: "/", label: "لوحة التحكم", icon: LayoutDashboard },
  { href: "/orders", label: "الطلبيات", icon: Package },
  { href: "/customers", label: "الزبائن", icon: Users },
  { href: "/workers", label: "العمال", icon: HardHat },
  { href: "/payments", label: "المدفوعات", icon: Wallet },
  { href: "/reports", label: "التقارير", icon: BarChart3 },
  { href: "/scan", label: "مسح الباركود", icon: ScanLine },
];

const CURRENCIES: { value: Currency; label: string; sub: string }[] = [
  { value: "LBP", label: "ل.ل", sub: "ليرة لبنانية" },
  { value: "USD", label: "$", sub: "دولار أمريكي" },
];

function CurrencyToggle() {
  const { currency, setCurrency } = useCurrency();
  return (
    <div className="flex rounded-lg overflow-hidden border border-sidebar-border">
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
      className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground transition-colors"
    >
      <LogOut className="w-4 h-4" />
      تسجيل الخروج
    </button>
  );
}

function SidebarContent({ currentLocation, onNavigate }: { currentLocation: string, onNavigate?: () => void }) {
  return (
    <div className="flex flex-col h-full bg-sidebar border-l border-sidebar-border text-sidebar-foreground">
      <div className="p-6 flex items-center gap-3">
        <div className="bg-sidebar-primary text-sidebar-primary-foreground p-2 rounded-lg">
          <Scissors className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-sidebar-primary">محل الخياطة</h1>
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
                "flex items-center gap-3 px-3 py-3 rounded-md transition-colors font-medium",
                isActive 
                  ? "bg-sidebar-accent text-sidebar-accent-foreground" 
                  : "hover:bg-sidebar-accent/50 text-sidebar-foreground/80 hover:text-sidebar-foreground"
              )}
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-sidebar-border space-y-3">
        <CurrencyToggle />
        <LogoutButton />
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
        <header className="md:hidden flex items-center justify-between p-4 bg-sidebar text-sidebar-foreground border-b border-sidebar-border sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <Scissors className="w-5 h-5 text-sidebar-primary" />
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