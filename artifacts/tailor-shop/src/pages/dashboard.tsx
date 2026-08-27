import React from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import {
  useGetDashboardSummary,
  useGetRecentOrders,
  useGetWorkerStats,
  OrderStatus
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/utils";
import { formatOrderAmount } from "@/lib/currency";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";
import { getStoredToken } from "@/lib/auth";
import { Package, Clock, CheckCircle2, CheckSquare, Coins, ArrowUpRight, ArrowDownRight, AlertTriangle, ChevronLeft, TrendingUp, Truck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { apiUrl } from "@/lib/api-base";

type DeliveryStats = {
  ordersAddedThisMonth: number;
  ordersAddedTotal: number;
  confirmedThisMonth: number;
  collectedThisMonthUSD: number;
  collectedThisMonthLBP: number;
};

async function fetchDeliveryStats(): Promise<DeliveryStats> {
  const token = getStoredToken();
  const res = await fetch(apiUrl("/api/dashboard/delivery-stats"), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error("failed");
  return res.json();
}

// USD and LBP orders are never summed together — LBP amounts are stored as raw
// ل.ل, not a USD-equivalent, so every money card here shows both currencies
// side by side instead of one blended number.
function DualCurrencyValue({ usd, lbp }: { usd: number; lbp: number }) {
  if (!usd && !lbp) return <>{formatOrderAmount(0, "USD")}</>;
  return (
    <span className="inline-flex flex-col gap-0.5">
      {!!usd && <span>{formatOrderAmount(usd, "USD")}</span>}
      {!!lbp && <span className={usd ? "text-base" : undefined}>{formatOrderAmount(lbp, "LBP")}</span>}
    </span>
  );
}

export default function Dashboard() {
  const { data: summary, isLoading: isSummaryLoading } = useGetDashboardSummary();
  const { data: recentOrders, isLoading: isOrdersLoading } = useGetRecentOrders({ limit: 5 });
  const { data: workerStats, isLoading: isWorkersLoading } = useGetWorkerStats();
  const { data: deliveryStats, isLoading: isDeliveryLoading } = useQuery({
    queryKey: ["dashboard", "delivery-stats"],
    queryFn: fetchDeliveryStats,
  });
  const s = summary as any;

  const statusCards = [
    { title: "الطلبيات المعلقة", value: summary?.totalPending ?? 0, icon: Clock, color: "text-amber-500", bg: "bg-amber-500/10" },
    { title: "قيد التنفيذ", value: summary?.totalInProgress ?? 0, icon: Package, color: "text-blue-500", bg: "bg-blue-500/10" },
    { title: "جاهزة للاستلام", value: summary?.totalReady ?? 0, icon: CheckSquare, color: "text-emerald-500", bg: "bg-emerald-500/10" },
    { title: "تم التسليم", value: summary?.totalDelivered ?? 0, icon: CheckCircle2, color: "text-slate-500", bg: "bg-slate-500/10" },
  ];

  // profit = collections minus wages, computed separately per currency —
  // workers can be paid in $ or ل.ل depending on the entry.
  const profitTodayUSD = s?.profitTodayUSD ?? 0;
  const profitTodayLBP = s?.profitTodayLBP ?? 0;
  const profitThisMonthUSD = s?.profitThisMonthUSD ?? 0;
  const profitThisMonthLBP = s?.profitThisMonthLBP ?? 0;
  const profitTodayNeg = profitTodayUSD < 0 || profitTodayLBP < 0;
  const profitMonthNeg = profitThisMonthUSD < 0 || profitThisMonthLBP < 0;

  const financialCards = [
    { title: "دخل اليوم", usd: s?.revenueTodayUSD ?? 0, lbp: s?.revenueTodayLBP ?? 0, icon: Coins, color: "text-primary", bg: "bg-primary/10", valueColor: "text-amber-600 dark:text-amber-400" },
    { title: "دخل هذا الشهر", usd: s?.revenueThisMonthUSD ?? 0, lbp: s?.revenueThisMonthLBP ?? 0, icon: ArrowUpRight, color: "text-emerald-500", bg: "bg-emerald-500/10", valueColor: "text-amber-600 dark:text-amber-400" },
    { title: "الديون المتبقية", usd: s?.outstandingDebtUSD ?? 0, lbp: s?.outstandingDebtLBP ?? 0, icon: ArrowDownRight, color: "text-rose-500", bg: "bg-rose-500/10", valueColor: "text-rose-600 dark:text-rose-400" },
    { title: "الطلبيات المتأخرة", count: summary?.overdueCount ?? 0, icon: AlertTriangle, color: "text-amber-500", bg: "bg-amber-500/10", valueColor: "text-amber-600 dark:text-amber-400" },
    { title: "ربح اليوم", usd: profitTodayUSD, lbp: profitTodayLBP, icon: TrendingUp, color: profitTodayNeg ? "text-rose-500" : "text-emerald-600", bg: profitTodayNeg ? "bg-rose-500/10" : "bg-emerald-600/10", valueColor: profitTodayNeg ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400" },
    { title: "ربح هذا الشهر", usd: profitThisMonthUSD, lbp: profitThisMonthLBP, icon: TrendingUp, color: profitMonthNeg ? "text-rose-500" : "text-emerald-600", bg: profitMonthNeg ? "bg-rose-500/10" : "bg-emerald-600/10", valueColor: profitMonthNeg ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">لوحة التحكم</h1>
        <p className="text-muted-foreground">{new Intl.DateTimeFormat('ar-DZ', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date())}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {statusCards.map((card, i) => (
          <motion.div key={card.title} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}>
            <Card className="rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground mb-1">{card.title}</p>
                  {isSummaryLoading ? (
                    <Skeleton className="h-8 w-16" />
                  ) : (
                    <h3 className="text-3xl font-bold">{card.value}</h3>
                  )}
                </div>
                <div className={`p-3 rounded-full ${card.bg} ${card.color}`}>
                  <card.icon className="w-6 h-6" />
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {financialCards.map((card, i) => (
          <motion.div key={card.title} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 + i * 0.1 }}>
            <Card className="rounded-2xl border-primary/10 bg-primary/5 shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground mb-1">{card.title}</p>
                  {isSummaryLoading ? (
                    <Skeleton className="h-8 w-24" />
                  ) : (
                    <h3 className={`text-2xl font-bold ${card.valueColor ?? ""}`}>
                      {"count" in card ? card.count : <DualCurrencyValue usd={card.usd} lbp={card.lbp} />}
                    </h3>
                  )}
                </div>
                <div className={`p-3 rounded-full ${card.bg} ${card.color}`}>
                  <card.icon className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>أحدث الطلبيات</CardTitle>
            <Link href="/orders" className="text-sm text-primary hover:underline flex items-center gap-1">
              عرض الكل
              <ChevronLeft className="w-4 h-4" />
            </Link>
          </CardHeader>
          <CardContent>
            {isOrdersLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
              </div>
            ) : recentOrders?.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">لا توجد طلبيات حديثة</div>
            ) : (
              <div className="space-y-4">
                {recentOrders?.map((order) => (
                  <Link key={order.id} href={`/orders?id=${order.id}`}>
                    <div className="flex items-center justify-between p-4 rounded-xl border border-border/60 hover:bg-muted/50 hover:shadow-sm transition-all cursor-pointer group">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                          {(order.customerName || "؟").charAt(0)}
                        </div>
                        <div>
                          <p className="font-semibold">{order.customerName || "—"}</p>
                          <p className="text-sm text-muted-foreground flex items-center gap-2">
                            <span className="font-mono text-xs text-primary/80">{order.orderNumber}</span>
                            <span className="text-muted-foreground/50">·</span>
                            {formatDateTime(order.createdAt)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <Badge variant="outline" className={STATUS_COLORS[order.status]}>
                          {STATUS_ARABIC[order.status]}
                        </Badge>
                        <ChevronLeft className="w-5 h-5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader>
              <CardTitle>أداء العمال (هذا الشهر)</CardTitle>
            </CardHeader>
            <CardContent>
              {isWorkersLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
                </div>
              ) : workerStats?.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">لا توجد بيانات للعمال</div>
              ) : (
                <div className="space-y-4">
                  {workerStats?.map((stat) => (
                    <div key={stat.workerId} className="flex items-center justify-between p-4 rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                          {stat.workerName.charAt(0)}
                        </div>
                        <div>
                          <p className="font-semibold">{stat.workerName}</p>
                          <p className="text-xs text-muted-foreground">{stat.activeOrders} طلبية نشطة</p>
                        </div>
                      </div>
                      <div className="text-center">
                        <span className="block text-xl font-bold text-primary">{stat.completedThisMonth}</span>
                        <span className="text-[10px] text-muted-foreground uppercase">مكتملة</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-orange-200/60 bg-orange-50/40 dark:bg-orange-950/10 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="bg-orange-500/10 rounded-full p-1.5 flex items-center justify-center">
                  <Truck className="w-4 h-4 text-orange-600" />
                </span>
                التوصيل (هذا الشهر)
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isDeliveryLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-muted/30">
                    <span className="text-sm text-muted-foreground">طلبيات أضافها الدلفري</span>
                    <span className="font-bold text-orange-600">{deliveryStats?.ordersAddedThisMonth ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-muted/30">
                    <span className="text-sm text-muted-foreground">تسليمات مؤكدة</span>
                    <span className="font-bold text-orange-600">{deliveryStats?.confirmedThisMonth ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-muted/30">
                    <span className="text-sm text-muted-foreground">المبلغ المحصّل</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      <DualCurrencyValue usd={deliveryStats?.collectedThisMonthUSD ?? 0} lbp={deliveryStats?.collectedThisMonthLBP ?? 0} />
                    </span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}