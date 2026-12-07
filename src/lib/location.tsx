"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { LocateFixed, MapPin, Plus, X } from "lucide-react";
import { supabase } from "@/lib/supabase";

export type Loc = { lat: number; lng: number; label: string };
export type StoreInfo = { store_id: string; store_name: string; km: number; eta: number };
type Addr = { id: string; label: string; full_address: string; lat: number; lng: number };

type Ctx = {
  loc: Loc | null;
  info: StoreInfo | null;
  storeId: string | null;
  settled: boolean;
  setLoc: (l: Loc | null) => Promise<StoreInfo | null>;
  openPicker: () => void;
  refresh: () => void;
};

const LocCtx = createContext<Ctx | null>(null);
const KEY = "townmart-loc";

async function resolveStore(l: Loc): Promise<StoreInfo | null> {
  try {
    const { data } = await supabase.rpc("store_at", { p_lat: l.lat, p_lng: l.lng });
    const r = Array.isArray(data) ? data[0] : data;
    return r ? { store_id: r.store_id, store_name: r.store_name, km: Number(r.km), eta: Number(r.eta) } : null;
  } catch {
    return null;
  }
}

async function defaultAddress(): Promise<Loc | null> {
  try {
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) return null;
    const { data } = await supabase.rpc("my_addresses");
    const a = ((data as any[]) ?? [])[0];
    return a ? { lat: Number(a.lat), lng: Number(a.lng), label: a.label } : null;
  } catch {
    return null;
  }
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const [loc, setLocState] = useState<Loc | null>(null);
  const [info, setInfo] = useState<StoreInfo | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const cur = useRef<Loc | null>(null);

  const apply = useCallback(async (l: Loc | null, persist: boolean) => {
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
      setBusy(false);
      return null;
    }
    setBusy(true);
    const i = await resolveStore(l);
    if (cur.current === l) {
      setInfo(i);
      setBusy(false);
    }
    return i;
  }, []);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        let saved: Loc | null = null;
        try {
          const raw = localStorage.getItem(KEY);
          if (raw) {
            const j = JSON.parse(raw);
            if (typeof j.lat === "number" && typeof j.lng === "number") {
              saved = { lat: j.lat, lng: j.lng, label: String(j.label ?? "Saved location") };
            }
          }
        } catch {}
        if (!saved) saved = await defaultAddress();
        if (live) await apply(saved, false);
      } finally {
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
      sub.subscription.unsubscribe();
    };
  }, [apply]);

  const value = useMemo<Ctx>(
    () => ({
      loc,
      info,
      storeId: info?.store_id ?? null,
      settled: ready && !busy,
      setLoc: (l) => apply(l, true),
      openPicker: () => setOpen(true),
      refresh: () => {
        const l = cur.current;
        if (l) resolveStore(l).then((i) => cur.current === l && setInfo(i));
      },
    }),
    [loc, info, ready, busy, apply]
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
  const [authed, setAuthed] = useState(false);
  const [addrs, setAddrs] = useState<Addr[] | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setAuthed(!!data.session);
      if (!data.session) return setAddrs([]);
      supabase.rpc("my_addresses").then(({ data: d }) =>
        setAddrs(((d as any[]) ?? []).map((a) => ({ ...a, lat: Number(a.lat), lng: Number(a.lng) })))
      );
    });
  }, []);

  async function choose(l: Loc, key: string) {
    setMsg("");
    setBusy(key);
    const i = await setLoc(l);
    setBusy("");
    if (i) onClose();
    else setMsg("Sorry, we do not deliver to this spot yet. Please try another location.");
  }

  function gps() {
    setMsg("");
    if (!navigator.geolocation) return setMsg("This device cannot share its location.");
    setBusy("gps");
    navigator.geolocation.getCurrentPosition(
      (g) => choose({ lat: g.coords.latitude, lng: g.coords.longitude, label: "Current location" }, "gps"),
      (e) => {
        setBusy("");
        setMsg(
          e.code === 1
            ? "Location is blocked. Allow it in your browser settings, or choose a saved address."
            : "Could not find your location. Try again or choose a saved address."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 max-h-[88vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-lg font-black">Choose your location</h3>
          <button onClick={onClose} aria-label="Close"><X size={18} className="text-neutral-500" /></button>
        </div>
        <p className="text-sm text-neutral-500 mb-4">We show what is available from your nearest store, with the delivery time.</p>

        {loc && (
          <p className="mb-3 rounded-xl bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
            Now: <b>{loc.label}</b>
            {info ? " \u00B7 " + info.eta + " min from " + info.store_name : " \u00B7 not deliverable"}
          </p>
        )}

        <button
          onClick={gps}
          disabled={!!busy}
          className="w-full flex items-center gap-3 rounded-2xl border-2 border-violet-200 bg-violet-50 px-4 py-3 text-left font-bold text-violet-800 disabled:opacity-60"
        >
          <LocateFixed size={18} className={busy === "gps" ? "animate-pulse" : ""} />
          {busy === "gps" ? "Finding you..." : "Use my current location"}
        </button>

        <p className="mt-5 mb-2 text-xs font-bold text-neutral-500">SAVED ADDRESSES</p>
        {addrs === null && <p className="text-sm text-neutral-500">Loading...</p>}
        {authed && addrs && addrs.length === 0 && <p className="text-sm text-neutral-500">No saved addresses yet.</p>}
        {!authed && addrs && (
          <p className="text-sm text-neutral-500">
            <Link href="/login" className="font-bold text-violet-700 underline" onClick={onClose}>Log in</Link> to use your saved addresses.
          </p>
        )}
        <div className="space-y-2">
          {(addrs ?? []).map((a) => (
            <button
              key={a.id}
              onClick={() => choose({ lat: a.lat, lng: a.lng, label: a.label }, a.id)}
              disabled={!!busy}
              className="w-full flex gap-3 rounded-2xl border border-neutral-200 px-4 py-3 text-left hover:border-violet-300 disabled:opacity-60"
            >
              <MapPin size={18} className="text-violet-600 mt-0.5 shrink-0" />
              <span className="min-w-0">
                <span className="block font-bold text-sm">{a.label}</span>
                <span className="block text-xs text-neutral-500 line-clamp-2">{a.full_address}</span>
              </span>
            </button>
          ))}
        </div>

        {authed && (
          <Link href="/address?next=/" onClick={onClose} className="mt-3 flex items-center gap-2 text-sm font-bold text-violet-700">
            <Plus size={16} /> Add a new address on the map
          </Link>
        )}
        {msg && <p className="mt-3 text-sm text-red-600">{msg}</p>}
      </div>
    </div>
  );
}
