import { describe, expect, it } from 'vitest';
import currentReplay from '../public/current.jsonl?raw';
import previousReplay from '../public/previous.jsonl?raw';
import hallCurrentReplay from '../public/hall-current.jsonl?raw';
import hallPreviousReplay from '../public/hall-previous.jsonl?raw';
import { changedBays, parseReplay, pointOnPath, resolveSite, robotPath, sites, verdict } from './model';

const { bays } = sites.store;
const current = parseReplay(currentReplay);
const previous = parseReplay(previousReplay);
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
    const { bay } = scenario('A3-2');
    const path = robotPath(bay, sites.store);
    expect(pointOnPath(path, .25).z).toBe(path[0].z);
    expect(pointOnPath(path, .75).x).toBe(bay.x + 1.2);
    expect(pointOnPath(path, 1)).toEqual(path[2]);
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
    expect(verdict(bay, frame, 'humanoid').map(step => step.result)).toEqual(['pass', 'pass', 'pass', 'pass']);
    expect(verdict(bay, frame, 'cart').map(step => step.result)).toEqual(['fail', 'skipped', 'skipped', 'skipped']);
    expect(robotPath(bay, sites.hall).at(-1)).toEqual({ x: bay.x, z: bay.z - 1.1, height: 0 });
  });
});
