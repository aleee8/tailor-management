import React, { useRef, useEffect } from "react";
import { useRoute } from "wouter";
import {
  useGetWorker,
  useGetWorkerOrders,
  useListWorkerHours,
  useUpdateOrderStatus,
  useScanOrderBarcode,
  OrderStatus,
} from "@workspace/api-client-react";
import { getScanOrderBarcodeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { HardHat, Package, Clock, CheckCircle2, RotateCcw, AlertCircle, CalendarDays, LogOut, ScanLine, User, Scissors, X } from "lucide-react";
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

  // Scan state
  const [scanInput, setScanInput] = React.useState("");
  const [scanQuery, setScanQuery] = React.useState("");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const scanRef = useRef<HTMLInputElement>(null);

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
  const { data: scannedOrder, isLoading: scanLoading, isError: scanError } = useScanOrderBarcode(
    scanQuery,
    { query: { enabled: scanQuery.length > 0, retry: false } as any },
  );

  const updateStatus = useUpdateOrderStatus();

  const activeOrders = (orders ?? []).filter(o => o.status !== OrderStatus.delivered);
  const totalHours = (hours ?? []).reduce((s, h) => s + h.hoursWorked, 0);

  // Open dialog automatically when order is found
  useEffect(() => {
    if (scannedOrder && !scanLoading) setDialogOpen(true);
    if (scanError) toast.error("طلبية غير موجودة");
  }, [scannedOrder, scanLoading, scanError]);

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanInput.trim();
    if (!code) return;
    setScanQuery(code);
    setScanInput("");
    // Invalidate previous result so the hook refetches
    queryClient.invalidateQueries({ queryKey: getScanOrderBarcodeQueryKey(code) });
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setScanQuery("");
    scanRef.current?.focus();
  };

  const toggle = (orderId: number, to: OrderStatus) => {
    updateStatus.mutate(
      { id: orderId, data: { status: to } },
      {
        onSuccess: () => {
          toast.success(to === OrderStatus.ready ? "تم: الطلبية جاهزة ✓" : "تم: الطلبية قيد العمل");
          queryClient.invalidateQueries();
        },
        onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
      },
    );
  };

  const toggleScanned = (orderId: number, to: OrderStatus) => {
    updateStatus.mutate(
      { id: orderId, data: { status: to } },
      {
        onSuccess: () => {
          toast.success(to === OrderStatus.ready ? "تم: الطلبية جاهزة ✓" : "تم: الطلبية قيد العمل");
          queryClient.invalidateQueries();
        },
        onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
      },
    );
  };

  if (isError) {
    return (
      <div dir="rtl" className="min-h-screen bg-muted/30 flex items-center justify-center p-6">
        <Card className="max-w-sm w-full border-destructive rounded-2xl shadow-sm">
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
      <div className="relative bg-gradient-to-br from-primary to-primary/85 text-primary-foreground py-6 px-4 shadow-lg border-b-2 border-secondary/50">
        <div className="max-w-2xl mx-auto flex items-center gap-4">
          <div className="bg-secondary/20 p-2.5 rounded-2xl shadow-inner shrink-0">
            <HardHat className="w-7 h-7 text-secondary" />
          </div>
          <div className="flex-1 min-w-0">
            {workerLoading ? (
              <Skeleton className="h-7 w-40 bg-primary-foreground/20" />
            ) : (
              <>
                <h1 className="text-2xl font-bold truncate tracking-tight">{worker?.name}</h1>
                <p className="text-primary-foreground/70 text-sm mt-0.5">{worker?.specialty || "خياط عام"}</p>
              </>
            )}
          </div>
          <Badge variant="secondary" className="text-sm shrink-0 rounded-full px-3 py-1 font-bold">
            {activeOrders.length} طلبية
          </Badge>
          <Button
            variant="ghost" size="icon"
            className="text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10 shrink-0 rounded-xl"
            onClick={async () => { await logout(); window.location.href = "/login"; }}
            title="خروج"
          >
            <LogOut className="w-5 h-5" />
          </Button>
        </div>
      </div>

      {/* ── Scan bar ── */}
      <div className="bg-background/80 backdrop-blur border-b sticky top-0 z-10 px-4 py-3">
        <form onSubmit={handleScan} className="max-w-2xl mx-auto flex gap-2">
          <div className="relative flex-1">
            <ScanLine className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              ref={scanRef}
              value={scanInput}
              onChange={e => setScanInput(e.target.value)}
              placeholder="امسح باركود الطلبية..."
              className="pr-9 font-mono text-sm h-10 rounded-xl shadow-sm"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </div>
          <Button type="submit" size="sm" className="h-10 px-4 rounded-xl shadow-sm" disabled={!scanInput.trim() || scanLoading}>
            {scanLoading ? "..." : "بحث"}
          </Button>
        </form>
      </div>

      {/* ── Order dialog ── */}
      <Dialog open={dialogOpen} onOpenChange={open => { if (!open) closeDialog(); }}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="bg-primary/10 rounded-full p-1.5 flex items-center justify-center">
                <Package className="w-4 h-4 text-primary" />
              </span>
              {scannedOrder?.orderNumber}
            </DialogTitle>
          </DialogHeader>
          {scannedOrder && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Badge variant="outline" className={STATUS_COLORS[scannedOrder.status]}>
                  {STATUS_ARABIC[scannedOrder.status]}
                </Badge>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="font-medium">{scannedOrder.customerName || "—"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Scissors className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span>{scannedOrder.piecesCount} قطعة{scannedOrder.bagColor ? ` — كيس ${scannedOrder.bagColor}` : ""}</span>
                </div>
                {scannedOrder.deliveryDate && (
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-muted-foreground shrink-0" />
                    <span>التسليم: {formatDate(scannedOrder.deliveryDate)}</span>
                  </div>
                )}
              </div>

              <div className="pt-2 flex gap-2">
                {scannedOrder.status !== OrderStatus.ready && scannedOrder.status !== OrderStatus.delivered && (
                  <Button
                    className="flex-1 rounded-xl border-0 shadow-none bg-emerald-600 hover:bg-emerald-700 text-white"
                    disabled={updateStatus.isPending}
                    onClick={() => toggleScanned(scannedOrder.id, OrderStatus.ready)}
                  >
                    <CheckCircle2 className="w-4 h-4 ml-1" />
                    الطلبية جاهزة
                  </Button>
                )}
                {scannedOrder.status === OrderStatus.ready && (
                  <Button
                    className="flex-1 rounded-xl border-0 shadow-none bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300"
                    disabled={updateStatus.isPending}
                    onClick={() => toggleScanned(scannedOrder.id, OrderStatus.in_progress)}
                  >
                    <RotateCcw className="w-4 h-4 ml-1" />
                    إرجاع لقيد العمل
                  </Button>
                )}
                <Button variant="outline" size="icon" className="rounded-xl" onClick={closeDialog}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <div className="max-w-2xl mx-auto px-4 mt-6 space-y-8">
        {/* ── الطلبيات ── */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Package className="w-5 h-5 text-primary" />
            طلبياتي
          </h2>

          {ordersLoading ? (
            Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)
          ) : activeOrders.length === 0 ? (
            <Card className="rounded-2xl border-dashed">
              <CardContent className="p-10 text-center text-muted-foreground">
                <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mx-auto mb-3">
                  <CheckCircle2 className="w-6 h-6 opacity-50" />
                </div>
                لا توجد طلبيات حالياً
              </CardContent>
            </Card>
          ) : (
            activeOrders.map(order => (
              <Card key={order.id} className="rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                        {(order.customerName || "؟").charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-lg text-primary truncate">{order.orderNumber}</div>
                        {order.customerName && (
                          <div className="text-sm font-medium text-foreground/80 mt-0.5 truncate">{order.customerName}</div>
                        )}
                      </div>
                    </div>
                    <Badge variant="outline" className={`shrink-0 ${STATUS_COLORS[order.status]}`}>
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
                      className="w-full h-12 text-base gap-2 rounded-xl border-0 shadow-none bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300"
                      disabled={updateStatus.isPending}
                      onClick={() => toggle(order.id, OrderStatus.in_progress)}
                    >
                      <RotateCcw className="w-5 h-5" />
                      إرجاع لقيد العمل
                    </Button>
                  ) : (
                    <Button
                      className="w-full h-12 text-base gap-2 rounded-xl border-0 shadow-none bg-emerald-600 hover:bg-emerald-700 text-white"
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
            <Card className="rounded-2xl border-dashed">
              <CardContent className="p-8 text-center text-muted-foreground text-sm">
                لا توجد ساعات مسجلة
              </CardContent>
            </Card>
          ) : (
            <Card className="rounded-2xl border-border/60 shadow-sm">
              <CardContent className="p-0 divide-y">
                {(hours ?? []).slice(0, 15).map(entry => (
                  <div key={entry.id} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <div className="font-medium text-sm">{formatDate(entry.date)}</div>
                      <div className="text-xs text-muted-foreground mt-0.5" dir="ltr">
                        {entry.fromTime} → {entry.toTime}
                      </div>
                    </div>
                    <Badge variant="secondary" className="font-bold rounded-full">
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
