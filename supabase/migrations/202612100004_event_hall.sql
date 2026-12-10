alter table public.demo_commands
  add column site_key text not null default 'store' check (site_key in ('store', 'hall'));

create index demo_commands_site_created_idx on public.demo_commands (site_key, created_at desc);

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
  selected_site text := coalesce(request->>'site', 'store');
  selected_store text;
  scan_id_for_site text;
  target text;
  robot_name text;
  resolved_started bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  saved_payload jsonb;
  target_bay public.bays;
  observation public.frames;
  recorded_steps integer;
  robot_width numeric;
  robot_reach numeric;
  clear_path boolean;
  within_reach boolean;
  found_gap boolean;
begin
  if actor_id is null or raw_id is null or char_length(raw_id) <> 36
    or raw_id !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
    or selected_site not in ('hall', 'store')
    or job_kind is null or job_kind not in ('scan', 'robot')
    or scan_key is null or scan_key not in ('previous', 'current') then
    raise exception 'Invalid demo command';
  end if;
  command_id := raw_id::uuid;
  selected_store := case when selected_site = 'hall' then 'hall' else 'market07' end;
  scan_id_for_site := case when selected_site = 'hall' then 'hall-' || scan_key else scan_key end;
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
    select * into observation from public.frames where store_id = selected_store and scan_id = scan_id_for_site and bay_id = target;
    if observation.id is null then
      raise exception 'Invalid robot run; apply the seed before running';
    end if;
    insert into public.robot_runs (id, scan_id, store_id, bay_id, robot, actor)
    values (command_id, scan_id_for_site, selected_store, target, robot_name, actor_id);

    if selected_site = 'store' then
      insert into public.run_steps (run_id, position, title, detail, result, frame_id)
      select command_id, step.position, step.title, step.detail, step.result, step.frame_id
      from public.sim_steps as step where step.frame_id = observation.id and step.robot = robot_name;
      get diagnostics recorded_steps = row_count;
      if recorded_steps <> 4 then
        raise exception 'MuJoCo rollout unavailable; apply the seed before running';
      end if;
    else
      select * into target_bay from public.bays where store_id = selected_store and id = target;
      clear_path := target_bay.aisle_width::numeric >= robot_width;
      within_reach := target_bay.shelf_height::numeric <= robot_reach;
      found_gap := observation.stock_state = 'gap';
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
  end if;
  saved_payload := jsonb_build_object('id', command_id, 'kind', job_kind, 'night', scan_key, 'started', resolved_started,
    'bay', target, 'robot', robot_name, 'site', selected_site);
  insert into public.demo_commands (id, kind, actor, payload, site_key)
  values (command_id, job_kind, actor_id, saved_payload, selected_site);
  return saved_payload;
end;
$$;
