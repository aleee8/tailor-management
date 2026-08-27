import React, { useState, useRef } from "react";
import { motion } from "framer-motion";
import { 
  useListOrders, 
  useUpdateOrderStatus, 
  useUpdateOrder,
  useCreateOrder,
  useDeleteOrder,
  useCreateCustomer,
  useListCustomers,
  useListWorkers,
  OrderStatus,
  Order
} from "@workspace/api-client-react";
import { useScanOrderBarcode, getScanOrderBarcodeQueryKey, useCreatePayment } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { formatDate, formatDateTime } from "@/lib/utils";
import { useCurrency, USD_TO_LBP, formatOrderAmount } from "@/lib/currency";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";
import { TodayAlertButton, OverdueAlertButton } from "@/components/today-alert";

/** Convert form input to the stored amount.
 *  USD  → store as-is (dollars).
 *  LBP  → multiply by 1000 (user types 100 → store 100 000 ل.ل), no rate conversion.
 */
function toStored(amount: number, currency: "USD" | "LBP"): number {
  if (!amount) return 0;
  if (currency === "LBP") return Math.round(amount * 1000);
  return Math.round(amount * 100) / 100;
}
/** Reverse of toStored — converts DB value back to what the user should see in the input */
function fromStored(amount: number, currency: "USD" | "LBP"): string {
  if (!amount) return "0";
  if (currency === "LBP") return String(Math.round(amount / 1000));
  return String(amount);
}

async function setOutForDelivery(orderId: number, outForDelivery: boolean) {
  const token = getStoredToken();
  const res = await fetch(apiUrl(`/api/orders/${orderId}/delivery`), {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ outForDelivery }),
  });
  if (!res.ok) throw new Error("failed");
}
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Search, Plus, Printer, MoreVertical, CheckSquare, Package, Clock, CheckCircle2, Trash2, ScanLine, Loader2, CalendarDays, PackageCheck, X as XIcon, Pencil, HardHat, Truck } from "lucide-react";
import { getStoredToken } from "@/lib/auth";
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
import { printOrderLabel, printBagLabel } from "@/components/print-label";
import { AssignmentHistorySection } from "@/components/assignment-history";
import { apiUrl } from "@/lib/api-base";

const BAG_COLORS = ["أحمر", "أزرق", "أخضر", "أصفر", "أبيض", "أسود", "رمادي", "بنفسجي", "بيج", "بني", "برتقالي", "وردي"];

type NewOrderForm = {
  customerQuery: string;      // what user typed
  customerId: string;         // matched existing id, or "" for new
  newCustomerPhone: string;   // phone for brand-new customer
  workerId: string;
  piecesCount: string;
  bagColor: string;
  price: string;
  paidAmount: string;
  currency: "USD" | "LBP";
  deliveryDate: string;
  deliveryTime: string;
  notes: string;
};

const emptyForm: NewOrderForm = {
  customerQuery: "",
  customerId: "",
  newCustomerPhone: "",
  workerId: "",
  piecesCount: "",
  bagColor: "",
  price: "",
  paidAmount: "",
  currency: "USD",
  deliveryDate: "",
  deliveryTime: "",
  notes: "",
};

export default function Orders() {
  const { formatCurrency } = useCurrency();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [orderToPrint, setOrderToPrint] = useState<Order | null>(null); // unused after refactor, kept for type ref
  const [printChoiceOrder, setPrintChoiceOrder] = useState<Order | null>(null);
  const [showNewOrder, setShowNewOrder] = useState(false);
  const [form, setForm] = useState<NewOrderForm>(emptyForm);
  const [customerDropOpen, setCustomerDropOpen] = useState(false);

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
  const updateOrder = useUpdateOrder();
  const createOrder = useCreateOrder();
  const createCustomer = useCreateCustomer();
  const deleteOrder = useDeleteOrder();
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = React.useState<number | null>(null);

  // Edit order dialog
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [editForm, setEditForm] = useState({
    workerId: "",
    piecesCount: "",
    bagColor: "",
    price: "",
    paidAmount: "",
    currency: "USD" as "USD" | "LBP",
    deliveryDate: "",
    deliveryTime: "",
    notes: "",
  });

  const openEdit = (order: Order) => {
    setEditingOrder(order);
    setEditForm({
      workerId: order.workerId ? String(order.workerId) : "",
      piecesCount: String(order.piecesCount ?? ""),
      bagColor: order.bagColor || "",
      currency: (order.currency === "LBP" ? "LBP" : "USD") as "USD" | "LBP",
      price: fromStored(Number(order.price), order.currency === "LBP" ? "LBP" : "USD"),
      paidAmount: fromStored(Number(order.paidAmount), order.currency === "LBP" ? "LBP" : "USD"),
      deliveryDate: order.deliveryDate ? order.deliveryDate.slice(0, 10) : "",
      deliveryTime: order.deliveryTime || "",
      notes: order.notes || "",
    });
  };

  const handleSaveEdit = () => {
    if (!editingOrder) return;
    const piecesCount = parseInt(editForm.piecesCount);
    const price = toStored(parseFloat(editForm.price), editForm.currency);
    if (!piecesCount || piecesCount < 1) { toast.error("يرجى إدخال عدد القطع"); return; }
    if (isNaN(price) || price < 0) { toast.error("يرجى إدخال السعر"); return; }
    updateOrder.mutate(
      {
        id: editingOrder.id,
        data: {
          workerId: editForm.workerId ? parseInt(editForm.workerId) : undefined,
          piecesCount,
          bagColor: editForm.bagColor || undefined,
          price,
          paidAmount: editForm.paidAmount ? toStored(parseFloat(editForm.paidAmount), editForm.currency) : 0,
          currency: editForm.currency,
          deliveryDate: editForm.deliveryDate || undefined,
          deliveryTime: editForm.deliveryTime || undefined,
          notes: editForm.notes || undefined,
        },
      },
      {
        onSuccess: () => {
          toast.success("تم تعديل الطلبية بنجاح");
          queryClient.invalidateQueries();
          setEditingOrder(null);
        },
        onError: () => toast.error("حدث خطأ أثناء تعديل الطلبية"),
      }
    );
  };

  // Barcode / name scan
  const [scanInput, setScanInput] = useState("");
  const [scanQuery, setScanQuery] = useState("");
  const [scanDialogOpen, setScanDialogOpen] = useState(false);
  const scanRef = useRef<HTMLInputElement>(null);

  const { data: scannedOrder, isFetching: scanLoading } = useScanOrderBarcode(scanQuery, {
    query: { enabled: !!scanQuery, retry: false } as any,
  });

  const nameMatches = scanQuery && !scannedOrder && !scanLoading
    ? (orders ?? []).filter(o =>
        o.customerName?.toLowerCase().includes(scanQuery.toLowerCase()),
      )
    : [];

  const createPayment = useCreatePayment();
  const [payInputs, setPayInputs] = useState<Record<number, string>>({});

  const handlePay = (orderId: number, maxAmount: number) => {
    const amount = parseFloat(payInputs[orderId] ?? "");
    if (isNaN(amount) || amount <= 0) { toast.error("الرجاء إدخال مبلغ صحيح"); return; }
    if (amount > maxAmount) { toast.error("المبلغ أكبر من الدين المتبقي"); return; }
    createPayment.mutate(
      { data: { orderId, amount } },
      {
        onSuccess: () => {
          toast.success("تم تسجيل الدفعة ✓");
          setPayInputs(p => { const n = { ...p }; delete n[orderId]; return n; });
          queryClient.invalidateQueries();
        },
        onError: () => toast.error("حدث خطأ"),
      }
    );
  };

  const closeScanDialog = () => {
    setScanDialogOpen(false);
    setScanQuery("");
    setScanInput("");
    setPayInputs({});
    scanRef.current?.focus();
  };

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    const q = scanInput.trim();
    if (!q) return;
    queryClient.invalidateQueries({ queryKey: getScanOrderBarcodeQueryKey(q) });
    setScanQuery(q);
    setScanDialogOpen(true);
  };

  // Filtered customer list for combobox
  const filteredCustomers = (customers ?? []).filter(c =>
    form.customerQuery ? c.name.includes(form.customerQuery) : true
  );
  const isNewCustomer =
    form.customerQuery.trim().length > 0 &&
    !customers?.some(c => c.name === form.customerQuery.trim());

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

  const handlePrint = (order: Order) => {
    setPrintChoiceOrder(order);
  };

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

  const handleToggleDelivery = (order: Order) => {
    const next = !(order as any).outForDelivery;
    setOutForDelivery(order.id, next)
      .then(() => {
        toast.success(next ? "تم تعيين الطلبية للتوصيل" : "تم إلغاء تعيين التوصيل");
        queryClient.invalidateQueries();
      })
      .catch(() => toast.error("حدث خطأ"));
  };

  const handleOpenNew = () => {
    setForm(emptyForm);
    setShowNewOrder(true);
  };

  const doCreateOrder = (customerId?: number) => {
    const piecesCount = parseInt(form.piecesCount);
    const price = toStored(parseFloat(form.price), form.currency);
    createOrder.mutate(
      {
        data: {
          piecesCount,
          price,
          customerId: customerId ?? (form.customerId ? parseInt(form.customerId) : undefined),
          workerId: form.workerId ? parseInt(form.workerId) : undefined,
          bagColor: form.bagColor || undefined,
          deliveryDate: form.deliveryDate || undefined,
          deliveryTime: form.deliveryTime || undefined,
          paidAmount: form.paidAmount ? toStored(parseFloat(form.paidAmount), form.currency) : undefined,
          currency: form.currency,
          notes: form.notes || undefined,
        }
      },
      {
        onSuccess: (order) => {
          toast.success(`تم إنشاء الطلبية ${order.orderNumber} بنجاح`);
          queryClient.invalidateQueries();
          setShowNewOrder(false);
          setPrintChoiceOrder(order);
        },
        onError: () => {
          toast.error("حدث خطأ أثناء إنشاء الطلبية");
        }
      }
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const piecesCount = parseInt(form.piecesCount);
    const price = parseFloat(form.price);

    if (!piecesCount || piecesCount < 1) {
      toast.error("يرجى إدخال عدد القطع");
      return;
    }
    if (isNaN(price) || price < 0) {
      toast.error("يرجى إدخال السعر");
      return;
    }

    // New customer: create them first, then create the order
    if (isNewCustomer) {
      createCustomer.mutate(
        { data: { name: form.customerQuery.trim(), phone: form.newCustomerPhone.trim() || undefined } },
        {
          onSuccess: (customer) => {
            toast.success(`تمت إضافة الزبون "${customer.name}"`);
            queryClient.invalidateQueries();
            doCreateOrder(customer.id);
          },
          onError: () => toast.error("حدث خطأ أثناء إضافة الزبون"),
        }
      );
      return;
    }

    doCreateOrder();
  };

  return (
    <div className="space-y-6 relative">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">الطلبيات</h1>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          {/* Scan bar */}
          <form onSubmit={handleScan} className="flex gap-2">
            <div className="relative">
              <ScanLine className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                ref={scanRef}
                value={scanInput}
                onChange={e => setScanInput(e.target.value)}
                placeholder="باركود أو اسم..."
                className="pr-9 h-10 w-44 rounded-xl"
                autoComplete="off"
              />
            </div>
            <Button type="submit" variant="outline" className="h-10 px-3 gap-1.5 rounded-xl" disabled={scanLoading}>
              {scanLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanLine className="w-4 h-4" />}
            </Button>
          </form>
          <OverdueAlertButton />
          <TodayAlertButton />
          <Button className="gap-2 rounded-2xl bg-gradient-to-l from-primary to-primary/85 shadow-md shadow-primary/20 hover:shadow-lg transition-shadow border-0" onClick={handleOpenNew}>
            <span className="bg-white/15 rounded-full p-1.5 flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </span>
            طلبية جديدة
          </Button>
        </div>
      </div>

      {/* Scan dialog */}
      <Dialog open={scanDialogOpen} onOpenChange={v => { if (!v) closeScanDialog(); }}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="bg-primary/10 rounded-full p-1.5 flex items-center justify-center">
                <ScanLine className="w-4 h-4 text-primary" />
              </span>
              {scannedOrder ? scannedOrder.orderNumber : scanQuery ? `نتائج: ${scanQuery}` : "بحث"}
            </DialogTitle>
          </DialogHeader>

          {scanLoading && (
            <div className="flex justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          )}

          {/* Single barcode result */}
          {!scanLoading && scannedOrder && (
            <div className="space-y-3 border border-border/60 rounded-2xl p-4 bg-card shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                    {(scannedOrder.customerName || "؟").charAt(0)}
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <span className="font-bold text-base truncate block">{scannedOrder.customerName || "—"}</span>
                    <div className="font-mono text-xs text-muted-foreground">{scannedOrder.orderNumber}</div>
                  </div>
                </div>
                <Badge variant="outline" className={STATUS_COLORS[scannedOrder.status]}>
                  {STATUS_ARABIC[scannedOrder.status]}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <span>{scannedOrder.piecesCount} قطعة</span>
                {scannedOrder.bagColor && <span>كيس {scannedOrder.bagColor}</span>}
                {scannedOrder.workerName && <span>العامل: {scannedOrder.workerName}</span>}
              </div>
              {(scannedOrder.deliveryDate || scannedOrder.deliveryTime) && (
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <CalendarDays className="w-3 h-3" />
                  {formatDate(scannedOrder.deliveryDate)}
                  {scannedOrder.deliveryTime && <span className="text-amber-600 font-medium mr-1">⏰ {scannedOrder.deliveryTime}</span>}
                </div>
              )}
              <AssignmentHistorySection orderId={scannedOrder.id} />
              {(() => {
                const remaining = Number(scannedOrder.price) - Number(scannedOrder.paidAmount);
                return (
                  <div className="space-y-2 bg-muted/40 rounded-xl px-3 py-2">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-bold text-amber-600 dark:text-amber-400">{formatOrderAmount(Number(scannedOrder.price), scannedOrder.currency)}</span>
                      {remaining > 0 && <span className="text-rose-500 text-xs font-medium">متبقي: {formatOrderAmount(remaining, scannedOrder.currency)}</span>}
                      {remaining <= 0 && <span className="text-emerald-600 text-xs">مدفوع بالكامل</span>}
                    </div>
                    {remaining > 0 && (
                      <div className="flex gap-2">
                        <Input
                          type="number" min="0.01" step="0.01"
                          placeholder={`المبلغ (max ${formatOrderAmount(remaining, scannedOrder.currency)})`}
                          value={payInputs[scannedOrder.id] ?? ""}
                          onChange={e => setPayInputs(p => ({ ...p, [scannedOrder.id]: e.target.value }))}
                          className="h-9 text-sm rounded-lg"
                        />
                        <Button className="h-9 shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 rounded-lg"
                          disabled={createPayment.isPending}
                          onClick={() => handlePay(scannedOrder.id, remaining)}>
                          دفع
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })()}
              <div className="flex gap-2 pt-1">
                {scannedOrder.status !== OrderStatus.delivered ? (
                  <Button className="flex-1 gap-2 bg-gray-700 hover:bg-gray-800 text-white rounded-xl"
                    disabled={updateStatus.isPending}
                    onClick={() => {
                      updateStatus.mutate({ id: scannedOrder.id, data: { status: OrderStatus.delivered } }, {
                        onSuccess: () => { toast.success("تم التسليم ✓"); queryClient.invalidateQueries(); closeScanDialog(); },
                        onError: () => toast.error("حدث خطأ"),
                      });
                    }}>
                    <PackageCheck className="w-4 h-4" />تم التسليم
                  </Button>
                ) : (
                  <p className="flex-1 text-center text-sm text-muted-foreground py-1">تم تسليم هذه الطلبية</p>
                )}
                <Button variant="outline" className="rounded-xl" onClick={closeScanDialog}><XIcon className="w-4 h-4" /></Button>
              </div>
            </div>
          )}

          {/* Name matches list */}
          {!scanLoading && !scannedOrder && nameMatches.length > 0 && (
            <div className="space-y-3 max-h-[60vh] overflow-y-auto">
              <p className="text-xs text-muted-foreground">{nameMatches.length} نتيجة</p>
              {nameMatches.map(order => (
                <div key={order.id} className="border border-border/60 rounded-2xl p-3 space-y-2 bg-card shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                        {(order.customerName || "؟").charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate">{order.customerName || "—"}</div>
                        <div className="font-mono text-xs text-muted-foreground">{order.orderNumber}</div>
                      </div>
                    </div>
                    <Badge variant="outline" className={`shrink-0 ${STATUS_COLORS[order.status]}`}>
                      {STATUS_ARABIC[order.status]}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3">
                    <span>{order.piecesCount} قطعة</span>
                    {order.bagColor && <span>كيس {order.bagColor}</span>}
                    {order.workerName && <span>العامل: {order.workerName}</span>}
                  </div>
                  {(order.deliveryDate || order.deliveryTime) && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarDays className="w-3 h-3" />
                      {formatDate(order.deliveryDate)}
                      {order.deliveryTime && <span className="text-amber-600 font-medium mr-1">⏰ {order.deliveryTime}</span>}
                    </div>
                  )}
                  {(() => {
                    const remaining = Number(order.price) - Number(order.paidAmount);
                    return (
                      <div className="space-y-1.5 bg-muted/40 rounded-xl px-2.5 py-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-amber-600 dark:text-amber-400">{formatOrderAmount(Number(order.price), order.currency)}</span>
                          {remaining > 0 && <span className="text-rose-500 font-medium">متبقي: {formatOrderAmount(remaining, order.currency)}</span>}
                          {remaining <= 0 && <span className="text-emerald-600">مدفوع بالكامل</span>}
                        </div>
                        {remaining > 0 && (
                          <div className="flex gap-1.5">
                            <Input
                              type="number" min="0.01" step="0.01"
                              placeholder={formatOrderAmount(remaining, order.currency)}
                              value={payInputs[order.id] ?? ""}
                              onChange={e => setPayInputs(p => ({ ...p, [order.id]: e.target.value }))}
                              className="h-8 text-xs rounded-lg"
                            />
                            <Button size="sm" className="h-8 shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
                              disabled={createPayment.isPending}
                              onClick={() => handlePay(order.id, remaining)}>
                              دفع
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  {order.status !== OrderStatus.delivered && (
                    <Button size="sm" className="w-full gap-2 bg-gray-700 hover:bg-gray-800 text-white rounded-xl"
                      disabled={updateStatus.isPending}
                      onClick={() => {
                        updateStatus.mutate({ id: order.id, data: { status: OrderStatus.delivered } }, {
                          onSuccess: () => { toast.success("تم التسليم ✓"); queryClient.invalidateQueries(); },
                          onError: () => toast.error("حدث خطأ"),
                        });
                      }}>
                      <PackageCheck className="w-3.5 h-3.5" />تم التسليم
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Nothing found */}
          {!scanLoading && !scannedOrder && nameMatches.length === 0 && scanQuery && (
            <p className="text-center text-muted-foreground py-6">لم يتم العثور على نتائج</p>
          )}
        </DialogContent>
      </Dialog>

      <Card className="rounded-2xl border-border/60 shadow-sm">
        <CardContent className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between gap-4">
            <div className="relative max-w-md w-full">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="ابحث برقم الطلبية أو اسم الزبون..."
                className="pr-9 rounded-xl"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <Tabs value={statusFilter} onValueChange={setStatusFilter} className="w-full sm:w-auto" dir="rtl">
              <TabsList className="w-full sm:w-auto overflow-x-auto flex rounded-xl">
                <TabsTrigger value="all" className="flex-1 sm:flex-none rounded-lg">الكل</TabsTrigger>
                <TabsTrigger value={OrderStatus.pending} className="flex-1 sm:flex-none rounded-lg">معلقة</TabsTrigger>
                <TabsTrigger value={OrderStatus.in_progress} className="flex-1 sm:flex-none rounded-lg">قيد التنفيذ</TabsTrigger>
                <TabsTrigger value={OrderStatus.ready} className="flex-1 sm:flex-none rounded-lg">جاهزة</TabsTrigger>
                <TabsTrigger value={OrderStatus.delivered} className="flex-1 sm:flex-none rounded-lg">تم التسليم</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="rounded-2xl border border-border/60 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">رقم الطلبية</th>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">الزبون</th>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">القطع / الكيس</th>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">العامل</th>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">الحالة</th>
                    <th className="p-3 font-medium text-muted-foreground whitespace-nowrap">وقت الاستلام</th>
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
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                              {(order.customerName || "—").charAt(0)}
                            </div>
                            <span>{order.customerName || "—"}</span>
                          </div>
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
                          <div className="flex flex-col gap-1">
                            <Badge variant="outline" className={STATUS_COLORS[order.status]}>
                              {STATUS_ARABIC[order.status]}
                            </Badge>
                            {(order as any).outForDelivery && (
                              <Badge variant="outline" className="gap-1 bg-orange-500/10 text-orange-700 border-orange-300 dark:text-orange-400">
                                <Truck className="w-3 h-3" />
                                للتوصيل
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-muted-foreground whitespace-nowrap text-xs">
                          {formatDateTime(order.createdAt)}
                        </td>
                        <td className="p-3 text-muted-foreground whitespace-nowrap">
                          <div>{formatDate(order.deliveryDate)}</div>
                          {order.deliveryTime && (
                            <div className="text-xs text-amber-600 font-medium">⏰ {order.deliveryTime}</div>
                          )}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="font-bold text-amber-600 dark:text-amber-400">{formatOrderAmount(order.price, order.currency)}</span>
                            {order.price > order.paidAmount && (
                              <span className="text-xs text-rose-500 font-medium">
                                متبقي: {formatOrderAmount(order.price - order.paidAmount, order.currency)}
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
                              <DropdownMenuItem onClick={() => openEdit(order)} className="gap-2 cursor-pointer">
                                <Pencil className="w-4 h-4 text-muted-foreground" />
                                تعديل الطلبية
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handlePrint(order)} className="gap-2 cursor-pointer">
                                <Printer className="w-4 h-4 text-muted-foreground" />
                                طباعة الملصق
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleToggleDelivery(order)} className="gap-2 cursor-pointer">
                                <Truck className="w-4 h-4 text-muted-foreground" />
                                {(order as any).outForDelivery ? "إلغاء تعيين التوصيل" : "تعيين للتوصيل"}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => handleDeleteOrder(order.id)}
                                className="gap-2 cursor-pointer text-destructive focus:text-destructive"
                              >
                                <Trash2 className="w-4 h-4" />
                                {confirmDeleteOrderId === order.id ? "تأكيد الحذف؟" : "حذف الطلبية"}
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
      
      {/* New Order Dialog */}
      <Dialog open={showNewOrder} onOpenChange={setShowNewOrder}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <span className="bg-primary/10 rounded-full p-1.5 flex items-center justify-center">
                <Package className="w-4 h-4 text-primary" />
              </span>
              طلبية جديدة
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Customer combobox */}
            <div className="space-y-1.5">
              <Label>الزبون</Label>
              <div className="relative">
                <Input
                  placeholder="ابحث أو اكتب اسم زبون جديد..."
                  value={form.customerQuery}
                  autoComplete="off"
                  onFocus={() => setCustomerDropOpen(true)}
                  onBlur={() => setTimeout(() => setCustomerDropOpen(false), 150)}
                  onChange={e => setForm(f => ({
                    ...f,
                    customerQuery: e.target.value,
                    customerId: "",   // clear previous selection when typing
                  }))}
                />
                {/* Selected badge */}
                {form.customerId && (
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                    ✓
                  </span>
                )}
                {/* Dropdown */}
                {customerDropOpen && (
                  <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover shadow-md max-h-52 overflow-y-auto">
                    {filteredCustomers.length === 0 && !isNewCustomer && (
                      <div className="px-3 py-2 text-sm text-muted-foreground">لا توجد نتائج</div>
                    )}
                    {filteredCustomers.map(c => (
                      <button
                        key={c.id}
                        type="button"
                        className="w-full text-right px-3 py-2 text-sm hover:bg-muted transition-colors"
                        onMouseDown={() => {
                          setForm(f => ({ ...f, customerId: String(c.id), customerQuery: c.name }));
                          setCustomerDropOpen(false);
                        }}
                      >
                        {c.name}
                      </button>
                    ))}
                    {isNewCustomer && (
                      <button
                        type="button"
                        className="w-full text-right px-3 py-2 text-sm text-primary font-medium hover:bg-primary/10 transition-colors border-t flex items-center gap-2"
                        onMouseDown={() => {
                          // Keep customerQuery, leave customerId="" → submit will create new
                          setCustomerDropOpen(false);
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        إضافة "{form.customerQuery.trim()}" كزبون جديد
                      </button>
                    )}
                  </div>
                )}
              </div>
              {isNewCustomer && !customerDropOpen && (
                <p className="text-xs text-primary flex items-center gap-1">
                  <Plus className="w-3 h-3" />
                  سيتم إضافة "{form.customerQuery.trim()}" كزبون جديد عند الحفظ
                </p>
              )}
            </div>

            {/* Phone for new customer */}
            {isNewCustomer && (
              <div className="space-y-1.5 border border-primary/20 bg-primary/5 rounded-lg p-3">
                <Label className="text-primary text-xs font-semibold flex items-center gap-1">
                  <Plus className="w-3 h-3" />
                  رقم هاتف الزبون الجديد
                </Label>
                <Input
                  dir="ltr"
                  placeholder="05xxxxxxxx"
                  type="tel"
                  value={form.newCustomerPhone}
                  onChange={e => setForm(f => ({ ...f, newCustomerPhone: e.target.value }))}
                />
                <p className="text-xs text-muted-foreground">اختياري — يمكن إضافته لاحقاً من صفحة الزبائن</p>
              </div>
            )}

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
                <div className="flex gap-1">
                  <Input
                    type="number"
                    min="0"
                    step="0.5"
                    placeholder="150"
                    value={form.price}
                    onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                    required
                    className="flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => setForm(f => ({ ...f, currency: f.currency === "USD" ? "LBP" : "USD" }))}
                    className="px-2 rounded-md border text-xs font-bold w-14 bg-muted hover:bg-muted/80"
                  >
                    {form.currency === "USD" ? "$" : "ل.ل ×١٠٠٠"}
                  </button>
                </div>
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

            {/* Delivery date + time */}
            <div className="space-y-1.5">
              <Label>موعد التسليم <span className="text-muted-foreground text-xs font-normal">(اختياري)</span></Label>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="date"
                  value={form.deliveryDate}
                  onChange={e => setForm(f => ({ ...f, deliveryDate: e.target.value }))}
                />
                <Input
                  type="time"
                  value={form.deliveryTime}
                  onChange={e => setForm(f => ({ ...f, deliveryTime: e.target.value }))}
                  placeholder="وقت التسليم"
                />
              </div>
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
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setShowNewOrder(false)}>
                إلغاء
              </Button>
              <Button type="submit" className="rounded-xl bg-gradient-to-l from-primary to-primary/85 border-0 shadow-md shadow-primary/20" disabled={createOrder.isPending}>
                {createOrder.isPending ? "جاري الحفظ..." : "حفظ الطلبية"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Print choice dialog (shown after new order is created) ── */}
      <Dialog open={!!printChoiceOrder} onOpenChange={(open) => { if (!open) setPrintChoiceOrder(null); }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-center text-lg">طباعة الطلبية</DialogTitle>
          </DialogHeader>
          <p className="text-center text-sm text-muted-foreground -mt-1 mb-2">
            {printChoiceOrder?.orderNumber} — {printChoiceOrder?.customerName || "زبون غير محدد"}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              className="flex flex-col items-center gap-2 rounded-2xl border-2 border-border hover:border-primary hover:bg-primary/5 p-4 transition-colors"
              onClick={() => { if (printChoiceOrder) printOrderLabel(printChoiceOrder); }}
            >
              <span className="bg-primary/10 rounded-full p-2.5">
                <Printer className="w-6 h-6 text-primary" />
              </span>
              <span className="font-semibold text-sm">نسخة الزبون</span>
              <span className="text-xs text-muted-foreground text-center">وصل كامل بكل التفاصيل</span>
            </button>
            <button
              className="flex flex-col items-center gap-2 rounded-2xl border-2 border-border hover:border-primary hover:bg-primary/5 p-4 transition-colors"
              onClick={() => { if (printChoiceOrder) printBagLabel(printChoiceOrder); }}
            >
              <span className="bg-primary/10 rounded-full p-2.5">
                <Package className="w-6 h-6 text-primary" />
              </span>
              <span className="font-semibold text-sm">بطاقة الكيس</span>
              <span className="text-xs text-muted-foreground text-center">ملصق صغير للكيس</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 mt-1">
            <Button
              variant="outline"
              className="col-span-2 rounded-xl"
              onClick={() => {
                if (printChoiceOrder) {
                  printOrderLabel(printChoiceOrder);
                  setTimeout(() => printBagLabel(printChoiceOrder), 800);
                }
              }}
            >
              طباعة الاثنتين معاً
            </Button>
            <Button variant="ghost" className="col-span-2 text-muted-foreground rounded-xl" onClick={() => setPrintChoiceOrder(null)}>
              تخطي
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit order dialog */}
      <Dialog open={!!editingOrder} onOpenChange={open => { if (!open) setEditingOrder(null); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <span className="bg-primary/10 rounded-full p-1.5 flex items-center justify-center">
                <Pencil className="w-4 h-4 text-primary" />
              </span>
              تعديل الطلبية
            </DialogTitle>
          </DialogHeader>
          {editingOrder && (
            <div className="space-y-4">
              <div className="text-sm text-muted-foreground -mt-2">
                {editingOrder.customerName || "—"} · <span className="font-mono">{editingOrder.orderNumber}</span>
              </div>

              <div className="space-y-1.5">
                <Label>العامل</Label>
                <Select value={editForm.workerId} onValueChange={v => setEditForm(f => ({ ...f, workerId: v }))}>
                  <SelectTrigger><SelectValue placeholder="اختر العامل..." /></SelectTrigger>
                  <SelectContent>
                    {workers?.filter(w => w.active).map(w => (
                      <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>عدد القطع <span className="text-destructive">*</span></Label>
                  <Input type="number" min="1" value={editForm.piecesCount}
                    onChange={e => setEditForm(f => ({ ...f, piecesCount: e.target.value }))} required />
                </div>
                <div className="space-y-1.5">
                  <Label>لون الكيس</Label>
                  <Select value={editForm.bagColor} onValueChange={v => setEditForm(f => ({ ...f, bagColor: v }))}>
                    <SelectTrigger><SelectValue placeholder="اختر..." /></SelectTrigger>
                    <SelectContent>
                      {BAG_COLORS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>السعر الكلي <span className="text-destructive">*</span></Label>
                  <div className="flex gap-1">
                    <Input type="number" min="0" step="0.5" value={editForm.price}
                      onChange={e => setEditForm(f => ({ ...f, price: e.target.value }))} required className="flex-1" />
                    <button type="button"
                      onClick={() => setEditForm(f => ({ ...f, currency: f.currency === "USD" ? "LBP" : "USD" }))}
                      className="px-2 rounded-md border text-xs font-bold w-14 bg-muted hover:bg-muted/80">
                      {editForm.currency === "USD" ? "$" : "ل.ل"}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>المبلغ المدفوع</Label>
                  <Input type="number" min="0" step="0.5" value={editForm.paidAmount}
                    onChange={e => setEditForm(f => ({ ...f, paidAmount: e.target.value }))} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>موعد التسليم <span className="text-muted-foreground text-xs font-normal">(اختياري)</span></Label>
                <div className="grid grid-cols-2 gap-2">
                  <Input type="date" value={editForm.deliveryDate}
                    onChange={e => setEditForm(f => ({ ...f, deliveryDate: e.target.value }))} />
                  <Input type="time" value={editForm.deliveryTime}
                    onChange={e => setEditForm(f => ({ ...f, deliveryTime: e.target.value }))} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>ملاحظات</Label>
                <Textarea rows={3} value={editForm.notes}
                  onChange={e => setEditForm(f => ({ ...f, notes: e.target.value }))} />
              </div>

              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                <HardHat className="w-3.5 h-3.5 shrink-0" />
                لتغيير الزبون، احذف الطلبية وأنشئ طلبية جديدة بالزبون الصحيح.
              </p>

              <DialogFooter className="gap-2 pt-2">
                <Button type="button" variant="outline" className="rounded-xl" onClick={() => setEditingOrder(null)}>
                  إلغاء
                </Button>
                <Button type="button" className="rounded-xl bg-gradient-to-l from-primary to-primary/85 border-0 shadow-md shadow-primary/20" onClick={handleSaveEdit} disabled={updateOrder.isPending}>
                  {updateOrder.isPending ? "جاري الحفظ..." : "حفظ التعديلات"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
