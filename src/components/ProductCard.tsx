"use client";
import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Plus, Minus, ChevronDown } from "lucide-react";
import { useCart } from "@/lib/cart";
import { pctOff, defaultOption, priceFor, stepAmount, weightLine, type Product } from "@/lib/catalog";
import { MIN_G, fmtWeight } from "@/lib/weight";
import WeightBuy from "@/components/WeightBuy";

export default function ProductCard({ group, emoji }: { group: Product[]; emoji?: string }) {
  const { qtyOf, add, remove, setLine } = useCart();
  const [i, setI] = useState(() => Math.max(0, group.findIndex((x) => x.stock > 0)));
  const [open, setOpen] = useState(false);
  const p = group[i] ?? group[0];
  if (!p) return null;

  const isW = p.sold_by_weight;
  const unit = p.measure_unit;
  const def = isW ? defaultOption(p) : undefined;
  const qty = qtyOf(p.id);
  const out = isW ? p.stock < MIN_G || p.options.length === 0 : p.stock <= 0;
  const price = isW ? def?.price ?? p.price : p.price;
  const mrp = isW ? def?.mrp ?? null : p.mrp;
  const off = pctOff(mrp, price);
  const addIt = () =>
    add({ id: p.id, name: p.name, price: p.price, unit_label: p.unit_label, image_url: p.image_url }, p.stock);

  function stepW(dir: 1 | -1) {
    const a = stepAmount(p, qty, dir);
    if (a === null) return;
    if (a === 0) {
      setLine(weightLine(p, 0), 0);
      return;
    }
    const t = priceFor(p, a);
    if (t !== null) setLine(weightLine(p, t), a);
  }

  return (
    <div className="group bg-white rounded-2xl p-3 border border-neutral-100 shadow-sm hover:shadow-md transition flex flex-col h-full">
      <Link href={"/product?id=" + p.id} className="block">
        <div className="relative aspect-square rounded-xl bg-gradient-to-br from-violet-50 to-neutral-100 flex items-center justify-center overflow-hidden">
          {p.image_url ? (
            <img src={p.image_url} alt={p.name} className="w-full h-full object-contain p-2 group-hover:scale-105 transition duration-300" />
          ) : (
            <span className="text-6xl group-hover:scale-110 transition duration-300">{emoji ?? "\u{1F6D2}"}</span>
          )}
          {off > 0 && (
            <span className="absolute top-2 left-2 text-[10px] font-bold bg-violet-600 text-white rounded-md px-1.5 py-0.5">
              {off}% OFF
            </span>
          )}
          {p.tags.length > 0 && <div className="absolute bottom-2 left-2 flex flex-col items-start gap-1">{p.tags.slice(0, 2).map((t) => <span key={t} className="text-[10px] font-bold bg-violet-600 text-white rounded-md px-1.5 py-0.5">{t}</span>)}</div>}{out && (
            <div className="absolute inset-0 bg-white/70 flex items-center justify-center text-xs font-bold text-neutral-500">
              Out of stock
            </div>
          )}
        </div>
        <p className="mt-2 text-sm font-semibold leading-tight line-clamp-2 min-h-[2.5rem]">{p.name}</p>
      </Link>

      {isW ? (
        <p className="mt-1 text-xs text-neutral-500 line-clamp-1">
          {p.options.map((o) => fmtWeight(o.amount, unit)).join(" \u00B7 ")}
          {p.allow_custom ? " \u00B7 custom" : ""}
        </p>
      ) : group.length > 1 ? (
        <label className="relative mt-1 inline-flex w-fit max-w-full items-center gap-1 rounded-md bg-neutral-100 px-2 py-1 text-xs font-semibold text-neutral-700">
          <span className="truncate">{p.unit_label || "Option"}</span>
          <ChevronDown size={12} />
          <select
            value={i}
            onChange={(e) => setI(Number(e.target.value))}
            aria-label="Choose size"
            className="absolute inset-0 w-full opacity-0 cursor-pointer"
          >
            {group.map((g, n) => (
              <option key={g.id} value={n}>
                {(g.unit_label || "Option") + " - \u20B9" + g.price + (g.stock <= 0 ? " (out of stock)" : "")}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="mt-1 text-xs text-neutral-500">{p.unit_label}</p>
      )}
      {!isW && !out && p.stock <= 5 && <p className="text-[11px] font-medium text-orange-600">Only {p.stock} left</p>}{p.delivery_charge > 0 && <p className="text-[11px] font-semibold text-violet-700">+{"\u20B9"}{p.delivery_charge} delivery</p>}

      <div className="mt-auto pt-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold">
            {"\u20B9"}{price}
            {isW && def && (
              <span className="text-[11px] font-semibold text-neutral-500"> / {fmtWeight(def.amount, unit)}</span>
            )}
          </p>
          {off > 0 && <p className="text-[11px] text-neutral-400 line-through">{"\u20B9"}{mrp}</p>}
        </div>
        {out ? null : qty === 0 ? (
          <div className="text-center">
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={isW ? () => setOpen(true) : addIt}
              className="rounded-lg border border-violet-600 text-violet-600 hover:bg-violet-600 hover:text-white transition text-sm font-bold px-4 py-1.5"
            >
              ADD
            </motion.button>
            {isW ? (
              <p className="mt-0.5 text-[9px] text-neutral-500">choose amount</p>
            ) : (
              group.length > 1 && <p className="mt-0.5 text-[9px] text-neutral-500">{group.length} options</p>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-1 bg-violet-600 text-white rounded-lg px-1 py-1">
            <motion.button
              whileTap={{ scale: 0.8 }}
              onClick={isW ? () => stepW(-1) : () => remove(p.id)}
              className="p-1.5"
              aria-label="Less"
            >
              <Minus size={14} />
            </motion.button>
            {isW ? (
              <button onClick={() => setOpen(true)} className="min-w-10 text-center text-xs font-bold" aria-label="Change amount">
                {fmtWeight(qty, unit)}
              </button>
            ) : (
              <motion.span key={qty} initial={{ scale: 1.4 }} animate={{ scale: 1 }} className="text-sm font-bold w-4 text-center">
                {qty}
              </motion.span>
            )}
            <motion.button
              whileTap={{ scale: 0.8 }}
              onClick={isW ? () => stepW(1) : addIt}
              className={"p-1.5 " + (isW && stepAmount(p, qty, 1) === null ? "opacity-40" : "")}
              aria-label="More"
            >
              <Plus size={14} />
            </motion.button>
          </div>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/40" onClick={() => setOpen(false)}>
          <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5" onClick={(e) => e.stopPropagation()}>
            <p className="font-black text-lg mb-4">{p.name}</p>
            <WeightBuy p={p} onDone={() => setOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}


