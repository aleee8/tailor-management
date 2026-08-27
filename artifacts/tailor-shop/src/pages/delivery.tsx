import React, { useState } from "react";
import {
  useListOrders,
  useListWorkers,
  useUpdateOrderStatus,
  useCreateOrder,
  useCreateCustomer,
  Order,
  OrderStatus,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth, getStoredToken } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Truck, LogOut, Plus, Package, CheckCircle2, CalendarDays, Loader2, User, Search, HardHat,
} from "lucide-react";
import { formatOrderAmount } from "@/lib/currency";
import { formatDateTime } from "@/lib/utils";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";
import { toast } from "sonner";
import { apiUrl } from "@/lib/api-base";

/** LBP is typed unscaled by the user then stored ×1000 — same convention as orders.tsx */
function toStored(amount: number, currency: "USD" | "LBP"): number {
  if (!amount) return 0;
  if (currency === "LBP") return Math.round(amount * 1000);
  return Math.round(amount * 100) / 100;
}

async function confirmDelivery(orderId: number, amountCollected: number) {
  const token = getStoredToken();
  const res = await fetch(apiUrl(`/api/orders/${orderId}/confirm-delivery`), {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ amountCollected }),
  });
  if (!res.ok) throw new Error("failed");
}

async function assignWorker(orderId: number, workerId: number | null) {
  const token = getStoredToken();
  const res = await fetch(apiUrl(`/api/orders/${orderId}/assign`), {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ workerId }),
  });
  if (!res.ok) throw new Error("failed");
}

const STATUS_OPTIONS = [OrderStatus.pending, OrderStatus.in_progress, OrderStatus.ready, OrderStatus.delivered];

type NewOrderForm = {
  customerName: string;
  customerPhone: string;
  price: string;
  paidAmount: string;
  currency: "USD" | "LBP";
  notes: string;
};

const emptyForm: NewOrderForm = {
  customerName: "",
  customerPhone: "",
  price: "",
  paidAmount: "",
  currency: "USD",
  notes: "",
};

export default function DeliveryPortal() {
  const { logout } = useAuth();
  const queryClient = useQueryClient();

  const { data: orders, isLoading } = useListOrders(
    {},
    { query: { refetchInterval: 20_000 } as any },
  );
  const { data: workers } = useListWorkers();
  const updateStatus = useUpdateOrderStatus();

  const [search, setSearch] = useState("");

  const filteredOrders = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders ?? [];
    return (orders ?? []).filter((o) =>
      (o.customerName || "").toLowerCase().includes(q) ||
      (o.orderNumber || "").toLowerCase().includes(q) ||
      STATUS_ARABIC[o.status]?.toLowerCase().includes(q)
    );
  }, [orders, search]);

  const createOrder = useCreateOrder();
  const createCustomer = useCreateCustomer();

  const queue = filteredOrders.filter((o) => (o as any).outForDelivery);
  const myOrders = filteredOrders.filter((o) => (o as any).addedByRole === "delivery");

  const handleStatusChange = (orderId: number, status: OrderStatus) => {
    updateStatus.mutate(
      { id: orderId, data: { status } },
      {
        onSuccess: () => { toast.success("تم تحديث حالة الطلبية"); queryClient.invalidateQueries(); },
        onError: () => toast.error("حدث خطأ أثناء تحديث الحالة"),
      }
    );
  };

  const handleAssignWorker = (orderId: number, workerId: number | null) => {
    assignWorker(orderId, workerId)
      .then(() => { toast.success("تم تعيين العامل"); queryClient.invalidateQueries(); })
      .catch(() => toast.error("حدث خطأ أثناء تعيين العامل"));
  };

  // ── Confirm delivery dialog ──────────────────────────────────
  const [confirmOrder, setConfirmOrder] = useState<Order | null>(null);
  const [collectedAmount, setCollectedAmount] = useState("");
  const [confirming, setConfirming] = useState(false);

  const openConfirm = (order: Order) => {
    const remaining = Math.max(Number(order.price) - Number(order.paidAmount), 0);
    setConfirmOrder(order);
    setCollectedAmount(remaining ? String(remaining) : "0");
  };

  const handleConfirm = async () => {
    if (!confirmOrder) return;
    const amount = parseFloat(collectedAmount);
    if (isNaN(amount) || amount < 0) { toast.error("الرجاء إدخال مبلغ صحيح"); return; }
    setConfirming(true);
    try {
      await confirmDelivery(confirmOrder.id, amount);
      toast.success("تم تأكيد التسليم ✓");
      queryClient.invalidateQueries();
      setConfirmOrder(null);
    } catch {
      toast.error("حدث خطأ أثناء تأكيد التسليم");
    } finally {
      setConfirming(false);
    }
  };

  // ── New order dialog ──────────────────────────────────────────
  const [showNewOrder, setShowNewOrder] = useState(false);
  const [form, setForm] = useState<NewOrderForm>(emptyForm);

  const doCreateOrder = (customerId: number) => {
    const price = toStored(parseFloat(form.price) || 0, form.currency);
    const paidAmount = form.paidAmount ? toStored(parseFloat(form.paidAmount), form.currency) : 0;
    createOrder.mutate(
      {
        data: {
          customerId,
          piecesCount: 1,
          price,
          paidAmount,
          currency: form.currency,
          notes: form.notes || undefined,
        },
      },
      {
        onSuccess: (order) => {
          toast.success(`تم إنشاء الطلبية ${order.orderNumber} بنجاح`);
          queryClient.invalidateQueries();
          setShowNewOrder(false);
          setForm(emptyForm);
        },
        onError: () => toast.error("حدث خطأ أثناء إنشاء الطلبية"),
      }
    );
  };

  const handleSubmitNewOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.customerName.trim();
    if (!name) { toast.error("يرجى إدخال اسم الزبون"); return; }
    if (!form.price || isNaN(parseFloat(form.price))) { toast.error("يرجى إدخال السعر"); return; }

    createCustomer.mutate(
      { data: { name, phone: form.customerPhone.trim() || undefined } },
      {
        onSuccess: (customer) => doCreateOrder(customer.id),
        onError: () => toast.error("حدث خطأ أثناء إضافة الزبون"),
      }
    );
  };

  const busy = createOrder.isPending || createCustomer.isPending;

  /** Status + worker controls shared by both order lists */
  const OrderControls = ({ order }: { order: Order }) => (
    <div className="grid grid-cols-2 gap-2">
      <Select value={order.status} onValueChange={(v) => handleStatusChange(order.id, v as OrderStatus)}>
        <SelectTrigger className="h-9 text-xs rounded-lg">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {STATUS_OPTIONS.map((s) => (
            <SelectItem key={s} value={s}>{STATUS_ARABIC[s]}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={order.workerId ? String(order.workerId) : "none"}
        onValueChange={(v) => handleAssignWorker(order.id, v === "none" ? null : parseInt(v))}
      >
        <SelectTrigger className="h-9 text-xs rounded-lg">
          <SelectValue placeholder="العامل" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">بدون عامل</SelectItem>
          {workers?.filter((w) => w.active).map((w) => (
            <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <div dir="rtl" className="min-h-screen bg-muted/30 pb-10">
      {/* Header */}
      <div className="relative bg-gradient-to-br from-primary to-primary/85 text-primary-foreground py-5 px-4 shadow-lg border-b-2 border-secondary/50">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="bg-secondary/20 p-2.5 rounded-2xl shadow-inner shrink-0">
              <Truck className="w-6 h-6 text-secondary" />
            </div>
            <div>
              <h1 className="text-xl font-bold leading-none tracking-tight">محل الخياطة</h1>
              <p className="text-primary-foreground/70 text-xs mt-1">لوحة التوصيل</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="secondary" className="rounded-full px-3 py-1 font-bold">{queue.length} للتوصيل</Badge>
            <Button
              variant="ghost" size="icon"
              className="text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10 rounded-xl"
              onClick={async () => { await logout(); window.location.href = "/login"; }}
            >
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Search bar */}
      <div className="bg-background/90 backdrop-blur border-b sticky top-0 z-10 px-4 py-2.5">
        <div className="max-w-2xl mx-auto relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم الزبون، رقم الطلبية، أو الحالة..."
            className="pr-9 rounded-xl shadow-sm"
          />
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 pt-6 space-y-6">
        {/* Add order button */}
        <Button
          className="w-full gap-2 rounded-2xl h-12 bg-gradient-to-l from-primary to-primary/85 border-0 shadow-md shadow-primary/20 hover:shadow-lg transition-shadow"
          onClick={() => { setForm(emptyForm); setShowNewOrder(true); }}
        >
          <span className="bg-white/15 rounded-full p-1.5 flex items-center justify-center">
            <Plus className="w-4 h-4" />
          </span>
          طلبية جديدة
        </Button>

        {/* Queue: orders assigned for delivery */}
        <div className="space-y-3">
          <h2 className="font-bold text-sm text-muted-foreground flex items-center gap-1.5">
            <Truck className="w-4 h-4" />
            طلبيات للتوصيل
          </h2>
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)}
            </div>
          ) : queue.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground bg-card rounded-2xl border border-dashed text-sm">
              لا توجد طلبيات مُعيّنة للتوصيل حالياً
            </div>
          ) : (
            queue.map((order) => {
              const remaining = Math.max(Number(order.price) - Number(order.paidAmount), 0);
              return (
                <Card key={order.id} className="rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                          {(order.customerName || "؟").charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate">{order.customerName || "—"}</div>
                          <div className="font-mono text-xs text-muted-foreground">{order.orderNumber}</div>
                        </div>
                      </div>
                      <Badge variant="outline" className={STATUS_COLORS[order.status]}>
                        {STATUS_ARABIC[order.status]}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2 text-sm bg-muted/40 rounded-xl px-3 py-2">
                      <span className="font-bold text-amber-600 dark:text-amber-400">{formatOrderAmount(Number(order.price), (order as any).currency)}</span>
                      {remaining > 0 ? (
                        <span className="text-rose-500 text-xs font-medium">متبقي: {formatOrderAmount(remaining, (order as any).currency)}</span>
                      ) : (
                        <span className="text-emerald-600 text-xs">مدفوع بالكامل</span>
                      )}
                    </div>

                    <OrderControls order={order} />

                    <Button
                      className="w-full gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border-0"
                      onClick={() => openConfirm(order)}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      تأكيد التسليم
                    </Button>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>

        {/* My added orders */}
        <div className="space-y-3">
          <h2 className="font-bold text-sm text-muted-foreground flex items-center gap-1.5">
            <User className="w-4 h-4" />
            طلبياتي المضافة
          </h2>
          {isLoading ? (
            <Skeleton className="h-20 w-full rounded-2xl" />
          ) : myOrders.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground bg-card rounded-2xl border border-dashed text-sm">
              لم تُضف أي طلبية بعد
            </div>
          ) : (
            myOrders.map((order) => {
              const remaining = Math.max(Number(order.price) - Number(order.paidAmount), 0);
              return (
                <Card key={order.id} className="rounded-2xl border-border/60 shadow-sm">
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                          {(order.customerName || "؟").charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate">{order.customerName || "—"}</div>
                          <div className="font-mono text-xs text-muted-foreground">{order.orderNumber}</div>
                        </div>
                      </div>
                      <Badge variant="outline" className={STATUS_COLORS[order.status]}>
                        {STATUS_ARABIC[order.status]}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarDays className="w-3.5 h-3.5" />
                      {formatDateTime(order.createdAt)}
                    </div>
                    {order.workerName && (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <HardHat className="w-3.5 h-3.5" />
                        {order.workerName}
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-sm bg-muted/40 rounded-xl px-3 py-2">
                      <span className="font-bold text-amber-600 dark:text-amber-400">{formatOrderAmount(Number(order.price), (order as any).currency)}</span>
                      {remaining > 0 && (
                        <span className="text-rose-500 text-xs font-medium">متبقي: {formatOrderAmount(remaining, (order as any).currency)}</span>
                      )}
                    </div>
                    <OrderControls order={order} />
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </div>

      {/* Confirm delivery dialog */}
      <Dialog open={!!confirmOrder} onOpenChange={(open) => !open && setConfirmOrder(null)}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="bg-emerald-500/10 rounded-full p-1.5 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </span>
              تأكيد التسليم
            </DialogTitle>
            <DialogDescription>
              {confirmOrder?.customerName} · <span className="font-mono">{confirmOrder?.orderNumber}</span>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>المبلغ الذي تم تحصيله</Label>
              <Input
                type="number" min="0" step="0.5"
                value={collectedAmount}
                onChange={(e) => setCollectedAmount(e.target.value)}
                className="text-lg font-bold h-12"
                autoFocus
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" className="flex-1 rounded-xl" onClick={() => setConfirmOrder(null)}>
              إلغاء
            </Button>
            <Button
              className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border-0"
              onClick={handleConfirm}
              disabled={confirming}
            >
              {confirming ? <Loader2 className="w-4 h-4 animate-spin" /> : "تأكيد"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New order dialog */}
      <Dialog open={showNewOrder} onOpenChange={setShowNewOrder}>
        <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="bg-primary/10 rounded-full p-1.5 flex items-center justify-center">
                <Package className="w-4 h-4 text-primary" />
              </span>
              طلبية جديدة
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmitNewOrder} className="space-y-4">
            <div className="space-y-1.5">
              <Label>اسم الزبون <span className="text-destructive">*</span></Label>
              <Input
                value={form.customerName}
                onChange={(e) => setForm((f) => ({ ...f, customerName: e.target.value }))}
                placeholder="اسم الزبون"
                autoFocus
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>رقم الهاتف</Label>
              <Input
                dir="ltr"
                type="tel"
                value={form.customerPhone}
                onChange={(e) => setForm((f) => ({ ...f, customerPhone: e.target.value }))}
                placeholder="05xxxxxxxx"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>السعر <span className="text-destructive">*</span></Label>
                <div className="flex gap-1">
                  <Input
                    type="number" min="0" step="0.5"
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                    required
                    className="flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, currency: f.currency === "USD" ? "LBP" : "USD" }))}
                    className="px-2 rounded-md border text-xs font-bold w-14 bg-muted hover:bg-muted/80"
                  >
                    {form.currency === "USD" ? "$" : "ل.ل ×١٠٠٠"}
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>المبلغ المحصّل الآن</Label>
                <Input
                  type="number" min="0" step="0.5"
                  value={form.paidAmount}
                  onChange={(e) => setForm((f) => ({ ...f, paidAmount: e.target.value }))}
                  placeholder="0"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>ملاحظات</Label>
              <Textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="أي تفاصيل إضافية..."
              />
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setShowNewOrder(false)}>
                إلغاء
              </Button>
              <Button type="submit" className="rounded-xl bg-gradient-to-l from-primary to-primary/85 border-0 shadow-md shadow-primary/20" disabled={busy}>
                {busy ? "جاري الحفظ..." : "حفظ الطلبية"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
