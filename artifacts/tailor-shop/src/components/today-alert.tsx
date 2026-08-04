import React from "react";
import { useListOrders, OrderStatus, Order } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { AlertTriangle, CalendarDays, Package, HardHat, Clock } from "lucide-react";
import { formatOrderAmount } from "@/lib/currency";
import { formatDate } from "@/lib/utils";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";

const UNFINISHED: OrderStatus[] = [OrderStatus.pending, OrderStatus.in_progress, OrderStatus.ready];

/** Shared order card used by both alert dialogs */
function OrderCard({ order }: { order: Order }) {
  return (
    <Card className="rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
      <CardContent className="p-4 space-y-3">
        {/* Top row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
              {(order.customerName || "؟").charAt(0)}
            </div>
            <div className="space-y-0.5 min-w-0">
              <span className="font-bold text-base truncate block">{order.customerName || "—"}</span>
              <div className="font-mono text-xs text-muted-foreground">{order.orderNumber}</div>
            </div>
          </div>
          <Badge variant="outline" className={STATUS_COLORS[order.status]}>
            {STATUS_ARABIC[order.status]}
          </Badge>
        </div>

        {/* Details row */}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Package className="w-3 h-3" />
            {order.piecesCount} قطعة
          </span>
          {order.bagColor && <span>كيس {order.bagColor}</span>}
        </div>

        {/* Worker */}
        <div className="flex items-center gap-1.5 text-sm">
          <HardHat className="w-4 h-4 text-muted-foreground shrink-0" />
          {order.workerName
            ? <span className="font-medium">{order.workerName}</span>
            : <span className="text-muted-foreground italic text-xs">غير محدد</span>
          }
        </div>

        {/* Delivery time */}
        {(order.deliveryDate || order.deliveryTime) && (
          <div className="flex items-center gap-1 text-xs">
            <CalendarDays className="w-3 h-3 text-amber-600" />
            <span className="text-muted-foreground">{formatDate(order.deliveryDate)}</span>
            {order.deliveryTime && (
              <span className="text-red-600 font-bold mr-1">⏰ {order.deliveryTime}</span>
            )}
          </div>
        )}

        {/* Price */}
        <div className="flex items-center gap-2 text-sm bg-muted/40 rounded-xl px-3 py-2">
          <span className="font-bold text-amber-600 dark:text-amber-400">{formatOrderAmount(Number(order.price), (order as any).currency)}</span>
          {Number(order.price) > Number(order.paidAmount) && (
            <span className="text-rose-500 text-xs font-medium">
              متبقي: {formatOrderAmount(Number(order.price) - Number(order.paidAmount), (order as any).currency)}
            </span>
          )}
        </div>

        {/* Notes */}
        {order.notes && (
          <p className="text-xs text-muted-foreground border-t pt-2 mt-1">{order.notes}</p>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Amber button — today's unfinished orders (due today, not delivered/ready).
 */
export function TodayAlertButton() {
  const { data: orders = [] } = useListOrders({});
  const [open, setOpen] = React.useState(false);

  const today = new Date().toLocaleDateString("en-CA");

  const urgent = orders.filter(
    (o) => o.deliveryDate === today && UNFINISHED.includes(o.status as OrderStatus),
  );

  if (urgent.length === 0) return null;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="relative flex items-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-300 border border-amber-400/60 px-3 py-1.5 text-xs font-bold shadow-sm transition-colors"
      >
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
        <span>طلبيات اليوم</span>
        <span className="absolute -top-2 -left-2 inline-flex items-center justify-center w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold shadow">
          {urgent.length}
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-red-600 text-white font-bold text-sm shrink-0">
                {urgent.length}
              </span>
              طلبيات يجب إنجازها اليوم
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 mt-2">
            {urgent.map((order) => (
              <OrderCard key={order.id} order={order} />
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Red button — overdue orders from yesterday and before (unfinished, with a delivery date set).
 */
export function OverdueAlertButton() {
  const { data: orders = [] } = useListOrders({});
  const [open, setOpen] = React.useState(false);

  const today = new Date().toLocaleDateString("en-CA");

  const overdue = orders.filter(
    (o) =>
      o.deliveryDate &&
      o.deliveryDate < today &&
      UNFINISHED.includes(o.status as OrderStatus),
  );

  if (overdue.length === 0) return null;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="relative flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-red-600 to-red-600/85 hover:shadow-md text-white border-0 shadow-sm shadow-red-600/20 px-3 py-1.5 text-xs font-bold transition-shadow"
      >
        <Clock className="w-4 h-4 shrink-0" />
        <span>متأخرة</span>
        <span className="absolute -top-2 -left-2 inline-flex items-center justify-center w-5 h-5 rounded-full bg-white text-red-700 text-[10px] font-bold shadow border border-red-300">
          {overdue.length}
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-700 dark:text-red-400">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-red-600 text-white font-bold text-sm shrink-0">
                {overdue.length}
              </span>
              طلبيات متأخرة — لم تُنجز بعد
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 mt-2">
            {overdue.map((order) => (
              <div key={order.id} className="[&_.rounded-2xl]:border-red-200 [&_.rounded-2xl]:bg-red-50/50 dark:[&_.rounded-2xl]:bg-red-950/10">
                <OrderCard order={order} />
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
