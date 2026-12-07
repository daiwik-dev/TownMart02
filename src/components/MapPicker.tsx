"use client";
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { MapPin } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Fly = { lat: number; lng: number; zoom?: number; t: number };
type Me = { lat: number; lng: number; acc: number; t: number; fly?: boolean };
type Store = {
  id: string; name: string; lat: number; lng: number; radius_m: number;
  prep_minutes: number; speed_kmph: number; delay_minutes: number; is_open: boolean;
};
type Props = {
  lat: number;
  lng: number;
  radiusM: number;
  onChange: (p: { lat: number; lng: number; inside: boolean; eta?: number; store?: string }) => void;
  flyTo?: Fly | null;
  me?: Me | null;
  satellite?: boolean;
};

const OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const IMAGERY = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const LABELS =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";

export default function MapPicker({ lat, lng, radiusM, onChange, flyTo, me, satellite = true }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const meLayer = useRef<L.LayerGroup | null>(null);
  const streets = useRef<L.TileLayer | null>(null);
  const sat = useRef<L.LayerGroup | null>(null);
  const satOn = useRef(satellite);
  const stores = useRef<Store[]>([]);
  const cb = useRef(onChange);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    satOn.current = satellite;
  });
  useEffect(() => {
    cb.current = onChange;
  });

  useEffect(() => {
    if (!el.current) return;
    let cancelled = false;

    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }

    const center: [number, number] = [lat, lng];
    const map = L.map(el.current, { zoomControl: false, maxZoom: 20 }).setView(center, 15);

    const st = L.tileLayer(OSM, { maxNativeZoom: 19, maxZoom: 20, attribution: "&copy; OpenStreetMap contributors" });
    const sa = L.layerGroup([
      L.tileLayer(IMAGERY, { maxNativeZoom: 18, maxZoom: 20, attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics" }),
      L.tileLayer(LABELS, { maxNativeZoom: 18, maxZoom: 20 }),
    ]);
    streets.current = st;
    sat.current = sa;
    (satOn.current ? sa : st).addTo(map);
    L.control.zoom({ position: "bottomright" }).addTo(map);

    const fallback = L.circle(center, { radius: radiusM, color: "#7c3aed", weight: 2.5, dashArray: "6 6", fillColor: "#7c3aed", fillOpacity: 0.07, interactive: false }).addTo(map);
    map.fitBounds(fallback.getBounds(), { padding: [20, 20] });

    const report = () => {
      const c = map.getCenter();
      const list: Store[] = stores.current.length
        ? stores.current
        : [{ id: "x", name: "Store", lat, lng, radius_m: radiusM, prep_minutes: 5, speed_kmph: 18, delay_minutes: 0, is_open: true }];
      let best: { eta: number; name: string } | null = null;
      for (const s of list) {
        const d = map.distance(c, [s.lat, s.lng]);
        if (d <= s.radius_m) {
          const eta = Math.ceil(s.prep_minutes + s.delay_minutes + (d / 1000 / s.speed_kmph) * 60);
          if (!best || eta < best.eta) best = { eta, name: s.name };
        }
      }
      cb.current({ lat: c.lat, lng: c.lng, inside: !!best, eta: best?.eta, store: best?.name });
    };
    map.on("movestart", () => setMoving(true));
    map.on("moveend", () => {
      setMoving(false);
      report();
    });
    report();
    mapRef.current = map;

    supabase.rpc("get_dark_stores").then(({ data }) => {
      if (cancelled || !data || !mapRef.current) return;
      const open = (data as any[])
        .map((r) => ({
          id: r.id, name: r.name, lat: Number(r.lat), lng: Number(r.lng), radius_m: Number(r.radius_m),
          prep_minutes: Number(r.prep_minutes), speed_kmph: Number(r.speed_kmph),
          delay_minutes: Number(r.delay_minutes), is_open: !!r.is_open,
        }))
        .filter((s) => s.is_open);
      if (open.length === 0) return;
      stores.current = open;
      map.removeLayer(fallback);
      const group = L.featureGroup();
      open.forEach((s) => {
        L.circle([s.lat, s.lng], { radius: s.radius_m, color: "#ffffff", weight: 5, opacity: 0.85, fill: false, interactive: false }).addTo(group);
        L.circle([s.lat, s.lng], { radius: s.radius_m, color: "#7c3aed", weight: 2.5, dashArray: "6 6", fillColor: "#7c3aed", fillOpacity: 0.07, interactive: false }).addTo(group);
        L.circleMarker([s.lat, s.lng], { radius: 6, color: "#ffffff", weight: 2, fillColor: "#7c3aed", fillOpacity: 1 })
          .bindTooltip(s.name, { direction: "top" })
          .addTo(group);
      });
      group.addTo(map);
      map.fitBounds(group.getBounds(), { padding: [24, 24] });
      report();
    });

    return () => {
      cancelled = true;
      map.off();
      map.remove();
      mapRef.current = null;
      meLayer.current = null;
      streets.current = null;
      sat.current = null;
      stores.current = [];
    };
  }, [lat, lng, radiusM]);

  useEffect(() => {
    const map = mapRef.current;
    const st = streets.current;
    const sa = sat.current;
    if (!map || !st || !sa) return;
    if (satellite) {
      map.removeLayer(st);
      sa.addTo(map);
    } else {
      map.removeLayer(sa);
      st.addTo(map);
    }
  }, [satellite]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !me) return;
    meLayer.current?.remove();
    meLayer.current = L.layerGroup([
      L.circle([me.lat, me.lng], { radius: me.acc, color: "#2563eb", weight: 1, fillColor: "#3b82f6", fillOpacity: 0.15, interactive: false }),
      L.circleMarker([me.lat, me.lng], { radius: 8, color: "#ffffff", weight: 3, fillColor: "#2563eb", fillOpacity: 1, interactive: false }),
    ]).addTo(map);
    if (me.fly) map.flyTo([me.lat, me.lng], me.acc <= 100 ? 18 : me.acc <= 400 ? 17 : 16, { duration: 0.8 });
  }, [me]);

  useEffect(() => {
    if (flyTo && mapRef.current) mapRef.current.flyTo([flyTo.lat, flyTo.lng], flyTo.zoom ?? 17, { duration: 0.8 });
  }, [flyTo]);

  return (
    <div className="relative isolate h-full w-full">
      <div ref={el} className="absolute inset-0" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 z-[1000]">
        <div
          className="absolute w-3 h-1.5 rounded-full bg-black/40 transition-transform duration-150"
          style={{ transform: "translate(-50%, -3px) scale(" + (moving ? 1.5 : 1) + ")" }}
        />
        <div
          className="absolute transition-transform duration-150"
          style={{ transform: "translate(-50%, " + (moving ? "-118%" : "-96%") + ")" }}
        >
          <MapPin size={46} className="text-violet-600 drop-shadow-lg" fill="#ede9fe" strokeWidth={2} />
        </div>
      </div>
    </div>
  );
}
