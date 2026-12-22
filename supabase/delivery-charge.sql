drop function if exists public.shop_save_product(text, numeric, text, text, integer, boolean, uuid, uuid);

create or replace function public.shop_save_product(
  p_name text, p_mrp numeric, p_unit text, p_image text, p_stock integer, p_active boolean,
  p_id uuid default null, p_store uuid default null, p_delivery numeric default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_store uuid; v_id uuid; v_cat uuid; v_del numeric;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if public.is_admin() and p_store is not null then
    v_store := p_store;
  else
    select id into v_store from public.dark_stores where manager_id = auth.uid() order by created_at limit 1;
  end if;
  if v_store is null then raise exception 'You are not assigned to a shop'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Name is required'; end if;
  if p_mrp is null or p_mrp <= 0 then raise exception 'MRP must be more than 0'; end if;
  if p_stock is null or p_stock < 0 then raise exception 'Stock cannot be negative'; end if;
  if p_delivery is not null and p_delivery < 0 then raise exception 'Delivery charge cannot be negative'; end if;

  if p_id is null then
    v_del := case when public.is_admin() and p_delivery is not null then p_delivery else 0 end;
    select id into v_cat from public.categories where slug = 'shop-items' limit 1;
    insert into public.products
      (category_id, name, slug, image_url, unit_label, price, mrp, regular_price, is_active, store_id, delivery_charge)
    values
      (v_cat, trim(p_name),
       lower(regexp_replace(trim(p_name), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(gen_random_uuid()::text, 1, 6),
       nullif(trim(p_image), ''), nullif(trim(p_unit), ''),
       p_mrp + v_del, p_mrp, p_mrp + v_del, coalesce(p_active, true), v_store, v_del)
    returning id into v_id;
  else
    select coalesce(delivery_charge, 0) into v_del from public.products where id = p_id and store_id = v_store;
    if not found then raise exception 'Product not found in your shop'; end if;
    if public.is_admin() and p_delivery is not null then v_del := p_delivery; end if;
    update public.products set
      name = trim(p_name), image_url = nullif(trim(p_image), ''), unit_label = nullif(trim(p_unit), ''),
      mrp = p_mrp, regular_price = p_mrp + v_del, price = p_mrp + v_del,
      delivery_charge = v_del, is_active = coalesce(p_active, true)
    where id = p_id and store_id = v_store
    returning id into v_id;
  end if;

  insert into public.store_inventory (store_id, product_id, stock)
  values (v_store, v_id, p_stock)
  on conflict (store_id, product_id) do update set stock = excluded.stock, updated_at = now();
  return v_id;
end; $$;

create or replace function public.shop_my_products() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'name', p.name, 'mrp', p.mrp, 'delivery_charge', p.delivery_charge, 'price', p.price,
    'unit_label', p.unit_label, 'image_url', p.image_url, 'is_active', p.is_active,
    'stock', coalesce(si.stock, 0)
  ) order by p.created_at desc), '[]'::jsonb)
  from public.products p
  join public.dark_stores d on d.id = p.store_id and d.manager_id = auth.uid()
  left join public.store_inventory si on si.product_id = p.id and si.store_id = p.store_id;
$$;

create or replace function public.owner_shop_products(p_store uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Owner only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'name', p.name, 'mrp', p.mrp, 'delivery_charge', p.delivery_charge, 'price', p.price,
    'unit_label', p.unit_label, 'image_url', p.image_url, 'is_active', p.is_active,
    'stock', coalesce(si.stock, 0)
  ) order by p.created_at desc), '[]'::jsonb)
  from public.products p
  left join public.store_inventory si on si.product_id = p.id and si.store_id = p.store_id
  where p.store_id = p_store);
end; $$;

revoke execute on function public.shop_save_product(text, numeric, text, text, integer, boolean, uuid, uuid, numeric) from public, anon;
grant execute on function public.shop_save_product(text, numeric, text, text, integer, boolean, uuid, uuid, numeric) to authenticated;
