"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { perLabel, type Unit } from "@/lib/weight";
import type { CartItem } from "@/lib/cart";

export type Cat = { id: string; name: string; slug: string; image_url: string | null; sort_order: number; parent_id: string | null };
export type Hl = { k: string; v: string };
export type WOption = { amount: number; price: number; mrp: number | null; base: number; pct: number };
export type Product = {
  id: string; category_id: string; name: string; brand: string | null; unit_label: string | null;
  description: string | null; image_url: string | null; images: string[]; price: number; mrp: number | null;
  stock: number; variant_group: string | null; highlights: Hl[]; sort_order: number;
  sold_by_weight: boolean; measure_unit: Unit; allow_custom: boolean; options: WOption[];
};
export type Settings = { store_name: string; eta_minutes: number; free_delivery_above: number; is_open: boolean };
export type Catalog = { cats: Cat[]; products: Product[]; settings: Settings | null };

type Theme = { e: [string, string, string]; bg: string };
const THEME: Record<string, Theme> = {
  "fruits-veg": { e: ["\u{1F34C}", "\u{1F96C}", "\u{1F345}"], bg: "bg-green-100" },
  "dairy-bread": { e: ["\u{1F35E}", "\u{1F95B}", "\u{1F95A}"], bg: "bg-amber-100" },
  snacks: { e: ["\u{1F36A}", "\u{1F35F}", "\u{1F36B}"], bg: "bg-orange-100" },
  drinks: { e: ["\u{1F964}", "\u{1F9C3}", "\u{1F34A}"], bg: "bg-sky-100" },
  staples: { e: ["\u{1F33E}", "\u{1F35A}", "\u{1FAD2}"], bg: "bg-yellow-100" },
};
const FALLBACK: Theme = { e: ["\u{1F6D2}", "\u{1F6CD}", "\u{1F3F7}"], bg: "bg-violet-100" };

export function themeFor(slug: string): Theme {
  const k = Object.keys(THEME).find((x) => slug === x || slug.startsWith(x + "-"));
  return k ? THEME[k] : FALLBACK;
}
export function rootOf(cats: Cat[], id: string): Cat | undefined {
  const c = cats.find((x) => x.id === id);
  if (!c) return undefined;
  return c.parent_id ? cats.find((x) => x.id === c.parent_id) ?? c : c;
}
export function emojiFor(cats: Cat[], catId: string) {
  return themeFor(rootOf(cats, catId)?.slug ?? "").e[1];
}
export function descendantIds(cats: Cat[], rootId: string) {
  return [rootId, ...cats.filter((c) => c.parent_id === rootId).map((c) => c.id)];
}
export function pctOff(mrp: number | null, price: number) {
  return mrp && mrp > price ? Math.round((1 - price / mrp) * 100) : 0;
}
export function groupProducts(list: Product[]): Product[][] {
  const map = new Map<string, Product[]>();
  for (const p of list) {
    const k = p.variant_group ?? p.id;
    const g = map.get(k);
    if (g) g.push(p);
    else map.set(k, [p]);
  }
  return Array.from(map.values()).map((g) => g.slice().sort((a, b) => a.price - b.price));
}
export function inStockFirst(groups: Product[][]) {
  const dead = (g: Product[]) => (g.every((x) => x.stock <= 0) ? 1 : 0);
  return groups.slice().sort((a, b) => dead(a) - dead(b));
}

/* ----- loose items: price for each amount ----- */
export function defaultOption(p: Product): WOption | undefined {
  const ok = p.options.filter((o) => o.amount <= p.stock);
  return ok.find((o) => o.amount === 500) ?? ok[0] ?? p.options[0];
}
export function priceFor(p: Product, amount: number): number | null {
  const o = p.options.find((x) => x.amount === amount);
  if (o) return o.price;
  if (!p.allow_custom || p.options.length === 0) return null;
  const ref = p.options.find((x) => x.amount === 1000) ?? p.options[p.options.length - 1];
  let v = Math.round(((ref.base * amount) / ref.amount) * 100) / 100;
  if (ref.pct > 0) v = Math.max(Math.round((v * (100 - ref.pct)) / 100), 1);
  return v;
}
export function stepAmount(p: Product, cur: number, dir: 1 | -1): number | null {
  const amts = p.options.map((o) => o.amount).filter((a) => a <= p.stock);
  if (dir > 0) return amts.find((a) => a > cur) ?? null;
  const prev = amts.filter((a) => a < cur).pop();
  return prev ?? 0;
}
export function weightLine(p: Product, total: number): Omit<CartItem, "qty"> {
  return {
    id: p.id, name: p.name, price: p.price, unit_label: perLabel(p.measure_unit),
    image_url: p.image_url, weight: true, unit: p.measure_unit, total,
  };
}

function norm(r: any): Product {
  const inv = Array.isArray(r.inventory) ? r.inventory[0] : r.inventory;
  return {
    id: r.id, category_id: r.category_id, name: r.name, brand: r.brand ?? null, unit_label: r.unit_label ?? null,
    description: r.description ?? null, image_url: r.image_url ?? null,
    images: Array.isArray(r.images) ? r.images : [], price: Number(r.price),
    mrp: r.mrp == null ? null : Number(r.mrp), stock: inv?.stock ?? 0, variant_group: r.variant_group ?? null,
    highlights: Array.isArray(r.highlights) ? r.highlights : [], sort_order: r.sort_order ?? 0,
    sold_by_weight: !!r.sold_by_weight, measure_unit: r.measure_unit === "ml" ? "ml" : "g",
    allow_custom: r.allow_custom !== false, options: [],
  };
}

async function fetchProducts() {
  const cols =
    "id, category_id, name, brand, unit_label, description, image_url, images, price, mrp, variant_group, highlights, sort_order, sold_by_weight, measure_unit, allow_custom, inventory(stock)";
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("products")
      .select(cols)
      .eq("is_active", true)
      .order("sort_order")
      .order("name")
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out.map(norm);
}

async function fetchOptions() {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.rpc("get_weight_options").range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

let cache: { at: number; data: Catalog } | null = null;

export async function loadCatalog(): Promise<Catalog> {
  if (cache && Date.now() - cache.at < 30000) return cache.data;
  const [s, c, products, optRows] = await Promise.all([
    supabase.from("store_settings").select("store_name, eta_minutes, free_delivery_above, is_open").single(),
    supabase.from("categories").select("id, name, slug, image_url, sort_order, parent_id").eq("is_active", true).order("sort_order").order("name"),
    fetchProducts(),
    fetchOptions().catch(() => [] as any[]),
  ]);
  if (c.error) throw c.error;
  const byId = new Map<string, WOption[]>();
  for (const o of optRows) {
    const a = byId.get(o.product_id) ?? [];
    a.push({
      amount: Number(o.amount), price: Number(o.price), mrp: o.mrp == null ? null : Number(o.mrp),
      base: Number(o.base_price), pct: Number(o.pct),
    });
    byId.set(o.product_id, a);
  }
  products.forEach((p) => {
    p.options = (byId.get(p.id) ?? []).sort((a, b) => a.amount - b.amount);
  });
  const data: Catalog = { cats: (c.data as Cat[]) ?? [], products, settings: (s.data as Settings) ?? null };
  cache = { at: Date.now(), data };
  return data;
}

export function useCatalog() {
  const [data, setData] = useState<Catalog | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    loadCatalog()
      .then((d) => live && setData(d))
      .catch((e) => live && setErr(e?.message ?? "Could not load the shop"));
    return () => {
      live = false;
    };
  }, []);
  return {
    cats: data?.cats ?? [],
    products: data?.products ?? [],
    settings: data?.settings ?? null,
    loading: !data && !err,
    err,
  };
}
