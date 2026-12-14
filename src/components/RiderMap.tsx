"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import { ArrowLeft, Layers, Navigation, Phone } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Ord = {
  id: string; order_number: number; status: string; total: number; customer_name: string | null;
  address_text: string; customer_phone: string; delivery_lat: number | null; delivery_lng: number | null;
};
type Store = { name: string; lat: number; lng: number };
type Pt = { lat: number; lng: number };

const OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const IMAGERY = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const LABELS =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const navUrl = (lat: number, lng: number) => "https://www.google.com/maps/dir/?api=1&destination=" + lat + "," + lng;

function km(a: Pt, b: Pt) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
const fmtKm = (d: number) => (d < 1 ? Math.round(d * 1000) + " m" : d.toFixed(1) + " km");

function pin(color: string, label: string) {
  return L.divIcon({
    className: "",
    iconSize: [0, 0],
    html:
      '<div style="position:absolute;transform:translate(-50%,-100%);text-align:center;pointer-events:none">' +
      '<div style="background:' + color + ';color:#fff;font:800 11px system-ui,sans-serif;padding:4px 9px;border-radius:10px;white-space:nowrap;box-shadow:0 4px 10px rgba(0,0,0,.25)">' + label + "</div>" +
      '<div style="width:0;height:0;margin:0 auto;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid ' + color + '"></div>' +
      '<div style="width:14px;height:14px;border-radius:50%;background:' + color + ';border:3px solid #fff;margin:2px auto 0;box-shadow:0 2px 6px rgba(0,0,0,.35)"></div>' +
      "</div>",
  });
}

const STATUS: Record<string, string> = {
  accepted: "Being packed",
  packed: "Ready for pickup",
  out_for_delivery: "On the way",
  delivered: "Delivered",
};

export default function RiderMap({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layers = useRef<L.LayerGroup | null>(null);
  const streets = useRef<L.TileLayer | null>(null);
  const sat = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);
  const [order, setOrder] = useState<Ord | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [storeErr, setStoreErr] = useState("");
  const [me, setMe] = useState<Pt | null>(null);
  const [satOn, setSatOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const o = await supabase
      .from("orders")
      .select("id, order_number, status, total, customer_name, address_text, customer_phone, delivery_lat, delivery_lng")
      .eq("id", orderId)
      .single();
    if (o.data) setOrder(o.data as Ord);
    const s = await supabase.rpc("rider_order_map", { p_order: orderId });
    if (s.error) {
      setStoreErr(s.error.message);
      return;
    }
    const r = Array.isArray(s.data) ? s.data[0] : s.data;
    if (r) {
      setStore({ name: r.store_name, lat: Number(r.store_lat), lng: Number(r.store_lng) });
      setStoreErr("");
    } else {
      setStoreErr("The pickup point is not set for this order.");
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!el.current) return;
    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }
    const map = L.map(el.current, { zoomControl: false, maxZoom: 20 }).setView([20.59, 78.96], 5);
    const st = L.tileLayer(OSM, { maxNativeZoom: 19, maxZoom: 20, attribution: "&copy; OpenStreetMap contributors" });
    const sa = L.layerGroup([
      L.tileLayer(IMAGERY, { maxNativeZoom: 18, maxZoom: 20, attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics" }),
      L.tileLayer(LABELS, { maxNativeZoom: 18, maxZoom: 20 }),
    ]);
    streets.current = st;
    sat.current = sa;
    st.addTo(map);
    L.control.zoom({ position: "bottomright" }).addTo(map);
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el.current);
    const t = window.setTimeout(() => map.invalidateSize(), 0);
    mapRef.current = map;
    return () => {
      window.clearTimeout(t);
      ro.disconnect();
      map.off();
      map.remove();
      mapRef.current = null;
      layers.current = null;
      streets.current = null;
      sat.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const st = streets.current;
    const sa = sat.current;
    if (!map || !st || !sa) return;
    if (satOn) {
      map.removeLayer(st);
      sa.addTo(map);
    } else {
      map.removeLayer(sa);
      st.addTo(map);
    }
  }, [satOn]);

  useEffect(() => {
    if (!navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (g) => setMe({ lat: g.coords.latitude, lng: g.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    layers.current?.remove();
    const g = L.layerGroup().addTo(map);
    layers.current = g;
    const pts: L.LatLngExpression[] = [];
    const drop = order && order.delivery_lat != null && order.delivery_lng != null ? { lat: order.delivery_lat, lng: order.delivery_lng } : null;
    if (store) {
      L.marker([store.lat, store.lng], { icon: pin("#7c3aed", "PICKUP \u00B7 " + esc(store.name)), interactive: false }).addTo(g);
      pts.push([store.lat, store.lng]);
    }
    if (drop && order) {
      L.marker([drop.lat, drop.lng], { icon: pin("#16a34a", "DROP \u00B7 " + esc(order.customer_name || "Customer")), interactive: false }).addTo(g);
      pts.push([drop.lat, drop.lng]);
    }
    if (store && drop) {
      L.polyline([[store.lat, store.lng], [drop.lat, drop.lng]], { color: "#7c3aed", weight: 3, dashArray: "8 8", opacity: 0.8 }).addTo(g);
    }
    if (me) {
      L.circleMarker([me.lat, me.lng], { radius: 8, color: "#ffffff", weight: 3, fillColor: "#2563eb", fillOpacity: 1, interactive: false }).addTo(g);
    }
    if (!fitted.current && pts.length > 0) {
      fitted.current = true;
      map.fitBounds(L.latLngBounds(pts), { padding: [70, 70], maxZoom: 17 });
    }
  }, [store, order, me]);

  async function step(status: string) {
    setBusy(true);
    setErr("");
    const { error } = await supabase.rpc("rider_set_status", { p_order: orderId, p_status: status });
    setBusy(false);
    setConfirm(false);
    if (error) {
      setErr(error.message);
      return;
    }
    if (status === "delivered") {
      onClose();
      return;
    }
    load();
  }

  const drop = order && order.delivery_lat != null && order.delivery_lng != null ? { lat: order.delivery_lat, lng: order.delivery_lng } : null;
  const toStore = order?.status === "accepted" || order?.status === "packed";
  const toCustomer = order?.status === "out_for_delivery";
  const storeDist = store ? (me ? fmtKm(km(me, store)) + " from you" : "") : "";
  const dropDist = drop ? (me ? fmtKm(km(me, drop)) + " from you" : store ? fmtKm(km(store, drop)) + " from the store" : "") : "";
  const row = (on: boolean) =>
    "flex items-center gap-3 rounded-2xl border-2 p-3 " + (on ? "border-violet-500 bg-violet-50" : "border-neutral-100 bg-white opacity-80");
  const navBtn = "flex shrink-0 items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-sm font-bold text-white";

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-white">
      <div className="flex shrink-0 items-center gap-3 border-b border-neutral-100 px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button onClick={onClose} aria-label="Back" className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100">
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0">
          <p className="text-base font-black leading-tight">Order #{order?.order_number ?? ""}</p>
          <p className="text-xs text-neutral-500">{order ? STATUS[order.status] ?? order.status : "Loading..."}</p>
        </div>
        <button
          onClick={() => setSatOn((s) => !s)}
          className="ml-auto flex items-center gap-1.5 rounded-full bg-neutral-100 px-3.5 py-2 text-xs font-bold"
        >
          <Layers size={14} className="text-violet-600" /> {satOn ? "Map" : "Satellite"}
        </button>
      </div>

      <div className="relative isolate min-h-0 flex-1">
        <div ref={el} className="absolute inset-0" />
      </div>

      <div className="max-h-[54dvh] shrink-0 overflow-y-auto rounded-t-3xl border-t border-neutral-100 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.08)]">
        {!order ? (
          <div className="tm-shimmer h-28 rounded-2xl" />
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between">
              <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-extrabold text-green-800">
                Collect {"\u20B9"}{order.total} cash
              </span>
              <span className="text-xs font-bold text-neutral-500">{STATUS[order.status] ?? order.status}</span>
            </div>

            <div className="space-y-2.5">
              <div className={row(toStore)}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-600 text-sm font-black text-white">1</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold tracking-wide text-violet-700">PICKUP POINT</p>
                  {store ? (
                    <>
                      <p className="truncate font-bold">{store.name}</p>
                      {storeDist && <p className="text-xs text-neutral-500">{storeDist}</p>}
                    </>
                  ) : (
                    <p className="text-sm text-neutral-500">{storeErr || "Loading pickup point..."}</p>
                  )}
                </div>
                {store && (
                  <a href={navUrl(store.lat, store.lng)} target="_blank" rel="noreferrer" className={navBtn}>
                    <Navigation size={15} /> Go
                  </a>
                )}
              </div>

              <div className={row(toCustomer)}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-600 text-sm font-black text-white">2</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold tracking-wide text-green-700">DELIVER TO</p>
                  <p className="truncate font-bold">{order.customer_name || "Customer"}</p>
                  <p className="line-clamp-2 text-xs text-neutral-500">{order.address_text}</p>
                  {dropDist && <p className="text-xs font-semibold text-neutral-600">{dropDist}</p>}
                </div>
                <div className="flex shrink-0 flex-col gap-1.5">
                  {drop && (
                    <a href={navUrl(drop.lat, drop.lng)} target="_blank" rel="noreferrer" className={navBtn}>
                      <Navigation size={15} /> Go
                    </a>
                  )}
                  <a href={"tel:" + order.customer_phone} className="flex items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-sm font-bold">
                    <Phone size={14} /> Call
                  </a>
                </div>
              </div>
            </div>

            {err && <p className="mt-3 text-sm text-red-600">{err}</p>}

            {order.status === "accepted" && (
              <p className="mt-3 text-center text-sm text-neutral-500">The store is still packing this order.</p>
            )}
            {order.status === "packed" && (
              <button
                onClick={() => step("out_for_delivery")}
                disabled={busy}
                className="mt-3 w-full rounded-xl bg-violet-600 py-3.5 font-bold text-white shadow-lg shadow-violet-200 disabled:opacity-40"
              >
                Picked up &middot; Start delivery
              </button>
            )}
            {order.status === "out_for_delivery" &&
              (confirm ? (
                <div className="mt-3 rounded-2xl border-2 border-green-200 bg-green-50 p-4">
                  <p className="font-bold text-green-900">Did you collect {"\u20B9"}{order.total} in cash?</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button onClick={() => step("delivered")} disabled={busy} className="rounded-xl bg-green-600 py-3 font-bold text-white disabled:opacity-40">
                      Yes, delivered
                    </button>
                    <button onClick={() => setConfirm(false)} className="rounded-xl border border-neutral-300 bg-white py-3 font-bold">
                      Not yet
                    </button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setConfirm(true)} className="mt-3 w-full rounded-xl bg-green-600 py-3.5 font-bold text-white shadow-lg shadow-green-200">
                  Mark as delivered
                </button>
              ))}
          </>
        )}
      </div>
    </div>
  );
}
