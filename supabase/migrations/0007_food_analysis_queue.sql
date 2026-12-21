-- Drafts are separate from food_entries: unapproved estimates never enter totals or Coach context.
create table public.food_analysis_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  logged_for_date date not null,
  input_type text not null check (input_type in ('text', 'photo')),
  description text not null default '' check (length(description) <= 4000),
  image_base64 text check (length(image_base64) <= 8000000),
  use_web_search boolean not null default false,
  status text not null default 'pending' check (status in ('pending','processing','review','paused','approved')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease_token uuid,
  lease_expires_at timestamptz,
  result jsonb,
  last_error text,
  created_at timestamptz not null default now(),
  check (length(trim(description)) > 0 or image_base64 is not null)
);
create index food_analysis_due_idx on public.food_analysis_jobs(next_attempt_at)
  where status in ('pending','processing');
create index food_analysis_user_idx on public.food_analysis_jobs(user_id, logged_for_date);
alter table public.food_analysis_jobs enable row level security;
create policy food_analysis_read on public.food_analysis_jobs for select to authenticated using (user_id = auth.uid());
create policy food_analysis_insert on public.food_analysis_jobs for insert to authenticated with check (user_id = auth.uid());
create policy food_analysis_delete on public.food_analysis_jobs for delete to authenticated using (user_id = auth.uid());
revoke all on public.food_analysis_jobs from anon, authenticated;
grant select, delete on public.food_analysis_jobs to authenticated;
grant insert (id,user_id,logged_for_date,input_type,description,image_base64,use_web_search)
  on public.food_analysis_jobs to authenticated;
grant all on public.food_analysis_jobs to service_role;

-- One leased job per invocation. Row locking prevents a cron tick and an app kick claiming it twice.
create function public.claim_food_analysis_job(p_user_id uuid default null, p_job_id uuid default null)
returns setof public.food_analysis_jobs language plpgsql security definer set search_path = '' as $$
begin
  update public.food_analysis_jobs set status = 'paused', lease_token = null,
    lease_expires_at = null, last_error = 'Analysis kept failing. Retry when ready.'
  where status in ('pending','processing') and attempts >= 12
    and (lease_expires_at is null or lease_expires_at < now())
    and (p_user_id is null or user_id = p_user_id);
  return query
  update public.food_analysis_jobs j set status = 'processing', attempts = j.attempts + 1,
    lease_token = gen_random_uuid(), lease_expires_at = now() + interval '3 minutes'
  where j.id = (
    select q.id from public.food_analysis_jobs q
    where ((q.status = 'pending' and q.next_attempt_at <= now())
      or (q.status = 'processing' and q.lease_expires_at < now()))
      and q.attempts < 12 and (p_user_id is null or q.user_id = p_user_id)
      and (p_job_id is null or q.id = p_job_id)
    order by q.next_attempt_at, q.created_at for update skip locked limit 1
  ) returning j.*;
end;
$$;
revoke all on function public.claim_food_analysis_job(uuid,uuid) from public, anon, authenticated;
grant execute on function public.claim_food_analysis_job(uuid,uuid) to service_role;

create function public.retry_food_analysis(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.food_analysis_jobs set status = 'pending', attempts = 0, next_attempt_at = now(),
    last_error = null, lease_token = null, lease_expires_at = null
  where id = p_id and user_id = auth.uid() and status = 'paused';
  if not found then raise exception 'This meal cannot be retried.'; end if;
end;
$$;
revoke all on function public.retry_food_analysis(uuid) from public, anon;
grant execute on function public.retry_food_analysis(uuid) to authenticated;

-- Approval + food insert are one transaction. Repeated approvals use the same primary key.
create function public.approve_food_analysis(p_id uuid, p_description text, p_total jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare j public.food_analysis_jobs; k text; v numeric;
begin
  select * into j from public.food_analysis_jobs where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'Meal not found.'; end if;
  if j.status = 'approved' then return j.id; end if;
  if j.status <> 'review' then raise exception 'This meal is not ready for review.'; end if;
  if length(trim(coalesce(p_description,''))) = 0 or length(p_description) > 4000 then
    raise exception 'Enter a meal name.';
  end if;
  foreach k in array array['calories','protein_g','carbs_g','fat_g','fiber_g','sugar_g','saturated_fat_g','sodium_mg'] loop
    if p_total->>k is null then
      if k in ('calories','protein_g','carbs_g','fat_g') then raise exception 'Missing nutrition value.'; end if;
    else
      if jsonb_typeof(p_total->k) <> 'number' then raise exception 'Invalid nutrition value.'; end if;
      v := (p_total->>k)::numeric;
      if v < 0 or v > 1000000 then raise exception 'Invalid nutrition value.'; end if;
    end if;
  end loop;
  insert into public.food_entries(id,user_id,logged_for_date,input_type,description,calories,
    protein_g,carbs_g,fat_g,fiber_g,sugar_g,saturated_fat_g,sodium_mg,gemini_raw,created_at)
  values (j.id,j.user_id,j.logged_for_date,j.input_type,trim(p_description),round((p_total->>'calories')::numeric),
    (p_total->>'protein_g')::numeric,(p_total->>'carbs_g')::numeric,(p_total->>'fat_g')::numeric,
    (p_total->>'fiber_g')::numeric,(p_total->>'sugar_g')::numeric,(p_total->>'saturated_fat_g')::numeric,
    (p_total->>'sodium_mg')::numeric,j.result,j.created_at);
  update public.food_analysis_jobs set status = 'approved', image_base64 = null where id = j.id;
  return j.id;
end;
$$;
revoke all on function public.approve_food_analysis(uuid,text,jsonb) from public, anon;
grant execute on function public.approve_food_analysis(uuid,text,jsonb) to authenticated;
