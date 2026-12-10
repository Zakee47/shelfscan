-- Snapshot of the generated verdicts for Event Hall installations with seeded frames.
insert into public.sim_steps (frame_id, robot, position, title, detail, result)
select simulated.*
from (values
  ('hall-previous-T-01', 'humanoid', 1, 'Path clearance', '1.35 m aisle / 0.65 m chassis · arrived with no chassis contacts.', 'pass'),
  ('hall-previous-T-01', 'humanoid', 2, 'Shelf reach', 'Gripper reached 0.82 m / 0.83 m target.', 'pass'),
  ('hall-previous-T-01', 'humanoid', 3, 'Item and gap identified', 'Coffee · Stocked · simulated slot is obstructed.', 'fail'),
  ('hall-previous-T-01', 'humanoid', 4, 'Place item', 'Blocked by an earlier step.', 'skipped'),
  ('hall-previous-T-01', 'cart', 1, 'Path clearance', '1.35 m aisle / 0.95 m chassis · arrived with no chassis contacts.', 'pass'),
  ('hall-previous-T-01', 'cart', 2, 'Shelf reach', 'Gripper reached 0.82 m / 0.83 m target.', 'pass'),
  ('hall-previous-T-01', 'cart', 3, 'Item and gap identified', 'Coffee · Stocked · simulated slot is obstructed.', 'fail'),
  ('hall-previous-T-01', 'cart', 4, 'Place item', 'Blocked by an earlier step.', 'skipped'),
  ('hall-previous-T-02', 'humanoid', 1, 'Path clearance', '0.85 m aisle / 0.65 m chassis · arrived with no chassis contacts.', 'pass'),
  ('hall-previous-T-02', 'humanoid', 2, 'Shelf reach', 'Gripper reached 0.82 m / 0.83 m target.', 'pass'),
  ('hall-previous-T-02', 'humanoid', 3, 'Item and gap identified', 'Granola · Stocked · simulated slot is obstructed.', 'fail'),
  ('hall-previous-T-02', 'humanoid', 4, 'Place item', 'Blocked by an earlier step.', 'skipped'),
  ('hall-previous-T-02', 'cart', 1, 'Path clearance', '0.85 m aisle / 0.95 m chassis · chassis contact with T-02-approach-left.', 'fail'),
  ('hall-previous-T-02', 'cart', 2, 'Shelf reach', 'Blocked by an earlier step.', 'skipped'),
  ('hall-previous-T-02', 'cart', 3, 'Item and gap identified', 'Blocked by an earlier step.', 'skipped'),
  ('hall-previous-T-02', 'cart', 4, 'Place item', 'Blocked by an earlier step.', 'skipped'),
  ('hall-previous-T-03', 'humanoid', 1, 'Path clearance', '1.35 m aisle / 0.65 m chassis · arrived with no chassis contacts.', 'pass'),
  ('hall-previous-T-03', 'humanoid', 2, 'Shelf reach', 'Gripper reached 0.82 m / 0.83 m target.', 'pass'),
  ('hall-previous-T-03', 'humanoid', 3, 'Item and gap identified', 'Tea · Stocked · simulated slot is obstructed.', 'fail'),
  ('hall-previous-T-03', 'humanoid', 4, 'Place item', 'Blocked by an earlier step.', 'skipped'),
  ('hall-previous-T-03', 'cart', 1, 'Path clearance', '1.35 m aisle / 0.95 m chassis · arrived with no chassis contacts.', 'pass'),
  ('hall-previous-T-03', 'cart', 2, 'Shelf reach', 'Gripper reached 0.82 m / 0.83 m target.', 'pass'),
  ('hall-previous-T-03', 'cart', 3, 'Item and gap identified', 'Tea · Stocked · simulated slot is obstructed.', 'fail'),
  ('hall-previous-T-03', 'cart', 4, 'Place item', 'Blocked by an earlier step.', 'skipped'),
  ('hall-current-T-01', 'humanoid', 1, 'Path clearance', '1.35 m aisle / 0.65 m chassis · arrived with no chassis contacts.', 'pass'),
  ('hall-current-T-01', 'humanoid', 2, 'Shelf reach', 'Gripper reached 0.82 m / 0.83 m target.', 'pass'),
  ('hall-current-T-01', 'humanoid', 3, 'Item and gap identified', 'Coffee · Stocked · simulated slot is obstructed.', 'fail'),
  ('hall-current-T-01', 'humanoid', 4, 'Place item', 'Blocked by an earlier step.', 'skipped'),
  ('hall-current-T-01', 'cart', 1, 'Path clearance', '1.35 m aisle / 0.95 m chassis · arrived with no chassis contacts.', 'pass'),
  ('hall-current-T-01', 'cart', 2, 'Shelf reach', 'Gripper reached 0.82 m / 0.83 m target.', 'pass'),
  ('hall-current-T-01', 'cart', 3, 'Item and gap identified', 'Coffee · Stocked · simulated slot is obstructed.', 'fail'),
  ('hall-current-T-01', 'cart', 4, 'Place item', 'Blocked by an earlier step.', 'skipped'),
  ('hall-current-T-02', 'humanoid', 1, 'Path clearance', '0.85 m aisle / 0.65 m chassis · arrived with no chassis contacts.', 'pass'),
  ('hall-current-T-02', 'humanoid', 2, 'Shelf reach', 'Gripper reached 0.82 m / 0.83 m target.', 'pass'),
  ('hall-current-T-02', 'humanoid', 3, 'Item and gap identified', 'Granola · Shelf gap · simulated slot is clear.', 'pass'),
  ('hall-current-T-02', 'humanoid', 4, 'Place item', 'Parcel settled 0.1 cm from the target on the table.', 'pass'),
  ('hall-current-T-02', 'cart', 1, 'Path clearance', '0.85 m aisle / 0.95 m chassis · chassis contact with T-02-approach-left.', 'fail'),
  ('hall-current-T-02', 'cart', 2, 'Shelf reach', 'Blocked by an earlier step.', 'skipped'),
  ('hall-current-T-02', 'cart', 3, 'Item and gap identified', 'Blocked by an earlier step.', 'skipped'),
  ('hall-current-T-02', 'cart', 4, 'Place item', 'Blocked by an earlier step.', 'skipped'),
  ('hall-current-T-03', 'humanoid', 1, 'Path clearance', '1.35 m aisle / 0.65 m chassis · arrived with no chassis contacts.', 'pass'),
  ('hall-current-T-03', 'humanoid', 2, 'Shelf reach', 'Gripper reached 0.82 m / 0.83 m target.', 'pass'),
  ('hall-current-T-03', 'humanoid', 3, 'Item and gap identified', 'Tea · Misplaced · simulated slot is obstructed.', 'fail'),
  ('hall-current-T-03', 'humanoid', 4, 'Place item', 'Blocked by an earlier step.', 'skipped'),
  ('hall-current-T-03', 'cart', 1, 'Path clearance', '1.35 m aisle / 0.95 m chassis · arrived with no chassis contacts.', 'pass'),
  ('hall-current-T-03', 'cart', 2, 'Shelf reach', 'Gripper reached 0.82 m / 0.83 m target.', 'pass'),
  ('hall-current-T-03', 'cart', 3, 'Item and gap identified', 'Tea · Misplaced · simulated slot is obstructed.', 'fail'),
  ('hall-current-T-03', 'cart', 4, 'Place item', 'Blocked by an earlier step.', 'skipped')
) as simulated(frame_id, robot, position, title, detail, result)
join public.frames as frame on frame.id = simulated.frame_id and frame.store_id = 'hall'
on conflict (frame_id, robot, position) do nothing;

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
  observation public.frames;
  recorded_steps integer;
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

    insert into public.run_steps (run_id, position, title, detail, result, frame_id)
    select command_id, step.position, step.title, step.detail, step.result, step.frame_id
    from public.sim_steps as step where step.frame_id = observation.id and step.robot = robot_name;
    get diagnostics recorded_steps = row_count;
    if recorded_steps <> 4 then
      raise exception 'MuJoCo rollout unavailable; apply the seed before running';
    end if;
  end if;
  saved_payload := jsonb_build_object('id', command_id, 'kind', job_kind, 'night', scan_key, 'started', resolved_started,
    'bay', target, 'robot', robot_name, 'site', selected_site);
  insert into public.demo_commands (id, kind, actor, payload, site_key)
  values (command_id, job_kind, actor_id, saved_payload, selected_site);
  return saved_payload;
end;
$$;
