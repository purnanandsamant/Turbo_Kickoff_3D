import * as THREE from 'three';
import { CAR } from '../config/game';
import { CarLook } from '../config/cars';

// Builds a toy-like car model out of simple shapes, following a CarLook
// from config/cars.ts. Used both in matches and in the garage.
//
// The model's center matches the physics box center: the ground is at
// y = -CAR.height / 2, the nose points along +X and the right side along +Z.

export interface CarModel {
  group: THREE.Group;
  wheelSpinners: THREE.Object3D[];   // spin these to roll the wheels
  frontWheelPivots: THREE.Object3D[]; // turn these to steer
  exhaust: THREE.Vector3;             // where boost comes out (car space)
  wheelRadius: number;
}

export type TeamSymbol = 'circle' | 'triangle';

export function buildCarModel(look: CarLook, color: string, symbol?: TeamSymbol): CarModel {
  const group = new THREE.Group();
  const ground = -CAR.height / 2;

  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: '#1b2230', metalness: 0.6, roughness: 0.15 });
  const trim = new THREE.MeshStandardMaterial({ color: '#2a2e36', metalness: 0.4, roughness: 0.5 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#d8dde3', metalness: 0.9, roughness: 0.2 });
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    group.add(m);
    return m;
  };

  // ---- Body: a box with its front-top edge pushed down for a wedge nose ----
  const L = look.bodyLength, W = look.bodyWidth, H = look.bodyHeight;
  const bodyBottom = ground + look.rideHeight;
  const bodyTop = bodyBottom + H;
  const body = new THREE.BoxGeometry(L, H, W, 2, 1, 1);
  squashCorner(body, (x, y) => x > 0 && y > 0, 0, -look.noseDrop * H);
  add(body, paint, 0, bodyBottom + H / 2, 0);

  // ---- Cabin (or a roll cage for open cars) ----
  let roofTop = bodyTop;
  let roofX = look.cabinOffset;
  if (look.cabinLength > 0) {
    const cl = look.cabinLength, ch = look.cabinHeight, cw = W * 0.82;
    const cabin = new THREE.BoxGeometry(cl, ch, cw);
    // Lean the windshield back and round the rear a little.
    squashCorner(cabin, (x, y) => x > 0 && y > 0, -look.cabinSlope * cl * 0.35, 0);
    squashCorner(cabin, (x, y) => x < 0 && y > 0, look.cabinSlope * cl * 0.12, 0);
    add(cabin, glass, look.cabinOffset, bodyTop + ch / 2, 0);
    roofTop = bodyTop + ch;
    roofX = look.cabinOffset - look.cabinSlope * cl * 0.1;
    // A painted roof panel on top of the glass.
    const roofLen = cl * (1 - look.cabinSlope * 0.45);
    add(new THREE.BoxGeometry(roofLen, 0.06, cw * 0.98), paint, roofX, roofTop, 0);
  }
  if (look.extras.includes('rollCage')) {
    const cageH = 0.9, barR = 0.07;
    const bar = new THREE.CylinderGeometry(barR, barR, cageH, 8);
    for (const x of [0.5, -0.6]) for (const z of [W * 0.38, -W * 0.38]) add(bar, trim, x, bodyTop + cageH / 2, z);
    const top = new THREE.BoxGeometry(1.25, 0.1, W * 0.8);
    add(top, trim, -0.05, bodyTop + cageH, 0);
    roofTop = bodyTop + cageH;
    roofX = -0.05;
    // A seat so it doesn't look empty.
    add(new THREE.BoxGeometry(0.5, 0.5, 0.6), glass, -0.3, bodyTop + 0.25, 0);
  }

  // ---- Wheels: pivot (steers) > spinner (rolls) > tire + hubcap ----
  const r = look.wheelRadius, ww = look.wheelWidth;
  const tireGeo = new THREE.CylinderGeometry(r, r, ww, 18);
  tireGeo.rotateX(Math.PI / 2); // axle along Z
  const hubGeo = new THREE.CylinderGeometry(r * 0.5, r * 0.5, ww + 0.02, 6);
  hubGeo.rotateX(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: '#16181d', roughness: 0.85 });
  const wheelX = L / 2 - r * 1.15;
  const wheelZ = W / 2;
  const wheelSpinners: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Object3D[] = [];
  for (const x of [wheelX, -wheelX]) {
    for (const z of [wheelZ, -wheelZ]) {
      const pivot = new THREE.Object3D();
      pivot.position.set(x, ground + r, z);
      const spinner = new THREE.Object3D();
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      spinner.add(tire, new THREE.Mesh(hubGeo, chrome));
      pivot.add(spinner);
      group.add(pivot);
      wheelSpinners.push(spinner);
      if (x > 0) frontWheelPivots.push(pivot);
    }
  }

  // ---- Lights ----
  const headlight = new THREE.MeshBasicMaterial({ color: '#fff6d0' });
  const taillight = new THREE.MeshBasicMaterial({ color: '#ff3030' });
  const lightY = bodyBottom + H * (look.noseDrop > 0.3 ? 0.35 : 0.6);
  for (const z of [W * 0.32, -W * 0.32]) {
    add(new THREE.BoxGeometry(0.06, 0.16, 0.4), headlight, L / 2 + 0.01, lightY, z).castShadow = false;
    add(new THREE.BoxGeometry(0.06, 0.16, 0.4), taillight, -L / 2 - 0.01, bodyBottom + H * 0.65, z).castShadow = false;
  }

  // ---- Extras ----
  const ex = look.extras;
  if (ex.includes('spoiler')) {
    for (const z of [W * 0.3, -W * 0.3]) add(new THREE.BoxGeometry(0.1, 0.35, 0.1), trim, -L / 2 + 0.3, bodyTop + 0.17, z);
    add(new THREE.BoxGeometry(0.5, 0.07, W * 0.95), paint, -L / 2 + 0.3, bodyTop + 0.37, 0);
  }
  if (ex.includes('fins')) {
    const fin = new THREE.BoxGeometry(0.9, 0.7, 0.08);
    squashCorner(fin, (x, y) => x > 0 && y > 0, -0.6, 0); // swept-back fin
    for (const z of [W * 0.4, -W * 0.4]) add(fin, paint, -L / 2 + 0.5, bodyTop + 0.35, z);
  }
  if (ex.includes('stripe')) {
    // Same bend points as the body, so the stripe follows the wedge nose.
    const stripe = new THREE.BoxGeometry(L * 0.98, 0.02, 0.35, 2, 1, 1);
    squashCorner(stripe, (x) => x > 0.01, 0, -look.noseDrop * H * 0.98);
    add(stripe, white, 0, bodyTop + 0.005, 0).castShadow = false;
  }
  if (ex.includes('checker')) {
    for (const z of [W / 2 + 0.01, -W / 2 - 0.01]) {
      for (let i = 0; i < 10; i++) {
        const sq = new THREE.BoxGeometry(L / 10, 0.12, 0.02);
        add(sq, i % 2 ? white : trim, -L / 2 + (i + 0.5) * (L / 10), bodyBottom + H * 0.55, z).castShadow = false;
      }
    }
  }
  if (ex.includes('taxiSign')) {
    const sign = add(new THREE.BoxGeometry(0.7, 0.25, 0.3), new THREE.MeshBasicMaterial({ color: '#fff3a0' }), roofX, roofTop + 0.15, 0);
    sign.castShadow = false;
  }
  if (ex.includes('bullBar')) {
    add(new THREE.BoxGeometry(0.3, 0.35, W * 1.05), chrome, L / 2 + 0.1, bodyBottom + 0.2, 0);
  }
  if (ex.includes('roofLights')) {
    const lamp = new THREE.MeshBasicMaterial({ color: '#fffbe0' });
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * (W * 0.2);
      add(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 10).rotateZ(Math.PI / 2), lamp, roofX + 0.3, roofTop + 0.12, z).castShadow = false;
    }
  }
  if (ex.includes('exhausts')) {
    const pipe = new THREE.CylinderGeometry(0.12, 0.12, 0.4, 10).rotateZ(Math.PI / 2);
    for (const z of [0.3, -0.3]) add(pipe, chrome, -L / 2 - 0.1, bodyBottom + 0.2, z);
  }

  // ---- Team symbol on the roof (circle or triangle) for color-blind players ----
  if (symbol) {
    const shape = symbol === 'circle' ? new THREE.CircleGeometry(0.35, 24) : triangleGeometry(0.45);
    const decal = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    decal.rotation.x = -Math.PI / 2;
    decal.rotation.z = -Math.PI / 2; // point the triangle forward
    decal.position.set(roofX, roofTop + 0.05, 0);
    group.add(decal);
  }

  return {
    group,
    wheelSpinners,
    frontWheelPivots,
    exhaust: new THREE.Vector3(-L / 2 - 0.3, bodyBottom + H * 0.45, 0),
    wheelRadius: r,
  };
}

// Free the GPU memory used by a model we no longer need.
export function disposeModel(group: THREE.Object3D): void {
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    }
  });
}

// Move the vertices of a box that match `which` by (dx, dy).
// This is how we make wedge noses and sloped windshields from plain boxes.
function squashCorner(geo: THREE.BufferGeometry, which: (x: number, y: number) => boolean, dx: number, dy: number): void {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    if (which(x, y)) pos.setXY(i, x + dx, y + dy);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

function triangleGeometry(size: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, size);
  s.lineTo(size * 0.87, -size * 0.5);
  s.lineTo(-size * 0.87, -size * 0.5);
  s.closePath();
  return new THREE.ShapeGeometry(s);
}
