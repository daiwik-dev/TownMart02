"use client";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Unit } from "@/lib/weight";
import { isPaused } from "@/lib/paused";

export type CartItem = {
  id: string;
  name: string;
  price: number;
  unit_label: string | null;
  image_url: string | null;
  qty: number;
  weight?: boolean;
  unit?: Unit;
  total?: number;
};
type NewItem = Omit<CartItem, "qty">;

export const lineTotal = (i: CartItem) => (i.weight ? i.total ?? 0 : i.price * i.qty);

type Ctx = {
  items: CartItem[];
  count: number;
  subtotal: number;
  qtyOf: (id: string) => number;
  add: (p: NewItem, max?: number) => void;
  remove: (id: string) => void;
  setLine: (p: NewItem, qty: number) => void;
  clear: () => void;
};

const CartCtx = createContext<Ctx | null>(null);
const KEY = "townmart-cart";

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const list = JSON.parse(raw) as CartItem[];
        setItems(list.filter((i) => !i.weight || typeof i.total === "number"));
      }
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch {}
  }, [items, ready]);

  const value = useMemo<Ctx>(() => {
    return {
      items,
      count: items.reduce((n, i) => n + (i.weight ? 1 : i.qty), 0),
      subtotal: Math.round(items.reduce((s, i) => s + lineTotal(i), 0) * 100) / 100,
      qtyOf: (id) => items.find((i) => i.id === id)?.qty ?? 0,
      add: (p, max) =>
        setItems((prev) => {
          if (isPaused()) return prev;
          const found = prev.find((i) => i.id === p.id);
          if (!found) return [...prev, { ...p, qty: 1 }];
          if (found.qty >= Math.min(max ?? 20, 20)) return prev;
          return prev.map((i) => (i.id === p.id ? { ...i, qty: i.qty + 1 } : i));
        }),
      remove: (id) =>
        setItems((prev) =>
          prev.flatMap((i) => {
            if (i.id !== id) return [i];
            if (i.weight) return [];
            return i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : [];
          })
        ),
      setLine: (p, qty) =>
        setItems((prev) => {
          if (qty <= 0) return prev.filter((i) => i.id !== p.id);
          if (isPaused()) return prev;
          return prev.some((i) => i.id === p.id)
            ? prev.map((i) => (i.id === p.id ? { ...i, ...p, qty } : i))
            : [...prev, { ...p, qty }];
        }),
      clear: () => setItems([]),
    };
  }, [items]);

  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export function useCart() {
  const ctx = useContext(CartCtx);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
