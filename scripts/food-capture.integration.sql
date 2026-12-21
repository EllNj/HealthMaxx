-- Run after migration 0010 inside BEGIN / ROLLBACK. No test imports are retained.
do $$
declare owner_id uuid; other_id uuid := gen_random_uuid(); test_device_id uuid := gen_random_uuid();
  job_id uuid := gen_random_uuid(); grant_json jsonb; old_token text; new_token text; n integer;
  baseline_role text := current_user; rejected boolean;
begin
  select id into owner_id from auth.users limit 1;
  if owner_id is null then raise exception 'An existing account is needed for this test.'; end if;
  if has_function_privilege('authenticated','public.enqueue_food_capture(text,uuid,date,text,text)','execute') then
    raise exception 'Clients can bypass capture authorization.';
  end if;
  if has_table_privilege('authenticated','public.food_capture_devices','select') then
    raise exception 'Clients can read device credential hashes.';
  end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  set local role authenticated;
  grant_json := public.register_food_capture_device(test_device_id);
  old_token := grant_json->>'deviceToken';
  if length(old_token) <> 64 then raise exception 'Invalid capture credential.'; end if;
  execute format('set local role %I',baseline_role);
  perform public.enqueue_food_capture(old_token,job_id,current_date-1,'Transactional capture test',null);
  perform public.enqueue_food_capture(old_token,job_id,current_date-1,'Duplicate request',null);
  select count(*) into n from public.food_analysis_jobs where id=job_id and user_id=owner_id
    and status='pending' and logged_for_date=current_date-1;
  if n<>1 then raise exception 'Capture was duplicated or stored for the wrong owner/date.'; end if;
  if exists(select 1 from public.food_entries where id=job_id) then raise exception 'Capture bypassed human review.'; end if;
  rejected := false;
  begin perform public.enqueue_food_capture(repeat('0',64),gen_random_uuid(),current_date,'Unauthorized',null);
  exception when invalid_authorization_specification then rejected := true; end;
  if not rejected then raise exception 'Unknown credential was accepted.'; end if;
  perform set_config('request.jwt.claim.sub',other_id::text,true);
  set local role authenticated;
  perform public.revoke_food_capture_device(test_device_id);
  execute format('set local role %I',baseline_role);
  if exists(select 1 from public.food_capture_devices where user_id=owner_id and device_id=test_device_id and revoked_at is not null) then
    raise exception 'Another account revoked the device.'; end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  set local role authenticated;
  grant_json := public.register_food_capture_device(test_device_id);
  new_token := grant_json->>'deviceToken';
  execute format('set local role %I',baseline_role);
  rejected := false;
  begin perform public.enqueue_food_capture(old_token,gen_random_uuid(),current_date,'Old grant',null);
  exception when invalid_authorization_specification then rejected := true; end;
  if not rejected then raise exception 'Rotated credential remained usable.'; end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  set local role authenticated;
  perform public.revoke_food_capture_device(test_device_id);
  execute format('set local role %I',baseline_role);
  rejected := false;
  begin perform public.enqueue_food_capture(new_token,gen_random_uuid(),current_date,'Revoked grant',null);
  exception when invalid_authorization_specification then rejected := true; end;
  if not rejected then raise exception 'Revoked credential was accepted.'; end if;
end $$;
select 'Food import scope, owner, date, duplicate prevention, rotation and revocation checks passed (rolled back).' as result;
