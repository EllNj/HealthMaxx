-- These device credentials can only enqueue food; they cannot read account data or approve meals.
create table public.food_capture_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  primary key(user_id,device_id)
);
alter table public.food_capture_devices enable row level security;
revoke all on public.food_capture_devices from public, anon, authenticated;
grant all on public.food_capture_devices to service_role;

create function public.register_food_capture_device(p_device_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare secret text; expiry timestamptz := now()+interval '90 days';
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  secret := encode(extensions.gen_random_bytes(32),'hex');
  insert into public.food_capture_devices(user_id,device_id,token_hash,expires_at)
    values(auth.uid(),p_device_id,extensions.digest(secret,'sha256'),expiry)
  on conflict(user_id,device_id) do update set token_hash = excluded.token_hash,
    expires_at = excluded.expires_at,revoked_at = null;
  return jsonb_build_object('deviceToken',secret,'expiresAt',extract(epoch from expiry)*1000);
end $$;
revoke all on function public.register_food_capture_device(uuid) from public, anon;
grant execute on function public.register_food_capture_device(uuid) to authenticated;

create function public.revoke_food_capture_device(p_device_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.food_capture_devices set revoked_at = now() where user_id=auth.uid() and device_id=p_device_id;
$$;
revoke all on function public.revoke_food_capture_device(uuid) from public, anon;
grant execute on function public.revoke_food_capture_device(uuid) to authenticated;

create function public.enqueue_food_capture(p_token text,p_id uuid,p_date date,p_description text,p_image text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare device public.food_capture_devices; existing_owner uuid;
begin
  if p_token is null or length(p_token) <> 64 then raise exception 'Capture authorization required.' using errcode='28000'; end if;
  select * into device from public.food_capture_devices where token_hash=extensions.digest(p_token,'sha256')
    and revoked_at is null and expires_at>now() for update;
  if not found then raise exception 'Reconnect HealthMaxx to send food.' using errcode='28000'; end if;
  if p_id is null or p_date is null or p_date>current_date+1 or p_date<current_date-365
    or length(coalesce(p_description,''))>4000 or length(coalesce(p_image,''))>8000000
    or (length(trim(coalesce(p_description,'')))=0 and nullif(p_image,'') is null) then
    raise exception 'Invalid food capture.' using errcode='22023';
  end if;
  select user_id into existing_owner from public.food_analysis_jobs where id=p_id;
  if existing_owner is not null then
    if existing_owner<>device.user_id then raise exception 'Capture ID unavailable.'; end if;
    return p_id;
  end if;
  if (select count(*) from public.food_analysis_jobs where user_id=device.user_id and created_at>now()-interval '1 day')>=100 then
    raise exception 'Food import limit reached. Try again tomorrow.' using errcode='54000';
  end if;
  insert into public.food_analysis_jobs(id,user_id,logged_for_date,input_type,description,image_base64,use_web_search)
    values(p_id,device.user_id,p_date,case when p_image is null then 'text' else 'photo' end,
      coalesce(p_description,''),p_image,p_image is null);
  return p_id;
end $$;
revoke all on function public.enqueue_food_capture(text,uuid,date,text,text) from public, anon, authenticated;
grant execute on function public.enqueue_food_capture(text,uuid,date,text,text) to service_role;
