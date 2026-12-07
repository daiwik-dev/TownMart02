"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { R, inp, btn, Field, Switch } from "./ui"; import InlineLoader from "@/components/InlineLoader";

type S = {
  is_open: boolean; eta_minutes: number; delivery_radius_m: number; delivery_fee: number; free_delivery_above: number;
  free_km: number; per_km_fee: number; small_order_below: number; small_order_fee: number;
  night_enabled: boolean; night_start: number; night_end: number; night_fee: number;
  rush_enabled: boolean; rush_threshold: number; rush_fee: number; max_fee: number;
};
type Quote = {
  fee: number; base: number; distance: number; small_order: number; night: number; rush: number;
  free: boolean; capped: boolean;
};

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const hourLabel = (h: number) => (h % 12 === 0 ? 12 : h % 12) + (h < 12 ? " AM" : " PM");

function toForm(s: S) {
  return {
    is_open: s.is_open,
    eta: String(s.eta_minutes),
    radius: String(Number(s.delivery_radius_m) / 1000),
    base: String(Number(s.delivery_fee)),
    free_above: String(Number(s.free_delivery_above)),
    free_km: String(Number(s.free_km)),
    per_km: String(Number(s.per_km_fee)),
    small_below: String(Number(s.small_order_below)),
    small_fee: String(Number(s.small_order_fee)),
    night_on: s.night_enabled,
    night_start: String(s.night_start),
    night_end: String(s.night_end),
    night_fee: String(Number(s.night_fee)),
    rush_on: s.rush_enabled,
    rush_n: String(s.rush_threshold),
    rush_fee: String(Number(s.rush_fee)),
    max_fee: String(Number(s.max_fee)),
  };
}

const card = "rounded-xl border border-neutral-200 bg-white p-4 space-y-3";

export default function DeliveryTab() {
  const [saved, setSaved] = useState<S | null>(null);
  const [f, setF] = useState<ReturnType<typeof toForm> | null>(null);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const [amt, setAmt] = useState("150");
  const [km, setKm] = useState("1.5");
  const [simNight, setSimNight] = useState(false);
  const [simRush, setSimRush] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("store_settings").select("*").eq("id", 1).single();
    if (data) {
      setSaved(data as S);
      setF(toForm(data as S));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc("delivery_quote", {
        p_subtotal: Number(amt) || 0,
        p_km: km.trim() === "" ? null : Number(km),
        p_hour: simNight ? saved.night_start : null,
        p_pending: simRush ? saved.rush_threshold : null,
      });
      if (data) setQuote(data as Quote);
    }, 250);
    return () => clearTimeout(t);
  }, [amt, km, simNight, simRush, saved]);

  if (!f || !saved) return <InlineLoader />;

  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => (x ? ({ ...x, [k]: v } as typeof f) : x));
  const num = (k: keyof typeof f) => (
    <input className={inp} inputMode="decimal" value={f[k] as string} onChange={(e) => set(k, e.target.value)} />
  );

  async function save() {
    if (!f) return;
    setErr("");
    setOk("");
    const n = (v: string) => Number(v);
    const money = [f.base, f.free_above, f.free_km, f.per_km, f.small_below, f.small_fee, f.night_fee, f.rush_fee, f.max_fee];
    if (money.some((v) => v.trim() === "" || !(n(v) >= 0))) return setErr("Fees and amounts must be numbers, 0 or more.");
    if ([f.eta, f.rush_n].some((v) => !Number.isInteger(n(v)) || n(v) < 1))
      return setErr("Delivery time and busy-order count must be whole numbers, 1 or more.");
    const radius = n(f.radius);
    if (!(radius >= 0.5 && radius <= 50)) return setErr("Delivery range must be between 0.5 and 50 km.");

    setBusy(true);
    const { error } = await supabase
      .from("store_settings")
      .update({
        is_open: f.is_open,
        eta_minutes: n(f.eta),
        delivery_radius_m: Math.round(radius * 1000),
        delivery_fee: n(f.base),
        free_delivery_above: n(f.free_above),
        free_km: n(f.free_km),
        per_km_fee: n(f.per_km),
        small_order_below: n(f.small_below),
        small_order_fee: n(f.small_fee),
        night_enabled: f.night_on,
        night_start: n(f.night_start),
        night_end: n(f.night_end),
        night_fee: n(f.night_fee),
        rush_enabled: f.rush_on,
        rush_threshold: n(f.rush_n),
        rush_fee: n(f.rush_fee),
        max_fee: n(f.max_fee),
      })
      .eq("id", 1);
    setBusy(false);
    if (error) return setErr(error.message);
    setOk("Saved. The new rules apply to the next order.");
    load();
  }

  const maxWarn = Number(f.max_fee) > 0 && Number(f.base) > Number(f.max_fee);

  const lines: [string, number][] = quote
    ? [
        ["Base fee", quote.base],
        ["Distance charge", quote.distance],
        ["Small order fee", quote.small_order],
        ["Night charge", quote.night],
        ["Busy-time charge", quote.rush],
      ]
    : [];

  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-5 items-start">
      <div className="space-y-4">
        <section className={card}>
          <p className="text-sm font-bold">Store</p>
          <div className="flex items-center justify-between">
            <span className="text-sm">Accepting orders</span>
            <Switch on={f.is_open} onChange={(v) => set("is_open", v)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Typical delivery time (min)" hint="Shown before a customer has an address">{num("eta")}</Field>
            {/* radius is now set per dark store */}
          </div>
        </section>

        <section className={card}>
          <p className="text-sm font-bold">Base fee</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Base delivery fee">{num("base")}</Field>
            <Field label="Free delivery above" hint="Order total that waives all fees">{num("free_above")}</Field>
          </div>
        </section>

        <section className={card}>
          <p className="text-sm font-bold">Distance</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Free distance (km)">{num("free_km")}</Field>
            <Field label="Fee per extra km" hint="0 turns distance charges off">{num("per_km")}</Field>
          </div>
          <p className="text-[11px] text-neutral-400">Measured in a straight line from your shop to the customer&apos;s pin.</p>
        </section>

        <section className={card}>
          <p className="text-sm font-bold">Small orders</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="When the cart is below">{num("small_below")}</Field>
            <Field label="Add this fee" hint="0 turns it off">{num("small_fee")}</Field>
          </div>
          <p className="text-[11px] text-neutral-400">This only adds a fee. Customers can still order any amount.</p>
        </section>

        <section className={card}>
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold">Night charge</p>
            <Switch on={f.night_on} onChange={(v) => set("night_on", v)} />
          </div>
          {f.night_on && (
            <div className="grid grid-cols-3 gap-3">
              <Field label="From">
                <select className={inp} value={f.night_start} onChange={(e) => set("night_start", e.target.value)}>
                  {HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                </select>
              </Field>
              <Field label="Until">
                <select className={inp} value={f.night_end} onChange={(e) => set("night_end", e.target.value)}>
                  {HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                </select>
              </Field>
              <Field label="Extra fee">{num("night_fee")}</Field>
            </div>
          )}
        </section>

        <section className={card}>
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold">Busy-time charge</p>
            <Switch on={f.rush_on} onChange={(v) => set("rush_on", v)} />
          </div>
          {f.rush_on && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="When waiting orders reach" hint="Orders not yet sent out for delivery">{num("rush_n")}</Field>
              <Field label="Extra fee">{num("rush_fee")}</Field>
            </div>
          )}
        </section>

        <section className={card}>
          <p className="text-sm font-bold">Maximum fee</p>
          <Field label="Never charge more than" hint="0 means no limit">{num("max_fee")}</Field>
          {maxWarn && <p className="text-xs text-amber-700">The base fee is higher than the maximum, so the maximum will always apply.</p>}
        </section>

        {err && <p className="text-sm text-red-600">{err}</p>}
        {ok && <p className="text-sm text-green-700">{ok}</p>}
        <button className={btn + " w-full sm:w-auto"} onClick={save} disabled={busy}>
          {busy ? "Saving..." : "Save changes"}
        </button>
      </div>

      <aside className="lg:sticky lg:top-6 rounded-xl border border-neutral-200 bg-white p-4 space-y-3">
        <p className="text-sm font-bold">Try it out</p>
        <p className="text-[11px] text-neutral-400">Uses your saved rules, so you can test before customers see them.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cart total">
            <input className={inp} inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} />
          </Field>
          <Field label="Distance (km)">
            <input className={inp} inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={simNight} onChange={(e) => setSimNight(e.target.checked)} /> Pretend it is night</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={simRush} onChange={(e) => setSimRush(e.target.checked)} /> Pretend we are busy</label>

        {quote && (
          <div className="rounded-lg bg-neutral-50 p-3 text-sm space-y-1.5">
            {lines.filter(([, v]) => v > 0).map(([k, v]) => (
              <div key={k} className="flex justify-between text-neutral-600"><span>{k}</span><span>{R}{v}</span></div>
            ))}
            {quote.capped && <p className="text-xs text-amber-700">Reduced to the maximum fee.</p>}
            {quote.free && <p className="text-xs text-green-700">Free delivery unlocked.</p>}
            <div className="flex justify-between border-t border-neutral-200 pt-2 font-bold">
              <span>Customer pays</span>
              <span>{quote.fee === 0 ? "FREE" : R + quote.fee}</span>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}




