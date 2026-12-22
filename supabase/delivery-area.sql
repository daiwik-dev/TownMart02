-- owner controls the delivery radius of every shop
drop function if exists public.owner_save_shop(text, text, double precision, double precision, boolean, text, uuid, text, text);

create or replace function public.owner_save_shop(
  p_name text, p_section text, p_lat double precision, p_lng double precision,
  p_is_open boolean, p_manager_email text, p_id uuid default null,
  p_image text default null, p_description text default null, p_radius_m integer default null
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
  if p_radius_m is not null and (p_radius_m < 300 or p_radius_m > 50000) then
    raise exception 'Delivery radius must be between 0.3 km and 50 km';
  end if;
  if coalesce(trim(p_manager_email), '') <> '' then
    select id into v_mgr from auth.users where lower(email) = lower(trim(p_manager_email));
    if v_mgr is null then
      raise exception 'No account with that email. Ask the shopkeeper to sign up first.';
    end if;
  end if;
  if p_id is null then
    insert into public.dark_stores (name, section, location, is_open, manager_id, image_url, description, radius_m)
    values (trim(p_name), p_section, st_setsrid(st_makepoint(p_lng, p_lat), 4326), coalesce(p_is_open, true), v_mgr,
            nullif(trim(coalesce(p_image, '')), ''), nullif(trim(coalesce(p_description, '')), ''),
            coalesce(p_radius_m, 3000))
    returning id into v_id;
  else
    update public.dark_stores set
      name = trim(p_name), section = p_section,
      location = st_setsrid(st_makepoint(p_lng, p_lat), 4326),
      is_open = coalesce(p_is_open, is_open), manager_id = v_mgr,
      image_url = nullif(trim(coalesce(p_image, '')), ''),
      description = nullif(trim(coalesce(p_description, '')), ''),
      radius_m = coalesce(p_radius_m, radius_m)
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Shop not found'; end if;
  end if;

  -- keep the older single-store setting in step with the one grocery store
  if p_section = 'groceries' and (select count(*) from public.dark_stores where section = 'groceries') = 1 then
    update public.store_settings set
      center = st_setsrid(st_makepoint(p_lng, p_lat), 4326),
      delivery_radius_m = (select radius_m from public.dark_stores where id = v_id)
    where id = 1;
  end if;
  return v_id;
end; $$;

create or replace function public.owner_list_shops() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Owner only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'name', d.name, 'section', d.section, 'is_open', d.is_open,
    'image_url', d.image_url, 'description', d.description, 'radius_m', d.radius_m,
    'lat', st_y(d.location::geometry), 'lng', st_x(d.location::geometry),
    'manager_email', u.email,
    'product_count', (select count(*) from public.products p where p.store_id = d.id)
  ) order by d.section, d.name), '[]'::jsonb)
  from public.dark_stores d left join auth.users u on u.id = d.manager_id);
end; $$;

revoke execute on function public.owner_save_shop(text, text, double precision, double precision, boolean, text, uuid, text, text, integer) from public, anon;
grant execute on function public.owner_save_shop(text, text, double precision, double precision, boolean, text, uuid, text, text, integer) to authenticated;

-- reset the oversized test radius on restaurants
update public.dark_stores set radius_m = 3000 where section <> 'groceries' and radius_m > 20000;

-- grocery store and service area: centre Kotturu, 5 km
update public.dark_stores
   set location = st_setsrid(st_makepoint(76.217, 14.817), 4326), radius_m = 5000
 where section = 'groceries' and (select count(*) from public.dark_stores where section = 'groceries') = 1;

update public.store_settings
   set center = st_setsrid(st_makepoint(76.217, 14.817), 4326), delivery_radius_m = 5000
 where id = 1;

-- check the result
select d.name, d.section, d.radius_m,
       st_y(d.location::geometry) as lat, st_x(d.location::geometry) as lng,
       (select delivery_radius_m from public.store_settings where id = 1) as settings_radius_m
from public.dark_stores d order by d.section, d.name;
