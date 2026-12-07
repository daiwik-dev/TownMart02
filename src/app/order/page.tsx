"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Check, MapPin } from "lucide-react";
import { supabase } from "@/lib/supabase"; import BrandLoader from "@/components/BrandLoader";

type Item = { name: string; unit_label: string | null; price: number; qty: number };
type Order = {
  id: string;
  order_number: number;
  status: string;
  subtotal: number;
  delivery_fee: number;
  discount: number;
  total: number;
  address_text: string;
  customer_phone: string; eta_minutes: number | null;
  order_items: Item[];
};

const STEPS = [
  { k: "placed", t: "Order placed", d: "We received your order" },
  { k: "accepted", t: "Order accepted", d: "The store is getting it ready" },
  { k: "packed", t: "Packed", d: "Your items are packed" },
  { k: "out_for_delivery", t: "On the way", d: "Your rider is heading to you" },
  { k: "delivered", t: "Delivered", d: "Enjoy your order!" },
];

export default function OrderPage() {
  const [order, setOrder] = useState<Order | null>(null);
  const [eta, setEta] = useState(15);
  const [err, setErr] = useState("");

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    if (!id) {
      setErr("Order not found.");
      return;
    }
    supabase
      .from("orders")
      .select(
        "id, order_number, status, subtotal, delivery_fee, discount, total, address_text, customer_phone, eta_minutes, order_items(name, unit_label, price, qty)"
      )
      .eq("id", id)
      .single()
      .then(({ data, error }) => {
        if (error || !data) setErr("We could not find this order. Please log in and check your account.");
        else setOrder(data as unknown as Order);
      });
    supabase
      .from("store_settings")
      .select("eta_minutes")
      .single()
      .then(({ data }) => data && setEta(data.eta_minutes));

    const ch = supabase
      .channel("order-" + id)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "orders", filter: "id=eq." + id },
        (p) => setOrder((o) => (o ? { ...o, status: (p.new as { status: string }).status } : o))
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  if (err) {
    return (
      <div className="min-h-screen bg-[#fafaf7] flex flex-col items-center justify-center gap-4 p-6">
        <p className="text-neutral-600">{err}</p>
        <Link href="/" className="rounded-xl bg-violet-600 text-white font-bold px-6 py-3">
          Back to shop
        </Link>
      </div>
    );
  }
  if (!order) return <BrandLoader />;

  const cancelled = order.status === "cancelled";
  const idx = STEPS.findIndex((s) => s.k === order.status);

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <main className="max-w-2xl mx-auto px-4 py-8 pb-16">
        <div className="text-center">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 16 }}
            className={
              "mx-auto w-20 h-20 rounded-full flex items-center justify-center text-white shadow-xl " +
              (cancelled ? "bg-red-500 shadow-red-200" : "bg-green-500 shadow-green-200")
            }
          >
            <Check size={42} strokeWidth={3} />
          </motion.div>
          <h1 className="mt-5 text-3xl font-black">{cancelled ? "Order cancelled" : "Order placed!"}</h1>
          <p className="mt-1 text-neutral-600">
            Order #{order.order_number}
            {!cancelled && order.status !== "delivered" && " \u00B7 arriving in about " + (order.eta_minutes ?? eta) + " minutes"}
          </p>
        </div>

        {!cancelled && (
          <section className="mt-8 bg-white rounded-3xl border border-neutral-100 shadow-sm p-6">
            <ol className="space-y-0">
              {STEPS.map((s, i) => {
                const reached = i <= idx;
                const current = i === idx;
                return (
                  <li key={s.k} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <span
                        className={
                          "w-7 h-7 rounded-full flex items-center justify-center text-white " +
                          (reached ? "bg-violet-600" : "bg-neutral-200") +
                          (current ? " ring-4 ring-violet-100" : "")
                        }
                      >
                        {reached && <Check size={14} strokeWidth={3} />}
                      </span>
                      {i < STEPS.length - 1 && (
                        <span className={"w-0.5 h-9 " + (i < idx ? "bg-violet-600" : "bg-neutral-200")} />
                      )}
                    </div>
                    <div className="pb-5">
                      <p className={"font-bold " + (reached ? "" : "text-neutral-400")}>{s.t}</p>
                      <p className="text-xs text-neutral-500">{s.d}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        <section className="mt-5 bg-white rounded-3xl border border-neutral-100 shadow-sm p-6 text-sm">
          <p className="flex items-start gap-2 text-neutral-600">
            <MapPin size={16} className="text-violet-600 mt-0.5 shrink-0" />
            <span>
              {order.address_text}
              <br />
              <span className="text-xs text-neutral-500">Phone: {order.customer_phone}</span>
            </span>
          </p>
          <div className="mt-4 pt-4 border-t border-neutral-100 space-y-2">
            {order.order_items.map((i, n) => (
              <div key={n} className="flex justify-between gap-3">
                <span>
                  {i.name}{i.unit_label ? " (" + i.unit_label + ")" : ""} <span className="text-neutral-400">x {i.qty}</span>
                </span>
                <span className="font-semibold">{"\u20B9"}{i.price * i.qty}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-neutral-100 space-y-1.5">
            <div className="flex justify-between text-neutral-600">
              <span>Items total</span>
              <span>{"\u20B9"}{order.subtotal}</span>
            </div>
            <div className="flex justify-between text-neutral-600">
              <span>Delivery fee</span>
              <span>{order.delivery_fee === 0 ? "FREE" : "\u20B9" + order.delivery_fee}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-green-700">
                <span>Discount</span>
                <span>-{"\u20B9"}{order.discount}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-black pt-2">
              <span>Pay on delivery</span>
              <span>{"\u20B9"}{order.total}</span>
            </div>
          </div>
        </section>

        <div className="mt-6 flex gap-3">
          <Link href="/" className="flex-1 text-center rounded-xl bg-violet-600 text-white font-bold py-3">
            Continue shopping
          </Link>
          <Link href="/account" className="flex-1 text-center rounded-xl bg-white border border-neutral-200 font-bold py-3">
            My orders
          </Link>
        </div>
      </main>
    </div>
  );
}






