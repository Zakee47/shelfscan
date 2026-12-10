export const assetTypes = ['table', 'box', 'chair', 'shelf', 'stage', 'screen', 'plant', 'tree'] as const;
export type AssetType = typeof assetTypes[number];
export type LayoutAsset = {
  type: AssetType;
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotation: number;
};
export type HallLayout = {
  hall: { width: number; depth: number; height: number };
  objects: LayoutAsset[];
};

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object';
const range = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const clampCenter = (center: number, limit: number) => Math.min(limit, Math.max(-limit, center));

export function parseHallLayout(value: unknown): HallLayout {
  if (!record(value) || !record(value.hall)) throw new Error('Layout must include hall dimensions.');
  const { width, depth, height } = value.hall;
  if (!range(width, 1, 100) || !range(depth, 1, 100) || !range(height, 1, 30))
    throw new Error('Invalid hall dimensions in metres.');
  if (!Array.isArray(value.objects) || value.objects.length > 150)
    throw new Error('Layout must contain a list of up to 150 objects.');

  const objects = value.objects.map((object: unknown, index): LayoutAsset => {
    if (record(object)) {
      const { type, x, y = 0, z, width: w, depth: d, height: h, rotation } = object;
      const assetType = assetTypes.find(asset => asset === type);
      if (assetType && range(x, -width / 2, width / 2) && range(z, -depth / 2, depth / 2)
        && range(w, .02, Math.max(width, depth)) && range(d, .02, Math.max(width, depth))
        && range(y, 0, height) && range(h, .02, height - y) && range(rotation, -360, 360)) {
        const angle = rotation * Math.PI / 180;
        const cos = Math.abs(Math.cos(angle));
        const sin = Math.abs(Math.sin(angle));
        const limitX = (width - w * cos - d * sin) / 2;
        const limitZ = (depth - w * sin - d * cos) / 2;
        if (limitX < -1e-9 || limitZ < -1e-9) throw new Error(`Object ${index + 1} does not fit inside the hall.`);
        return { type: assetType, x: clampCenter(x, Math.max(0, limitX)), y, z: clampCenter(z, Math.max(0, limitZ)), width: w, depth: d, height: h, rotation };
      }
    }
    throw new Error(`Invalid dimensions, placement or type for object ${index + 1}.`);
  });
  return { hall: { width, depth, height }, objects };
}
