import React, { useState } from "react";
import { 
  useListOrders, 
  useGetDashboardSummary, 
  useCreatePayment 
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Wallet, Search, ArrowDownRight, CreditCard, ChevronLeft } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { getListOrdersQueryKey, getGetDashboardSummaryQueryKey } from "@workspace/api-client-react";

export default function Payments() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [paymentDialog, setPaymentDialog] = useState<{ open: boolean, orderId: number, maxAmount: number, customerName: string }>({ open: false, orderId: 0, maxAmount: 0, customerName: "" });
  const [paymentAmount, setPaymentAmount] = useState<string>("");
  
  const queryClient = useQueryClient();

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: summary, isLoading: isSummaryLoading } = useGetDashboardSummary();
  
  // We fetch all orders but filter locally for those with debt
  const { data: orders, isLoading: isOrdersLoading } = useListOrders({
    search: debouncedSearch || undefined,
  });

  const ordersWithDebt = orders?.filter(o => o.price > o.paidAmount) || [];

  const createPayment = useCreatePayment();

  const handlePaymentSubmit = () => {
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error("الرجاء إدخال مبلغ صحيح");
      return;
    }
    if (amount > paymentDialog.maxAmount) {
      toast.error("المبلغ المدخل أكبر من الدين المتبقي");
      return;
    }

    createPayment.mutate(
      { data: { orderId: paymentDialog.orderId, amount } },
      {
        onSuccess: () => {
          toast.success("تم تسجيل الدفعة بنجاح");
          setPaymentDialog({ ...paymentDialog, open: false });
          setPaymentAmount("");
          queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        },
        onError: () => {
          toast.error("حدث خطأ أثناء تسجيل الدفعة");
        }
      }
    );
  };

  const openPaymentDialog = (order: any) => {
    const remaining = order.price - order.paidAmount;
    setPaymentDialog({
      open: true,
      orderId: order.id,
      maxAmount: remaining,
      customerName: order.customerName || "زبون غير معروف"
    });
    setPaymentAmount(remaining.toString());
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">المدفوعات والديون</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="bg-primary text-primary-foreground border-none">
          <CardContent className="p-6 flex items-center justify-between">
            <div>
              <p className="text-primary-foreground/80 mb-1">إجمالي الديون المتبقية</p>
              {isSummaryLoading ? (
                <Skeleton className="h-10 w-32 bg-primary-foreground/20" />
              ) : (
                <h3 className="text-4xl font-bold">{formatCurrency(summary?.outstandingDebt ?? 0)}</h3>
              )}
            </div>
            <div className="bg-primary-foreground/20 p-4 rounded-xl">
              <ArrowDownRight className="w-8 h-8" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-emerald-50 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/30">
          <CardContent className="p-6 flex items-center justify-between">
            <div>
              <p className="text-emerald-700 dark:text-emerald-400 mb-1">تم تحصيله اليوم</p>
              {isSummaryLoading ? (
                <Skeleton className="h-10 w-32 bg-emerald-200/50 dark:bg-emerald-800/50" />
              ) : (
                <h3 className="text-4xl font-bold text-emerald-800 dark:text-emerald-300">{formatCurrency(summary?.revenueToday ?? 0)}</h3>
              )}
            </div>
            <div className="bg-emerald-200/50 dark:bg-emerald-800/50 p-4 rounded-xl text-emerald-700 dark:text-emerald-400">
              <Wallet className="w-8 h-8" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
          <div>
            <CardTitle>سجل الديون</CardTitle>
            <CardDescription>الطلبيات التي لم يتم تسديد ثمنها بالكامل</CardDescription>
          </div>
          <div className="relative w-64 hidden sm:block">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input 
              placeholder="ابحث..." 
              className="pr-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="p-4 sm:hidden">
            <div className="relative w-full">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input 
                placeholder="ابحث..." 
                className="pr-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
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
                      <td className="p-4"><Skeleton className="h-5 w-20" /></td>
                      <td className="p-4"><Skeleton className="h-5 w-32" /></td>
                      <td className="p-4"><Skeleton className="h-5 w-24" /></td>
                      <td className="p-4"><Skeleton className="h-5 w-24" /></td>
                      <td className="p-4"><Skeleton className="h-5 w-24" /></td>
                      <td className="p-4"><Skeleton className="h-9 w-28" /></td>
                    </tr>
                  ))
                ) : ordersWithDebt.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center">
                        <Wallet className="w-12 h-12 mb-4 opacity-20" />
                        <p>لا توجد ديون مسجلة! جميع الطلبيات المعروضة خالصة.</p>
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
                          <div className="text-xs text-muted-foreground">{formatDate(order.createdAt)}</div>
                        </td>
                        <td className="p-4 font-medium">
                          {order.customerName || "زبون غير مسجل"}
                        </td>
                        <td className="p-4">{formatCurrency(order.price)}</td>
                        <td className="p-4 text-muted-foreground">{formatCurrency(order.paidAmount)}</td>
                        <td className="p-4 font-bold text-rose-500">{formatCurrency(remaining)}</td>
                        <td className="p-4">
                          <Button 
                            size="sm" 
                            className="w-full gap-2" 
                            variant="outline"
                            onClick={() => openPaymentDialog(order)}
                          >
                            <CreditCard className="w-4 h-4" />
                            تسديد
                          </Button>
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

      <Dialog open={paymentDialog.open} onOpenChange={(open) => setPaymentDialog(prev => ({ ...prev, open }))}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>تسجيل دفعة جديدة</DialogTitle>
            <DialogDescription>
              تسجيل دفعة للزبون {paymentDialog.customerName}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            <div className="bg-muted p-4 rounded-lg flex items-center justify-between">
              <span className="text-sm font-medium">المبلغ المتبقي:</span>
              <span className="font-bold text-rose-500 text-lg">{formatCurrency(paymentDialog.maxAmount)}</span>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="amount">المبلغ المدفوع (د.ج)</Label>
              <Input 
                id="amount" 
                type="number" 
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className="text-lg font-bold h-12"
                min="0"
                max={paymentDialog.maxAmount}
                step="100"
              />
            </div>
            
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                className="flex-1" 
                onClick={() => setPaymentAmount(paymentDialog.maxAmount.toString())}
              >
                المبلغ كاملاً
              </Button>
              <Button 
                variant="outline" 
                className="flex-1" 
                onClick={() => setPaymentAmount((paymentDialog.maxAmount / 2).toString())}
              >
                النصف
              </Button>
            </div>
          </div>
          
          <DialogFooter className="sm:justify-start flex-row gap-2">
            <Button 
              className="flex-1 bg-emerald-600 hover:bg-emerald-700" 
              onClick={handlePaymentSubmit}
              disabled={createPayment.isPending}
            >
              {createPayment.isPending ? "جاري التسجيل..." : "تأكيد الدفع"}
            </Button>
            <Button 
              variant="outline" 
              className="flex-1"
              onClick={() => setPaymentDialog(prev => ({ ...prev, open: false }))}
            >
              إلغاء
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}