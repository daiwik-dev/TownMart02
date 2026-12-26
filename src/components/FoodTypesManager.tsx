"use client";
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { sdb, type FoodType } from "@/lib/shopdb";

const inp = "w-full rounded-lg bg-neutral-100 px-2.5 py-1.5 text-sm outline-none transition focus:bg-white focus:ring-2 focus:ring-violet-300";

export default function FoodTypesManager({ onChanged }: { onChanged?: () => void }) {
  const [types, setTypes] = useState<FoodType[]>([]);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await sdb.from("food_types").select("id, name, emoji, sort_order").order("sort_order").order("name");
    if (error) { setMsg(error.message); return; }
    setTypes((data ?? []) as FoodType[]);
  }, []);

  useEffect(() => { load(); }, [load]);

  const add = async () => {
    const n = name.trim();
    if (!n) return;
    const next = types.reduce((m, t) => Math.max(m, t.sort_order), 0) + 1;
    const { error } = await sdb.from("food_types").insert({ name: n, emoji: emoji.trim() || null, sort_order: next });
    if (error) { setMsg(error.message.includes("duplicate") ? "That type already exists" : error.message); return; }
    setName(""); setEmoji(""); setMsg("");
    await load();
    onChanged?.();
  };

  const saveRow = async (t: FoodType) => {
    if (!t.name.trim()) { await load(); return; }
    const { error } = await sdb.from("food_types").update({ name: t.name.trim(), emoji: t.emoji?.trim() || null }).eq("id", t.id);
    if (error) { setMsg(error.message); await load(); return; }
    setMsg("");
    onChanged?.();
  };

  const move = async (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= types.length) return;
    const arr = [...types];
    [arr[i], arr[j]] = [arr[j], arr[i]];
    setTypes(arr);
    await Promise.all(arr.map((t, idx) => sdb.from("food_types").update({ sort_order: idx + 1 }).eq("id", t.id)));
    await load();
    onChanged?.();
  };

  const remove = async (t: FoodType) => {
    if (!window.confirm('Delete the type "' + t.name + '"? Shops using it will have no type.')) return;
    const { error } = await sdb.from("food_types").delete().eq("id", t.id);
    if (error) { setMsg(error.message); return; }
    await load();
    onChanged?.();
  };

  return (
    <div className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-neutral-100">
      <p className="font-black">Food types</p>
      <p className="mt-0.5 text-xs text-neutral-500">Customers see restaurants grouped in this order.</p>
      {msg && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{msg}</p>}
      <div className="mt-3 space-y-2">
        {types.map((t, i) => (
          <div key={t.id} className="flex items-center gap-1.5">
            <input
              className={inp + " !w-12 text-center"}
              value={t.emoji ?? ""}
              onChange={(e) => setTypes((a) => a.map((x) => (x.id === t.id ? { ...x, emoji: e.target.value } : x)))}
              onBlur={() => saveRow(t)}
              aria-label="Emoji"
            />
            <input
              className={inp}
              value={t.name}
              onChange={(e) => setTypes((a) => a.map((x) => (x.id === t.id ? { ...x, name: e.target.value } : x)))}
              onBlur={() => saveRow(t)}
              aria-label="Type name"
            />
            <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" className="rounded-lg bg-neutral-100 p-1.5 text-neutral-600 disabled:opacity-30"><ArrowUp size={14} /></button>
            <button onClick={() => move(i, 1)} disabled={i === types.length - 1} aria-label="Move down" className="rounded-lg bg-neutral-100 p-1.5 text-neutral-600 disabled:opacity-30"><ArrowDown size={14} /></button>
            <button onClick={() => remove(t)} aria-label="Delete" className="rounded-lg bg-red-50 p-1.5 text-red-600"><Trash2 size={14} /></button>
          </div>
        ))}
        {types.length === 0 && <p className="text-xs text-neutral-400">No types yet.</p>}
      </div>
      <div className="mt-3 flex gap-1.5 border-t border-neutral-100 pt-3">
        <input className={inp + " !w-12 text-center"} placeholder={"\u{1F37D}"} value={emoji} onChange={(e) => setEmoji(e.target.value)} aria-label="Emoji" />
        <input className={inp} placeholder="New type, e.g. Juice centre" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} />
        <button onClick={add} className="rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-bold text-white">Add</button>
      </div>
    </div>
  );
}
