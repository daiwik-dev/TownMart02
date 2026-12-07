"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, LocateFixed, Search, MapPin, Check, X, Layers } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUser } from "@/lib/useUser";

const MapPicker = dynamic(() => import("@/components/MapPicker"), {
  ssr: false,
  loading: () => <div className="h-full w-full tm-shimmer" />,
});

type Area = { lat: number; lng: number; radius_m: number };
type Pos = { lat: number; lng: number; inside: boolean; eta?: number; store?: string; checking?: boolean };
type Fly = { lat: number; lng: number; zoom?: number; t: number };
type Me = { lat: number; lng: number; acc: number; t: number; fly?: boolean };
type Hit = { id: number; name: string; lat: number; lng: number };
const LABELS = ["Home", "Work", "Other"];

function nextUrl() {
  const n = new URLSearchParams(window.location.search).get("next");
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/account";
}

export default function AddressPage() {
  const { user, loading: authLoading } = useUser();
  const [area, setArea] = useState<Area | null>(null);
  const [pos, setPos] = useState<Pos | null>(null);
  const [fly, setFly] = useState<Fly | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [sat, setSat] = useState(true);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [text, setText] = useState("");
  const [landmark, setLandmark] = useState("");
  const [label, setLabel] = useState("Home");
  const [phone, setPhone] = useState("");
  const [makeDefault, setMakeDefault] = useState(true);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [msg, setMsg] = useState("");
  const [info, setInfo] = useState("");
  const edited = useRef(false);
  const watchId = useRef<number | null>(null);
  const watchTimer = useRef<number | null>(null);

  function stopWatch() {
    if (watchId.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId.current);
    if (watchTimer.current !== null) window.clearTimeout(watchTimer.current);
    watchId.current = null;
    watchTimer.current = null;
  }

  useEffect(() => stopWatch, []);

  useEffect(() => {
    if (!authLoading && !user) window.location.href = "/login?next=/address";
  }, [authLoading, user]);

  useEffect(() => {
    supabase.rpc("get_delivery_area").then(({ data, error }) => {
      if (error) setMsg(error.message);
      else if (data && data[0]) setArea(data[0] as Area);
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("phone")
      .eq("id", user.id)
      .single()
      .then(({ data }) => {
        if (data?.phone) setPhone(data.phone);
      });
  }, [user]);

  useEffect(() => {
    if (!pos) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(
          "https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=" + pos.lat + "&lon=" + pos.lng,
          { signal: ctrl.signal, headers: { Accept: "application/json" } }
        );
        const j = await r.json();
        if (j.display_name && !edited.current) setText(j.display_name);
      } catch {}
    }, 700);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [pos]);

  function locate() {
    if (!navigator.geolocation) {
      setMsg("This device cannot share its location. Search your area or move the map.");
      return;
    }
    stopWatch();
    setLocating(true);
    setMsg("");
    setInfo("");

    const best = { g: null as GeolocationPosition | null };
    let first = true;

    const finish = () => {
      stopWatch();
      setLocating(false);
      const g = best.g;
      if (!g) {
        setMsg("Could not find your location. Search your area above or move the map.");
        return;
      }
      const acc = Math.round(g.coords.accuracy);
      setMe({ lat: g.coords.latitude, lng: g.coords.longitude, acc, t: Date.now(), fly: true });
      if (acc > 50) {
        setInfo(
          "Your location is only approximate (about " +
            acc +
            " m). Phones are accurate outdoors, laptops are not. Please zoom in on the satellite view and move the pin onto your roof."
        );
      }
    };

    watchTimer.current = window.setTimeout(finish, 12000);
    watchId.current = navigator.geolocation.watchPosition(
      (g) => {
        if (!best.g || g.coords.accuracy < best.g.coords.accuracy) {
          best.g = g;
          setMe({
            lat: g.coords.latitude,
            lng: g.coords.longitude,
            acc: Math.round(g.coords.accuracy),
            t: Date.now(),
            fly: first,
          });
          first = false;
        }
        if (g.coords.accuracy <= 20) finish();
      },
      (e) => {
        if (best.g) {
          finish();
          return;
        }
        stopWatch();
        setLocating(false);
        if (e.code === 1) {
          setMsg("Location is blocked. Click the lock icon next to the web address, allow Location, then try again.");
        } else {
          setMsg("Could not find your location. Search your area above or move the map.");
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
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
        "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&bounded=1&viewbox=" +
          vb +
          "&q=" +
          encodeURIComponent(query.trim()),
        { headers: { Accept: "application/json" } }
      );
      const j = await r.json();
      const list: Hit[] = j.map((x: any) => ({
        id: x.place_id,
        name: x.display_name,
        lat: parseFloat(x.lat),
        lng: parseFloat(x.lon),
      }));
      setHits(list);
      if (list.length === 0) setMsg("No match inside our delivery area. Try a nearby landmark or move the map.");
    } catch {
      setMsg("Search failed. Check your internet and try again.");
    }
    setSearching(false);
  }

  function chooseHit(h: Hit) {
    setFly({ lat: h.lat, lng: h.lng, zoom: 17, t: Date.now() });
    setHits([]);
    setQuery("");
  }

  function backToArea() {
    if (area) setFly({ lat: area.lat, lng: area.lng, zoom: 15, t: Date.now() });
  }

  async function save() {
    setMsg("");
    if (!pos) return;
    if (!pos.inside) {
      setMsg("We do not deliver to this spot yet. Please move the pin closer to town.");
      return;
    }
    if (text.trim().length < 8) {
      setMsg("Please enter your full address.");
      return;
    }
    if (!/^\d{10}$/.test(phone)) {
      setMsg("Enter a 10 digit phone number so the rider can call you.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.rpc("save_address", {
      p_label: label,
      p_full_address: text,
      p_landmark: landmark,
      p_phone: phone,
      p_lat: pos.lat,
      p_lng: pos.lng,
      p_make_default: makeDefault,
    });
    setBusy(false);
    if (error) setMsg(error.message);
    else { try { localStorage.setItem("townmart-loc", JSON.stringify({ lat: pos.lat, lng: pos.lng, label })); } catch {} window.location.href = nextUrl(); }
  }

  const outside = pos && !pos.inside && !pos.checking;
  const field =
    "w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100";

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <main className="max-w-6xl mx-auto px-4 py-4">
        <Link href="/account" className="inline-flex items-center gap-1 text-sm font-semibold">
          <ArrowLeft size={16} /> Back
        </Link>
        <h1 className="mt-2 text-2xl font-black">Add delivery address</h1>

        <div className="mt-4 grid lg:grid-cols-2 gap-5 items-start">
          <div className="relative isolate h-[55vh] lg:h-[calc(100vh-140px)] lg:sticky lg:top-4 rounded-3xl overflow-hidden border border-neutral-200 bg-neutral-100 shadow-sm">
            {area ? (
              <MapPicker
                lat={area.lat}
                lng={area.lng}
                radiusM={area.radius_m}
                onChange={setPos}
                flyTo={fly}
                me={me}
                satellite={sat}
              />
            ) : (
              <div className="h-full w-full tm-shimmer" />
            )}

            <div className="absolute top-3 inset-x-3 z-20">
              <div className="flex items-center gap-2 bg-white rounded-2xl shadow-lg px-3 py-2">
                <Search size={16} className="text-neutral-400 shrink-0" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && search()}
                  placeholder="Search your street, area or landmark"
                  className="w-full text-sm outline-none bg-transparent"
                />
                {query && (
                  <button
                    onClick={() => {
                      setQuery("");
                      setHits([]);
                    }}
                    aria-label="Clear"
                  >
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
                      onClick={() => chooseHit(h)}
                      className="w-full text-left flex gap-2 px-3 py-2.5 text-xs hover:bg-violet-50"
                    >
                      <MapPin size={14} className="text-violet-600 mt-0.5 shrink-0" />
                      <span className="line-clamp-2">{h.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {pos && hits.length === 0 && (
              <div className="absolute top-[68px] inset-x-3 z-10 flex justify-center pointer-events-none">
                {pos.checking ? (<span className="flex items-center gap-1 bg-white text-neutral-700 text-xs font-bold rounded-full px-4 py-1.5 shadow">Checking...</span>) : pos.inside ? (
                  <span className="flex items-center gap-1 bg-green-600 text-white text-xs font-bold rounded-full px-4 py-1.5 shadow">
                    <Check size={13} strokeWidth={3} /> We deliver here{pos.eta ? " \u00B7 about " + pos.eta + " min" : ""}
                  </span>
                ) : (
                  <button
                    onClick={backToArea}
                    className="pointer-events-auto bg-red-600 text-white text-xs font-bold rounded-full px-4 py-1.5 shadow"
                  >
                    Outside delivery area &middot; Go back
                  </button>
                )}
              </div>
            )}

            <div className="absolute bottom-4 left-3 z-10 flex gap-2">
              <button
                onClick={locate}
                disabled={locating}
                className="flex items-center gap-2 bg-white shadow-lg rounded-full px-4 py-2.5 text-sm font-bold disabled:opacity-60"
              >
                <LocateFixed size={16} className={"text-blue-600 " + (locating ? "animate-pulse" : "")} />
                {locating ? "Finding you..." : "Use my location"}
              </button>
              <button
                onClick={() => setSat((s) => !s)}
                className="flex items-center gap-2 bg-white shadow-lg rounded-full px-4 py-2.5 text-sm font-bold"
              >
                <Layers size={16} className="text-violet-600" />
                {sat ? "Map" : "Satellite"}
              </button>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-neutral-100 shadow-sm p-5 sm:p-6 space-y-4">
            <p className="text-sm text-neutral-600">
              Zoom in on the satellite view and move the map so the pin sits on your house or shop. The badge shows if we deliver here and how long it takes.
              Tap Save when it looks right.
            </p>

            {info && <p className="rounded-xl bg-amber-50 text-amber-800 text-xs font-medium px-3 py-2.5">{info}</p>}

            <div>
              <p className="text-xs font-bold text-neutral-500 mb-2">SAVE AS</p>
              <div className="flex gap-2">
                {LABELS.map((l) => (
                  <button
                    key={l}
                    onClick={() => setLabel(l)}
                    className={
                      "rounded-full px-4 py-1.5 text-sm font-semibold border transition " +
                      (label === l
                        ? "bg-violet-600 text-white border-violet-600"
                        : "bg-white border-neutral-200 text-neutral-700")
                    }
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-neutral-500 mb-2">FULL ADDRESS</p>
              <textarea
                rows={3}
                value={text}
                onChange={(e) => {
                  edited.current = true;
                  setText(e.target.value);
                }}
                placeholder="House no, street, area"
                className={field}
              />
              <p className="text-[11px] text-neutral-400 mt-1">Filled from the pin. Please add your house or flat number.</p>
            </div>

            <div>
              <p className="text-xs font-bold text-neutral-500 mb-2">LANDMARK (OPTIONAL)</p>
              <input
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="Near the temple, opposite the bus stand..."
                className={field}
              />
            </div>

            <div>
              <p className="text-xs font-bold text-neutral-500 mb-2">PHONE FOR THE RIDER</p>
              <div className="flex items-center rounded-xl border border-neutral-200 focus-within:border-violet-600 focus-within:ring-2 focus-within:ring-violet-100">
                <span className="pl-3 pr-2 text-sm text-neutral-500">+91</span>
                <input
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                  placeholder="10 digit number"
                  className="w-full py-2.5 pr-3 text-sm outline-none bg-transparent"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} />
              Make this my default address
            </label>

            {msg && <p className="text-sm text-red-600">{msg}</p>}

            <button
              onClick={save}
              disabled={busy || !pos || !!pos.checking || !!outside}
              className="w-full rounded-xl bg-violet-600 hover:bg-violet-700 transition text-white py-3.5 font-bold shadow-lg shadow-violet-200 disabled:opacity-40 disabled:shadow-none"
            >
              {busy ? "Saving..." : "Save address"}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}











