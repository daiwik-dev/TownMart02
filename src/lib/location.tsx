"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LocateFixed, MapPin, Plus, Search, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { bestFix } from "@/lib/geo";

export type Loc = { lat: number; lng: number; label: string };
export type StoreInfo = { store_id: string; eta: number };
export type Resolved = { info: StoreInfo | null; error: string };
type Addr = { id: string; label: string; full_address: string; lat: number; lng: number };
type AddrView = Addr & { state: "checking" | "ok" | "no" | "error" | "unknown"; eta: number };
type Hit = { id: number; title: string; sub: string; lat: number; lng: number };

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
  const router = useRouter();
  const { loc, info, setLoc } = useLocation();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [addrs, setAddrs] = useState<AddrView[] | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [detail, setDetail] = useState("");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [area, setArea] = useState<{ lat: number; lng: number; radius_m: number } | null>(null);

  useEffect(() => {
    supabase.rpc("get_delivery_area").then(({ data }) => {
      const r = Array.isArray(data) ? data[0] : data;
      if (r) setArea({ lat: Number(r.lat), lng: Number(r.lng), radius_m: Number(r.radius_m) });
    });
  }, []);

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

  useEffect(() => {
    const t = q.trim();
    if (t.length < 3 || !area) {
      setHits(null);
      setSearching(false);
      return;
    }
    const ctrl = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const dLat = area.radius_m / 111320;
        const dLng = area.radius_m / (111320 * Math.cos((area.lat * Math.PI) / 180));
        const vb = [area.lng - dLng, area.lat + dLat, area.lng + dLng, area.lat - dLat].join(",");
        const r = await fetch(
          "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&bounded=1&viewbox=" + vb + "&q=" + encodeURIComponent(t),
          { signal: ctrl.signal, headers: { Accept: "application/json" } }
        );
        const j = await r.json();
        setHits(
          (j as any[]).map((x) => {
            const parts = String(x.display_name ?? "").split(",").map((s) => s.trim());
            return {
              id: x.place_id,
              title: String(x.name || parts[0] || "Place"),
              sub: parts.slice(x.name ? 0 : 1, 4).join(", "),
              lat: parseFloat(x.lat),
              lng: parseFloat(x.lon),
            };
          })
        );
      } catch (e: any) {
        if (e?.name !== "AbortError") setHits([]);
      }
      setSearching(false);
    }, 700);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, area]);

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
      onClose();
      router.push("/location?lat=" + f.lat.toFixed(6) + "&lng=" + f.lng.toFixed(6) + "&acc=" + Math.round(f.acc));
    } catch (e: any) {
      setBusy("");
      setMsg(
        e?.code === 1
          ? "Location is blocked. Allow it in your browser settings, or search for your area above."
          : "We could not find your location. Search for your area above or choose on the map."
      );
    }
  }

  function pickHit(h: Hit) {
    onClose();
    router.push("/location?lat=" + h.lat.toFixed(6) + "&lng=" + h.lng.toFixed(6));
  }

  const mapHref = loc ? "/location?lat=" + loc.lat.toFixed(6) + "&lng=" + loc.lng.toFixed(6) : "/location";
  const searchingMode = q.trim().length >= 3;

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/45" onClick={onClose}>
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <p className="text-lg font-black">Select delivery location</p>
          <button onClick={onClose} aria-label="Close" className="p-1">
            <X size={20} className="text-neutral-500" />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2 rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 focus-within:border-violet-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-violet-100">
          <Search size={18} className="shrink-0 text-violet-600" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search for area, street name..."
            className="w-full bg-transparent text-sm outline-none"
            aria-label="Search for your area"
          />
          {q && (
            <button onClick={() => setQ("")} aria-label="Clear">
              <X size={16} className="text-neutral-400" />
            </button>
          )}
        </div>

        {searchingMode ? (
          <div className="mt-2">
            {searching && !hits && (
              <div className="space-y-2 py-2">
                <div className="h-12 rounded-xl tm-shimmer" />
                <div className="h-12 rounded-xl tm-shimmer" />
                <div className="h-12 rounded-xl tm-shimmer" />
              </div>
            )}
            {hits && hits.length === 0 && !searching && (
              <p className="py-8 text-center text-sm text-neutral-500">No places found nearby. Try a landmark, or choose on the map.</p>
            )}
            <div className="divide-y divide-neutral-100">
              {(hits ?? []).map((h) => (
                <button key={h.id} onClick={() => pickHit(h)} className="w-full flex gap-3 py-3 text-left">
                  <MapPin size={18} className="mt-0.5 shrink-0 text-neutral-400" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold truncate">{h.title}</span>
                    <span className="block text-xs text-neutral-500 line-clamp-2">{h.sub}</span>
                  </span>
                </button>
              ))}
            </div>
            <Link href={mapHref} onClick={onClose} className="mt-3 flex items-center gap-2 text-sm font-bold text-violet-700">
              <MapPin size={16} /> Can&apos;t find it? Choose on map
            </Link>
          </div>
        ) : (
          <>
            {loc && (
              <p className="mt-3 rounded-xl bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                Now: <b>{loc.label}</b>
                {info ? " \u00B7 Delivery in " + info.eta + " min" : " \u00B7 not deliverable"}
              </p>
            )}

            <div className="mt-3 divide-y divide-neutral-100 rounded-2xl border border-neutral-200">
              <button onClick={gps} disabled={!!busy} className="w-full flex items-center gap-3 px-4 py-3.5 text-left disabled:opacity-60">
                <LocateFixed size={20} className={"shrink-0 text-violet-600 " + (busy === "gps" ? "animate-pulse" : "")} />
                <span>
                  <span className="block text-sm font-bold text-violet-700">{busy === "gps" ? "Finding you..." : "Use current location"}</span>
                  <span className="block text-xs text-neutral-500">Using GPS</span>
                </span>
              </button>
              <Link href={mapHref} onClick={onClose} className="w-full flex items-center gap-3 px-4 py-3.5">
                <MapPin size={20} className="shrink-0 text-violet-600" />
                <span>
                  <span className="block text-sm font-bold">Choose on map</span>
                  <span className="block text-xs text-neutral-500">Pin your exact spot</span>
                </span>
              </Link>
            </div>

            {msg && (
              <div className="mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
                {msg}
                {detail && <p className="mt-1 text-[11px] text-red-500 break-words">{detail}</p>}
              </div>
            )}

            <p className="mt-5 mb-2 text-xs font-bold tracking-wide text-neutral-400">SAVED ADDRESSES</p>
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
                  <MapPin size={18} className="mt-0.5 shrink-0 text-violet-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{a.label}</span>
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
                <Plus size={16} /> Add a new address
              </Link>
            )}
          </>
        )}
      </div>
    </div>
  );
}
