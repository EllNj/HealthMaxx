-- A minute scheduler survives app closure and worker restarts. No API key is committed here.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault with schema vault;

do $$ begin
  if not exists (select 1 from vault.secrets where name = 'food_worker_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'), 'food_worker_secret');
  end if;
end $$;

create function public.food_worker_authorized(p_secret text) returns boolean
language sql security definer set search_path = '' as $$
  select coalesce(length(p_secret) = 64 and p_secret = (
    select decrypted_secret from vault.decrypted_secrets where name = 'food_worker_secret' limit 1
  ), false);
$$;
revoke all on function public.food_worker_authorized(text) from public, anon, authenticated;
grant execute on function public.food_worker_authorized(text) to service_role;

create function public.tick_food_analysis() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.food_analysis_jobs where
    (status = 'pending' and next_attempt_at <= now()) or
    (status = 'processing' and lease_expires_at < now())) then
    perform net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'food_worker_url' limit 1),
      headers := jsonb_build_object('Content-Type','application/json','x-food-worker-secret',
        (select decrypted_secret from vault.decrypted_secrets where name = 'food_worker_secret' limit 1)),
      body := '{}'::jsonb, timeout_milliseconds := 140000);
  end if;
end;
$$;
revoke all on function public.tick_food_analysis() from public, anon, authenticated;
select cron.schedule('healthmaxx-food-analysis', '* * * * *', 'select public.tick_food_analysis();');
