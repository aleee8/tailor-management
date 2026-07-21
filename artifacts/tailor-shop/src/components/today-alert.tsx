import { useListOrders, OrderStatus } from "@workspace/api-client-react";

/**
 * Shows a sticky yellow alert listing orders due today that are still unfinished
 * (pending or in_progress). Red ! badge emphasises urgency.
 */
export function TodayAlert() {
  const { data: orders = [] } = useListOrders({});

  // Local today as "YYYY-MM-DD" in the user's timezone
  const today = new Date().toLocaleDateString("en-CA"); // → "2026-07-21"

  const urgent = orders.filter(
    (o) =>
      o.deliveryDate === today &&
      o.status !== OrderStatus.delivered &&
      o.status !== OrderStatus.ready,
  );

  if (urgent.length === 0) return null;

  return (
    <div className="bg-amber-50 border-b-2 border-amber-300 px-4 py-3" dir="rtl">
      <div className="max-w-4xl mx-auto flex items-start gap-3">
        {/* Red ! badge */}
        <span className="shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-full bg-red-600 text-white font-bold text-sm mt-0.5 shadow">
          !
        </span>

        <div className="flex-1 min-w-0">
          <p className="font-bold text-amber-900 text-sm">
            تنبيه: {urgent.length} {urgent.length === 1 ? "طلبية" : "طلبيات"} يجب إنجازها اليوم ولم تكتمل بعد
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
            {urgent.map((o) => (
              <li key={o.id} className="flex items-center gap-1.5 text-xs text-amber-800">
                <span className="font-mono font-semibold text-amber-900">{o.orderNumber}</span>
                {o.customerName && <span>— {o.customerName}</span>}
                {o.deliveryTime && (
                  <span className="text-red-600 font-bold">⏰ {o.deliveryTime}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
