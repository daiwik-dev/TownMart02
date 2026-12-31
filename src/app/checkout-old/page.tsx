"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MapPin, Plus, Banknote, Zap, ShieldCheck, Check } from "lucide-react";
import { supabase } from "@/lib/supabase"; import BrandLoader from "@/components/BrandLoader";
import { useCart, lineTotal } from "@/lib/cart"; import { fmtWeight } from "@/lib/weight";
import { useDeliveryQuote } from "@/lib/delivery";
import { useUser } from "@/lib/useUser";
import { useOrdersPaused } from "@/lib/paused";

type Addr = { id: string; label: string; full_address: string; landmark: string | null; phone: string; is_default: boolean };
type Settings = { delivery_fee: number; free_delivery_above: number; eta_minutes: number; is_open: boolean };
const COUPON_KEY = "townmart-coupon";

export default function Checkout() {
  const { user, loading: authLoading } = useUser();
  const { paused } = useOrdersPaused();
  const { items, subtotal, clear } = useCart();
  const [s, setS] = useState<Settings | null>(null);
  const [addrs, setAddrs] = useState<Addr[]>([]);
  const [sel, setSel] = useState("");
  const [ready, setReady] = useState(false);
  const [applied, setApplied] = useState("");
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!authLoading && !user) window.location.href = "/login?next=/checkout";
  }, [authLoading, user]);

  useEffect(() => {
    supabase
      .from("store_settings")
      .select("delivery_fee, free_delivery_above, eta_minutes, is_open")
      .single()
      .then(({ data }) => data && setS(data as Settings));
    try {
      const c = localStorage.getItem(COUPON_KEY);
      if (c) setApplied(c);
    } catch {}
  }, []);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("addresses")
      .select("id, label, full_address, landmark, phone, is_default")
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        const a = (data as Addr[]) ?? [];
        setAddrs(a);
        if (a[0]) setSel(a[0].id);
        setReady(true);
      });
  }, [user]);

  useEffect(() => {
    if (!applied) {
      setDiscount(0);
      return;
    }
    supabase
      .rpc("preview_coupon", { p_code: applied, p_subtotal: subtotal })
      .then(({ data }) => setDiscount(Number(data) || 0));
  }, [applied, subtotal]);

  const quote = useDeliveryQuote(subtotal, sel);
  const fee = quote ? quote.fee : s ? (subtotal >= s.free_delivery_above ? 0 : s.delivery_fee) : 0;
  const total = subtotal + fee - discount;
  const closed = s ? !s.is_open : false;

  async function place() {
    if (busy) return;
    setMsg("");
    if (!sel) {
      setMsg("Please choose a delivery address.");
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.rpc("place_order", {
      p_address_id: sel,
      p_items: items.map((i) => ({ product_id: i.id, qty: i.qty })),
      p_coupon: applied || null,
      p_notes: notes.trim() || null,
    });
    if (error) {
      setBusy(false);
      if (/coupon/i.test(error.message)) {
        setApplied("");
        try {
          localStorage.removeItem(COUPON_KEY);
        } catch {}
        setMsg(error.message + ". We removed the coupon, please try again.");
      } else {
        setMsg(error.message);
      }
      return;
    }
    setDone(true);
    clear();
    try {
      localStorage.removeItem(COUPON_KEY);
    } catch {}
    window.location.href = "/order?id=" + data;
  }

  if (authLoading || !user) {
    return <BrandLoader />;
  }

  if (done) {
    return (
      <div className="min-h-screen bg-[#fafaf7] flex items-center justify-center">
        <p className="font-bold text-violet-700">Placing your order...</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[#fafaf7]">
        <main className="max-w-xl mx-auto px-4 pt-20 text-center">
          <p className="text-7xl">{"\u{1F6D2}"}</p>
          <p className="mt-3 text-xl font-black">Your cart is empty</p>
          <Link href="/" className="inline-block mt-6 rounded-xl bg-violet-600 text-white font-bold px-7 py-3">
            Start shopping
          </Link>
        </main>
      </div>
    );
  }

  const placeBtn = (
    <button
      onClick={place}
      disabled={busy || closed || !sel || quote?.covered === false || paused}
      className="w-full rounded-xl bg-violet-600 hover:bg-violet-700 transition text-white font-bold py-3.5 shadow-lg shadow-violet-200 disabled:opacity-40 disabled:shadow-none"
    >
      {busy ? "Placing order..." : "Place order \u00B7 \u20B9" + total}
    </button>
  );

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <main className="max-w-5xl mx-auto px-4 pt-6 pb-32 lg:pb-10">
        <Link href="/cart" className="inline-flex items-center gap-1 text-sm font-semibold">
          <ArrowLeft size={16} /> Back to cart
        </Link>
        <h1 className="text-3xl font-black mt-3">Checkout</h1>
        {s && (
          <p className="mt-1 flex items-center gap-1 text-sm text-violet-700 font-bold">
            <Zap size={13} fill="currentColor" /> Delivery in {Math.round(quote?.eta_minutes ?? s.eta_minutes)} minutes
          </p>
        )}

        {quote?.covered === false && <div className="mt-4 rounded-xl bg-red-50 text-red-700 text-sm font-medium px-4 py-3">This address is outside our delivery area right now. Please choose or add another address.</div>}{closed && (
          <div className="mt-4 rounded-xl bg-orange-50 text-orange-700 text-sm font-medium px-4 py-3">
            We are closed right now, so orders are paused.
          </div>
        )}

        <div className="mt-5 grid lg:grid-cols-[1fr_380px] gap-5 items-start">
          <div className="space-y-5">
            <section className="bg-white rounded-3xl border border-neutral-100 shadow-sm p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-black">Delivery address</h2>
                {addrs.length > 0 && (
                  <Link href="/address?next=/checkout" className="flex items-center gap-1 text-sm font-bold text-violet-600">
                    <Plus size={15} /> Add new
                  </Link>
                )}
              </div>

              {ready && addrs.length === 0 && (
                <Link
                  href="/address?next=/checkout"
                  className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-violet-200 bg-violet-50 py-8 text-violet-700"
                >
                  <MapPin />
                  <span className="font-bold">Add your delivery address</span>
                  <span className="text-xs">Pin it on the map so the rider finds you</span>
                </Link>
              )}

              <div className="space-y-2.5">
                {addrs.map((a) => {
                  const on = a.id === sel;
                  return (
                    <button
                      key={a.id}
                      onClick={() => setSel(a.id)}
                      className={
                        "w-full text-left flex gap-3 rounded-2xl border-2 p-4 transition " +
                        (on ? "border-violet-600 bg-violet-50" : "border-neutral-100 bg-white hover:border-violet-200")
                      }
                    >
                      <span
                        className={
                          "mt-0.5 w-5 h-5 shrink-0 rounded-full border-2 flex items-center justify-center " +
                          (on ? "border-violet-600 bg-violet-600 text-white" : "border-neutral-300")
                        }
                      >
                        {on && <Check size={12} strokeWidth={3} />}
                      </span>
                      <span className="min-w-0">
                        <span className="font-bold flex items-center gap-2">
                          {a.label}
                          {a.is_default && (
                            <span className="text-[10px] font-bold bg-violet-100 text-violet-700 rounded-md px-1.5 py-0.5">
                              DEFAULT
                            </span>
                          )}
                        </span>
                        <span className="block text-sm text-neutral-600 mt-0.5">{a.full_address}</span>
                        {a.landmark && <span className="block text-xs text-neutral-500">Landmark: {a.landmark}</span>}
                        <span className="block text-xs text-neutral-500 mt-0.5">Phone: {a.phone}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="bg-white rounded-3xl border border-neutral-100 shadow-sm p-5">
              <h2 className="text-lg font-black mb-3">Payment</h2>
              <div className="flex items-center gap-3 rounded-2xl border-2 border-violet-600 bg-violet-50 p-4">
                <span className="w-10 h-10 rounded-xl bg-violet-600 text-white flex items-center justify-center">
                  <Banknote size={20} />
                </span>
                <div className="flex-1">
                  <p className="font-bold">Cash on delivery</p>
                  <p className="text-xs text-neutral-600">Pay the rider when your order arrives</p>
                </div>
                <Check className="text-violet-600" />
              </div>
            </section>

            <section className="bg-white rounded-3xl border border-neutral-100 shadow-sm p-5">
              <h2 className="text-lg font-black mb-3">Note for the rider (optional)</h2>
              <textarea
                rows={2}
                maxLength={200}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ring the bell twice, leave at the gate..."
                className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
              />
            </section>
          </div>

          <div className="lg:sticky lg:top-6 space-y-4">
            <div className="bg-white rounded-3xl border border-neutral-100 shadow-sm p-5 text-sm">
              <h2 className="text-lg font-black mb-3">Order summary</h2>
              <div className="space-y-2">
                {items.map((i) => (
                  <div key={i.id} className="flex justify-between gap-3">
                    <span className="text-neutral-700">
                      {i.name} <span className="text-neutral-400">{i.weight ? fmtWeight(i.qty, i.unit) : "x " + i.qty}</span>
                    </span>
                    <span className="font-semibold">{"\u20B9"}{lineTotal(i)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-neutral-100 space-y-2">
                <div className="flex justify-between">
                  <span className="text-neutral-600">Items total</span>
                  <span className="font-semibold">{"\u20B9"}{subtotal}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">Delivery fee{quote && quote.fee > 0 && quote.reasons.length > 0 ? <span className="block text-[11px] text-neutral-400">Includes {quote.reasons.join(", ").toLowerCase()}</span> : null}</span>
                  <span className={fee === 0 ? "text-green-600 font-bold" : "font-semibold"}>
                    {fee === 0 ? "FREE" : "\u20B9" + fee}
                  </span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-green-700">
                    <span>Coupon {applied}</span>
                    <span className="font-semibold">-{"\u20B9"}{discount}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-neutral-100 pt-3 text-base font-black">
                  <span>To pay</span>
                  <span>{"\u20B9"}{total}</span>
                </div>
              </div>
              {msg && <p className="mt-3 text-sm text-red-600">{msg}</p>}
              <div className="hidden lg:block mt-4">{placeBtn}</div>
              <p className="mt-3 flex items-center justify-center gap-1 text-[11px] text-neutral-500">
                <ShieldCheck size={13} /> Prices are confirmed again when you place the order
              </p>
            </div>
          </div>
        </div>

        <div className="lg:hidden fixed bottom-0 inset-x-0 p-3 bg-white/95 backdrop-blur border-t border-neutral-100">
          <div className="max-w-5xl mx-auto">
            {msg && <p className="text-xs text-red-600 mb-2 text-center">{msg}</p>}
            {placeBtn}
          </div>
        </div>
      </main>
    </div>
  );
}











