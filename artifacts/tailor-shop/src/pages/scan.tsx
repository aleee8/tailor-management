import React, { useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { useScanOrderBarcode, OrderStatus, useCreatePayment } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScanLine, Search, AlertCircle, Package, Clock, Scissors, Coins } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import { formatOrderAmount } from "@/lib/currency";
import { motion, AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { useUpdateOrderStatus } from "@workspace/api-client-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

export default function ScanBarcode() {
  const { user } = useAuth();
  const [barcode, setBarcode] = React.useState("");
  const [scanQuery, setScanQuery] = React.useState("");
  const [paymentDialog, setPaymentDialog] = React.useState<{ open: boolean; orderId: number; maxAmount: number; customerName: string; currency: string }>({ open: false, orderId: 0, maxAmount: 0, customerName: "", currency: "USD" });
  const [paymentAmount, setPaymentAmount] = React.useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  // Track the last order number we auto-transitioned so we don't repeat it
  const autoReadyRef = useRef<string | null>(null);

  const { data: order, isLoading, error, isError } = useScanOrderBarcode(scanQuery, {
    query: {
      enabled: scanQuery.length > 0,
      retry: false,
    } as any
  });

  const updateStatus = useUpdateOrderStatus();
  const createPayment = useCreatePayment();

  // Auto-mark order as "ready" when a worker scans an in_progress order
  useEffect(() => {
    if (
      order &&
      user?.role === "worker" &&
      order.status === OrderStatus.in_progress &&
      autoReadyRef.current !== order.orderNumber
    ) {
      autoReadyRef.current = order.orderNumber;
      updateStatus.mutate(
        { id: order.id, data: { status: OrderStatus.ready } },
        {
          onSuccess: () => {
            toast.success("تم تجهيز الطلبية ✓");
            queryClient.invalidateQueries();
          },
          onError: () => toast.error("حدث خطأ أثناء تجهيز الطلبية"),
        }
      );
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, user]);

  // Focus input on mount and on any click outside
  useEffect(() => {
    inputRef.current?.focus();
    const handleGlobalClick = (e: MouseEvent) => {
      // Don't steal focus if clicking on buttons
      if ((e.target as HTMLElement).closest('button')) return;
      inputRef.current?.focus();
    };
    document.addEventListener('click', handleGlobalClick);
    return () => document.removeEventListener('click', handleGlobalClick);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcode.trim();
    if (!code) return;
    // باركود العامل (WRK-001) → فتح بوابة العامل
    const workerMatch = code.match(/^WRK-?0*(\d+)$/i);
    if (workerMatch) {
      navigate(`/worker/${workerMatch[1]}`);
      return;
    }
    setScanQuery(code);
    setBarcode("");
  };

  const handleOpenPayment = (o: NonNullable<typeof order>) => {
    const remaining = Number(o.price) - Number(o.paidAmount);
    if (remaining <= 0) {
      toast.info("الطلبية مدفوعة بالكامل");
      return;
    }
    setPaymentDialog({ open: true, orderId: o.id, maxAmount: remaining, customerName: o.customerName || "زبون", currency: (o as any).currency || "USD" });
    setPaymentAmount(remaining.toString());
  };

  const handlePaymentSubmit = () => {
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) { toast.error("الرجاء إدخال مبلغ صحيح"); return; }
    if (amount > paymentDialog.maxAmount) { toast.error("المبلغ أكبر من المتبقي"); return; }
    createPayment.mutate(
      { data: { orderId: paymentDialog.orderId, amount } },
      {
        onSuccess: () => {
          toast.success("تم تسجيل الدفعة بنجاح");
          setPaymentDialog(prev => ({ ...prev, open: false }));
          setPaymentAmount("");
          queryClient.invalidateQueries();
        },
        onError: () => toast.error("حدث خطأ أثناء تسجيل الدفعة"),
      }
    );
  };

  const handleStatusChange = (orderId: number, newStatus: OrderStatus) => {
    updateStatus.mutate(
      { id: orderId, data: { status: newStatus } },
      {
        onSuccess: () => {
          toast.success("تم تحديث حالة الطلبية بنجاح");
          queryClient.invalidateQueries();
        },
        onError: () => {
          toast.error("حدث خطأ أثناء تحديث حالة الطلبية");
        }
      }
    );
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8 py-8">
      <div className="text-center space-y-2">
        <div className="bg-primary/10 text-primary w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
          <ScanLine className="w-10 h-10" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">مسح الباركود</h1>
        <p className="text-muted-foreground">امسح باركود الطلبية أو بطاقة العامل</p>
      </div>

      <Card className="border-2 border-primary/20 shadow-lg relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary/0 via-primary to-primary/0" />
        <CardContent className="p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="relative">
            <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-6 h-6 text-muted-foreground" />
            <Input
              ref={inputRef}
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="اكتب أو امسح الباركود هنا..."
              className="text-center text-2xl h-16 bg-muted/50 font-mono tracking-widest px-14 rounded-xl shadow-sm"
              autoComplete="off"
              autoFocus
            />
            {barcode && (
              <Button 
                type="submit" 
                size="sm" 
                className="absolute left-3 top-1/2 -translate-y-1/2 h-10"
              >
                بحث
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      <AnimatePresence mode="wait">
        {isLoading && scanQuery && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="flex flex-col items-center justify-center py-12 space-y-4"
          >
            <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-muted-foreground animate-pulse">جاري البحث عن الطلبية {scanQuery}...</p>
          </motion.div>
        )}

        {isError && scanQuery && !isLoading && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <Card className="rounded-2xl border-destructive bg-destructive/5">
              <CardContent className="flex flex-col items-center justify-center py-12 space-y-4 text-center">
                <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mx-auto">
                  <AlertCircle className="w-7 h-7 text-destructive" />
                </div>
                <h3 className="text-xl font-bold text-destructive">طلبية غير موجودة</h3>
                <p className="text-destructive/80">لم نتمكن من العثور على طلبية برقم: <span className="font-mono font-bold bg-destructive/10 px-2 py-1 rounded">{scanQuery}</span></p>
                <Button variant="outline" onClick={() => setScanQuery("")} className="mt-4">
                  مسح وبحث جديد
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {order && !isLoading && !isError && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="space-y-6"
          >
            <Card className="overflow-hidden rounded-2xl border-border/60 shadow-sm">
              <div className="bg-muted p-4 sm:p-6 border-b flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3">
                  <div className="bg-primary text-primary-foreground p-3 rounded-xl shadow-sm">
                    <Package className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-sm font-medium text-muted-foreground">رقم الطلبية</h2>
                    <p className="text-2xl font-mono font-bold tracking-wider">{order.orderNumber}</p>
                  </div>
                </div>
                <Badge variant="outline" className={`text-base py-1.5 px-4 ${STATUS_COLORS[order.status]}`}>
                  {STATUS_ARABIC[order.status]}
                </Badge>
              </div>

              <CardContent className="p-6 sm:p-8">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                  <div className="space-y-6">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                        {order.customerName?.charAt(0) || "؟"}
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">الزبون</p>
                        <p className="font-semibold text-lg">{order.customerName}</p>
                      </div>
                    </div>

                    <div className="flex gap-4">
                      <Scissors className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm text-muted-foreground">التفاصيل</p>
                        <p className="font-semibold">{order.piecesCount} قطع — {order.bagColor || "بدون لون محدد"}</p>
                        <p className="text-sm text-muted-foreground mt-1">المكلف: {order.workerName || "غير محدد"}</p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div className="flex gap-4">
                      <Clock className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm text-muted-foreground">تاريخ التسليم</p>
                        <p className="font-semibold">{formatDate(order.deliveryDate)}</p>
                      </div>
                    </div>

                    <div className="flex gap-4">
                      <Coins className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
                      <div className="w-full">
                        <p className="text-sm text-muted-foreground">الحساب</p>
                        <div className="flex justify-between items-center mt-1">
                          <p className="font-bold text-lg text-amber-600 dark:text-amber-400">{formatOrderAmount(order.price, (order as any).currency)}</p>
                          {order.price > order.paidAmount ? (
                            <Badge variant="outline" className="bg-rose-50 text-rose-500 border-rose-200 rounded-full">
                              متبقي: {formatOrderAmount(order.price - order.paidAmount, (order as any).currency)}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200 rounded-full">
                              خالص
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t flex flex-wrap gap-3">
                  {order.status !== OrderStatus.ready && (
                    <Button
                      onClick={() => handleStatusChange(order.id, OrderStatus.ready)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white flex-1 rounded-xl"
                    >
                      تغيير إلى "جاهزة"
                    </Button>
                  )}
                  {order.status === OrderStatus.ready && (
                    <Button
                      onClick={() => handleStatusChange(order.id, OrderStatus.delivered)}
                      className="bg-slate-800 hover:bg-slate-900 text-white flex-1 rounded-xl"
                    >
                      تأكيد التسليم للزبون
                    </Button>
                  )}
                  <Button
                    className="flex-1 rounded-xl bg-gradient-to-l from-primary to-primary/85 border-0 shadow-md shadow-primary/20"
                    onClick={() => order && handleOpenPayment(order)}
                    disabled={Number(order.price) <= Number(order.paidAmount)}
                  >
                    تسجيل دفعة
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Dialog open={paymentDialog.open} onOpenChange={(open) => setPaymentDialog(prev => ({ ...prev, open }))}>
        <DialogContent dir="rtl" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="bg-primary/10 rounded-full p-1.5 flex items-center justify-center">
                <Coins className="w-4 h-4 text-primary" />
              </span>
              تسجيل دفعة
            </DialogTitle>
            <DialogDescription>تسجيل دفعة للزبون {paymentDialog.customerName}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">المتبقي:</span>
              <span className="font-bold text-rose-500 text-lg">{formatOrderAmount(paymentDialog.maxAmount, paymentDialog.currency)}</span>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">المبلغ</label>
              <Input
                type="number"
                min="0"
                max={paymentDialog.maxAmount}
                step="100"
                value={paymentAmount}
                onChange={e => setPaymentAmount(e.target.value)}
                placeholder="أدخل المبلغ..."
                className="rounded-xl"
              />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1 rounded-xl" onClick={() => setPaymentAmount(paymentDialog.maxAmount.toString())}>كامل</Button>
              <Button variant="outline" className="flex-1 rounded-xl" onClick={() => setPaymentAmount((paymentDialog.maxAmount / 2).toString())}>نصف</Button>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" className="rounded-xl" onClick={() => setPaymentDialog(prev => ({ ...prev, open: false }))}>إلغاء</Button>
            <Button
              className="rounded-xl bg-gradient-to-l from-primary to-primary/85 border-0 shadow-md shadow-primary/20"
              onClick={handlePaymentSubmit}
              disabled={createPayment.isPending}
            >
              {createPayment.isPending ? "جاري التسجيل..." : "تأكيد الدفع"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}