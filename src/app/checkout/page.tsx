"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, MapPin, Plus, Banknote, Zap, ShieldCheck, Check, CheckCircle2 } from "lucide-react";
import BrandLoader from "@/components/BrandLoader";
import { useCart, lineTotal } from "@/lib/cart";
import { fmtWeight } from "@/lib/weight";
import { useUser } from "@/lib/useUser";
import { useOrdersPaused } from "@/lib/paused";
import { sdb, type Shop } from "@/lib/shopdb";

type Addr = { id: string; label: string; full_address: string; landmark: string | null; phone: string; is_default: boolean };
type Info = { id: string; store_id: string | null; price: number };
type Quote = { fee: number; covered: boolean | null; eta_minutes: number | null; reasons: string[] };
type Done = { shop: { id: string; order_number: number; total: number; eta_minutes: number } | null; grocery: string | null };

const COUPON_KEY = "townmart-coupon";
const rs = "\u20B9";
const money = (n: number) => String(Math.round(n * 100) / 100);

export default function Checkout() {
  const { user, loading: authLoading } = useUser();
  const { items, clear } = useCart();
  const { paused } = useOrdersPaused();
  const router = useRouter();
  const [storeOpen, setStoreOpen] = useState(true);
  const [addrs, setAddrs] = useState<Addr[]>([]);
  const [sel, setSel] = useState("");
  const [ready, setReady] = useState(false);
  const [info, setInfo] = useState<Record<string, Info>>({});
  const [loaded, setLoaded] = useState(false);
  const [shop, setShop] = useState<Shop | null>(null);
  const [gq, setGq] = useState<Quote | null>(null);
  const [applied, setApplied] = useState("");
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [msg, setMsg] = useState("");

  const idsKey = items.map((i) => i.id).sort().join(",");
  const shopItems = items.filter((i) => !!info[i.id]?.store_id);
  const groceryItems = items.filter((i) => !info[i.id]?.store_id);
  const storeIds = Array.from(new Set(shopItems.map((i) => info[i.id]?.store_id as string)));
  const shopId = loaded && storeIds.length === 1 ? storeIds[0] : null;
  const allGrocery = loaded && items.length > 0 && shopItems.length === 0;

  const price = (i: (typeof items)[number]) => info[i.id]?.price ?? i.price;
  const shopTotal = shopItems.reduce((s, i) => s + price(i) * i.qty, 0);
  const grocerySubtotal = groceryItems.reduce((s, i) => s + lineTotal(i), 0);
  const grocerySig = groceryItems.map((i) => i.id + ":" + i.qty).join(",");

  useEffect(() => {
    if (!authLoading && !user) window.location.href = "/login?next=/checkout";
  }, [authLoading, user]);

  useEffect(() => {
    sdb.from("store_settings").select("is_open").single().then(({ data }) => {
      if (data) setStoreOpen(!!data.is_open);
    });
    try {
      const c = localStorage.getItem(COUPON_KEY);
      if (c) setApplied(c);
    } catch {}
  }, []);

  useEffect(() => {
    if (!user) return;
    sdb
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
    if (!idsKey) return;
    sdb.from("products").select("id, store_id, price").in("id", idsKey.split(",")).then(({ data }) => {
      const map: Record<string, Info> = {};
      (data ?? []).forEach((r) => { map[r.id as string] = r as Info; });
      setInfo(map);
      setLoaded(true);
    });
  }, [idsKey]);

  // only grocery items: the original checkout handles it
  useEffect(() => {
    if (allGrocery && !done) router.replace("/checkout-old");
  }, [allGrocery, done, router]);

  useEffect(() => {
    if (!shopId) return;
    sdb.rpc("get_shop", { p_id: shopId }).then(({ data }) => setShop((data ?? null) as Shop | null));
  }, [shopId]);

  // delivery fee is worked out for the grocery part only
  useEffect(() => {
    if (!sel || !grocerySig) { setGq(null); return; }
    sdb
      .rpc("delivery_quote_v2", {
        p_subtotal: grocerySubtotal,
        p_items: groceryItems.map((i) => ({ product_id: i.id, qty: i.qty })),
        p_address_id: sel,
      })
      .then(({ data }) => setGq((data ?? null) as Quote | null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, grocerySig, grocerySubtotal]);

  useEffect(() => {
    if (!applied || !grocerySig) { setDiscount(0); return; }
    sdb
      .rpc("preview_coupon", { p_code: applied, p_subtotal: grocerySubtotal })
      .then(({ data }) => setDiscount(Number(data) || 0));
  }, [applied, grocerySig, grocerySubtotal]);

  const gFee = groceryItems.length > 0 ? gq?.fee ?? 0 : 0;
  const total = shopTotal + grocerySubtotal + gFee - discount;
  const closedShop = shop ? !shop.is_open : false;
  const closedStore = groceryItems.length > 0 && !storeOpen;
  const problem = loaded && storeIds.length > 1
    ? "Your cart has items from different restaurants. Please order from one restaurant at a time."
    : "";

  async function place() {
    if (busy) return;
    setMsg("");
    if (!sel) { setMsg("Please choose a delivery address."); return; }
    setBusy(true);
    const { data, error } = await sdb.rpc("place_mixed_order", {
      p_address_id: sel,
      p_shop_store: shopId,
      p_shop_items: shopItems.map((i) => ({ product_id: i.id, qty: i.qty })),
      p_grocery_items: groceryItems.map((i) => ({ product_id: i.id, qty: i.qty })),
      p_coupon: applied || null,
      p_notes: notes.trim() || null,
    });
    setBusy(false);
    if (error) {
      if (/coupon/i.test(error.message)) {
        setApplied("");
        try { localStorage.removeItem(COUPON_KEY); } catch {}
        setMsg(error.message + ". We removed the coupon, please try again.");
      } else {
        setMsg(error.message);
      }
      return;
    }
    setDone(data as Done);
    clear();
    try { localStorage.removeItem(COUPON_KEY); } catch {}
  }

  if (authLoading || !user) return <BrandLoader />;

  if (done) {
    return (
      <div className="min-h-screen bg-[#fafaf7]">
        <main className="mx-auto max-w-lg px-4 pb-24 pt-12 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-green-50 text-green-600">
            <CheckCircle2 size={44} />
          </div>
          <p className="mt-5 text-2xl font-black tracking-tight">{done.shop && done.grocery ? "Orders placed!" : "Order placed!"}</p>
          <div className="mt-6 space-y-3 text-left">
            {done.shop && (
              <div className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
                <p className="font-black">Restaurant order #{done.shop.order_number}</p>
                <p className="mt-1 text-sm text-neutral-500">Arriving in about {done.shop.eta_minutes} min {"\u00B7"} Pay {rs}{money(done.shop.total)} on delivery</p>
                <Link href={"/order?id=" + done.shop.id} className="mt-3 inline-block rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-200">Track restaurant order</Link>
              </div>
            )}
            {done.grocery && (
              <div className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
                <p className="font-black">Grocery order</p>
                <p className="mt-1 text-sm text-neutral-500">Pay on delivery</p>
                <Link href={"/order?id=" + done.grocery} className="mt-3 inline-block rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-200">Track grocery order</Link>
              </div>
            )}
          </div>
          <Link href="/" className="mt-6 inline-block rounded-xl bg-neutral-100 px-6 py-3 text-sm font-bold text-neutral-700">Continue shopping</Link>
        </main>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[#fafaf7]">
        <main className="mx-auto max-w-xl px-4 pt-20 text-center">
          <p className="text-7xl">{"\u{1F6D2}"}</p>
          <p className="mt-3 text-xl font-black">Your cart is empty</p>
          <Link href="/" className="mt-6 inline-block rounded-xl bg-violet-600 px-7 py-3 font-bold text-white">Start shopping</Link>
        </main>
      </div>
    );
  }

  if (!loaded || allGrocery) return <BrandLoader />;

  const placeBtn = (
    <button
      onClick={place}
      disabled={busy || closedShop || closedStore || !sel || gq?.covered === false || !!problem || paused}
      className="w-full rounded-xl bg-violet-600 py-3.5 font-bold text-white shadow-lg shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-40 disabled:shadow-none"
    >
      {busy ? "Placing order..." : "Place order \u00B7 " + rs + money(total)}
    </button>
  );

  const mixed = shopItems.length > 0 && groceryItems.length > 0;

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <main className="mx-auto max-w-5xl px-4 pb-32 pt-6 lg:pb-10">
        <Link href="/cart" className="inline-flex items-center gap-1 text-sm font-semibold">
          <ArrowLeft size={16} /> Back to cart
        </Link>
        <p className="mt-3 text-3xl font-black">Checkout</p>
        {gq?.eta_minutes != null && groceryItems.length > 0 && (
          <p className="mt-1 flex items-center gap-1 text-sm font-bold text-violet-700">
            <Zap size={13} fill="currentColor" /> Groceries in {Math.round(gq.eta_minutes)} minutes
          </p>
        )}

        {mixed && (
          <div className="mt-4 rounded-xl bg-violet-50 px-4 py-3 text-sm font-medium text-violet-800">
            Restaurant food and groceries come from different places, so they arrive separately. You place both with one tap.
          </div>
        )}
        {problem && <div className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{problem}</div>}
        {gq?.covered === false && <div className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">Groceries cannot be delivered to this address right now. Please choose or add another address.</div>}
        {closedShop && <div className="mt-4 rounded-xl bg-orange-50 px-4 py-3 text-sm font-medium text-orange-700">{shop?.name} is closed right now. Remove its items to order the rest.</div>}
        {closedStore && <div className="mt-4 rounded-xl bg-orange-50 px-4 py-3 text-sm font-medium text-orange-700">The grocery store is closed right now. Remove grocery items to order the rest.</div>}

        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1fr_380px]">
          <div className="space-y-5">
            <section className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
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
                      className={"flex w-full gap-3 rounded-2xl border-2 p-4 text-left transition " + (on ? "border-violet-600 bg-violet-50" : "border-neutral-100 bg-white hover:border-violet-200")}
                    >
                      <span className={"mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 " + (on ? "border-violet-600 bg-violet-600 text-white" : "border-neutral-300")}>
                        {on && <Check size={12} strokeWidth={3} />}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 font-bold">
                          {a.label}
                          {a.is_default && <span className="rounded-md bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">DEFAULT</span>}
                        </span>
                        <span className="mt-0.5 block text-sm text-neutral-600">{a.full_address}</span>
                        {a.landmark && <span className="block text-xs text-neutral-500">Landmark: {a.landmark}</span>}
                        <span className="mt-0.5 block text-xs text-neutral-500">Phone: {a.phone}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-lg font-black">Payment</h2>
              <div className="flex items-center gap-3 rounded-2xl border-2 border-violet-600 bg-violet-50 p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600 text-white"><Banknote size={20} /></span>
                <div className="flex-1">
                  <p className="font-bold">Cash on delivery</p>
                  <p className="text-xs text-neutral-600">Pay the rider when your order arrives</p>
                </div>
                <Check className="text-violet-600" />
              </div>
            </section>

            <section className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-lg font-black">Note for the rider (optional)</h2>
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

          <div className="space-y-4 lg:sticky lg:top-6">
            <div className="rounded-3xl border border-neutral-100 bg-white p-5 text-sm shadow-sm">
              <h2 className="mb-3 text-lg font-black">Order summary</h2>

              {shopItems.length > 0 && (
                <>
                  <p className="mb-2 text-xs font-black uppercase tracking-wide text-neutral-400">{shop ? shop.name : "Restaurant"}</p>
                  <div className="space-y-2">
                    {shopItems.map((i) => (
                      <div key={i.id} className="flex justify-between gap-3">
                        <span className="text-neutral-700">{i.name} <span className="text-neutral-400">{"x " + i.qty}</span></span>
                        <span className="font-semibold">{rs}{money(price(i) * i.qty)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex justify-between border-t border-neutral-100 pt-3">
                    <span className="text-neutral-600">Restaurant total</span>
                    <span className="font-bold">{rs}{money(shopTotal)}</span>
                  </div>
                </>
              )}

              {groceryItems.length > 0 && (
                <div className={shopItems.length > 0 ? "mt-5" : ""}>
                  <p className="mb-2 text-xs font-black uppercase tracking-wide text-neutral-400">Groceries</p>
                  <div className="space-y-2">
                    {groceryItems.map((i) => (
                      <div key={i.id} className="flex justify-between gap-3">
                        <span className="text-neutral-700">{i.name} <span className="text-neutral-400">{i.weight ? fmtWeight(i.qty, i.unit) : "x " + i.qty}</span></span>
                        <span className="font-semibold">{rs}{money(lineTotal(i))}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 space-y-2 border-t border-neutral-100 pt-3">
                    <div className="flex justify-between">
                      <span className="text-neutral-600">Items total</span>
                      <span className="font-semibold">{rs}{money(grocerySubtotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-600">
                        Delivery fee
                        {gq && gq.fee > 0 && gq.reasons?.length > 0 ? <span className="block text-[11px] text-neutral-400">Includes {gq.reasons.join(", ").toLowerCase()}</span> : null}
                      </span>
                      <span className={gFee === 0 ? "font-bold text-green-600" : "font-semibold"}>{gFee === 0 ? "FREE" : rs + money(gFee)}</span>
                    </div>
                    {discount > 0 && (
                      <div className="flex justify-between text-green-700">
                        <span>Coupon {applied}</span>
                        <span className="font-semibold">-{rs}{money(discount)}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-4 flex justify-between border-t border-neutral-100 pt-3 text-base font-black">
                <span>To pay</span>
                <span>{rs}{money(total)}</span>
              </div>
              {msg && <p className="mt-3 text-sm text-red-600">{msg}</p>}
              <div className="mt-4 hidden lg:block">{placeBtn}</div>
              <p className="mt-3 flex items-center justify-center gap-1 text-[11px] text-neutral-500">
                <ShieldCheck size={13} /> Prices are confirmed again when you place the order
              </p>
            </div>
          </div>
        </div>

        <div className="fixed inset-x-0 bottom-0 border-t border-neutral-100 bg-white/95 p-3 backdrop-blur lg:hidden">
          <div className="mx-auto max-w-5xl">
            {msg && <p className="mb-2 text-center text-xs text-red-600">{msg}</p>}
            {placeBtn}
          </div>
        </div>
      </main>
    </div>
  );
}
