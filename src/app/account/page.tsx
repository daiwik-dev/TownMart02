"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MapPin, Plus, Trash2, LogOut, Package } from "lucide-react";
import { supabase } from "@/lib/supabase"; import BrandLoader from "@/components/BrandLoader";
import { useUser } from "@/lib/useUser";

type Addr = {
  id: string;
  label: string;
  full_address: string;
  landmark: string | null;
  phone: string;
  is_default: boolean;
};
type Order = { id: string; order_number: number; status: string; total: number; created_at: string };

const STATUS: Record<string, { t: string; c: string }> = {
  placed: { t: "Placed", c: "bg-blue-100 text-blue-700" },
  accepted: { t: "Accepted", c: "bg-indigo-100 text-indigo-700" },
  packed: { t: "Packed", c: "bg-amber-100 text-amber-700" },
  out_for_delivery: { t: "On the way", c: "bg-violet-100 text-violet-700" },
  delivered: { t: "Delivered", c: "bg-green-100 text-green-700" },
  cancelled: { t: "Cancelled", c: "bg-red-100 text-red-700" },
};

export default function AccountPage() {
  const { user, loading: authLoading } = useUser();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("customer");
  const [addrs, setAddrs] = useState<Addr[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) window.location.href = "/login?next=/account";
  }, [authLoading, user]);

  const load = useCallback(async () => {
    if (!user) return;
    const [p, a, o] = await Promise.all([
      supabase.from("profiles").select("full_name, phone, role").eq("id", user.id).single(),
      supabase
        .from("addresses")
        .select("id, label, full_address, landmark, phone, is_default")
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("orders")
        .select("id, order_number, status, total, created_at")
        .order("created_at", { ascending: false })
        .limit(10),
    ]);
    if (p.data) {
      setName(p.data.full_name ?? "");
      setPhone(p.data.phone ?? "");
      setRole(p.data.role ?? "customer");
    }
    setAddrs((a.data as Addr[]) ?? []);
    setOrders((o.data as Order[]) ?? []);
    setReady(true);
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveProfile() {
    if (!user) return;
    setNote("");
    if (phone && !/^\d{10}$/.test(phone)) {
      setNote("Phone number must be 10 digits.");
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: name.trim(), phone: phone || null })
      .eq("id", user.id);
    setSaving(false);
    setNote(error ? error.message : "Saved!");
  }

  async function makeDefault(id: string) {
    await supabase.rpc("set_default_address", { p_id: id });
    load();
  }

  async function removeAddr(id: string) {
    if (!window.confirm("Delete this address?")) return;
    await supabase.from("addresses").delete().eq("id", id);
    load();
  }

  async function logout() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  if (authLoading || !user) {
    return <BrandLoader />;
  }

  return (
    <main className="min-h-screen bg-[#fafaf7]">
      <div className="max-w-3xl mx-auto px-4 py-5 pb-16">
        <Link href="/" className="inline-flex items-center gap-1 text-sm font-semibold">
          <ArrowLeft size={16} /> Back to shop
        </Link>
        <h1 className="mt-3 text-3xl font-black">My account</h1>

        <section className="mt-5 bg-white rounded-3xl border border-neutral-100 shadow-sm p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-full bg-violet-100 text-violet-700 font-black text-lg flex items-center justify-center">
              {(name || user.email || "U")[0].toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="font-bold truncate">{user.email}</p>
              {role === "admin" && (
                <Link href="/admin" className="text-[11px] font-bold bg-black text-white rounded-md px-2 py-1">OPEN ADMIN PANEL</Link>
              )}
            </div>
          </div>

          <div className="mt-5 grid sm:grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-bold text-neutral-500 mb-1.5">NAME</p>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-violet-600"
              />
            </div>
            <div>
              <p className="text-xs font-bold text-neutral-500 mb-1.5">PHONE</p>
              <input
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                placeholder="10 digit number"
                className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-violet-600"
              />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={saveProfile}
              disabled={saving}
              className="rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold px-5 py-2.5 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
            {note && <span className="text-sm text-neutral-600">{note}</span>}
          </div>
        </section>

        <section className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-black">Saved addresses</h2>
            <Link
              href="/address"
              className="flex items-center gap-1 rounded-full bg-violet-600 text-white text-sm font-bold px-4 py-2"
            >
              <Plus size={16} /> Add new
            </Link>
          </div>

          {ready && addrs.length === 0 && (
            <div className="bg-white rounded-2xl border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">
              No addresses yet. Add one so we know where to deliver.
            </div>
          )}

          <div className="space-y-3">
            {addrs.map((a) => (
              <div key={a.id} className="bg-white rounded-2xl border border-neutral-100 p-4 flex gap-3">
                <MapPin size={20} className="text-violet-600 mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold flex items-center gap-2">
                    {a.label}
                    {a.is_default && (
                      <span className="text-[10px] font-bold bg-violet-100 text-violet-700 rounded-md px-1.5 py-0.5">
                        DEFAULT
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-neutral-600 mt-0.5">{a.full_address}</p>
                  {a.landmark && <p className="text-xs text-neutral-500">Landmark: {a.landmark}</p>}
                  <p className="text-xs text-neutral-500 mt-0.5">Phone: {a.phone}</p>
                  <div className="mt-2 flex gap-4 text-sm font-semibold">
                    {!a.is_default && (
                      <button onClick={() => makeDefault(a.id)} className="text-violet-600">
                        Make default
                      </button>
                    )}
                    <button onClick={() => removeAddr(a.id)} className="flex items-center gap-1 text-red-600">
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-black mb-3">Recent orders</h2>
          {ready && orders.length === 0 && (
            <div className="bg-white rounded-2xl border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">
              <Package className="mx-auto mb-2 text-neutral-400" />
              No orders yet.
            </div>
          )}
          <div className="space-y-3">
            {orders.map((o) => {
              const st = STATUS[o.status] ?? { t: o.status, c: "bg-neutral-100 text-neutral-700" };
              return (
                <div key={o.id} className="bg-white rounded-2xl border border-neutral-100 p-4 flex items-center justify-between">
                  <div>
                    <p className="font-bold">Order #{o.order_number}</p>
                    <p className="text-xs text-neutral-500">
                      {new Date(o.created_at).toLocaleString("en-IN", {
                        day: "numeric",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold">{"\u20B9"}{o.total}</p>
                    <span className={"text-[11px] font-bold rounded-md px-2 py-0.5 " + st.c}>{st.t}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <button
          onClick={logout}
          className="mt-10 flex items-center gap-2 text-sm font-bold text-red-600 border border-red-200 rounded-xl px-5 py-2.5 bg-white"
        >
          <LogOut size={16} /> Log out
        </button>
      </div>
    </main>
  );
}



