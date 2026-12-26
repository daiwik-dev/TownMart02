"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import ShopHeader from "@/components/ShopHeader";
import { sdb, SECTIONS, type Shop, type FoodType } from "@/lib/shopdb";

type Block = { id: string; title: string; emoji: string | null; list: Shop[] };

function ShopCard({ s, cls, emoji }: { s: Shop; cls: string; emoji: string }) {
  return (
    <Link href={"/shop?id=" + s.id} className="flex items-center gap-3 rounded-3xl bg-white p-3 shadow-sm ring-1 ring-neutral-100 transition hover:-translate-y-0.5">
      <div className={"relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br text-3xl " + cls}>
        {s.image_url ? (
          <img src={s.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="select-none">{emoji}</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-black">{s.name}</p>
        {s.description && <p className="truncate text-xs text-neutral-500">{s.description}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-1">
          <span className={"rounded-full px-2 py-0.5 text-[11px] font-bold " + (s.is_open ? "bg-green-50 text-green-700" : "bg-neutral-100 text-neutral-500")}>
            {s.is_open ? "Open now" : "Closed"}
          </span>
          {(s.labels ?? []).slice(0, 2).map((l) => (
            <span key={l} className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-900">{l}</span>
          ))}
        </div>
      </div>
      <ChevronRight size={18} className="shrink-0 text-neutral-400" />
    </Link>
  );
}

function Inner() {
  const sp = useSearchParams();
  const sec = SECTIONS.find((s) => s.slug === sp.get("s")) ?? SECTIONS[0];
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [types, setTypes] = useState<FoodType[]>([]);
  const [active, setActive] = useState("all");
  const [err, setErr] = useState(false);

  useEffect(() => {
    sdb.rpc("list_shops", { p_section: sec.slug }).then(({ data, error }) => {
      if (error) setErr(true);
      else setShops((data ?? []) as Shop[]);
    });
    sdb.rpc("list_food_types").then(({ data }) => setTypes((data ?? []) as FoodType[]));
  }, [sec.slug]);

  const all = shops ?? [];
  const blocks: Block[] = types
    .map((t) => ({ id: t.id, title: t.name, emoji: t.emoji, list: all.filter((s) => s.food_type_id === t.id) }))
    .filter((b) => b.list.length > 0);
  const other = all.filter((s) => !s.food_type_id || !types.some((t) => t.id === s.food_type_id));
  if (other.length > 0) blocks.push({ id: "other", title: "Other", emoji: null, list: other });
  const shown = blocks.filter((b) => active === "all" || b.id === active);

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <ShopHeader back="/" />
      <main className="mx-auto max-w-6xl px-3 pb-24 sm:px-4">
        <div className={"relative mt-5 overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white sm:p-6 " + sec.cls}>
          <div className="absolute -bottom-5 -right-3 rotate-12 select-none text-[90px] leading-none opacity-90">{sec.emoji}</div>
          <p className="relative text-xl font-black sm:text-2xl">{sec.title}</p>
          <p className="relative mt-1 text-xs text-white/90 sm:text-sm">Choose a shop</p>
        </div>

        {blocks.length > 1 && (
          <div className="-mx-3 mt-4 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
            {[{ id: "all", title: "All", emoji: null as string | null }, ...blocks].map((b) => (
              <button
                key={b.id}
                onClick={() => setActive(b.id)}
                className={"shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition " + (active === b.id ? "bg-violet-600 text-white shadow-lg shadow-violet-200" : "bg-white text-neutral-600 ring-1 ring-neutral-200 hover:bg-violet-50")}
              >
                {b.emoji ? b.emoji + " " : ""}{b.title}
              </button>
            ))}
          </div>
        )}

        {err && (
          <div className="mt-6 rounded-2xl bg-amber-50 px-4 py-4 text-center">
            <p className="font-bold text-amber-900">We could not load the shops right now</p>
            <button onClick={() => window.location.reload()} className="mt-3 rounded-xl bg-violet-600 px-5 py-2 text-sm font-bold text-white">Try again</button>
          </div>
        )}
        {shops === null && !err && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <div key={i} className="tm-shimmer h-24 rounded-3xl" />)}
          </div>
        )}
        {shops && shops.length === 0 && (
          <p className="mt-16 text-center text-neutral-500">No shops here yet. Please check back soon!</p>
        )}

        {shown.map((b) => (
          <section key={b.id} className="mt-6">
            <p className="mb-3 text-lg font-black sm:text-xl">{b.emoji ? b.emoji + " " : ""}{b.title}</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {b.list.map((s) => <ShopCard key={s.id} s={s} cls={sec.cls} emoji={sec.emoji} />)}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}

export default function SectionPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
