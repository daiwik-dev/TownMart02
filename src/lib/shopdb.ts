import { supabase } from "@/lib/supabase";

export const sdb = supabase;

// sections customers can open from the shop system
export const SECTIONS = [
  { slug: "food", title: "Fast Food & Restaurants", sub: "Hot meals from local kitchens", emoji: "\u{1F354}", cls: "from-orange-500 to-amber-400" },
];

// sections the owner can pick for a shop
export const OWNER_SECTIONS = [
  { slug: "food", title: "Fast Food & Restaurants" },
  { slug: "groceries", title: "Groceries & Daily Needs (main store)" },
];

export type FoodType = { id: string; name: string; emoji: string | null; sort_order: number };

export type Shop = {
  id: string; name: string; section: string; is_open: boolean;
  image_url: string | null; description: string | null; lat: number | null; lng: number | null;
  food_type_id?: string | null; labels?: string[];
};

export type ShopProduct = {
  id: string; name: string; price: number;
  unit_label: string | null; image_url: string | null; in_stock: boolean; is_active: boolean;
  labels?: string[];
  [k: string]: unknown;
};
