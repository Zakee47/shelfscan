create table public.stores (
  id text primary key,
  name text not null
);

create table public.bays (
  store_id text not null references public.stores(id),
  id text not null,
  product text not null,
  x real not null,
  z real not null,
  shelf_height real not null,
  aisle_width real not null,
  primary key (store_id, id)
);

create table public.scans (
  id text primary key,
  store_id text not null references public.stores(id),
  label text not null,
  source text not null check (source in ('synthetic', 'capture')),
  unique (id, store_id)
);

create table public.frames (
  id text primary key,
  scan_id text not null,
  store_id text not null,
  bay_id text not null,
  offset_ms integer not null check (offset_ms >= 0),
  stock_state text not null check (stock_state in ('ok', 'gap', 'misplaced')),
  asset_path text not null,
  foreign key (scan_id, store_id) references public.scans(id, store_id),
  foreign key (store_id, bay_id) references public.bays(store_id, id),
  unique (scan_id, bay_id)
);

create table public.robot_runs (
  id uuid primary key,
  scan_id text not null,
  store_id text not null,
  bay_id text not null,
  robot text not null check (robot in ('humanoid', 'cart')),
  actor uuid not null,
  started_at timestamptz not null default now(),
  foreign key (scan_id, store_id) references public.scans(id, store_id),
  foreign key (store_id, bay_id) references public.bays(store_id, id)
);

create table public.run_steps (
  run_id uuid not null references public.robot_runs(id) on delete cascade,
  position integer not null check (position between 1 and 4),
  title text not null,
  detail text not null,
  result text not null check (result in ('pass', 'fail', 'skipped')),
  frame_id text not null references public.frames(id),
  primary key (run_id, position)
);

create table public.demo_commands (
  id uuid primary key,
  kind text not null check (kind in ('scan', 'robot')),
  actor uuid not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table public.captures (
  id uuid primary key default gen_random_uuid(),
  frame_id text not null references public.frames(id),
  object_path text not null unique,
  created_at timestamptz not null default now()
);

do $$
declare
  rel text;
begin
  foreach rel in array array['stores','bays','scans','frames','robot_runs','run_steps','demo_commands','captures'] loop
    execute format('alter table public.%I enable row level security', rel);
    execute format('create policy "Authenticated demo viewers" on public.%I for select to authenticated using (true)', rel);
    execute format('revoke all on public.%I from anon, authenticated', rel);
    execute format('grant select on public.%I to authenticated', rel);
    execute format('grant all on public.%I to service_role', rel);
  end loop;
end $$;

create index demo_commands_created_idx on public.demo_commands (created_at desc);
create index demo_commands_actor_idx on public.demo_commands (actor, created_at desc);
create index captures_created_idx on public.captures (created_at desc);

insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values ('frames', 'frames', false, array['image/png'], 8388608);
create policy "Authenticated demo frame reads" on storage.objects
  for select to authenticated using (bucket_id = 'frames');

alter publication supabase_realtime add table public.demo_commands;

create function public.start_demo_job(request jsonb)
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
  target_bay public.bays;
  observation public.frames;
  robot_width numeric;
  robot_reach numeric;
  clear_path boolean;
  within_reach boolean;
  found_gap boolean;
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
    robot_width := case when robot_name = 'humanoid' then .65 else .95 end;
    robot_reach := case when robot_name = 'humanoid' then 1.9 else 1.35 end;
  end if;
  -- The demo room is shared. Limit accidental command flooding per viewer.
  perform pg_advisory_xact_lock(hashtextextended(actor_id::text, 7));
  if (select count(*) from public.demo_commands where actor = actor_id and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Too many requests; try again in a minute';
  end if;
  if job_kind = 'robot' then
    select * into target_bay from public.bays where store_id = 'market07' and id = target;
    select * into observation from public.frames where store_id = 'market07' and scan_id = scan_key and bay_id = target;
    if observation.id is null then
      raise exception 'Invalid robot run; apply the seed before running';
    end if;
    clear_path := target_bay.aisle_width::numeric >= robot_width;
    within_reach := target_bay.shelf_height::numeric <= robot_reach;
    found_gap := observation.stock_state = 'gap';
    insert into public.robot_runs (id, scan_id, store_id, bay_id, robot, actor)
    values (command_id, scan_key, 'market07', target, robot_name, actor_id);

    insert into public.run_steps (run_id, position, title, detail, result, frame_id)
    values
      (command_id, 1, 'Path clearance', format('%s m aisle / %s m required', target_bay.aisle_width, robot_width),
       case when clear_path then 'pass' else 'fail' end, observation.id),
      (command_id, 2, 'Shelf reach', case when clear_path then format('%s m target / %s m maximum', target_bay.shelf_height, robot_reach) else 'Blocked by an earlier step.' end,
       case when not clear_path then 'skipped' when within_reach then 'pass' else 'fail' end, observation.id),
      (command_id, 3, 'Item and gap identified', case when clear_path and within_reach then format('%s · %s', target_bay.product, observation.stock_state) else 'Blocked by an earlier step.' end,
       case when not (clear_path and within_reach) then 'skipped' when found_gap then 'pass' else 'fail' end, observation.id),
      (command_id, 4, 'Place item', case when clear_path and within_reach and found_gap then 'Placement simulated in the model; not a new observation.' else 'Blocked by an earlier step.' end,
       case when clear_path and within_reach and found_gap then 'pass' else 'skipped' end, observation.id);
  end if;
  saved_payload := jsonb_build_object('id', command_id, 'kind', job_kind, 'night', scan_key, 'started', resolved_started,
    'bay', target, 'robot', robot_name);
  insert into public.demo_commands (id, kind, actor, payload)
  values (command_id, job_kind, actor_id, saved_payload);
  return saved_payload;
end;
$$;

revoke all on function public.start_demo_job(jsonb) from public, anon;
grant execute on function public.start_demo_job(jsonb) to authenticated;
