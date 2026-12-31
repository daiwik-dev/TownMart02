"use client";
import { useEffect, useState } from "react";
import { BellOff, BellRing } from "lucide-react";
import { sdb } from "@/lib/shopdb";
import { refreshPaused } from "@/lib/paused";

const inp = "w-full rounded-xl bg-white px-3 py-2.5 text-sm outline-none ring-1 ring-neutral-200 transition focus:ring-2 focus:ring-violet-300";

export default function OrdersSwitch() {
  const [paused, setPaused] = useState<boolean | null>(null);
  const [msg, setMsg] = useState("");
  const [msgKn, setMsgKn] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    sdb.from("store_settings").select("orders_paused, pause_message, pause_message_kn").eq("id", 1).maybeSingle().then(({ data }) => {
      if (!data) return;
      setPaused(!!data.orders_paused);
      setMsg((data.pause_message as string) ?? "");
      setMsgKn((data.pause_message_kn as string) ?? "");
    });
  }, []);

  const apply = async (next: boolean) => {
    if (next && paused === false && !window.confirm("Turn OFF orders? Customers can still browse everything, but nobody can order until you turn it back on.")) return;
    setBusy(true);
    const { error } = await sdb.rpc("owner_set_orders_paused", { p_paused: next, p_message: msg, p_message_kn: msgKn });
    setBusy(false);
    if (error) { setNote(error.message); return; }
    setPaused(next);
    setNote(next ? "Orders are OFF. Customers see your notice." : "Orders are ON.");
    refreshPaused();
  };

  if (paused === null) return null;

  return (
    <section className={"mt-4 rounded-3xl p-4 shadow-sm ring-1 " + (paused ? "bg-red-50 ring-red-200" : "bg-white ring-neutral-100")}>
      <div className="flex flex-wrap items-center gap-3">
        <span className={"flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl " + (paused ? "bg-red-100 text-red-700" : "bg-green-50 text-green-700")}>
          {paused ? <BellOff size={22} /> : <BellRing size={22} />}
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <p className="font-black">Customer orders: {paused ? "OFF" : "ON"}</p>
          <p className="text-xs text-neutral-500">
            {paused ? "Customers can browse but cannot order. They see a notice." : "Customers can order normally."}
          </p>
        </div>
        <button
          onClick={() => apply(!paused)}
          disabled={busy}
          className={"w-full rounded-xl px-5 py-2.5 text-sm font-black text-white transition disabled:opacity-60 sm:w-auto " + (paused ? "bg-green-600 shadow-lg shadow-green-100" : "bg-red-600 shadow-lg shadow-red-100")}
        >
          {paused ? "Turn on orders" : "Turn off orders"}
        </button>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <input className={inp} placeholder="Notice in English (optional)" value={msg} onChange={(e) => setMsg(e.target.value)} />
        <input className={inp} placeholder="Notice in Kannada (optional)" value={msgKn} onChange={(e) => setMsgKn(e.target.value)} />
      </div>
      {paused && (
        <button onClick={() => apply(true)} disabled={busy} className="mt-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-red-700 ring-1 ring-red-200">
          Update notice
        </button>
      )}
      {note && <p className="mt-2 text-xs font-bold text-neutral-600">{note}</p>}
    </section>
  );
}
