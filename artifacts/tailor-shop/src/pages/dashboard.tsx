import React from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { 
  useGetDashboardSummary, 
  useGetRecentOrders, 
  useGetWorkerStats,
  OrderStatus
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/utils";
import { useCurrency } from "@/lib/currency";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";
import { Package, Clock, CheckCircle2, CheckSquare, Coins, ArrowUpRight, ArrowDownRight, AlertTriangle, ChevronLeft, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export default function Dashboard() {
  const { formatCurrency } = useCurrency();
  const { data: summary, isLoading: isSummaryLoading } = useGetDashboardSummary();
  const { data: recentOrders, isLoading: isOrdersLoading } = useGetRecentOrders({ limit: 5 });
  const { data: workerStats, isLoading: isWorkersLoading } = useGetWorkerStats();

  const statusCards = [
    { title: "الطلبيات المعلقة", value: summary?.totalPending ?? 0, icon: Clock, color: "text-amber-500", bg: "bg-amber-500/10" },
    { title: "قيد التنفيذ", value: summary?.totalInProgress ?? 0, icon: Package, color: "text-blue-500", bg: "bg-blue-500/10" },
    { title: "جاهزة للاستلام", value: summary?.totalReady ?? 0, icon: CheckSquare, color: "text-emerald-500", bg: "bg-emerald-500/10" },
    { title: "تم التسليم", value: summary?.totalDelivered ?? 0, icon: CheckCircle2, color: "text-slate-500", bg: "bg-slate-500/10" },
  ];

  const profitToday = (summary as any)?.profitToday ?? 0;
  const profitThisMonth = (summary as any)?.profitThisMonth ?? 0;

  const financialCards = [
    { title: "دخل اليوم", value: summary?.revenueToday ?? 0, isCurrency: true, icon: Coins, color: "text-primary", bg: "bg-primary/10" },
    { title: "دخل هذا الشهر", value: summary?.revenueThisMonth ?? 0, isCurrency: true, icon: ArrowUpRight, color: "text-emerald-500", bg: "bg-emerald-500/10" },
    { title: "الديون المتبقية", value: summary?.outstandingDebt ?? 0, isCurrency: true, icon: ArrowDownRight, color: "text-rose-500", bg: "bg-rose-500/10" },
    { title: "الطلبيات المتأخرة", value: summary?.overdueCount ?? 0, isCurrency: false, icon: AlertTriangle, color: "text-amber-500", bg: "bg-amber-500/10" },
    { title: "ربح اليوم", value: profitToday, isCurrency: true, icon: TrendingUp, color: profitToday >= 0 ? "text-emerald-600" : "text-rose-500", bg: profitToday >= 0 ? "bg-emerald-600/10" : "bg-rose-500/10" },
    { title: "ربح هذا الشهر", value: profitThisMonth, isCurrency: true, icon: TrendingUp, color: profitThisMonth >= 0 ? "text-emerald-600" : "text-rose-500", bg: profitThisMonth >= 0 ? "bg-emerald-600/10" : "bg-rose-500/10" },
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
            <Card>
              <CardContent className="p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground mb-1">{card.title}</p>
                  {isSummaryLoading ? (
                    <Skeleton className="h-8 w-16" />
                  ) : (
                    <h3 className="text-3xl font-bold">{card.value}</h3>
                  )}
                </div>
                <div className={`p-3 rounded-xl ${card.bg} ${card.color}`}>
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
            <Card className="bg-primary/5 border-primary/10">
              <CardContent className="p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground mb-1">{card.title}</p>
                  {isSummaryLoading ? (
                    <Skeleton className="h-8 w-24" />
                  ) : (
                    <h3 className="text-2xl font-bold">
                      {card.isCurrency ? formatCurrency(card.value) : card.value}
                    </h3>
                  )}
                </div>
                <div className={`p-3 rounded-xl ${card.bg} ${card.color}`}>
                  <card.icon className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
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
                    <div className="flex items-center justify-between p-4 rounded-lg border hover:bg-muted/50 transition-colors cursor-pointer group">
                      <div className="flex items-center gap-4">
                        <div className="bg-primary/10 text-primary p-2 rounded-md font-mono font-bold">
                          {order.orderNumber}
                        </div>
                        <div>
                          <p className="font-semibold">{order.customerName}</p>
                          <p className="text-sm text-muted-foreground">{formatDateTime(order.createdAt)}</p>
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

        <Card>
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
                  <div key={stat.workerId} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                    <div>
                      <p className="font-semibold">{stat.workerName}</p>
                      <p className="text-xs text-muted-foreground">{stat.activeOrders} طلبية نشطة</p>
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
      </div>
    </div>
  );
}