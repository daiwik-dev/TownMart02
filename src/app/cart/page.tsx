"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Minus, Tag, Zap, Truck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCart, lineTotal, type CartItem } from "@/lib/cart";
import { useDeliveryQuote } from "@/lib/delivery";
import { useCatalog, priceFor, stepAmount, weightLine } from "@/lib/catalog";
import { fmtWeight } from "@/lib/weight";

type Settings = { delivery_fee: number; free_delivery_above: number; eta_minutes: number };
const COUPON_KEY = "townmart-coupon";

export default function CartPage() {
  const { items, subtotal, add, remove, setLine } = useCart();
  const { products } = useCatalog();
  const [s, setS] = useState<Settings | null>(null);
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState("");
  const [discount, setDiscount] = useState(0);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    supabase
      .from("store_settings")
      .select("delivery_fee, free_delivery_above, eta_minutes")
      .single()
      .then(({ data }) => data && setS(data as Settings));
    try {
      const saved = localStorage.getItem(COUPON_KEY);
      if (saved) setApplied(saved);
    } catch {}
  }, []);

  useEffect(() => {
    if (!applied) {
      setDiscount(0);
      return;
    }
    supabase
      .rpc("preview_coupon", { p_code: applied, p_subtotal: subtotal })
      .then(({ data }) => setDiscount(Number(data) || 0));
  }, [applied, subtotal]);

  async function applyCoupon() {
    setMsg("");
    const c = code.trim().toUpperCase();
    if (!c) return;
    const { data } = await supabase.rpc("preview_coupon", { p_code: c, p_subtotal: subtotal });
    if (!Number(data)) {
      setMsg("This coupon is not valid for your order");
      return;
    }
    setApplied(c);
    setCode("");
    try {
      localStorage.setItem(COUPON_KEY, c);
    } catch {}
  }

  function removeCoupon() {
    setApplied("");
    setDiscount(0);
    try {
      localStorage.removeItem(COUPON_KEY);
    } catch {}
  }

  function stepW(i: CartItem, dir: 1 | -1) {
    const p = products.find((x) => x.id === i.id);
    if (!p) {
      if (dir < 0) setLine(i, 0);
      return;
    }
    const a = stepAmount(p, i.qty, dir);
    if (a === null) return;
    if (a === 0) {
      setLine(weightLine(p, 0), 0);
      return;
    }
    const t = priceFor(p, a);
    if (t !== null) setLine(weightLine(p, t), a);
  }

  const quote = useDeliveryQuote(subtotal);
  const fee = quote ? quote.fee : s ? (subtotal >= s.free_delivery_above ? 0 : s.delivery_fee) : 0;
  const total = Math.round((subtotal + fee - discount) * 100) / 100;
  const toFree = s ? Math.max(0, Math.round((s.free_delivery_above - subtotal) * 100) / 100) : 0;
  const pct = s ? Math.min(100, (subtotal / s.free_delivery_above) * 100) : 0;

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[#fafaf7]">
        <main className="max-w-5xl mx-auto px-4 pt-6">
          <Link href="/" className="inline-flex items-center gap-1 text-sm font-semibold">
            <ArrowLeft size={16} /> Back
          </Link>
          <div className="text-center mt-24">
            <p className="text-7xl">{"\u{1F6D2}"}</p>
            <p className="mt-3 text-xl font-black">Your cart is empty</p>
            <p className="text-neutral-500 text-sm mt-1">Add a few things and they will show up here.</p>
            <Link href="/" className="inline-block mt-6 rounded-xl bg-violet-600 text-white font-bold px-7 py-3">
              Start shopping
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const checkoutBtn = (
    <Link
      href="/checkout"
      className="block text-center rounded-xl bg-violet-600 hover:bg-violet-700 transition text-white font-bold py-3.5 shadow-lg shadow-violet-200"
    >
      Proceed to checkout &middot; {"\u20B9"}{total}
    </Link>
  );

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <main className="max-w-5xl mx-auto px-4 pt-6 pb-32 lg:pb-10">
        <Link href="/" className="inline-flex items-center gap-1 text-sm font-semibold">
          <ArrowLeft size={16} /> Back
        </Link>
        <h1 className="text-3xl font-black mt-3">Your cart</h1>
        {s && (
          <p className="mt-1 flex items-center gap-1 text-sm text-violet-700 font-bold">
            <Zap size={13} fill="currentColor" /> Delivery in {quote?.eta_minutes ?? s.eta_minutes} minutes{quote?.store_name ? " from " + quote.store_name : ""}
          </p>
        )}

        <div className="mt-5 grid lg:grid-cols-[1fr_380px] gap-5 items-start">
          <div className="bg-white rounded-3xl border border-neutral-100 shadow-sm divide-y divide-neutral-100">
            {items.map((i) => (
              <div key={i.id} className="flex items-center gap-3 p-4">
                <div className="w-14 h-14 shrink-0 rounded-2xl bg-violet-50 flex items-center justify-center overflow-hidden text-2xl font-black text-violet-300">
                  {i.image_url ? <img src={i.image_url} alt="" className="w-full h-full object-cover" /> : i.name[0]}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold truncate">{i.name}</p>
                  <p className="text-xs text-neutral-500">{i.weight ? fmtWeight(i.qty, i.unit) : i.unit_label}</p>
                  <p className="text-sm font-black mt-0.5">{"\u20B9"}{lineTotal(i)}</p>
                </div>
                <div className="flex items-center gap-1 bg-violet-600 text-white rounded-xl px-1 py-1">
                  <button onClick={() => (i.weight ? stepW(i, -1) : remove(i.id))} className="p-1.5" aria-label="Less">
                    <Minus size={14} />
                  </button>
                  <span className="text-sm font-bold min-w-6 text-center">{i.weight ? fmtWeight(i.qty, i.unit) : i.qty}</span>
                  <button onClick={() => (i.weight ? stepW(i, 1) : add(i))} className="p-1.5" aria-label="More">
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-4 lg:sticky lg:top-6">
            <div className="bg-white rounded-3xl border border-neutral-100 shadow-sm p-4">
              {applied ? (
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 font-bold text-green-700">
                    <Tag size={16} /> {applied} applied
                  </span>
                  <button onClick={removeCoupon} className="text-neutral-500 underline">
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Coupon code"
                    className="flex-1 min-w-0 rounded-xl border border-neutral-200 px-3 py-2.5 text-sm uppercase outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                  />
                  <button onClick={applyCoupon} className="rounded-xl bg-violet-600 text-white text-sm font-bold px-5">
                    Apply
                  </button>
                </div>
              )}
              {msg && <p className="text-xs text-red-600 mt-2">{msg}</p>}
            </div>

            <div className="bg-white rounded-3xl border border-neutral-100 shadow-sm p-5 space-y-3 text-sm">
              {s && (
                <div className="rounded-2xl bg-violet-50 p-3">
                  <p className="flex items-center gap-2 text-xs font-bold text-violet-700">
                    <Truck size={14} />
                    {toFree > 0 ? "Add \u20B9" + toFree + " more for free delivery" : "You unlocked free delivery!"}
                  </p>
                  <div className="mt-2 h-2 rounded-full bg-violet-100 overflow-hidden">
                    <div className="h-full bg-violet-600 transition-all" style={{ width: pct + "%" }} />
                  </div>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-neutral-600">Items total</span>
                <span className="font-semibold">{"\u20B9"}{subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600">
                  Delivery fee
                  {quote && quote.fee > 0 && quote.reasons.length > 0 ? (
                    <span className="block text-[11px] text-neutral-400">Includes {quote.reasons.join(", ").toLowerCase()}</span>
                  ) : null}
                </span>
                <span className={fee === 0 ? "text-green-600 font-bold" : "font-semibold"}>
                  {fee === 0 ? "FREE" : "\u20B9" + fee}
                </span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-green-700">
                  <span>Coupon discount</span>
                  <span className="font-semibold">-{"\u20B9"}{discount}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-neutral-100 pt-3 text-base font-black">
                <span>To pay</span>
                <span>{"\u20B9"}{total}</span>
              </div>
              <div className="hidden lg:block pt-1">{checkoutBtn}</div>
            </div>
          </div>
        </div>

        <div className="lg:hidden fixed bottom-0 inset-x-0 p-3 bg-white/95 backdrop-blur border-t border-neutral-100">
          <div className="max-w-5xl mx-auto">{checkoutBtn}</div>
        </div>
      </main>
    </div>
  );
}

