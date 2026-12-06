"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Offer = { id: string; title: string; subtitle: string | null; emoji: string | null; percent_off: number };
const GRAD = ["from-rose-500 to-orange-400", "from-fuchsia-600 to-violet-500", "from-emerald-500 to-teal-500"];

export default function FestivalBanner() {
  const [offers, setOffers] = useState<Offer[]>([]);

  useEffect(() => {
    supabase
      .from("offers")
      .select("id, title, subtitle, emoji, percent_off")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .then(({ data }) => setOffers((data as Offer[]) ?? []));
  }, []);

  if (offers.length === 0) return null;

  return (
    <section className="mt-5 space-y-3">
      {offers.map((o, i) => (
        <div key={o.id} className={"relative overflow-hidden rounded-3xl bg-gradient-to-r text-white px-6 py-5 " + GRAD[i % GRAD.length]}>
          <div className="absolute right-4 -bottom-4 text-8xl opacity-30 select-none">{o.emoji || "\u{1F389}"}</div>
          <p className="relative text-xs font-bold uppercase tracking-wide text-white/80">Festival offer</p>
          <p className="relative text-2xl font-black leading-tight">{o.title}</p>
          <p className="relative text-sm text-white/90">{o.subtitle || "Extra " + o.percent_off + "% off on selected items"}</p>
        </div>
      ))}
    </section>
  );
}
