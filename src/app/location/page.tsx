"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, LocateFixed, Search, Layers, MapPin, Zap } from "lucide-react";
import { useLocation } from "@/lib/location";
import { bestFix } from "@/lib/geo";

const MapPicker = dynamic(() => import("@/components/MapPicker"), {
  ssr: false,
  loading: () => <div className="h-full w-full tm-shimmer" />,
});

type Pos = { lat: number; lng: number; inside: boolean; eta?: number; checking?: boolean };
type Fly = { lat: number; lng: number; zoom?: number; t: number };
type Me = { lat: number; lng: number; acc: number; t: number; fly?: boolean };
type Place = { title: string; sub: string };

function Inner() {
  const router = useRouter();
  const sp = useSearchParams();
  const { setLoc, openPicker } = useLocation();

  const la = Number(sp.get("lat"));
  const lo = Number(sp.get("lng"));
  const ac = Number(sp.get("acc"));
  const hasStart = !!sp.get("lat") && !!sp.get("lng") && Number.isFinite(la) && Number.isFinite(lo);
  const start = useMemo(() => (hasStart ? { lat: la, lng: lo, zoom: 17 } : null), [hasStart, la, lo]);
  const urlMe = useMemo<Me | null>(
    () => (hasStart && Number.isFinite(ac) && ac > 0 ? { lat: la, lng: lo, acc: ac, t: 0, fly: false } : null),
    [hasStart, la, lo, ac]
  );

  const [pos, setPos] = useState<Pos | null>(null);
  const [fly, setFly] = useState<Fly | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [sat, setSat] = useState(true);
  const [place, setPlace] = useState<Place | null>(null);
  const [placeLoading, setPlaceLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pos || pos.checking) return;
    const ctrl = new AbortController();
    setPlaceLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await fetch(
          "https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=" + pos.lat + "&lon=" + pos.lng,
          { signal: ctrl.signal, headers: { Accept: "application/json" } }
        );
        const j = await r.json();
        const a = j.address ?? {};
        const parts = String(j.display_name ?? "").split(",").map((s: string) => s.trim()).filter(Boolean);
        const title = j.name || a.road || a.neighbourhood || a.suburb || a.village || a.town || a.city || parts[0] || "Selected location";
        setPlace({ title: String(title), sub: parts.slice(1, 4).join(", ") });
        setPlaceLoading(false);
      } catch (e: any) {
        if (e?.name !== "AbortError") {
          setPlace({ title: "Selected location", sub: "" });
          setPlaceLoading(false);
        }
      }
    }, 500);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [pos?.lat, pos?.lng, pos?.checking]);

  async function locate() {
    setMsg("");
    setLocating(true);
    try {
      const f = await bestFix({
        maxMs: 10000,
        goodAcc: 30,
        onUpdate: (x) => setMe({ lat: x.lat, lng: x.lng, acc: Math.round(x.acc), t: Date.now(), fly: false }),
      });
      setMe({ lat: f.lat, lng: f.lng, acc: Math.round(f.acc), t: Date.now(), fly: true });
      if (f.acc > 100) setMsg("Your device is only accurate to about " + Math.round(f.acc) + " m. Zoom in and move the pin onto your door.");
    } catch (e: any) {
      setMsg(e?.code === 1 ? "Location is blocked. Allow it in your browser settings, or search for your area." : "We could not find your location. Search for your area or move the map.");
    }
    setLocating(false);
  }

  const ok = !!pos && !pos.checking && pos.inside;
  const bad = !!pos && !pos.checking && !pos.inside;

  async function confirm() {
    if (!pos || !ok) return;
    setBusy(true);
    const r = await setLoc({ lat: pos.lat, lng: pos.lng, label: place?.title || "Selected location" });
    setBusy(false);
    if (!r.info) {
      setMsg("We could not confirm delivery for this spot. Please try again.");
      return;
    }
    const next = sp.get("next");
    router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
  }

  return (
    <div className="fixed inset-0 bg-neutral-100">
      <div className="absolute inset-0">
        <MapPicker start={start} onChange={setPos} flyTo={fly} me={me ?? urlMe} satellite={sat} />
      </div>

      <div className="absolute top-0 inset-x-0 z-20 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="mx-auto flex max-w-xl items-center gap-2">
          <Link href="/" aria-label="Back" className="w-10 h-10 shrink-0 rounded-full bg-white shadow-lg flex items-center justify-center">
            <ArrowLeft size={18} />
          </Link>
          <button onClick={openPicker} className="flex-1 min-w-0 flex items-center gap-2 rounded-full bg-white shadow-lg px-4 py-2.5 text-left">
            <Search size={16} className="shrink-0 text-violet-600" />
            <span className="truncate text-sm text-neutral-500">Search for area, street name...</span>
          </button>
        </div>
      </div>

      {pos && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-20" style={{ transform: "translate(-50%, -112px)" }}>
          <div className={"rounded-xl px-3 py-2 text-center shadow-lg text-white " + (ok ? "bg-neutral-900" : bad ? "bg-red-600" : "bg-neutral-700")}>
            <p className="whitespace-nowrap text-xs font-extrabold">
              {pos.checking ? "Checking..." : ok ? "Delivery in " + (pos.eta ?? "-") + " min" : "We do not deliver here yet"}
            </p>
            <p className="whitespace-nowrap text-[10px] opacity-80">Move the map to change location</p>
          </div>
        </div>
      )}

      <div className="absolute bottom-0 inset-x-0 z-20 flex flex-col items-center gap-3 sm:pb-6">
        <div className="flex w-full justify-between gap-2 px-3 sm:w-[440px]">
          <button
            onClick={locate}
            disabled={locating}
            className="flex items-center gap-2 rounded-full bg-white shadow-lg px-4 py-2.5 text-sm font-bold disabled:opacity-60"
          >
            <LocateFixed size={16} className={"text-blue-600 " + (locating ? "animate-pulse" : "")} />
            {locating ? "Finding you..." : "My location"}
          </button>
          <button onClick={() => setSat((s) => !s)} className="flex items-center gap-2 rounded-full bg-white shadow-lg px-4 py-2.5 text-sm font-bold">
            <Layers size={16} className="text-violet-600" />
            {sat ? "Map" : "Satellite"}
          </button>
        </div>

        <div className="w-full sm:w-[440px] rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <p className="text-[11px] font-bold tracking-wide text-neutral-400">DELIVERING YOUR ORDER TO</p>
          <div className="mt-2 flex items-start gap-3">
            <MapPin size={22} className="mt-0.5 shrink-0 text-violet-600" />
            <div className="min-w-0 flex-1">
              {placeLoading || !place ? (
                <div className="space-y-2 pt-1">
                  <div className="h-4 w-40 rounded-full tm-shimmer" />
                  <div className="h-3 w-56 rounded-full tm-shimmer" />
                </div>
              ) : (
                <>
                  <p className="truncate text-base font-black leading-tight">{place.title}</p>
                  {place.sub && <p className="mt-0.5 line-clamp-2 text-xs text-neutral-500">{place.sub}</p>}
                </>
              )}
            </div>
            <button onClick={openPicker} className="shrink-0 rounded-lg border border-violet-200 px-3 py-1.5 text-xs font-bold text-violet-700">
              Change
            </button>
          </div>

          {msg && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-800">{msg}</p>}

          <div className="mt-3">
            {!pos || pos.checking ? (
              <p className="rounded-xl bg-neutral-100 px-3 py-2 text-sm font-semibold text-neutral-500">Checking this spot...</p>
            ) : ok ? (
              <p className="flex items-center gap-1.5 rounded-xl bg-green-50 px-3 py-2 text-sm font-bold text-green-700">
                <Zap size={15} fill="currentColor" /> Delivery in {pos.eta ?? "-"} min
              </p>
            ) : (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-bold text-red-600">
                We do not deliver here yet. Move the pin inside the purple area.
              </p>
            )}
          </div>

          <button
            onClick={confirm}
            disabled={!ok || busy}
            className="mt-3 w-full rounded-xl bg-violet-600 py-3.5 font-bold text-white shadow-lg shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-40 disabled:shadow-none"
          >
            {busy ? "Saving..." : "Confirm location"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function LocationPage() {
  return (
    <Suspense fallback={<div className="fixed inset-0 tm-shimmer" />}>
      <Inner />
    </Suspense>
  );
}
