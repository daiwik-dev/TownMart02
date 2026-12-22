-- 1. stop exposing exact stock (customers see at most 10)
create or replace function public.shop_products(p_store uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(
    to_jsonb(p) || jsonb_build_object('stock', case when coalesce(si.stock, 0) > 0 then 99 else 0 end)
    order by p.sort_order, p.name), '[]'::jsonb)
  from public.products p
  left join public.store_inventory si on si.product_id = p.id and si.store_id = p.store_id
  where p.store_id = p_store and p.is_active;
$$;

-- 2. place an order with one shop
create or replace function public.place_shop_order(
  p_store uuid, p_items jsonb, p_name text, p_phone text, p_address text,
  p_lat double precision, p_lng double precision,
  p_notes text default null, p_payment text default 'cod'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_shop public.dark_stores%rowtype;
  v_row record;
  v_prod record;
  v_sub numeric := 0;
  v_min numeric := 0;
  v_dist double precision;
  v_eta int;
  v_oid uuid;
  v_num bigint;
begin
  if v_uid is null then raise exception 'Please sign in to place an order'; end if;
  if exists (select 1 from public.profiles where id = v_uid and is_blocked) then
    raise exception 'Your account cannot place orders';
  end if;
  if coalesce(p_payment, 'cod') <> 'cod' then raise exception 'Only cash on delivery is available right now'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Enter your name'; end if;
  if length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 10 then raise exception 'Enter a valid phone number'; end if;
  if length(trim(coalesce(p_address, ''))) < 8 then raise exception 'Enter your full delivery address'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Share your location so we can deliver to you';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty';
  end if;
  if jsonb_array_length(p_items) > 60 then raise exception 'Too many items in one order'; end if;

  select * into v_shop from public.dark_stores where id = p_store;
  if not found then raise exception 'Shop not found'; end if;
  if not v_shop.is_open then raise exception 'This shop is closed right now'; end if;

  v_dist := st_distance(
    v_shop.location::geography,
    st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography
  );
  if v_dist > v_shop.radius_m then
    raise exception 'This shop delivers within % km. You are about % km away.',
      round((v_shop.radius_m / 1000.0)::numeric, 1), round((v_dist / 1000.0)::numeric, 1);
  end if;

  select coalesce(min_order_amount, 0) into v_min from public.store_settings where id = 1;

  -- pass 1: validate, lock stock, compute subtotal from database prices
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

  if v_sub < v_min then raise exception 'Minimum order is Rs %', v_min; end if;

  v_eta := coalesce(v_shop.prep_minutes, 5)
         + ceil((v_dist / 1000.0) / greatest(v_shop.speed_kmph, 1) * 60)::int
         + coalesce(v_shop.delay_minutes, 0);

  insert into public.orders
    (user_id, payment_method, subtotal, delivery_fee, discount, total, notes, address_text,
     customer_phone, delivery_point, delivery_lat, delivery_lng, customer_name, store_id, eta_minutes)
  values
    (v_uid, 'cod', v_sub, 0, 0, v_sub, nullif(trim(coalesce(p_notes, '')), ''), trim(p_address),
     trim(p_phone), st_setsrid(st_makepoint(p_lng, p_lat), 4326), p_lat, p_lng, trim(p_name), p_store, v_eta)
  returning id, order_number into v_oid, v_num;

  -- pass 2: items and stock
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

revoke execute on function public.place_shop_order(uuid, jsonb, text, text, text, double precision, double precision, text, text) from public, anon;
grant execute on function public.place_shop_order(uuid, jsonb, text, text, text, double precision, double precision, text, text) to authenticated;
