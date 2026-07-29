import React, { useRef } from "react";
import { useLocation } from "wouter";
import {
  useListOrders,
  useListWorkers,
  useUpdateOrderStatus,
  useScanOrderBarcode,
  OrderStatus,
} from "@workspace/api-client-react";
import {
  getListOrdersQueryKey,
  getScanOrderBarcodeQueryKey,
  getGetOrderAssignmentHistoryQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Scissors, LogOut, ScanLine, CheckCircle2, RotateCcw, PackageCheck,
  User, Package, Loader2, X, CalendarDays, HardHat, Pencil, Check, ClipboardList,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { getStoredToken } from "@/lib/auth";
import { useCurrency, formatOrderAmount } from "@/lib/currency";
import { TodayAlertButton, OverdueAlertButton } from "@/components/today-alert";
import { toast } from "sonner";
import { formatDate } from "@/lib/utils";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";
import { AssignmentHistorySection } from "@/components/assignment-history";

type PriceEdit = { orderId: number; price: string; paidAmount: string; currency: "USD" | "LBP" };

function toStored(amount: number, currency: "USD" | "LBP"): number {
  if (!amount) return 0;
  if (currency === "LBP") return Math.round(amount * 1000);
  return Math.round(amount * 100) / 100;
}
function fromStored(amount: number, currency: "USD" | "LBP"): string {
  if (!amount) return "0";
  if (currency === "LBP") return String(Math.round(amount / 1000));
  return String(amount);
}

async function assignWorker(orderId: number, workerId: number | null) {
  const token = getStoredToken();
  const res = await fetch(`/api/orders/${orderId}/assign`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ workerId }),
  });
  if (!res.ok) throw new Error("failed");
}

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

export default function WorkerDesk() {
  const { logout, user } = useAuth();
  const { formatCurrency } = useCurrency();
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();

  const { data: orders = [], isLoading } = useListOrders(
    {},
    { query: { refetchInterval: 20_000 } as any },
  );
  const { data: workers = [] } = useListWorkers();
  const updateStatus = useUpdateOrderStatus();

  // Scan state
  const [scanInput, setScanInput]   = React.useState("");
  const [scanQuery, setScanQuery]   = React.useState("");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [assigning, setAssigning]   = React.useState<number | null>(null);
  const [editingPrice, setEditingPrice] = React.useState<PriceEdit | null>(null);
  const [savingPrice, setSavingPrice]   = React.useState(false);
  const scanRef = useRef<HTMLInputElement>(null);

  const { data: scannedOrder, isLoading: scanLoading, isError: scanError } =
    useScanOrderBarcode(scanQuery, { query: { enabled: !!scanQuery, retry: false } as any });

  React.useEffect(() => { if (scannedOrder && !scanLoading) setDialogOpen(true); }, [scannedOrder, scanLoading]);


  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanInput.trim();
    if (!code) return;
    queryClient.invalidateQueries({ queryKey: getScanOrderBarcodeQueryKey(code) });
    setScanQuery(code);
    setScanInput("");
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setScanQuery("");
    setEditingPrice(null);
    scanRef.current?.focus();
  };

  const activeOrders = orders.filter(o => o.status !== OrderStatus.delivered);

  // Name-based search from loaded orders
  const nameMatches = scanQuery && !scannedOrder && !scanLoading
    ? orders.filter(o =>
        o.customerName?.toLowerCase().includes(scanQuery.toLowerCase()) &&
        o.status !== OrderStatus.delivered,
      )
    : [];

  const setStatus = (orderId: number, target: OrderStatus) => {
    updateStatus.mutate(
      { id: orderId, data: { status: target } },
      {
        onSuccess: () => {
          toast.success(target === OrderStatus.ready ? "جاهزة ✓" : "قيد العمل ✓");
          queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
          if (scanQuery) queryClient.invalidateQueries({ queryKey: getScanOrderBarcodeQueryKey(scanQuery) });
        },
        onError: () => toast.error("حدث خطأ"),
      },
    );
  };

  const handleAssign = async (orderId: number, workerId: number | null) => {
    setAssigning(orderId);
    try {
      await assignWorker(orderId, workerId);
      queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
      if (scanQuery) queryClient.invalidateQueries({ queryKey: getScanOrderBarcodeQueryKey(scanQuery) });
      // The assignment-history panel is cached for 5 minutes by default — without
      // this it keeps showing the old worker/entry after a reassignment.
      queryClient.invalidateQueries({ queryKey: getGetOrderAssignmentHistoryQueryKey(orderId) });
      toast.success("تم تغيير العامل");
    } catch {
      toast.error("حدث خطأ");
    } finally {
      setAssigning(null);
    }
  };

  const handleSavePrice = async (orderId: number) => {
    if (!editingPrice || editingPrice.orderId !== orderId) return;
    const price = toStored(Number(editingPrice.price), editingPrice.currency);
    const paidAmount = toStored(Number(editingPrice.paidAmount), editingPrice.currency);
    if (isNaN(price) || price < 0) { toast.error("السعر غير صالح"); return; }
    setSavingPrice(true);
    try {
      await patchPrice(orderId, price, paidAmount, editingPrice.currency);
      queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
      if (scanQuery) queryClient.invalidateQueries({ queryKey: getScanOrderBarcodeQueryKey(scanQuery) });
      toast.success("تم تحديث السعر ✓");
      setEditingPrice(null);
    } catch {
      toast.error("حدث خطأ");
    } finally {
      setSavingPrice(false);
    }
  };

  const startEditPrice = (order: { id: number; price: number | string; paidAmount: number | string; currency?: string | null }) => {
    const cur = (order.currency === "LBP" ? "LBP" : "USD") as "USD" | "LBP";
    setEditingPrice({ orderId: order.id, price: fromStored(Number(order.price), cur), paidAmount: fromStored(Number(order.paidAmount), cur), currency: cur });
  };

  return (
    <div dir="rtl" className="min-h-screen bg-muted/30 pb-10">
      {/* Header */}
      <div className="bg-primary text-primary-foreground py-4 px-4 shadow-md">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-primary-foreground/15 p-2 rounded-lg">
              <Scissors className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-none">محل الخياطة</h1>
              <p className="text-primary-foreground/70 text-xs mt-0.5">لوحة العمال</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <OverdueAlertButton />
            <TodayAlertButton />
            <Badge variant="secondary">{activeOrders.length} طلبية</Badge>
            {user?.role === "reception" && (
              <Button
                variant="ghost"
                size="sm"
                className="text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10 gap-1.5 text-xs"
                onClick={() => navigate("/reception")}
              >
                <ClipboardList className="w-4 h-4" />
                وضع الاستلام
              </Button>
            )}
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

      {/* Scan bar */}
      <div className="bg-background/90 backdrop-blur border-b sticky top-0 z-10 px-4 py-2.5">
        <form onSubmit={handleScan} className="max-w-2xl mx-auto flex gap-2">
          <div className="relative flex-1">
            <ScanLine className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              ref={scanRef}
              value={scanInput}
              onChange={e => setScanInput(e.target.value)}
              placeholder="امسح الباركود أو ابحث بالاسم..."
              className="pr-9 font-mono text-sm h-9"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </div>
          <Button type="submit" size="sm" className="h-9 px-4" disabled={!scanInput.trim() || scanLoading}>
            {scanLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "بحث"}
          </Button>
        </form>
      </div>

      {/* Scan dialog */}
      <Dialog open={dialogOpen} onOpenChange={o => { if (!o) closeDialog(); }}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="w-5 h-5 text-primary" />
              {scannedOrder ? scannedOrder.orderNumber : scanQuery ? `نتائج: ${scanQuery}` : "بحث"}
            </DialogTitle>
          </DialogHeader>

          {/* Loading */}
          {scanLoading && (
            <div className="flex justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          )}

          {/* Name results list */}
          {!scanLoading && !scannedOrder && nameMatches.length > 0 && (
            <div className="space-y-3 max-h-[60vh] overflow-y-auto">
              <p className="text-xs text-muted-foreground">{nameMatches.length} نتيجة</p>
              {nameMatches.map(order => (
                <div key={order.id} className="border rounded-lg p-3 space-y-2 bg-muted/20">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm">{order.customerName || "—"}</div>
                      <div className="font-mono text-xs text-muted-foreground">{order.orderNumber}</div>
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
                  {order.status !== OrderStatus.delivered && (
                    <div className="flex gap-1.5">
                      <Button size="sm" className="flex-1 gap-1 text-xs"
                        variant={order.status === OrderStatus.in_progress ? "default" : "outline"}
                        style={order.status === OrderStatus.in_progress ? { background: "#2563eb" } : {}}
                        disabled={updateStatus.isPending || order.status === OrderStatus.in_progress}
                        onClick={() => setStatus(order.id, OrderStatus.in_progress)}>
                        <RotateCcw className="w-3 h-3" />قيد العمل
                      </Button>
                      <Button size="sm" className="flex-1 gap-1 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        disabled={updateStatus.isPending || order.status === OrderStatus.ready}
                        onClick={() => setStatus(order.id, OrderStatus.ready)}>
                        <CheckCircle2 className="w-3 h-3" />جاهزة
                      </Button>
                      <Button size="sm" className="flex-1 gap-1 text-xs bg-gray-700 hover:bg-gray-800 text-white"
                        disabled={updateStatus.isPending}
                        onClick={() => setStatus(order.id, OrderStatus.delivered)}>
                        <PackageCheck className="w-3 h-3" />تسليم
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Not found */}
          {!scanLoading && !scannedOrder && nameMatches.length === 0 && scanQuery && (
            <p className="text-center text-muted-foreground py-6">لم يتم العثور على نتائج</p>
          )}

          {/* Single barcode result */}
          {scannedOrder && (
            <div className="space-y-4">
              {/* Status */}
              <Badge variant="outline" className={STATUS_COLORS[scannedOrder.status]}>
                {STATUS_ARABIC[scannedOrder.status]}
              </Badge>

              {/* Info */}
              <div className="space-y-2.5 text-sm">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="font-medium">{scannedOrder.customerName || "—"}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Package className="w-4 h-4 shrink-0" />
                  <span>{scannedOrder.piecesCount} قطعة{scannedOrder.bagColor ? ` — كيس ${scannedOrder.bagColor}` : ""}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <CalendarDays className="w-4 h-4 shrink-0" />
                  <span>استلام: <span className="text-foreground font-medium">{formatDate(scannedOrder.createdAt)}</span></span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <CalendarDays className="w-4 h-4 shrink-0 text-amber-500" />
                  <span>تسليم: <span className={scannedOrder.deliveryDate ? "text-foreground font-medium" : "italic"}>
                    {scannedOrder.deliveryDate ? formatDate(scannedOrder.deliveryDate) : "غير محدد"}
                  </span>
                  {scannedOrder.deliveryTime && (
                    <span className="text-red-600 font-bold mr-1">⏰ {scannedOrder.deliveryTime}</span>
                  )}</span>
                </div>
              </div>

              {/* Price */}
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground font-medium">الحساب</p>
                {editingPrice?.orderId === scannedOrder.id ? (
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number" min="0"
                      value={editingPrice.price}
                      onChange={e => setEditingPrice(p => p && { ...p, price: e.target.value })}
                      className="h-8 text-sm w-24" placeholder="السعر"
                    />
                    <Input
                      type="number" min="0"
                      value={editingPrice.paidAmount}
                      onChange={e => setEditingPrice(p => p && { ...p, paidAmount: e.target.value })}
                      className="h-8 text-sm w-24" placeholder="المدفوع"
                    />
                    <Button size="icon" className="h-8 w-8 shrink-0" disabled={savingPrice} onClick={() => handleSavePrice(scannedOrder.id)}>
                      {savingPrice ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setEditingPrice(null)}>
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base">{formatOrderAmount(Number(scannedOrder.price), (scannedOrder as any).currency)}</span>
                    {Number(scannedOrder.price) > Number(scannedOrder.paidAmount) && (
                      <span className="text-rose-500 text-xs">متبقي: {formatOrderAmount(Number(scannedOrder.price) - Number(scannedOrder.paidAmount), (scannedOrder as any).currency)}</span>
                    )}
                    <Button variant="ghost" size="icon" className="h-7 w-7 mr-auto" onClick={() => startEditPrice(scannedOrder)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}
              </div>

              {/* Assignment history */}
              <AssignmentHistorySection orderId={scannedOrder.id} />

              {/* Worker reassignment */}
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground font-medium">العامل المكلف</p>
                <div className="flex items-center gap-2">
                  <Select
                    value={scannedOrder.workerId ? String(scannedOrder.workerId) : "none"}
                    onValueChange={v => handleAssign(scannedOrder.id, v === "none" ? null : parseInt(v))}
                    disabled={assigning === scannedOrder.id}
                  >
                    <SelectTrigger className="h-9 text-sm flex-1">
                      <div className="flex items-center gap-2">
                        <HardHat className="w-4 h-4 text-muted-foreground" />
                        <SelectValue placeholder="غير محدد" />
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">— غير محدد —</SelectItem>
                      {workers.filter(w => w.active).map(w => (
                        <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {assigning === scannedOrder.id && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                </div>
              </div>

              {/* Status buttons */}
              <div className="flex gap-2 pt-1 flex-wrap">
                {scannedOrder.status !== OrderStatus.delivered && (<>
                  <Button
                    className="flex-1 gap-1.5"
                    variant={scannedOrder.status === OrderStatus.in_progress ? "default" : "outline"}
                    style={scannedOrder.status === OrderStatus.in_progress ? { background: "#2563eb" } : {}}
                    disabled={updateStatus.isPending || scannedOrder.status === OrderStatus.in_progress}
                    onClick={() => setStatus(scannedOrder.id, OrderStatus.in_progress)}
                  >
                    <RotateCcw className="w-4 h-4" />
                    قيد العمل
                  </Button>
                  <Button
                    className="flex-1 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                    variant="default"
                    disabled={updateStatus.isPending || scannedOrder.status === OrderStatus.ready}
                    onClick={() => setStatus(scannedOrder.id, OrderStatus.ready)}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    جاهزة
                  </Button>
                  <Button
                    className="flex-1 gap-1.5 bg-gray-700 hover:bg-gray-800 text-white"
                    variant="default"
                    disabled={updateStatus.isPending}
                    onClick={() => setStatus(scannedOrder.id, OrderStatus.delivered)}
                  >
                    <PackageCheck className="w-4 h-4" />
                    تم التسليم
                  </Button>
                </>)}
                <Button variant="ghost" size="icon" onClick={closeDialog}><X className="w-4 h-4" /></Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Orders list */}
      <div className="max-w-2xl mx-auto px-4 mt-5 space-y-3">
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : activeOrders.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              <CheckCircle2 className="w-10 h-10 mx-auto mb-3 opacity-25" />
              لا توجد طلبيات حالياً
            </CardContent>
          </Card>
        ) : (
          activeOrders.map(order => (
            <Card key={order.id} className="overflow-hidden">
              <CardContent className="p-4 space-y-3">
                {/* Top row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-bold text-base truncate">{order.customerName || "—"}</div>
                    <div className="text-xs text-muted-foreground font-mono">{order.orderNumber}</div>
                  </div>
                  <Badge variant="outline" className={`shrink-0 ${STATUS_COLORS[order.status]}`}>
                    {STATUS_ARABIC[order.status]}
                  </Badge>
                </div>

                {/* Details */}
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span>{order.piecesCount} قطعة</span>
                  {order.bagColor && <span>كيس {order.bagColor}</span>}
                  {order.deliveryDate && (
                    <span className="flex items-center gap-1">
                      <CalendarDays className="w-3 h-3" />
                      {formatDate(order.deliveryDate)}
                      {order.deliveryTime && (
                        <span className="text-amber-600 font-medium">⏰ {order.deliveryTime}</span>
                      )}
                    </span>
                  )}
                </div>

                {/* Price row */}
                {editingPrice?.orderId === order.id ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Input
                      type="number" min="0"
                      value={editingPrice.price}
                      onChange={e => setEditingPrice(p => p && { ...p, price: e.target.value })}
                      className="h-7 text-xs w-24" placeholder="السعر"
                    />
                    <Input
                      type="number" min="0"
                      value={editingPrice.paidAmount}
                      onChange={e => setEditingPrice(p => p && { ...p, paidAmount: e.target.value })}
                      className="h-7 text-xs w-24" placeholder="المدفوع"
                    />
                    <Button size="icon" className="h-7 w-7" disabled={savingPrice} onClick={() => handleSavePrice(order.id)}>
                      {savingPrice ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditingPrice(null)}>
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-semibold">{formatOrderAmount(Number(order.price), (order as any).currency)}</span>
                    {Number(order.price) > Number(order.paidAmount) && (
                      <span className="text-rose-500 text-xs">متبقي: {formatOrderAmount(Number(order.price) - Number(order.paidAmount), (order as any).currency)}</span>
                    )}
                    <Button variant="ghost" size="icon" className="h-6 w-6 mr-auto" onClick={() => startEditPrice(order)}>
                      <Pencil className="w-3 h-3 text-muted-foreground" />
                    </Button>
                  </div>
                )}

                {/* Worker reassignment */}
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground shrink-0">العامل:</span>
                  <Select
                    value={order.workerId ? String(order.workerId) : "none"}
                    onValueChange={v => handleAssign(order.id, v === "none" ? null : parseInt(v))}
                    disabled={assigning === order.id}
                  >
                    <SelectTrigger className="h-8 text-sm flex-1">
                      <SelectValue placeholder="غير محدد" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">— غير محدد —</SelectItem>
                      {workers.filter(w => w.active).map(w => (
                        <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {assigning === order.id && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                </div>

                {/* Status buttons */}
                {order.status !== OrderStatus.delivered && (
                  <div className="flex gap-2">
                    <Button
                      className="flex-1 h-10 gap-1.5"
                      variant={order.status === OrderStatus.in_progress ? "default" : "outline"}
                      style={order.status === OrderStatus.in_progress ? { background: "#2563eb" } : {}}
                      disabled={updateStatus.isPending || order.status === OrderStatus.in_progress}
                      onClick={() => setStatus(order.id, OrderStatus.in_progress)}
                    >
                      <RotateCcw className="w-4 h-4" />
                      قيد العمل
                    </Button>
                    <Button
                      className="flex-1 h-10 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                      variant="default"
                      disabled={updateStatus.isPending || order.status === OrderStatus.ready}
                      onClick={() => setStatus(order.id, OrderStatus.ready)}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      جاهزة
                    </Button>
                    <Button
                      className="flex-1 h-10 gap-1.5 bg-gray-700 hover:bg-gray-800 text-white"
                      variant="default"
                      disabled={updateStatus.isPending}
                      onClick={() => setStatus(order.id, OrderStatus.delivered)}
                    >
                      <PackageCheck className="w-4 h-4" />
                      تسليم
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
