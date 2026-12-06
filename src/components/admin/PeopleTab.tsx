"use client";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { R, inp, btn, btn2, type Rider } from "./ui";

type Cust = {
  id: string; email: string; full_name: string | null; phone: string | null; role: string;
  joined: string; orders_count: number; spent: number; is_blocked: boolean;
};
type MiniOrder = { id: string; order_number: number; status: string; total: number; created_at: string };

function Riders({ riders, reload }: { riders: Rider[]; reload: () => void }) {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<Record<string, { n: number; cash: number }>>({});

  useEffect(() => {
    supabase.from("orders").select("rider_id, total").eq("status", "delivered").not("rider_id", "is", null).limit(5000)
      .then(({ data }) => {
        const m: Record<string, { n: number; cash: number }> = {};
        ((data as { rider_id: string; total: number }[]) ?? []).forEach((r) => {
          const x = m[r.rider_id] ?? { n: 0, cash: 0 };
          x.n += 1;
          x.cash += Number(r.total);
          m[r.rider_id] = x;
        });
        setStats(m);
      });
  }, [riders]);

  async function add() {
    setMsg("");
    setBusy(true);
    const { error } = await supabase.rpc("admin_add_rider", { p_email: email.trim() });
    setBusy(false);
    if (error) setMsg(error.message);
    else { setMsg("Rider added."); setEmail(""); reload(); }
  }
  async function toggle(r: Rider) {
    await supabase.rpc("admin_set_rider_active", { p_id: r.id, p_active: !r.is_active });
    reload();
  }
  async function remove(r: Rider) {
    if (!window.confirm("Remove " + (r.full_name || r.email) + " as a rider? Their delivery history is kept.")) return;
    const { error } = await supabase.rpc("admin_remove_rider", { p_id: r.id });
    if (error) window.alert(error.message);
    reload();
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-neutral-200 bg-white p-4">
        <p className="text-sm font-semibold">Add a rider</p>
        <p className="text-xs text-neutral-500 mt-1">The rider first signs up on the login page with their own email. Then enter that email here.</p>
        <div className="mt-3 flex gap-2">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="rider@example.com" className={inp} />
          <button className={btn} onClick={add} disabled={busy || !email}>Add</button>
        </div>
        {msg && <p className={"mt-2 text-sm " + (msg === "Rider added." ? "text-green-700" : "text-red-600")}>{msg}</p>}
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white divide-y divide-neutral-100">
        {riders.length === 0 && <p className="p-8 text-center text-sm text-neutral-500">No riders yet.</p>}
        {riders.map((r) => {
          const s = stats[r.id];
          return (
            <div key={r.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-sm font-semibold truncate">{r.full_name || r.email}</p>
                <p className="text-xs text-neutral-500 truncate">{r.email}{r.phone ? " \u00B7 " + r.phone : ""}</p>
              </div>
              <p className="text-xs text-neutral-500 text-right">
                {s ? s.n + " deliveries" : "0 deliveries"}
                <br />
                {R}{s ? s.cash : 0} cash handled
              </p>
              <button onClick={() => toggle(r)} className={btn2 + (r.is_active ? "" : " text-neutral-400")}>
                {r.is_active ? "Active" : "Paused"}
              </button>
              <button onClick={() => remove(r)} className="text-xs text-red-600 underline">Remove</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CustomerRow({ c, onChange }: { c: Cust; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [orders, setOrders] = useState<MiniOrder[] | null>(null);

  async function expand() {
    const next = !open;
    setOpen(next);
    if (next && orders === null) {
      const { data } = await supabase.from("orders").select("id, order_number, status, total, created_at")
        .eq("user_id", c.id).order("created_at", { ascending: false }).limit(5);
      setOrders((data as MiniOrder[]) ?? []);
    }
  }
  async function block() {
    const verb = c.is_blocked ? "Unblock" : "Block";
    if (!window.confirm(verb + " " + (c.full_name || c.email) + "?")) return;
    const { error } = await supabase.rpc("admin_set_blocked", { p_id: c.id, p_blocked: !c.is_blocked });
    if (error) window.alert(error.message);
    onChange();
  }

  return (
    <div>
      <button onClick={expand} className="w-full flex flex-wrap items-center justify-between gap-3 p-4 text-left hover:bg-neutral-50">
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">
            {c.full_name || c.email}
            {c.role !== "customer" && <span className="ml-2 text-[10px] font-bold bg-neutral-900 text-white rounded px-1.5 py-0.5 uppercase">{c.role}</span>}
            {c.is_blocked && <span className="ml-2 text-[10px] font-bold bg-red-600 text-white rounded px-1.5 py-0.5">BLOCKED</span>}
          </p>
          <p className="text-xs text-neutral-500 truncate">{c.email}{c.phone ? " \u00B7 " + c.phone : ""}</p>
        </div>
        <p className="text-xs text-neutral-500 text-right">{c.orders_count} orders<br />{R}{Number(c.spent)} delivered</p>
      </button>
      {open && (
        <div className="px-4 pb-4 text-sm space-y-3">
          <div className="rounded-lg bg-neutral-50 divide-y divide-neutral-100">
            {orders === null && <p className="p-3 text-neutral-500">Loading...</p>}
            {orders?.length === 0 && <p className="p-3 text-neutral-500">No orders yet.</p>}
            {orders?.map((o) => (
              <div key={o.id} className="flex justify-between p-3">
                <span>#{o.order_number} <span className="text-xs text-neutral-500">{o.status.replace(/_/g, " ")}</span></span>
                <span className="font-semibold">{R}{o.total}</span>
              </div>
            ))}
          </div>
          {c.role !== "admin" && (
            <button onClick={block} className={btn2 + (c.is_blocked ? "" : " text-red-600")}>
              {c.is_blocked ? "Unblock customer" : "Block from ordering"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Customers() {
  const [rows, setRows] = useState<Cust[]>([]);
  const [q, setQ] = useState("");
  const load = () => supabase.rpc("admin_list_customers").then(({ data }) => setRows((data as Cust[]) ?? []));
  useEffect(() => { load(); }, []);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? rows.filter((c) => (c.email + " " + (c.full_name ?? "") + " " + (c.phone ?? "")).toLowerCase().includes(t)) : rows;
  }, [rows, q]);

  return (
    <div>
      <div className="flex items-center gap-2 border border-neutral-200 bg-white rounded-lg px-3 mb-4 max-w-sm">
        <Search size={14} className="text-neutral-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or phone" className="w-full py-2 text-sm outline-none bg-transparent" />
      </div>
      <div className="rounded-xl border border-neutral-200 bg-white divide-y divide-neutral-100">
        {shown.map((c) => <CustomerRow key={c.id} c={c} onChange={load} />)}
        {shown.length === 0 && <p className="p-8 text-center text-sm text-neutral-500">No customers found.</p>}
      </div>
    </div>
  );
}

export default function PeopleTab({ riders, reloadRiders }: { riders: Rider[]; reloadRiders: () => void }) {
  const [sub, setSub] = useState<"riders" | "customers">("riders");
  return (
    <div>
      <div className="flex gap-2 mb-5">
        {(["riders", "customers"] as const).map((k) => (
          <button
            key={k}
            onClick={() => setSub(k)}
            className={"rounded-full px-3.5 py-1.5 text-sm font-semibold border transition capitalize " + (sub === k ? "bg-neutral-900 text-white border-neutral-900" : "bg-white border-neutral-200 text-neutral-600")}
          >
            {k}
          </button>
        ))}
      </div>
      {sub === "riders" ? <Riders riders={riders} reload={reloadRiders} /> : <Customers />}
    </div>
  );
}
