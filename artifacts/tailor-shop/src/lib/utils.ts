import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** @deprecated Use useCurrency().formatCurrency() in components, or formatCurrencyWith() with explicit currency */
export function formatCurrency(amount: number) {
  // Reads from localStorage so print-label and non-React contexts stay in sync
  const currency = (localStorage.getItem("tailor_currency") ?? "USD") as "LBP" | "USD";
  if (currency === "USD") {
    return `${new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount)}`;
  }
  const lbp = Math.round(amount * 90_000);
  const lbpStr = new Intl.NumberFormat("ar", { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(lbp);
  const usdStr = new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount);
  return `${lbpStr} ل.ل (${usdStr}$)`;
}

export function formatDate(dateString: string | undefined | null) {
  if (!dateString) return "غير محدد";
  const date = new Date(dateString);
  return new Intl.DateTimeFormat("ar-DZ", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

export function formatDateTime(dateString: string | undefined | null) {
  if (!dateString) return "غير محدد";
  const date = new Date(dateString);
  return new Intl.DateTimeFormat("ar-DZ", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}