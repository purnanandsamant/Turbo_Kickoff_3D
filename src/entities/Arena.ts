import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { FIELD, GOAL, PHYSICS, ARENA_LOOK } from '../config/game';
import { Physics } from '../core/Physics';

// The arena: the field, the invisible walls and ceiling, and the two goals.
// X runs goal to goal, Z runs side to side, Y is up.
export class Arena {
  readonly group = new THREE.Group();

  private halfLength = FIELD.length / 2;
  private halfWidth = FIELD.width / 2;
  private glassMat = new THREE.MeshStandardMaterial({
    color: '#ffffff', transparent: true, opacity: 0.06, depthWrite: false,
  });
  private bandMat = new THREE.MeshStandardMaterial({ color: ARENA_LOOK.wallBandColor });
  // Materials a stadium theme can change.
  private fieldMat = new THREE.MeshStandardMaterial({ color: ARENA_LOOK.fieldColor, roughness: 0.9 });
  private outsideMat = new THREE.MeshStandardMaterial({ color: ARENA_LOOK.outsideColor, roughness: 1 });
  private lineMat = new THREE.MeshBasicMaterial({ color: ARENA_LOOK.lineColor });
  private lineColor = new THREE.Color(ARENA_LOOK.lineColor);
  private lineGlow = 1;
  // Net and goal-line materials for the left (-X) and right (+X) goals.
  private goalMats: { net: THREE.MeshStandardMaterial; line: THREE.MeshBasicMaterial }[] = [];

  constructor(private physics: Physics) {
    this.buildGround();
    this.buildFieldMarkings();
    this.buildWalls();
    this.buildGoal(-1, ARENA_LOOK.leftGoalColor);
    this.buildGoal(1, ARENA_LOOK.rightGoalColor);
    this.buildCeiling();
  }

  // ---------- Ground ----------

  private buildGround(): void {
    // One big flat physics box. It reaches under the goals too.
    const groundBody = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(this.halfLength + 30, 1, this.halfWidth + 30)
        .setTranslation(0, -1, 0)
        .setFriction(1),
      groundBody,
    );

    // The dark ground outside the field.
    const outside = new THREE.Mesh(
      new THREE.PlaneGeometry(FIELD.length + 400, FIELD.width + 400),
      this.outsideMat,
    );
    outside.rotation.x = -Math.PI / 2;
    outside.position.y = -0.02;
    outside.receiveShadow = true;
    this.group.add(outside);

    // The field itself, cut in the same rounded shape as the walls.
    const field = new THREE.Mesh(
      new THREE.ShapeGeometry(this.roundedRectShape(), FIELD.cornerSegments),
      this.fieldMat,
    );
    field.rotation.x = -Math.PI / 2;
    field.receiveShadow = true;
    this.group.add(field);
  }

  private roundedRectShape(): THREE.Shape {
    const L = this.halfLength, W = this.halfWidth, R = FIELD.cornerRadius;
    const s = new THREE.Shape();
    s.moveTo(-L + R, -W);
    s.lineTo(L - R, -W);
    s.absarc(L - R, -W + R, R, -Math.PI / 2, 0, false);
    s.lineTo(L, W - R);
    s.absarc(L - R, W - R, R, 0, Math.PI / 2, false);
    s.lineTo(-L + R, W);
    s.absarc(-L + R, W - R, R, Math.PI / 2, Math.PI, false);
    s.lineTo(-L, -W + R);
    s.absarc(-L + R, -W + R, R, Math.PI, Math.PI * 1.5, false);
    return s;
  }

  // ---------- Painted lines ----------

  private buildFieldMarkings(): void {
    const mat = this.lineMat;
    const y = 0.01; // just above the field so the lines don't flicker
    const line = 0.4; // line thickness

    const addStrip = (x: number, z: number, sx: number, sz: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      this.group.add(m);
    };

    // Center line and center circle.
    addStrip(0, 0, line, FIELD.width);
    const circle = new THREE.Mesh(new THREE.RingGeometry(9 - line, 9, 48), mat);
    circle.rotation.x = -Math.PI / 2;
    circle.position.y = y;
    this.group.add(circle);

    // A box in front of each goal.
    const boxDepth = 12, boxWidth = GOAL.width + 12;
    for (const side of [-1, 1]) {
      const front = side * (this.halfLength - boxDepth);
      addStrip(front, 0, line, boxWidth);
      addStrip(side * (this.halfLength - boxDepth / 2), boxWidth / 2, boxDepth, line);
      addStrip(side * (this.halfLength - boxDepth / 2), -boxWidth / 2, boxDepth, line);
    }
  }

  // ---------- Walls ----------

  // Walk around the rounded rectangle and place a wall box on every
  // straight piece. The two end walls leave a gap where the goals go.
  private buildWalls(): void {
    const L = this.halfLength, W = this.halfWidth, R = FIELD.cornerRadius;
    const top = FIELD.ceilingHeight;
    const P = (x: number, z: number) => new THREE.Vector2(x, z);

    // Long side walls.
    this.addWall(P(-L + R, -W), P(L - R, -W), 0, top);
    this.addWall(P(-L + R, W), P(L - R, W), 0, top);

    // End walls, split around the goal mouth.
    const g = GOAL.width / 2;
    for (const side of [-1, 1]) {
      const x = side * L;
      this.addWall(P(x, -W + R), P(x, -g), 0, top);
      this.addWall(P(x, g), P(x, W - R), 0, top);
      this.addWall(P(x, -g), P(x, g), GOAL.height, top); // above the crossbar
    }

    // Round corners, made of several short flat pieces.
    const corners = [
      { cx: L - R, cz: -W + R, start: -Math.PI / 2 },
      { cx: L - R, cz: W - R, start: 0 },
      { cx: -L + R, cz: W - R, start: Math.PI / 2 },
      { cx: -L + R, cz: -W + R, start: Math.PI },
    ];
    const n = FIELD.cornerSegments;
    for (const c of corners) {
      for (let i = 0; i < n; i++) {
        const a0 = c.start + (i / n) * (Math.PI / 2);
        const a1 = c.start + ((i + 1) / n) * (Math.PI / 2);
        this.addWall(
          P(c.cx + Math.cos(a0) * R, c.cz + Math.sin(a0) * R),
          P(c.cx + Math.cos(a1) * R, c.cz + Math.sin(a1) * R),
          0, top,
        );
      }
    }
  }

  // Place one wall box whose inside face runs from p0 to p1 (points on the ground).
  private addWall(p0: THREE.Vector2, p1: THREE.Vector2, yBottom: number, yTop: number): void {
    const t = FIELD.wallThickness;
    const dir = p1.clone().sub(p0);
    const length = dir.length();
    dir.normalize();

    // Push the box outward by half its thickness so the inside face sits on the line.
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const normal = new THREE.Vector2(dir.y, -dir.x);
    if (normal.dot(mid) < 0) normal.negate();
    const center = mid.clone().addScaledVector(normal, t / 2);

    const height = yTop - yBottom;
    const angle = Math.atan2(-dir.y, dir.x); // turn around the Y axis
    const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);

    // Physics box (slightly longer so neighbouring pieces overlap with no gaps).
    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(length / 2 + t / 2, height / 2, t / 2)
        .setTranslation(center.x, yBottom + height / 2, center.y)
        .setRotation(rot)
        .setRestitution(PHYSICS.wallRestitution),
      body,
    );

    // See-through glass so you can tell where the wall is. It only goes up
    // 10 units (the invisible wall goes all the way up): big see-through
    // panels are slow to draw, because everything behind them is drawn too.
    const glassTop = Math.min(yTop, ARENA_LOOK.glassHeight);
    if (glassTop > yBottom) {
      const glassH = glassTop - yBottom;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(length, glassH, t * 0.2), this.glassMat);
      glass.position.set(center.x, yBottom + glassH / 2, center.y);
      glass.quaternion.copy(rot);
      this.group.add(glass);
    }

    // ...plus a solid band along the bottom.
    if (yBottom === 0) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(length + 0.05, 1.5, t), this.bandMat);
      band.position.set(center.x, 0.75, center.y);
      band.quaternion.copy(rot);
      band.castShadow = true;
      band.receiveShadow = true;
      this.group.add(band);
    }
  }

  private buildCeiling(): void {
    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(this.halfLength + 10, 1, this.halfWidth + 10)
        .setTranslation(0, FIELD.ceilingHeight + 1, 0),
      body,
    );
  }

  // ---------- Goals ----------

  // side = -1 for the left goal, +1 for the right goal.
  private buildGoal(side: number, color: string): void {
    const x0 = side * this.halfLength;          // goal line
    const x1 = side * (this.halfLength + GOAL.depth); // back of the net
    const g = GOAL.width / 2, h = GOAL.height, t = FIELD.wallThickness;
    const xMid = (x0 + x1) / 2;

    // Physics: back wall, two side walls and a roof make a box the ball can roll into.
    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const add = (hx: number, hy: number, hz: number, x: number, y: number, z: number) =>
      this.physics.world.createCollider(
        RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRestitution(0.3),
        body,
      );
    add(t / 2, h / 2, g + t, x1 + side * (t / 2), h / 2, 0);  // back
    add(GOAL.depth / 2, h / 2, t / 2, xMid, h / 2, -g - t / 2); // side
    add(GOAL.depth / 2, h / 2, t / 2, xMid, h / 2, g + t / 2);  // side
    add(GOAL.depth / 2, t / 2, g + t, xMid, h + t / 2, 0);      // roof

    // Visuals: white posts and crossbar.
    const postMat = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.2, roughness: 0.4 });
    const r = 0.35;
    const post = (px: number, pz: number) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), postMat);
      m.position.set(px, h / 2, pz);
      m.castShadow = true;
      this.group.add(m);
    };
    post(x0, -g); post(x0, g); post(x1, -g); post(x1, g);

    const bar = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), postMat);
      m.position.set((ax + bx) / 2, h, (az + bz) / 2);
      // Lay the cylinder flat, pointing from a to b.
      m.rotation.z = Math.PI / 2;
      m.rotation.y = -Math.atan2(bz - az, bx - ax);
      m.castShadow = true;
      this.group.add(m);
    };
    bar(x0, -g, x0, g); // crossbar
    bar(x1, -g, x1, g);
    bar(x0, -g, x1, -g);
    bar(x0, g, x1, g);

    // A see-through net in the team color.
    const netMat = new THREE.MeshStandardMaterial({
      color, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false,
    });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.width, h), netMat);
    back.position.set(x1, h / 2, 0);
    back.rotation.y = Math.PI / 2;
    this.group.add(back);
    for (const z of [-g, g]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.depth, h), netMat);
      s.position.set(xMid, h / 2, z);
      this.group.add(s);
    }
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.depth, GOAL.width), netMat);
    roof.position.set(xMid, h, 0);
    roof.rotation.x = -Math.PI / 2;
    this.group.add(roof);

    // The glowing goal line.
    const lineMat = new THREE.MeshBasicMaterial({ color });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.6, GOAL.width), lineMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(x0, 0.02, 0);
    this.group.add(glow);
    this.goalMats.push({ net: netMat, line: lineMat });
  }

  // Color each goal in the paint of the player who defends it.
  // left = the goal at -X (Player 1's), right = the goal at +X (Player 2's).
  setGoalColors(left: string, right: string): void {
    this.goalMats[0].net.color.set(left);
    this.goalMats[0].line.color.set(left).multiplyScalar(3); // extra bright so the line glows
    this.goalMats[1].net.color.set(right);
    this.goalMats[1].line.color.set(right).multiplyScalar(3);
  }

  // ---------- Stadium themes ----------

  // Repaint the field, lines and walls for a stadium. `fieldTexture` is the
  // pattern (stripes, snow, grid); `glowTexture` makes parts of it glow.
  applyTheme(t: {
    fieldColor: string; fieldTexture: THREE.Texture; glowTexture: THREE.Texture | null; glowColor: string;
    outsideColor: string; lineColor: string; lineGlow: number; wallBandColor: string;
  }): void {
    this.fieldMat.color.set('#ffffff');
    this.fieldMat.map = t.fieldTexture;
    this.fieldMat.emissiveMap = t.glowTexture;
    this.fieldMat.emissive.set(t.glowTexture ? t.glowColor : '#000000');
    this.fieldMat.emissiveIntensity = 1;
    this.fieldMat.needsUpdate = true;
    this.outsideMat.color.set(t.outsideColor);
    this.lineColor.set(t.lineColor);
    this.lineGlow = t.lineGlow;
    this.setLinePulse(0);
    this.bandMat.color.set(t.wallBandColor);
  }

  // Make glowing lines brighter for a moment (0 = normal, 1 = brightest).
  // Neon City uses this to pulse the field to the beat of the music.
  setLinePulse(pulse: number): void {
    const glow = this.lineGlow * (1 + pulse * 0.8);
    this.lineMat.color.copy(this.lineColor).multiplyScalar(glow);
    if (this.fieldMat.emissiveMap) this.fieldMat.emissiveIntensity = 1 + pulse * 1.5;
  }
}
