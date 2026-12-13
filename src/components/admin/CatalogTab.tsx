"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { R, inp, btn, btn2, Field, Switch, Modal, ImageUpload, slugify, pctOff } from "./ui"; import ProductsTab from "./ProductsTab";

type Cat = { id: string; name: string; slug: string; image_url: string | null; sort_order: number; is_active: boolean; parent_id: string | null };
type Hl = { k: string; v: string };
type Prod = {
  id: string; category_id: string; name: string; brand: string | null; unit_label: string | null; description: string | null;
  image_url: string | null; images: string[]; highlights: Hl[]; variant_group: string | null;
  price: number; regular_price: number; mrp: number | null; is_active: boolean; stock: number; sold_by_weight: boolean; measure_unit: string;
};
type Offer = {
  id: string; title: string; subtitle: string | null; emoji: string | null; percent_off: number; is_active: boolean;
  offer_products: { product_id: string }[];
};

const thumb = "w-12 h-12 rounded-lg bg-neutral-100 overflow-hidden shrink-0 flex items-center justify-center";
const list = "rounded-xl border border-neutral-200 bg-white divide-y divide-neutral-100";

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

/* ---------------- Products ---------------- */
function ProductForm({ init, cats, rows, onClose, onSaved, onEdit }: {
  init: Partial<Prod>; cats: Cat[]; rows: Prod[]; onClose: () => void; onSaved: () => void; onEdit: (p: Partial<Prod>) => void;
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
    stock: init.stock != null ? String(init.sold_by_weight ? init.stock / 1000 : init.stock) : "0", weight: init.sold_by_weight ?? false, unit: init.measure_unit ?? "g",
    is_active: init.is_active ?? true,
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string | boolean | string[]) => setF((x) => ({ ...x, [k]: v } as typeof f));

  const regular = Number(f.price);
  const mrp = f.mrp.trim() === "" ? null : Number(f.mrp);
  const off = pctOff(mrp, regular);
  const festival = init.price != null && init.regular_price != null && init.price < init.regular_price;
  const siblings = init.variant_group ? rows.filter((r) => r.variant_group === init.variant_group && r.id !== init.id) : [];
  const isSized = !!init.variant_group;

  async function save() {
    setErr("");
    const stockRaw = Number(f.stock); const stock = f.weight ? Math.round(stockRaw * 1000) : stockRaw;
    if (!f.name.trim()) return setErr("Enter a product name.");
    if (!f.category_id) return setErr("Choose a category first (add one in the Categories section).");
    if (isSized && !f.unit_label.trim()) return setErr("Enter this size, like 248 g.");
    if (f.price.trim() === "" || !(regular >= 0)) return setErr("Enter the FlashCart price.");
    if (mrp !== null && !(mrp >= regular)) return setErr("Mall price must be the same as or higher than the FlashCart price.");
    if (f.weight ? !(stockRaw >= 0) : (!Number.isInteger(stock) || stock < 0)) return setErr(f.weight ? "Stock must be a number of kg, 0 or more." : "Stock must be a whole number, 0 or more.");

    setBusy(true);
    const body = {
      category_id: f.category_id,
      name: f.name.trim(),
      brand: f.brand.trim() || null,
      unit_label: f.weight ? (f.unit === "ml" ? "per L" : "per kg") : f.unit_label.trim() || null,
      description: f.description.trim() || null,
      image_url: f.image_url || null,
      images: f.images,
      highlights: textToHl(f.details),
      mrp,
      regular_price: regular, sold_by_weight: f.weight, measure_unit: f.unit,
      is_active: f.is_active,
    };
    let id = init.id;
    if (id) {
      const { error } = await supabase.from("products").update(body).eq("id", id);
      if (error) { setBusy(false); return setErr(error.message); }
    } else {
      const { data, error } = await supabase
        .from("products")
        .insert({ ...body, price: regular, slug: slugify(f.name), variant_group: init.variant_group ?? null })
        .select("id")
        .single();
      if (error || !data) { setBusy(false); return setErr(error?.message ?? "Could not save."); }
      id = data.id as string;
    }
    const inv = await supabase.from("inventory").upsert({ product_id: id, stock, updated_at: new Date().toISOString() });
    setBusy(false);
    if (inv.error) return setErr(inv.error.message);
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
      is_active: true, stock: 0,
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

        <Field label="Name"><input className={inp} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Britannia Good Day Butter Cookies" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Brand"><input className={inp} value={f.brand} onChange={(e) => set("brand", e.target.value)} placeholder="Britannia" /></Field>
          <Field label={isSized ? "Size (net weight)" : "Unit / net weight"}>
            <input className={inp} value={f.unit_label} onChange={(e) => set("unit_label", e.target.value)} placeholder="248 g" />
          </Field>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-neutral-50 px-3 py-2.5"><div><p className="text-sm font-semibold">Sold loose (by weight or volume)</p><p className="text-xs text-neutral-500">Customers pick a quantity or a custom amount. Prices are per kg or per litre.</p></div><Switch on={f.weight} onChange={(v) => set("weight", v)} /></div>{f.weight && <Field label="Measured in"><select className={inp} value={f.unit} onChange={(e) => set("unit", e.target.value)}><option value="g">Weight (grams / kg), for vegetables and fruit</option><option value="ml">Volume (ml / litres), for milk, curd and dairy</option></select></Field>}<Field label="Category" hint="Pick a sub-category if the product belongs in one">
          <select className={inp} value={f.category_id} onChange={(e) => set("category_id", e.target.value)}>
            {orderedCats(cats).map((c) => <option key={c.id} value={c.id}>{catLabel(c, cats)}</option>)}
          </select>
        </Field>

        <div className="grid grid-cols-3 gap-3">
          <Field label={f.weight ? "Mall price / " + (f.unit === "ml" ? "L" : "kg") : "Mall price"} hint="MRP, optional"><input className={inp} inputMode="decimal" value={f.mrp} onChange={(e) => set("mrp", e.target.value)} placeholder="50" /></Field>
          <Field label={f.weight ? "FlashCart price / " + (f.unit === "ml" ? "L" : "kg") : "FlashCart price"}><input className={inp} inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} placeholder="40" /></Field>
          <Field label={f.weight ? "Stock (" + (f.unit === "ml" ? "litres" : "kg") + ")" : "Stock"}><input className={inp} inputMode="decimal" value={f.stock} onChange={(e) => set("stock", e.target.value)} /></Field>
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
          {festival && <p className="mt-1 text-xs text-amber-700">A festival offer is live, so shoppers currently pay {R}{init.price}.</p>}
        </div>

        <Field label="Product details (optional)" hint="One per line as  Label: value  (shown in a table on the product page)">
          <textarea className={inp} rows={4} value={f.details} onChange={(e) => set("details", e.target.value)} placeholder={"Flavour: Butter\nShelf life: 6 months\nDietary preference: Veg"} />
        </Field>
        <Field label="Description (optional)">
          <textarea className={inp} rows={2} value={f.description} onChange={(e) => set("description", e.target.value)} />
        </Field>

        {(init.id || isSized) && (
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
            {init.id && (
              <button type="button" onClick={addSize} className={btn2 + " mt-3 w-full"}>+ Add another size</button>
            )}
            {init.id && <p className="mt-1 text-[11px] text-neutral-400">Save your changes first. The new size copies the name, brand, photos and details.</p>}
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">Visible to customers</span>
          <Switch on={f.is_active} onChange={(v) => set("is_active", v)} />
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex gap-2">
          <button className={btn + " flex-1"} onClick={save} disabled={busy}>{busy ? "Saving..." : "Save"}</button>
          {init.id && <button className={btn2 + " text-red-600"} onClick={remove}>Delete</button>}
        </div>
      </div>
    </Modal>
  );
}

function Products({ cats }: { cats: Cat[] }) {
  const [rows, setRows] = useState<Prod[]>([]);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Partial<Prod> | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("products")
      .select("id, category_id, name, brand, unit_label, description, image_url, images, highlights, variant_group, price, regular_price, mrp, is_active, sold_by_weight, measure_unit, inventory(stock)")
      .order("name");
    setRows(
      ((data as any[]) ?? []).map((r) => {
        const inv = Array.isArray(r.inventory) ? r.inventory[0] : r.inventory;
        return {
          ...r,
          images: Array.isArray(r.images) ? r.images : [],
          highlights: Array.isArray(r.highlights) ? r.highlights : [],
          price: Number(r.price),
          regular_price: Number(r.regular_price),
          mrp: r.mrp == null ? null : Number(r.mrp),
          stock: inv?.stock ?? 0,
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
          const off = pctOff(p.mrp, p.price);
          const fest = p.price < p.regular_price;
          return (
            <button key={p.id} onClick={() => setEdit(p)} className={"w-full flex items-center gap-3 p-3 text-left hover:bg-neutral-50 " + (p.is_active ? "" : "opacity-50")}>
              <div className={thumb}>
                {p.image_url ? <img src={p.image_url} alt="" className="w-full h-full object-contain" /> : <span className="font-bold text-neutral-300">{p.name[0]}</span>}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold truncate">{p.name}</p>
                <p className="text-xs text-neutral-500 truncate">
                  {[p.brand, p.unit_label].filter(Boolean).join(" \u00B7 ")}
                  {p.variant_group && <span className="ml-2 text-violet-700 font-semibold">sizes</span>}
                  {fest && <span className="ml-2 text-amber-700 font-semibold">festival price</span>}
                </p>
              </div>
              <div className="text-right text-sm">
                <p className="font-bold">
                  {R}{p.price}
                  {p.mrp != null && p.mrp > p.price && <span className="ml-1.5 text-xs font-normal text-neutral-400 line-through">{R}{p.mrp}</span>}
                </p>
                <p className={"text-xs " + (p.stock === 0 ? "text-red-600 font-semibold" : p.stock <= 5 ? "text-orange-600" : "text-neutral-500")}>
                  {off > 0 ? off + "% off \u00B7 " : ""}{p.stock === 0 ? "out of stock" : p.sold_by_weight ? p.stock / 1000 + (p.measure_unit === "ml" ? " L" : " kg") + " in stock" : p.stock + " in stock"}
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
          rows={rows}
          onClose={() => setEdit(null)}
          onSaved={() => { setEdit(null); load(); }}
          onEdit={(p) => { setEdit(p); load(); }}
        />
      )}
    </div>
  );
}

/* ---------------- Categories ---------------- */
function CategoryForm({ init, cats, onClose, onSaved }: { init: Partial<Cat>; cats: Cat[]; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(init.name ?? "");
  const [img, setImg] = useState(init.image_url ?? "");
  const [order, setOrder] = useState(String(init.sort_order ?? 0));
  const [parent, setParent] = useState(init.parent_id ?? "");
  const [active, setActive] = useState(init.is_active ?? true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const hasKids = !!init.id && cats.some((c) => c.parent_id === init.id);
  const parents = cats.filter((c) => !c.parent_id && c.id !== init.id);

  async function save() {
    setErr("");
    if (!name.trim()) return setErr("Enter a category name.");
    const so = Number(order);
    if (!Number.isInteger(so)) return setErr("Order must be a whole number.");
    if (parent && hasKids) return setErr("This category has sub-categories, so it cannot become a sub-category itself.");
    setBusy(true);
    const body = { name: name.trim(), image_url: img || null, sort_order: so, is_active: active, parent_id: parent || null };
    const { error } = init.id
      ? await supabase.from("categories").update(body).eq("id", init.id)
      : await supabase.from("categories").insert({ ...body, slug: slugify(name) });
    setBusy(false);
    if (error) setErr(error.message);
    else onSaved();
  }

  async function remove() {
    if (!init.id || !window.confirm("Delete this category?")) return;
    const { error } = await supabase.from("categories").delete().eq("id", init.id);
    if (error) {
      setErr(/foreign key|violates/i.test(error.message)
        ? "This category still has products or sub-categories. Move or delete them first, or turn off Visible."
        : error.message);
    } else onSaved();
  }

  return (
    <Modal title={init.id ? "Edit category" : parent ? "Add sub-category" : "Add category"} onClose={onClose}>
      <div className="space-y-4">
        <ImageUpload value={img} onChange={setImg} folder="categories" />
        <Field label="Name"><input className={inp} value={name} onChange={(e) => setName(e.target.value)} placeholder="Cookies" /></Field>
        <Field label="Belongs to" hint="Leave as main category, or pick one to make this a sub-category">
          <select className={inp} value={parent} onChange={(e) => setParent(e.target.value)} disabled={hasKids}>
            <option value="">None (main category)</option>
            {parents.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Order" hint="Smaller numbers show first">
          <input className={inp} inputMode="numeric" value={order} onChange={(e) => setOrder(e.target.value)} />
        </Field>
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">Visible to customers</span>
          <Switch on={active} onChange={setActive} />
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex gap-2">
          <button className={btn + " flex-1"} onClick={save} disabled={busy}>{busy ? "Saving..." : "Save"}</button>
          {init.id && <button className={btn2 + " text-red-600"} onClick={remove}>Delete</button>}
        </div>
      </div>
    </Modal>
  );
}

function Categories({ cats, reload }: { cats: Cat[]; reload: () => void }) {
  const [edit, setEdit] = useState<Partial<Cat> | null>(null);
  const roots = cats.filter((c) => !c.parent_id || !cats.some((x) => x.id === c.parent_id));

  const row = (c: Cat, sub: boolean) => (
    <div key={c.id} className={"flex items-center gap-3 p-3 " + (c.is_active ? "" : "opacity-50") + (sub ? " pl-10 bg-neutral-50/60" : "")}>
      <button onClick={() => setEdit(c)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
        <div className={thumb}>
          {c.image_url ? <img src={c.image_url} alt="" className="w-full h-full object-cover" /> : <span className="font-bold text-neutral-300">{c.name[0]}</span>}
        </div>
        <p className="text-sm font-semibold truncate">{c.name}</p>
      </button>
      {!sub && <button onClick={() => setEdit({ parent_id: c.id })} className="shrink-0 text-xs font-semibold underline">+ Sub-category</button>}
      <span className="text-xs text-neutral-400">#{c.sort_order}</span>
    </div>
  );

  return (
    <div>
      <div className="flex justify-end mb-4">
        <button className={btn + " flex items-center gap-1"} onClick={() => setEdit({})}><Plus size={15} /> Add</button>
      </div>
      <div className={list}>
        {roots.flatMap((r) => [row(r, false), ...cats.filter((c) => c.parent_id === r.id).map((c) => row(c, true))])}
        {cats.length === 0 && <p className="p-8 text-center text-sm text-neutral-500">No categories yet.</p>}
      </div>
      {edit && (
        <CategoryForm key={(edit.id ?? "new") + (edit.parent_id ?? "")} init={edit} cats={cats} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />
      )}
    </div>
  );
}

/* ---------------- Festival offers ---------------- */
function OfferForm({ init, onClose, onSaved }: { init: Partial<Offer>; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(init.title ?? "");
  const [sub, setSub] = useState(init.subtitle ?? "");
  const [emoji, setEmoji] = useState(init.emoji ?? "\u{1F381}");
  const [pct, setPct] = useState(String(init.percent_off ?? 10));
  const [picked, setPicked] = useState<Set<string>>(new Set((init.offer_products ?? []).map((x) => x.product_id)));
  const [prods, setProds] = useState<{ id: string; name: string; unit_label: string | null; regular_price: number }[]>([]);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from("products").select("id, name, unit_label, regular_price").order("name")
      .then(({ data }) => setProds((data as any[]) ?? []));
  }, []);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? prods.filter((p) => p.name.toLowerCase().includes(t)) : prods;
  }, [prods, q]);

  function toggle(id: string) {
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  }

  async function save() {
    setErr("");
    const p = Number(pct);
    if (!title.trim()) return setErr("Give the offer a name, like Diwali Sale.");
    if (!Number.isInteger(p) || p < 1 || p > 90) return setErr("Extra discount must be a whole number from 1 to 90.");
    if (picked.size === 0) return setErr("Pick at least one product.");
    setBusy(true);
    const body = { title: title.trim(), subtitle: sub.trim() || null, emoji: emoji.trim() || null, percent_off: p };
    let id = init.id;
    if (id) {
      const { error } = await supabase.from("offers").update(body).eq("id", id);
      if (error) { setBusy(false); return setErr(error.message); }
    } else {
      const { data, error } = await supabase.from("offers").insert({ ...body, is_active: false }).select("id").single();
      if (error || !data) { setBusy(false); return setErr(error?.message ?? "Could not save."); }
      id = data.id as string;
    }
    const del = await supabase.from("offer_products").delete().eq("offer_id", id);
    if (del.error) { setBusy(false); return setErr(del.error.message); }
    const ins = await supabase.from("offer_products").insert(Array.from(picked).map((pid) => ({ offer_id: id, product_id: pid })));
    setBusy(false);
    if (ins.error) return setErr(ins.error.message);
    onSaved();
  }

  async function remove() {
    if (!init.id || !window.confirm("Delete this offer? Prices go back to normal.")) return;
    const { error } = await supabase.from("offers").delete().eq("id", init.id);
    if (error) setErr(error.message); else onSaved();
  }

  const example = Math.max(Math.round(100 * (100 - (Number(pct) || 0)) / 100), 1);

  return (
    <Modal title={init.id ? "Edit offer" : "New festival offer"} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-[1fr_72px] gap-3">
          <Field label="Offer name"><input className={inp} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Diwali Sale" /></Field>
          <Field label="Icon"><input className={inp + " text-center"} value={emoji} onChange={(e) => setEmoji(e.target.value)} /></Field>
        </div>
        <Field label="Tagline (optional)"><input className={inp} value={sub} onChange={(e) => setSub(e.target.value)} placeholder="Festival prices on your favourites" /></Field>
        <Field label="Extra discount on FlashCart price (%)" hint={"Example: a " + R + "100 item will cost " + R + example + " during this offer."}>
          <input className={inp} inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value)} />
        </Field>
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-neutral-500">Products in this offer ({picked.size})</span>
            <span className="text-xs space-x-3">
              <button type="button" className="underline" onClick={() => setPicked(new Set([...picked, ...shown.map((p) => p.id)]))}>Select shown</button>
              <button type="button" className="underline" onClick={() => setPicked(new Set())}>Clear</button>
            </span>
          </div>
          <input className={inp + " mb-2"} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" />
          <div className="max-h-56 overflow-y-auto rounded-lg border border-neutral-200 divide-y divide-neutral-100">
            {shown.map((p) => (
              <label key={p.id} className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-neutral-50">
                <input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p.id)} />
                <span className="flex-1 truncate">{p.name} <span className="text-neutral-400">{p.unit_label}</span></span>
                <span className="text-neutral-500">{R}{p.regular_price}</span>
              </label>
            ))}
          </div>
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex gap-2">
          <button className={btn + " flex-1"} onClick={save} disabled={busy}>{busy ? "Saving..." : "Save"}</button>
          {init.id && <button className={btn2 + " text-red-600"} onClick={remove}>Delete</button>}
        </div>
      </div>
    </Modal>
  );
}

function Offers() {
  const [rows, setRows] = useState<Offer[]>([]);
  const [edit, setEdit] = useState<Partial<Offer> | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("offers")
      .select("id, title, subtitle, emoji, percent_off, is_active, offer_products(product_id)")
      .order("created_at", { ascending: false });
    setRows((data as unknown as Offer[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function flip(o: Offer, on: boolean) {
    const { error } = await supabase.from("offers").update({ is_active: on }).eq("id", o.id);
    if (error) window.alert(error.message);
    load();
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-3 mb-4">
        <p className="text-sm text-neutral-500 max-w-md">
          An offer does nothing until you switch it on. While it is on, the chosen products get the extra discount and a banner shows on the home page. Switch it off and prices return to normal.
        </p>
        <button className={btn + " flex items-center gap-1 shrink-0"} onClick={() => setEdit({})}><Plus size={15} /> New</button>
      </div>
      <div className={list}>
        {rows.map((o) => (
          <div key={o.id} className="flex items-center gap-3 p-3">
            <button onClick={() => setEdit(o)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
              <span className="text-2xl w-10 text-center">{o.emoji || "\u{1F389}"}</span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold truncate">{o.title}</span>
                <span className="block text-xs text-neutral-500">{o.percent_off}% extra off &middot; {o.offer_products.length} products</span>
              </span>
            </button>
            <span className={"text-xs font-semibold " + (o.is_active ? "text-green-700" : "text-neutral-400")}>{o.is_active ? "Live" : "Off"}</span>
            <Switch on={o.is_active} onChange={(v) => flip(o, v)} />
          </div>
        ))}
        {rows.length === 0 && <p className="p-8 text-center text-sm text-neutral-500">No offers yet. Create one for your next festival.</p>}
      </div>
      {edit && <OfferForm key={edit.id ?? "new"} init={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

/* ---------------- Wrapper ---------------- */
export default function CatalogTab() {
  const [sub, setSub] = useState<"products" | "categories" | "offers">("products");
  const [cats, setCats] = useState<Cat[]>([]);

  const loadCats = useCallback(async () => {
    const { data } = await supabase
      .from("categories")
      .select("id, name, slug, image_url, sort_order, is_active, parent_id")
      .order("sort_order")
      .order("name");
    setCats((data as Cat[]) ?? []);
  }, []);
  useEffect(() => { loadCats(); }, [loadCats]);

  const subs = [["products", "Products"], ["categories", "Categories"], ["offers", "Festival offers"]] as const;
  return (
    <div>
      <div className="flex gap-2 mb-5">
        {subs.map(([k, l]) => (
          <button
            key={k}
            onClick={() => setSub(k)}
            className={"rounded-full px-3.5 py-1.5 text-sm font-semibold border transition " + (sub === k ? "bg-neutral-900 text-white border-neutral-900" : "bg-white border-neutral-200 text-neutral-600")}
          >
            {l}
          </button>
        ))}
      </div>
      {sub === "products" && <ProductsTab cats={cats} />}
      {sub === "categories" && <Categories cats={cats} reload={loadCats} />}
      {sub === "offers" && <Offers />}
    </div>
  );
}



























