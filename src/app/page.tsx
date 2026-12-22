"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, ShoppingBag, LayoutDashboard } from "lucide-react";
import { useCart } from "@/lib/cart";
import Brand from "@/components/Brand";
import AuthButton from "@/components/AuthButton";
import { sdb } from "@/lib/shopdb";

const CARDS = [
  { href: "/section?s=food", title: "Fast Food & Restaurants", sub: "Hot meals from local kitchens", emoji: "\u{1F354}", cls: "from-orange-500 to-amber-400", cta: "Browse restaurants" },
  { href: "/classic", title: "Groceries & Daily Needs", sub: "Fresh essentials in minutes", emoji: "\u{1F6D2}", cls: "from-violet-600 to-fuchsia-500", cta: "Start shopping" },
];

export default function Home() {
  const { count } = useCart();
  const [role, setRole] = useState("customer");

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
        <div className="mt-6">
          <p className="text-2xl font-black tracking-tight sm:text-4xl">What are you looking for?</p>
          <p className="mt-1 text-sm text-neutral-500">Choose what you need today.</p>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-4">
          {CARDS.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className={"relative h-44 overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-left text-white transition hover:-translate-y-0.5 sm:h-72 sm:p-7 " + s.cls}
            >
              <div className="absolute -bottom-6 -right-4 rotate-12 select-none text-[120px] leading-none opacity-90 sm:text-[190px]">{s.emoji}</div>
              <div className="absolute -left-8 -top-8 h-32 w-32 rounded-full bg-white/10" />
              <div className="relative max-w-[62%]">
                <p className="text-xl font-black leading-tight sm:text-3xl">{s.title}</p>
                <p className="mt-1 text-xs text-white/90 sm:text-base">{s.sub}</p>
                <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-neutral-900 sm:mt-5 sm:px-4 sm:py-2 sm:text-sm">
                  {s.cta} <ChevronRight size={14} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
