"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { LocateFixed, MapPin, Plus, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { bestFix } from "@/lib/geo";

export type Loc = { lat: number; lng: number; label: string };
export type StoreInfo = { store_id: string; eta: number };
export type Resolved = { info: StoreInfo | null; error: string };
type Addr = { id: string; label: string; full_address: string; lat: number; lng: number };
type AddrView = Addr & { state: "checking" | "ok" | "no" | "error" | "unknown"; eta: number };

type Ctx = {
  loc: Loc | null;
  info: StoreInfo | null;
  storeId: string | null;
  settled: boolean;
  error: string;
  setLoc: (l: Loc | null) => Promise<Resolved>;
  retry: () => void;
  openPicker: () => void;
};

const LocCtx = createContext<Ctx | null>(null);
const KEY = "townmart-loc";

function withTimeout<T>(p: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

export async function resolveSpot(lat: number, lng: number): Promise<Resolved> {
  try {
    const { data, error } = await withTimeout(supabase.rpc("resolve_location", { p_lat: lat, p_lng: lng }), 8000);
    if (error) return { info: null, error: error.message };
    const r = Array.isArray(data) ? data[0] : data;
    return { info: r ? { store_id: r.store_id, eta: Number(r.eta) } : null, error: "" };
  } catch (e: any) {
    return { info: null, error: e?.message === "timeout" ? "The connection is slow. Please try again." : "Could not check this spot." };
  }
}

export async function savedAddresses(): Promise<Addr[]> {
  const { data, error } = await supabase
    .from("addresses")
    .select("id, label, full_address, is_default, lat, lng")
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data as any[]) ?? [])
    .filter((a) => a.lat != null && a.lng != null)
    .map((a) => ({ id: a.id, label: a.label, full_address: a.full_address, lat: Number(a.lat), lng: Number(a.lng) }));
}

function readSaved(): Loc | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const j = JSON.parse(raw);
    if (typeof j.lat === "number" && typeof j.lng === "number") {
      return { lat: j.lat, lng: j.lng, label: String(j.label ?? "Saved location") };
    }
  } catch {}
  return null;
}

async function defaultAddress(): Promise<Loc | null> {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return null;
    const a = (await savedAddresses())[0];
    return a ? { lat: a.lat, lng: a.lng, label: a.label } : null;
  } catch {
    return null;
  }
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const [loc, setLocState] = useState<Loc | null>(null);
  const [info, setInfo] = useState<StoreInfo | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const cur = useRef<Loc | null>(null);

  const applyRef = useRef(async (l: Loc | null, persist: boolean): Promise<Resolved> => {
    cur.current = l;
    setLocState(l);
    if (persist) {
      try {
        if (l) localStorage.setItem(KEY, JSON.stringify(l));
        else localStorage.removeItem(KEY);
      } catch {}
    }
    if (!l) {
      setInfo(null);
      setError("");
      setBusy(false);
      return { info: null, error: "" };
    }
    setBusy(true);
    const r = await resolveSpot(l.lat, l.lng);
    if (cur.current === l) {
      setInfo(r.info);
      setError(r.error);
      setBusy(false);
    }
    return r;
  });

  useEffect(() => {
    let live = true;
    const apply = applyRef.current;
    const safety = setTimeout(() => live && setReady(true), 7000);
    (async () => {
      try {
        const saved = readSaved() ?? (await defaultAddress());
        if (live) await apply(saved, false);
      } finally {
        clearTimeout(safety);
        if (live) setReady(true);
      }
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (!session || cur.current) return;
      setTimeout(() => {
        defaultAddress().then((l) => {
          if (l && !cur.current) apply(l, false);
        });
      }, 0);
    });
    return () => {
      live = false;
      clearTimeout(safety);
      sub.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      loc,
      info,
      storeId: info?.store_id ?? null,
      settled: ready && !busy,
      error,
      setLoc: (l) => applyRef.current(l, true),
      retry: () => {
        const l = cur.current;
        if (l) void applyRef.current(l, false);
      },
      openPicker: () => setOpen(true),
    }),
    [loc, info, error, ready, busy]
  );

  return (
    <LocCtx.Provider value={value}>
      {children}
      {open && <Picker onClose={() => setOpen(false)} />}
    </LocCtx.Provider>
  );
}

export function useLocation() {
  const ctx = useContext(LocCtx);
  if (!ctx) throw new Error("useLocation must be used inside LocationProvider");
  return ctx;
}

function Picker({ onClose }: { onClose: () => void }) {
  const { loc, info, setLoc } = useLocation();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [addrs, setAddrs] = useState<AddrView[] | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [detail, setDetail] = useState("");

  useEffect(() => {
    let live = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!live) return;
      setAuthed(!!data.session);
      if (!data.session) {
        setAddrs([]);
        return;
      }
      try {
        const list = await savedAddresses();
        if (!live) return;
        setAddrs(list.map((a) => ({ ...a, state: "checking" as const, eta: 0 })));
        const head = list.slice(0, 10);
        const checked = await Promise.all(head.map((a) => resolveSpot(a.lat, a.lng)));
        if (!live) return;
        setAddrs(
          list.map((a, i) =>
            i < head.length
              ? { ...a, state: checked[i].info ? ("ok" as const) : checked[i].error ? ("error" as const) : ("no" as const), eta: checked[i].info?.eta ?? 0 }
              : { ...a, state: "unknown" as const, eta: 0 }
          )
        );
      } catch (e: any) {
        if (!live) return;
        setLoadErr(e?.message ?? "Could not load your addresses.");
        setAddrs([]);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  async function pickSaved(a: AddrView) {
    setMsg("");
    setDetail("");
    setBusy(a.id);
    const r = await setLoc({ lat: a.lat, lng: a.lng, label: a.label });
    setBusy("");
    if (r.info) onClose();
    else {
      setMsg(r.error ? "We could not check this address right now. Please try again." : "We do not deliver to this address yet.");
      setDetail(r.error);
    }
  }

  async function gps() {
    setMsg("");
    setDetail("");
    setBusy("gps");
    try {
      const f = await bestFix({ maxMs: 9000, goodAcc: 40 });
      const r = await resolveSpot(f.lat, f.lng);
      if (r.info) {
        await setLoc({ lat: f.lat, lng: f.lng, label: "Current location" });
        setBusy("");
        onClose();
        return;
      }
      setBusy("");
      if (r.error) {
        setMsg("We could not check your spot right now. Please try again.");
        setDetail(r.error);
      } else {
        setMsg(
          "We do not deliver to the spot your device reported" +
            (f.acc > 150 ? " (it is only accurate to about " + Math.round(f.acc) + " m, so it may be off)" : "") +
            ". You can pin your exact spot on the map instead."
        );
      }
    } catch (e: any) {
      setBusy("");
      setMsg(
        e?.code === 1
          ? "Location is blocked. Allow it in your browser settings, or pin your spot on the map."
          : "We could not find your location. Pin your spot on the map instead."
      );
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-lg font-black">Choose your location</h3>
          <button onClick={onClose} aria-label="Close" className="p-1">
            <X size={20} className="text-neutral-500" />
          </button>
        </div>
        <p className="text-sm text-neutral-500 mb-4">We show what is available near you and how fast we can deliver.</p>

        {loc && (
          <p className="mb-3 rounded-xl bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
            Now: <b>{loc.label}</b>
            {info ? " \u00B7 Delivery in " + info.eta + " min" : " \u00B7 not deliverable"}
          </p>
        )}

        <button
          onClick={gps}
          disabled={!!busy}
          className="w-full flex items-center gap-3 rounded-2xl border-2 border-violet-200 bg-violet-50 px-4 py-3.5 text-left font-bold text-violet-800 disabled:opacity-60"
        >
          <LocateFixed size={20} className={busy === "gps" ? "animate-pulse" : ""} />
          {busy === "gps" ? "Finding you..." : "Use my current location"}
        </button>

        <Link
          href="/location"
          onClick={onClose}
          className="mt-2.5 w-full flex items-center gap-3 rounded-2xl border border-neutral-200 px-4 py-3.5 font-bold text-neutral-800 hover:border-violet-300"
        >
          <MapPin size={20} className="text-violet-600" />
          Choose on map
        </Link>

        {msg && (
          <div className="mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
            {msg}
            {detail && <p className="mt-1 text-[11px] text-red-500 break-words">{detail}</p>}
          </div>
        )}

        <p className="mt-5 mb-2 text-xs font-bold text-neutral-500">SAVED ADDRESSES</p>
        {addrs === null && (
          <div className="space-y-2">
            <div className="h-14 rounded-2xl tm-shimmer" />
            <div className="h-14 rounded-2xl tm-shimmer" />
          </div>
        )}
        {authed === false && (
          <p className="text-sm text-neutral-500">
            <Link href="/login" onClick={onClose} className="font-bold text-violet-700 underline">Log in</Link> to use your saved addresses.
          </p>
        )}
        {authed && loadErr && <p className="text-sm text-red-600">Could not load your addresses: {loadErr}</p>}
        {authed && !loadErr && addrs && addrs.length === 0 && <p className="text-sm text-neutral-500">No saved addresses yet.</p>}
        <div className="space-y-2">
          {(addrs ?? []).map((a) => (
            <button
              key={a.id}
              onClick={() => pickSaved(a)}
              disabled={!!busy || a.state === "no"}
              className={"w-full flex gap-3 rounded-2xl border border-neutral-200 px-4 py-3 text-left disabled:opacity-60 " + (a.state === "no" ? "" : "hover:border-violet-300")}
            >
              <MapPin size={18} className="text-violet-600 mt-0.5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-sm">{a.label}</span>
                <span className="block text-xs text-neutral-500 line-clamp-2">{a.full_address}</span>
              </span>
              <span className="shrink-0 self-center text-[11px] font-bold">
                {a.state === "ok" && <span className="text-green-700">{a.eta} min</span>}
                {a.state === "no" && <span className="text-red-600">Not deliverable</span>}
                {a.state === "checking" && <span className="text-neutral-400">Checking...</span>}
              </span>
            </button>
          ))}
        </div>

        {authed && (
          <Link href="/address?next=/" onClick={onClose} className="mt-3 flex items-center gap-2 text-sm font-bold text-violet-700">
            <Plus size={16} /> Add a new address on the map
          </Link>
        )}
      </div>
    </div>
  );
}
