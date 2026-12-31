-- Run after migration 0011, inside a rolled-back transaction.
do $$
declare owner_id uuid; exercise_ids uuid[]; ids uuid[]; again uuid[]; session_id uuid;
  row_ids uuid[]; plan jsonb; denied boolean; key text:='test-'||gen_random_uuid()::text; baseline text:=current_user;
begin
  select id into owner_id from auth.users limit 1;
  select array_agg(id) into exercise_ids from (select id from public.exercises where is_system order by id limit 2) e;
  if owner_id is null or cardinality(exercise_ids)<2 then raise exception 'Account and system exercises are required.'; end if;
  plan:=jsonb_build_array(jsonb_build_object('name','Day A','exercises',jsonb_build_array(
    jsonb_build_object('exercise_id',exercise_ids[1],'target_sets',2,'rest_seconds',90,'reps_min',8,'reps_max',12),
    jsonb_build_object('exercise_id',exercise_ids[2],'target_sets',2,'rest_seconds',90,'reps_min',8,'reps_max',12))));
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  set local role authenticated;
  select array_agg(id) into ids from public.install_starter_program(key,'Original starter',plan) id;
  update public.workout_templates set name='My edited routine' where id=ids[1];
  select array_agg(id) into again from public.install_starter_program(key,'Original starter',plan) id;
  if ids<>again or (select name from public.workout_templates where id=ids[1])<>'My edited routine' then
    raise exception 'Reinstall duplicated or overwrote a routine.';
  end if;
  insert into public.workout_sessions(user_id,template_id,name) values(owner_id,ids[1],'Snapshot test') returning id into session_id;
  update public.template_exercises set reps_min=10 where template_id=ids[1];
  if (select plan_snapshot->0->>'reps_min' from public.workout_sessions where id=session_id)<>'8' then
    raise exception 'A template edit changed an active workout prescription.';
  end if;
  select array_agg(id order by order_index desc) into row_ids from public.template_exercises where template_id=ids[1];
  perform public.reorder_template_exercises(ids[1],row_ids);
  if (select id from public.template_exercises where template_id=ids[1] order by order_index limit 1)<>row_ids[1] then raise exception 'Reorder failed.'; end if;
  denied:=false;
  begin perform public.reorder_template_exercises(ids[1],row_ids[1:1]); exception when others then denied:=true; end;
  if not denied then raise exception 'Partial reorder was accepted.'; end if;
  denied:=false;
  begin perform public.install_starter_program(key||'-bad','Invalid',jsonb_build_array(jsonb_build_object('name','Bad','exercises',jsonb_build_array(jsonb_build_object('exercise_id',exercise_ids[1])))));
  exception when others then denied:=true; end;
  if not denied or exists(select 1 from public.workout_templates where source_key=key||'-bad:1') then raise exception 'Invalid install left partial data.'; end if;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  denied:=false;
  begin perform public.reorder_template_exercises(ids[1],row_ids); exception when others then denied:=true; end;
  if not denied then raise exception 'Another account reordered the routine.'; end if;
  execute format('set local role %I',baseline);
end $$;
select 'Starter install, idempotency, immutable session prescription, atomic reorder, ownership and rollback checks passed.' as result;
