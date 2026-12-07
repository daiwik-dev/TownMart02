"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ShoppingBag } from "lucide-react";
import { useCart } from "@/lib/cart";
import { useCatalog, groupProducts, descendantIds, emojiFor, themeFor, inStockFirst } from "@/lib/catalog";
import ProductCard from "@/components/ProductCard";
import CartBar from "@/components/CartBar"; import BrandLoader from "@/components/BrandLoader"; import LocationGate from "@/components/LocationGate";

function Inner() {
  const id = useSearchParams().get("id");
  const { cats, products, settings, loading, err, gate } = useCatalog();
  const { count, subtotal } = useCart();
  const [picked, setPicked] = useState<string | null>(null);

  if (loading) return <BrandLoader />; if (gate) return <div className="min-h-screen bg-[#fafaf7]"><LocationGate kind={gate} /></div>; const cur = cats.find((c) => c.id === id);
  const root = cur ? (cur.parent_id ? cats.find((c) => c.id === cur.parent_id) ?? cur : cur) : undefined;
  const kids = root ? cats.filter((c) => c.parent_id === root.id) : [];
  const active = picked ?? (cur && cur.parent_id ? cur.id : "all");
  const ids = !root ? [] : active === "all" ? descendantIds(cats, root.id) : [active];
  const groups = inStockFirst(groupProducts(products.filter((p) => ids.includes(p.category_id))));
  const activeName = active === "all" ? "All" : kids.find((k) => k.id === active)?.name ?? "";

  const grid = kids.length > 0
    ? "grid grid-cols-2 lg:grid-cols-3 gap-3"
    : "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4";

  const side = (key: string, label: string, img: string | null, emoji: string) => (
    <button
      key={key}
      onClick={() => setPicked(key)}
      className={"w-full flex flex-col items-center gap-1 rounded-2xl px-1 py-2.5 text-center transition " + (active === key ? "bg-violet-100" : "hover:bg-neutral-100")}
    >
      <span className={"w-12 h-12 rounded-full overflow-hidden flex items-center justify-center text-2xl border-2 " + (active === key ? "border-violet-600 bg-white" : "border-transparent bg-neutral-100")}>
        {img ? <img src={img} alt="" className="w-full h-full object-cover" /> : emoji}
      </span>
      <span className={"text-[11px] leading-tight font-semibold " + (active === key ? "text-violet-700" : "text-neutral-700")}>{label}</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-neutral-100">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <Link href="/" aria-label="Back" className="w-9 h-9 rounded-full bg-neutral-100 flex items-center justify-center">
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0">
            <h1 className="text-lg font-black leading-tight truncate">{root?.name ?? "Category"}</h1>
            {kids.length > 0 && <p className="text-xs text-neutral-500 truncate">{activeName}</p>}
          </div>
          <Link
            href="/cart"
            className={"ml-auto flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition " + (count > 0 ? "bg-violet-600 text-white" : "bg-neutral-100 text-neutral-400")}
          >
            <ShoppingBag size={18} />
            {count > 0 ? <span>{count} &middot; {"\u20B9"}{subtotal}</span> : <span className="hidden sm:inline">My Cart</span>}
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-4 pb-48">
        {err && <p className="text-red-600 text-sm">Error: {err}</p>}
        {!loading && !root && !err && (
          <div className="text-center mt-24">
            <p className="text-neutral-500">We could not find this category.</p>
            <Link href="/" className="inline-block mt-4 rounded-xl bg-violet-600 text-white font-bold px-6 py-3">Back to shop</Link>
          </div>
        )}

        {root && (
          <div className={kids.length > 0 ? "grid grid-cols-[84px_1fr] sm:grid-cols-[150px_1fr] gap-3 sm:gap-5" : ""}>
            {kids.length > 0 && (
              <aside className="sticky top-[76px] self-start max-h-[calc(100vh-96px)] overflow-y-auto rounded-2xl bg-white border border-neutral-100 p-1.5 [scrollbar-width:none]">
                {side("all", "All", root.image_url, themeFor(root.slug).e[1])}
                {kids.map((k) => side(k.id, k.name, k.image_url, themeFor(root.slug).e[1]))}
              </aside>
            )}
            <section>
              {groups.length === 0 && !loading && <p className="mt-16 text-center text-neutral-500">Nothing here yet. Check back soon!</p>}
              <div className={grid}>
                {groups.map((g) => (
                  <ProductCard key={g[0].variant_group ?? g[0].id} group={g} emoji={emojiFor(cats, g[0].category_id)} />
                ))}
              </div>
            </section>
          </div>
        )}
      </main>

      <CartBar freeAbove={settings?.free_delivery_above ?? 299} />
    </div>
  );
}

export default function CategoryPage() {
  return (
    <Suspense fallback={<BrandLoader />}>
      <Inner />
    </Suspense>
  );
}






