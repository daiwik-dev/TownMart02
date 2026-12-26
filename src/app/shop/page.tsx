"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import ShopHeader from "@/components/ShopHeader";
import ShopProductCard from "@/components/ShopProductCard";
import { sdb, SECTIONS, type Shop, type ShopProduct } from "@/lib/shopdb";

function Inner() {
  const sp = useSearchParams();
  const id = sp.get("id");
  const [shop, setShop] = useState<Shop | null>(null);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!id) return;
    Promise.all([
      sdb.rpc("get_shop", { p_id: id }),
      sdb.rpc("shop_products", { p_store: id }),
    ]).then(([a, b]) => {
      if (a.error || b.error) { setState("error"); return; }
      setShop(a.data as Shop | null);
      setProducts((b.data ?? []) as ShopProduct[]);
      setState("ready");
    });
  }, [id]);

  const sec = SECTIONS.find((s) => s.slug === shop?.section) ?? SECTIONS[0];
  const t = q.trim().toLowerCase();
  const list = t ? products.filter((p) => p.name.toLowerCase().includes(t)) : products;
  const closed = shop ? !shop.is_open : false;

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <ShopHeader back={shop ? "/section?s=" + shop.section : "/"} />
      <main className="mx-auto max-w-6xl px-3 pb-48 sm:px-4">
        {(!id || state === "error") && (
          <p className="mt-16 text-center text-neutral-500">We could not load this shop.</p>
        )}
        {id && state === "loading" && <div className="tm-shimmer mt-5 h-28 rounded-3xl" />}

        {shop && (
          <>
            <div className={"relative mt-5 overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white sm:p-6 " + sec.cls}>
              <div className="absolute -bottom-5 -right-3 rotate-12 select-none text-[90px] leading-none opacity-90">{sec.emoji}</div>
              <p className="relative text-xl font-black sm:text-2xl">{shop.name}</p>
              {shop.description && <p className="relative mt-1 text-xs text-white/90 sm:text-sm">{shop.description}</p>}
              {shop.labels && shop.labels.length > 0 && (
                <div className="relative mt-2 flex flex-wrap gap-1.5">
                  {shop.labels.map((l) => (
                    <span key={l} className="rounded-full bg-amber-300 px-2.5 py-0.5 text-[11px] font-black text-amber-950">{l}</span>
                  ))}
                </div>
              )}
              <span className="relative mt-3 inline-block rounded-full bg-white px-3 py-1 text-xs font-bold text-neutral-900">
                {shop.is_open ? "Open now" : "Closed"}
              </span>
            </div>

            {closed && (
              <div className="mt-4 rounded-xl bg-orange-50 px-4 py-3 text-sm font-medium text-orange-700">
                This shop is closed right now. You can browse, but ordering is paused.
              </div>
            )}

            <div className="mt-5 flex items-center gap-2 rounded-2xl bg-neutral-100 px-3 py-2.5 transition focus-within:bg-white focus-within:ring-2 focus-within:ring-violet-300">
              <Search size={18} className="shrink-0 text-neutral-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search in this shop" className="w-full bg-transparent text-sm outline-none" aria-label="Search products" />
            </div>

            {products.length === 0 && state === "ready" && (
              <p className="mt-16 text-center text-neutral-500">This shop has not added products yet.</p>
            )}

            <div className={"mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 " + (closed ? "pointer-events-none opacity-60" : "")}>
              {list.map((p) => (
                <ShopProductCard key={p.id} p={p} emoji={sec.emoji} />
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default function ShopPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
