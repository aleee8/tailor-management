import React from "react";
import { useGetOrderAssignmentHistory } from "@workspace/api-client-react";
import { History } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  orderId: number;
}

export function AssignmentHistorySection({ orderId }: Props) {
  const [open, setOpen] = React.useState(false);

  const { data, isLoading } = useGetOrderAssignmentHistory(orderId, {
    query: { enabled: open } as any,
  });
  // Guard: customFetch may return a non-array if the response body is unexpected
  // (e.g. a proxied error string). Always normalise to array before rendering.
  const history = Array.isArray(data) ? data : [];

  const fmt = (iso: string) =>
    new Intl.DateTimeFormat("ar-LB", {
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));

  return (
    <div>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 text-xs text-muted-foreground gap-1.5 px-2 -mr-2"
        onClick={() => setOpen((o) => !o)}
      >
        <History className="w-3.5 h-3.5" />
        {open ? "إخفاء سجل التكليف" : "عرض سجل التكليف"}
      </Button>

      {open && (
        <div className="mt-2 pr-1 space-y-1.5 border-r-2 border-muted mr-1">
          {isLoading && (
            <p className="text-xs text-muted-foreground pr-2">جاري التحميل...</p>
          )}
          {!isLoading && history.length === 0 && (
            <p className="text-xs text-muted-foreground italic pr-2">
              لا يوجد سجل تكليف لهذه الطلبية
            </p>
          )}
          {history.map((entry, i) => {
            const isCurrent = i === history.length - 1;
            return (
              <div key={entry.id} className="flex items-start gap-2 pr-2 text-xs">
                <span
                  className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                    isCurrent ? "bg-emerald-500" : "bg-muted-foreground/30"
                  }`}
                />
                <span
                  className={isCurrent ? "text-foreground font-medium" : "text-muted-foreground"}
                >
                  {entry.workerName ?? "— بدون عامل"}
                  <span className="font-normal text-muted-foreground/70 mr-1.5">
                    — {fmt(entry.assignedAt)}
                  </span>
                  {isCurrent && (
                    <span className="text-emerald-600 font-bold mr-1">● الحالي</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
