"use client";
import { useCallback, useEffect, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { sdb } from "@/lib/shopdb";
import LabelsInput from "@/components/LabelsInput";

type Item = {
  id: string; name: string; mrp: number; delivery_charge: number; price: number;
  unit_label: string | null; image_url: string | null; is_active: boolean; stock: number; labels: string[] | null;
};
const blank = { id: "", name: "", mrp: "", delivery: "0", unit: "", image: "", stock: "0", active: true, labels: [] as string[] };
const inp = "w-full rounded-xl bg-neutral-100 px-3 py-2.5 text-sm outline-none transition focus:bg-white focus:ring-2 focus:ring-violet-300";
const rs = "\u20B9";

export default function ProductManager({ storeId, onMsg }: { storeId?: string; onMsg: (m: string) => void }) {
  const isOwner = !!storeId;
  const [items, setItems] = useState<Item[]>([]);
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = storeId
      ? await sdb.rpc("owner_shop_products", { p_store: storeId })
      : await sdb.rpc("shop_my_products");
    if (res.error) { onMsg(res.error.message); return; }
    setItems((res.data ?? []) as Item[]);
  }, [storeId, onMsg]);

  useEffect(() => { load(); }, [load]);

  const mrpNum = Number(f.mrp) || 0;
  const delNum = Number(f.delivery) || 0;

  const save = async () => {
    const mrp = Number(f.mrp);
    if (!f.name.trim() || !(mrp > 0)) { onMsg("Enter a name and an MRP above 0"); return; }
    if (isOwner && delNum < 0) { onMsg("Delivery charge cannot be negative"); return; }
    setBusy(true);
    const { data, error } = await sdb.rpc("shop_save_product", {
      p_name: f.name, p_mrp: mrp, p_unit: f.unit, p_image: f.image,
      p_stock: parseInt(f.stock || "0", 10), p_active: f.active,
      p_id: f.id || null, p_store: storeId ?? null,
      p_delivery: isOwner ? delNum : null,
    });
    if (error) { setBusy(false); onMsg(error.message); return; }
    if (isOwner && typeof data === "string") {
      const lr = await sdb.rpc("owner_set_product_labels", { p_id: data, p_labels: f.labels });
      if (lr.error) { setBusy(false); onMsg(lr.error.message); return; }
    }
    setBusy(false);
    onMsg("Product saved");
    setF(blank);
    await load();
  };

  const remove = async (i: Item) => {
    if (!window.confirm('Delete "' + i.name + '"?')) return;
    const { data, error } = await sdb.rpc("shop_delete_product", { p_id: i.id });
    if (error) { onMsg(error.message); return; }
    onMsg(data === "hidden" ? "This product has past orders, so it was hidden instead" : "Product deleted");
    await load();
  };

  const edit = (i: Item) =>
    setF({
      id: i.id, name: i.name, mrp: String(i.mrp ?? ""), delivery: String(i.delivery_charge ?? 0),
      unit: i.unit_label ?? "", image: i.image_url ?? "", stock: String(i.stock), active: i.is_active,
      labels: i.labels ?? [],
    });

  return (
    <div className="grid min-w-0 gap-5 xl:grid-cols-2 xl:items-start">
      <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-neutral-100">
        <p className="font-black">{f.id ? "Edit product" : "Add a product"}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input className={inp} placeholder="Product name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input className={inp} placeholder="MRP (price in rupees)" inputMode="decimal" value={f.mrp} onChange={(e) => setF({ ...f, mrp: e.target.value })} />
          <input className={inp} placeholder="Unit, e.g. 500 g or 1 plate" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} />
          <input className={inp} placeholder="Stock quantity" inputMode="numeric" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} />
          <input className={inp + " sm:col-span-2"} placeholder="Image link (optional)" value={f.image} onChange={(e) => setF({ ...f, image: e.target.value })} />
        </div>

        {isOwner ? (
          <>
            <div className="mt-3">
              <p className="text-xs font-bold text-neutral-500">Delivery charge (only you can set this)</p>
              <input className={inp + " mt-1"} placeholder="Delivery charge in rupees" inputMode="decimal" value={f.delivery ?? ""} onChange={(e) => setF({ ...f, delivery: e.target.value })} />
            </div>
            <div className="mt-3">
              <p className="mb-1.5 text-xs font-bold text-neutral-500">Labels (only you can set these)</p>
              <LabelsInput value={f.labels} onChange={(labels) => setF({ ...f, labels })} />
            </div>
          </>
        ) : (
          <div className="mt-3 rounded-xl bg-neutral-50 px-3 py-2.5 text-xs text-neutral-600">
            <p>Delivery charge (set by the owner): <span className="font-bold">{rs}{delNum}</span></p>
            {!f.id && <p className="mt-0.5">The owner adds this after you save. You cannot change it.</p>}
            {f.labels.length > 0 && <p className="mt-0.5">Labels (set by the owner): <span className="font-bold">{f.labels.join(", ")}</span></p>}
          </div>
        )}
        <p className="mt-2 text-sm font-bold text-violet-700">
          Customers will pay {rs}{(mrpNum + delNum).toFixed(2).replace(/\.00$/, "")}
          <span className="font-medium text-neutral-500"> (MRP {rs}{mrpNum} + delivery {rs}{delNum})</span>
        </p>

        <label className="mt-3 flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Show to customers
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={save} disabled={busy} className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">
            {f.id ? "Save changes" : "Add product"}
          </button>
          {f.id && <button onClick={() => setF(blank)} className="rounded-xl bg-neutral-100 px-4 py-2.5 text-sm font-bold text-neutral-600">Cancel</button>}
        </div>
      </section>

      <section className="min-w-0">
        <p className="font-black">Products ({items.length})</p>
        <div className="mt-3 space-y-2">
          {items.map((i) => (
            <div key={i.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-neutral-100">
              {i.image_url && <img src={i.image_url} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{i.name}</p>
                <p className="text-xs text-neutral-500">
                  MRP {rs}{i.mrp} + delivery {rs}{i.delivery_charge ?? 0} = <span className="font-bold text-neutral-700">{rs}{i.price}</span>
                </p>
                <p className="text-xs text-neutral-400">
                  {i.unit_label ? i.unit_label + " \u00B7 " : ""}stock {i.stock}{!i.is_active && " \u00B7 hidden"}
                </p>
                {(i.labels ?? []).length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(i.labels ?? []).map((l) => <span key={l} className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">{l}</span>)}
                  </div>
                )}
              </div>
              <button onClick={() => edit(i)} aria-label="Edit" className="rounded-xl bg-neutral-100 p-2.5 text-neutral-600"><Pencil size={16} /></button>
              <button onClick={() => remove(i)} aria-label="Delete" className="rounded-xl bg-red-50 p-2.5 text-red-600"><Trash2 size={16} /></button>
            </div>
          ))}
          {items.length === 0 && <p className="py-6 text-center text-sm text-neutral-500">No products yet.</p>}
        </div>
      </section>
    </div>
  );
}
