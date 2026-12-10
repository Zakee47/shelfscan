insert into public.stores (id, name)
values ('hall', 'Event Hall')
on conflict do nothing;

insert into public.bays (store_id, id, product, x, z, shelf_height, aisle_width)
values
  ('hall', 'T-01', 'Coffee', -2.4, 0.55, 0.74, 1.35),
  ('hall', 'T-02', 'Granola', 0, 0.55, 0.74, 0.85),
  ('hall', 'T-03', 'Tea', 2.4, 0.55, 0.74, 1.35)
on conflict do nothing;

insert into public.scans (id, store_id, label, source)
values
  ('hall-previous', 'hall', 'Last night', 'synthetic'),
  ('hall-current', 'hall', 'Tonight', 'synthetic')
on conflict do nothing;

insert into public.frames (id, scan_id, store_id, bay_id, offset_ms, stock_state, asset_path)
values
  ('hall-previous-T-01', 'hall-previous', 'hall', 'T-01', 1600, 'ok', '/evidence/hall-previous-T-01.svg'),
  ('hall-previous-T-02', 'hall-previous', 'hall', 'T-02', 3300, 'ok', '/evidence/hall-previous-T-02.svg'),
  ('hall-previous-T-03', 'hall-previous', 'hall', 'T-03', 5000, 'ok', '/evidence/hall-previous-T-03.svg'),
  ('hall-current-T-01', 'hall-current', 'hall', 'T-01', 1600, 'ok', '/evidence/hall-current-T-01.svg'),
  ('hall-current-T-02', 'hall-current', 'hall', 'T-02', 3300, 'gap', '/evidence/hall-current-T-02.svg'),
  ('hall-current-T-03', 'hall-current', 'hall', 'T-03', 5000, 'misplaced', '/evidence/hall-current-T-03.svg')
on conflict do nothing;

do $$
declare
  expected_frame text;
begin
  select scan.id || '-' || bay.id into expected_frame
  from (values ('hall-previous'), ('hall-current')) as scan(id)
  cross join (values ('T-01'), ('T-02'), ('T-03')) as bay(id)
  where not exists (
    select 1 from public.frames as frame
    where frame.id = scan.id || '-' || bay.id and frame.store_id = 'hall'
      and frame.scan_id = scan.id and frame.bay_id = bay.id
  )
  limit 1;
  if expected_frame is not null then
    raise exception 'Event Hall frame seed conflict: expected frame %', expected_frame;
  end if;
end;
$$;

-- MuJoCo checkpoint verdicts for the six baseline frames.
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
