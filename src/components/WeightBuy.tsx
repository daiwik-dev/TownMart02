"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { useCart } from "@/lib/cart";
import { bigUnit, perLabel, MIN_G, MAX_G, fmtWeight } from "@/lib/weight";
import { priceFor, weightLine, type Product } from "@/lib/catalog";

const chip = (on: boolean, off: boolean) =>
  "rounded-xl border-2 px-3.5 py-2 text-left transition " +
  (on ? "border-violet-600 bg-violet-50" : "border-neutral-200 bg-white hover:border-violet-300") +
  (off ? " opacity-40 pointer-events-none" : "");

export default function WeightBuy({ p, onDone }: { p: Product; onDone?: () => void }) {
  const unit = p.measure_unit;
  const { qtyOf, setLine } = useCart();
  const inCart = qtyOf(p.id);
  const maxAmt = Math.min(MAX_G, p.stock);
  const usable = p.options.filter((o) => o.amount <= maxAmt);
  const customOn = p.allow_custom && p.options.length > 0 && maxAmt >= MIN_G;

  const [sel, setSel] = useState<number | "custom">(() => {
    if (inCart > 0) return p.options.some((o) => o.amount === inCart) ? inCart : "custom";
    return (usable.find((o) => o.amount === 500) ?? usable[0])?.amount ?? "custom";
  });
  const [txt, setTxt] = useState(() =>
    inCart > 0 && !p.options.some((o) => o.amount === inCart) ? String(inCart) : ""
  );
  const [cu, setCu] = useState<"small" | "big">("small");

  if (maxAmt < MIN_G || (usable.length === 0 && !customOn)) {
    return <p className="rounded-xl bg-neutral-100 text-neutral-500 font-bold text-center py-3">Out of stock</p>;
  }

  const n = Number(txt);
  const customAmt = txt.trim() && n > 0 ? Math.round(cu === "big" ? n * 1000 : n) : 0;
  const amount = sel === "custom" ? customAmt : sel;
  let problem = "";
  if (sel === "custom" && txt.trim()) {
    if (amount < MIN_G) problem = "The minimum is 50 " + unit + ".";
    else if (amount % MIN_G !== 0)
      problem = "Please use steps of 50 " + unit + ", for example 300 " + unit + " or 1.25 " + bigUnit(unit) + ".";
    else if (amount > maxAmt) problem = "Only " + fmtWeight(maxAmt, unit) + " is available.";
  }
  const total = amount >= MIN_G && amount % MIN_G === 0 && amount <= maxAmt ? priceFor(p, amount) : null;
  const rate = priceFor(p, 1000);

  return (
    <div className="space-y-3">
      <p className="text-xs font-bold text-neutral-500">{unit === "ml" ? "CHOOSE AMOUNT" : "CHOOSE WEIGHT"}</p>
      <div className="flex flex-wrap gap-2">
        {p.options.map((o) => (
          <button key={o.amount} onClick={() => setSel(o.amount)} className={chip(sel === o.amount, o.amount > maxAmt)}>
            <span className="block text-sm font-bold">{fmtWeight(o.amount, unit)}</span>
            <span className="block text-xs text-neutral-600">
              {"\u20B9"}{o.price}
              {o.mrp != null && o.mrp > o.price && (
                <span className="ml-1 text-neutral-400 line-through">{"\u20B9"}{o.mrp}</span>
              )}
            </span>
          </button>
        ))}
        {customOn && (
          <button onClick={() => setSel("custom")} className={chip(sel === "custom", false)}>
            <span className="block text-sm font-bold">Custom</span>
            <span className="block text-xs text-neutral-600">any amount</span>
          </button>
        )}
      </div>

      {sel === "custom" && (
        <>
          <div className="flex gap-2">
            <input
              inputMode="decimal"
              value={txt}
              onChange={(e) => setTxt(e.target.value)}
              placeholder={cu === "small" ? "e.g. 750" : "e.g. 1.5"}
              className="flex-1 min-w-0 rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-violet-600"
            />
            <select
              value={cu}
              onChange={(e) => setCu(e.target.value as "small" | "big")}
              className="rounded-xl border border-neutral-200 bg-white px-3 text-sm font-semibold"
            >
              <option value="small">{unit === "ml" ? "ml" : "grams"}</option>
              <option value="big">{bigUnit(unit)}</option>
            </select>
          </div>
          {rate !== null && (
            <p className="text-[11px] text-neutral-400">
              Custom amounts are priced at {"\u20B9"}{rate} {perLabel(unit)}.
            </p>
          )}
        </>
      )}
      {problem && <p className="text-xs text-red-600">{problem}</p>}

      <motion.button
        whileTap={{ scale: 0.97 }}
        disabled={total === null}
        onClick={() => {
          if (total === null) return;
          setLine(weightLine(p, total), amount);
          onDone?.();
        }}
        className="w-full rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold py-3.5 shadow-lg shadow-violet-200 transition disabled:opacity-40 disabled:shadow-none"
      >
        {inCart > 0 ? "Update cart" : "Add to cart"}
        {total !== null ? " \u00B7 " + fmtWeight(amount, unit) + " \u00B7 \u20B9" + total : ""}
      </motion.button>

      {inCart > 0 && (
        <button
          onClick={() => {
            setLine(weightLine(p, 0), 0);
            onDone?.();
          }}
          className="w-full text-sm font-semibold text-red-600"
        >
          Remove from cart ({fmtWeight(inCart, unit)})
        </button>
      )}
    </div>
  );
}
