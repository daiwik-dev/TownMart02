"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LocateFixed, Search, Check, Layers, X, MapPin } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useLocation } from "@/lib/location";
import { bestFix } from "@/lib/geo";

const MapPicker = dynamic(() => import("@/components/MapPicker"), {
  ssr: false,
  loading: () => <div className="h-full w-full tm-shimmer" />,
});

type Area = { lat: number; lng: number; radius_m: number };
type Pos = { lat: number; lng: number; inside: boolean; eta?: number; checking?: boolean };
type Fly = { lat: number; lng: number; zoom?: number; t: number };
type Me = { lat: number; lng: number; acc: number; t: number; fly?: boolean };
type Hit = { id: number; name: string; lat: number; lng: number };

async function shortName(lat: number, lng: number) {
  try {
    const r = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&lat=" + lat + "&lon=" + lng, {
      headers: { Accept: "application/json" },
    });
    const j = await r.json();
    if (j.display_name) return String(j.display_name).split(",").slice(0, 2).join(",").trim();
  } catch {}
  return "Selected location";
}

export default function LocationPage() {
  const router = useRouter();
  const { setLoc } = useLocation();
  const [area, setArea] = useState<Area | null>(null);
  const [pos, setPos] = useState<Pos | null>(null);
  const [fly, setFly] = useState<Fly | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [sat, setSat] = useState(true);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.rpc("get_delivery_area").then(({ data, error }) => {
      if (error) setMsg("Could not load the map area: " + error.message);
      else if (data && data[0]) setArea(data[0] as Area);
    });
  }, []);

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
      setMsg(e?.code === 1 ? "Location is blocked. Allow it in your browser settings, or search above." : "We could not find your location. Search above or move the map.");
    }
    setLocating(false);
  }

  async function search() {
    if (!area || query.trim().length < 3) return;
    setSearching(true);
    setHits([]);
    setMsg("");
    const dLat = area.radius_m / 111320;
    const dLng = area.radius_m / (111320 * Math.cos((area.lat * Math.PI) / 180));
    const vb = [area.lng - dLng, area.lat + dLat, area.lng + dLng, area.lat - dLat].join(",");
    try {
      const r = await fetch(
        "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&bounded=1&viewbox=" + vb + "&q=" + encodeURIComponent(query.trim()),
        { headers: { Accept: "application/json" } }
      );
      const j = await r.json();
      const list: Hit[] = j.map((x: any) => ({ id: x.place_id, name: x.display_name, lat: parseFloat(x.lat), lng: parseFloat(x.lon) }));
      setHits(list);
      if (list.length === 0) setMsg("No match nearby. Try a landmark or move the map.");
    } catch {
      setMsg("Search failed. Check your internet and try again.");
    }
    setSearching(false);
  }

  async function confirm() {
    if (!pos || pos.checking || !pos.inside) return;
    setBusy(true);
    const label = await shortName(pos.lat, pos.lng);
    const r = await setLoc({ lat: pos.lat, lng: pos.lng, label });
    setBusy(false);
    if (!r.info) {
      setMsg("We could not confirm delivery for this spot. Please try again.");
      return;
    }
    const next = new URLSearchParams(window.location.search).get("next");
    router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
  }

  const ok = !!pos && !pos.checking && pos.inside;
  const bad = !!pos && !pos.checking && !pos.inside;

  return (
    <div className="h-[100dvh] flex flex-col bg-[#fafaf7]">
      <header className="shrink-0 flex items-center gap-3 px-3 py-3 bg-white border-b border-neutral-100">
        <Link href="/" aria-label="Back" className="w-9 h-9 rounded-full bg-neutral-100 flex items-center justify-center">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="text-base sm:text-lg font-black">Choose delivery location</h1>
      </header>

      <div className="relative flex-1 min-h-0">
        <div className="absolute inset-0">
          {area ? (
            <MapPicker lat={area.lat} lng={area.lng} radiusM={area.radius_m} onChange={setPos} flyTo={fly} me={me} satellite={sat} />
          ) : (
            <div className="h-full w-full tm-shimmer" />
          )}
        </div>

        <div className="absolute top-3 inset-x-3 z-20">
          <div className="flex items-center gap-2 bg-white rounded-2xl shadow-lg px-3 py-2">
            <Search size={16} className="text-neutral-400 shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && search()}
              placeholder="Search your street or landmark"
              className="w-full text-sm outline-none bg-transparent"
            />
            {query && (
              <button onClick={() => { setQuery(""); setHits([]); }} aria-label="Clear">
                <X size={16} className="text-neutral-400" />
              </button>
            )}
            <button
              onClick={search}
              disabled={searching || query.trim().length < 3}
              className="shrink-0 rounded-lg bg-violet-600 text-white text-xs font-bold px-3 py-1.5 disabled:opacity-40"
            >
              {searching ? "..." : "Search"}
            </button>
          </div>
          {hits.length > 0 && (
            <div className="mt-2 bg-white rounded-2xl shadow-lg overflow-hidden divide-y divide-neutral-100">
              {hits.map((h) => (
                <button
                  key={h.id}
                  onClick={() => { setFly({ lat: h.lat, lng: h.lng, zoom: 17, t: Date.now() }); setHits([]); setQuery(""); }}
                  className="w-full text-left flex gap-2 px-3 py-2.5 text-xs hover:bg-violet-50"
                >
                  <MapPin size={14} className="text-violet-600 mt-0.5 shrink-0" />
                  <span className="line-clamp-2">{h.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="absolute bottom-4 left-3 z-10 flex gap-2">
          <button
            onClick={locate}
            disabled={locating}
            className="flex items-center gap-2 bg-white shadow-lg rounded-full px-4 py-2.5 text-sm font-bold disabled:opacity-60"
          >
            <LocateFixed size={16} className={"text-blue-600 " + (locating ? "animate-pulse" : "")} />
            {locating ? "Finding you..." : "My location"}
          </button>
          <button onClick={() => setSat((s) => !s)} className="flex items-center gap-2 bg-white shadow-lg rounded-full px-4 py-2.5 text-sm font-bold">
            <Layers size={16} className="text-violet-600" />
            {sat ? "Map" : "Satellite"}
          </button>
        </div>
      </div>

      <div className="shrink-0 bg-white border-t border-neutral-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {msg && <p className="mb-3 rounded-xl bg-amber-50 text-amber-800 text-xs font-medium px-3 py-2.5">{msg}</p>}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            {!pos || pos.checking ? (
              <p className="text-sm font-semibold text-neutral-500">Checking this spot...</p>
            ) : ok ? (
              <p className="flex items-center gap-1.5 text-sm font-bold text-green-700">
                <Check size={16} strokeWidth={3} /> We deliver here{pos.eta ? " \u00B7 about " + pos.eta + " min" : ""}
              </p>
            ) : (
              <p className="text-sm font-bold text-red-600">We do not deliver to this spot yet</p>
            )}
            <p className="text-[11px] text-neutral-400">Move the map so the pin sits on your door.</p>
          </div>
          <button
            onClick={confirm}
            disabled={!ok || busy}
            className="shrink-0 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold px-6 py-3 shadow-lg shadow-violet-200 disabled:opacity-40 disabled:shadow-none"
          >
            {busy ? "Saving..." : "Confirm"}
          </button>
        </div>
        {bad && <p className="mt-2 text-[11px] text-neutral-400">Try moving the pin closer to town.</p>}
      </div>
    </div>
  );
}
