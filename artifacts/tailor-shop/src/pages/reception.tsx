import React, { useState, useRef } from "react";
import { useLocation } from "wouter";
import {
  useListOrders,
  useCreateOrder,
  useListWorkers,
  useListCustomers,
  useCreateCustomer,
  useUpdateOrderStatus,
  useUpdateOrder,
  useScanOrderBarcode,
  OrderStatus,
} from "@workspace/api-client-react";
import { getListOrdersQueryKey, getScanOrderBarcodeQueryKey, getGetOrderAssignmentHistoryQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Scissors, Plus, LogOut, Package, User, CalendarDays, Loader2, Pencil, Check, X as XIcon, HardHat, PackageCheck, ScanLine, Wrench, CheckCircle2, Printer, Users } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { getStoredToken } from "@/lib/auth";
import { useCurrency, USD_TO_LBP, formatOrderAmount } from "@/lib/currency";
import { TodayAlertButton, OverdueAlertButton } from "@/components/today-alert";
import { toast } from "sonner";
import { formatDate } from "@/lib/utils";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";
import { printBagLabel, printOrderLabel } from "@/components/print-label";
import { AssignmentHistorySection } from "@/components/assignment-history";

const BAG_COLORS = ["أحمر", "أزرق", "أخضر", "أصفر", "برتقالي", "بنفسجي", "أبيض", "أسود", "رمادي", "بني"];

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

async function assignWorker(orderId: number, workerId: number | null) {
  const token = getStoredToken();
  const res = await fetch(`/api/orders/${orderId}/assign`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ workerId }),
  });
  if (!res.ok) throw new Error("failed");
}

type Worker = { id: number; name: string; active?: boolean };
type AnyOrder = { id: number; workerId?: number | null; customerName?: string | null; orderNumber?: string | null; piecesCount?: number; bagColor?: string | null; workerName?: string | null; deliveryDate?: string | null; deliveryTime?: string | null; price?: number | string; paidAmount?: number | string; status: OrderStatus; notes?: string | null };

function StatusButtons({ order, isPending, onStatus, onClose }: {
  order: AnyOrder;
  isPending: boolean;
  onStatus: (status: OrderStatus) => void;
  onClose?: () => void;
}) {
  const btns: { status: OrderStatus; label: string; icon: React.ElementType; cls: string }[] = [
    { status: OrderStatus.in_progress, label: "قيد العمل",   icon: Wrench,       cls: "bg-blue-600 hover:bg-blue-700 text-white" },
    { status: OrderStatus.ready,       label: "جاهزة",       icon: CheckCircle2, cls: "bg-emerald-600 hover:bg-emerald-700 text-white" },
    { status: OrderStatus.delivered,   label: "تم التسليم",  icon: PackageCheck, cls: "bg-gray-700 hover:bg-gray-800 text-white" },
  ];
  return (
    <div className="flex gap-1.5 pt-1 flex-wrap">
      {btns.map(b => (
        <Button
          key={b.status}
          size="sm"
          className={`flex-1 gap-1.5 text-xs min-w-[90px] ${b.cls} ${order.status === b.status ? "ring-2 ring-offset-1 ring-current opacity-80" : ""}`}
          disabled={isPending || order.status === b.status}
          onClick={() => onStatus(b.status)}
        >
          <b.icon className="w-3.5 h-3.5" />
          {b.label}
        </Button>
      ))}
      {onClose && (
        <Button variant="outline" size="sm" onClick={onClose}><XIcon className="w-4 h-4" /></Button>
      )}
    </div>
  );
}

function ScanOrderCard({ order, workers, formatCurrency, isPending, assigning, onAssign, onStatus, onClose, onPrint, onEdit }: {
  order: AnyOrder;
  workers: Worker[];
  formatCurrency: (n: number) => string;
  isPending: boolean;
  assigning: number | null;
  onAssign: (orderId: number, workerId: number | null) => void;
  onStatus: (status: OrderStatus) => void;
  onClose?: () => void;
  onPrint?: (order: AnyOrder) => void;
  onEdit?: (order: AnyOrder) => void;
}) {
  return (
    <div className="space-y-2 border rounded-lg p-3 bg-muted/20">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="font-bold text-base truncate">{order.customerName || "—"}</span>
          </div>
          <div className="font-mono text-xs text-muted-foreground">{order.orderNumber}</div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onEdit && (
            <button
              className="text-muted-foreground hover:text-foreground p-1 rounded"
              title="تعديل الطلبية"
              onClick={() => onEdit(order)}
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}
          <button
            className="text-muted-foreground hover:text-foreground p-1 rounded"
            title="طباعة"
            onClick={() => onPrint?.(order)}
          >
            <Printer className="w-4 h-4" />
          </button>
          <Badge variant="outline" className={STATUS_COLORS[order.status]}>
            {STATUS_ARABIC[order.status]}
          </Badge>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span>{order.piecesCount} قطعة</span>
        {order.bagColor && <span>كيس {order.bagColor}</span>}
      </div>
      {(order.deliveryDate || order.deliveryTime) && (
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <CalendarDays className="w-3 h-3" />
          {formatDate(order.deliveryDate)}
          {order.deliveryTime && <span className="text-amber-600 font-medium mr-1">⏰ {order.deliveryTime}</span>}
        </div>
      )}
      <div className="flex items-center gap-2 text-sm">
        <span className="font-semibold">{formatOrderAmount(Number(order.price), (order as any).currency)}</span>
        {Number(order.price) > Number(order.paidAmount) && (
          <span className="text-rose-500 text-xs">متبقي: {formatOrderAmount(Number(order.price) - Number(order.paidAmount), (order as any).currency)}</span>
        )}
      </div>
      {/* Worker assignment */}
      <div className="flex items-center gap-2">
        <HardHat className="w-4 h-4 text-muted-foreground shrink-0" />
        <Select
          value={order.workerId ? String(order.workerId) : "none"}
          onValueChange={v => onAssign(order.id, v === "none" ? null : parseInt(v))}
          disabled={assigning === order.id}
        >
          <SelectTrigger className="h-8 text-sm flex-1">
            <SelectValue placeholder="غير محدد" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">— غير محدد —</SelectItem>
            {workers.filter(w => w.active !== false).map(w => (
              <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {assigning === order.id && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      </div>
      <AssignmentHistorySection orderId={order.id} />
      <StatusButtons order={order} isPending={isPending} onStatus={onStatus} onClose={onClose} />
    </div>
  );
}

type PriceEdit = { orderId: number; price: string; paidAmount: string; currency: "USD" | "LBP" };

async function patchPrice(orderId: number, price: number, paidAmount: number, currency: "USD" | "LBP") {
  const token = getStoredToken();
  const res = await fetch(`/api/orders/${orderId}/price`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ price, paidAmount, currency }),
  });
  if (!res.ok) throw new Error("failed");
}

export default function Reception() {
  const { logout } = useAuth();
  const { formatCurrency } = useCurrency();
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();

  const { data: orders = [], isLoading } = useListOrders({}, { query: { refetchInterval: 30_000 } as any });
  const { data: workers = [] } = useListWorkers();
  const { data: customers = [] } = useListCustomers();

  const createOrder   = useCreateOrder();
  const createCustomer = useCreateCustomer();

  const [open, setOpen] = useState(false);
  const [printChoiceOrder, setPrintChoiceOrder] = useState<AnyOrder | null>(null);
  const [editingPrice, setEditingPrice] = useState<PriceEdit | null>(null);
  const [savingPrice, setSavingPrice]   = useState(false);
  const [form, setForm] = useState({
    customerName: "",
    newCustomerPhone: "",
    workerId: "",
    piecesCount: "1",
    bagColor: "",
    price: "",
    paidAmount: "0",
    currency: "USD" as "USD" | "LBP",
    deliveryDate: "",
    deliveryTime: "",
    notes: "",
  });

  const updateStatus = useUpdateOrderStatus();
  const updateOrder = useUpdateOrder();
  const [assigning, setAssigning] = useState<number | null>(null);

  // Edit order dialog
  const [editingOrder, setEditingOrder] = useState<AnyOrder | null>(null);
  const [editForm, setEditForm] = useState({
    piecesCount: "",
    bagColor: "",
    price: "",
    paidAmount: "",
    currency: "USD" as "USD" | "LBP",
    deliveryDate: "",
    deliveryTime: "",
    notes: "",
  });

  const openEdit = (order: AnyOrder) => {
    setEditingOrder(order);
    setEditForm({
      piecesCount: String(order.piecesCount ?? ""),
      bagColor: order.bagColor || "",
      currency: ((order as any).currency === "LBP" ? "LBP" : "USD") as "USD" | "LBP",
      price: fromStored(Number(order.price), (order as any).currency === "LBP" ? "LBP" : "USD"),
      paidAmount: fromStored(Number(order.paidAmount), (order as any).currency === "LBP" ? "LBP" : "USD"),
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
          toast.success("تم تعديل الطلبية ✓");
          queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
          setEditingOrder(null);
        },
        onError: () => toast.error("حدث خطأ أثناء التعديل"),
      }
    );
  };

  const handleAssign = async (orderId: number, workerId: number | null) => {
    setAssigning(orderId);
    try {
      await assignWorker(orderId, workerId);
      queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
      // The assignment-history panel is cached for 5 minutes by default — without
      // this it keeps showing the old worker/entry after a reassignment.
      queryClient.invalidateQueries({ queryKey: getGetOrderAssignmentHistoryQueryKey(orderId) });
      toast.success("تم تغيير العامل ✓");
    } catch { toast.error("حدث خطأ"); }
    finally { setAssigning(null); }
  };

  // Barcode scan state
  const [scanInput, setScanInput]     = useState("");
  const [scanQuery, setScanQuery]     = useState("");
  const [scanDialogOpen, setScanDialogOpen] = useState(false);
  const scanRef = useRef<HTMLInputElement>(null);

  const { data: scannedOrder, isFetching: scanning } = useScanOrderBarcode(scanQuery, {
    query: { enabled: !!scanQuery, retry: false } as any,
  });

  const closeScanDialog = () => {
    setScanDialogOpen(false);
    setScanQuery("");
    setScanInput("");
    scanRef.current?.focus();
  };

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    const q = scanInput.trim();
    if (!q) return;
    setScanQuery(q);
    setScanDialogOpen(true);
  };

  const activeOrders = orders.filter(o => o.status !== OrderStatus.delivered);

  // Name-based search from already-loaded orders
  const nameMatches = scanQuery
    ? orders.filter(o =>
        o.customerName?.toLowerCase().includes(scanQuery.toLowerCase()) &&
        o.status !== OrderStatus.delivered,
      )
    : [];

  const changeStatus = (orderId: number, status: OrderStatus) => {
    const labels: Record<string, string> = {
      in_progress: "قيد العمل ✓",
      ready: "جاهزة ✓",
      delivered: "تم التسليم ✓",
    };
    updateStatus.mutate(
      { id: orderId, data: { status } },
      {
        onSuccess: () => {
          toast.success(labels[status] ?? "تم التحديث ✓");
          queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
        },
        onError: () => toast.error("حدث خطأ"),
      },
    );
  };

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }));

  const handleSavePrice = async (orderId: number) => {
    if (!editingPrice || editingPrice.orderId !== orderId) return;
    const price = toStored(Number(editingPrice.price), editingPrice.currency);
    const paid  = toStored(Number(editingPrice.paidAmount), editingPrice.currency);
    if (isNaN(price) || price < 0) { toast.error("السعر غير صالح"); return; }
    setSavingPrice(true);
    try {
      await patchPrice(orderId, price, paid, editingPrice.currency);
      queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
      toast.success("تم تحديث السعر ✓");
      setEditingPrice(null);
    } catch { toast.error("حدث خطأ"); }
    finally { setSavingPrice(false); }
  };

  const isNewCustomer =
    form.customerName.trim().length > 0 &&
    !customers.some(c => c.name.toLowerCase() === form.customerName.trim().toLowerCase());

  const handleCreate = async () => {
    const name = form.customerName.trim();
    if (!name || !form.piecesCount || !form.price) {
      toast.error("اسم الزبون، عدد القطع، والسعر إلزامية");
      return;
    }

    try {
      // Find or create customer
      let customerId: number | undefined;
      const existing = customers.find(c => c.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        customerId = existing.id;
      } else {
        const phone = form.newCustomerPhone.trim() || undefined;
        const newC = await createCustomer.mutateAsync({ data: { name, phone } });
        customerId = newC.id;
      }

      const newOrder = await createOrder.mutateAsync({
        data: {
          customerId,
          workerId: form.workerId ? parseInt(form.workerId) : undefined,
          piecesCount: parseInt(form.piecesCount),
          bagColor: form.bagColor || undefined,
          price: toStored(Number(form.price), form.currency),
          paidAmount: toStored(Number(form.paidAmount || 0), form.currency),
          currency: form.currency,
          deliveryDate: form.deliveryDate || undefined,
          deliveryTime: form.deliveryTime || undefined,
          notes: form.notes || undefined,
        },
      });

      toast.success("تم إضافة الطلبية ✓");
      queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
      setForm({ customerName: "", newCustomerPhone: "", workerId: "", piecesCount: "1", bagColor: "", price: "", paidAmount: "0", currency: form.currency, deliveryDate: "", deliveryTime: "", notes: "" });
      setOpen(false);
      setPrintChoiceOrder(newOrder as AnyOrder);
    } catch {
      toast.error("حدث خطأ");
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-muted/30 pb-10">
      {/* Header */}
      <div className="bg-primary text-primary-foreground py-4 px-4 shadow-md sticky top-0 z-10">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-primary-foreground/15 p-2 rounded-lg">
              <Scissors className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-none">محل الخياطة</h1>
              <p className="text-primary-foreground/70 text-xs mt-0.5">نقطة الاستلام</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <OverdueAlertButton />
            <TodayAlertButton />
            <Badge variant="secondary">{activeOrders.length} طلبية</Badge>
            <Button
              variant="ghost"
              size="sm"
              className="text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10 gap-1.5 text-xs"
              onClick={() => navigate("/reception/customers")}
            >
              <Users className="w-4 h-4" />
              الزبائن
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10 gap-1.5 text-xs"
              onClick={() => navigate("/work")}
            >
              <HardHat className="w-4 h-4" />
              وضع العمال
            </Button>
            <Button
              variant="ghost" size="icon"
              className="text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10"
              onClick={async () => { await logout(); window.location.href = "/login"; }}
            >
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 mt-6 space-y-4">
        {/* New order button */}
        <Button className="w-full h-14 text-base gap-2" onClick={() => setOpen(true)}>
          <Plus className="w-5 h-5" />
          طلبية جديدة
        </Button>

        {/* Barcode scan bar */}
        <form onSubmit={handleScan} className="flex gap-2">
          <div className="relative flex-1">
            <ScanLine className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              ref={scanRef}
              value={scanInput}
              onChange={e => setScanInput(e.target.value)}
              placeholder="امسح الباركود أو اكتب رقم الطلبية..."
              className="pr-9 h-11"
              autoComplete="off"
            />
          </div>
          <Button type="submit" variant="outline" className="h-11 px-4 gap-1.5" disabled={scanning}>
            {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanLine className="w-4 h-4" />}
            بحث
          </Button>
        </form>

        {/* Orders list */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : activeOrders.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground">لا توجد طلبيات حالياً</CardContent></Card>
        ) : (
          activeOrders.map(order => (
            <Card key={order.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span className="font-bold text-base truncate">{order.customerName || "—"}</span>
                    </div>
                    <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                      <span className="font-mono">{order.orderNumber}</span>
                      <span>{order.piecesCount} قطعة</span>
                      {order.bagColor && <span>كيس {order.bagColor}</span>}
                      <span className="flex items-center gap-1">
                      <HardHat className="w-3 h-3 shrink-0" />
                      <Select
                        value={order.workerId ? String(order.workerId) : "none"}
                        onValueChange={v => handleAssign(order.id, v === "none" ? null : parseInt(v))}
                        disabled={assigning === order.id}
                      >
                        <SelectTrigger className="h-6 text-xs border-0 shadow-none p-0 gap-1 bg-transparent focus:ring-0 min-w-[80px]">
                          <SelectValue placeholder="— بدون عامل —" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">— بدون عامل —</SelectItem>
                          {workers.filter(w => w.active !== false).map(w => (
                            <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {assigning === order.id && <Loader2 className="w-3 h-3 animate-spin" />}
                    </span>
                    </div>
                    {order.deliveryDate && (
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <CalendarDays className="w-3 h-3" />
                        {formatDate(order.deliveryDate)}
                        {order.deliveryTime && (
                          <span className="text-amber-600 font-medium mr-1">⏰ {order.deliveryTime}</span>
                        )}
                      </div>
                    )}
                    {/* Price row */}
                    {editingPrice?.orderId === order.id ? (
                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        <Input type="number" min="0" value={editingPrice.price}
                          onChange={e => setEditingPrice(p => p && { ...p, price: e.target.value })}
                          className="h-7 text-xs w-20" placeholder="السعر" />
                        <Input type="number" min="0" value={editingPrice.paidAmount}
                          onChange={e => setEditingPrice(p => p && { ...p, paidAmount: e.target.value })}
                          className="h-7 text-xs w-20" placeholder="المدفوع" />
                        <button
                          type="button"
                          onClick={() => setEditingPrice(p => p && { ...p, currency: p.currency === "USD" ? "LBP" : "USD" })}
                          className="h-7 px-2 rounded-md border text-xs font-bold bg-muted hover:bg-muted/80"
                        >
                          {editingPrice.currency === "USD" ? "$" : "ل.ل"}
                        </button>
                        <Button size="icon" className="h-7 w-7" disabled={savingPrice} onClick={() => handleSavePrice(order.id)}>
                          {savingPrice ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditingPrice(null)}>
                          <XIcon className="w-3 h-3" />
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-sm pt-1">
                        <span className="font-semibold">{formatOrderAmount(Number(order.price), (order as any).currency)}</span>
                        {Number(order.price) > Number(order.paidAmount) && (
                          <span className="text-rose-500 text-xs">متبقي: {formatOrderAmount(Number(order.price) - Number(order.paidAmount), (order as any).currency)}</span>
                        )}
                        <button
                          className="mr-auto text-muted-foreground hover:text-foreground"
                          onClick={() => { const cur = ((order as any).currency === "LBP" ? "LBP" : "USD") as "USD"|"LBP"; setEditingPrice({ orderId: order.id, price: fromStored(Number(order.price), cur), paidAmount: fromStored(Number(order.paidAmount), cur), currency: cur }); }}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      className="text-muted-foreground hover:text-foreground p-1 rounded"
                      title="تعديل الطلبية"
                      onClick={() => openEdit(order as AnyOrder)}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      className="text-muted-foreground hover:text-foreground p-1 rounded"
                      title="طباعة"
                      onClick={() => setPrintChoiceOrder(order as AnyOrder)}
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                    <Badge variant="outline" className={STATUS_COLORS[order.status]}>
                      {STATUS_ARABIC[order.status]}
                    </Badge>
                  </div>
                </div>
                <StatusButtons
                  order={order}
                  isPending={updateStatus.isPending}
                  onStatus={status => changeStatus(order.id, status)}
                />
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Barcode scan dialog */}
      <Dialog open={scanDialogOpen} onOpenChange={v => { if (!v) closeScanDialog(); }}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ScanLine className="w-5 h-5 text-primary" />
              نتيجة المسح
            </DialogTitle>
          </DialogHeader>
          {scanning && (
            <div className="flex justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          )}

          {/* Barcode match — single order */}
          {!scanning && scannedOrder && (
            <ScanOrderCard
              order={scannedOrder}
              workers={workers}
              formatCurrency={formatCurrency}
              isPending={updateStatus.isPending}
              assigning={assigning}
              onAssign={handleAssign}
              onStatus={status => { changeStatus(scannedOrder.id, status); if (status === OrderStatus.delivered) closeScanDialog(); }}
              onClose={closeScanDialog}
              onPrint={setPrintChoiceOrder}
              onEdit={openEdit}
            />
          )}

          {/* Name matches — list */}
          {!scanning && !scannedOrder && nameMatches.length > 0 && (
            <div className="space-y-3 max-h-[60vh] overflow-y-auto">
              <p className="text-xs text-muted-foreground">{nameMatches.length} نتيجة</p>
              {nameMatches.map(order => (
                <ScanOrderCard
                  key={order.id}
                  order={order}
                  workers={workers}
                  formatCurrency={formatCurrency}
                  isPending={updateStatus.isPending}
                  assigning={assigning}
                  onAssign={handleAssign}
                  onStatus={status => changeStatus(order.id, status)}
                  onPrint={setPrintChoiceOrder}
                  onEdit={openEdit}
                />
              ))}
            </div>
          )}

          {/* Nothing found */}
          {!scanning && !scannedOrder && nameMatches.length === 0 && scanQuery && (
            <p className="text-center text-muted-foreground py-6">لم يتم العثور على نتائج</p>
          )}
        </DialogContent>
      </Dialog>

      {/* New order dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="w-5 h-5 text-primary" />
              طلبية جديدة
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 max-h-[65vh] overflow-y-auto pl-1">
            <div className="space-y-1">
              <Label>اسم الزبون <span className="text-destructive">*</span></Label>
              <Input
                list="customers-list"
                value={form.customerName}
                onChange={e => set("customerName", e.target.value)}
                placeholder="اكتب الاسم..."
              />
              <datalist id="customers-list">
                {customers.map(c => <option key={c.id} value={c.name} />)}
              </datalist>
              {isNewCustomer && (
                <p className="text-xs text-primary flex items-center gap-1">
                  <Plus className="w-3 h-3" />
                  سيتم إضافة "{form.customerName.trim()}" كزبون جديد
                </p>
              )}
            </div>

            {isNewCustomer && (
              <div className="space-y-1 border border-primary/20 bg-primary/5 rounded-lg p-3">
                <Label className="text-primary text-xs font-semibold flex items-center gap-1">
                  <Plus className="w-3 h-3" />
                  رقم هاتف الزبون الجديد
                </Label>
                <Input
                  dir="ltr"
                  placeholder="05xxxxxxxx"
                  type="tel"
                  value={form.newCustomerPhone}
                  onChange={e => set("newCustomerPhone", e.target.value)}
                />
                <p className="text-xs text-muted-foreground">اختياري — يمكن إضافته لاحقاً من صفحة الزبائن</p>
              </div>
            )}

            <div className="space-y-1">
              <Label>العامل</Label>
              <Select value={form.workerId} onValueChange={v => set("workerId", v)}>
                <SelectTrigger><SelectValue placeholder="اختر العامل..." /></SelectTrigger>
                <SelectContent>
                  {workers.filter(w => w.active).map(w => (
                    <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>عدد القطع <span className="text-destructive">*</span></Label>
                <Input type="number" min="1" value={form.piecesCount} onChange={e => set("piecesCount", e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>لون الكيس</Label>
                <Select value={form.bagColor} onValueChange={v => set("bagColor", v)}>
                  <SelectTrigger><SelectValue placeholder="اختر..." /></SelectTrigger>
                  <SelectContent>
                    {BAG_COLORS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>السعر <span className="text-destructive">*</span></Label>
                <div className="flex gap-1">
                  <Input type="number" min="0" value={form.price} onChange={e => set("price", e.target.value)} placeholder="0" className="flex-1" />
                  <button
                    type="button"
                    onClick={() => set("currency", form.currency === "USD" ? "LBP" : "USD")}
                    className="px-2 rounded-md border text-xs font-bold w-14 bg-muted hover:bg-muted/80"
                  >
                    {form.currency === "USD" ? "$" : "ل.ل ×١٠٠٠"}
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <Label>المدفوع مقدماً</Label>
                <Input type="number" min="0" value={form.paidAmount} onChange={e => set("paidAmount", e.target.value)} placeholder="0" />
              </div>
            </div>

            <div className="space-y-1">
              <Label>موعد التسليم <span className="text-muted-foreground text-xs font-normal">(اختياري)</span></Label>
              <div className="grid grid-cols-2 gap-2">
                <Input type="date" value={form.deliveryDate} onChange={e => set("deliveryDate", e.target.value)} />
                <Input type="time" value={form.deliveryTime} onChange={e => set("deliveryTime", e.target.value)} placeholder="الوقت" />
              </div>
            </div>

            <div className="space-y-1">
              <Label>ملاحظات</Label>
              <Input value={form.notes} onChange={e => set("notes", e.target.value)} placeholder="أي ملاحظات..." />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              className="flex-1"
              onClick={handleCreate}
              disabled={createOrder.isPending || createCustomer.isPending}
            >
              {(createOrder.isPending || createCustomer.isPending)
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : "حفظ الطلبية"
              }
            </Button>
            <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Print choice dialog ── */}
      <Dialog open={!!printChoiceOrder} onOpenChange={open => { if (!open) setPrintChoiceOrder(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-center">طباعة الطلبية</DialogTitle>
          </DialogHeader>
          <p className="text-center text-sm text-muted-foreground -mt-1 mb-2">
            {printChoiceOrder?.customerName || "زبون غير محدد"}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              className="flex flex-col items-center gap-2 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 p-4 transition-colors"
              onClick={() => { if (printChoiceOrder) printOrderLabel(printChoiceOrder as any); }}
            >
              <Printer className="w-8 h-8 text-primary" />
              <span className="font-semibold text-sm">نسخة الزبون</span>
              <span className="text-xs text-muted-foreground text-center">اسم • استلام • تسليم • سعر • باركود</span>
            </button>
            <button
              className="flex flex-col items-center gap-2 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 p-4 transition-colors"
              onClick={() => { if (printChoiceOrder) printBagLabel(printChoiceOrder as any); }}
            >
              <Package className="w-8 h-8 text-primary" />
              <span className="font-semibold text-sm">بطاقة الكيس</span>
              <span className="text-xs text-muted-foreground text-center">اسم • قطع • تسليم • مبلغ • متبقي</span>
            </button>
          </div>
          <Button variant="ghost" className="w-full mt-2 text-muted-foreground" onClick={() => setPrintChoiceOrder(null)}>
            تخطي
          </Button>
        </DialogContent>
      </Dialog>

      {/* Edit order dialog */}
      <Dialog open={!!editingOrder} onOpenChange={open => { if (!open) setEditingOrder(null); }}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="w-5 h-5 text-primary" />
              تعديل الطلبية
            </DialogTitle>
          </DialogHeader>
          {editingOrder && (
            <div className="space-y-3 max-h-[65vh] overflow-y-auto pl-1">
              <div className="text-sm text-muted-foreground -mt-1">
                {editingOrder.customerName || "—"} · <span className="font-mono">{editingOrder.orderNumber}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>عدد القطع <span className="text-destructive">*</span></Label>
                  <Input type="number" min="1" value={editForm.piecesCount}
                    onChange={e => setEditForm(f => ({ ...f, piecesCount: e.target.value }))} />
                </div>
                <div className="space-y-1">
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
                <div className="space-y-1">
                  <Label>السعر <span className="text-destructive">*</span></Label>
                  <div className="flex gap-1">
                    <Input type="number" min="0" value={editForm.price}
                      onChange={e => setEditForm(f => ({ ...f, price: e.target.value }))} className="flex-1" />
                    <button type="button"
                      onClick={() => setEditForm(f => ({ ...f, currency: f.currency === "USD" ? "LBP" : "USD" }))}
                      className="px-2 rounded-md border text-xs font-bold w-14 bg-muted hover:bg-muted/80">
                      {editForm.currency === "USD" ? "$" : "ل.ل"}
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>المدفوع</Label>
                  <Input type="number" min="0" value={editForm.paidAmount}
                    onChange={e => setEditForm(f => ({ ...f, paidAmount: e.target.value }))} />
                </div>
              </div>

              <div className="space-y-1">
                <Label>موعد التسليم <span className="text-muted-foreground text-xs font-normal">(اختياري)</span></Label>
                <div className="grid grid-cols-2 gap-2">
                  <Input type="date" value={editForm.deliveryDate}
                    onChange={e => setEditForm(f => ({ ...f, deliveryDate: e.target.value }))} />
                  <Input type="time" value={editForm.deliveryTime}
                    onChange={e => setEditForm(f => ({ ...f, deliveryTime: e.target.value }))} />
                </div>
              </div>

              <div className="space-y-1">
                <Label>ملاحظات</Label>
                <Textarea rows={3} value={editForm.notes}
                  onChange={e => setEditForm(f => ({ ...f, notes: e.target.value }))} />
              </div>

              <p className="text-xs text-muted-foreground">
                لتغيير الزبون أو العامل المسؤول، استخدم القائمة المخصصة لكل منهما في بطاقة الطلبية.
              </p>
            </div>
          )}
          <div className="flex gap-2 pt-2">
            <Button className="flex-1" onClick={handleSaveEdit} disabled={updateOrder.isPending}>
              {updateOrder.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "حفظ التعديلات"}
            </Button>
            <Button variant="outline" onClick={() => setEditingOrder(null)}>إلغاء</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
