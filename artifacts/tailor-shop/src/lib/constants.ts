import { OrderStatus } from "@workspace/api-client-react";

export const STATUS_ARABIC: Record<OrderStatus, string> = {
  [OrderStatus.pending]: "معلقة",
  [OrderStatus.in_progress]: "قيد التنفيذ",
  [OrderStatus.ready]: "جاهزة",
  [OrderStatus.delivered]: "تم التسليم",
};

export const STATUS_COLORS: Record<OrderStatus, string> = {
  [OrderStatus.pending]: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  [OrderStatus.in_progress]: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200 dark:border-blue-800",
  [OrderStatus.ready]: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  [OrderStatus.delivered]: "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700",
};