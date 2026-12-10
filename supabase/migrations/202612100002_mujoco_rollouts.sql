create table public.sim_steps (
  frame_id text not null references public.frames(id),
  robot text not null check (robot in ('humanoid', 'cart')),
  position integer not null check (position between 1 and 4),
  title text not null,
  detail text not null,
  result text not null check (result in ('pass', 'fail', 'skipped')),
  primary key (frame_id, robot, position)
);

alter table public.sim_steps enable row level security;
revoke all on public.sim_steps from anon, authenticated;
grant all on public.sim_steps to service_role;

create or replace function public.start_demo_job(request jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  raw_id text := request->>'id';
  command_id uuid;
  job_kind text := request->>'kind';
  scan_key text := request->>'night';
  target text;
  robot_name text;
  resolved_started bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  saved_payload jsonb;
  observation public.frames;
  recorded_steps integer;
begin
  if actor_id is null or raw_id is null or char_length(raw_id) <> 36
    or raw_id !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
    or job_kind is null or job_kind not in ('scan', 'robot')
    or scan_key is null or scan_key not in ('previous', 'current') then
    raise exception 'Invalid demo command';
  end if;
  command_id := raw_id::uuid;
  if job_kind = 'robot' then
    target := request->>'bay';
    robot_name := request->>'robot';
    if target is null or char_length(target) not between 1 and 16
      or robot_name is null or robot_name not in ('humanoid', 'cart') then
      raise exception 'Invalid robot run';
    end if;
  end if;
  -- The demo room is shared. Limit accidental command flooding per viewer.
  perform pg_advisory_xact_lock(hashtextextended(actor_id::text, 7));
  if (select count(*) from public.demo_commands where actor = actor_id and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Too many requests; try again in a minute';
  end if;
  if job_kind = 'robot' then
    select * into observation from public.frames where store_id = 'market07' and scan_id = scan_key and bay_id = target;
    if observation.id is null then
      raise exception 'Invalid robot run; apply the seed before running';
    end if;
    insert into public.robot_runs (id, scan_id, store_id, bay_id, robot, actor)
    values (command_id, scan_key, 'market07', target, robot_name, actor_id);

    insert into public.run_steps (run_id, position, title, detail, result, frame_id)
    select command_id, step.position, step.title, step.detail, step.result, step.frame_id
    from public.sim_steps as step where step.frame_id = observation.id and step.robot = robot_name;
    get diagnostics recorded_steps = row_count;
    if recorded_steps <> 4 then
      raise exception 'MuJoCo rollout unavailable; apply the seed before running';
    end if;
  end if;
  saved_payload := jsonb_build_object('id', command_id, 'kind', job_kind, 'night', scan_key, 'started', resolved_started,
    'bay', target, 'robot', robot_name);
  insert into public.demo_commands (id, kind, actor, payload)
  values (command_id, job_kind, actor_id, saved_payload);
  return saved_payload;
end;
$$;
