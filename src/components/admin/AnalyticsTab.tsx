"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { R } from "./ui"; import InlineLoader from "@/components/InlineLoader";

type Data = {
  summary: { orders: number; delivered: number; cancelled: number; revenue: number; delivery_fees: number; discounts: number; customers: number };
  daily: { d: string; orders: number; revenue: number }[];
  top: { name: string; qty: number; revenue: number }[];
  categories: { name: string; qty: number; revenue: number }[];
  hours: { h: number; n: number }[];
  riders: { name: string; deliveries: number; cash: number; avg_min: number | null }[];
  new_customers: number;
  repeat_customers: number;
  avg_minutes: number | null;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const money = (n: number) => R + Math.round(Number(n)).toLocaleString("en-IN");
const lab = (d: string) => {
  const [, m, day] = d.split("-");
  return Number(day) + " " + MONTHS[Number(m) - 1];
};

function Bars({ values, labels, h = 120 }: { values: number[]; labels: string[]; h?: number }) {
  const max = Math.max(...values, 1);
  return (
    <div className="flex items-end gap-px" style={{ height: h }}>
      {values.map((v, i) => (
        <div
          key={i}
          title={labels[i]}
          className={"flex-1 rounded-t-sm bg-neutral-900 " + (v === 0 ? "opacity-15" : "")}
          style={{ height: Math.max((v / max) * 100, v === 0 ? 2 : 4) + "%" }}
        />
      ))}
    </div>
  );
}

function HList({ rows, fmt }: { rows: { name: string; value: number; sub?: string }[]; fmt: (n: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  if (rows.length === 0) return <p className="text-sm text-neutral-500">Nothing here yet.</p>;
  return (
    <div className="space-y-3">
      {rows.map((r, i) => (
        <div key={i}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="truncate">{r.name}</span>
            <span className="font-semibold shrink-0">{fmt(r.value)}{r.sub && <span className="ml-2 text-xs font-normal text-neutral-400">{r.sub}</span>}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-neutral-100 overflow-hidden">
            <div className="h-full bg-neutral-900 rounded-full" style={{ width: (r.value / max) * 100 + "%" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

const card = "rounded-xl border border-neutral-200 bg-white p-4";

export default function AnalyticsTab() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    setD(null);
    setErr("");
    supabase.rpc("admin_analytics", { p_days: days }).then(({ data, error }) => {
      if (!live) return;
      if (error) setErr(error.message);
      else setD(data as Data);
    });
    return () => {
      live = false;
    };
  }, [days]);

  const ranges: [number, string][] = [[7, "7 days"], [30, "30 days"], [90, "90 days"]];

  const stat = (label: string, value: string, sub?: string) => (
    <div className={card}>
      <p className="text-xs font-semibold text-neutral-500">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-neutral-400">{sub}</p>}
    </div>
  );

  return (
    <div>
      <div className="flex gap-2 mb-5">
        {ranges.map(([k, l]) => (
          <button
            key={k}
            onClick={() => setDays(k)}
            className={"rounded-full px-3.5 py-1.5 text-sm font-semibold border transition " + (days === k ? "bg-neutral-900 text-white border-neutral-900" : "bg-white border-neutral-200 text-neutral-600")}
          >
            {l}
          </button>
        ))}
      </div>

      {err && <p className="text-sm text-red-600">{err}</p>}
      {!d && !err && <InlineLoader />}

      {d && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {stat("Revenue", money(d.summary.revenue), "from delivered orders")}
            {stat("Delivered orders", String(d.summary.delivered), d.summary.cancelled + " cancelled")}
            {stat("Average order", d.summary.delivered > 0 ? money(d.summary.revenue / d.summary.delivered) : R + "0")}
            {stat("Avg delivery time", d.avg_minutes != null ? Math.round(Number(d.avg_minutes)) + " min" : "-", "order to doorstep")}
          </div>

          <div className={card}>
            <div className="flex items-baseline justify-between mb-3">
              <p className="text-sm font-bold">Daily revenue</p>
              <p className="text-xs text-neutral-400">{d.daily.length > 0 ? lab(d.daily[0].d) + " to " + lab(d.daily[d.daily.length - 1].d) : ""}</p>
            </div>
            <Bars values={d.daily.map((x) => Number(x.revenue))} labels={d.daily.map((x) => lab(x.d) + ": " + money(x.revenue) + ", " + x.orders + " orders")} h={140} />
            <p className="mt-2 text-[11px] text-neutral-400">Hover or tap a bar to see that day.</p>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className={card}>
              <p className="text-sm font-bold mb-3">Top products</p>
              <HList rows={d.top.map((x) => ({ name: x.name, value: Number(x.revenue), sub: x.qty + " sold" }))} fmt={money} />
            </div>
            <div className={card}>
              <p className="text-sm font-bold mb-3">Sales by category</p>
              <HList rows={d.categories.map((x) => ({ name: x.name, value: Number(x.revenue), sub: x.qty + " items" }))} fmt={money} />
            </div>
          </div>

          <div className={card}>
            <p className="text-sm font-bold mb-3">When customers order</p>
            <Bars values={d.hours.map((x) => x.n)} labels={d.hours.map((x) => (x.h % 12 === 0 ? 12 : x.h % 12) + (x.h < 12 ? " AM" : " PM") + ": " + x.n + " orders")} h={90} />
            <div className="mt-1.5 flex justify-between text-[11px] text-neutral-400">
              <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className={card}>
              <p className="text-sm font-bold mb-3">Customers</p>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div><p className="text-xs text-neutral-500">Ordered</p><p className="text-xl font-bold">{d.summary.customers}</p></div>
                <div><p className="text-xs text-neutral-500">New sign-ups</p><p className="text-xl font-bold">{d.new_customers}</p></div>
                <div><p className="text-xs text-neutral-500">Repeat</p><p className="text-xl font-bold">{d.repeat_customers}</p></div>
              </div>
              <p className="mt-3 text-[11px] text-neutral-400">Repeat means 2 or more orders in this period.</p>
            </div>
            <div className={card}>
              <p className="text-sm font-bold mb-3">Money details</p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-neutral-600">Delivery fees collected</span><span className="font-semibold">{money(d.summary.delivery_fees)}</span></div>
                <div className="flex justify-between"><span className="text-neutral-600">Coupon discounts given</span><span className="font-semibold">{money(d.summary.discounts)}</span></div>
                <div className="flex justify-between"><span className="text-neutral-600">Cancelled orders</span><span className="font-semibold">{d.summary.cancelled} of {d.summary.orders}</span></div>
              </div>
            </div>
          </div>

          <div className={card}>
            <p className="text-sm font-bold mb-3">Rider performance</p>
            {d.riders.length === 0 ? (
              <p className="text-sm text-neutral-500">No completed deliveries in this period.</p>
            ) : (
              <div className="divide-y divide-neutral-100 text-sm">
                {d.riders.map((r, i) => (
                  <div key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="font-semibold">{r.name}</span>
                    <span className="text-xs text-neutral-500">
                      {r.deliveries} deliveries &middot; {money(r.cash)} cash &middot; {r.avg_min != null ? Math.round(Number(r.avg_min)) + " min avg" : "no time data"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}


