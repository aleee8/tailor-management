import React from "react";
import { useRoute } from "wouter";
import {
  useGetWorker,
  useGetWorkerOrders,
  useListWorkerHours,
  useUpdateOrderStatus,
  OrderStatus,
} from "@workspace/api-client-react";
import { getGetWorkerOrdersQueryKey, getListOrdersQueryKey, getGetDashboardSummaryQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { HardHat, Package, Clock, CheckCircle2, RotateCcw, AlertCircle, CalendarDays, LogOut } from "lucide-react";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";

/**
 * بوابة العامل — صفحة بسيطة يفتحها العامل بمسح باركود بطاقته.
 * تعرض فقط: طلبياته + ساعاته، مع زر تبديل الحالة (قيد العمل ↔ جاهزة).
 */
export default function WorkerPortal() {
  const [, params] = useRoute("/worker/:id");
  const workerId = parseInt(params?.id ?? "0", 10);
  const queryClient = useQueryClient();
  const { logout } = useAuth();

  const { data: worker, isLoading: workerLoading, isError } = useGetWorker(workerId, {
    query: { enabled: workerId > 0, retry: false } as any,
  });
  const { data: orders, isLoading: ordersLoading } = useGetWorkerOrders(workerId, {
    query: { enabled: workerId > 0 } as any,
  });
  const { data: hours } = useListWorkerHours(
    { workerId },
    { query: { enabled: workerId > 0 } as any },
  );

  const updateStatus = useUpdateOrderStatus();

  const activeOrders = (orders ?? []).filter(o => o.status !== OrderStatus.delivered);
  const totalHours = (hours ?? []).reduce((s, h) => s + h.hoursWorked, 0);

  const toggle = (orderId: number, to: OrderStatus) => {
    updateStatus.mutate(
      { id: orderId, data: { status: to } },
      {
        onSuccess: () => {
          toast.success(to === OrderStatus.ready ? "تم: الطلبية جاهزة ✓" : "تم: الطلبية قيد العمل");
          queryClient.invalidateQueries({ queryKey: getGetWorkerOrdersQueryKey(workerId) });
          queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        },
        onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
      },
    );
  };

  if (isError) {
    return (
      <div dir="rtl" className="min-h-screen bg-muted/30 flex items-center justify-center p-6">
        <Card className="max-w-sm w-full border-destructive">
          <CardContent className="p-8 text-center space-y-3">
            <AlertCircle className="w-12 h-12 text-destructive mx-auto" />
            <h2 className="text-xl font-bold">عامل غير موجود</h2>
            <p className="text-sm text-muted-foreground">تأكد من الباركود وحاول مرة أخرى</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-muted/30 pb-16">
      {/* Header */}
      <div className="bg-primary text-primary-foreground py-6 px-4 shadow-md">
        <div className="max-w-2xl mx-auto flex items-center gap-4">
          <div className="bg-primary-foreground/15 p-3 rounded-full">
            <HardHat className="w-8 h-8" />
          </div>
          <div className="flex-1 min-w-0">
            {workerLoading ? (
              <Skeleton className="h-7 w-40 bg-primary-foreground/20" />
            ) : (
              <>
                <h1 className="text-2xl font-bold truncate">{worker?.name}</h1>
                <p className="text-primary-foreground/80 text-sm">{worker?.specialty || "خياط عام"}</p>
              </>
            )}
          </div>
          <Badge variant="secondary" className="text-sm shrink-0">
            {activeOrders.length} طلبية
          </Badge>
          <Button
            variant="ghost" size="icon"
            className="text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10 shrink-0"
            onClick={async () => { await logout(); window.location.href = "/login"; }}
            title="خروج"
          >
            <LogOut className="w-5 h-5" />
          </Button>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 mt-6 space-y-8">
        {/* ── الطلبيات ── */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Package className="w-5 h-5 text-primary" />
            طلبياتي
          </h2>

          {ordersLoading ? (
            Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-xl" />)
          ) : activeOrders.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center text-muted-foreground">
                <CheckCircle2 className="w-12 h-12 mx-auto mb-3 opacity-25" />
                لا توجد طلبيات حالياً
              </CardContent>
            </Card>
          ) : (
            activeOrders.map(order => (
              <Card key={order.id} className="overflow-hidden">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div>
                      <div className="font-mono font-bold text-lg text-primary">{order.orderNumber}</div>
                      {order.customerName && (
                        <div className="text-sm font-medium text-foreground/80 mt-0.5">{order.customerName}</div>
                      )}
                    </div>
                    <Badge variant="outline" className={`${STATUS_COLORS[order.status]}`}>
                      {STATUS_ARABIC[order.status]}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground mb-4">
                    <span>{order.piecesCount} قطع</span>
                    {order.bagColor && <span>كيس {order.bagColor}</span>}
                    {order.deliveryDate && (
                      <span className="flex items-center gap-1">
                        <CalendarDays className="w-3.5 h-3.5" />
                        التسليم: {formatDate(order.deliveryDate)}
                      </span>
                    )}
                  </div>

                  {order.status === OrderStatus.ready ? (
                    <Button
                      variant="outline"
                      className="w-full h-12 text-base gap-2"
                      disabled={updateStatus.isPending}
                      onClick={() => toggle(order.id, OrderStatus.in_progress)}
                    >
                      <RotateCcw className="w-5 h-5" />
                      إرجاع لقيد العمل
                    </Button>
                  ) : (
                    <Button
                      className="w-full h-12 text-base gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                      disabled={updateStatus.isPending}
                      onClick={() => toggle(order.id, OrderStatus.ready)}
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      الطلبية جاهزة
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </section>

        {/* ── الساعات ── */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Clock className="w-5 h-5 text-primary" />
            ساعاتي
            <span className="text-sm font-normal text-muted-foreground mr-auto">
              الإجمالي: {totalHours.toFixed(1)} ساعة
            </span>
          </h2>

          {(hours ?? []).length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground text-sm">
                لا توجد ساعات مسجلة
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0 divide-y">
                {(hours ?? []).slice(0, 15).map(entry => (
                  <div key={entry.id} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <div className="font-medium text-sm">{formatDate(entry.date)}</div>
                      <div className="text-xs text-muted-foreground mt-0.5" dir="ltr">
                        {entry.fromTime} → {entry.toTime}
                      </div>
                    </div>
                    <Badge variant="secondary" className="font-bold">
                      {entry.hoursWorked.toFixed(1)} ساعة
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </section>
      </div>
    </div>
  );
}
