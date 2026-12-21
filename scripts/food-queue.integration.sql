-- Run inside a transaction AFTER migrations 0007 and 0008; always roll it back.
-- Fixtures use an existing account without changing that account or retaining any food rows.
do $$
declare
  owner_id uuid; job_id uuid := gen_random_uuid(); other_id uuid := gen_random_uuid();
  first_lease uuid; claimed public.food_analysis_jobs; baseline_role text := current_user;
  value jsonb := '{"calories":420,"protein_g":30,"carbs_g":40,"fat_g":15,"fiber_g":null}'::jsonb;
  rejected boolean; n integer;
begin
  select id into owner_id from auth.users limit 1;
  if owner_id is null then raise exception 'Integration test needs an existing account.'; end if;
  if has_function_privilege('authenticated','public.claim_food_analysis_job(uuid,uuid)','execute') then
    raise exception 'Clients must not claim worker jobs.';
  end if;
  if has_function_privilege('authenticated','public.food_worker_authorized(text)','execute') then
    raise exception 'Clients must not validate worker secrets.';
  end if;
  if has_function_privilege('authenticated','public.set_food_worker_gateway_token(text,text)','execute') then
    raise exception 'Clients must not provision scheduler credentials.';
  end if;
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  set local role authenticated;
  insert into public.food_analysis_jobs(id,user_id,logged_for_date,input_type,description,image_base64)
    values(job_id,owner_id,current_date-1,'photo','Transactional queue test','test-image');
  rejected := false;
  begin
    update public.food_analysis_jobs set status = 'review' where id = job_id;
  exception when insufficient_privilege then rejected := true; end;
  if not rejected then raise exception 'Clients must not overwrite worker state.'; end if;
  perform set_config('request.jwt.claim.sub', other_id::text, true);
  select count(*) into n from public.food_analysis_jobs where id = job_id;
  if n <> 0 then raise exception 'Draft RLS leaked another account meal.'; end if;
  rejected := false;
  begin
    perform public.approve_food_analysis(job_id,'Unauthorized',value);
  exception when others then rejected := true; end;
  if not rejected then raise exception 'Another account approved the meal.'; end if;
  execute format('set local role %I',baseline_role);
  select * into claimed from public.claim_food_analysis_job(owner_id,job_id);
  if claimed.status <> 'processing' or claimed.attempts <> 1 then raise exception 'Claim failed.'; end if;
  first_lease := claimed.lease_token;
  select count(*) into n from public.claim_food_analysis_job(owner_id,job_id);
  if n <> 0 then raise exception 'Concurrent claim duplicated the job.'; end if;
  update public.food_analysis_jobs set lease_expires_at = now()-interval '1 second' where id = job_id;
  select * into claimed from public.claim_food_analysis_job(owner_id,job_id);
  if claimed.attempts <> 2 or claimed.lease_token = first_lease then raise exception 'Expired lease did not recover.'; end if;
  update public.food_analysis_jobs set status = 'review' where id = job_id and lease_token = first_lease;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'Old worker overwrote a new lease.'; end if;
  update public.food_analysis_jobs set status = 'review',result = jsonb_build_object('total',value),
    lease_token = null,lease_expires_at = null where id = job_id;
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  set local role authenticated;
  rejected := false;
  begin
    perform public.approve_food_analysis(job_id,'Invalid',jsonb_set(value,'{calories}','-1'));
  exception when others then rejected := true; end;
  if not rejected then raise exception 'Negative calories were accepted.'; end if;
  perform public.approve_food_analysis(job_id,'Approved queue test',value);
  perform public.approve_food_analysis(job_id,'Duplicate approval',value);
  select count(*) into n from public.food_entries where id = job_id and logged_for_date = current_date-1 and calories = 420;
  if n <> 1 then raise exception 'Approval duplicated or changed the original meal date.'; end if;
  execute format('set local role %I',baseline_role);
  if (select image_base64 is not null from public.food_analysis_jobs where id = job_id) then
    raise exception 'Approved photo was not cleared.';
  end if;
  update public.food_analysis_jobs set status = 'pending',attempts = 12,lease_expires_at = null where id = job_id;
  perform public.claim_food_analysis_job(owner_id,job_id);
  if (select status from public.food_analysis_jobs where id = job_id) <> 'paused' then
    raise exception 'Attempt limit did not pause retries.';
  end if;
  delete from public.food_analysis_jobs where id = job_id;
  update public.food_analysis_jobs set status = 'review' where id = job_id and lease_token = claimed.lease_token;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'Cancelled meal was resurrected.'; end if;
end $$;
select 'Queue ownership, leasing, approval, retry cap and cancellation checks passed (rolled back).' as result;
