create or replace function public.shop_products(p_store uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(
    (to_jsonb(p) - 'stock' - 'delivery_charge' - 'mrp' - 'regular_price' - 'store_id')
      || jsonb_build_object('in_stock', coalesce(si.stock, 0) > 0)
    order by p.sort_order, p.name), '[]'::jsonb)
  from public.products p
  left join public.store_inventory si on si.product_id = p.id and si.store_id = p.store_id
  where p.store_id = p_store and p.is_active;
$$;
