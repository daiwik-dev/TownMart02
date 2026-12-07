"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Search, ShoppingBag, ChevronRight, MapPin } from "lucide-react";
import { useCart } from "@/lib/cart";
import { useLocation } from "@/lib/location";
import { useCatalog, groupProducts, descendantIds, emojiFor, themeFor, inStockFirst } from "@/lib/catalog";
import ProductCard from "@/components/ProductCard";
import CartBar from "@/components/CartBar";
import AuthButton from "@/components/AuthButton";
import FestivalBanner from "@/components/FestivalBanner";
import BrandLoader from "@/components/BrandLoader";
import LocationPill from "@/components/LocationPill";

const PROMOS = [
  { slug: "fruits-veg", title: "Fresh from the farm", sub: "Fruits & veggies, picked today", emoji: "\u{1F96C}", cls: "from-green-500 to-emerald-400" },
  { slug: "dairy-bread", title: "Breakfast sorted", sub: "Milk, bread & eggs in minutes", emoji: "\u{1F95B}", cls: "from-amber-500 to-orange-400" },
  { slug: "snacks", title: "Craving something?", sub: "Chips, biscuits & more", emoji: "\u{1F36A}", cls: "from-rose-500 to-pink-400" },
  { slug: "drinks", title: "Stay refreshed", sub: "Cold drinks & juices", emoji: "\u{1F964}", cls: "from-sky-500 to-cyan-400" },
];
const HINTS = ["milk", "bread", "biscuits", "chips", "rice", "banana"];

export default function Home() {
  const { count, subtotal } = useCart();
  const { loc, info, settled, openPicker } = useLocation();
  const { cats, products, settings, loading, err } = useCatalog();
  const [q, setQ] = useState("");
  const [hint, setHint] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setHint((h) => (h + 1) % HINTS.length), 2500);
    return () => clearInterval(t);
  }, []);

  if (loading) return <BrandLoader />;

  const needLoc = settled && !loc;
  const undeliverable = settled && !!loc && !info;
  const roots = cats.filter((c) => !c.parent_id);
  const t = q.trim().toLowerCase();
  const results = t
    ? inStockFirst(groupProducts(products.filter((p) => (p.name + " " + (p.brand ?? "")).toLowerCase().includes(t))))
    : [];
  const promoFor = (slug: string) => cats.find((c) => !c.parent_id && (c.slug === slug || c.slug.startsWith(slug + "-")));

  const searchBox = (
    <div className="relative flex items-center gap-2 bg-neutral-100 focus-within:bg-white focus-within:ring-2 focus-within:ring-violet-300 transition rounded-2xl px-4 py-3 w-full">
      <Search size={18} className="text-neutral-400 shrink-0" />
      <input value={q} onChange={(e) => setQ(e.target.value)} className="w-full outline-none text-sm bg-transparent" aria-label="Search products" />
      {q === "" && (
        <div className="absolute left-11 pointer-events-none text-sm text-neutral-400 flex gap-1 h-5 overflow-hidden">
          <span>Search</span>
          <AnimatePresence mode="wait">
            <motion.span key={hint} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} transition={{ duration: 0.25 }}>
              {"\u201C"}{HINTS[hint]}{"\u201D"}
            </motion.span>
          </AnimatePresence>
        </div>
      )}
    </div>
  );

  const grid = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4";

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-neutral-100">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => { setQ(""); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="shrink-0 text-left">
            <p className="text-lg sm:text-xl font-black tracking-tight leading-none text-violet-700">{settings?.store_name ?? "TownMart"}</p>
          </button>
          <LocationPill />
          <div className="hidden sm:block flex-1 max-w-xl">{searchBox}</div>
          <div className="ml-auto flex items-center gap-2">
            <AuthButton />
            <Link
              href="/cart"
              className={"flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition " + (count > 0 ? "bg-violet-600 text-white shadow-lg shadow-violet-200" : "bg-neutral-100 text-neutral-400")}
            >
              <ShoppingBag size={18} />
              {count > 0 ? <span>{count} {count > 1 ? "items" : "item"} &middot; {"\u20B9"}{subtotal}</span> : <span className="hidden sm:inline">My Cart</span>}
            </Link>
          </div>
        </div>
        <div className="sm:hidden px-4 pb-3">{searchBox}</div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pb-48">
        {settings && !settings.is_open && (
          <div className="mt-4 rounded-xl bg-orange-50 text-orange-700 text-sm font-medium px-4 py-3">
            We are closed right now. You can browse, but ordering is paused.
          </div>
        )}
        {err && <p className="mt-4 text-red-600 text-sm">Error: {err}</p>}

        {needLoc && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-violet-50 border border-violet-100 px-4 py-3">
            <p className="text-sm font-semibold text-violet-900">
              Choose your location to see what is available near you, with the delivery time.
            </p>
            <button onClick={openPicker} className="flex items-center gap-1.5 rounded-xl bg-violet-600 text-white text-sm font-bold px-4 py-2">
              <MapPin size={15} /> Choose location
            </button>
          </div>
        )}

        {undeliverable && (
          <div className="mt-10 text-center">
            <p className="text-6xl">{"\u{1F6F5}"}</p>
            <p className="mt-3 text-xl font-black">We do not deliver to {loc?.label} yet</p>
            <p className="mt-1 text-sm text-neutral-500">Try another location or address.</p>
            <button onClick={openPicker} className="mt-5 rounded-xl bg-violet-600 text-white font-bold px-6 py-3">
              Change location
            </button>
          </div>
        )}

        {!undeliverable && t && (
          <section className="mt-6">
            <h2 className="text-xl font-black">Results for {"\u201C"}{q.trim()}{"\u201D"}</h2>
            {results.length === 0 && <p className="mt-10 text-center text-neutral-500">No items found.</p>}
            <div className={"mt-4 " + grid}>
              {results.map((g) => (
                <ProductCard key={g[0].variant_group ?? g[0].id} group={g} emoji={emojiFor(cats, g[0].category_id)} />
              ))}
            </div>
          </section>
        )}

        {!undeliverable && !t && (
          <>
            <FestivalBanner />

            <section className="mt-5 flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory pb-2 [scrollbar-width:none]">
              {PROMOS.map((p) => {
                const c = promoFor(p.slug);
                if (!c) return null;
                return (
                  <Link
                    key={p.slug}
                    href={"/category?id=" + c.id}
                    className={"snap-start shrink-0 w-[78%] sm:w-[340px] relative overflow-hidden rounded-3xl bg-gradient-to-br text-left text-white p-5 sm:p-6 h-40 sm:h-44 hover:-translate-y-0.5 transition " + p.cls}
                  >
                    <div className="absolute -right-4 -bottom-6 text-[110px] sm:text-[130px] leading-none opacity-90 rotate-12 select-none">{p.emoji}</div>
                    <div className="absolute -left-8 -top-8 w-32 h-32 rounded-full bg-white/10" />
                    <div className="relative max-w-[60%]">
                      <p className="text-xl sm:text-2xl font-black leading-tight">{p.title}</p>
                      <p className="mt-1 text-xs sm:text-sm text-white/90">{p.sub}</p>
                      <span className="mt-3 inline-flex items-center gap-1 bg-white text-neutral-900 text-xs font-bold rounded-full px-3 py-1.5">
                        Order now <ChevronRight size={14} />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </section>

            <section className="mt-8">
              <h2 className="text-xl sm:text-2xl font-black tracking-tight">Shop by category</h2>
              <div className="mt-4 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
                {roots.map((c) => {
                  const th = themeFor(c.slug);
                  return (
                    <Link key={c.id} href={"/category?id=" + c.id} className="group text-left">
                      <div className={"relative h-24 sm:h-28 rounded-3xl flex items-end justify-center pb-2 overflow-hidden group-hover:-translate-y-1 transition " + th.bg}>
                        {c.image_url ? (
                          <img src={c.image_url} alt="" className="absolute inset-0 w-full h-full object-cover" />
                        ) : (
                          <>
                            <span className="text-3xl -mr-1 -rotate-12 select-none">{th.e[0]}</span>
                            <span className="text-5xl z-10 select-none">{th.e[1]}</span>
                            <span className="text-3xl -ml-1 rotate-12 select-none">{th.e[2]}</span>
                          </>
                        )}
                      </div>
                      <p className="mt-2 text-center text-xs sm:text-sm font-bold leading-tight">{c.name}</p>
                    </Link>
                  );
                })}
              </div>
            </section>

            {roots.map((c) => {
              const ids = descendantIds(cats, c.id);
              const groups = inStockFirst(groupProducts(products.filter((p) => ids.includes(p.category_id)))).slice(0, 16);
              if (groups.length === 0) return null;
              return (
                <section key={c.id} className="mt-9">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-lg sm:text-xl font-black">{c.name}</h3>
                    <Link href={"/category?id=" + c.id} className="flex items-center text-sm font-bold text-violet-600">
                      see all <ChevronRight size={16} />
                    </Link>
                  </div>
                  <div className="flex gap-3 overflow-x-auto snap-x pb-2 -mx-4 px-4 [scrollbar-width:none]">
                    {groups.map((g) => (
                      <div key={g[0].variant_group ?? g[0].id} className="w-40 sm:w-44 shrink-0 snap-start">
                        <ProductCard group={g} emoji={emojiFor(cats, g[0].category_id)} />
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}

            {settled && !!loc && !!info && products.length === 0 && (
              <p className="mt-16 text-center text-neutral-500">
                {info.store_name} has no products yet. Please check back soon!
              </p>
            )}
          </>
        )}
      </main>

      <CartBar freeAbove={settings?.free_delivery_above ?? 299} />
    </div>
  );
}
