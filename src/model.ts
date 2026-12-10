import store from './store.json';
import hall from './hall.json';
import rolloutData from './mujoco-rollouts.json';
import robots from './robots.json';
export { robots };

export type Bay = typeof store.bays[number];
export type SiteKey = 'hall' | 'store';
export type Site = {
  key: SiteKey; code: string; name: string; bays: Bay[]; defaultBay: string;
  floor: [number, number]; startPoint: Point; scanPrefix: string;
};
export const sites: Record<SiteKey, Site> = {
  hall: { ...hall, key: 'hall', code: 'HALL', defaultBay: 'T-02', floor: [7.2, 5.4], startPoint: { x: -3, z: -1.15, height: 1.1 }, scanPrefix: 'hall-' },
  store: { ...store, key: 'store', code: '07', defaultBay: 'A3-2', floor: [12, 11], startPoint: { x: -2.8, z: -4.6, height: .25 }, scanPrefix: '' },
};
export const resolveSite = (key: string | null) => key === 'store' ? sites.store : sites.hall;
export type Night = 'previous' | 'current';
export type Stock = 'ok' | 'gap' | 'misplaced';
export type Robot = 'humanoid' | 'cart';
export type Frame = {
  id: string; bay: string; t: number; state: Stock; x: number; z: number; height: number; path: string;
};
export type Step = { title: string; detail: string; result: 'pass' | 'fail' | 'skipped'; evidence: string; simFrame?: string };
export type Job =
  | { id: string; kind: 'scan'; night: Night; started: number }
  | { id: string; kind: 'robot'; night: Night; started: number; bay: string; robot: Robot };

type Rollout = { steps: Step[]; route: Point[] };
const rollouts = rolloutData.rollouts as Record<string, Record<Robot, Rollout> | undefined>;
export const rolloutEngine = rolloutData.engine;
export const states = { ok: 'Stocked', gap: 'Shelf gap', misplaced: 'Misplaced' } as const;
export const labels = { previous: 'Last night', current: 'Tonight' } as const;
export const stepDuration = 1400;

export function parseReplay(text: string): Frame[] {
  return text.trim().split('\n').filter(Boolean).map(line => JSON.parse(line) as Frame);
}

export function changedBays(previous: Frame[], current: Frame[]) {
  const before = new Map(previous.map(frame => [frame.bay, frame.state]));
  return current.filter(frame => before.has(frame.bay) && before.get(frame.bay) !== frame.state);
}

export function verdict(bay: Bay, frame: Frame, robot: Robot, site = sites.store): Step[] {
  if (bay.id !== frame.bay) return [];
  if (site.key === 'store') return rollouts[frame.id]?.[robot].steps ?? [];
  const spec = robots[robot];
  const checks = [
    { title: 'Path clearance', detail: `${bay.aisleWidth.toFixed(2)} m aisle / ${spec.width.toFixed(2)} m required`, pass: bay.aisleWidth >= spec.width },
    { title: 'Shelf reach', detail: `${bay.height.toFixed(2)} m target / ${spec.reach.toFixed(2)} m maximum`, pass: bay.height <= spec.reach },
    { title: 'Item and gap identified', detail: `${bay.product} · ${states[frame.state]}`, pass: frame.state === 'gap' },
    { title: 'Place item', detail: 'Placement simulated in the model; not a new observation.', pass: true },
  ];
  let blocked = false;
  return checks.map(({ title, detail, pass }) => {
    const result = blocked ? 'skipped' : pass ? 'pass' : 'fail';
    blocked ||= !pass;
    return { title, detail: result === 'skipped' ? 'Blocked by an earlier step.' : detail, result, evidence: frame.id };
  });
}

export type Point = { x: number; z: number; height: number };
export function robotPath(frame: Frame, robot: Robot, site = sites.store): Point[] {
  if (site.key === 'store') return rollouts[frame.id]?.[robot].route ?? [];
  const bay = site.bays.find(bay => bay.id === frame.bay);
  if (!bay) return [];
  const origin = { ...site.startPoint, height: 0 };
  if (bay.aisleWidth < robots[robot].width) return [origin];
  return [origin, { x: bay.x, z: origin.z, height: 0 }, { x: bay.x, z: bay.z - 1.1, height: 0 }];
}

export function pointOnPath(path: Point[], fraction: number): Point {
  const position = Math.min(1, Math.max(0, fraction)) * (path.length - 1);
  const a = path[Math.floor(position)];
  const b = path[Math.ceil(position)];
  const f = position % 1;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, height: a.height + (b.height - a.height) * f };
}

export type RealFrame = { t: number; url: string };
export const orbitRadius = 7.6;
// Frames of a hand-flown loop, spread around the store in capture order (one turn).
export function orbitPlacement(index: number, count: number, radius = orbitRadius) {
  const angle = Math.PI / 2 + (count ? index / count : 0) * Math.PI * 2;
  return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, angle };
}
export const sampleTimes = (duration: number, count: number) =>
  !Number.isFinite(duration) || duration <= 0 ? [0] : Array.from({ length: count }, (_, i) => +(duration * (i + .5) / count).toFixed(2));
