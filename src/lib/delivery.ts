"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type Quote = {
  fee: number; base: number; distance: number; small_order: number; night: number; rush: number;
  free: boolean; capped: boolean; km: number | null; reasons: string[];
};

export function useDeliveryQuote(subtotal: number, addressId?: string) {
  const [q, setQ] = useState<Quote | null>(null);
  useEffect(() => {
    let live = true;
    const call = addressId
      ? supabase.rpc("delivery_quote_address", { p_subtotal: subtotal, p_address_id: addressId })
      : supabase.rpc("delivery_quote", { p_subtotal: subtotal });
    call.then(({ data }) => {
      if (live && data) setQ(data as Quote);
    });
    return () => {
      live = false;
    };
  }, [subtotal, addressId]);
  return q;
}
