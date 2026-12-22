-- ===== TownMart shop system =====
alter table public.dark_stores add column if not exists section text not null default 'groceries';
alter table public.dark_stores drop constraint if exists dark_stores_section_check;
alter table public.dark_stores add constraint dark_stores_section_check
  check (section in ('food','groceries','fruits_veg'));
alter table public.dark_stores add column if not exists manager_id uuid references auth.users(id) on delete set null;
alter table public.dark_stores add column if not exists image_url text;
alter table public.dark_stores add column if not exists description text;

alter table public.products add column if not exists store_id uuid references public.dark_stores(id) on delete cascade;
create index if not exists products_store_id_idx on public.products(store_id);

insert into public.categories (name, slug, is_active, sort_order)
select 'Shop items', 'shop-items', false, 999
where not exists (select 1 from public.categories where slug = 'shop-items');

-- ===== who am I =====
create or replace function public.whoami() returns text
language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null then 'customer'
    when public.is_admin() then 'owner'
    when exists (select 1 from public.dark_stores where manager_id = auth.uid()) then 'shopkeeper'
    else 'customer' end;
$$;

-- ===== public (customer) functions =====
create or replace function public.list_shops(p_section text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'name', d.name, 'section', d.section, 'is_open', d.is_open,
    'image_url', d.image_url, 'description', d.description,
    'lat', st_y(d.location::geometry), 'lng', st_x(d.location::geometry)
  ) order by d.is_open desc, d.sort_order, d.name), '[]'::jsonb)
  from public.dark_stores d where d.section = p_section;
$$;

create or replace function public.get_shop(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', d.id, 'name', d.name, 'section', d.section, 'is_open', d.is_open,
    'image_url', d.image_url, 'description', d.description,
    'lat', st_y(d.location::geometry), 'lng', st_x(d.location::geometry))
  from public.dark_stores d where d.id = p_id;
$$;

create or replace function public.shop_products(p_store uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(
    to_jsonb(p) || jsonb_build_object('stock', coalesce(si.stock, 0))
    order by p.sort_order, p.name), '[]'::jsonb)
  from public.products p
  left join public.store_inventory si on si.product_id = p.id and si.store_id = p.store_id
  where p.store_id = p_store and p.is_active;
$$;

-- ===== shopkeeper functions =====
create or replace function public.my_shop() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', d.id, 'name', d.name, 'section', d.section, 'is_open', d.is_open,
    'lat', st_y(d.location::geometry), 'lng', st_x(d.location::geometry))
  from public.dark_stores d where d.manager_id = auth.uid()
  order by d.created_at limit 1;
$$;

create or replace function public.shop_set_open(p_open boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  update public.dark_stores set is_open = p_open where manager_id = auth.uid();
  if not found then raise exception 'You are not assigned to a shop'; end if;
end; $$;

create or replace function public.shop_set_location(p_lat double precision, p_lng double precision) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Invalid latitude or longitude';
  end if;
  update public.dark_stores set location = st_setsrid(st_makepoint(p_lng, p_lat), 4326)
  where manager_id = auth.uid();
  if not found then raise exception 'You are not assigned to a shop'; end if;
end; $$;

create or replace function public.shop_my_products() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'name', p.name, 'mrp', p.mrp, 'unit_label', p.unit_label,
    'image_url', p.image_url, 'is_active', p.is_active, 'stock', coalesce(si.stock, 0)
  ) order by p.created_at desc), '[]'::jsonb)
  from public.products p
  join public.dark_stores d on d.id = p.store_id and d.manager_id = auth.uid()
  left join public.store_inventory si on si.product_id = p.id and si.store_id = p.store_id;
$$;

create or replace function public.shop_save_product(
  p_name text, p_mrp numeric, p_unit text, p_image text, p_stock integer, p_active boolean,
  p_id uuid default null, p_store uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_store uuid; v_id uuid; v_cat uuid;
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

  if p_id is null then
    select id into v_cat from public.categories where slug = 'shop-items' limit 1;
    insert into public.products
      (category_id, name, slug, image_url, unit_label, price, mrp, regular_price, is_active, store_id, delivery_charge)
    values
      (v_cat, trim(p_name),
       lower(regexp_replace(trim(p_name), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(gen_random_uuid()::text, 1, 6),
       nullif(trim(p_image), ''), nullif(trim(p_unit), ''),
       p_mrp, p_mrp, p_mrp, coalesce(p_active, true), v_store, 0)
    returning id into v_id;
  else
    update public.products set
      name = trim(p_name), image_url = nullif(trim(p_image), ''), unit_label = nullif(trim(p_unit), ''),
      price = p_mrp, mrp = p_mrp, regular_price = p_mrp,
      is_active = coalesce(p_active, true), delivery_charge = 0
    where id = p_id and store_id = v_store
    returning id into v_id;
    if v_id is null then raise exception 'Product not found in your shop'; end if;
  end if;

  insert into public.store_inventory (store_id, product_id, stock)
  values (v_store, v_id, p_stock)
  on conflict (store_id, product_id) do update set stock = excluded.stock, updated_at = now();
  return v_id;
end; $$;

-- ===== owner functions =====
create or replace function public.owner_list_shops() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Owner only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'name', d.name, 'section', d.section, 'is_open', d.is_open,
    'lat', st_y(d.location::geometry), 'lng', st_x(d.location::geometry),
    'manager_email', u.email,
    'product_count', (select count(*) from public.products p where p.store_id = d.id)
  ) order by d.section, d.name), '[]'::jsonb)
  from public.dark_stores d left join auth.users u on u.id = d.manager_id);
end; $$;

create or replace function public.owner_save_shop(
  p_name text, p_section text, p_lat double precision, p_lng double precision,
  p_is_open boolean, p_manager_email text, p_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_mgr uuid; v_id uuid;
begin
  if not public.is_admin() then raise exception 'Owner only'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Shop name is required'; end if;
  if p_section not in ('food','groceries','fruits_veg') then raise exception 'Invalid section'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Invalid latitude or longitude';
  end if;
  if coalesce(trim(p_manager_email), '') <> '' then
    select id into v_mgr from auth.users where lower(email) = lower(trim(p_manager_email));
    if v_mgr is null then
      raise exception 'No account with that email. Ask the shopkeeper to sign up first.';
    end if;
  end if;
  if p_id is null then
    insert into public.dark_stores (name, section, location, is_open, manager_id)
    values (trim(p_name), p_section, st_setsrid(st_makepoint(p_lng, p_lat), 4326), coalesce(p_is_open, true), v_mgr)
    returning id into v_id;
  else
    update public.dark_stores set
      name = trim(p_name), section = p_section,
      location = st_setsrid(st_makepoint(p_lng, p_lat), 4326),
      is_open = coalesce(p_is_open, is_open), manager_id = v_mgr
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Shop not found'; end if;
  end if;
  return v_id;
end; $$;

create or replace function public.owner_shop_products(p_store uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Owner only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'name', p.name, 'mrp', p.mrp, 'unit_label', p.unit_label,
    'image_url', p.image_url, 'is_active', p.is_active, 'stock', coalesce(si.stock, 0)
  ) order by p.created_at desc), '[]'::jsonb)
  from public.products p
  left join public.store_inventory si on si.product_id = p.id and si.store_id = p.store_id
  where p.store_id = p_store);
end; $$;

create or replace function public.owner_set_product_active(p_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Owner only'; end if;
  update public.products set is_active = p_active where id = p_id and store_id is not null;
end; $$;

-- ===== permissions =====
revoke execute on function
  public.shop_set_open(boolean),
  public.shop_set_location(double precision, double precision),
  public.shop_my_products(),
  public.shop_save_product(text, numeric, text, text, integer, boolean, uuid, uuid),
  public.my_shop(),
  public.owner_list_shops(),
  public.owner_save_shop(text, text, double precision, double precision, boolean, text, uuid),
  public.owner_shop_products(uuid),
  public.owner_set_product_active(uuid, boolean)
from public, anon;
grant execute on function
  public.shop_set_open(boolean),
  public.shop_set_location(double precision, double precision),
  public.shop_my_products(),
  public.shop_save_product(text, numeric, text, text, integer, boolean, uuid, uuid),
  public.my_shop(),
  public.owner_list_shops(),
  public.owner_save_shop(text, text, double precision, double precision, boolean, text, uuid),
  public.owner_shop_products(uuid),
  public.owner_set_product_active(uuid, boolean)
to authenticated;
