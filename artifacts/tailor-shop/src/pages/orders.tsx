import React, { useState } from "react";
import { motion } from "framer-motion";
import { 
  useListOrders, 
  useUpdateOrderStatus, 
  useCreateOrder,
  useListCustomers,
  useListWorkers,
  OrderStatus,
  Order
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { formatCurrency, formatDate } from "@/lib/utils";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Search, Plus, Printer, MoreVertical, CheckSquare, Package, Clock, CheckCircle2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { PrintLabel } from "@/components/print-label";
import { getListOrdersQueryKey, getGetDashboardSummaryQueryKey } from "@workspace/api-client-react";

const BAG_COLORS = ["أحمر", "أزرق", "أخضر", "أصفر", "أبيض", "أسود", "رمادي", "بنفسجي", "بيج", "بني", "برتقالي", "وردي"];

type NewOrderForm = {
  customerId: string;
  workerId: string;
  piecesCount: string;
  bagColor: string;
  price: string;
  paidAmount: string;
  deliveryDate: string;
  notes: string;
};

const emptyForm: NewOrderForm = {
  customerId: "",
  workerId: "",
  piecesCount: "",
  bagColor: "",
  price: "",
  paidAmount: "",
  deliveryDate: "",
  notes: "",
};

export default function Orders() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [orderToPrint, setOrderToPrint] = useState<Order | null>(null);
  const [showNewOrder, setShowNewOrder] = useState(false);
  const [form, setForm] = useState<NewOrderForm>(emptyForm);

  const queryClient = useQueryClient();

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: orders, isLoading } = useListOrders({ 
    search: debouncedSearch || undefined,
    status: statusFilter !== "all" ? statusFilter as any : undefined
  });

  const { data: customers } = useListCustomers();
  const { data: workers } = useListWorkers();
  const updateStatus = useUpdateOrderStatus();
  const createOrder = useCreateOrder();

  const handleStatusChange = (orderId: number, newStatus: OrderStatus) => {
    updateStatus.mutate(
      { id: orderId, data: { status: newStatus } },
      {
        onSuccess: () => {
          toast.success("تم تحديث حالة الطلبية بنجاح");
          queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        },
        onError: () => {
          toast.error("حدث خطأ أثناء تحديث حالة الطلبية");
        }
      }
    );
  };

  const handlePrint = (order: Order) => {
    setOrderToPrint(order);
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const handleOpenNew = () => {
    setForm(emptyForm);
    setShowNewOrder(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const piecesCount = parseInt(form.piecesCount);
    const price = parseFloat(form.price);

    if (!piecesCount || piecesCount < 1) {
      toast.error("يرجى إدخال عدد القطع");
      return;
    }
    if (!price || price < 0) {
      toast.error("يرجى إدخال السعر");
      return;
    }

    createOrder.mutate(
      {
        data: {
          piecesCount,
          price,
          customerId: form.customerId ? parseInt(form.customerId) : undefined,
          workerId: form.workerId ? parseInt(form.workerId) : undefined,
          bagColor: form.bagColor || undefined,
          deliveryDate: form.deliveryDate || undefined,
          paidAmount: form.paidAmount ? parseFloat(form.paidAmount) : undefined,
          notes: form.notes || undefined,
        }
      },
      {
        onSuccess: (order) => {
          toast.success(`تم إنشاء الطلبية ${order.orderNumber} بنجاح`);
          queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
          setShowNewOrder(false);
        },
        onError: () => {
          toast.error("حدث خطأ أثناء إنشاء الطلبية");
        }
      }
    );
  };

  return (
    <div className="space-y-6 relative">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">الطلبيات</h1>
        <Button className="gap-2" onClick={handleOpenNew}>
          <Plus className="w-5 h-5" />
          طلبية جديدة
        </Button>
      </div>

      <Card>
        <CardContent className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between gap-4">
            <div className="relative max-w-md w-full">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input 
                placeholder="ابحث برقم الطلبية أو اسم الزبون..." 
                className="pr-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            
            <Tabs value={statusFilter} onValueChange={setStatusFilter} className="w-full sm:w-auto" dir="rtl">
              <TabsList className="w-full sm:w-auto overflow-x-auto flex">
                <TabsTrigger value="all" className="flex-1 sm:flex-none">الكل</TabsTrigger>
                <TabsTrigger value={OrderStatus.pending} className="flex-1 sm:flex-none">معلقة</TabsTrigger>
                <TabsTrigger value={OrderStatus.in_progress} className="flex-1 sm:flex-none">قيد التنفيذ</TabsTrigger>
                <TabsTrigger value={OrderStatus.ready} className="flex-1 sm:flex-none">جاهزة</TabsTrigger>
                <TabsTrigger value={OrderStatus.delivered} className="flex-1 sm:flex-none">تم التسليم</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="rounded-md border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">رقم الطلبية</th>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">الزبون</th>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">القطع / الكيس</th>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">العامل</th>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">الحالة</th>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">التسليم</th>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">الحساب</th>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i} className="border-b">
                        <td className="p-3"><Skeleton className="h-5 w-20" /></td>
                        <td className="p-3"><Skeleton className="h-5 w-32" /></td>
                        <td className="p-3"><Skeleton className="h-5 w-24" /></td>
                        <td className="p-3"><Skeleton className="h-5 w-24" /></td>
                        <td className="p-3"><Skeleton className="h-6 w-20 rounded-full" /></td>
                        <td className="p-3"><Skeleton className="h-5 w-24" /></td>
                        <td className="p-3"><Skeleton className="h-5 w-24" /></td>
                        <td className="p-3"><Skeleton className="h-8 w-8 rounded-md" /></td>
                      </tr>
                    ))
                  ) : orders?.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-muted-foreground">
                        لا توجد طلبيات تطابق البحث
                      </td>
                    </tr>
                  ) : (
                    orders?.map((order, i) => (
                      <motion.tr 
                        key={order.id} 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.05 }}
                        className="border-b last:border-0 hover:bg-muted/30 transition-colors"
                      >
                        <td className="p-3 font-mono font-bold text-primary whitespace-nowrap">
                          {order.orderNumber}
                        </td>
                        <td className="p-3 font-medium whitespace-nowrap">
                          {order.customerName}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="bg-background">
                              {order.piecesCount} قطع
                            </Badge>
                            {order.bagColor && (
                              <span className="text-xs text-muted-foreground truncate max-w-[80px]" title={order.bagColor}>
                                {order.bagColor}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-muted-foreground whitespace-nowrap">
                          {order.workerName || "-"}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <Badge variant="outline" className={STATUS_COLORS[order.status]}>
                            {STATUS_ARABIC[order.status]}
                          </Badge>
                        </td>
                        <td className="p-3 text-muted-foreground whitespace-nowrap">
                          {formatDate(order.deliveryDate)}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="font-medium">{formatCurrency(order.price)}</span>
                            {order.price > order.paidAmount && (
                              <span className="text-xs text-rose-500">
                                متبقي: {formatCurrency(order.price - order.paidAmount)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3">
                          <DropdownMenu dir="rtl">
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreVertical className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem onClick={() => handlePrint(order)} className="gap-2 cursor-pointer">
                                <Printer className="w-4 h-4 text-muted-foreground" />
                                طباعة الملصق
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">تحديث الحالة</div>
                              {order.status !== OrderStatus.pending && (
                                <DropdownMenuItem onClick={() => handleStatusChange(order.id, OrderStatus.pending)} className="gap-2 cursor-pointer">
                                  <Clock className="w-4 h-4 text-amber-500" />
                                  معلقة
                                </DropdownMenuItem>
                              )}
                              {order.status !== OrderStatus.in_progress && (
                                <DropdownMenuItem onClick={() => handleStatusChange(order.id, OrderStatus.in_progress)} className="gap-2 cursor-pointer">
                                  <Package className="w-4 h-4 text-blue-500" />
                                  قيد التنفيذ
                                </DropdownMenuItem>
                              )}
                              {order.status !== OrderStatus.ready && (
                                <DropdownMenuItem onClick={() => handleStatusChange(order.id, OrderStatus.ready)} className="gap-2 cursor-pointer">
                                  <CheckSquare className="w-4 h-4 text-emerald-500" />
                                  جاهزة
                                </DropdownMenuItem>
                              )}
                              {order.status !== OrderStatus.delivered && (
                                <DropdownMenuItem onClick={() => handleStatusChange(order.id, OrderStatus.delivered)} className="gap-2 cursor-pointer">
                                  <CheckCircle2 className="w-4 h-4 text-slate-500" />
                                  تم التسليم
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </motion.tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </CardContent>
      </Card>
      
      {/* Hidden print area */}
      <PrintLabel order={orderToPrint} />

      {/* New Order Dialog */}
      <Dialog open={showNewOrder} onOpenChange={setShowNewOrder}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-xl">طلبية جديدة</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Customer */}
            <div className="space-y-1.5">
              <Label>الزبون</Label>
              <Select value={form.customerId} onValueChange={(v) => setForm(f => ({ ...f, customerId: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="اختر الزبون..." />
                </SelectTrigger>
                <SelectContent>
                  {customers?.map(c => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Worker */}
            <div className="space-y-1.5">
              <Label>العامل</Label>
              <Select value={form.workerId} onValueChange={(v) => setForm(f => ({ ...f, workerId: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="اختر العامل..." />
                </SelectTrigger>
                <SelectContent>
                  {workers?.filter(w => w.active).map(w => (
                    <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Pieces + Bag Color */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>عدد القطع <span className="text-destructive">*</span></Label>
                <Input
                  type="number"
                  min="1"
                  placeholder="3"
                  value={form.piecesCount}
                  onChange={e => setForm(f => ({ ...f, piecesCount: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>لون الكيس</Label>
                <Select value={form.bagColor} onValueChange={(v) => setForm(f => ({ ...f, bagColor: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="اختر..." />
                  </SelectTrigger>
                  <SelectContent>
                    {BAG_COLORS.map(c => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Price + Paid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>السعر الكلي <span className="text-destructive">*</span></Label>
                <Input
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="150"
                  value={form.price}
                  onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>المبلغ المدفوع</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="0"
                  value={form.paidAmount}
                  onChange={e => setForm(f => ({ ...f, paidAmount: e.target.value }))}
                />
              </div>
            </div>

            {/* Delivery date */}
            <div className="space-y-1.5">
              <Label>تاريخ التسليم</Label>
              <Input
                type="date"
                value={form.deliveryDate}
                onChange={e => setForm(f => ({ ...f, deliveryDate: e.target.value }))}
              />
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <Label>ملاحظات</Label>
              <Textarea
                placeholder="أي تفاصيل إضافية..."
                rows={3}
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowNewOrder(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={createOrder.isPending}>
                {createOrder.isPending ? "جاري الحفظ..." : "حفظ الطلبية"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
