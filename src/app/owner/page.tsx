"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Power, Trash2 } from "lucide-react";
import ShopHeader from "@/components/ShopHeader";
import OwnerTabs from "@/components/OwnerTabs";
import OrdersSwitch from "@/components/OrdersSwitch";
import ProductManager from "@/components/ProductManager";
import OrdersPanel from "@/components/OrdersPanel";
import FoodTypesManager from "@/components/FoodTypesManager";
import LabelsInput from "@/components/LabelsInput";
import { sdb, OWNER_SECTIONS, type FoodType } from "@/lib/shopdb";

type OShop = {
  id: string; name: string; section: string; is_open: boolean; lat: number | null; lng: number | null;
  manager_email: string | null; product_count: number; image_url: string | null; description: string | null;
  radius_m: number | null; food_type_id: string | null; labels: string[] | null; sort_order: number | null;
};
type Tab = "products" | "orders" | "settings";
type Form = {
  name: string; section: string; lat: string; lng: string; email: string; image: string; desc: string;
  radius: string; foodType: string; labels: string[]; sort: string; open: boolean;
};

const blank: Form = { name: "", section: "food", lat: "", lng: "", email: "", image: "", desc: "", radius: "4", foodType: "", labels: [], sort: "0", open: true };
const inp = "w-full rounded-xl bg-neutral-100 px-3 py-2.5 text-sm outline-none transition focus:bg-white focus:ring-2 focus:ring-violet-300";
const fromShop = (s: OShop): Form => ({
  name: s.name, section: s.section,
  lat: s.lat == null ? "" : String(s.lat), lng: s.lng == null ? "" : String(s.lng),
  email: s.manager_email ?? "", image: s.image_url ?? "", desc: s.description ?? "",
  radius: s.radius_m == null ? "4" : String(s.radius_m / 1000),
  foodType: s.food_type_id ?? "", labels: s.labels ?? [], sort: String(s.sort_order ?? 0), open: s.is_open,
});
const secName = (slug: string) => OWNER_SECTIONS.find((s) => s.slug === slug)?.title ?? slug;

export default function OwnerPage() {
  const [shops, setShops] = useState<OShop[]>([]);
  const [types, setTypes] = useState<FoodType[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "denied">("loading");
  const [msg, setMsg] = useState("");
  const [selId, setSelId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("products");
  const [f, setF] = useState<Form>(blank);
  const panel = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await sdb.rpc("owner_list_shops");
    if (error) { setStatus("denied"); return; }
    setShops((data ?? []) as OShop[]);
    setStatus("ok");
  }, []);

  const loadTypes = useCallback(async () => {
    const { data } = await sdb.from("food_types").select("id, name, emoji, sort_order").order("sort_order").order("name");
    setTypes((data ?? []) as FoodType[]);
  }, []);

  useEffect(() => { load(); loadTypes(); }, [load, loadTypes]);

  const sel = shops.find((s) => s.id === selId) ?? null;
  const typeName = (id: string | null) => types.find((t) => t.id === id)?.name ?? null;
  const scrollToPanel = () => setTimeout(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);

  const pick = (s: OShop) => { setSelId(s.id); setTab("products"); setF(fromShop(s)); setMsg(""); scrollToPanel(); };
  const addNew = () => { setSelId("new"); setTab("settings"); setF({ ...blank, foodType: types[0]?.id ?? "" }); setMsg(""); scrollToPanel(); };

  const saveShop = async () => {
    const la = Number(f.lat), lo = Number(f.lng);
    if (!f.name.trim() || !f.lat || !f.lng || Number.isNaN(la) || Number.isNaN(lo)) {
      setMsg("Enter a shop name, latitude and longitude");
      return;
    }
    const isNew = selId === "new";
    const { data, error } = await sdb.rpc("owner_save_shop", {
      p_name: f.name, p_section: f.section, p_lat: la, p_lng: lo, p_is_open: f.open,
      p_manager_email: f.email, p_id: isNew ? null : selId, p_image: f.image, p_description: f.desc,
      p_radius_m: Math.round(Number(f.radius || "4") * 1000),
    });
    if (error) { setMsg(error.message); return; }
    const id = (isNew ? data : selId) as string;
    const meta = await sdb.rpc("owner_set_shop_meta", {
      p_id: id,
      p_food_type: f.section === "food" && f.foodType ? f.foodType : null,
      p_labels: f.labels,
      p_sort: parseInt(f.sort || "0", 10) || 0,
    });
    if (meta.error) { setMsg(meta.error.message); return; }
    setMsg("Shop saved");
    await load();
    if (isNew) { setSelId(id); setTab("products"); }
  };

  const toggleOpen = async (s: OShop) => {
    const { error } = await sdb.rpc("owner_set_shop_open", { p_id: s.id, p_open: !s.is_open });
    if (error) { setMsg(error.message); return; }
    setMsg(s.name + (s.is_open ? " is now closed" : " is now open"));
    if (selId === s.id) setF((p) => ({ ...p, open: !s.is_open }));
    await load();
  };

  const deleteShop = async (s: OShop) => {
    if (!window.confirm('Delete "' + s.name + '" and all its products? This cannot be undone.')) return;
    const { error } = await sdb.rpc("owner_delete_shop", { p_id: s.id });
    if (error) { setMsg(error.message); return; }
    setMsg("Shop deleted");
    setSelId(null);
    await load();
  };

  const settingsForm = (
    <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-neutral-100">
      <p className="font-black">{selId === "new" ? "Add a shop" : "Shop settings"}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <input className={inp} placeholder="Shop name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <select className={inp} value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })}>
          {OWNER_SECTIONS.map((s) => <option key={s.slug} value={s.slug}>{s.title}</option>)}
        </select>

        {f.section === "food" && (
          <>
            <div>
              <p className="mb-1 text-xs font-bold text-neutral-500">Food type</p>
              <select className={inp} value={f.foodType} onChange={(e) => setF({ ...f, foodType: e.target.value })}>
                <option value="">No type</option>
                {types.map((t) => <option key={t.id} value={t.id}>{(t.emoji ? t.emoji + " " : "") + t.name}</option>)}
              </select>
            </div>
            <div>
              <p className="mb-1 text-xs font-bold text-neutral-500">Position (smaller shows first)</p>
              <input className={inp} inputMode="numeric" placeholder="0" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })} />
            </div>
          </>
        )}

        <input className={inp} placeholder="Latitude" inputMode="decimal" value={f.lat} onChange={(e) => setF({ ...f, lat: e.target.value })} />
        <input className={inp} placeholder="Longitude" inputMode="decimal" value={f.lng} onChange={(e) => setF({ ...f, lng: e.target.value })} />
        <input className={inp + " sm:col-span-2"} placeholder="Shopkeeper email (they must have signed up already)" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input className={inp + " sm:col-span-2"} placeholder="Shop image link (optional)" value={f.image} onChange={(e) => setF({ ...f, image: e.target.value })} />
        <input className={inp + " sm:col-span-2"} placeholder="Short description (optional)" value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} />
        <div className="sm:col-span-2">
          <p className="text-xs font-bold text-neutral-500">Delivery radius in km (only you can change this)</p>
          <input className={inp + " mt-1"} placeholder="e.g. 5" inputMode="decimal" value={f.radius} onChange={(e) => setF({ ...f, radius: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <p className="mb-1.5 text-xs font-bold text-neutral-500">Labels (shown to customers on the shop card)</p>
          <LabelsInput value={f.labels} onChange={(labels) => setF({ ...f, labels })} />
        </div>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={f.open} onChange={(e) => setF({ ...f, open: e.target.checked })} /> Open
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={saveShop} className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white">
          {selId === "new" ? "Add shop" : "Save changes"}
        </button>
        {sel && (
          <button onClick={() => deleteShop(sel)} className="flex items-center gap-1.5 rounded-xl bg-red-50 px-4 py-2.5 text-sm font-bold text-red-600">
            <Trash2 size={16} /> Delete shop
          </button>
        )}
      </div>
    </section>
  );

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <ShopHeader back="/" />
      <main className="mx-auto max-w-7xl px-3 pb-24 sm:px-4">
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-2xl font-black tracking-tight">Owner dashboard</p>
          {status === "ok" && (
            <button onClick={addNew} className="flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-200">
              <Plus size={16} /> Add shop
            </button>
          )}
        </div>

        <OwnerTabs />
        <OrdersSwitch />

        {status === "loading" && <div className="tm-shimmer mt-5 h-28 rounded-3xl" />}
        {status === "denied" && (
          <div className="mt-8 rounded-2xl bg-amber-50 px-4 py-5 text-center">
            <p className="font-bold text-amber-900">Owner access only</p>
            <p className="mt-1 text-xs text-amber-800">Sign in with the owner account to manage shops.</p>
          </div>
        )}

        {status === "ok" && (
          <>
            {msg && <div className="mt-4 rounded-xl bg-violet-50 px-4 py-3 text-sm font-medium text-violet-800">{msg}</div>}

            <div className="mt-5 grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
              <aside className="flex flex-col gap-3 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-1">
                <div className="order-last lg:order-first"><FoodTypesManager onChanged={() => { loadTypes(); load(); }} /></div>
                {shops.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => pick(s)}
                    className={"flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm transition " + (selId === s.id ? "ring-2 ring-violet-500" : "ring-1 ring-neutral-100 hover:-translate-y-0.5")}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-black">{s.name}</p>
                      <p className="truncate text-xs text-neutral-500">{secName(s.section)}{typeName(s.food_type_id) ? " \u00B7 " + typeName(s.food_type_id) : ""}</p>
                      <p className="truncate text-xs text-neutral-400">{s.manager_email ?? "No shopkeeper"} {"\u00B7"} {s.product_count} products</p>
                      {(s.labels ?? []).length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {(s.labels ?? []).map((l) => <span key={l} className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">{l}</span>)}
                        </div>
                      )}
                    </div>
                    <span className={"shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold " + (s.is_open ? "bg-green-50 text-green-700" : "bg-neutral-100 text-neutral-500")}>
                      {s.is_open ? "Open" : "Closed"}
                    </span>
                  </button>
                ))}
                {shops.length === 0 && <p className="py-6 text-center text-sm text-neutral-500">No shops yet. Add your first one.</p>}
              </aside>

              <section ref={panel} className="min-w-0 scroll-mt-20 space-y-4">
                {!sel && selId !== "new" && (
                  <p className="rounded-3xl bg-white py-16 text-center text-sm text-neutral-500 ring-1 ring-neutral-100">Select a shop to manage it.</p>
                )}

                {selId === "new" && settingsForm}

                {sel && (
                  <>
                    <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-neutral-100">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="truncate text-lg font-black">{sel.name}</p>
                        <p className="truncate text-xs text-neutral-500">{secName(sel.section)}{typeName(sel.food_type_id) ? " \u00B7 " + typeName(sel.food_type_id) : ""} {"\u00B7"} {sel.manager_email ?? "No shopkeeper"}</p>
                        {sel.lat != null && sel.lng != null && (
                          <p className="text-xs text-neutral-400">{sel.lat.toFixed(5)}, {sel.lng.toFixed(5)}</p>
                        )}
                      </div>
                      <button
                        onClick={() => toggleOpen(sel)}
                        className={"flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition " + (sel.is_open ? "bg-green-600 text-white shadow-lg shadow-green-100" : "bg-neutral-200 text-neutral-600")}
                      >
                        <Power size={18} /> {sel.is_open ? "OPEN" : "CLOSED"}
                      </button>
                    </div>

                    <div className="flex gap-1 overflow-x-auto rounded-2xl bg-neutral-100 p-1 [scrollbar-width:none]">
                      {(["products", "orders", "settings"] as Tab[]).map((t) => (
                        <button
                          key={t}
                          onClick={() => setTab(t)}
                          className={"flex-1 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold capitalize transition " + (tab === t ? "bg-white text-violet-700 shadow-sm" : "text-neutral-500")}
                        >
                          {t}
                        </button>
                      ))}
                    </div>

                    {tab === "products" && <ProductManager key={sel.id} storeId={sel.id} onMsg={setMsg} />}
                    {tab === "orders" && <OrdersPanel key={sel.id} storeId={sel.id} />}
                    {tab === "settings" && settingsForm}
                  </>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
