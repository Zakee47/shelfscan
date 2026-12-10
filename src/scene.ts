import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { HallLayout } from './layout';
import { box, layoutAsset, shelf as addShelf, table } from './layout-assets';
import { orbitPlacement, orbitRadius, type Bay, type Frame, type Point, type RealFrame, type Robot, type Site, type Stock } from './model';

const palette = { ok: 0x55e4bd, gap: 0xffc570, misplaced: 0xff829b };
const vec = ({ x, z, height }: Point) => new THREE.Vector3(x, height, z);

export class TwinScene {
  private scene = new THREE.Scene();
  private baseline = new THREE.Group();
  private labels = document.createElement('div');
  private generated?: { group: THREE.Group; floor: HallLayout['hall'] };
  private camera = new THREE.PerspectiveCamera(37, 1, .1, 100);
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private hits: THREE.Mesh[] = [];
  private shelves = new Map<string, { marker: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>; goods: THREE.Group; label: HTMLElement }>();
  private drone = new THREE.Group();
  private humanoid = new THREE.Group();
  private cart = new THREE.Group();
  private parcel: THREE.Mesh;
  private line?: THREE.Line;
  private footage = new THREE.Group();
  private textures = new THREE.TextureLoader();

  constructor(private host: HTMLElement, private site: Site, onBay: (id: string) => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute('aria-label', `Interactive 3D ${site.name} floor`);
    host.prepend(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * .46;
    this.reset();
    this.scene.add(new THREE.HemisphereLight(0xd5eaff, 0x283e40, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.35);
    sun.position.set(-5, 14, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
    sun.shadow.bias = -.001;
    this.scene.add(sun, this.baseline);
    const [width, depth] = site.floor;
    box(this.baseline, new THREE.Vector3(0, -.27, 0), [width, .46, depth], 0x243745);
    box(this.baseline, new THREE.Vector3(0, -.07, 0), [width - .1, .12, depth - .1], 0x354956);
    const grid = new THREE.GridHelper(depth - .25, Math.round(depth * 2), 0x556677, 0x415663);
    grid.position.y = .007;
    this.baseline.add(grid);
    for (const x of [-(width / 2 - .45), width / 2 - .45]) box(this.baseline, new THREE.Vector3(x, .13, 0), [.07, .26, depth - .2], 0x506677);

    this.labels.className = 'model-labels';
    host.append(this.labels);
    site.bays.forEach((bay, index) => {
      const shelf = new THREE.Group();
      shelf.position.set(bay.x, 0, bay.z);
      this.baseline.add(shelf);
      const goods = new THREE.Group();
      shelf.add(goods);
      const colors = [0x7fa298, 0xb5a278, 0x798fad, 0xa98281];
      let marker: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
      let targetSize: [number, number, number];
      if (site.key === 'hall') {
        table(shelf, bay.height);
        for (let col = 0; col < 4; col++)
          box(goods, new THREE.Vector3(-.63 + col * .42, bay.height + .14, 0), [.25, .28, .29], colors[index]);
        marker = box(shelf, new THREE.Vector3(0, bay.height - .045, -.39), [1.75, .09, .05], palette.ok);
        targetSize = [1.8, 1.08, .8];
      } else {
        addShelf(shelf);
        for (let row = 0; row < 3; row++) for (let col = 0; col < 5; col++) {
          const color = colors[(index + row) % colors.length];
          box(goods, new THREE.Vector3(.06, .39 + row * .54, -.65 + col * .32), [.54, .31, .25], color);
        }
        marker = box(shelf, new THREE.Vector3(.52, 1.86, 0), [.065, .13, 1.76], palette.ok);
        targetSize = [1, 2.1, 1.95];
      }
      marker.material.emissive.setHex(palette.ok);
      marker.material.emissiveIntensity = .3;
      const target = new THREE.Mesh(new THREE.BoxGeometry(...targetSize), new THREE.MeshBasicMaterial({ visible: false }));
      target.position.y = targetSize[1] / 2;
      target.userData.bay = bay.id;
      shelf.add(target);
      this.hits.push(target);
      const label = document.createElement('span');
      label.textContent = bay.id;
      this.labels.append(label);
      this.shelves.set(bay.id, { marker, goods, label });
    });
    box(this.drone, new THREE.Vector3(), [.41, .14, .28], 0x9aeddb);
    for (const x of [-.27, .27]) for (const z of [-.25, .25]) {
      const rotor = new THREE.Mesh(new THREE.TorusGeometry(.145, .022, 8, 24), new THREE.MeshStandardMaterial({ color: 0x67e4c0, emissive: 0x398b70 }));
      rotor.rotation.x = Math.PI / 2;
      rotor.position.set(x, 0, z);
      this.drone.add(rotor);
    }
    box(this.humanoid, new THREE.Vector3(0, .98, 0), [.39, .48, .23], 0xffc875);
    box(this.humanoid, new THREE.Vector3(0, 1.34, 0), [.22, .22, .23], 0xe8e9db);
    for (const x of [-.14, .14]) box(this.humanoid, new THREE.Vector3(x, .38, 0), [.14, .7, .2], 0xc1c8c6);
    for (const x of [-.28, .28]) box(this.humanoid, new THREE.Vector3(x, .92, .04), [.13, .44, .14], 0xd5a76d);
    box(this.cart, new THREE.Vector3(0, .32, 0), [.66, .23, .71], 0xffc875);
    box(this.cart, new THREE.Vector3(0, .58, -.22), [.44, .54, .09], 0x91aab2);
    for (const x of [-.27, .27]) for (const z of [-.24, .24]) box(this.cart, new THREE.Vector3(x, .15, z), [.17, .25, .2], 0x18262f);
    this.parcel = box(this.baseline, new THREE.Vector3(), [.33, .28, .24], 0xffcd7e);
    this.baseline.add(this.drone, this.humanoid, this.cart, this.footage);
    this.setDrone();
    this.setRobot();
    this.setPlacement();
    let down = { x: 0, y: 0 };
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('click', e => {
      if (this.generated || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      const rect = canvas.getBoundingClientRect();
      this.raycaster.setFromCamera(new THREE.Vector2((e.clientX - rect.left) / rect.width * 2 - 1, 1 - (e.clientY - rect.top) / rect.height * 2), this.camera);
      const hit = this.raycaster.intersectObjects(this.hits)[0];
      if (hit) onBay(hit.object.userData.bay);
    });
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.renderer.setAnimationLoop(() => this.draw());
  }

  reset() {
    if (this.generated) {
      const { width, depth, height } = this.generated.floor;
      const radius = Math.hypot(width, depth, height) / 2;
      const halfFov = THREE.MathUtils.degToRad(this.camera.fov / 2);
      const viewAngle = Math.min(halfFov, Math.atan(Math.tan(halfFov) * this.camera.aspect));
      const distance = radius / Math.sin(viewAngle);
      this.controls.minDistance = 1;
      this.controls.maxDistance = distance * 2;
      this.camera.far = distance * 3;
      this.camera.updateProjectionMatrix();
      this.controls.target.set(0, height / 3, 0);
      this.camera.position.copy(new THREE.Vector3(.35, .85, 1).setLength(distance).add(this.controls.target));
      this.controls.update();
      return;
    }
    this.controls.minDistance = this.site.key === 'hall' ? 4 : 7;
    this.controls.maxDistance = 33;
    this.camera.far = 100;
    this.camera.updateProjectionMatrix();
    if (this.site.key === 'hall') this.camera.position.set(4.5, 7.5, -8.7);
    else this.camera.position.set(11.1, 14, 13.3);
    this.controls.target.set(0, .44, 0);
    this.controls.update();
  }

  showLayout(layout?: HallLayout) {
    if (this.generated) {
      this.generated.group.removeFromParent();
      this.generated.group.traverse(object => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          (object.material as THREE.Material).dispose();
        }
      });
      this.generated = undefined;
    }
    if (layout) {
      const { width, depth } = layout.hall;
      const group = new THREE.Group();
      box(group, new THREE.Vector3(0, -.12, 0), [width, .24, depth], 0x354956);
      for (const asset of layout.objects) group.add(layoutAsset(asset));
      this.generated = { group, floor: layout.hall };
      this.scene.add(group);
    }
    this.baseline.visible = !layout;
    this.labels.hidden = !!layout;
    this.reset();
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.fov = width < 580 ? 48 : 37;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private draw() {
    this.controls.update();
    if (!this.generated) for (const bay of this.site.bays) {
      const p = new THREE.Vector3(bay.x, this.site.key === 'hall' ? 1.25 : 2.25, bay.z).project(this.camera);
      const label = this.shelves.get(bay.id)!.label;
      label.style.transform = `translate(${(p.x + 1) * this.host.clientWidth / 2}px,${(1 - p.y) * this.host.clientHeight / 2}px) translate(-50%, -50%)`;
    }
    for (const shot of this.footage.children) if (shot instanceof THREE.Mesh) shot.quaternion.copy(this.camera.quaternion);
    this.renderer.render(this.scene, this.camera);
  }

  setShelves(frames: Frame[], selected: string, onlyChanges: boolean, changed: Set<string>) {
    const lookup = new Map(frames.map(frame => [frame.bay, frame.state]));
    for (const [id, { marker, goods, label }] of this.shelves) {
      const state: Stock | undefined = lookup.get(id);
      const isSelected = id === selected;
      const color = state && (!onlyChanges || changed.has(id)) ? palette[state] : 0x566d79;
      marker.material.color.setHex(color);
      marker.material.emissive.setHex(color);
      marker.material.emissiveIntensity = isSelected ? .9 : .28;
      goods.children.forEach((good, idx) => {
        if (this.site.key === 'hall') {
          good.visible = state !== 'gap' || idx !== 2;
          good.position.z = state === 'misplaced' && idx === 2 ? -.23 : 0;
        } else {
          good.visible = state !== 'gap' || idx < 6 || idx > 8;
          good.position.x = state === 'misplaced' && idx === 7 ? .26 : .06;
        }
      });
      label.className = isSelected ? 'selected' : '';
    }
  }

  setRoute(points: Point[], robot = false) {
    if (this.line) {
      this.baseline.remove(this.line);
      this.line.geometry.dispose();
      (this.line.material as THREE.Material).dispose();
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points.map(p => vec({ ...p, height: robot ? .045 : p.height })));
    this.line = new THREE.Line(geometry, new THREE.LineDashedMaterial({ color: robot ? 0xffc570 : 0x63dfc2, dashSize: .17, gapSize: .11, transparent: true, opacity: .72 }));
    this.line.computeLineDistances();
    this.baseline.add(this.line);
  }

  setDrone(position?: Point) {
    this.drone.visible = !!position;
    if (position) this.drone.position.copy(vec(position));
  }

  setRobot(robot?: Robot, position?: Point) {
    this.humanoid.visible = robot === 'humanoid';
    this.cart.visible = robot === 'cart';
    if (position && robot) (robot === 'humanoid' ? this.humanoid : this.cart).position.copy(vec(position));
  }

  // Real Neo 2 frames hung on a ring around the store, in the order they were filmed.
  setFootage(frames: RealFrame[], active = -1) {
    this.footage.traverse(child => {
      if (!(child instanceof THREE.Mesh || child instanceof THREE.Line)) return;
      child.geometry.dispose();
      const material = child.material as THREE.MeshBasicMaterial;
      material.map?.dispose();
      material.dispose();
    });
    this.footage.clear();
    if (!frames.length) return;
    const ring = Array.from({ length: 65 }, (_, i) => {
      const { x, z } = orbitPlacement(i, 64, orbitRadius - .25);
      return new THREE.Vector3(x, 2.6, z);
    });
    this.footage.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ring), new THREE.LineBasicMaterial({ color: 0x7cb8ff, transparent: true, opacity: .6 })));
    frames.forEach((frame, i) => {
      const { x, z } = orbitPlacement(i, frames.length);
      const material = new THREE.MeshBasicMaterial({ map: this.textures.load(frame.url), side: THREE.DoubleSide });
      material.map!.colorSpace = THREE.SRGBColorSpace;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.07), material);
      plane.position.set(x, i === active ? 3.35 : 3, z);
      plane.scale.setScalar(i === active ? 1.35 : 1);
      const border = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 1.19), new THREE.MeshBasicMaterial({ color: i === active ? 0xffffff : 0x7cb8ff, side: THREE.DoubleSide }));
      border.position.z = -.01;
      plane.add(border);
      this.footage.add(plane);
    });
  }

  setPlacement(bay?: Bay) {
    this.parcel.visible = !!bay;
    if (bay) this.parcel.position.set(bay.x + (this.site.key === 'hall' ? .21 : .17), bay.height + .12, bay.z);
  }
}
