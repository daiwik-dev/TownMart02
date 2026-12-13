"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Plus, Minus, ShoppingBag, Zap, Banknote, BadgePercent } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCart } from "@/lib/cart";
import { useCatalog, groupProducts, pctOff, rootOf, emojiFor, inStockFirst, type Product, type Cat, type Hl } from "@/lib/catalog";
import ProductCard from "@/components/ProductCard";
import CartBar from "@/components/CartBar"; import BrandLoader from "@/components/BrandLoader"; import LocationGate from "@/components/LocationGate"; import WeightBuy from "@/components/WeightBuy";

function Row({ title, groups, cats }: { title: string; groups: Product[][]; cats: Cat[] }) {
  if (groups.length === 0) return null;
  return (
    <section className="mt-9">
      <h3 className="text-lg font-black mb-3">{title}</h3>
      <div className="flex gap-3 overflow-x-auto snap-x pb-2 -mx-4 px-4 [scrollbar-width:none]">
        {groups.map((g) => (
          <div key={g[0].variant_group ?? g[0].id} className="w-40 sm:w-44 shrink-0 snap-start">
            <ProductCard group={g} emoji={emojiFor(cats, g[0].category_id)} />
          </div>
        ))}
      </div>
    </section>
  );
}

function Inner() {
  const id = useSearchParams().get("id");
  const router = useRouter();
  const { cats, products, settings, loading, err, gate } = useCatalog();
  const { qtyOf, add, remove, count, subtotal } = useCart();
  const [gi, setGi] = useState(0);
  const [bought, setBought] = useState<string[]>([]);

  useEffect(() => {
    setGi(0);
    if (!id) return;
    let live = true;
    supabase.rpc("also_bought", { p_product: id, p_limit: 14 }).then(({ data }) => {
      if (live) setBought(((data as { product_id: string }[]) ?? []).map((x) => x.product_id));
    });
    return () => {
      live = false;
    };
  }, [id]);

  if (loading) return <BrandLoader />; if (gate) return <div className="min-h-screen bg-[#fafaf7]"><LocationGate kind={gate} /></div>; const p = products.find((x) => x.id === id);

  if (!p) {
    return (
      <div className="min-h-screen bg-[#fafaf7] flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-neutral-500">{loading ? "Loading..." : err ? "Error: " + err : "We could not find this product."}</p>
        {!loading && <Link href="/" className="rounded-xl bg-violet-600 text-white font-bold px-6 py-3">Back to shop</Link>}
      </div>
    );
  }

  const sizes = p.variant_group
    ? products.filter((x) => x.variant_group === p.variant_group).sort((a, b) => a.price - b.price)
    : [p];
  const own = new Set(sizes.map((x) => x.id));
  const sub = cats.find((c) => c.id === p.category_id);
  const root = rootOf(cats, p.category_id);

  const images = [p.image_url, ...p.images].filter((u): u is string => !!u);
  const shot = images[Math.min(gi, Math.max(images.length - 1, 0))];
  const qty = qtyOf(p.id);
  const out = p.stock <= 0;
  const off = p.sold_by_weight ? 0 : pctOff(p.mrp, p.price);
  const addIt = () => add({ id: p.id, name: p.name, price: p.price, unit_label: p.unit_label, image_url: p.image_url }, p.stock);

  const rows: Hl[] = [];
  const seen = new Set<string>();
  const put = (k: string, v: string | null) => {
    if (!v || seen.has(k.toLowerCase())) return;
    seen.add(k.toLowerCase());
    rows.push({ k, v });
  };
  put("Brand", p.brand);
  if (!p.sold_by_weight) put("Net weight", p.unit_label);
  p.highlights.forEach((h) => put(h.k, h.v));

  const brandRow = p.brand
    ? inStockFirst(groupProducts(products.filter((x) => x.brand && x.brand.toLowerCase() === p.brand!.toLowerCase() && !own.has(x.id)))).slice(0, 14)
    : [];
  const rootIds = root ? [root.id, ...cats.filter((c) => c.parent_id === root.id).map((c) => c.id)] : [];
  const sameSub = products.filter((x) => x.category_id === p.category_id && !own.has(x.id));
  const sameRoot = products.filter((x) => rootIds.includes(x.category_id) && x.category_id !== p.category_id && !own.has(x.id));
  const similar = inStockFirst(groupProducts(sameSub.length >= 6 ? sameSub : [...sameSub, ...sameRoot])).slice(0, 14);

  const boughtGroups = inStockFirst(groupProducts(products.filter((x) => bought.includes(x.id) && !own.has(x.id)))).slice(0, 14);
  const fallback = inStockFirst(groupProducts(products.filter((x) => !rootIds.includes(x.category_id)))).slice(0, 14);

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-neutral-100">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => router.back()} aria-label="Back" className="w-9 h-9 rounded-full bg-neutral-100 flex items-center justify-center">
            <ArrowLeft size={18} />
          </button>
          <p className="font-black text-violet-700">{settings?.store_name ?? "FlashCart"}</p>
          <Link
            href="/cart"
            className={"ml-auto flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition " + (count > 0 ? "bg-violet-600 text-white" : "bg-neutral-100 text-neutral-400")}
          >
            <ShoppingBag size={18} />
            {count > 0 ? <span>{count} &middot; {"\u20B9"}{subtotal}</span> : <span className="hidden sm:inline">My Cart</span>}
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-4 pb-48">
        <nav className="text-xs text-neutral-500 flex flex-wrap items-center gap-1">
          <Link href="/" className="hover:underline">Home</Link>
          {root && <><span>/</span><Link href={"/category?id=" + root.id} className="hover:underline">{root.name}</Link></>}
          {sub && sub.id !== root?.id && <><span>/</span><Link href={"/category?id=" + sub.id} className="hover:underline">{sub.name}</Link></>}
          <span>/</span><span className="text-neutral-700 font-semibold">{p.name}</span>
        </nav>

        <div className="mt-4 grid md:grid-cols-2 gap-6 lg:gap-10">
          <div>
            <div className="aspect-square rounded-3xl bg-white border border-neutral-100 flex items-center justify-center overflow-hidden">
              {shot ? (
                <img src={shot} alt={p.name} className="w-full h-full object-contain p-6" />
              ) : (
                <span className="text-9xl">{emojiFor(cats, p.category_id)}</span>
              )}
            </div>
            {images.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto [scrollbar-width:none]">
                {images.map((u, n) => (
                  <button
                    key={u + n}
                    onClick={() => setGi(n)}
                    className={"w-16 h-16 shrink-0 rounded-xl bg-white overflow-hidden border-2 " + (n === gi ? "border-violet-600" : "border-neutral-200")}
                  >
                    <img src={u} alt="" className="w-full h-full object-contain p-1" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            {p.tags.length > 0 && <div className="mb-2 flex flex-wrap gap-1.5">{p.tags.map((t) => <span key={t} className="text-[11px] font-bold bg-violet-600 text-white rounded-md px-2 py-1">{t}</span>)}</div>}{p.brand && <p className="text-sm font-bold text-violet-700">{p.brand}</p>}
            <h1 className="text-2xl sm:text-3xl font-black leading-tight">{p.name}</h1>
            {p.unit_label && <p className="mt-1 text-sm text-neutral-500">{p.unit_label}</p>}

            {!p.sold_by_weight && sizes.length > 1 && (
              <div className="mt-5">
                <p className="text-xs font-bold text-neutral-500 mb-2">SELECT SIZE</p>
                <div className="flex flex-wrap gap-2">
                  {sizes.map((g) => {
                    const o = pctOff(g.mrp, g.price);
                    return (
                      <button
                        key={g.id}
                        onClick={() => router.replace("/product?id=" + g.id, { scroll: false })}
                        className={"rounded-xl border-2 px-3.5 py-2 text-left transition " + (g.id === p.id ? "border-violet-600 bg-violet-50" : "border-neutral-200 bg-white hover:border-violet-300") + (g.stock <= 0 ? " opacity-50" : "")}
                      >
                        <span className="block text-sm font-bold">{g.unit_label || "Option"}</span>
                        <span className="block text-xs text-neutral-600">
                          {"\u20B9"}{g.price}
                          {o > 0 && <span className="ml-1 font-bold text-violet-700">{o}% off</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className={p.sold_by_weight ? "hidden" : "mt-5 flex flex-wrap items-center gap-x-3 gap-y-2"}>
              <span className="text-3xl font-black">{"\u20B9"}{p.price}{p.sold_by_weight && <span className="text-base font-semibold text-neutral-500"> / kg</span>}</span>
              {off > 0 && (
                <>
                  <span className="text-neutral-400 line-through">MRP {"\u20B9"}{p.mrp}</span>
                  <span className="text-xs font-bold bg-violet-600 text-white rounded-md px-2 py-1">{off}% OFF</span>
                </>
              )}
            </div>
            <p className="text-[11px] text-neutral-400">Inclusive of all taxes</p>{p.delivery_charge > 0 && <div className="mt-3 flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-sm text-violet-800"><span>{"\u{1F69A}"}</span><span><b>Delivery charge: {"\u20B9"}{p.delivery_charge}</b> for this item (added to your delivery fee)</span></div>}

            {p.sold_by_weight && <div className="mt-4"><WeightBuy p={p} /></div>}<div className={p.sold_by_weight ? "hidden" : "mt-4"}>
              {out ? (
                <p className="rounded-xl bg-neutral-100 text-neutral-500 font-bold text-center py-3">Out of stock</p>
              ) : qty === 0 ? (
                <motion.button whileTap={{ scale: 0.97 }} onClick={addIt} className="w-full sm:w-64 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold py-3.5 shadow-lg shadow-violet-200 transition">
                  Add to cart
                </motion.button>
              ) : (
                <div className="flex items-center justify-between w-full sm:w-64 bg-violet-600 text-white rounded-xl px-2 py-2">
                  <button onClick={() => remove(p.id)} className="p-2" aria-label="Remove one"><Minus size={18} /></button>
                  <span className="font-black text-lg">{qty}</span>
                  <button onClick={addIt} className="p-2" aria-label="Add one"><Plus size={18} /></button>
                </div>
              )}
              {!out && p.stock <= 5 && <p className="mt-2 text-xs font-semibold text-orange-600">Only {p.stock} left</p>}
            </div>

            <div className="mt-6 grid grid-cols-3 gap-2 text-center">
              {([
                [Zap, "Delivery in " + (settings?.eta_minutes ?? 15) + " min"],
                [Banknote, "Cash on delivery"],
                [BadgePercent, "Below mall prices"],
              ] as const).map(([Icon, label]) => (
                <div key={label} className="rounded-2xl bg-white border border-neutral-100 p-3">
                  <Icon size={18} className="mx-auto text-violet-600" />
                  <p className="mt-1 text-[11px] font-semibold leading-tight">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {(rows.length > 0 || p.description) && (
          <section className="mt-9 rounded-3xl bg-white border border-neutral-100 p-5 sm:p-6">
            <h3 className="text-lg font-black mb-3">Product details</h3>
            {rows.length > 0 && (
              <dl className="divide-y divide-neutral-100 text-sm">
                {rows.map((r) => (
                  <div key={r.k} className="grid grid-cols-[130px_1fr] sm:grid-cols-[200px_1fr] gap-3 py-2.5">
                    <dt className="text-neutral-500">{r.k}</dt>
                    <dd className="font-medium">{r.v}</dd>
                  </div>
                ))}
              </dl>
            )}
            {p.description && <p className="mt-4 text-sm text-neutral-700 whitespace-pre-line">{p.description}</p>}
          </section>
        )}

        {p.brand && <Row title={"More from " + p.brand} groups={brandRow} cats={cats} />}
        <Row title="Similar products" groups={similar} cats={cats} />
        {boughtGroups.length > 0 ? (
          <Row title="People also bought" groups={boughtGroups} cats={cats} />
        ) : (
          <Row title="You might also like" groups={fallback} cats={cats} />
        )}
      </main>

      <CartBar freeAbove={settings?.free_delivery_above ?? 299} />
    </div>
  );
}

export default function ProductPage() {
  return (
    <Suspense fallback={<BrandLoader />}>
      <Inner />
    </Suspense>
  );
}

















