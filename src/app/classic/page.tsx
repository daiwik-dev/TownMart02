"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Search, ShoppingBag, ChevronRight, ChevronLeft } from "lucide-react";
import { useCart } from "@/lib/cart";
import { useLocation } from "@/lib/location";
import { useCatalog, groupProducts, descendantIds, emojiFor, themeFor, inStockFirst } from "@/lib/catalog";
import ProductCard from "@/components/ProductCard";
import CartBar from "@/components/CartBar";
import AuthButton from "@/components/AuthButton";
import LangSwitch from "@/components/LangSwitch";
import FestivalBanner from "@/components/FestivalBanner";
import InstallPrompt from "@/components/InstallPrompt";
import BrandLoader from "@/components/BrandLoader";
import LocationPill from "@/components/LocationPill";
import LocationGate from "@/components/LocationGate";
import Brand from "@/components/Brand";

const PROMOS = [
  { slug: "fruits-veg", title: "Fresh from the farm", sub: "Fruits & veggies, picked today", emoji: "\u{1F96C}", cls: "from-green-500 to-emerald-400" },
  { slug: "dairy-bread", title: "Breakfast sorted", sub: "Milk, bread & eggs in minutes", emoji: "\u{1F95B}", cls: "from-amber-500 to-orange-400" },
  { slug: "snacks", title: "Craving something?", sub: "Chips, biscuits & more", emoji: "\u{1F36A}", cls: "from-rose-500 to-pink-400" },
  { slug: "drinks", title: "Stay refreshed", sub: "Cold drinks & juices", emoji: "\u{1F964}", cls: "from-sky-500 to-cyan-400" },
];
const HINTS = ["milk", "bread", "biscuits", "chips", "rice", "banana"];

function HomeSkeleton() {
  return (
    <div className="mt-5" aria-hidden>
      <div className="flex gap-3 overflow-hidden">
        {[0, 1, 2].map((i) => <div key={i} className="tm-shimmer h-40 w-[78%] sm:w-[340px] shrink-0 rounded-3xl" />)}
      </div>
      <div className="tm-shimmer mt-8 h-6 w-48 rounded-full" />
      <div className="mt-4 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => <div key={i} className="tm-shimmer h-24 sm:h-28 rounded-3xl" />)}
      </div>
      <div className="mt-9 flex gap-3 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className="tm-shimmer h-60 w-40 sm:w-44 shrink-0 rounded-2xl" />)}
      </div>
    </div>
  );
}

export default function Home() {
  const { count, subtotal } = useCart();
  const { settled } = useLocation();
  const { cats, products, settings, loading, err, gate } = useCatalog();
  const [q, setQ] = useState("");
  const [hint, setHint] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setHint((h) => (h + 1) % HINTS.length), 2500);
    return () => clearInterval(t);
  }, []);

  if (!settled) return <BrandLoader />;

  const roots = cats.filter((c) => !c.parent_id);
  const t = q.trim().toLowerCase();
  const results = t
    ? inStockFirst(groupProducts(products.filter((p) => (p.name + " " + (p.brand ?? "")).toLowerCase().includes(t))))
    : [];
  const promoFor = (slug: string) => cats.find((c) => !c.parent_id && (c.slug === slug || c.slug.startsWith(slug + "-")));

  const searchBox = (
    <div className="relative flex w-full items-center gap-2 rounded-2xl bg-neutral-100 px-3 py-2.5 transition focus-within:bg-white focus-within:ring-2 focus-within:ring-violet-300 sm:px-4 sm:py-3">
      <Search size={18} className="shrink-0 text-neutral-400" />
      <input value={q} onChange={(e) => setQ(e.target.value)} className="w-full bg-transparent text-sm outline-none" aria-label="Search products" />
      {q === "" && (
        <div className="pointer-events-none absolute left-10 right-3 flex h-5 gap-1 overflow-hidden whitespace-nowrap text-sm text-neutral-400 sm:left-11">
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

  const cartLink = (
    <Link
      href="/cart"
      aria-label="Cart"
      className={"relative flex items-center gap-2 rounded-xl p-2.5 sm:px-4 sm:py-2.5 text-sm font-bold transition " + (count > 0 ? "bg-violet-600 text-white shadow-lg shadow-violet-200" : "bg-neutral-100 text-neutral-500")}
    >
      <ShoppingBag size={20} />
      <span className="hidden sm:inline">
        {count > 0 ? count + (count > 1 ? " items" : " item") + " \u00B7 \u20B9" + subtotal : "My Cart"}
      </span>
      {count > 0 && (
        <span className="sm:hidden absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-black text-white text-[10px] flex items-center justify-center">
          {count}
        </span>
      )}
    </Link>
  );

  const grid = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4";

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-neutral-100">
        <div className="mx-auto hidden max-w-6xl items-center gap-5 px-4 py-3 sm:flex">
          <Link href="/" aria-label="Back to home" className="shrink-0 rounded-xl bg-neutral-100 p-2 text-neutral-600"><ChevronLeft size={20} /></Link><Brand />
          <LocationPill />
          <div className="max-w-xl flex-1">{searchBox}</div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <LangSwitch /><AuthButton />
            {cartLink}
          </div>
        </div>

        <div className="space-y-2.5 px-3 pb-2.5 pt-2.5 sm:hidden">
          <div className="flex items-center gap-2">
            <Link href="/" aria-label="Back to home" className="shrink-0 rounded-xl bg-neutral-100 p-2 text-neutral-600"><ChevronLeft size={20} /></Link><Brand />
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <LangSwitch /><AuthButton />
              {cartLink}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex w-[46%] min-w-0">
              <LocationPill />
            </div>
            <div className="min-w-0 flex-1">{searchBox}</div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-4 pb-48">
        {settings && !settings.is_open && (
          <div className="mt-4 rounded-xl bg-orange-50 text-orange-700 text-sm font-medium px-4 py-3">
            We are closed right now. You can browse, but ordering is paused.
          </div>
        )}
        {err && (
          <div className="mt-6 rounded-2xl bg-amber-50 px-4 py-4 text-center">
            <p className="font-bold text-amber-900">We could not load the shop right now</p>
            <p className="mt-1 text-xs text-amber-800">Please check your connection and try again.</p>
            <button onClick={() => window.location.reload()} className="mt-3 rounded-xl bg-violet-600 text-white text-sm font-bold px-5 py-2">Try again</button>
          </div>
        )}

        {gate ? (
          <LocationGate kind={gate} />
        ) : loading ? (
          <HomeSkeleton />
        ) : t ? (
          <section className="mt-6">
            <h2 className="text-xl font-black">Results for {"\u201C"}{q.trim()}{"\u201D"}</h2>
            {results.length === 0 && <p className="mt-10 text-center text-neutral-500">No items found.</p>}
            <div className={"mt-4 " + grid}>
              {results.map((g) => (
                <ProductCard key={g[0].variant_group ?? g[0].id} group={g} emoji={emojiFor(cats, g[0].category_id)} />
              ))}
            </div>
          </section>
        ) : (
          <>
            <InstallPrompt />
            <FestivalBanner />

            <section className="mt-5 flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 [scrollbar-width:none] lg:grid lg:grid-flow-col lg:auto-cols-fr lg:gap-4 lg:overflow-visible">
              {PROMOS.map((p) => {
                const c = promoFor(p.slug);
                if (!c) return null;
                return (
                  <Link
                    key={p.slug}
                    href={"/category?id=" + c.id}
                    className={"snap-start shrink-0 w-[78%] sm:w-[340px] lg:w-auto relative flex flex-col overflow-hidden rounded-3xl bg-gradient-to-br text-left text-white p-5 sm:p-6 min-h-[10.5rem] sm:min-h-[11.5rem] hover:-translate-y-0.5 transition " + p.cls}
                  >
                    <div className="absolute -right-4 -bottom-6 text-[110px] sm:text-[130px] leading-none opacity-90 rotate-12 select-none">{p.emoji}</div>
                    <div className="absolute -left-8 -top-8 w-32 h-32 rounded-full bg-white/10" />
                    <div className="relative flex flex-1 flex-col max-w-[62%]">
                      <p className="tm-promo-title text-xl sm:text-2xl font-black leading-tight">{p.title}</p>
                      <p className="mt-1 mb-3 text-xs sm:text-sm text-white/90">{p.sub}</p>
                      <span className="mt-auto self-start inline-flex items-center gap-1 bg-white text-neutral-900 text-xs font-bold rounded-full px-3 py-1.5">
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
                  <div className="flex gap-3 overflow-x-auto snap-x pb-2 -mx-3 px-3 sm:-mx-4 sm:px-4 [scrollbar-width:none]">
                    {groups.map((g) => (
                      <div key={g[0].variant_group ?? g[0].id} className="w-40 sm:w-44 shrink-0 snap-start">
                        <ProductCard group={g} emoji={emojiFor(cats, g[0].category_id)} />
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}

            {products.length === 0 && (
              <p className="mt-16 text-center text-neutral-500">Nothing is available near you yet. Please check back soon!</p>
            )}
          </>
        )}
      </main>

      <CartBar freeAbove={settings?.free_delivery_above ?? 299} />
    </div>
  );
}
