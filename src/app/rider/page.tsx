"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Bike, History, User, Phone, Navigation, MapPin, MessageCircle,
  ChevronDown, CheckCircle2, Wallet, LogOut, Package,
} from "lucide-react";
import { supabase } from "@/lib/supabase"; import dynamic from "next/dynamic"; const RiderMap = dynamic(() => import("@/components/RiderMap"), { ssr: false }); import BrandLoader from "@/components/BrandLoader";
import { useUser } from "@/lib/useUser";

const R = "\u20B9";

type Item = { name: string; unit_label?: string | null; qty: number };
type Active = {
  id: string; order_number: number; status: string; total: number; created_at: string;
  customer_name: string | null; address_text: string; customer_phone: string; notes: string | null;
  delivery_lat: number | null; delivery_lng: number | null; order_items: Item[]; dark_stores?: any;
};
type Done = {
  id: string; order_number: number; total: number; created_at: string;
  customer_name: string | null; address_text: string; customer_phone: string;
  order_items: Item[]; order_status_events: { status: string; created_at: string }[];
};

const timeOf = (d: string | Date) =>
  new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

function dayLabel(d: Date, nowMs: number) {
  const t = new Date(nowMs);
  const y = new Date(nowMs);
  y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

function Actions({ phone, lat, lng }: { phone: string; lat: number | null; lng: number | null }) {
  const btn = "flex items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white font-bold py-2.5 text-sm";
  return (
    <div className="grid grid-cols-3 gap-2">
      <a href={"tel:" + phone} className={btn + " text-green-700"}>
        <Phone size={15} /> Call
      </a>
      <a href={"https://wa.me/91" + phone} target="_blank" rel="noreferrer" className={btn + " text-emerald-700"}>
        <MessageCircle size={15} /> WhatsApp
      </a>
      {lat != null ? (
        <a
          href={"https://www.google.com/maps/dir/?api=1&destination=" + lat + "," + lng}
          target="_blank"
          rel="noreferrer"
          className={btn + " text-violet-700"}
        >
          <Navigation size={15} /> Navigate
        </a>
      ) : (
        <span />
      )}
    </div>
  );
}

export default function RiderPage() {
  const { user, loading } = useUser();
  const [role, setRole] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [tab, setTab] = useState<"active" | "history" | "profile">("active");
  const [active, setActive] = useState<Active[]>([]);
  const [done, setDone] = useState<Done[]>([]);
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState("");
  const [open, setOpen] = useState(""); const [mapId, setMapId] = useState("");
  const [alertMsg, setAlertMsg] = useState("");
  const known = useRef<Set<string> | null>(null);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
  }, []);

  useEffect(() => {
    if (!loading && !user) window.location.href = "/login?next=/rider";
  }, [loading, user]);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("role, full_name, phone").eq("id", user.id).single()
      .then(({ data }) => {
        setRole(data?.role ?? "customer");
        setName(data?.full_name ?? "");
        setPhone(data?.phone ?? "");
      });
  }, [user]);

  const loadActive = useCallback(async () => {
    const { data } = await supabase
      .from("orders")
      .select(
        "id, order_number, status, total, created_at, customer_name, address_text, customer_phone, notes, delivery_lat, delivery_lng, order_items(name, unit_label, qty)"
      )
      .in("status", ["accepted", "packed", "out_for_delivery"])
      .order("created_at", { ascending: true });
    const rows = (data as unknown as Active[]) ?? [];
    if (known.current !== null && rows.some((r) => !known.current!.has(r.id))) {
      setAlertMsg("New delivery assigned to you!");
      try { navigator.vibrate?.([200, 100, 200]); } catch {}
    }
    known.current = new Set(rows.map((r) => r.id));
    setActive(rows);
  }, []);

  const loadDone = useCallback(async () => {
    const { data } = await supabase
      .from("orders")
      .select(
        "id, order_number, total, created_at, customer_name, address_text, customer_phone, order_items(name, unit_label, qty), order_status_events(status, created_at)"
      )
      .eq("status", "delivered")
      .order("created_at", { ascending: false })
      .limit(200);
    setDone((data as unknown as Done[]) ?? []);
  }, []);

  useEffect(() => {
    if (role !== "rider") return;
    loadActive();
    loadDone();
    const ch = supabase
      .channel("rider-orders")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        loadActive();
        loadDone();
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [role, loadActive, loadDone]);

  async function step(id: string, status: string) {
    setBusy(id);
    const { error } = await supabase.rpc("rider_set_status", { p_order: id, p_status: status });
    setBusy("");
    setConfirm("");
    if (error) window.alert(error.message);
    loadActive();
    loadDone();
  }

  async function logout() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  const history = useMemo(
    () =>
      done.map((d) => ({
        ...d,
        at: d.order_status_events.find((e) => e.status === "delivered")?.created_at ?? d.created_at,
      })),
    [done]
  );

  const stats = useMemo(() => {
    if (now === null) return { today: 0, cash: 0, week: 0 };
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const week = new Date(start);
    week.setDate(week.getDate() - 6);
    const today = history.filter((h) => new Date(h.at) >= start);
    return {
      today: today.length,
      cash: today.reduce((s, h) => s + Number(h.total), 0),
      week: history.filter((h) => new Date(h.at) >= week).length,
    };
  }, [history, now]);

  const grouped = useMemo(() => {
    const m = new Map<string, typeof history>();
    history.forEach((h) => {
      const k = new Date(h.at).toDateString();
      m.set(k, [...(m.get(k) ?? []), h]);
    });
    return Array.from(m.entries());
  }, [history]);

  if (loading || !user || role === null) {
    return <BrandLoader />;
  }
  if (role !== "rider") {
    return (
      <div className="min-h-screen bg-[#fafaf7] flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-neutral-600">This page is for delivery partners. Ask the store to add your account as a rider.</p>
        <Link href="/" className="rounded-xl bg-violet-600 text-white font-bold px-6 py-3">Back to shop</Link>
      </div>
    );
  }

  const first = (name || user.email || "Partner").split(/[ @]/)[0];

  const statBox = (label: string, value: string) => (
    <div className="rounded-2xl bg-white/15 px-3 py-3">
      <p className="text-[11px] font-semibold text-white/80">{label}</p>
      <p className="mt-0.5 text-xl font-black">{value}</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#fafaf7] pb-24">
      <header className="bg-gradient-to-br from-violet-700 to-violet-500 text-white px-4 pt-6 pb-5 rounded-b-3xl">
        <div className="max-w-xl mx-auto">
          <div className="flex items-center gap-3"><Link href="/" aria-label="Back to shop" className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition"><ArrowLeft size={18} /></Link><p className="text-sm text-white/80">Delivery partner</p></div>
          <h1 className="text-2xl font-black">Hi, {first}</h1>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {statBox("Delivered today", String(stats.today))}
            {statBox("Cash today", R + stats.cash)}
            {statBox("Last 7 days", String(stats.week))}
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-5">
        {alertMsg && (
          <button
            onClick={() => setAlertMsg("")}
            className="mb-4 w-full rounded-2xl bg-amber-100 text-amber-900 font-bold text-sm px-4 py-3 text-left"
          >
            {alertMsg} <span className="font-normal">(tap to dismiss)</span>
          </button>
        )}

        {tab === "active" && (
          <>
            <h2 className="text-lg font-black mb-3">Active deliveries ({active.length})</h2>
            {active.length === 0 && (
              <div className="bg-white rounded-3xl border border-dashed border-neutral-300 p-10 text-center">
                <Package className="mx-auto text-neutral-300" size={40} />
                <p className="mt-3 font-bold">No deliveries right now</p>
                <p className="text-sm text-neutral-500">New orders will appear here automatically.</p>
              </div>
            )}
            <div className="space-y-4">
              {active.map((o) => (
                <div key={o.id} className="bg-white rounded-3xl border border-neutral-100 shadow-sm p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-black text-lg">Order #{o.order_number}</p>
                      <span
                        className={
                          "text-[11px] font-bold rounded-md px-2 py-0.5 " +
                          (o.status === "out_for_delivery"
                            ? "bg-violet-100 text-violet-700"
                            : o.status === "packed"
                            ? "bg-amber-100 text-amber-700"
                            : "bg-indigo-100 text-indigo-700")
                        }
                      >
                        {o.status === "out_for_delivery" ? "On the way" : o.status === "packed" ? "Ready to pick up" : "Being packed"}
                      </span>
                    </div>
                    <div className="rounded-2xl bg-green-50 text-green-800 px-3 py-2 text-right">
                      <p className="text-[10px] font-bold uppercase">Collect cash</p>
                      <p className="text-xl font-black leading-none">{R}{o.total}</p>
                    </div>
                  </div>

                  <div className="mt-4 rounded-2xl bg-neutral-50 p-3">
                    {null}<p className="text-xs font-bold text-neutral-500">CUSTOMER</p>
                    <p className="font-bold">{o.customer_name || "Customer"}</p>
                    <a href={"tel:" + o.customer_phone} className="mt-1 inline-flex items-center gap-2 text-xl font-black text-violet-700">
                      <Phone size={18} /> +91 {o.customer_phone}
                    </a>
                  </div>

                  <p className="mt-3 flex items-start gap-2 text-sm text-neutral-700">
                    <MapPin size={16} className="text-violet-600 mt-0.5 shrink-0" /> {o.address_text}
                  </p>
                  {o.notes && (
                    <p className="mt-2 text-xs bg-amber-50 text-amber-800 rounded-lg px-3 py-2">Customer note: {o.notes}</p>
                  )}

                  <div className="mt-3 text-sm space-y-0.5">
                    {o.order_items.map((i, n) => (
                      <p key={n}>
                        {i.name} {i.unit_label ? <span className="text-neutral-400">({i.unit_label})</span> : null}{" "}
                        <span className="font-bold">x {i.qty}</span>
                      </p>
                    ))}
                  </div>

                  <div className="mt-4">
                    <Actions phone={o.customer_phone} lat={o.delivery_lat} lng={o.delivery_lng} /><button onClick={() => setMapId(o.id)} className="mt-3 w-full rounded-xl border-2 border-violet-200 bg-violet-50 py-3 font-bold text-violet-700">View delivery map</button>
                  </div>

                  {o.status === "accepted" && (
                    <p className="mt-4 text-center text-sm text-neutral-500">The store is still packing this order.</p>
                  )}
                  {o.status === "packed" && (
                    <button
                      onClick={() => step(o.id, "out_for_delivery")}
                      disabled={busy === o.id}
                      className="mt-4 w-full rounded-xl bg-violet-600 text-white font-bold py-3.5 shadow-lg shadow-violet-200 disabled:opacity-40"
                    >
                      Picked up &middot; Start delivery
                    </button>
                  )}
                  {o.status === "out_for_delivery" &&
                    (confirm === o.id ? (
                      <div className="mt-4 rounded-2xl border-2 border-green-200 bg-green-50 p-4">
                        <p className="font-bold text-green-900">Did you collect {R}{o.total} in cash?</p>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <button
                            onClick={() => step(o.id, "delivered")}
                            disabled={busy === o.id}
                            className="rounded-xl bg-green-600 text-white font-bold py-3 disabled:opacity-40"
                          >
                            Yes, delivered
                          </button>
                          <button onClick={() => setConfirm("")} className="rounded-xl border border-neutral-300 bg-white font-bold py-3">
                            Not yet
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirm(o.id)}
                        className="mt-4 w-full rounded-xl bg-green-600 text-white font-bold py-3.5 shadow-lg shadow-green-200"
                      >
                        Mark as delivered
                      </button>
                    ))}
                </div>
              ))}
            </div>
          </>
        )}

        {tab === "history" && (
          <>
            <h2 className="text-lg font-black mb-3">Delivery history</h2>
            {history.length === 0 && (
              <div className="bg-white rounded-3xl border border-dashed border-neutral-300 p-10 text-center text-sm text-neutral-500">
                <CheckCircle2 className="mx-auto mb-2 text-neutral-300" size={36} />
                Your completed deliveries will show up here.
              </div>
            )}
            <div className="space-y-5">
              {grouped.map(([day, list]) => {
                const total = list.reduce((s, h) => s + Number(h.total), 0);
                return (
                  <section key={day}>
                    <div className="flex items-baseline justify-between mb-2">
                      <p className="font-black">{dayLabel(new Date(day), now ?? 0)}</p>
                      <p className="text-xs text-neutral-500">
                        {list.length} {list.length > 1 ? "deliveries" : "delivery"} &middot; {R}{total} cash
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm divide-y divide-neutral-100">
                      {list.map((h) => {
                        const isOpen = open === h.id;
                        return (
                          <div key={h.id}>
                            <button
                              onClick={() => setOpen(isOpen ? "" : h.id)}
                              className="w-full flex items-center justify-between gap-3 p-4 text-left"
                            >
                              <div className="min-w-0">
                                <p className="font-bold">
                                  Order #{h.order_number}{" "}
                                  <span className="text-xs font-normal text-neutral-500">{timeOf(h.at)}</span>
                                </p>
                                <p className="text-xs text-neutral-500 truncate">{h.customer_name || "Customer"} &middot; {h.address_text}</p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-black">{R}{h.total}</span>
                                <ChevronDown size={16} className={"text-neutral-400 transition " + (isOpen ? "rotate-180" : "")} />
                              </div>
                            </button>
                            {isOpen && (
                              <div className="px-4 pb-4 text-sm space-y-2">
                                <p className="flex items-start gap-2 text-neutral-600">
                                  <MapPin size={15} className="text-violet-600 mt-0.5 shrink-0" /> {h.address_text}
                                </p>
                                <a href={"tel:" + h.customer_phone} className="inline-flex items-center gap-2 font-bold text-violet-700">
                                  <Phone size={14} /> +91 {h.customer_phone}
                                </a>
                                <div className="text-neutral-600">
                                  {h.order_items.map((i, n) => (
                                    <p key={n}>{i.name}{i.unit_label ? " (" + i.unit_label + ")" : ""} <span className="text-neutral-400">x {i.qty}</span></p>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
            {history.length >= 200 && (
              <p className="mt-4 text-center text-xs text-neutral-400">Showing your latest 200 deliveries.</p>
            )}
          </>
        )}

        {tab === "profile" && (
          <>
            <h2 className="text-lg font-black mb-3">Profile</h2>
            <div className="bg-white rounded-3xl border border-neutral-100 shadow-sm p-5">
              <div className="flex items-center gap-3">
                <span className="w-14 h-14 rounded-full bg-violet-100 text-violet-700 font-black text-xl flex items-center justify-center">
                  {first[0]?.toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="font-black text-lg truncate">{name || first}</p>
                  <p className="text-sm text-neutral-500 truncate">{user.email}</p>
                  <p className="text-sm text-neutral-500">{phone ? "+91 " + phone : "No phone added"}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-neutral-50 p-3">
                  <p className="text-[11px] font-semibold text-neutral-500">Deliveries (recent)</p>
                  <p className="text-xl font-black">{history.length}</p>
                </div>
                <div className="rounded-2xl bg-neutral-50 p-3">
                  <p className="text-[11px] font-semibold text-neutral-500 flex items-center gap-1"><Wallet size={12} /> Cash handled</p>
                  <p className="text-xl font-black">{R}{history.reduce((s, h) => s + Number(h.total), 0)}</p>
                </div>
              </div>
              <Link href="/account" className="mt-4 block text-center rounded-xl border border-neutral-200 font-bold py-2.5 text-sm">
                Edit name and phone
              </Link>
            </div>
            <button
              onClick={logout}
              className="mt-5 flex items-center gap-2 text-sm font-bold text-red-600 border border-red-200 rounded-xl px-5 py-2.5 bg-white"
            >
              <LogOut size={16} /> Log out
            </button>
          </>
        )}
      </main>

      {mapId && <RiderMap orderId={mapId} onClose={() => setMapId("")} />}<nav className="fixed bottom-0 inset-x-0 bg-white border-t border-neutral-100 z-50">
        <div className="max-w-xl mx-auto grid grid-cols-3">
          {([
            ["active", "Deliveries", Bike],
            ["history", "History", History],
            ["profile", "Profile", User],
          ] as const).map(([k, label, Icon]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={"flex flex-col items-center gap-0.5 py-3 text-xs font-bold relative " + (tab === k ? "text-violet-700" : "text-neutral-400")}
            >
              <Icon size={22} />
              {label}
              {k === "active" && active.length > 0 && (
                <span className="absolute top-1.5 left-1/2 ml-2 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[10px] flex items-center justify-center">
                  {active.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}















