import * as THREE from 'three';
import type { LayoutAsset } from './layout';

export function box(parent: THREE.Object3D, position: THREE.Vector3, size: [number, number, number], color: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, roughness: .8 }));
  mesh.position.copy(position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function table(parent: THREE.Object3D, height: number) {
  box(parent, new THREE.Vector3(0, height - .035, 0), [1.8, .07, .75], 0x8499a3);
  for (const x of [-.8, .8]) for (const z of [-.3, .3])
    box(parent, new THREE.Vector3(x, height / 2, z), [.07, height, .07], 0x718692);
}

export function shelf(parent: THREE.Object3D) {
  box(parent, new THREE.Vector3(-.42, 1.05, 0), [.12, 2.1, 1.93], 0x485763);
  for (const z of [-.93, .93]) for (const x of [-.45, .43])
    box(parent, new THREE.Vector3(x, 1.07, z), [.07, 2.14, .07], 0x728592);
  for (const y of [.19, .73, 1.27, 1.82]) {
    box(parent, new THREE.Vector3(0, y, 0), [.95, .08, 1.92], 0x6c8390);
    box(parent, new THREE.Vector3(.49, y, 0), [.027, .06, 1.86], 0xb0bdbe);
  }
}

export function layoutAsset(asset: LayoutAsset) {
  const { type, width, depth, height, x, y, z, rotation } = asset;
  const group = new THREE.Group();
  if (type === 'table') table(group, .74);
  else if (type === 'shelf') shelf(group);
  else if (type === 'chair') {
    box(group, new THREE.Vector3(0, .47, 0), [1, .06, 1], 0x7fa298);
    box(group, new THREE.Vector3(0, .72, -.45), [1, .56, .1], 0x7fa298);
    for (const x of [-.43, .43]) for (const z of [-.43, .43])
      box(group, new THREE.Vector3(x, .22, z), [.09, .44, .09], 0x718692);
  } else if (type === 'screen') {
    box(group, new THREE.Vector3(0, .5, 0), [1, 1, 1], 0x18262f);
    box(group, new THREE.Vector3(0, .5, .5), [.94, .9, .08], 0x9cb9cd);
  } else if (type === 'plant') {
    box(group, new THREE.Vector3(0, .13, 0), [.5, .26, .5], 0x956f58);
    box(group, new THREE.Vector3(0, .38, 0), [.09, .24, .09], 0x776250);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(.5, 1), new THREE.MeshStandardMaterial({ color: 0x548d61 }));
    crown.position.y = .73;
    crown.castShadow = true;
    group.add(crown);
  } else if (type === 'tree') {
    box(group, new THREE.Vector3(0, .1, 0), [.34, .2, .34], 0x956f58);
    for (const [radius, y] of [[.5, .44], [.39, .64], [.28, .84]]) {
      const branches = new THREE.Mesh(new THREE.ConeGeometry(radius, .53, 12), new THREE.MeshStandardMaterial({ color: 0x39784f }));
      branches.position.y = y;
      branches.castShadow = true;
      group.add(branches);
    }
  } else box(group, new THREE.Vector3(0, .5, 0), [1, 1, 1], type === 'stage' ? 0x8e7260 : 0xb5a278);

  const bounds = new THREE.Box3().setFromObject(group);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  for (const part of group.children) part.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
  group.scale.set(width / size.x, height / size.y, depth / size.z);
  group.rotation.y = THREE.MathUtils.degToRad(rotation);
  group.position.set(x, y, z);
  return group;
}
