import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useGetDailyReport, useGetStatusBreakdown, useGetTopCustomers } from "@workspace/api-client-react";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatOrderAmount } from "@/lib/currency";
import { getStoredToken } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import {
  TrendingUp, TrendingDown, DollarSign, Wallet, AlertCircle,
  HardHat, Users, Package, CheckCircle2, BarChart2, Clock,
} from "lucide-react";

// ─── helpers ──────────────────────────────────────────────────────────────────

function isoToday() {
  return new Date().toISOString().split("T")[0];
}
function isoOffset(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}
function weekStart() {
  const d = new Date();
  d.setDate(d.getDate() - d.getDay());
  return d.toISOString().split("T")[0];
}
function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}
function yearStart() {
  return `${new Date().getFullYear()}-01-01`;
}

async function apiFetch(path: string) {
  const token = getStoredToken();
  const res = await fetch(path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error("fetch failed");
  return res.json();
}

function useReportQuery(key: string, path: string, from: string, to: string) {
  return useQuery({
    queryKey: [key, from, to],
    queryFn: () => apiFetch(`/api/${path}${path.includes("?") ? "&" : "?"}from=${from}&to=${to}`),
  });
}

// ─── sub-components ───────────────────────────────────────────────────────────

const PIE_COLORS = ["#f59e0b", "#3b82f6", "#10b981", "#64748b"];
const STATUS_NAMES = ["معلقة", "قيد التنفيذ", "جاهزة", "تم التسليم"];

function KpiCard({
  title, value, icon: Icon, color, bg, sub,
}: {
  title: string; value: React.ReactNode; icon: React.ElementType;
  color: string; bg: string; sub?: React.ReactNode;
}) {
  return (
    <Card className="rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
      <CardContent className="p-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground mb-1">{title}</p>
          <p className={`text-xl font-bold leading-tight ${color}`}>{value}</p>
          {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
        </div>
        <div className={`shrink-0 p-2.5 rounded-xl ${bg}`}>
          <Icon className={`w-5 h-5 ${color}`} />
        </div>
      </CardContent>
    </Card>
  );
}

// USD and LBP orders are never summed together — LBP amounts are stored as raw
// ل.ل, not a USD-equivalent — so every money figure here shows both currencies
// side by side instead of one blended number.
function Dual({ usd, lbp }: { usd: number; lbp: number }) {
  if (!usd && !lbp) return <>{formatOrderAmount(0, "USD")}</>;
  return (
    <span className="inline-flex flex-col">
      {!!usd && <span>{formatOrderAmount(usd, "USD")}</span>}
      {!!lbp && <span className="text-sm">{formatOrderAmount(lbp, "LBP")}</span>}
    </span>
  );
}

// Compact one-line version of Dual, for use inside a KpiCard's small "sub" label.
function dualInline(usd: number, lbp: number): string {
  const parts = [];
  if (usd) parts.push(formatOrderAmount(usd, "USD"));
  if (lbp) parts.push(formatOrderAmount(lbp, "LBP"));
  return parts.length ? parts.join(" · ") : formatOrderAmount(0, "USD");
}

// Money series are named "...USD"/"...LBP" (see the dataKeys below) — format
// each using its own currency instead of guessing from the label text.
function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border shadow-lg p-3 rounded-lg text-sm" dir="rtl">
      <p className="font-bold border-b pb-1 mb-2 text-xs text-muted-foreground">{label}</p>
      {payload.map((e: any, i: number) => {
        const key = String(e.dataKey ?? "");
        const display = key.endsWith("USD") ? formatOrderAmount(e.value, "USD")
          : key.endsWith("LBP") ? formatOrderAmount(e.value, "LBP")
          : e.value;
        return (
          <p key={i} className="flex justify-between gap-4 py-0.5" style={{ color: e.color }}>
            <span>{e.name}:</span>
            <span className="font-bold">{display}</span>
          </p>
        );
      })}
    </div>
  );
}

// ─── main page ────────────────────────────────────────────────────────────────

type Preset = "today" | "week" | "month" | "year" | "custom";

export default function Reports() {
  // ── date range state ──
  const [preset, setPreset] = useState<Preset>("month");
  const [customFrom, setCustomFrom] = useState(isoOffset(-30));
  const [customTo,   setCustomTo]   = useState(isoToday());

  const { from, to } = useMemo(() => {
    switch (preset) {
      case "today":  return { from: isoToday(),    to: isoToday() };
      case "week":   return { from: weekStart(),   to: isoToday() };
      case "month":  return { from: monthStart(),  to: isoToday() };
      case "year":   return { from: yearStart(),   to: isoToday() };
      case "custom": return { from: customFrom,    to: customTo   };
    }
  }, [preset, customFrom, customTo]);

  // ── queries ──
  const { data: financial, isLoading: finLoading }   = useReportQuery("financial",         "reports/financial",         from, to);
  const { data: trend,     isLoading: trendLoading } = useReportQuery("orders-trend",      "reports/orders-trend",      from, to);
  const { data: workers,   isLoading: wrkLoading }   = useReportQuery("worker-perf",       "reports/worker-performance", from, to);
  const { data: breakdown, isLoading: bdLoading }    = useReportQuery("status-breakdown",  "reports/status-breakdown",  from, to);
  const { data: topCust,   isLoading: custLoading }  = useReportQuery("top-customers",     "reports/top-customers?limit=10", from, to);

  // ── derived ──
  const pieData = useMemo(() => {
    if (!breakdown) return [];
    return [
      { name: STATUS_NAMES[0], value: breakdown.pending },
      { name: STATUS_NAMES[1], value: breakdown.inProgress },
      { name: STATUS_NAMES[2], value: breakdown.ready },
      { name: STATUS_NAMES[3], value: breakdown.delivered },
    ].filter(d => d.value > 0);
  }, [breakdown]);

  const trendData = useMemo(() =>
    (trend ?? []).map((r: any) => ({
      ...r,
      date: formatDate(r.date),
    }))
  , [trend]);

  const PRESETS: { key: Preset; label: string }[] = [
    { key: "today", label: "اليوم" },
    { key: "week",  label: "هذا الأسبوع" },
    { key: "month", label: "هذا الشهر" },
    { key: "year",  label: "هذه السنة" },
    { key: "custom",label: "مخصص" },
  ];

  // ── KPI cards data ──
  // netProfit is collections minus wages, computed per currency — workers can
  // be paid in $ or ل.ل depending on the entry.
  const fin = financial ?? {};
  const profitUSD   = fin.netProfitUSD ?? 0;
  const profitLBP   = fin.netProfitLBP ?? 0;
  const profitNeg   = profitUSD < 0 || profitLBP < 0;
  const profitColor = profitNeg ? "text-rose-500" : "text-emerald-600";
  const profitBg    = profitNeg ? "bg-rose-500/10" : "bg-emerald-600/10";
  const ProfitIcon  = profitNeg ? TrendingDown : TrendingUp;

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">التقارير والإحصائيات</h1>
      </div>

      {/* ── Date filter bar ── */}
      <Card className="rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map(p => (
              <Button
                key={p.key}
                size="sm"
                variant={preset === p.key ? "default" : "outline"}
                className="rounded-xl"
                onClick={() => setPreset(p.key)}
              >
                {p.label}
              </Button>
            ))}
            {preset === "custom" && (
              <div className="flex items-center gap-2 mr-2">
                <Input
                  type="date" value={customFrom}
                  onChange={e => setCustomFrom(e.target.value)}
                  className="h-8 w-36 text-sm rounded-lg"
                />
                <span className="text-muted-foreground text-sm">←</span>
                <Input
                  type="date" value={customTo}
                  onChange={e => setCustomTo(e.target.value)}
                  className="h-8 w-36 text-sm rounded-lg"
                />
              </div>
            )}
            <span className="text-xs text-muted-foreground mr-auto">
              {formatDate(from)} — {formatDate(to)}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* ── Financial KPIs ── */}
      {finLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          <KpiCard title="إجمالي الطلبيات"  value={String(fin.totalOrders ?? 0)}       icon={Package}     color="text-blue-500"    bg="bg-blue-500/10"    />
          <KpiCard title="تم التسليم"        value={String(fin.deliveredCount ?? 0)}     icon={CheckCircle2} color="text-slate-500"   bg="bg-slate-500/10"   />
          <KpiCard title="إجمالي الإيراد"   value={<Dual usd={fin.totalRevenueUSD ?? 0} lbp={fin.totalRevenueLBP ?? 0} />} icon={DollarSign}  color="text-amber-600 dark:text-amber-400"      bg="bg-amber-500/10"     />
          <KpiCard title="المبلغ المحصّل"    value={<Dual usd={fin.totalCollectedUSD ?? 0} lbp={fin.totalCollectedLBP ?? 0} />} icon={Wallet}   color="text-emerald-500" bg="bg-emerald-500/10" />
          <KpiCard title="الديون المتبقية"  value={<Dual usd={fin.outstandingDebtUSD ?? 0} lbp={fin.outstandingDebtLBP ?? 0} />} icon={AlertCircle} color="text-rose-500" bg="bg-rose-500/10"  sub={`رواتب: ${dualInline(fin.totalWagesUSD ?? 0, fin.totalWagesLBP ?? 0)}`} />
          <KpiCard title="صافي الربح"       value={<Dual usd={profitUSD} lbp={profitLBP} />} icon={ProfitIcon}  color={profitColor}      bg={profitBg}          />
        </div>
      )}

      {/* ── Charts row ── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Orders trend */}
        <Card className="lg:col-span-3 rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <span className="bg-primary/10 rounded-full p-1.5 flex items-center justify-center">
                <BarChart2 className="w-4 h-4 text-primary" />
              </span>
              حركة الطلبيات والمبالغ
            </CardTitle>
            <CardDescription>الطلبيات الجديدة، المُسلَّمة والمبالغ المحصّلة يومياً</CardDescription>
          </CardHeader>
          <CardContent>
            {trendLoading ? <Skeleton className="h-64 w-full" /> : trendData.length === 0 ? (
              <div className="flex items-center justify-center h-64 text-muted-foreground border-2 border-dashed rounded-lg text-sm">
                لا توجد بيانات في هذه الفترة
              </div>
            ) : (
              <div className="h-64" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trendData} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                    <YAxis yAxisId="orders" orientation="right" tick={{ fontSize: 10 }} width={28} />
                    <YAxis yAxisId="money" orientation="left" tick={{ fontSize: 10 }} width={28} hide />
                    <Tooltip content={<ChartTooltip />} />
                    <Legend formatter={v => <span style={{ fontSize: 11 }}>{v}</span>} />
                    <Bar yAxisId="orders" dataKey="newOrders"       name="طلبيات جديدة" fill="#3b82f6" radius={[3,3,0,0]} />
                    <Bar yAxisId="orders" dataKey="deliveredOrders" name="تم التسليم"    fill="#10b981" radius={[3,3,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Status pie */}
        <Card className="lg:col-span-2 rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <span className="bg-amber-500/10 rounded-full p-1.5 flex items-center justify-center">
                <Clock className="w-4 h-4 text-amber-500" />
              </span>
              توزيع الحالات
            </CardTitle>
            <CardDescription>حالة الطلبيات في الفترة المختارة</CardDescription>
          </CardHeader>
          <CardContent>
            {bdLoading ? <Skeleton className="h-64 w-full" /> : pieData.length === 0 ? (
              <div className="flex items-center justify-center h-64 text-muted-foreground border-2 border-dashed rounded-lg text-sm">
                لا توجد بيانات
              </div>
            ) : (
              <div className="h-64" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                      {pieData.map((_: any, i: number) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                    <Legend formatter={v => <span style={{ fontSize: 11 }}>{v}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Revenue vs Wages line chart ── */}
      <Card className="rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <span className="bg-emerald-600/10 rounded-full p-1.5 flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </span>
            الإيراد المحصّل يومياً
          </CardTitle>
          <CardDescription>المبلغ المحصّل مقابل إجمالي سعر الطلبيات يومياً</CardDescription>
        </CardHeader>
        <CardContent>
          {trendLoading ? <Skeleton className="h-56 w-full" /> : trendData.length === 0 ? (
            <div className="flex items-center justify-center h-56 text-muted-foreground border-2 border-dashed rounded-lg text-sm">
              لا توجد بيانات في هذه الفترة
            </div>
          ) : (
            <div className="h-56" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis yAxisId="usd" tick={{ fontSize: 10 }} width={36} />
                  <YAxis yAxisId="lbp" orientation="right" tick={{ fontSize: 10 }} width={48} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend formatter={v => <span style={{ fontSize: 11 }}>{v}</span>} />
                  <Line yAxisId="usd" type="monotone" dataKey="revenueUSD"   name="الإيراد ($)"    stroke="#3b82f6" strokeWidth={2} dot={false} />
                  <Line yAxisId="usd" type="monotone" dataKey="collectedUSD" name="المحصّل ($)"     stroke="#10b981" strokeWidth={2} dot={false} />
                  <Line yAxisId="lbp" type="monotone" dataKey="revenueLBP"   name="الإيراد (ل.ل)"  stroke="#3b82f6" strokeWidth={2} strokeDasharray="4 3" dot={false} />
                  <Line yAxisId="lbp" type="monotone" dataKey="collectedLBP" name="المحصّل (ل.ل)"   stroke="#10b981" strokeWidth={2} strokeDasharray="4 3" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Worker performance ── */}
      <Card className="rounded-2xl border-border/60 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <span className="bg-blue-500/10 rounded-full p-1.5 flex items-center justify-center">
              <HardHat className="w-4 h-4 text-blue-500" />
            </span>
            أداء العمال
          </CardTitle>
          <CardDescription>إحصائيات كل عامل في الفترة المختارة</CardDescription>
        </CardHeader>
        <CardContent>
          {wrkLoading ? <Skeleton className="h-40 w-full" /> : !workers?.length ? (
            <p className="text-center text-muted-foreground py-8 text-sm">لا توجد بيانات</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="py-2 px-3 font-medium">العامل</th>
                    <th className="py-2 px-3 font-medium text-center">الطلبيات</th>
                    <th className="py-2 px-3 font-medium text-center">القطع</th>
                    <th className="py-2 px-3 font-medium">الإيراد</th>
                    <th className="py-2 px-3 font-medium">المحصّل</th>
                    <th className="py-2 px-3 font-medium">الراتب</th>
                    <th className="py-2 px-3 font-medium">الساعات</th>
                    <th className="py-2 px-3 font-medium">الربح</th>
                  </tr>
                </thead>
                <tbody>
                  {workers.map((w: any) => {
                    const profitPos = w.profitUSD >= 0 && w.profitLBP >= 0;
                    return (
                      <tr key={w.workerId} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                        <td className="py-2.5 px-3 font-semibold">
                          <div className="flex items-center gap-2">
                            <span className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                              {(w.workerName || "?").charAt(0)}
                            </span>
                            <span className="truncate">{w.workerName}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <Badge variant="outline" className="text-xs">{w.ordersCount}</Badge>
                        </td>
                        <td className="py-2.5 px-3 text-center text-muted-foreground">{w.pieces}</td>
                        <td className="py-2.5 px-3 text-blue-600"><Dual usd={w.revenueUSD} lbp={w.revenueLBP} /></td>
                        <td className="py-2.5 px-3 text-emerald-600"><Dual usd={w.collectedUSD} lbp={w.collectedLBP} /></td>
                        <td className="py-2.5 px-3 text-rose-500"><Dual usd={w.wagesUSD} lbp={w.wagesLBP} /></td>
                        <td className="py-2.5 px-3 text-muted-foreground">{Number(w.hours).toFixed(1)}h</td>
                        <td className={`py-2.5 px-3 font-bold ${profitPos ? "text-emerald-600" : "text-rose-500"}`}>
                          <Dual usd={w.profitUSD} lbp={w.profitLBP} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {workers.length > 1 && (
                  <tfoot>
                    <tr className="border-t-2 bg-muted/20 text-xs font-bold">
                      <td className="py-2 px-3">الإجمالي</td>
                      <td className="py-2 px-3 text-center">{workers.reduce((s: number, w: any) => s + w.ordersCount, 0)}</td>
                      <td className="py-2 px-3 text-center">{workers.reduce((s: number, w: any) => s + w.pieces, 0)}</td>
                      <td className="py-2 px-3 text-blue-600"><Dual usd={workers.reduce((s: number, w: any) => s + w.revenueUSD, 0)} lbp={workers.reduce((s: number, w: any) => s + w.revenueLBP, 0)} /></td>
                      <td className="py-2 px-3 text-emerald-600"><Dual usd={workers.reduce((s: number, w: any) => s + w.collectedUSD, 0)} lbp={workers.reduce((s: number, w: any) => s + w.collectedLBP, 0)} /></td>
                      <td className="py-2 px-3 text-rose-500"><Dual usd={workers.reduce((s: number, w: any) => s + w.wagesUSD, 0)} lbp={workers.reduce((s: number, w: any) => s + w.wagesLBP, 0)} /></td>
                      <td className="py-2 px-3 text-muted-foreground">{workers.reduce((s: number, w: any) => s + Number(w.hours), 0).toFixed(1)}h</td>
                      <td className="py-2 px-3">
                        <Dual usd={workers.reduce((s: number, w: any) => s + w.profitUSD, 0)} lbp={workers.reduce((s: number, w: any) => s + w.profitLBP, 0)} />
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Top customers ── */}
      <Card className="rounded-2xl border-border/60 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <span className="bg-violet-500/10 rounded-full p-1.5 flex items-center justify-center">
              <Users className="w-4 h-4 text-violet-500" />
            </span>
            أفضل الزبائن
          </CardTitle>
          <CardDescription>الزبائن الأكثر طلبياً في الفترة المختارة</CardDescription>
        </CardHeader>
        <CardContent>
          {custLoading ? <Skeleton className="h-40 w-full" /> : !topCust?.filter((c: any) => c.totalOrders > 0).length ? (
            <p className="text-center text-muted-foreground py-8 text-sm">لا توجد بيانات</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="py-2 px-3 font-medium">#</th>
                    <th className="py-2 px-3 font-medium">الزبون</th>
                    <th className="py-2 px-3 font-medium text-center">الطلبيات</th>
                    <th className="py-2 px-3 font-medium">إجمالي الفاتورة</th>
                    <th className="py-2 px-3 font-medium">المدفوع</th>
                    <th className="py-2 px-3 font-medium">المتبقي</th>
                  </tr>
                </thead>
                <tbody>
                  {topCust.filter((c: any) => c.totalOrders > 0).map((c: any, i: number) => {
                    const remainingUSD = c.totalSpentUSD - c.totalPaidUSD;
                    const remainingLBP = c.totalSpentLBP - c.totalPaidLBP;
                    const hasRemaining = remainingUSD > 0 || remainingLBP > 0;
                    return (
                      <tr key={c.customerId} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                        <td className="py-2.5 px-3 text-muted-foreground font-mono text-xs">{i + 1}</td>
                        <td className="py-2.5 px-3 font-semibold">
                          <div className="flex items-center gap-2">
                            <span className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                              {(c.customerName || "?").charAt(0)}
                            </span>
                            <span className="truncate">{c.customerName}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <Badge variant="outline" className="text-xs">{c.totalOrders}</Badge>
                        </td>
                        <td className="py-2.5 px-3 text-blue-600"><Dual usd={c.totalSpentUSD} lbp={c.totalSpentLBP} /></td>
                        <td className="py-2.5 px-3 text-emerald-600"><Dual usd={c.totalPaidUSD} lbp={c.totalPaidLBP} /></td>
                        <td className={`py-2.5 px-3 font-medium ${hasRemaining ? "text-rose-500" : "text-muted-foreground"}`}>
                          {hasRemaining ? <Dual usd={Math.max(remainingUSD, 0)} lbp={Math.max(remainingLBP, 0)} /> : "✓"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
