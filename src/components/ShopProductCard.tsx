"use client";
import { Minus, Plus } from "lucide-react";
import { useCart } from "@/lib/cart";
import { useOrdersPaused } from "@/lib/paused";
import type { ShopProduct } from "@/lib/shopdb";

const rs = "\u20B9";
const money = (n: number) => String(Math.round(n * 100) / 100);

export default function ShopProductCard({ p, emoji }: { p: ShopProduct; emoji: string }) {
  const { qtyOf, add, remove } = useCart();
  const { paused } = useOrdersPaused();
  const q = qtyOf(p.id);
  const out = !p.in_stock;
  const label = Array.isArray(p.labels) && p.labels.length > 0 ? p.labels[0] : null;
  const item = { id: p.id, name: p.name, price: p.price, unit_label: p.unit_label, image_url: p.image_url };

  return (
    <div className="flex h-full flex-col rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-neutral-100">
      <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-neutral-100">
        {label && (
          <span className="absolute left-1.5 top-1.5 z-10 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-amber-950 shadow">{label}</span>
        )}
        {p.image_url ? (
          <img src={p.image_url} alt="" className={"absolute inset-0 h-full w-full object-cover " + (out ? "opacity-50" : "")} />
        ) : (
          <span className={"select-none text-5xl " + (out ? "opacity-40" : "")}>{emoji}</span>
        )}
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-bold leading-tight">{p.name}</p>
      {p.unit_label && <p className="mt-0.5 text-xs text-neutral-500">{p.unit_label}</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
        <p className="text-base font-black">{rs}{money(p.price)}</p>
        {out ? (
          <span className="rounded-lg bg-neutral-100 px-2.5 py-1.5 text-[11px] font-bold text-neutral-500">Out of stock</span>
        ) : q === 0 ? (
          paused ? (
            <button disabled className="cursor-not-allowed rounded-lg border border-neutral-300 px-4 py-1.5 text-xs font-black text-neutral-400">
              ADD
            </button>
          ) : (
            <button onClick={() => add(item)} className="rounded-lg border border-violet-600 px-4 py-1.5 text-xs font-black text-violet-700 transition hover:bg-violet-50">
              ADD
            </button>
          )
        ) : (
          <div className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-1.5 py-1 text-white">
            <button onClick={() => remove(p.id)} aria-label="Less" className="rounded p-1"><Minus size={14} /></button>
            <span className="min-w-4 text-center text-xs font-black">{q}</span>
            <button onClick={() => add(item)} aria-label="More" className="rounded p-1"><Plus size={14} /></button>
          </div>
        )}
      </div>
    </div>
  );
}
