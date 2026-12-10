import store from './store.json';
import rolloutData from './mujoco-rollouts.json';
export { default as robots } from './robots.json';

export const bays = store.bays;
export type Bay = typeof bays[number];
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
export const startPoint = { x: -2.8, z: -4.6, height: .25 };

export function parseReplay(text: string): Frame[] {
  return text.trim().split('\n').filter(Boolean).map(line => JSON.parse(line) as Frame);
}

export function changedBays(previous: Frame[], current: Frame[]) {
  const before = new Map(previous.map(frame => [frame.bay, frame.state]));
  return current.filter(frame => before.has(frame.bay) && before.get(frame.bay) !== frame.state);
}

export function verdict(bay: Bay, frame: Frame, robot: Robot): Step[] {
  return bay.id === frame.bay ? rollouts[frame.id]?.[robot].steps ?? [] : [];
}

export type Point = { x: number; z: number; height: number };
export const robotPath = (frame: Frame, robot: Robot): Point[] => rollouts[frame.id]?.[robot].route ?? [];

export function pointOnPath(path: Point[], fraction: number): Point {
  const position = Math.min(1, Math.max(0, fraction)) * (path.length - 1);
  const a = path[Math.floor(position)];
  const b = path[Math.ceil(position)];
  const f = position % 1;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, height: a.height + (b.height - a.height) * f };
}
