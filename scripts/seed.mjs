import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your local environment');
const client = createClient(url, key, { auth: { persistSession: false } });
const read = file => readFile(new URL(file, import.meta.url), 'utf8');
async function put(table, rows) {
  const { error } = await client.from(table).upsert(rows);
  if (error) throw new Error(`${table}: ${error.message}`);
}
for (const [file, store_id, prefix] of [['store', 'market07', ''], ['hall', 'hall', 'hall-']]) {
  const data = JSON.parse(await read(`../src/${file}.json`));
  await put('stores', [{ id: store_id, name: data.name }]);
  await put('bays', data.bays.map(bay => ({
    store_id, id: bay.id, product: bay.product, x: bay.x, z: bay.z, shelf_height: bay.height, aisle_width: bay.aisleWidth,
  })));
  for (const [night, label] of [['previous', 'Last night'], ['current', 'Tonight']]) {
    const scan_id = `${prefix}${night}`;
    await put('scans', [{ id: scan_id, store_id, label, source: 'synthetic' }]);
    const frames = (await read(`../public/${scan_id}.jsonl`)).trim().split('\n').map(line => JSON.parse(line));
    await put('frames', frames.map(frame => ({
      id: frame.id, scan_id, store_id, bay_id: frame.bay, offset_ms: frame.t, stock_state: frame.state, asset_path: frame.path,
    })));
  }
  console.log(`Seeded ${data.name}, its bays, and both scan replays.`);
}
const { rollouts } = JSON.parse(await read('../src/mujoco-rollouts.json'));
await put('sim_steps', Object.entries(rollouts).flatMap(([frame_id, byRobot]) =>
  Object.entries(byRobot).flatMap(([robot, { steps }]) =>
    steps.map(({ title, detail, result }, index) => ({ frame_id, robot, position: index + 1, title, detail, result })))));
console.log('Seeded Event Hall and supermarket MuJoCo verdicts.');
