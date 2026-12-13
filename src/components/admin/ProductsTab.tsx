"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { R, inp, btn, btn2, Field, Switch, Modal, ImageUpload, slugify, pctOff } from "./ui";
import { fmtWeight, perLabel, bigUnit, AMOUNTS, type Unit } from "@/lib/weight";

type Cat = { id: string; name: string; parent_id: string | null };
type StoreRow = { id: string; name: string };
type Hl = { k: string; v: string };
type Opt = { amount: number; price: number; mrp: number | null };
type FormOpt = { amount: string; price: string; mrp: string };
type Prod = {
  id: string; category_id: string; name: string; brand: string | null; unit_label: string | null; description: string | null;
  image_url: string | null; images: string[]; highlights: Hl[]; variant_group: string | null;
  price: number; regular_price: number; mrp: number | null; is_active: boolean; stock: number;
  sold_by_weight: boolean; measure_unit: Unit; allow_custom: boolean; options: Opt[];
  tags: string[]; delivery_charge: number;
};

const thumb = "w-12 h-12 rounded-lg bg-neutral-100 overflow-hidden shrink-0 flex items-center justify-center";
const list = "rounded-xl border border-neutral-200 bg-white divide-y divide-neutral-100";
const SUGGEST = ["Best Seller", "Customers' Choice", "New Arrival", "Fresh Today", "Limited Stock", "Festival Special", "Value Pack"];

const uuid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 3) | 8).toString(16);
      });

function orderedCats(cats: Cat[]) {
  const roots = cats.filter((c) => !c.parent_id || !cats.some((x) => x.id === c.parent_id));
  return roots.flatMap((r) => [r, ...cats.filter((c) => c.parent_id === r.id)]);
}
const catLabel = (c: Cat, cats: Cat[]) => {
  const par = c.parent_id ? cats.find((x) => x.id === c.parent_id) : null;
  return par ? par.name + " \u203A " + c.name : c.name;
};
const hlToText = (h: Hl[]) => h.map((x) => x.k + ": " + x.v).join("\n");
const textToHl = (t: string): Hl[] =>
  t.split("\n").flatMap((line) => {
    const i = line.indexOf(":");
    if (i < 1) return [];
    const k = line.slice(0, i).trim();
    const v = line.slice(i + 1).trim();
    return k && v ? [{ k, v }] : [];
  });

function ProductForm({ init, cats, stores, rows, onClose, onSaved, onEdit }: {
  init: Partial<Prod>; cats: Cat[]; stores: StoreRow[]; rows: Prod[]; onClose: () => void; onSaved: () => void; onEdit: (p: Partial<Prod>) => void;
}) {
  const [f, setF] = useState({
    name: init.name ?? "",
    brand: init.brand ?? "",
    category_id: init.category_id ?? orderedCats(cats)[0]?.id ?? "",
    unit_label: init.unit_label ?? "",
    description: init.description ?? "",
    image_url: init.image_url ?? "",
    images: init.images ?? [],
    details: hlToText(init.highlights ?? []),
    mrp: init.mrp != null ? String(init.mrp) : "",
    price: init.regular_price != null ? String(init.regular_price) : "",
    is_active: init.is_active ?? true,
    weight: init.sold_by_weight ?? false,
    unit: (init.measure_unit ?? "g") as Unit,
    custom: init.allow_custom ?? true,
    tags: init.tags ?? [],
    dcharge: init.delivery_charge ? String(init.delivery_charge) : "",
  });
  const [tagInput, setTagInput] = useState("");
  const [opts, setOpts] = useState<FormOpt[]>(() =>
    (init.options ?? []).map((o) => ({ amount: String(o.amount), price: String(o.price), mrp: o.mrp == null ? "" : String(o.mrp) }))
  );
  const [stocks, setStocks] = useState<Record<string, string>>({});
  const [stocksLoaded, setStocksLoaded] = useState(!init.id);
  const [allStock, setAllStock] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string | boolean | string[]) => setF((x) => ({ ...x, [k]: v } as typeof f));
  const setOpt = (n: number, k: keyof FormOpt, v: string) =>
    setOpts((o) => o.map((x, i) => (i === n ? { ...x, [k]: v } : x)));
  const addOpt = () => {
    const used = new Set(opts.map((o) => Number(o.amount)));
    const next = AMOUNTS.find((a) => !used.has(a)) ?? 500;
    setOpts((o) => [...o, { amount: String(next), price: "", mrp: "" }]);
  };

  useEffect(() => {
    if (!init.id) return;
    let live = true;
    supabase.from("store_inventory").select("store_id, stock").eq("product_id", init.id).then(({ data }) => {
      if (!live) return;
      const m: Record<string, string> = {};
      ((data as any[]) ?? []).forEach((r) => {
        m[r.store_id] = String(init.sold_by_weight ? Number(r.stock) / 1000 : Number(r.stock));
      });
      setStocks(m);
      setStocksLoaded(true);
    });
    return () => {
      live = false;
    };
  }, [init.id, init.sold_by_weight]);

  function addTag(raw: string) {
    const t = raw.trim().replace(/\s+/g, " ");
    if (!t) return;
    if (t.length > 24) return setErr("A tag can be at most 24 characters.");
    if (f.tags.length >= 3) return setErr("You can add up to 3 tags per product.");
    if (f.tags.some((x) => x.toLowerCase() === t.toLowerCase())) return;
    setErr("");
    set("tags", [...f.tags, t]);
    setTagInput("");
  }

  const regular = Number(f.price);
  const mrp = f.mrp.trim() === "" ? null : Number(f.mrp);
  const off = pctOff(mrp, regular);
  const festival = init.price != null && init.regular_price != null && init.price < init.regular_price;
  const siblings = init.variant_group ? rows.filter((r) => r.variant_group === init.variant_group && r.id !== init.id) : [];
  const isSized = !!init.variant_group;
  const dch = f.dcharge.trim() === "" ? 0 : Number(f.dcharge);
  const stockUnit = f.weight ? (f.unit === "ml" ? "L" : "kg") : "pcs";

  async function save() {
    setErr("");
    if (!f.name.trim()) return setErr("Enter a product name.");
    if (!f.category_id) return setErr("Choose a category first (add one in the Categories section).");
    if (!(dch >= 0 && dch <= 1000)) return setErr("The delivery charge must be between 0 and 1000.");

    let regularV = Number(f.price);
    let mrpV: number | null = f.mrp.trim() === "" ? null : Number(f.mrp);
    let optRows: Opt[] = [];

    if (f.weight) {
      optRows = opts.map((o) => ({
        amount: Number(o.amount),
        price: Number(o.price),
        mrp: o.mrp.trim() === "" ? null : Number(o.mrp),
      }));
      if (optRows.length === 0) return setErr("Add at least one amount with its price.");
      if (optRows.some((o) => !(o.amount >= 50) || !(o.price > 0))) return setErr("Every amount needs a price above 0.");
      if (new Set(optRows.map((o) => o.amount)).size !== optRows.length) return setErr("Each amount can be added only once.");
      const sorted = [...optRows].sort((a, b) => a.amount - b.amount);
      const ref = sorted.find((o) => o.amount === 1000) ?? sorted[sorted.length - 1];
      regularV = Math.round(((ref.price * 1000) / ref.amount) * 100) / 100;
      mrpV = ref.mrp === null ? null : Math.round(((ref.mrp * 1000) / ref.amount) * 100) / 100;
    } else {
      if (isSized && !f.unit_label.trim()) return setErr("Enter this size, like 248 g.");
      if (f.price.trim() === "" || !(regularV >= 0)) return setErr("Enter the FlashCart price.");
    }

    const upserts: { store_id: string; stock: number }[] = [];
    const clears: string[] = [];
    for (const s of stores) {
      const raw = (stocks[s.id] ?? "").trim();
      if (raw === "") {
        clears.push(s.id);
        continue;
      }
      const n = Number(raw);
      if (f.weight) {
        if (!(n >= 0)) return setErr("Stock at " + s.name + " must be a number of " + stockUnit + ", 0 or more.");
        upserts.push({ store_id: s.id, stock: Math.round(n * 1000) });
      } else {
        if (!Number.isInteger(n) || n < 0) return setErr("Stock at " + s.name + " must be a whole number, 0 or more.");
        upserts.push({ store_id: s.id, stock: n });
      }
    }

    setBusy(true);
    const body = {
      category_id: f.category_id,
      name: f.name.trim(),
      brand: f.brand.trim() || null,
      unit_label: f.weight ? perLabel(f.unit) : f.unit_label.trim() || null,
      description: f.description.trim() || null,
      image_url: f.image_url || null,
      images: f.images,
      highlights: textToHl(f.details),
      mrp: mrpV,
      regular_price: regularV,
      is_active: f.is_active,
      sold_by_weight: f.weight,
      measure_unit: f.unit,
      allow_custom: f.custom,
      tags: f.tags,
      delivery_charge: dch,
    };
    let id = init.id;
    if (id) {
      const { error } = await supabase.from("products").update(body).eq("id", id);
      if (error) { setBusy(false); return setErr(error.message); }
    } else {
      const { data, error } = await supabase
        .from("products")
        .insert({ ...body, price: regularV, slug: slugify(f.name), variant_group: init.variant_group ?? null })
        .select("id")
        .single();
      if (error || !data) { setBusy(false); return setErr(error?.message ?? "Could not save."); }
      id = data.id as string;
    }

    if (upserts.length > 0) {
      const up = await supabase.from("store_inventory").upsert(
        upserts.map((u) => ({ store_id: u.store_id, product_id: id, stock: u.stock, updated_at: new Date().toISOString() })),
        { onConflict: "store_id,product_id" }
      );
      if (up.error) { setBusy(false); return setErr(up.error.message); }
    }
    if (clears.length > 0) {
      const del0 = await supabase.from("store_inventory").delete().eq("product_id", id).in("store_id", clears);
      if (del0.error) { setBusy(false); return setErr(del0.error.message); }
    }

    const del = await supabase.from("product_weight_options").delete().eq("product_id", id);
    if (del.error) { setBusy(false); return setErr(del.error.message); }
    if (f.weight) {
      const ins = await supabase.from("product_weight_options").insert(
        optRows.map((o, n) => ({ product_id: id, amount: o.amount, price: o.price, mrp: o.mrp, sort_order: n }))
      );
      if (ins.error) { setBusy(false); return setErr(ins.error.message); }
    }
    setBusy(false);
    onSaved();
  }

  async function addSize() {
    if (!init.id) return;
    setErr("");
    let g = init.variant_group ?? null;
    if (!g) {
      g = uuid();
      const { error } = await supabase.from("products").update({ variant_group: g }).eq("id", init.id);
      if (error) return setErr(error.message);
    }
    onEdit({
      category_id: init.category_id, name: init.name, brand: init.brand, description: init.description,
      image_url: init.image_url, images: init.images, highlights: init.highlights, variant_group: g,
      tags: init.tags, delivery_charge: init.delivery_charge,
      is_active: true, stock: 0, sold_by_weight: false, measure_unit: "g", allow_custom: true, options: [],
    });
  }

  async function remove() {
    if (!init.id || !window.confirm("Delete this product permanently?")) return;
    const { error } = await supabase.from("products").delete().eq("id", init.id);
    if (error) {
      setErr(/foreign key|violates/i.test(error.message)
        ? "This product has past orders, so it cannot be deleted. Turn off Visible to hide it instead."
        : error.message);
    } else onSaved();
  }

  const slots = f.images.length < 4 ? [...f.images, ""] : f.images;

  return (
    <Modal title={init.id ? "Edit product" : isSized ? "Add another size" : "Add product"} onClose={onClose}>
      <div className="space-y-4">
        <div>
          <p className="text-xs font-semibold text-neutral-500 mb-2">Main photo</p>
          <ImageUpload value={f.image_url} onChange={(v) => set("image_url", v)} folder="products" />
        </div>
        <div>
          <p className="text-xs font-semibold text-neutral-500 mb-2">More photos (up to 4, shown as a gallery)</p>
          <div className="flex flex-wrap gap-3">
            {slots.map((u, n) => (
              <ImageUpload
                key={n + u}
                value={u}
                folder="products"
                onChange={(v) =>
                  set("images", v === "" ? f.images.filter((_, k) => k !== n) : n < f.images.length ? f.images.map((x, k) => (k === n ? v : x)) : [...f.images, v])
                }
              />
            ))}
          </div>
        </div>

        <Field label="Name"><input className={inp} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Onion" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Brand"><input className={inp} value={f.brand} onChange={(e) => set("brand", e.target.value)} placeholder="Optional" /></Field>
          {!f.weight && (
            <Field label={isSized ? "Size (net weight)" : "Unit / net weight"}>
              <input className={inp} value={f.unit_label} onChange={(e) => set("unit_label", e.target.value)} placeholder="248 g" />
            </Field>
          )}
        </div>

        <div>
          <p className="text-xs font-semibold text-neutral-500 mb-2">Tags (shown as purple badges, up to 3)</p>
          {f.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {f.tags.map((t) => (
                <span key={t} className="inline-flex items-center gap-1 rounded-md bg-violet-600 text-white text-[11px] font-bold px-2 py-1">
                  {t}
                  <button type="button" aria-label={"Remove " + t} onClick={() => set("tags", f.tags.filter((x) => x !== t))}>
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <input
              className={inp}
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTag(tagInput);
                }
              }}
              placeholder="Type a tag, for example Best Seller"
            />
            <button type="button" className={btn2} onClick={() => addTag(tagInput)}>Add</button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SUGGEST.filter((t) => !f.tags.some((x) => x.toLowerCase() === t.toLowerCase())).map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => addTag(t)}
                className="rounded-md border border-violet-200 text-violet-700 text-[11px] font-semibold px-2 py-1 hover:bg-violet-50"
              >
                + {t}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl bg-neutral-50 px-3 py-2.5">
          <div>
            <p className="text-sm font-semibold">Sold loose (by weight or volume)</p>
            <p className="text-xs text-neutral-500">For vegetables, fruit, milk, curd. You set the price for each amount.</p>
          </div>
          <Switch on={f.weight} onChange={(v) => set("weight", v)} />
        </div>

        <Field label="Category" hint="Pick a sub-category if the product belongs in one">
          <select className={inp} value={f.category_id} onChange={(e) => set("category_id", e.target.value)}>
            {orderedCats(cats).map((c) => <option key={c.id} value={c.id}>{catLabel(c, cats)}</option>)}
          </select>
        </Field>

        {f.weight ? (
          <div className="rounded-xl border border-neutral-200 p-3 space-y-3">
            <Field label="Measured in">
              <select className={inp} value={f.unit} onChange={(e) => set("unit", e.target.value)}>
                <option value="g">Weight (grams / kg), for vegetables and fruit</option>
                <option value="ml">Volume (ml / litres), for milk, curd and dairy</option>
              </select>
            </Field>
            <div>
              <p className="text-xs font-semibold text-neutral-500 mb-2">Price for each amount</p>
              <div className="space-y-2">
                {opts.map((o, n) => {
                  const cur = Number(o.amount);
                  const amounts = AMOUNTS.includes(cur) ? AMOUNTS : [...AMOUNTS, cur].sort((a, b) => a - b);
                  return (
                    <div key={n} className="grid grid-cols-[1.1fr_1fr_1fr_auto] gap-2 items-center">
                      <select className={inp} value={o.amount} onChange={(e) => setOpt(n, "amount", e.target.value)}>
                        {amounts.map((a) => <option key={a} value={a}>{fmtWeight(a, f.unit)}</option>)}
                      </select>
                      <input className={inp} inputMode="decimal" placeholder="Your price" value={o.price} onChange={(e) => setOpt(n, "price", e.target.value)} />
                      <input className={inp} inputMode="decimal" placeholder="Mall price" value={o.mrp} onChange={(e) => setOpt(n, "mrp", e.target.value)} />
                      <button type="button" aria-label="Remove" onClick={() => setOpts((x) => x.filter((_, i) => i !== n))} className="p-1.5">
                        <X size={16} className="text-neutral-400" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <button type="button" onClick={addOpt} className={btn2 + " mt-2 w-full"}>+ Add an amount</button>
              <p className="mt-1 text-[11px] text-neutral-400">Mall price is optional. If it is not higher than your price, no discount is shown for that amount.</p>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Allow a custom amount</p>
                <p className="text-xs text-neutral-500">Priced at your 1 {bigUnit(f.unit)} rate (or the largest amount if there is no 1 {bigUnit(f.unit)}).</p>
              </div>
              <Switch on={f.custom} onChange={(v) => set("custom", v)} />
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mall price" hint="MRP, optional"><input className={inp} inputMode="decimal" value={f.mrp} onChange={(e) => set("mrp", e.target.value)} placeholder="50" /></Field>
              <Field label="FlashCart price"><input className={inp} inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} placeholder="40" /></Field>
            </div>
            <div className="rounded-xl bg-neutral-50 p-3">
              <p className="text-xs text-neutral-500">Customers will see</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-base font-bold">{R}{f.price || 0}</span>
                {off > 0 && (
                  <>
                    <span className="text-sm text-neutral-400 line-through">{R}{mrp}</span>
                    <span className="text-[11px] font-bold bg-violet-600 text-white rounded px-1.5 py-0.5">{off}% OFF</span>
                  </>
                )}
              </div>
              {mrp !== null && mrp <= regular && <p className="mt-1 text-xs text-neutral-500">No discount is shown because the mall price is not higher than yours.</p>}
              {festival && <p className="mt-1 text-xs text-amber-700">A festival offer is live, so shoppers currently pay {R}{init.price}.</p>}
            </div>
          </>
        )}

        <div className="rounded-xl border-2 border-violet-200 bg-violet-50 p-3 space-y-2">
          <p className="text-sm font-bold text-violet-900">Delivery charge for this product</p>
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-violet-900">{R}</span>
            <input className={inp} inputMode="decimal" value={f.dcharge} onChange={(e) => set("dcharge", e.target.value)} placeholder="0 (no extra charge)" />
          </div>
          <p className="text-xs text-violet-800">
            {dch > 0
              ? "Customers will see: \"Delivery charge " + R + dch + " for this item\" on the product page, and it is added to their delivery fee."
              : "Leave empty or 0 for no extra charge. If you set one, customers see it when they open the product."}
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 p-3 space-y-2">
          <p className="text-sm font-semibold">Stock at each dark store</p>
          <p className="text-xs text-neutral-500">
            Leave a store empty if it does not sell this product. Customers near a store only see the products that store has.
          </p>
          {stores.length === 0 ? (
            <p className="text-xs text-amber-700">Add a dark store first (Admin, Delivery, Dark stores).</p>
          ) : !stocksLoaded ? (
            <p className="text-xs text-neutral-500">Loading stock...</p>
          ) : (
            <>
              <div className="flex gap-2">
                <input className={inp} inputMode="decimal" placeholder={"Same stock for all stores (" + stockUnit + ")"} value={allStock} onChange={(e) => setAllStock(e.target.value)} />
                <button type="button" className={btn2} onClick={() => setStocks(Object.fromEntries(stores.map((s) => [s.id, allStock])))}>Apply to all</button>
              </div>
              {stores.map((s) => (
                <div key={s.id} className="flex items-center gap-3">
                  <span className="flex-1 min-w-0 truncate text-sm">{s.name}</span>
                  <input
                    className={inp + " !w-28"}
                    inputMode="decimal"
                    placeholder="not sold"
                    value={stocks[s.id] ?? ""}
                    onChange={(e) => setStocks((x) => ({ ...x, [s.id]: e.target.value }))}
                  />
                  <span className="w-8 text-xs text-neutral-500">{stockUnit}</span>
                </div>
              ))}
            </>
          )}
        </div>

        <Field label="Product details (optional)" hint="One per line as  Label: value  (shown in a table on the product page)">
          <textarea className={inp} rows={3} value={f.details} onChange={(e) => set("details", e.target.value)} placeholder={"Shelf life: 6 months\nDietary preference: Veg"} />
        </Field>
        <Field label="Description (optional)">
          <textarea className={inp} rows={2} value={f.description} onChange={(e) => set("description", e.target.value)} />
        </Field>

        {!f.weight && (init.id || isSized) && (
          <div className="rounded-xl border border-neutral-200 p-3">
            <p className="text-xs font-semibold text-neutral-500">Other sizes of this product</p>
            {siblings.length === 0 && <p className="mt-1 text-xs text-neutral-400">None yet.</p>}
            <div className="mt-2 space-y-1">
              {siblings.map((s) => (
                <button key={s.id} type="button" onClick={() => onEdit(s)} className="w-full flex justify-between rounded-lg bg-neutral-50 px-3 py-2 text-sm hover:bg-neutral-100">
                  <span className="font-semibold">{s.unit_label || "Option"}</span>
                  <span className="text-neutral-500">{R}{s.regular_price} &middot; {s.stock} in stock</span>
                </button>
              ))}
            </div>
            {init.id && <button type="button" onClick={addSize} className={btn2 + " mt-3 w-full"}>+ Add another size</button>}
            {init.id && <p className="mt-1 text-[11px] text-neutral-400">Save your changes first. The new size copies the name, brand, photos, tags and details.</p>}
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">Visible to customers</span>
          <Switch on={f.is_active} onChange={(v) => set("is_active", v)} />
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex gap-2">
          <button className={btn + " flex-1"} onClick={save} disabled={busy || !stocksLoaded}>{busy ? "Saving..." : "Save"}</button>
          {init.id && <button className={btn2 + " text-red-600"} onClick={remove}>Delete</button>}
        </div>
      </div>
    </Modal>
  );
}

export default function ProductsTab({ cats }: { cats: Cat[] }) {
  const [rows, setRows] = useState<Prod[]>([]);
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Partial<Prod> | null>(null);

  const load = useCallback(async () => {
    const st = await supabase.rpc("get_dark_stores");
    setStores(((st.data as any[]) ?? []).map((s) => ({ id: s.id, name: s.name })));
    const { data } = await supabase
      .from("products")
      .select("id, category_id, name, brand, unit_label, description, image_url, images, highlights, variant_group, price, regular_price, mrp, is_active, sold_by_weight, measure_unit, allow_custom, tags, delivery_charge, inventory(stock)")
      .order("name");
    const optRows: any[] = [];
    for (let from = 0; ; from += 1000) {
      const res = await supabase
        .from("product_weight_options")
        .select("product_id, amount, price, mrp")
        .order("product_id")
        .order("amount")
        .range(from, from + 999);
      if (res.error || !res.data) break;
      optRows.push(...res.data);
      if (res.data.length < 1000) break;
    }
    const byId = new Map<string, Opt[]>();
    optRows.forEach((o) => {
      const a = byId.get(o.product_id) ?? [];
      a.push({ amount: Number(o.amount), price: Number(o.price), mrp: o.mrp == null ? null : Number(o.mrp) });
      byId.set(o.product_id, a);
    });
    setRows(
      ((data as any[]) ?? []).map((r) => {
        const inv = Array.isArray(r.inventory) ? r.inventory[0] : r.inventory;
        return {
          ...r,
          images: Array.isArray(r.images) ? r.images : [],
          highlights: Array.isArray(r.highlights) ? r.highlights : [],
          tags: Array.isArray(r.tags) ? r.tags : [],
          delivery_charge: Number(r.delivery_charge ?? 0),
          price: Number(r.price),
          regular_price: Number(r.regular_price),
          mrp: r.mrp == null ? null : Number(r.mrp),
          stock: inv?.stock ?? 0,
          measure_unit: r.measure_unit === "ml" ? "ml" : "g",
          options: byId.get(r.id) ?? [],
        } as Prod;
      })
    );
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? rows.filter((p) => (p.name + " " + (p.brand ?? "")).toLowerCase().includes(t)) : rows;
  }, [rows, q]);

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <div className="flex items-center gap-2 border border-neutral-200 bg-white rounded-lg px-3 flex-1">
          <Search size={14} className="text-neutral-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products or brands" className="w-full py-2 text-sm outline-none bg-transparent" />
        </div>
        <button className={btn + " flex items-center gap-1"} onClick={() => setEdit({})}><Plus size={15} /> Add</button>
      </div>
      {cats.length === 0 && <p className="mb-3 text-sm text-amber-700">Add a category first, then you can add products.</p>}

      <div className={list}>
        {shown.map((p) => {
          const w = p.sold_by_weight;
          const off = w ? 0 : pctOff(p.mrp, p.price);
          const fest = !w && p.price < p.regular_price;
          const low = w ? p.stock < 1000 : p.stock <= 5;
          return (
            <button key={p.id} onClick={() => setEdit(p)} className={"w-full flex items-center gap-3 p-3 text-left hover:bg-neutral-50 " + (p.is_active ? "" : "opacity-50")}>
              <div className={thumb}>
                {p.image_url ? <img src={p.image_url} alt="" className="w-full h-full object-contain" /> : <span className="font-bold text-neutral-300">{p.name[0]}</span>}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold truncate">{p.name}</p>
                <p className="text-xs text-neutral-500 truncate">
                  {w
                    ? p.options.map((o) => fmtWeight(o.amount, p.measure_unit)).join(" \u00B7 ") || "no amounts yet"
                    : [p.brand, p.unit_label].filter(Boolean).join(" \u00B7 ")}
                  {p.variant_group && <span className="ml-2 text-violet-700 font-semibold">sizes</span>}
                  {fest && <span className="ml-2 text-amber-700 font-semibold">festival price</span>}
                  {p.tags.length > 0 && <span className="ml-2 text-violet-700 font-semibold">{p.tags.join(" \u00B7 ")}</span>}
                  {p.delivery_charge > 0 && <span className="ml-2 text-neutral-700 font-semibold">+{R}{p.delivery_charge} delivery</span>}
                </p>
              </div>
              <div className="text-right text-sm">
                <p className="font-bold">
                  {w
                    ? p.options.length > 0 ? "from " + R + Math.min(...p.options.map((o) => o.price)) : "-"
                    : R + p.price}
                  {!w && p.mrp != null && p.mrp > p.price && <span className="ml-1.5 text-xs font-normal text-neutral-400 line-through">{R}{p.mrp}</span>}
                </p>
                <p className={"text-xs " + (p.stock === 0 ? "text-red-600 font-semibold" : low ? "text-orange-600" : "text-neutral-500")}>
                  {off > 0 ? off + "% off \u00B7 " : ""}
                  {p.stock === 0 ? "no stock" : (w ? p.stock / 1000 + (p.measure_unit === "ml" ? " L" : " kg") : p.stock) + " total"}
                </p>
              </div>
            </button>
          );
        })}
        {shown.length === 0 && <p className="p-8 text-center text-sm text-neutral-500">No products yet.</p>}
      </div>

      {edit && (
        <ProductForm
          key={(edit.id ?? "new") + (edit.variant_group ?? "")}
          init={edit}
          cats={cats}
          stores={stores}
          rows={rows}
          onClose={() => setEdit(null)}
          onSaved={() => { setEdit(null); load(); }}
          onEdit={(p) => { setEdit(p); load(); }}
        />
      )}
    </div>
  );
}

