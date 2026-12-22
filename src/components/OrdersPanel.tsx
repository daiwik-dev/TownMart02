"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { sdb } from "@/lib/shopdb";

type Line = { name: string; unit_label: string | null; qty: number; price: number };
type Order = {
  id: string; order_number: number; status: string; total: number;
  customer_name: string | null; customer_phone: string | null; address_text: string | null;
  notes: string | null; created_at: string; eta_minutes: number | null; items: Line[];
};
const rs = "\u20B9";
const pretty = (s: string) => s.replace(/_/g, " ");

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const c = new Ctx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.connect(g);
    g.connect(c.destination);
    o.frequency.value = 880;
    g.gain.value = 0.15;
    o.start();
    o.stop(c.currentTime + 0.35);
  } catch {}
}

export default function OrdersPanel({ storeId }: { storeId?: string }) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [statuses, setStatuses] = useState<string[]>([]);
  const [fresh, setFresh] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const seen = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    const res = storeId
      ? await sdb.rpc("owner_shop_orders", { p_store: storeId })
      : await sdb.rpc("shop_orders");
    if (res.error) { setMsg(res.error.message); return; }
    const list = (res.data ?? []) as Order[];
    if (seen.current) {
      const prev = seen.current;
      const added = list.filter((o) => !prev.has(o.id)).map((o) => o.id);
      if (added.length) { setFresh((f) => [...f, ...added]); beep(); }
    }
    seen.current = new Set(list.map((o) => o.id));
    setOrders(list);
  }, [storeId]);

  useEffect(() => {
    seen.current = null;
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    sdb.rpc("order_status_labels").then(({ data }) => {
      if (Array.isArray(data)) setStatuses(data as string[]);
    });
  }, []);

  const setStatus = async (o: Order, status: string) => {
    const { error } = await sdb.rpc("shop_set_order_status", { p_order: o.id, p_status: status });
    if (error) { setMsg(error.message); return; }
    setMsg("Order #" + o.order_number + " is now " + pretty(status));
    setFresh((f) => f.filter((x) => x !== o.id));
    await load();
  };

  return (
    <div className="space-y-3">
      {msg && <div className="rounded-xl bg-violet-50 px-4 py-3 text-sm font-medium text-violet-800">{msg}</div>}
      {orders === null && <div className="tm-shimmer h-24 rounded-3xl" />}
      {orders && orders.length === 0 && (
        <p className="rounded-3xl bg-white py-12 text-center text-sm text-neutral-500 ring-1 ring-neutral-100">No orders yet. New orders appear here automatically.</p>
      )}
      {orders?.map((o) => {
        const isNew = fresh.includes(o.id);
        const opts = statuses.includes(o.status) ? statuses : [o.status, ...statuses];
        return (
          <div
            key={o.id}
            onClick={() => isNew && setFresh((f) => f.filter((x) => x !== o.id))}
            className={"rounded-3xl bg-white p-4 shadow-sm " + (isNew ? "ring-2 ring-violet-500" : "ring-1 ring-neutral-100")}
          >
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-black">#{o.order_number}</p>
              {isNew && <span className="rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-black text-white">NEW</span>}
              <p className="text-xs text-neutral-500">{new Date(o.created_at).toLocaleString()}</p>
              <p className="ml-auto text-base font-black">{rs}{o.total}</p>
            </div>

            <div className="mt-2 space-y-0.5 text-sm">
              {o.items.map((l, idx) => (
                <p key={idx} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">{l.name}{l.unit_label ? " (" + l.unit_label + ")" : ""} <span className="text-neutral-400">{"\u00D7"} {l.qty}</span></span>
                  <span className="shrink-0 text-neutral-600">{rs}{l.price * l.qty}</span>
                </p>
              ))}
            </div>

            <div className="mt-3 rounded-xl bg-neutral-50 p-3 text-xs text-neutral-600">
              <p className="font-bold text-neutral-800">{o.customer_name ?? "Customer"}</p>
              {o.customer_phone && <p><a href={"tel:" + o.customer_phone} className="font-bold text-violet-700">{o.customer_phone}</a></p>}
              {o.address_text && <p className="mt-0.5">{o.address_text}</p>}
              {o.notes && <p className="mt-0.5 italic">Note: {o.notes}</p>}
              {o.eta_minutes != null && <p className="mt-0.5">Promised in about {o.eta_minutes} min</p>}
            </div>

            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs font-bold text-neutral-500">Status</span>
              <select
                value={o.status}
                onChange={(e) => setStatus(o, e.target.value)}
                className="flex-1 rounded-xl bg-neutral-100 px-3 py-2 text-sm font-bold capitalize outline-none focus:ring-2 focus:ring-violet-300"
              >
                {opts.map((s) => <option key={s} value={s}>{pretty(s)}</option>)}
              </select>
            </div>
          </div>
        );
      })}
    </div>
  );
}
