"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, ShoppingBag, LayoutDashboard, Zap, Banknote, Store } from "lucide-react";
import { useCart } from "@/lib/cart";
import Brand from "@/components/Brand";
import AuthButton from "@/components/AuthButton";
import LangSwitch from "@/components/LangSwitch";
import { sdb, type Shop } from "@/lib/shopdb";

type Cat = { id: string; name: string; image_url: string | null };

const OPTIONS = [
  { href: "/section?s=food", title: "Fast Food & Restaurants", sub: "Hot meals from local kitchens", cta: "Browse restaurants", emoji: ["\u{1F354}", "\u{1F355}", "\u{1F32F}"], blob: "bg-orange-100", pill: "bg-orange-500", ring: "hover:ring-orange-200" },
  { href: "/classic", title: "Groceries & Daily Needs", sub: "Fresh essentials in minutes", cta: "Start shopping", emoji: ["\u{1F96C}", "\u{1F95B}", "\u{1F6D2}"], blob: "bg-violet-100", pill: "bg-violet-600", ring: "hover:ring-violet-200" },
];

const TRUST = [
  { icon: Zap, title: "Fast delivery", sub: "Right to your door in minutes" },
  { icon: Banknote, title: "Pay on delivery", sub: "No advance payment needed" },
  { icon: Store, title: "Local shops", sub: "Support the shops in your own town" },
];

export default function Home() {
  const { count } = useCart();
  const [role, setRole] = useState("customer");
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [cats, setCats] = useState<Cat[] | null>(null);

  useEffect(() => {
    const load = () => {
      sdb.rpc("whoami").then(({ data }) => {
        if (typeof data === "string") setRole(data);
      });
    };
    load();
    const { data: sub } = sdb.auth.onAuthStateChange(() => {
      setTimeout(load, 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    sdb.rpc("list_shops", { p_section: "food" }).then(({ data }) => {
      setShops(((data ?? []) as Shop[]).filter((s) => s.is_open));
    });
    sdb.from("categories").select("id, name, image_url").is("parent_id", null).eq("is_active", true).order("sort_order").then(({ data }) => {
      setCats((data ?? []) as Cat[]);
    });
  }, []);

  const dash =
    role === "owner" ? { href: "/owner", label: "Owner" } :
    role === "shopkeeper" ? { href: "/shopkeeper", label: "My shop" } : null;

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <header className="sticky top-0 z-40 border-b border-neutral-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-3 sm:px-4">
          <Brand />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {dash && (
              <Link href={dash.href} className="flex items-center gap-1.5 rounded-xl bg-violet-50 px-3 py-2.5 text-sm font-bold text-violet-700">
                <LayoutDashboard size={18} />
                <span className="hidden sm:inline">{dash.label}</span>
              </Link>
            )}
            <LangSwitch />
            <AuthButton />
            <Link
              href="/cart"
              aria-label="Cart"
              className={"relative flex items-center gap-2 rounded-xl p-2.5 text-sm font-bold transition sm:px-4 " + (count > 0 ? "bg-violet-600 text-white shadow-lg shadow-violet-200" : "bg-neutral-100 text-neutral-500")}
            >
              <ShoppingBag size={20} />
              <span className="hidden sm:inline">{count > 0 ? count + (count > 1 ? " items" : " item") : "My Cart"}</span>
              {count > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-black px-1 text-[10px] text-white sm:hidden">
                  {count}
                </span>
              )}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-3 pb-24 sm:px-4">
        <section className="relative mt-5 overflow-hidden rounded-[2rem] bg-gradient-to-br from-violet-50 via-white to-orange-50 px-5 py-8 ring-1 ring-neutral-100 sm:px-10 sm:py-14">
          <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-violet-200/50 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-12 left-1/3 h-40 w-40 rounded-full bg-orange-200/50 blur-2xl" />
          <div className="pointer-events-none absolute right-8 top-6 hidden select-none items-center gap-4 text-5xl opacity-90 md:flex lg:text-7xl">
            <span className="-rotate-12">{"\u{1F354}"}</span>
            <span className="rotate-6">{"\u{1F96C}"}</span>
            <span className="-rotate-6">{"\u{1F95B}"}</span>
          </div>
          <div className="relative max-w-2xl">
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-bold text-violet-700 shadow-sm ring-1 ring-violet-100">
              <Zap size={12} fill="currentColor" /> Fast delivery
            </span>
            <p className="tm-hero-title mt-3 text-3xl font-black leading-tight tracking-tight sm:text-5xl">Everything your town needs, delivered fast</p>
            <p className="mt-3 max-w-xl text-sm text-neutral-600 sm:text-base">Order food from local restaurants and daily groceries, all in one app.</p>
          </div>
        </section>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {OPTIONS.map((o) => (
            <Link
              key={o.href}
              href={o.href}
              className={"group relative flex min-h-[11rem] overflow-hidden rounded-3xl bg-white p-5 shadow-sm ring-1 ring-neutral-100 transition hover:-translate-y-1 hover:shadow-xl sm:min-h-[14rem] sm:p-7 " + o.ring}
            >
              <div className={"absolute -bottom-16 -right-12 h-56 w-56 rounded-full transition group-hover:scale-110 sm:h-72 sm:w-72 " + o.blob} />
              <div className="absolute bottom-3 right-4 flex select-none items-end gap-1">
                <span className="-rotate-12 text-4xl sm:text-5xl">{o.emoji[1]}</span>
                <span className="text-6xl sm:text-8xl">{o.emoji[0]}</span>
                <span className="rotate-12 text-4xl sm:text-5xl">{o.emoji[2]}</span>
              </div>
              <div className="relative flex max-w-[58%] flex-col">
                <p className="tm-card-title text-xl font-black leading-tight sm:text-3xl">{o.title}</p>
                <p className="mb-4 mt-1 text-xs text-neutral-500 sm:text-base">{o.sub}</p>
                <span className={"mt-auto inline-flex w-fit items-center gap-1 rounded-full px-4 py-2 text-xs font-bold text-white sm:text-sm " + o.pill}>
                  {o.cta} <ChevronRight size={14} />
                </span>
              </div>
            </Link>
          ))}
        </div>

        {shops && shops.length > 0 && (
          <section className="mt-10">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xl font-black sm:text-2xl">Open restaurants</p>
              <Link href="/section?s=food" className="flex items-center text-sm font-bold text-violet-600">see all <ChevronRight size={16} /></Link>
            </div>
            <div className="-mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-2 [scrollbar-width:none] sm:-mx-4 sm:px-4 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
              {shops.slice(0, 8).map((s) => (
                <Link
                  key={s.id}
                  href={"/shop?id=" + s.id}
                  className="w-60 shrink-0 snap-start overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-neutral-100 transition hover:-translate-y-1 hover:shadow-lg lg:w-auto"
                >
                  <div className="relative flex h-28 items-center justify-center bg-gradient-to-br from-orange-400 to-amber-300 text-5xl">
                    {s.labels && s.labels.length > 0 && <span className="absolute left-2 top-2 z-10 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-amber-950 shadow">{s.labels[0]}</span>}
                    {s.image_url ? <img src={s.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <span className="select-none">{"\u{1F354}"}</span>}
                  </div>
                  <div className="p-3">
                    <p className="truncate font-black">{s.name}</p>
                    {s.description && <p className="truncate text-xs text-neutral-500">{s.description}</p>}
                    <span className="mt-2 inline-block rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-bold text-green-700">Open now</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {cats && cats.length > 0 && (
          <section className="mt-10">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xl font-black sm:text-2xl">Shop by category</p>
              <Link href="/classic" className="flex items-center text-sm font-bold text-violet-600">see all <ChevronRight size={16} /></Link>
            </div>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6">
              {cats.map((c) => (
                <Link key={c.id} href={"/category?id=" + c.id} className="group text-left">
                  <div className="relative h-24 overflow-hidden rounded-3xl bg-violet-50 transition group-hover:-translate-y-1 sm:h-28">
                    {c.image_url && <img src={c.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                  </div>
                  <p className="mt-2 text-center text-xs font-bold leading-tight sm:text-sm">{c.name}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="mt-10 grid gap-3 sm:grid-cols-3 sm:gap-4">
          {TRUST.map((t) => (
            <div key={t.title} className="flex items-center gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-neutral-100">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-50 text-violet-700">
                <t.icon size={22} />
              </span>
              <div className="min-w-0">
                <p className="font-black leading-tight">{t.title}</p>
                <p className="mt-0.5 text-xs text-neutral-500">{t.sub}</p>
              </div>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
