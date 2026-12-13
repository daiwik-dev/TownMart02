"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/lib/supabase"; import BrandLoader from "@/components/BrandLoader";
import { useUser } from "@/lib/useUser";
import { type Rider } from "@/components/admin/ui";
import OrdersTab from "@/components/admin/OrdersTab";
import CatalogTab from "@/components/admin/CatalogTab";
import PeopleTab from "@/components/admin/PeopleTab";
import DeliveryHub from "@/components/admin/DeliveryHub";
import AnalyticsTab from "@/components/admin/AnalyticsTab";

const TABS = [
  ["orders", "Orders"],
  ["catalog", "Catalog"],
  ["people", "People"],
  ["delivery", "Delivery"],
  ["analytics", "Analytics"],
] as const;
type Tab = (typeof TABS)[number][0];

function Soon({ name }: { name: string }) {
  return (
    <div className="rounded-xl border border-dashed border-neutral-300 p-12 text-center text-sm text-neutral-500">
      {name} is coming in the next step.
    </div>
  );
}

export default function Admin() {
  const { user, loading } = useUser();
  const [role, setRole] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("orders");
  const [riders, setRiders] = useState<Rider[]>([]);
  const [fresh, setFresh] = useState(0);

  useEffect(() => {
    if (!loading && !user) window.location.href = "/login?next=/admin";
  }, [loading, user]);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("role").eq("id", user.id).single()
      .then(({ data }) => setRole(data?.role ?? "customer"));
  }, [user]);

  const loadRiders = useCallback(async () => {
    const { data } = await supabase.rpc("admin_list_riders");
    setRiders((data as Rider[]) ?? []);
  }, []);

  const loadFresh = useCallback(async () => {
    const { count } = await supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "placed");
    setFresh(count ?? 0);
  }, []);

  useEffect(() => {
    if (role !== "admin") return;
    loadRiders();
    loadFresh();
    const ch = supabase
      .channel("admin-fresh")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => loadFresh())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [role, loadRiders, loadFresh]);

  if (loading || !user || role === null) {
    return <BrandLoader />;
  }
  if (role !== "admin") {
    return (
      <div className="min-h-screen bg-[#fafaf7] flex flex-col items-center justify-center gap-4 p-6">
        <p className="text-neutral-600">This page is for store admins only.</p>
        <Link href="/" className="rounded-lg bg-neutral-900 text-white font-semibold px-6 py-2.5 text-sm">Back to shop</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <header className="border-b border-neutral-200 bg-white">
        <div className="max-w-5xl mx-auto px-4 pt-4">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold tracking-tight">FlashCart admin</h1>
            <Link href="/" className="inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-900">
              <ArrowLeft size={14} /> Shop
            </Link>
          </div>
          <nav className="mt-3 flex gap-6 overflow-x-auto [scrollbar-width:none]">
            {TABS.map(([k, l]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={
                  "shrink-0 pb-3 text-sm font-semibold border-b-2 transition " +
                  (tab === k ? "border-neutral-900 text-neutral-900" : "border-transparent text-neutral-400 hover:text-neutral-700")
                }
              >
                {l}
                {k === "orders" && fresh > 0 && (
                  <span className="ml-1.5 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[10px]">{fresh}</span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 pb-20">
        {tab === "orders" && <OrdersTab riders={riders} />}
        {tab === "catalog" && <CatalogTab />}
        {tab === "people" && <PeopleTab riders={riders} reloadRiders={loadRiders} />}
        {tab === "delivery" && <DeliveryHub />}
        {tab === "analytics" && <AnalyticsTab />}
      </main>
    </div>
  );
}






