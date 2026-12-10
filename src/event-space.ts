import type { HallLayout, LayoutAsset } from './layout';

const area = 91;
const aspect = 2.7;
const width = Math.sqrt(area * aspect);
const depth = area / width;
const height = 3;

const chair = (px: number, py: number): LayoutAsset => ({
  type: 'chair',
  x: (px - 163) / 310 * width,
  z: (py - 61) / 103 * depth,
  y: 0,
  width: .47,
  depth: .48,
  height: .85,
  rotation: 90,
});

const commonColumns = [87, 104, 120, 137, 154, 171, 187, 203, 220, 237, 253];
export const eventSpaceLayout: HallLayout = {
  hall: { width, depth, height },
  objects: [
    ...[16, 26].map(y => chair(31, y)),
    ...[16, 26, 36].map(y => chair(49, y)),
    ...commonColumns.flatMap(x => [16, 26, 36].map(y => chair(x, y))),
    ...[39, 55, 72, ...commonColumns].flatMap(x => [88, 98, 108].map(y => chair(x, y))),
    { type: 'stage', x: width * .405, y: 0, z: 0, width: width * .15, depth: depth * .65, height: .24, rotation: 0 },
  ],
};
