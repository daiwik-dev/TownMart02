"use client";
import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { inp, btn, btn2, Field, Switch, Modal } from "./ui";

type Store = {
  id: string; name: string; lat: number; lng: number; radius_m: number;
  prep_minutes: number; speed_kmph: number; delay_minutes: number; is_open: boolean;
};

const etaOf = (prep: number, delay: number, speed: number, km: number) => Math.ceil(prep + delay + (km / speed) * 60);

function StoreForm({ init, onClose, onSaved }: { init: Partial<Store>; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(init.name ?? "");
  const [lat, setLat] = useState(init.lat != null ? String(init.lat) : "");
  const [lng, setLng] = useState(init.lng != null ? String(init.lng) : "");
  const [paste, setPaste] = useState("");
  const [radius, setRadius] = useState(init.radius_m != null ? String(init.radius_m / 1000) : "3");
  const [prep, setPrep] = useState(String(init.prep_minutes ?? 5));
  const [speed, setSpeed] = useState(String(init.speed_kmph ?? 18));
  const [delay, setDelay] = useState(String(init.delay_minutes ?? 0));
  const [open, setOpen] = useState(init.is_open ?? true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const la = Number(lat);
  const lo = Number(lng);
  const latOk = lat.trim() !== "" && Number.isFinite(la);
  const lngOk = lng.trim() !== "" && Number.isFinite(lo);
  const inIndia = latOk && lngOk && la >= 6 && la <= 38 && lo >= 68 && lo <= 98;
  const swapped = latOk && lngOk && !inIndia && lo >= 6 && lo <= 38 && la >= 68 && la <= 98;
  const rk = Number(radius) || 0;
  const pr = Number(prep) || 0;
  const sp = Number(speed) || 18;
  const dl = Number(delay) || 0;

  function applyPaste(v: string) {
    setPaste(v);
    const n = v.split(/[\s,;]+/).filter(Boolean).map(Number);
    if (n.length === 2 && n.every((x) => Number.isFinite(x))) {
      setLat(String(n[0]));
      setLng(String(n[1]));
    }
  }

  async function save() {
    setErr("");
    if (!name.trim()) return setErr("Enter a store name.");
    if (!latOk || !lngOk) return setErr("Enter both the latitude and the longitude.");
    if (!inIndia) return setErr(swapped ? "Latitude and longitude look swapped. Tap Swap them." : "These coordinates are not inside India. Latitude is the smaller number (about 8 to 37), longitude the bigger one (about 68 to 97).");
    if (!(rk >= 0.5 && rk <= 50)) return setErr("Delivery radius must be between 0.5 and 50 km.");
    if (!(pr >= 0 && pr <= 120)) return setErr("Packing time must be between 0 and 120 minutes.");
    if (!(sp >= 5 && sp <= 60)) return setErr("Rider speed must be between 5 and 60 km/h.");
    if (!(dl >= 0 && dl <= 120)) return setErr("Extra delay must be between 0 and 120 minutes.");
    setBusy(true);
    const { error } = await supabase.rpc("admin_save_store", {
      p_id: init.id ?? null, p_name: name.trim(), p_lat: la, p_lng: lo,
      p_radius_m: Math.round(rk * 1000), p_prep: Math.round(pr), p_speed: sp, p_delay: Math.round(dl), p_open: open,
    });
    setBusy(false);
    if (error) setErr(error.message);
    else onSaved();
  }

  async function remove() {
    if (!init.id || !window.confirm("Delete this store and its stock list? Past orders keep their details.")) return;
    const { error } = await supabase.from("dark_stores").delete().eq("id", init.id);
    if (error) setErr(error.message);
    else onSaved();
  }

  return (
    <Modal title={init.id ? "Edit dark store" : "Add dark store"} onClose={onClose}>
      <div className="space-y-4">
        <Field label="Store name"><input className={inp} value={name} onChange={(e) => setName(e.target.value)} placeholder="Market Road store" /></Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Latitude" hint="Smaller number, like 14.817">
            <input className={inp} inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="14.817" />
          </Field>
          <Field label="Longitude" hint="Bigger number, like 76.217">
            <input className={inp} inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="76.217" />
          </Field>
        </div>
        {swapped && (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <span>These look swapped.</span>
            <button type="button" className="font-bold underline" onClick={() => { setLat(lng); setLng(lat); }}>Swap them</button>
          </div>
        )}
        <Field label="Or paste from Google Maps (optional)" hint="Right-click the spot in Google Maps, click the first line to copy it, and paste here. Both boxes fill in.">
          <input className={inp} value={paste} onChange={(e) => applyPaste(e.target.value)} placeholder="14.817, 76.217" />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Delivery radius (km)"><input className={inp} inputMode="decimal" value={radius} onChange={(e) => setRadius(e.target.value)} /></Field>
          <Field label="Packing time (min)"><input className={inp} inputMode="numeric" value={prep} onChange={(e) => setPrep(e.target.value)} /></Field>
          <Field label="Rider speed (km/h)" hint="Average, including turns and traffic"><input className={inp} inputMode="decimal" value={speed} onChange={(e) => setSpeed(e.target.value)} /></Field>
          <Field label="Extra delay now (min)" hint="Use when the store is busy"><input className={inp} inputMode="numeric" value={delay} onChange={(e) => setDelay(e.target.value)} /></Field>
        </div>

        <div className="rounded-xl bg-neutral-50 p-3 text-sm">
          <p className="text-xs text-neutral-500 mb-1.5">Customers will see</p>
          {[1, 2, 3, 5, 8].filter((k) => k <= rk).map((k) => (
            <div key={k} className="flex justify-between">
              <span className="text-neutral-600">{k} km away</span>
              <span className="font-semibold">about {etaOf(pr, dl, sp, k)} min</span>
            </div>
          ))}
          {rk < 1 && <p className="text-neutral-500">Increase the radius to see sample times.</p>}
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">Open for orders</span>
          <Switch on={open} onChange={setOpen} />
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex gap-2">
          <button className={btn + " flex-1"} onClick={save} disabled={busy}>{busy ? "Saving..." : "Save"}</button>
          {init.id && <button className={btn2 + " text-red-600"} onClick={remove}>Delete</button>}
        </div>
      </div>
    </Modal>
  );
}

function CopyStock({ store, others, onDone }: { store: Store; others: Store[]; onDone: () => void }) {
  const [from, setFrom] = useState(others[0]?.id ?? "");
  const [zero, setZero] = useState(true);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  if (others.length === 0) return null;

  async function go() {
    setMsg("");
    setBusy(true);
    const { data, error } = await supabase.rpc("admin_copy_store_stock", { p_from: from, p_to: store.id, p_zero: zero });
    setBusy(false);
    if (error) return setMsg(error.message);
    setMsg(Number(data) + " products added to this store.");
    onDone();
  }

  return (
    <div className="mt-3 rounded-lg bg-neutral-50 p-3 text-xs space-y-2">
      <p className="font-semibold text-neutral-700">Copy the product list from another store</p>
      <div className="flex flex-wrap items-center gap-2">
        <select className={inp + " !w-auto"} value={from} onChange={(e) => setFrom(e.target.value)}>
          {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={zero} onChange={(e) => setZero(e.target.checked)} /> start with 0 stock
        </label>
        <button className={btn2 + " !px-3 !py-1.5"} onClick={go} disabled={busy}>{busy ? "Copying..." : "Copy"}</button>
      </div>
      <p className="text-neutral-500">Only adds products this store does not have yet. Then set each product&apos;s stock in Catalog.</p>
      {msg && <p className="font-semibold text-green-700">{msg}</p>}
    </div>
  );
}

export default function DarkStoresTab() {
  const [rows, setRows] = useState<Store[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [edit, setEdit] = useState<Partial<Store> | null>(null);
  const [mode, setMode] = useState("sum");

  const load = useCallback(async () => {
    const { data } = await supabase.rpc("get_dark_stores");
    setRows(((data as any[]) ?? []).map((r) => ({ ...r, lat: Number(r.lat), lng: Number(r.lng), speed_kmph: Number(r.speed_kmph) })));
    const c = await supabase.rpc("admin_store_counts");
    const m: Record<string, number> = {};
    ((c.data as any[]) ?? []).forEach((x) => (m[x.store_id] = Number(x.n)));
    setCounts(m);
    const s = await supabase.from("store_settings").select("product_fee_mode").eq("id", 1).single();
    if (s.data) setMode((s.data as any).product_fee_mode ?? "sum");
  }, []);
  useEffect(() => { load(); }, [load]);

  async function bump(s: Store, d: number) {
    const v = d === 0 ? 0 : Math.max(0, Math.min(120, s.delay_minutes + d));
    await supabase.from("dark_stores").update({ delay_minutes: v }).eq("id", s.id);
    load();
  }
  async function toggle(s: Store, on: boolean) {
    await supabase.from("dark_stores").update({ is_open: on }).eq("id", s.id);
    load();
  }
  async function saveMode(v: string) {
    setMode(v);
    const { error } = await supabase.from("store_settings").update({ product_fee_mode: v }).eq("id", 1);
    if (error) window.alert(error.message);
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-neutral-200 bg-white p-4">
        <p className="text-sm font-bold">Product delivery charges</p>
        <p className="text-xs text-neutral-500 mt-1">
          Set a delivery charge on each product in Catalog. When an order has several products with charges, you decide how they combine.
        </p>
        <select className={inp + " mt-3 max-w-xs"} value={mode} onChange={(e) => saveMode(e.target.value)}>
          <option value="sum">Add all the product charges together</option>
          <option value="max">Use only the highest product charge</option>
        </select>
      </div>

      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-neutral-500 max-w-md">
          Each store has its own location, radius and stock. A customer is served by the nearest open store that covers their address, and only sees that store&apos;s products. Minutes = packing time + extra delay + distance &divide; rider speed.
        </p>
        <button className={btn + " flex items-center gap-1 shrink-0"} onClick={() => setEdit({})}><Plus size={15} /> Add store</button>
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white divide-y divide-neutral-100">
        {rows.length === 0 && <p className="p-8 text-center text-sm text-neutral-500">No dark stores yet. Add your first one.</p>}
        {rows.map((s) => (
          <div key={s.id} className={"p-4 " + (s.is_open ? "" : "opacity-60")}>
            <div className="flex items-start justify-between gap-3">
              <button onClick={() => setEdit(s)} className="text-left min-w-0">
                <p className="font-semibold truncate">{s.name}</p>
                <p className="text-xs text-neutral-500">
                  {s.radius_m / 1000} km radius &middot; {s.prep_minutes} min packing &middot; {s.speed_kmph} km/h riders
                </p>
                <p className="text-xs text-neutral-400">
                  Lat {s.lat.toFixed(5)} &middot; Lng {s.lng.toFixed(5)} &middot; {counts[s.id] ?? 0} products
                </p>
              </button>
              <div className="flex items-center gap-2 shrink-0">
                <span className={"text-xs font-semibold " + (s.is_open ? "text-green-700" : "text-neutral-400")}>{s.is_open ? "Open" : "Closed"}</span>
                <Switch on={s.is_open} onChange={(v) => toggle(s, v)} />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-neutral-500">Busy? Extra delay: <b className="text-neutral-900">{s.delay_minutes} min</b></span>
              <button onClick={() => bump(s, 5)} className={btn2 + " !px-3 !py-1"}>+5 min</button>
              <button onClick={() => bump(s, 10)} className={btn2 + " !px-3 !py-1"}>+10 min</button>
              {s.delay_minutes > 0 && <button onClick={() => bump(s, 0)} className="underline">Reset</button>}
            </div>
            <CopyStock store={s} others={rows.filter((o) => o.id !== s.id)} onDone={load} />
          </div>
        ))}
      </div>

      {edit && <StoreForm key={edit.id ?? "new"} init={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}
