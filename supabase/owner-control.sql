-- ===== owner full control =====
drop function if exists public.owner_save_shop(text, text, double precision, double precision, boolean, text, uuid);

create or replace function public.owner_save_shop(
  p_name text, p_section text, p_lat double precision, p_lng double precision,
  p_is_open boolean, p_manager_email text, p_id uuid default null,
  p_image text default null, p_description text default null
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
    insert into public.dark_stores (name, section, location, is_open, manager_id, image_url, description)
    values (trim(p_name), p_section, st_setsrid(st_makepoint(p_lng, p_lat), 4326), coalesce(p_is_open, true), v_mgr,
            nullif(trim(coalesce(p_image, '')), ''), nullif(trim(coalesce(p_description, '')), ''))
    returning id into v_id;
  else
    update public.dark_stores set
      name = trim(p_name), section = p_section,
      location = st_setsrid(st_makepoint(p_lng, p_lat), 4326),
      is_open = coalesce(p_is_open, is_open), manager_id = v_mgr,
      image_url = nullif(trim(coalesce(p_image, '')), ''),
      description = nullif(trim(coalesce(p_description, '')), '')
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Shop not found'; end if;
  end if;
  return v_id;
end; $$;

create or replace function public.owner_list_shops() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Owner only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'name', d.name, 'section', d.section, 'is_open', d.is_open,
    'image_url', d.image_url, 'description', d.description,
    'lat', st_y(d.location::geometry), 'lng', st_x(d.location::geometry),
    'manager_email', u.email,
    'product_count', (select count(*) from public.products p where p.store_id = d.id)
  ) order by d.section, d.name), '[]'::jsonb)
  from public.dark_stores d left join auth.users u on u.id = d.manager_id);
end; $$;

create or replace function public.owner_set_shop_open(p_id uuid, p_open boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Owner only'; end if;
  update public.dark_stores set is_open = p_open where id = p_id;
  if not found then raise exception 'Shop not found'; end if;
end; $$;

create or replace function public.owner_delete_shop(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Owner only'; end if;
  begin
    delete from public.store_inventory where store_id = p_id;
    delete from public.products where store_id = p_id;
    delete from public.dark_stores where id = p_id;
  exception when foreign_key_violation then
    raise exception 'This shop is linked to orders or other records and cannot be deleted. Close it instead.';
  end;
  return 'deleted';
end; $$;

create or replace function public.shop_delete_product(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_store uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select store_id into v_store from public.products where id = p_id;
  if v_store is null then raise exception 'Product not found'; end if;
  if not (public.is_admin() or exists (
    select 1 from public.dark_stores d where d.id = v_store and d.manager_id = auth.uid()
  )) then
    raise exception 'Not allowed';
  end if;
  begin
    delete from public.store_inventory where product_id = p_id;
    delete from public.products where id = p_id;
    return 'deleted';
  exception when foreign_key_violation then
    update public.products set is_active = false where id = p_id;
    return 'hidden';
  end;
end; $$;

create or replace function public.owner_shop_orders(p_store uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Owner only'; end if;
  return (select coalesce(jsonb_agg(t.x), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', o.id, 'order_number', o.order_number, 'status', o.status::text,
      'total', o.total, 'customer_name', o.customer_name, 'created_at', o.created_at
    ) as x
    from public.orders o where o.store_id = p_store
    order by o.created_at desc limit 30
  ) t);
end; $$;

revoke execute on function
  public.owner_save_shop(text, text, double precision, double precision, boolean, text, uuid, text, text),
  public.owner_list_shops(),
  public.owner_set_shop_open(uuid, boolean),
  public.owner_delete_shop(uuid),
  public.shop_delete_product(uuid),
  public.owner_shop_orders(uuid)
from public, anon;
grant execute on function
  public.owner_save_shop(text, text, double precision, double precision, boolean, text, uuid, text, text),
  public.owner_list_shops(),
  public.owner_set_shop_open(uuid, boolean),
  public.owner_delete_shop(uuid),
  public.shop_delete_product(uuid),
  public.owner_shop_orders(uuid)
to authenticated;
