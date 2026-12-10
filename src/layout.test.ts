import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import eventHallLiveLayout from './event-hall-live-layout.json';
import { eventSpaceLayout } from './event-space';
import { assetTypes, parseHallLayout } from './layout';
import { layoutAsset } from './layout-assets';

const hall = { width: 10, depth: 5, height: 3 };
const table = { type: 'table', x: 2, z: -1, width: 1.8, depth: .8, height: .76, rotation: 90 };

describe('event layout', () => {
  it('validates dimensions and placement, defaulting object bases to floor level', () => {
    expect(parseHallLayout({ hall, objects: [table] }).objects).toEqual([{ ...table, y: 0 }]);
    expect(() => parseHallLayout({ hall: { ...hall, width: '10' }, objects: [] })).toThrow('Invalid hall dimensions');
    for (const invalid of [{ type: 'unknown' }, { x: 6 }, { width: Infinity }, { y: 2.5 }]) {
      expect(() => parseHallLayout({ hall, objects: [{ ...table, ...invalid }] })).toThrow('object 1');
    }
  });

  it('scales, rotates and elevates each 3D asset at the predicted position', () => {
    for (const type of assetTypes) {
      const mesh = layoutAsset({ ...table, type, y: .8 });
      const bounds = new Box3().setFromObject(mesh);
      const size = bounds.getSize(new Vector3());
      const center = bounds.getCenter(new Vector3());
      expect(size.x).toBeCloseTo(.8);
      expect(size.y).toBeCloseTo(.76);
      expect(size.z).toBeCloseTo(1.8);
      expect(bounds.min.y).toBeCloseTo(.8);
      expect(center.x).toBeCloseTo(2);
      expect(center.z).toBeCloseTo(-1);
    }
  });

  it('clamps rotated footprints to the hall edges without changing asset size', () => {
    const [asset] = parseHallLayout({
      hall,
      objects: [{ ...table, x: -5, z: 2.5, width: 2, depth: 1, rotation: 45 }],
    }).objects;
    const bounds = new Box3().setFromObject(layoutAsset(asset));
    expect(bounds.min.x).toBeCloseTo(-5);
    expect(bounds.max.z).toBeCloseTo(2.5);
    expect(asset).toMatchObject({ width: 2, depth: 1, rotation: 45 });
  });

  it('rejects a rotated footprint too large to fit anywhere in the hall', () => {
    expect(() => parseHallLayout({ hall, objects: [{ ...table, width: 7, rotation: 90 }] }))
      .toThrow('Object 1 does not fit inside the hall.');
  });

  it('accepts an empty hall', () => {
    expect(parseHallLayout({ hall, objects: [] })).toEqual({ hall, objects: [] });
  });

  it('preserves the Gemini room, seating banks and front-wall features', () => {
    const layout = parseHallLayout(eventHallLiveLayout);
    expect(layout).toEqual(eventHallLiveLayout);
    expect(layout.hall).toEqual({ width: 15.7, depth: 5.8, height: 3 });
    const chairs = layout.objects.filter(asset => asset.type === 'chair');
    expect(new Set(chairs.map(chair => chair.x)).size).toBe(10);
    expect(chairs.filter(chair => chair.z < 0)).toHaveLength(30);
    expect(chairs.filter(chair => chair.z > 0)).toHaveLength(30);
    expect(layout.objects.filter(asset => asset.type === 'plant')).toHaveLength(3);
    expect(layout.objects.filter(asset => asset.type === 'tree')).toHaveLength(1);
    expect(layout.objects.filter(asset => asset.type === 'table')).toHaveLength(1);
    const screen = layout.objects.filter(asset => asset.type === 'screen');
    expect(screen).toHaveLength(1);
    expect(screen[0].x).toBeGreaterThan(Math.max(...chairs.map(chair => chair.x)));
  });

  it('uses only the 91 m² event space with two seating banks and a stage on the right', () => {
    const layout = parseHallLayout(eventSpaceLayout);
    expect(layout.hall.width * layout.hall.depth).toBeCloseTo(91);
    const chairs = layout.objects.filter(asset => asset.type === 'chair');
    expect(chairs.filter(chair => chair.z < 0)).toHaveLength(38);
    expect(chairs.filter(chair => chair.z > 0)).toHaveLength(42);
    const stages = layout.objects.filter(asset => asset.type === 'stage');
    expect(stages).toHaveLength(1);
    expect(stages[0].x).toBeGreaterThan(Math.max(...chairs.map(chair => chair.x)));
  });
});
