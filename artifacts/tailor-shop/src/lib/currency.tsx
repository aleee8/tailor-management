import React, { createContext, useContext, useState } from "react";

export type Currency = "LBP" | "USD";

const STORAGE_KEY = "tailor_currency";

export function formatCurrencyWith(amount: number, currency: Currency): string {
  if (currency === "USD") {
    return `$${new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount)}`;
  }
  // LBP — Lebanese Pound
  return `${new Intl.NumberFormat("ar", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(amount))} ل.ل`;
}

export const CURRENCY_LABELS: Record<Currency, string> = {
  LBP: "ل.ل",
  USD: "$",
};

interface CurrencyContextType {
  currency: Currency;
  setCurrency: (c: Currency) => void;
  formatCurrency: (amount: number) => string;
  currencySymbol: string;
}

const CurrencyContext = createContext<CurrencyContextType>({
  currency: "LBP",
  setCurrency: () => {},
  formatCurrency: (a) => formatCurrencyWith(a, "LBP"),
  currencySymbol: "ل.ل",
});

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrencyState] = useState<Currency>(() => {
    return (localStorage.getItem(STORAGE_KEY) as Currency) ?? "LBP";
  });

  const setCurrency = (c: Currency) => {
    setCurrencyState(c);
    localStorage.setItem(STORAGE_KEY, c);
  };

  return (
    <CurrencyContext.Provider value={{
      currency,
      setCurrency,
      formatCurrency: (a) => formatCurrencyWith(a, currency),
      currencySymbol: CURRENCY_LABELS[currency],
    }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
