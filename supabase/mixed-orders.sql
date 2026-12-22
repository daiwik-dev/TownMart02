-- 1. groceries are only served by grocery stores
create or replace function public.serving_store(p_point geography)
 returns table(store_id uuid, store_name text, km numeric, eta integer)
 language sql stable security definer set search_path to 'public'
as $function$
  select d.id, d.name,
         round((st_distance(d.location, p_point) / 1000.0)::numeric, 2),
         ceil(d.prep_minutes + d.delay_minutes + (st_distance(d.location, p_point) / 1000.0) / d.speed_kmph * 60)::int
    from public.dark_stores d
   where d.is_open and d.section = 'groceries' and st_dwithin(d.location, p_point, d.radius_m)
   order by 4, st_distance(d.location, p_point)
   limit 1;
$function$;

-- 2. old restaurant order function is replaced
drop function if exists public.place_shop_order(uuid, jsonb, text, text, text, double precision, double precision, text, text);

create or replace function public.place_shop_order_v2(
  p_store uuid, p_items jsonb, p_address_id uuid, p_notes text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  a public.addresses;
  v_shop public.dark_stores%rowtype;
  v_row record; v_prod record;
  v_sub numeric := 0;
  v_dist double precision; v_eta int; v_oid uuid; v_num bigint; v_cname text;
begin
  if v_uid is null then raise exception 'Please log in to place an order'; end if;
  if exists (select 1 from public.profiles where id = v_uid and is_blocked) then
    raise exception 'Your account cannot place orders';
  end if;
  select * into a from public.addresses where id = p_address_id and user_id = v_uid;
  if not found then raise exception 'Address not found'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your restaurant cart is empty';
  end if;
  if jsonb_array_length(p_items) > 60 then raise exception 'Too many items in one order'; end if;

  select * into v_shop from public.dark_stores where id = p_store and section <> 'groceries';
  if not found then raise exception 'Restaurant not found'; end if;
  if not v_shop.is_open then raise exception '% is closed right now', v_shop.name; end if;

  v_dist := st_distance(v_shop.location::geography, a.location::geography);
  if v_dist > v_shop.radius_m then
    raise exception '% delivers within % km. This address is about % km away.',
      v_shop.name, round((v_shop.radius_m / 1000.0)::numeric, 1), round((v_dist / 1000.0)::numeric, 1);
  end if;

  for v_row in
    select (e->>'product_id')::uuid as pid, sum((e->>'qty')::int) as q
    from jsonb_array_elements(p_items) e group by 1
  loop
    if coalesce(v_row.q, 0) < 1 or v_row.q > 50 then raise exception 'Invalid quantity'; end if;
    select p.id, p.name, p.price, si.stock into v_prod
    from public.products p
    join public.store_inventory si on si.product_id = p.id and si.store_id = p.store_id
    where p.id = v_row.pid and p.store_id = p_store and p.is_active
    for update of si;
    if not found then raise exception 'An item in your cart is no longer available'; end if;
    if v_prod.stock < v_row.q then
      raise exception '% is not available in that quantity right now. Please reduce it.', v_prod.name;
    end if;
    v_sub := v_sub + v_prod.price * v_row.q;
  end loop;

  select full_name into v_cname from public.profiles where id = v_uid;
  v_eta := coalesce(v_shop.prep_minutes, 5)
         + ceil((v_dist / 1000.0) / greatest(v_shop.speed_kmph, 1) * 60)::int
         + coalesce(v_shop.delay_minutes, 0);

  insert into public.orders
    (user_id, payment_method, subtotal, delivery_fee, discount, total, notes, address_text,
     customer_phone, delivery_point, customer_name, store_id, eta_minutes)
  values
    (v_uid, 'cod', v_sub, 0, 0, v_sub, nullif(trim(coalesce(p_notes, '')), ''),
     a.full_address || coalesce(', ' || a.landmark, ''), a.phone, a.location, v_cname, p_store, v_eta)
  returning id, order_number into v_oid, v_num;

  for v_row in
    select (e->>'product_id')::uuid as pid, sum((e->>'qty')::int) as q
    from jsonb_array_elements(p_items) e group by 1
  loop
    select p.name, p.unit_label, p.price into v_prod from public.products p where p.id = v_row.pid;
    insert into public.order_items (order_id, product_id, name, unit_label, price, qty)
    values (v_oid, v_row.pid, v_prod.name, v_prod.unit_label, v_prod.price, v_row.q::int);
    update public.store_inventory set stock = stock - v_row.q::int, updated_at = now()
    where store_id = p_store and product_id = v_row.pid;
  end loop;

  return jsonb_build_object('id', v_oid, 'order_number', v_num, 'total', v_sub, 'eta_minutes', v_eta);
end; $$;

-- 3. one call places both orders, or neither
create or replace function public.place_mixed_order(
  p_address_id uuid, p_shop_store uuid default null,
  p_shop_items jsonb default '[]'::jsonb, p_grocery_items jsonb default '[]'::jsonb,
  p_coupon text default null, p_notes text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_shop jsonb := null; v_groc uuid := null;
begin
  if auth.uid() is null then raise exception 'Please log in to place an order'; end if;
  if jsonb_array_length(coalesce(p_shop_items, '[]'::jsonb)) = 0
     and jsonb_array_length(coalesce(p_grocery_items, '[]'::jsonb)) = 0 then
    raise exception 'Your cart is empty';
  end if;
  if jsonb_array_length(coalesce(p_shop_items, '[]'::jsonb)) > 0 then
    if p_shop_store is null then raise exception 'Restaurant not found'; end if;
    v_shop := public.place_shop_order_v2(p_shop_store, p_shop_items, p_address_id, p_notes);
  end if;
  if jsonb_array_length(coalesce(p_grocery_items, '[]'::jsonb)) > 0 then
    v_groc := public.place_order(p_address_id, p_grocery_items, p_coupon, p_notes);
  end if;
  return jsonb_build_object('shop', v_shop, 'grocery', v_groc);
end; $$;

-- 4. orders for the restaurant shopkeeper and the owner
create or replace function public.shop_orders() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t.x order by t.created desc), '[]'::jsonb) from (
    select o.created_at as created, jsonb_build_object(
      'id', o.id, 'order_number', o.order_number, 'status', o.status::text, 'total', o.total,
      'customer_name', o.customer_name, 'customer_phone', o.customer_phone,
      'address_text', o.address_text, 'notes', o.notes, 'created_at', o.created_at,
      'eta_minutes', o.eta_minutes,
      'items', coalesce((select jsonb_agg(jsonb_build_object(
          'name', i.name, 'unit_label', i.unit_label, 'qty', i.qty, 'price', i.price))
        from public.order_items i where i.order_id = o.id), '[]'::jsonb)
    ) as x
    from public.orders o
    join public.dark_stores d on d.id = o.store_id and d.manager_id = auth.uid()
    order by o.created_at desc limit 50
  ) t;
$$;

create or replace function public.owner_shop_orders(p_store uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Owner only'; end if;
  return (select coalesce(jsonb_agg(t.x order by t.created desc), '[]'::jsonb) from (
    select o.created_at as created, jsonb_build_object(
      'id', o.id, 'order_number', o.order_number, 'status', o.status::text, 'total', o.total,
      'customer_name', o.customer_name, 'customer_phone', o.customer_phone,
      'address_text', o.address_text, 'notes', o.notes, 'created_at', o.created_at,
      'eta_minutes', o.eta_minutes,
      'items', coalesce((select jsonb_agg(jsonb_build_object(
          'name', i.name, 'unit_label', i.unit_label, 'qty', i.qty, 'price', i.price))
        from public.order_items i where i.order_id = o.id), '[]'::jsonb)
    ) as x
    from public.orders o where o.store_id = p_store
    order by o.created_at desc limit 50
  ) t);
end; $$;

create or replace function public.order_status_labels() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(enum_range(null::public.order_status)::text[]);
$$;

create or replace function public.shop_set_order_status(p_order uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare v_store uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select store_id into v_store from public.orders where id = p_order;
  if not found then raise exception 'Order not found'; end if;
  if not (public.is_admin() or exists (
    select 1 from public.dark_stores d where d.id = v_store and d.manager_id = auth.uid()
  )) then
    raise exception 'Not allowed';
  end if;
  if not public.is_admin() and p_status in ('out_for_delivery', 'delivered') then
    raise exception 'Only the owner or the rider can set this status';
  end if;
  update public.orders set status = p_status::public.order_status where id = p_order;
end; $$;

revoke execute on function
  public.place_shop_order_v2(uuid, jsonb, uuid, text),
  public.place_mixed_order(uuid, uuid, jsonb, jsonb, text, text),
  public.shop_orders(),
  public.order_status_labels(),
  public.shop_set_order_status(uuid, text)
from public, anon;
grant execute on function
  public.place_shop_order_v2(uuid, jsonb, uuid, text),
  public.place_mixed_order(uuid, uuid, jsonb, jsonb, text, text),
  public.shop_orders(),
  public.order_status_labels(),
  public.shop_set_order_status(uuid, text)
to authenticated;
