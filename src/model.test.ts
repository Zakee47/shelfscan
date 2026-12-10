import { describe, expect, it } from 'vitest';
import currentReplay from '../public/current.jsonl?raw';
import previousReplay from '../public/previous.jsonl?raw';
import hallCurrentReplay from '../public/hall-current.jsonl?raw';
import hallPreviousReplay from '../public/hall-previous.jsonl?raw';
import { changedBays, orbitPlacement, orbitRadius, parseReplay, pointOnPath, resolveSite, robotPath, sampleTimes, sites, verdict } from './model';

const { bays } = sites.store;
const current = parseReplay(currentReplay);
const previous = parseReplay(previousReplay);
const simImages = import.meta.glob('/public/mujoco/*.jpg', { query: '?url', import: 'default' });
const scenario = (id: string) => ({ bay: bays.find(bay => bay.id === id)!, frame: current.find(frame => frame.bay === id)! });

describe('seeded inspection', () => {
  it('has exactly one frame per bay on both nights and finds newly stocked and newly missing items', () => {
    for (const frames of [current, previous]) {
      expect(frames.map(frame => frame.bay).sort()).toEqual(bays.map(bay => bay.id).sort());
      expect(frames.every((frame, i) => i === 0 || frame.t > frames[i - 1].t)).toBe(true);
    }
    expect(changedBays(previous, current).map(frame => frame.bay).sort()).toEqual(['A2-1', 'A2-3', 'A3-2', 'A3-4']);
  });
  it('passes the humanoid and fails the cart at the high shelf with the same evidence', () => {
    const { bay, frame } = scenario('A3-2');
    expect(verdict(bay, frame, 'humanoid').map(step => step.result)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const cartSteps = verdict(bay, frame, 'cart');
    expect(cartSteps.map(step => step.result)).toEqual(['pass', 'fail', 'skipped', 'skipped']);
    expect(cartSteps.every(step => step.evidence === frame.id)).toBe(true);
  });
  it('fails before travelling down a narrow aisle and does not place an item in an already stocked bay', () => {
    const narrow = scenario('A2-1');
    expect(verdict(narrow.bay, narrow.frame, 'cart').map(step => step.result)).toEqual(['fail', 'skipped', 'skipped', 'skipped']);
    const stocked = scenario('A1-1');
    expect(verdict(stocked.bay, stocked.frame, 'humanoid').map(step => step.result)).toEqual(['pass', 'pass', 'fail', 'skipped']);
  });
  it('routes via the cross aisle rather than cutting through a shelf', () => {
    const { bay, frame } = scenario('A3-2');
    const path = robotPath(frame, 'humanoid');
    const turn = path.findIndex(point => point.z > path[0].z + .05);
    expect(turn).toBeGreaterThan(0);
    expect(path[turn].x).toBeCloseTo(bay.x + .475 + bay.aisleWidth / 2, 1);
    expect(pointOnPath(path, 1).z).toBeCloseTo(bay.z, 1);
    const narrow = scenario('A2-1');
    expect(pointOnPath(robotPath(narrow.frame, 'cart'), 1).z).toBeLessThan(narrow.bay.z - 1);
    expect(pointOnPath(robotPath(narrow.frame, 'humanoid'), 1).z).toBeCloseTo(narrow.bay.z, 1);
  });
  it('links every generated step to its scan frame and every executed step to a simulator image', () => {
    for (const frame of [...previous, ...current]) {
      const bay = bays.find(bay => bay.id === frame.bay)!;
      for (const robot of ['humanoid', 'cart'] as const) {
        const steps = verdict(bay, frame, robot);
        expect(steps).toHaveLength(4);
        expect(robotPath(frame, robot).length).toBeGreaterThan(1);
        for (const step of steps) {
          expect(step.evidence).toBe(frame.id);
          if (step.result === 'skipped') expect(step.simFrame).toBeUndefined();
          else expect(simImages).toHaveProperty([`/public${step.simFrame}`]);
        }
      }
    }
  });
});

describe('event hall demo', () => {
  const current = parseReplay(hallCurrentReplay);
  const previous = parseReplay(hallPreviousReplay);
  it('defaults to the hall and still supports the supermarket', () => {
    expect(resolveSite(null)).toBe(sites.hall);
    expect(resolveSite('hall')).toBe(sites.hall);
    expect(resolveSite('store')).toBe(sites.store);
  });
  it('shows three tables, flags two changes and compares robots at the granola gap', () => {
    for (const frames of [current, previous]) {
      expect(frames.map(frame => frame.bay)).toEqual(sites.hall.bays.map(bay => bay.id));
    }
    expect(changedBays(previous, current).map(frame => frame.bay)).toEqual(['T-02', 'T-03']);
    const bay = sites.hall.bays.find(bay => bay.id === sites.hall.defaultBay)!;
    const frame = current.find(frame => frame.bay === bay.id)!;
    const humanoid = verdict(bay, frame, 'humanoid');
    expect(humanoid.map(step => step.result)).toEqual(['pass', 'pass', 'pass', 'pass']);
    expect(humanoid.every(step => step.evidence === frame.id && !!step.simFrame)).toBe(true);
    expect(verdict(bay, frame, 'cart').map(step => step.result)).toEqual(['fail', 'skipped', 'skipped', 'skipped']);
    expect(robotPath(frame, 'humanoid').at(-1)?.x).toBeCloseTo(bay.x, 2);
    expect(robotPath(frame, 'humanoid').at(-1)?.z).toBeCloseTo(bay.z - 1.1, 1);
    const cartPath = robotPath(frame, 'cart');
    expect(cartPath[0]).toEqual({ ...sites.hall.startPoint, height: 0 });
    expect(cartPath.at(-1)!.z).toBeLessThan(bay.z - 1.4);
  });
  it('records evidence and real checkpoints for both robots at every table and baseline', () => {
    for (const frame of [...current, ...previous]) {
      const bay = sites.hall.bays.find(bay => bay.id === frame.bay)!;
      for (const robot of ['humanoid', 'cart'] as const) {
        const steps = verdict(bay, frame, robot);
        expect(steps).toHaveLength(4);
        for (const step of steps) {
          expect(step.evidence).toBe(frame.id);
          if (step.result === 'skipped') expect(step.simFrame).toBeUndefined();
          else expect(simImages).toHaveProperty([`/public${step.simFrame}`]);
        }
      }
    }
    const tea = current.find(frame => frame.bay === 'T-03')!;
    const table = sites.hall.bays.find(bay => bay.id === tea.bay)!;
    expect(verdict(table, tea, 'humanoid').map(step => step.result)).toEqual(['pass', 'pass', 'fail', 'skipped']);
  });
});

describe('real footage ring', () => {
  it('spreads one loop of frames evenly around the store outside the shelves', () => {
    const ring = Array.from({ length: 12 }, (_, i) => orbitPlacement(i, 12));
    for (const { x, z } of ring) expect(Math.hypot(x, z)).toBeCloseTo(orbitRadius);
    expect(Math.min(...ring.map(p => Math.hypot(p.x, p.z)))).toBeGreaterThan(Math.max(...bays.map(b => Math.hypot(b.x, b.z))));
    expect(ring[6].angle - ring[0].angle).toBeCloseTo(Math.PI);
  });
  it('samples clip times inside the clip and copes with unknown durations', () => {
    expect(sampleTimes(60, 12)).toEqual(Array.from({ length: 12 }, (_, i) => 2.5 + i * 5));
    expect(sampleTimes(Infinity, 12)).toEqual([0]);
  });
});
