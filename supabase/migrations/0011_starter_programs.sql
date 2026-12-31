alter table public.template_exercises add column reps_min integer, add column reps_max integer;
alter table public.template_exercises add constraint template_rep_range check (
  (reps_min is null and reps_max is null) or
  (reps_min is not null and reps_max is not null and reps_min between 1 and 100 and reps_max between reps_min and 100));
alter table public.workout_templates add column source_key text;
create unique index workout_template_source_idx on public.workout_templates(user_id,source_key) where source_key is not null;
alter table public.workout_sessions add column plan_snapshot jsonb;
alter table public.workout_sessions add constraint workout_plan_array check (plan_snapshot is null or jsonb_typeof(plan_snapshot)='array');

-- New workouts keep their original prescription even if the source routine is edited later.
create function public.freeze_workout_plan() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.template_id is null then new.plan_snapshot := '[]'::jsonb; return new; end if;
  if not exists(select 1 from public.workout_templates where id=new.template_id and user_id=new.user_id) then
    raise exception 'Routine is not available to this account.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('exercise',to_jsonb(e),'template_exercise_id',t.id,
    'target_sets',t.target_sets,'rest_seconds',t.rest_seconds,'notes',t.notes,'order_index',t.order_index,
    'reps_min',t.reps_min,'reps_max',t.reps_max) order by t.order_index),'[]'::jsonb)
    into new.plan_snapshot from public.template_exercises t join public.exercises e on e.id=t.exercise_id
    where t.template_id=new.template_id and (e.is_system or e.user_id=new.user_id);
  return new;
end $$;
create trigger freeze_workout_plan before insert on public.workout_sessions
  for each row execute function public.freeze_workout_plan();

-- Validate and install every day in one transaction. Repeated installation preserves user edits.
create function public.install_starter_program(p_key text,p_name text,p_days jsonb) returns setof uuid
language plpgsql security definer set search_path='' as $$
declare day jsonb; item jsonb; template_id uuid; day_index integer:=0; exercise_index integer;
  owner_id uuid:=auth.uid(); source text; next_order integer;
begin
  if owner_id is null then raise exception 'Sign in first.'; end if;
  if p_key is null or p_key !~ '^[a-z0-9-]{1,80}$' or p_name is null or length(trim(p_name)) not between 1 and 120
    or coalesce(jsonb_typeof(p_days),'')<>'array' or jsonb_array_length(p_days) not between 1 and 7 then raise exception 'Invalid starter program.'; end if;
  -- Serialize installation for this account to make double taps idempotent.
  perform pg_advisory_xact_lock(hashtext(owner_id::text));
  select coalesce(max(order_index),-1)+1 into next_order from public.workout_templates where user_id=owner_id;
  for day in select * from jsonb_array_elements(p_days) loop
    day_index := day_index+1; source := p_key||':'||day_index;
    select id into template_id from public.workout_templates where user_id=owner_id and source_key=source;
    if template_id is not null then return next template_id; continue; end if;
    if length(trim(coalesce(day->>'name',''))) not between 1 and 120 or coalesce(jsonb_typeof(day->'exercises'),'')<>'array'
      or jsonb_array_length(day->'exercises') not between 1 and 30 then raise exception 'Invalid program day.'; end if;
    insert into public.workout_templates(user_id,name,order_index,source_key)
      values(owner_id,p_name||' · '||(day->>'name'),next_order,source) returning id into template_id;
    next_order:=next_order+1; exercise_index:=0;
    for item in select * from jsonb_array_elements(day->'exercises') loop
      if coalesce(jsonb_typeof(item->'target_sets'),'')<>'number' or coalesce(jsonb_typeof(item->'rest_seconds'),'')<>'number'
        or coalesce(jsonb_typeof(item->'reps_min'),'')<>'number' or coalesce(jsonb_typeof(item->'reps_max'),'')<>'number'
        or not exists(select 1 from public.exercises e where e.id=(item->>'exercise_id')::uuid and (e.is_system or e.user_id=owner_id))
        or (item->>'target_sets')::integer not between 1 and 12 or (item->>'rest_seconds')::integer not between 0 and 600
        or (item->>'reps_min')::integer not between 1 and 100 or (item->>'reps_max')::integer not between (item->>'reps_min')::integer and 100
        or length(coalesce(item->>'notes',''))>4000 then raise exception 'Invalid exercise prescription.'; end if;
      insert into public.template_exercises(template_id,exercise_id,order_index,target_sets,rest_seconds,notes,reps_min,reps_max)
        values(template_id,(item->>'exercise_id')::uuid,exercise_index,(item->>'target_sets')::integer,
          (item->>'rest_seconds')::integer,item->>'notes',(item->>'reps_min')::integer,(item->>'reps_max')::integer);
      exercise_index:=exercise_index+1;
    end loop;
    return next template_id;
  end loop;
end $$;
revoke all on function public.install_starter_program(text,text,jsonb) from public,anon;
grant execute on function public.install_starter_program(text,text,jsonb) to authenticated;

create function public.reorder_template_exercises(p_template_id uuid,p_ids uuid[]) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.workout_templates where id=p_template_id and user_id=auth.uid() for update;
  if not found then raise exception 'Routine not found.'; end if;
  if p_ids is null or cardinality(p_ids)<>(select count(*) from public.template_exercises where template_id=p_template_id)
    or cardinality(p_ids)<>(select count(distinct x) from unnest(p_ids) x)
    or exists(select 1 from unnest(p_ids) x where not exists(select 1 from public.template_exercises where id=x and template_id=p_template_id))
    then raise exception 'Exercise order is incomplete or invalid.'; end if;
  update public.template_exercises t set order_index=x.position-1
    from unnest(p_ids) with ordinality x(id,position) where t.id=x.id and t.template_id=p_template_id;
end $$;
revoke all on function public.reorder_template_exercises(uuid,uuid[]) from public,anon;
grant execute on function public.reorder_template_exercises(uuid,uuid[]) to authenticated;
