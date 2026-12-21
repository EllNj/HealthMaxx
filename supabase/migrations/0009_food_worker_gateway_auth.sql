-- The scheduler uses a server JWT stored in Vault as well as its private worker secret.
-- Provision food_worker_auth_token securely during deployment; never commit its value.
drop function if exists public.set_food_worker_gateway_token(text);
create or replace function public.set_food_worker_gateway_token(p_token text, p_project_url text) returns void
language plpgsql security definer set search_path = '' as $$
declare secret_id uuid;
begin
  if auth.role() is distinct from 'service_role' or p_token is null or length(p_token) < 100
    or p_project_url is null or p_project_url !~ '^https://[a-z0-9]{20}[.]supabase[.]co$' then
    raise exception 'Server authentication required.';
  end if;
  select id into secret_id from vault.secrets where name = 'food_worker_auth_token' limit 1;
  if secret_id is null then
    perform vault.create_secret(p_token, 'food_worker_auth_token');
  else
    perform vault.update_secret(secret_id, p_token);
  end if;
  select id into secret_id from vault.secrets where name = 'food_worker_url' limit 1;
  if secret_id is null then
    perform vault.create_secret(p_project_url || '/functions/v1/process-food-queue', 'food_worker_url');
  else
    perform vault.update_secret(secret_id, p_project_url || '/functions/v1/process-food-queue');
  end if;
end;
$$;
revoke all on function public.set_food_worker_gateway_token(text,text) from public, anon, authenticated;
grant execute on function public.set_food_worker_gateway_token(text,text) to service_role;

create or replace function public.tick_food_analysis() returns void
language plpgsql security definer set search_path = '' as $$
declare worker_auth text;
begin
  select decrypted_secret into worker_auth from vault.decrypted_secrets where name = 'food_worker_auth_token' limit 1;
  if worker_auth is null then return; end if;
  if exists (select 1 from public.food_analysis_jobs where
    (status = 'pending' and next_attempt_at <= now()) or
    (status = 'processing' and lease_expires_at < now())) then
    perform net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'food_worker_url' limit 1),
      headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || worker_auth,
        'x-food-worker-secret',
        (select decrypted_secret from vault.decrypted_secrets where name = 'food_worker_secret' limit 1)),
      body := '{}'::jsonb, timeout_milliseconds := 140000);
  end if;
end;
$$;
revoke all on function public.tick_food_analysis() from public, anon, authenticated;
