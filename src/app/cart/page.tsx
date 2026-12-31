"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus, Trash2, X } from "lucide-react";
import { useCart, lineTotal } from "@/lib/cart";
import ShopHeader from "@/components/ShopHeader";
import { sdb } from "@/lib/shopdb";
import { useOrdersPaused } from "@/lib/paused";

const rs = "\u20B9";
const money = (n: number) => String(Math.round(n * 100) / 100);

export default function CartPage() {
  const { items, add, remove, subtotal, clear } = useCart();
  const router = useRouter();
  const { paused } = useOrdersPaused();
  const [ready, setReady] = useState(false);
  const [hasGrocery, setHasGrocery] = useState(false);
  const [hasShop, setHasShop] = useState(false);
  const idsKey = items.map((i) => i.id).sort().join(",");

  useEffect(() => {
    if (!idsKey) { setReady(true); return; }
    sdb.from("products").select("id, store_id").in("id", idsKey.split(",")).then(({ data }) => {
      const rows = data ?? [];
      // every item is from the main grocery catalog: use the original cart page
      if (rows.every((r) => r.store_id == null)) { router.replace("/cart-old"); return; }
      setHasShop(rows.some((r) => r.store_id != null));
      setHasGrocery(rows.some((r) => r.store_id == null) || rows.length < idsKey.split(",").length);
      setReady(true);
    });
  }, [idsKey, router]);

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[#fafaf7]">
        <ShopHeader back="/" />
        <main className="mx-auto max-w-lg px-4 pt-20 text-center">
          <p className="text-xl font-black">Your cart is empty</p>
          <p className="mt-1 text-sm text-neutral-500">Pick something you like and add it.</p>
          <Link href="/" className="mt-5 inline-block rounded-xl bg-violet-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-violet-200">Start shopping</Link>
        </main>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#fafaf7]">
        <ShopHeader back="/" />
        <main className="mx-auto max-w-5xl px-3 sm:px-4"><div className="tm-shimmer mt-6 h-40 rounded-3xl" /></main>
      </div>
    );
  }

  const mixed = hasShop && hasGrocery;

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <ShopHeader back="/" />
      <main className="mx-auto max-w-5xl px-3 pb-24 sm:px-4">
        <div className="mt-6 flex items-center justify-between">
          <p className="text-2xl font-black tracking-tight">My cart</p>
          <button onClick={clear} className="flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-600">
            <Trash2 size={14} /> Clear
          </button>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <section className="space-y-2">
            {items.map((i) => (
              <div key={i.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-neutral-100">
                {i.image_url && <img src={i.image_url} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{i.name}</p>
                  <p className="text-xs text-neutral-500">{i.unit_label ? i.unit_label + " \u00B7 " : ""}{rs}{money(i.price)} each</p>
                </div>
                {i.weight ? (
                  <div className="flex items-center gap-2 rounded-xl bg-violet-50 py-1 pl-3 pr-1.5">
                    <span className="text-sm font-black text-violet-700">{i.qty} {typeof i.unit === "string" ? i.unit : "g"}</span>
                    <button onClick={() => remove(i.id)} aria-label="Remove" className="rounded-lg p-1.5 text-violet-700"><X size={14} /></button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl bg-violet-50 px-1.5 py-1">
                    <button onClick={() => remove(i.id)} aria-label="Less" className="rounded-lg p-1.5 text-violet-700"><Minus size={14} /></button>
                    <span className="min-w-4 text-center text-sm font-black text-violet-700">{i.qty}</span>
                    <button onClick={() => add(i)} aria-label="More" className="rounded-lg p-1.5 text-violet-700"><Plus size={14} /></button>
                  </div>
                )}
                <p className="w-16 shrink-0 text-right text-sm font-black">{rs}{money(lineTotal(i))}</p>
              </div>
            ))}
          </section>

          <aside className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-neutral-100 sm:p-5 lg:sticky lg:top-20">
            <div className="flex justify-between text-base">
              <span className="font-black">Total</span>
              <span className="font-black">{rs}{money(subtotal)}</span>
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              {mixed
                ? "Restaurant food and groceries arrive separately. Any grocery delivery fee is shown at checkout."
                : "Inclusive of all charges."}
            </p>
            <Link href="/checkout" onClick={(e) => { if (paused) e.preventDefault(); }} aria-disabled={paused} className={"mt-4 block rounded-xl bg-violet-600 px-5 py-3.5 text-center text-sm font-black text-white shadow-lg shadow-violet-200 " + (paused ? "pointer-events-none opacity-40 shadow-none" : "")}>
              Checkout
            </Link>
          </aside>
        </div>
      </main>
    </div>
  );
}
