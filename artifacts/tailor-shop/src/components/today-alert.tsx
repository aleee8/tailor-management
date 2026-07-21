import React from "react";
import { useListOrders, OrderStatus } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { AlertTriangle, CalendarDays, User, Package, HardHat } from "lucide-react";
import { useCurrency } from "@/lib/currency";
import { formatDate } from "@/lib/utils";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";

/**
 * A button that shows the count of today's unfinished orders.
 * Clicking it opens a dialog listing all those orders in full detail.
 * Returns null when there are no urgent orders.
 */
export function TodayAlertButton() {
  const { data: orders = [] } = useListOrders({});
  const { formatCurrency } = useCurrency();
  const [open, setOpen] = React.useState(false);

  const today = new Date().toLocaleDateString("en-CA"); // "YYYY-MM-DD"

  const urgent = orders.filter(
    (o) =>
      o.deliveryDate === today &&
      o.status !== OrderStatus.delivered &&
      o.status !== OrderStatus.ready,
  );

  if (urgent.length === 0) return null;

  return (
    <>
      {/* Trigger button */}
      <button
        onClick={() => setOpen(true)}
        className="relative flex items-center gap-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 border border-amber-400 px-3 py-1.5 text-xs font-bold transition-colors"
      >
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
        <span>طلبيات اليوم</span>
        {/* Red count badge */}
        <span className="absolute -top-2 -left-2 inline-flex items-center justify-center w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold shadow">
          {urgent.length}
        </span>
      </button>

      {/* Detail dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-red-600 text-white font-bold text-sm shrink-0">
                {urgent.length}
              </span>
              طلبيات يجب إنجازها اليوم
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 mt-2">
            {urgent.map((order) => (
              <Card key={order.id} className="border-amber-200 bg-amber-50/50">
                <CardContent className="p-4 space-y-2">
                  {/* Top row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-muted-foreground shrink-0" />
                        <span className="font-bold text-base truncate">{order.customerName || "—"}</span>
                      </div>
                      <div className="font-mono text-xs text-muted-foreground">{order.orderNumber}</div>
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
                  <div className="flex items-center gap-2 text-sm pt-0.5">
                    <span className="font-semibold">{formatCurrency(Number(order.price))}</span>
                    {Number(order.price) > Number(order.paidAmount) && (
                      <span className="text-rose-500 text-xs">
                        متبقي: {formatCurrency(Number(order.price) - Number(order.paidAmount))}
                      </span>
                    )}
                  </div>

                  {/* Notes */}
                  {order.notes && (
                    <p className="text-xs text-muted-foreground border-t pt-2 mt-1">{order.notes}</p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
