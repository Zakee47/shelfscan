import { describe, expect, it } from 'vitest';
import currentReplay from '../public/current.jsonl?raw';
import previousReplay from '../public/previous.jsonl?raw';
import { bays, changedBays, orbitPlacement, orbitRadius, parseReplay, pointOnPath, robotPath, sampleTimes, verdict } from './model';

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
    const path = robotPath(bay);
    expect(pointOnPath(path, .25).z).toBe(path[0].z);
    expect(pointOnPath(path, .75).x).toBe(bay.x + 1.2);
    expect(pointOnPath(path, 1)).toEqual(path[2]);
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
