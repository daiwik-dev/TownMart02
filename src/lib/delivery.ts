"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useCart } from "@/lib/cart";

export type Quote = {
  fee: number; base: number; distance: number; small_order: number; night: number; rush: number;
  product_extra: number; free: boolean; capped: boolean; km: number | null; reasons: string[];
  eta_minutes: number | null; store_name: string | null; covered: boolean | null;
};

export function useDeliveryQuote(subtotal: number, addressId?: string) {
  const { items } = useCart();
  const key = items.map((i) => i.id).sort().join(",");
  const [q, setQ] = useState<Quote | null>(null);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      supabase
        .rpc("delivery_quote_v2", {
          p_subtotal: subtotal,
          p_items: key ? key.split(",").map((id) => ({ product_id: id })) : [],
          p_address_id: addressId ?? null,
        })
        .then(({ data }) => {
          if (live && data) setQ(data as Quote);
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [subtotal, addressId, key]);

  return q;
}
