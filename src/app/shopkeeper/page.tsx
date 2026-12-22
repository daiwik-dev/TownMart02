"use client";
import { useCallback, useEffect, useState } from "react";
import { MapPin, Power } from "lucide-react";
import ShopHeader from "@/components/ShopHeader";
import ProductManager from "@/components/ProductManager";
import OrdersPanel from "@/components/OrdersPanel";
import { sdb } from "@/lib/shopdb";

type MyShop = { id: string; name: string; section: string; is_open: boolean; lat: number | null; lng: number | null };
const inp = "w-full rounded-xl bg-neutral-100 px-3 py-2.5 text-sm outline-none transition focus:bg-white focus:ring-2 focus:ring-violet-300";

export default function ShopkeeperPage() {
  const [shop, setShop] = useState<MyShop | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "none">("loading");
  const [msg, setMsg] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [tab, setTab] = useState<"orders" | "products">("orders");

  const load = useCallback(async () => {
    const a = await sdb.rpc("my_shop");
    if (a.error || !a.data) { setStatus("none"); return; }
    const s = a.data as MyShop;
    setShop(s);
    setLat(s.lat == null ? "" : String(s.lat));
    setLng(s.lng == null ? "" : String(s.lng));
    setStatus("ok");
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggleOpen = async () => {
    if (!shop) return;
    const { error } = await sdb.rpc("shop_set_open", { p_open: !shop.is_open });
    setMsg(error ? error.message : shop.is_open ? "Shop closed" : "Shop is open");
    if (!error) await load();
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) { setMsg("Location is not available on this device"); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLat(String(pos.coords.latitude)); setLng(String(pos.coords.longitude)); },
      () => setMsg("Could not read your location. Type it in instead."),
      { enableHighAccuracy: true }
    );
  };

  const saveLoc = async () => {
    const la = Number(lat), lo = Number(lng);
    if (!lat || !lng || Number.isNaN(la) || Number.isNaN(lo)) { setMsg("Enter a valid latitude and longitude"); return; }
    const { error } = await sdb.rpc("shop_set_location", { p_lat: la, p_lng: lo });
    setMsg(error ? error.message : "Shop location saved");
    if (!error) await load();
  };

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <ShopHeader back="/" />
      <main className="mx-auto max-w-7xl px-3 pb-24 sm:px-4">
        {status === "loading" && <div className="tm-shimmer mt-5 h-28 rounded-3xl" />}
        {status === "none" && (
          <div className="mt-8 rounded-2xl bg-amber-50 px-4 py-5 text-center">
            <p className="font-bold text-amber-900">No shop is assigned to this account</p>
            <p className="mt-1 text-xs text-amber-800">Sign in with your shopkeeper account, or ask the owner to assign your email to a shop.</p>
          </div>
        )}

        {status === "ok" && shop && (
          <>
            {msg && <div className="mt-4 rounded-xl bg-violet-50 px-4 py-3 text-sm font-medium text-violet-800">{msg}</div>}
            <div className="mt-5 grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
              <div className="space-y-5 lg:sticky lg:top-20">
                <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-neutral-100">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="truncate text-lg font-black">{shop.name}</p>
                    <p className="text-xs text-neutral-500">{shop.is_open ? "Customers can order now" : "Ordering is paused"}</p>
                  </div>
                  <button
                    onClick={toggleOpen}
                    className={"flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition " + (shop.is_open ? "bg-green-600 text-white shadow-lg shadow-green-100" : "bg-neutral-200 text-neutral-600")}
                  >
                    <Power size={18} /> {shop.is_open ? "OPEN" : "CLOSED"}
                  </button>
                </div>

                <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-neutral-100">
                  <p className="font-black">Shop location</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <input className={inp} placeholder="Latitude" value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" />
                    <input className={inp} placeholder="Longitude" value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={useMyLocation} className="flex items-center gap-1.5 rounded-xl bg-neutral-100 px-3 py-2 text-sm font-bold text-neutral-700"><MapPin size={16} /> Use my location</button>
                    <button onClick={saveLoc} className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white">Save location</button>
                  </div>
                </section>
              </div>

              <div className="min-w-0 space-y-4">
                <div className="flex gap-1 rounded-2xl bg-neutral-100 p-1">
                  {(["orders", "products"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setTab(t)}
                      className={"flex-1 rounded-xl px-4 py-2 text-sm font-bold capitalize transition " + (tab === t ? "bg-white text-violet-700 shadow-sm" : "text-neutral-500")}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                {tab === "orders" ? <OrdersPanel /> : <ProductManager onMsg={setMsg} />}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
