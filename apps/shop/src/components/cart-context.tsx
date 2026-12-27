"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type ShopCartLine = {
  productId: string;
  sku: string;
  description: string;
  consumerPrice: string;
  quantity: number;
};

type CartApi = {
  lines: ShopCartLine[];
  count: number;
  ready: boolean;
  add: (line: Omit<ShopCartLine, "quantity">, quantity?: number) => void;
  setQty: (productId: string, quantity: number) => void;
  clear: () => void;
};

const CartContext = createContext<CartApi | null>(null);
const STORAGE_KEY = "playsmart-shop-cart";
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function readRaw(): string {
  if (typeof window === "undefined") return "[]";
  return localStorage.getItem(STORAGE_KEY) ?? "[]";
}

function parseLines(raw: string): ShopCartLine[] {
  try {
    const parsed = JSON.parse(raw) as ShopCartLine[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLines(lines: ShopCartLine[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function ShopCartProvider({ children }: { children: ReactNode }) {
  const raw = useSyncExternalStore(subscribe, readRaw, () => "[]");
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const lines = useMemo(() => parseLines(raw), [raw]);

  const add = useCallback((line: Omit<ShopCartLine, "quantity">, quantity = 1) => {
    const current = parseLines(readRaw());
    const existing = current.find((row) => row.productId === line.productId);
    const next = existing
      ? current.map((row) =>
          row.productId === line.productId
            ? { ...row, quantity: row.quantity + quantity }
            : row,
        )
      : [...current, { ...line, quantity }];
    writeLines(next);
  }, []);

  const setQty = useCallback((productId: string, quantity: number) => {
    const current = parseLines(readRaw());
    const next =
      quantity <= 0
        ? current.filter((row) => row.productId !== productId)
        : current.map((row) => (row.productId === productId ? { ...row, quantity } : row));
    writeLines(next);
  }, []);

  const clear = useCallback(() => writeLines([]), []);

  const value = useMemo(
    () => ({
      lines,
      count: lines.reduce((sum, line) => sum + line.quantity, 0),
      ready,
      add,
      setQty,
      clear,
    }),
    [lines, ready, add, setQty, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useShopCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useShopCart must be used within ShopCartProvider");
  return ctx;
}
