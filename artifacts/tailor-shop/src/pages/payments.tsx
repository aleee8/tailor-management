import React, { useState } from "react";
import { 
  useListOrders, 
  useGetDashboardSummary, 
  useCreatePayment,
  useDeleteOrder,
  useListWorkerHours,
  useDeleteWorkerHours,
  useListWorkers,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDateTime } from "@/lib/utils";
import { formatOrderAmount } from "@/lib/currency";
import { Wallet, Search, ArrowDownRight, CreditCard, HardHat, Clock, Trash2, CalendarDays } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

// USD and LBP orders are never summed together — LBP amounts are stored as raw
// ل.ل, not a USD-equivalent, so these totals show both currencies side by side.
function DualCurrencyValue({ usd, lbp }: { usd: number; lbp: number }) {
  if (!usd && !lbp) return <>{formatOrderAmount(0, "USD")}</>;
  return (
    <span className="inline-flex flex-col gap-0.5">
      {!!usd && <span>{formatOrderAmount(usd, "USD")}</span>}
      {!!lbp && <span className={usd ? "text-lg" : undefined}>{formatOrderAmount(lbp, "LBP")}</span>}
    </span>
  );
}

export default function Payments() {
  const [tab, setTab] = useState<"debt" | "expenses">("debt");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [paymentDialog, setPaymentDialog] = useState<{ open: boolean, orderId: number, maxAmount: number, customerName: string, currency: string }>({ open: false, orderId: 0, maxAmount: 0, customerName: "", currency: "USD" });
  const [paymentAmount, setPaymentAmount] = useState<string>("");

  // Expenses filters
  const [expWorker, setExpWorker] = useState<string>("all");
  const [expDateFrom, setExpDateFrom] = useState("");
  const [expDateTo, setExpDateTo] = useState("");

  const queryClient = useQueryClient();

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: summary, isLoading: isSummaryLoading } = useGetDashboardSummary();
  const { data: orders, isLoading: isOrdersLoading } = useListOrders({ search: debouncedSearch || undefined });
  const { data: workers } = useListWorkers();

  const workerHoursParams: { workerId?: number; dateFrom?: string; dateTo?: string } = {};
  if (expWorker !== "all") workerHoursParams.workerId = parseInt(expWorker);
  if (expDateFrom) workerHoursParams.dateFrom = expDateFrom;
  if (expDateTo) workerHoursParams.dateTo = expDateTo;

  const { data: hoursEntries, isLoading: isHoursLoading } = useListWorkerHours(workerHoursParams);
  const deleteHours = useDeleteWorkerHours();
  const deleteOrder = useDeleteOrder();
  const createPayment = useCreatePayment();

  const ordersWithDebt = orders?.filter(o => o.price > o.paidAmount) || [];
  // Wage entries carry their own currency — never blend $ and ل.ل expense totals.
  const totalExpensesUSD = hoursEntries?.reduce((sum, e) => sum + ((e as any).currency === "LBP" ? 0 : e.amount), 0) ?? 0;
  const totalExpensesLBP = hoursEntries?.reduce((sum, e) => sum + ((e as any).currency === "LBP" ? e.amount : 0), 0) ?? 0;
  const totalHours = hoursEntries?.reduce((sum, e) => sum + e.hoursWorked, 0) ?? 0;

  const handlePaymentSubmit = () => {
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) { toast.error("الرجاء إدخال مبلغ صحيح"); return; }
    if (amount > paymentDialog.maxAmount) { toast.error("المبلغ المدخل أكبر من الدين المتبقي"); return; }
    createPayment.mutate(
      { data: { orderId: paymentDialog.orderId, amount } },
      {
        onSuccess: () => {
          toast.success("تم تسجيل الدفعة بنجاح");
          setPaymentDialog({ ...paymentDialog, open: false });
          setPaymentAmount("");
          queryClient.invalidateQueries();
        },
        onError: () => toast.error("حدث خطأ أثناء تسجيل الدفعة"),
      }
    );
  };

  const openPaymentDialog = (order: any) => {
    const remaining = order.price - order.paidAmount;
    setPaymentDialog({ open: true, orderId: order.id, maxAmount: remaining, customerName: order.customerName || "زبون غير معروف", currency: (order as any).currency || "USD" });
    setPaymentAmount(remaining.toString());
  };

  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = React.useState<number | null>(null);

  const handleDeleteOrder = (orderId: number) => {
    if (confirmDeleteOrderId !== orderId) { setConfirmDeleteOrderId(orderId); return; }
    deleteOrder.mutate(
      { id: orderId },
      {
        onSuccess: () => {
          toast.success("تم حذف الطلبية");
          setConfirmDeleteOrderId(null);
          queryClient.invalidateQueries();
        },
        onError: () => toast.error("حدث خطأ أثناء الحذف"),
      }
    );
  };

  const handleDeleteHours = (id: number) => {
    deleteHours.mutate(
      { id },
      {
        onSuccess: () => {
          toast.success("تم حذف السجل");
          queryClient.invalidateQueries();
        },
        onError: () => toast.error("حدث خطأ أثناء الحذف"),
      }
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">المدفوعات والمصاريف</h1>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-primary text-primary-foreground border-none rounded-2xl shadow-sm hover:shadow-md transition-shadow">
          <CardContent className="p-6 flex items-center justify-between">
            <div>
              <p className="text-primary-foreground/80 mb-1">إجمالي الديون المتبقية</p>
              {isSummaryLoading ? <Skeleton className="h-10 w-32 bg-primary-foreground/20" /> : (
                <h3 className="text-4xl font-bold">
                  <DualCurrencyValue usd={(summary as any)?.outstandingDebtUSD ?? 0} lbp={(summary as any)?.outstandingDebtLBP ?? 0} />
                </h3>
              )}
            </div>
            <div className="bg-primary-foreground/20 p-4 rounded-xl"><ArrowDownRight className="w-8 h-8" /></div>
          </CardContent>
        </Card>

        <Card className="bg-emerald-50 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/30 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
          <CardContent className="p-6 flex items-center justify-between">
            <div>
              <p className="text-emerald-700 dark:text-emerald-400 mb-1">تم تحصيله اليوم</p>
              {isSummaryLoading ? <Skeleton className="h-10 w-32 bg-emerald-200/50" /> : (
                <h3 className="text-4xl font-bold text-emerald-800 dark:text-emerald-300">
                  <DualCurrencyValue usd={(summary as any)?.revenueTodayUSD ?? 0} lbp={(summary as any)?.revenueTodayLBP ?? 0} />
                </h3>
              )}
            </div>
            <div className="bg-emerald-200/50 p-4 rounded-xl text-emerald-700"><Wallet className="w-8 h-8" /></div>
          </CardContent>
        </Card>

        <Card className="bg-orange-50 dark:bg-orange-950/20 border-orange-100 dark:border-orange-900/30 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
          <CardContent className="p-6 flex items-center justify-between">
            <div>
              <p className="text-orange-700 dark:text-orange-400 mb-1">مصاريف العمال (الفلتر الحالي)</p>
              {isHoursLoading ? <Skeleton className="h-10 w-32 bg-orange-200/50" /> : (
                <h3 className="text-4xl font-bold text-orange-800 dark:text-orange-300">
                  <DualCurrencyValue usd={totalExpensesUSD} lbp={totalExpensesLBP} />
                </h3>
              )}
              {!isHoursLoading && totalHours > 0 && (
                <p className="text-xs text-orange-600 mt-1">{totalHours.toFixed(1)} ساعة إجمالاً</p>
              )}
            </div>
            <div className="bg-orange-200/50 p-4 rounded-xl text-orange-700"><HardHat className="w-8 h-8" /></div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as any)} dir="rtl">
        <TabsList>
          <TabsTrigger value="debt" className="gap-2 rounded-xl">
            <CreditCard className="w-4 h-4" />
            ديون الزبائن
          </TabsTrigger>
          <TabsTrigger value="expenses" className="gap-2 rounded-xl">
            <HardHat className="w-4 h-4" />
            مصاريف العمال
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* ── DEBT TAB ── */}
      {tab === "debt" && (
        <Card className="rounded-2xl border-border/60 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
            <div>
              <CardTitle>سجل الديون</CardTitle>
              <CardDescription>الطلبيات التي لم يتم تسديد ثمنها بالكامل</CardDescription>
            </div>
            <div className="relative w-64 hidden sm:block">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="ابحث..." className="pr-9" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="p-4 sm:hidden">
              <div className="relative w-full">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input placeholder="ابحث..." className="pr-9" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap">الطلبية</th>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap">الزبون</th>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap">الإجمالي</th>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap">المدفوع</th>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap">المتبقي</th>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap w-32">الإجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {isOrdersLoading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i}>
                        {Array.from({length:6}).map((_,j) => <td key={j} className="p-4"><Skeleton className="h-5 w-24" /></td>)}
                      </tr>
                    ))
                  ) : ordersWithDebt.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-12 text-center text-muted-foreground">
                        <div className="flex flex-col items-center justify-center">
                          <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                            <Wallet className="w-6 h-6 opacity-40" />
                          </div>
                          <p>لا توجد ديون مسجلة! جميع الطلبيات خالصة.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    ordersWithDebt.map((order) => {
                      const remaining = order.price - order.paidAmount;
                      return (
                        <tr key={order.id} className="hover:bg-muted/30 transition-colors">
                          <td className="p-4">
                            <div className="font-mono font-bold text-primary">{order.orderNumber}</div>
                            <div className="text-xs text-muted-foreground">{formatDateTime(order.createdAt)}</div>
                          </td>
                          <td className="p-4 font-medium">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                                {(order.customerName || "?").charAt(0)}
                              </div>
                              {order.customerName || "زبون غير مسجل"}
                            </div>
                          </td>
                          <td className="p-4 text-amber-600 dark:text-amber-400 font-bold">{formatOrderAmount(order.price, (order as any).currency)}</td>
                          <td className="p-4 text-amber-600 dark:text-amber-400 font-bold">{formatOrderAmount(order.paidAmount, (order as any).currency)}</td>
                          <td className="p-4 font-bold text-rose-500">{formatOrderAmount(remaining, (order as any).currency)}</td>
                          <td className="p-4">
                            <div className="flex gap-1.5">
                              <Button size="sm" className="flex-1 gap-2 rounded-xl" variant="outline" onClick={() => openPaymentDialog(order)}>
                                <CreditCard className="w-4 h-4" />
                                تسديد
                              </Button>
                              <Button
                                size="sm" variant="ghost"
                                className={`px-2 ${confirmDeleteOrderId === order.id ? "text-destructive hover:text-destructive" : "text-muted-foreground hover:text-destructive"}`}
                                onClick={() => handleDeleteOrder(order.id)}
                                title={confirmDeleteOrderId === order.id ? "تأكيد الحذف؟" : "حذف"}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── EXPENSES TAB ── */}
      {tab === "expenses" && (
        <Card className="rounded-2xl border-border/60 shadow-sm">
          <CardHeader className="border-b pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <CardTitle>مصاريف ساعات العمال</CardTitle>
                <CardDescription>سجل الأجور المحسوبة بالساعة</CardDescription>
              </div>
            </div>
            {/* Filters */}
            <div className="flex flex-wrap gap-3 mt-4">
              <div className="w-44">
                <Select value={expWorker} onValueChange={setExpWorker}>
                  <SelectTrigger>
                    <SelectValue placeholder="كل العمال" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">كل العمال</SelectItem>
                    {workers?.map(w => (
                      <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <Label className="whitespace-nowrap text-xs text-muted-foreground">من</Label>
                <Input type="date" dir="ltr" value={expDateFrom} onChange={e => setExpDateFrom(e.target.value)} className="w-44 text-sm" />
              </div>
              <div className="flex items-center gap-2">
                <Label className="whitespace-nowrap text-xs text-muted-foreground">إلى</Label>
                <Input type="date" dir="ltr" value={expDateTo} onChange={e => setExpDateTo(e.target.value)} className="w-44 text-sm" />
              </div>
              {(expWorker !== "all" || expDateFrom || expDateTo) && (
                <Button variant="ghost" size="sm" onClick={() => { setExpWorker("all"); setExpDateFrom(""); setExpDateTo(""); }}>
                  مسح الفلتر
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap">العامل</th>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap">التاريخ</th>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap">من</th>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap">إلى</th>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap">الساعات</th>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap">أجر/س</th>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap">المبلغ</th>
                    <th className="p-4 font-medium text-muted-foreground whitespace-nowrap w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {isHoursLoading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                      <tr key={i}>
                        {Array.from({length:8}).map((_,j) => <td key={j} className="p-4"><Skeleton className="h-5 w-16" /></td>)}
                      </tr>
                    ))
                  ) : !hoursEntries?.length ? (
                    <tr>
                      <td colSpan={8} className="p-12 text-center text-muted-foreground">
                        <div className="flex flex-col items-center justify-center">
                          <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                            <Clock className="w-6 h-6 opacity-40" />
                          </div>
                          <p>لا توجد سجلات ساعات بعد.</p>
                          <p className="text-xs mt-1">سجّل ساعات العمال من صفحة العمال</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    hoursEntries.map(e => (
                      <tr key={e.id} className="hover:bg-muted/30 transition-colors">
                        <td className="p-4 font-medium">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center text-xs font-bold shrink-0">
                              {e.workerName.substring(0, 1)}
                            </div>
                            {e.workerName}
                          </div>
                        </td>
                        <td className="p-4 text-muted-foreground whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <CalendarDays className="w-3.5 h-3.5" />
                            {e.date}
                          </div>
                        </td>
                        <td className="p-4 font-mono text-sm">{e.fromTime}</td>
                        <td className="p-4 font-mono text-sm">{e.toTime}</td>
                        <td className="p-4 font-bold">
                          <Badge variant="outline" className="bg-orange-50 text-orange-700 border-orange-200">
                            {e.hoursWorked.toFixed(1)}س
                          </Badge>
                        </td>
                        <td className="p-4 text-muted-foreground">{formatOrderAmount(e.hourlyRate, (e as any).currency)}</td>
                        <td className="p-4 font-bold text-orange-600">{formatOrderAmount(e.amount, (e as any).currency)}</td>
                        <td className="p-4">
                          <Button
                            variant="ghost" size="icon"
                            className="h-8 w-8 text-destructive/50 hover:text-destructive"
                            onClick={() => handleDeleteHours(e.id)}
                            disabled={deleteHours.isPending}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {hoursEntries && hoursEntries.length > 0 && (
                  <tfoot className="bg-muted/30 border-t-2">
                    <tr>
                      <td colSpan={4} className="p-4 font-semibold text-muted-foreground">الإجمالي</td>
                      <td className="p-4 font-bold">{totalHours.toFixed(1)}س</td>
                      <td className="p-4"></td>
                      <td className="p-4 font-bold text-orange-600 text-base"><DualCurrencyValue usd={totalExpensesUSD} lbp={totalExpensesLBP} /></td>
                      <td className="p-4"></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Payment Dialog */}
      <Dialog open={paymentDialog.open} onOpenChange={(open) => setPaymentDialog(prev => ({ ...prev, open }))}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="bg-primary/10 rounded-full p-1.5 flex items-center justify-center">
                <CreditCard className="w-4 h-4 text-primary" />
              </span>
              تسجيل دفعة جديدة
            </DialogTitle>
            <DialogDescription>تسجيل دفعة للزبون {paymentDialog.customerName}</DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <div className="bg-muted p-4 rounded-lg flex items-center justify-between">
              <span className="text-sm font-medium">المبلغ المتبقي:</span>
              <span className="font-bold text-rose-500 text-lg">{formatOrderAmount(paymentDialog.maxAmount, paymentDialog.currency)}</span>
            </div>
            <div className="space-y-2">
              <Label htmlFor="amount">المبلغ المدفوع (د.ج)</Label>
              <Input
                id="amount" type="number"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className="text-lg font-bold h-12"
                min="0" max={paymentDialog.maxAmount} step="100"
              />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1 rounded-xl" onClick={() => setPaymentAmount(paymentDialog.maxAmount.toString())}>
                المبلغ كاملاً
              </Button>
              <Button variant="outline" className="flex-1 rounded-xl" onClick={() => setPaymentAmount((paymentDialog.maxAmount / 2).toString())}>
                النصف
              </Button>
            </div>
          </div>
          <DialogFooter className="sm:justify-start flex-row gap-2">
            <Button className="flex-1 rounded-xl bg-gradient-to-l from-primary to-primary/85 border-0 shadow-md shadow-primary/20" onClick={handlePaymentSubmit} disabled={createPayment.isPending}>
              {createPayment.isPending ? "جاري التسجيل..." : "تأكيد الدفع"}
            </Button>
            <Button variant="outline" className="flex-1 rounded-xl" onClick={() => setPaymentDialog(prev => ({ ...prev, open: false }))}>
              إلغاء
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
