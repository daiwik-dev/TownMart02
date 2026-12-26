"use client";
import { useCallback, useEffect, useState } from "react";
import ShopHeader from "@/components/ShopHeader";
import OwnerTabs from "@/components/OwnerTabs";
import { sdb } from "@/lib/shopdb";

type Row = { en: string; kn: string };
type Todo = { en: string; source: string };
const MISSING_KEY = "townmart-missing";
const inp = "w-full rounded-xl bg-neutral-100 px-3 py-2.5 text-sm outline-none transition focus:bg-white focus:ring-2 focus:ring-violet-300";

export default function TranslationsPage() {
  const [status, setStatus] = useState<"loading" | "ok" | "denied">("loading");
  const [todo, setTodo] = useState<Todo[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const a = await sdb.rpc("owner_untranslated");
    if (a.error) { setStatus("denied"); return; }
    const all: Row[] = [];
    for (let from = 0; from < 5000; from += 1000) {
      const { data } = await sdb.from("translations").select("en, kn").order("en").range(from, from + 999);
      if (!data) break;
      all.push(...(data as Row[]));
      if (data.length < 1000) break;
    }
    const have = new Set(all.map((r) => r.en.toLowerCase()));
    const fromDb = (a.data ?? []) as Todo[];
    const seen = new Set(fromDb.map((t) => t.en));
    let local: string[] = [];
    try { local = JSON.parse(localStorage.getItem(MISSING_KEY) || "[]") as string[]; } catch {}
    const extra = local.filter((s) => !have.has(s.toLowerCase()) && !seen.has(s)).map((s) => ({ en: s, source: "page text" }));
    setRows(all);
    setTodo([...fromDb, ...extra]);
    setStatus("ok");
  }, []);

  useEffect(() => { load(); }, [load]);

  const forgetLocal = (en: string) => {
    try {
      const old = JSON.parse(localStorage.getItem(MISSING_KEY) || "[]") as string[];
      localStorage.setItem(MISSING_KEY, JSON.stringify(old.filter((s) => s !== en)));
    } catch {}
  };

  const save = async (en: string, fallback?: string) => {
    const kn = (draft[en] ?? fallback ?? "").trim();
    if (!kn) return;
    const { error } = await sdb.from("translations").upsert({ en, kn });
    if (error) { setMsg(error.message); return; }
    setMsg("Saved: " + en);
    forgetLocal(en);
    setTodo((t) => t.filter((x) => x.en !== en));
    setRows((r) => [...r.filter((x) => x.en !== en), { en, kn }].sort((a, b) => a.en.localeCompare(b.en)));
  };

  const skip = (en: string) => {
    forgetLocal(en);
    setTodo((t) => t.filter((x) => x.en !== en));
  };

  const remove = async (en: string) => {
    if (!window.confirm('Delete the translation for "' + en + '"?')) return;
    const { error } = await sdb.from("translations").delete().eq("en", en);
    if (error) { setMsg(error.message); return; }
    setRows((r) => r.filter((x) => x.en !== en));
  };

  const shown = rows.filter((r) => !q || r.en.toLowerCase().includes(q.toLowerCase()) || r.kn.includes(q));

  return (
    <div className="min-h-screen bg-[#fafaf7]">
      <ShopHeader back="/" />
      <main className="mx-auto max-w-4xl px-3 pb-24 sm:px-4">
        <p className="mt-6 text-2xl font-black tracking-tight">Owner dashboard</p>
        <OwnerTabs />

        {status === "loading" && <div className="tm-shimmer mt-5 h-28 rounded-3xl" />}
        {status === "denied" && (
          <div className="mt-8 rounded-2xl bg-amber-50 px-4 py-5 text-center">
            <p className="font-bold text-amber-900">Owner access only</p>
            <p className="mt-1 text-xs text-amber-800">Sign in with the owner or admin account.</p>
          </div>
        )}

        {status === "ok" && (
          <>
            <p className="mt-5 text-sm text-neutral-500">Type the Kannada for every shop, product and category name, and for any sentence on the site. It shows to customers who switch to Kannada. Prices are never changed.</p>
            {msg && <div className="mt-4 rounded-xl bg-violet-50 px-4 py-3 text-sm font-medium text-violet-800">{msg}</div>}

            <section className="mt-6">
              <p className="font-black">To translate ({todo.length})</p>
              <p className="mt-0.5 text-xs text-neutral-500">New product, category and shop names appear here by themselves, plus any English text you spot while browsing in Kannada on this device.</p>
              <div className="mt-3 space-y-2">
                {todo.map((t) => (
                  <div key={t.en} className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-neutral-100">
                    <p className="text-sm font-bold">{t.en}</p>
                    <p className="text-[11px] text-neutral-400">{t.source}</p>
                    <div className="mt-2 flex flex-wrap gap-2 sm:flex-nowrap">
                      <input className={inp} placeholder="Kannada" value={draft[t.en] ?? ""} onChange={(e) => setDraft({ ...draft, [t.en]: e.target.value })} />
                      <button onClick={() => save(t.en)} className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white">Save</button>
                      {t.source === "page text" && (
                        <button onClick={() => skip(t.en)} className="rounded-xl bg-neutral-100 px-3 py-2 text-sm font-bold text-neutral-600">Skip</button>
                      )}
                    </div>
                  </div>
                ))}
                {todo.length === 0 && <p className="rounded-2xl bg-white py-8 text-center text-sm text-neutral-500 ring-1 ring-neutral-100">Nothing to translate right now.</p>}
              </div>
            </section>

            <section className="mt-8">
              <p className="font-black">All translations ({rows.length})</p>
              <input className={inp + " mt-3"} placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
              <div className="mt-3 space-y-2">
                {shown.map((r) => (
                  <div key={r.en} className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-neutral-100">
                    <p className="text-sm font-bold">{r.en}</p>
                    <div className="mt-2 flex flex-wrap gap-2 sm:flex-nowrap">
                      <input className={inp} value={draft[r.en] ?? r.kn} onChange={(e) => setDraft({ ...draft, [r.en]: e.target.value })} />
                      <button onClick={() => save(r.en, r.kn)} className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white">Save</button>
                      <button onClick={() => remove(r.en)} className="rounded-xl bg-red-50 px-3 py-2 text-sm font-bold text-red-600">Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
