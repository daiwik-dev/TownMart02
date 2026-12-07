"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Phone, MapPin, Navigation, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { R, inp, btn, type Rider } from "./ui";

const ACTIVE = ["placed", "accepted", "packed", "out_for_delivery"];
const LABEL: Record<string, string> = {
  placed: "New", accepted: "Accepted", packed: "Packed",
  out_for_delivery: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled",
};
const NEXT: Record<string, [string, string]> = {
  placed: ["accepted", "Accept"],
  accepted: ["packed", "Mark packed"],
  packed: ["out_for_delivery", "Send out"],
  out_for_delivery: ["delivered", "Mark delivered"],
};

type Ord = {
  id: string; order_number: number; status: string; total: number; created_at: string;
  customer_name: string | null; address_text: string; customer_phone: string; notes: string | null;
  rider_id: string | null; delivery_lat: number | null; delivery_lng: number | null; eta_minutes: number | null; dark_stores: any;
  order_items: { name: string; unit_label: string | null; qty: number }[];
};

const fmt = (d: string) =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function OrderCard({ o, riders, onChange }: { o: Ord; riders: Rider[]; onChange: () => void }) {
  const open = ACTIVE.includes(o.status);
  const rider = riders.find((r) => r.id === o.rider_id);
  const choices = riders.filter((r) => r.is_active || r.id === o.rider_id);
  const nxt = NEXT[o.status];
  const needsRider = nxt?.[0] === "out_for_delivery" && !o.rider_id;

  async function setStatus(status: string) {
    if (status === "cancelled" && !window.confirm("Cancel this order? Stock will be returned.")) return;
    const { error } = await supabase.from("orders").update({ status }).eq("id", o.id);
    if (error) window.alert(error.message);
    onChange();
  }
  async function assign(id: string) {
    const { error } = await supabase.from("orders").update({ rider_id: id || null }).eq("id", o.id);
    if (error) window.alert(error.message);
    onChange();
  }

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-bold">
            #{o.order_number} <span className="text-xs font-normal text-neutral-500">{fmt(o.created_at)}</span>
          </p>
          <p className="text-sm text-neutral-600">{o.customer_name || "Customer"}{o.dark_stores ? " \u00B7 " + (Array.isArray(o.dark_stores) ? o.dark_stores[0]?.name : o.dark_stores.name) : ""}</p>
        </div>
        <div className="text-right">
          <p className="font-bold">{R}{o.total}</p>
          <span
            className={
              "inline-block mt-0.5 text-[11px] font-semibold rounded px-2 py-0.5 " +
              (o.status === "placed" ? "bg-neutral-900 text-white" : "bg-neutral-100 text-neutral-700")
            }
          >
            {LABEL[o.status] ?? o.status}
          </span>
        </div>
      </div>

      <p className="mt-3 text-sm text-neutral-700">{o.order_items.map((i) => i.name + (i.unit_label ? " (" + i.unit_label + ")" : "") + " x" + i.qty).join(", ")}</p>
      <p className="mt-2 flex items-start gap-2 text-sm text-neutral-500">
        <MapPin size={14} className="mt-0.5 shrink-0" /> {o.address_text}
      </p>
      <div className="mt-1 flex flex-wrap gap-x-4 text-sm font-semibold">
        <a href={"tel:" + o.customer_phone} className="inline-flex items-center gap-1.5">
          <Phone size={13} /> {o.customer_phone}
        </a>
        {o.delivery_lat != null && (
          <a
            href={"https://www.google.com/maps/dir/?api=1&destination=" + o.delivery_lat + "," + o.delivery_lng}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5"
          >
            <Navigation size={13} /> Map
          </a>
        )}
      </div>
      {o.notes && <p className="mt-2 text-xs bg-neutral-50 rounded-lg px-3 py-2 text-neutral-600">Note: {o.notes}</p>}

      {open ? (
        <div className="mt-4 space-y-2">
          <select value={o.rider_id ?? ""} onChange={(e) => assign(e.target.value)} className={inp}>
            <option value="">Rider: not assigned</option>
            {choices.map((r) => (
              <option key={r.id} value={r.id}>
                {"Rider: " + (r.full_name || r.email) + (r.is_active ? "" : " (paused)")}
              </option>
            ))}
          </select>
          {nxt && (
            <div className="flex gap-2">
              <button onClick={() => setStatus(nxt[0])} disabled={needsRider} className={btn + " flex-1"}>
                {needsRider ? "Assign a rider first" : nxt[1]}
              </button>
              <button
                onClick={() => setStatus("cancelled")}
                className="rounded-lg border border-neutral-200 text-red-600 text-sm font-semibold px-4"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      ) : (
        rider && <p className="mt-3 text-xs text-neutral-500">Rider: {rider.full_name || rider.email}</p>
      )}
    </div>
  );
}

export default function OrdersTab({ riders }: { riders: Rider[] }) {
  const [rows, setRows] = useState<Ord[]>([]);
  const [filter, setFilter] = useState("active");
  const [limit, setLimit] = useState(50);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    let query = supabase
      .from("orders")
      .select(
        "id, order_number, status, total, created_at, customer_name, address_text, customer_phone, notes, rider_id, delivery_lat, delivery_lng, eta_minutes, dark_stores(name), order_items(name, unit_label, qty)"
      )
      .order("created_at", { ascending: false })
      .limit(limit);
    if (filter === "active") query = query.in("status", ACTIVE);
    else if (filter !== "all") query = query.eq("status", filter);
    const { data } = await query;
    setRows((data as unknown as Ord[]) ?? []);
  }, [filter, limit]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel("admin-orders")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase().replace("#", "");
    if (!t) return rows;
    return rows.filter((o) => String(o.order_number) === t || o.customer_phone.includes(t));
  }, [rows, q]);

  const chips = [["active", "Active"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["all", "All history"]];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {chips.map(([k, l]) => (
          <button
            key={k}
            onClick={() => { setFilter(k); setLimit(50); }}
            className={
              "rounded-full px-3.5 py-1.5 text-sm font-semibold border transition " +
              (filter === k ? "bg-neutral-900 text-white border-neutral-900" : "bg-white border-neutral-200 text-neutral-600")
            }
          >
            {l}
          </button>
        ))}
        <div className="flex items-center gap-2 border border-neutral-200 bg-white rounded-full px-3 py-1.5 ml-auto">
          <Search size={14} className="text-neutral-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Order # or phone"
            className="text-sm outline-none w-32 bg-transparent"
          />
        </div>
      </div>

      {shown.length === 0 && (
        <div className="rounded-xl border border-dashed border-neutral-300 p-10 text-center text-sm text-neutral-500">
          No orders here.
        </div>
      )}
      <div className="grid lg:grid-cols-2 gap-3">
        {shown.map((o) => (
          <OrderCard key={o.id} o={o} riders={riders} onChange={load} />
        ))}
      </div>
      {rows.length >= limit && (
        <button onClick={() => setLimit((l) => l + 50)} className="mt-5 mx-auto block text-sm font-semibold underline">
          Load more
        </button>
      )}
    </div>
  );
}






