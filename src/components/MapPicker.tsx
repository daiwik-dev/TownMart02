"use client";
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { MapPin } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Fly = { lat: number; lng: number; zoom?: number; t: number };
type Me = { lat: number; lng: number; acc: number; t: number; fly?: boolean };
type Pos = { lat: number; lng: number; inside: boolean; eta?: number; checking?: boolean };
type Props = {
  lat: number;
  lng: number;
  radiusM: number;
  onChange: (p: Pos) => void;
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

    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }

    const map = L.map(el.current, { zoomControl: false, maxZoom: 20 }).setView([lat, lng], 14);
    const st = L.tileLayer(OSM, { maxNativeZoom: 19, maxZoom: 20, attribution: "&copy; OpenStreetMap contributors" });
    const sa = L.layerGroup([
      L.tileLayer(IMAGERY, { maxNativeZoom: 18, maxZoom: 20, attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics" }),
      L.tileLayer(LABELS, { maxNativeZoom: 18, maxZoom: 20 }),
    ]);
    streets.current = st;
    sat.current = sa;
    (satOn.current ? sa : st).addTo(map);
    L.control.zoom({ position: "bottomright" }).addTo(map);
    map.fitBounds(L.latLng(lat, lng).toBounds(radiusM * 2), { padding: [10, 10] });

    let seq = 0;
    let timer: number | undefined;
    const report = () => {
      const c = map.getCenter();
      const my = ++seq;
      cb.current({ lat: c.lat, lng: c.lng, inside: false, checking: true });
      window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        const { data, error } = await supabase.rpc("resolve_location", { p_lat: c.lat, p_lng: c.lng });
        if (my !== seq) return;
        if (error) console.error("resolve_location failed:", error.message);
        const r = Array.isArray(data) ? data[0] : data;
        cb.current({ lat: c.lat, lng: c.lng, inside: !error && !!r, eta: r ? Number(r.eta) : undefined, checking: false });
      }, 300);
    };
    map.on("movestart", () => setMoving(true));
    map.on("moveend", () => {
      setMoving(false);
      report();
    });
    report();
    mapRef.current = map;

    return () => {
      seq++;
      window.clearTimeout(timer);
      map.off();
      map.remove();
      mapRef.current = null;
      meLayer.current = null;
      streets.current = null;
      sat.current = null;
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
