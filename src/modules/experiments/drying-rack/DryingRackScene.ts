import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  clampHeightPair,
  clampSpanForRope,
  getTautRopeEllipse,
  solveDryingRack,
  solveSlipRopeAtPhi,
} from './physics';
import {
  createBaseRailTexture,
  createGarmentTexture,
  createPoleScaleTexture,
  createRackNameplateTexture,
} from './textures';
import {
  DRYING_RACK_CAMERA_PRESETS,
  DryingRackCameraPresetId,
  DryingRackConfig,
  DryingRackTelemetry,
  RACK_POLE_HEIGHT_M,
} from './types';

const SCALE = 2.65; // 1 physical meter = 2.65 world units
const RAIL_TOP_Y = 0.42;
const RAIL_SPAN_M = 3.0;
const ROPE_Z = 0.14;

export interface DryingRackLabels {
  leftRing: ProjectedPoint;
  rightRing: ProjectedPoint;
  spanLabel: ProjectedPoint;
  t1Label: ProjectedPoint;
  t2Label: ProjectedPoint;
  weightLabel: ProjectedPoint;
  theta1Label: ProjectedPoint;
  theta2Label: ProjectedPoint;
}

export interface DryingRackCallbacks {
  onTelemetry: (telemetry: DryingRackTelemetry) => void;
  onLabels: (labels: DryingRackLabels) => void;
  onConfigDrag: (patch: Partial<DryingRackConfig>) => void;
}

interface SculptedArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
}

function toWorldX(xM: number): number {
  return xM * SCALE;
}

function toWorldY(yM: number): number {
  return RAIL_TOP_Y + yM * SCALE;
}

function createSculptedArrow(colorHex: number, opacity = 1): SculptedArrow {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.3,
    metalness: 0.18,
    transparent: opacity < 1,
    opacity,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.036, 0.036, 1, 16);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.1, 0.28, 18);
  headGeo.translate(0, 0.14, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);
  group.visible = false;

  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const norm = new THREE.Vector3();

  return {
    group,
    shaft,
    head,
    setVector(origin, dir, length) {
      if (length < 0.08) {
        group.visible = false;
        return;
      }
      group.visible = true;
      group.position.copy(origin);
      norm.copy(dir).normalize();
      quat.setFromUnitVectors(up, norm);
      group.quaternion.copy(quat);

      const headLen = Math.min(0.28, length * 0.42);
      const shaftLen = Math.max(0.02, length - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.28, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

function orientCylinderBetween(
  mesh: THREE.Mesh,
  a: THREE.Vector3,
  b: THREE.Vector3,
  upVec: THREE.Vector3,
  dirVec: THREE.Vector3
): void {
  dirVec.subVectors(b, a);
  const len = dirVec.length();
  if (len < 1e-4) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  mesh.position.copy(a).addScaledVector(dirVec, 0.5);
  mesh.scale.set(1, len, 1);
  dirVec.multiplyScalar(1 / len);
  mesh.quaternion.setFromUnitVectors(upVec, dirVec);
}

type DragMode = 'none' | 'left-ring' | 'right-ring' | 'left-pole' | 'right-pole' | 'garment';

export class DryingRackScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: DryingRackConfig;
  private callbacks: DryingRackCallbacks;

  // Poles & sliding rings
  private leftPoleGroup = new THREE.Group();
  private rightPoleGroup = new THREE.Group();
  private leftRingGroup = new THREE.Group();
  private rightRingGroup = new THREE.Group();
  private leftRingMat!: THREE.MeshStandardMaterial;
  private rightRingMat!: THREE.MeshStandardMaterial;
  private leftCarriageMat!: THREE.MeshStandardMaterial;
  private rightCarriageMat!: THREE.MeshStandardMaterial;

  // Hitboxes for direct 3D manipulation
  private hitTargets: { mesh: THREE.Object3D; mode: DragMode }[] = [];

  // 3D braided rope cylinders (zero 1px lines!)
  private leftRopeMesh!: THREE.Mesh;
  private rightRopeMesh!: THREE.Mesh;

  // Hook & hanging garment assembly (with damped pendulum sway + slip-rope glide-back)
  private hookGroup = new THREE.Group();
  private slipWheelMesh!: THREE.Mesh;
  private fixedClampMesh!: THREE.Mesh;
  private garmentPivot = new THREE.Group();
  private garmentMat!: THREE.MeshStandardMaterial;
  private swayAngle = 0;
  private swayVel = 0;
  private prevHookWorldX = 0;
  private slipPhiOffset = 0;
  private slipPhiVel = 0;
  private lastSlideTelemetryTs = 0;

  // Force vectors & geometric proof overlays
  private forceOverlayGroup = new THREE.Group();
  private arrowT1!: SculptedArrow;
  private arrowT2!: SculptedArrow;
  private arrowG!: SculptedArrow;
  private arrowResultant!: SculptedArrow;
  private paraLine1!: THREE.Line;
  private paraLine2!: THREE.Line;
  private plumbLine!: THREE.Line;
  private proofExtLine!: THREE.Line;
  private theta1Arc!: THREE.Line;
  private theta2Arc!: THREE.Line;

  // Pointer & dragging state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragMode: DragMode = 'none';
  private hoveredMode: DragMode = 'none';

  // Reusable math objects (zero per-frame allocations!)
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpO = new THREE.Vector3();
  private readonly tmpV1 = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector3();
  private readonly tmpHit = new THREE.Vector3();

  private rafId = 0;
  private lastTs = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: DryingRackConfig,
    callbacks: DryingRackCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 32,
      shadowExtent: 12,
      gridSize: 88,
      gridDivisions: 88,
    });

    const anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      DRYING_RACK_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.0,
        maxDistance: 28,
        minHorizontalHalfSpan: 5.4,
      }
    );

    this.buildBaseRail(anisotropy);
    this.buildPolesAndRings(anisotropy);
    this.buildRopeAndGarment(anisotropy);
    this.buildForceOverlay();

    this.bindEvents();
    this.syncToConfig(true);

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  private buildBaseRail(anisotropy: number): void {
    const railW = RAIL_SPAN_M * SCALE + 1.0; // ~8.95 world units
    const railH = 0.34;
    const railD = 1.65;

    // Dark rubber plinth trim
    const trim = new THREE.Mesh(
      new RoundedBoxGeometry(railW + 0.16, 0.1, railD + 0.16, 4, 0.04),
      new THREE.MeshStandardMaterial({ color: '#222a35', roughness: 0.55, metalness: 0.35 })
    );
    trim.position.set(0, 0.05, 0);
    trim.receiveShadow = true;
    this.stage.scene.add(trim);

    // Calibrated ivory-aluminum base rail with exact 1:1 4K ruler
    const railTex = createBaseRailTexture(railW, railH, RAIL_SPAN_M, SCALE, anisotropy);
    const sideMat = new THREE.MeshStandardMaterial({
      color: '#e6e0d4',
      roughness: 0.62,
      metalness: 0.12,
    });
    const frontMat = new THREE.MeshStandardMaterial({
      map: railTex,
      roughness: 0.5,
      metalness: 0.08,
    });
    const baseBody = new THREE.Mesh(
      new THREE.BoxGeometry(railW, railH, railD),
      [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat]
    );
    baseBody.position.set(0, 0.08 + railH / 2, 0);
    baseBody.castShadow = true;
    baseBody.receiveShadow = true;
    this.stage.scene.add(baseBody);

    // Dedicated centered 3D dark anodized nameplate with strict 1:1 pixel aspect ratio
    const plateW = 1.65;
    const plateH = 0.3;
    const plateTex = createRackNameplateTexture(plateW, plateH, anisotropy);
    const plateSideMat = new THREE.MeshStandardMaterial({
      color: '#1f2631',
      roughness: 0.45,
      metalness: 0.35,
    });
    const plateFrontMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.42,
      metalness: 0.25,
    });
    const nameplate = new THREE.Mesh(
      new THREE.BoxGeometry(plateW, plateH, 0.05),
      [plateSideMat, plateSideMat, plateSideMat, plateSideMat, plateFrontMat, plateSideMat]
    );
    nameplate.position.set(0, 0.08 + railH / 2, railD / 2 + 0.025);
    this.stage.scene.add(nameplate);

    // Machined twin steel linear guide rails on top of the base
    const guideMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.28,
      metalness: 0.82,
    });
    const guideGeo = new THREE.CylinderGeometry(0.032, 0.032, railW - 0.36, 16);
    guideGeo.rotateZ(Math.PI / 2);
    for (const zOff of [-0.34, 0.34]) {
      const rail = new THREE.Mesh(guideGeo, guideMat);
      rail.position.set(0, RAIL_TOP_Y + 0.025, zOff);
      this.stage.scene.add(rail);
    }
  }

  private buildPolesAndRings(anisotropy: number): void {
    const poleH = RACK_POLE_HEIGHT_M * SCALE;
    const poleR = 0.12;
    const poleTex = createPoleScaleTexture(RACK_POLE_HEIGHT_M, poleR, poleH, anisotropy);
    const poleGeo = new THREE.CylinderGeometry(0.115, 0.125, poleH, 32);
    const poleMat = new THREE.MeshStandardMaterial({
      map: poleTex,
      roughness: 0.26,
      metalness: 0.72,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: '#d4ab53',
      roughness: 0.26,
      metalness: 0.76,
    });

    this.leftCarriageMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.38,
      metalness: 0.55,
    });
    this.rightCarriageMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.38,
      metalness: 0.55,
    });

    const buildPole = (
      group: THREE.Group,
      carriageMat: THREE.MeshStandardMaterial,
      mode: DragMode
    ) => {
      // Sliding carriage block riding on twin linear rails
      const carriage = new THREE.Mesh(
        new RoundedBoxGeometry(0.68, 0.26, 1.06, 4, 0.06),
        carriageMat
      );
      carriage.position.set(0, RAIL_TOP_Y + 0.13, 0);
      carriage.castShadow = true;
      carriage.receiveShadow = true;
      group.add(carriage);

      // Brass lock knob on front of sliding carriage (visual cue that pole slides!)
      const knob = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.12, 20),
        capMat
      );
      knob.rotation.x = Math.PI / 2;
      knob.position.set(0, RAIL_TOP_Y + 0.13, 0.56);
      group.add(knob);

      // Machined flange collar
      const flange = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.26, 0.12, 24),
        capMat
      );
      flange.position.set(0, RAIL_TOP_Y + 0.3, 0);
      group.add(flange);

      // Vertical graduated chrome pole
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(0, RAIL_TOP_Y + poleH / 2, 0);
      pole.castShadow = true;
      group.add(pole);

      // Brass dome finial cap
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.145, 22, 16), capMat);
      cap.position.set(0, RAIL_TOP_Y + poleH + 0.04, 0);
      cap.castShadow = true;
      group.add(cap);

      // Generous invisible drag hitbox on carriage + lower pole
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 1.4, 1.25),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(0, RAIL_TOP_Y + 0.65, 0);
      group.add(hit);
      this.hitTargets.push({ mesh: hit, mode });

      this.stage.scene.add(group);
    };

    buildPole(this.leftPoleGroup, this.leftCarriageMat, 'left-pole');
    buildPole(this.rightPoleGroup, this.rightCarriageMat, 'right-pole');

    // Draggable Tie Rings A (crimson) & B (cobalt)
    this.leftRingMat = new THREE.MeshStandardMaterial({
      color: '#be123c',
      roughness: 0.3,
      metalness: 0.45,
    });
    this.rightRingMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.3,
      metalness: 0.45,
    });

    const buildRing = (
      group: THREE.Group,
      mat: THREE.MeshStandardMaterial,
      mode: DragMode
    ) => {
      // Anodized sleeve riding on the pole
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.165, 0.165, 0.24, 24),
        mat
      );
      sleeve.castShadow = true;
      group.add(sleeve);

      // Brass eyelet loop facing +Z where rope ties on
      const eyelet = new THREE.Mesh(
        new THREE.TorusGeometry(0.085, 0.025, 12, 24),
        capMat
      );
      eyelet.position.set(0, 0, ROPE_Z);
      group.add(eyelet);

      // Generous drag hitbox around the ring
      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 12, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      group.add(hit);
      this.hitTargets.push({ mesh: hit, mode });

      this.stage.scene.add(group);
    };

    buildRing(this.leftRingGroup, this.leftRingMat, 'left-ring');
    buildRing(this.rightRingGroup, this.rightRingMat, 'right-ring');
  }

  private buildRopeAndGarment(anisotropy: number): void {
    // 3D cylindrical taut cord segments (unit height = 1 along Y, oriented dynamically)
    const ropeGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 16);
    const ropeMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.65,
      metalness: 0.12,
    });
    this.leftRopeMesh = new THREE.Mesh(ropeGeo, ropeMat);
    this.rightRopeMesh = new THREE.Mesh(ropeGeo, ropeMat);
    this.leftRopeMesh.castShadow = true;
    this.rightRopeMesh.castShadow = true;
    this.stage.scene.add(this.leftRopeMesh, this.rightRopeMesh);

    // Hook & Pulley assembly at O
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d8b158',
      roughness: 0.26,
      metalness: 0.82,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.22,
      metalness: 0.86,
    });
    const darkClampMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.4,
      metalness: 0.55,
    });

    // Smooth brass pulley wheel (visible in 活结 slip-knot mode)
    const wheelGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 24);
    wheelGeo.rotateX(Math.PI / 2);
    this.slipWheelMesh = new THREE.Mesh(wheelGeo, brassMat);
    this.slipWheelMesh.castShadow = true;
    this.hookGroup.add(this.slipWheelMesh);

    // Locked dark metal clamp knot (visible in 死结 fixed-knot mode)
    this.fixedClampMesh = new THREE.Mesh(
      new RoundedBoxGeometry(0.22, 0.18, 0.16, 3, 0.04),
      darkClampMat
    );
    this.fixedClampMesh.castShadow = true;
    this.hookGroup.add(this.fixedClampMesh);

    // Swinging garment pivot below the pulley/knot
    this.garmentPivot.position.set(0, -0.06, 0);
    this.hookGroup.add(this.garmentPivot);

    // Realistic chrome hanger hook neck
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(0.06, 0.04, 0),
      new THREE.Vector3(0.02, -0.06, 0),
      new THREE.Vector3(0, -0.2, 0),
    ]);
    const hookNeck = new THREE.Mesh(
      new THREE.TubeGeometry(hookCurve, 20, 0.018, 10, false),
      chromeMat
    );
    this.garmentPivot.add(hookNeck);

    // Contoured warm birch-wood coat hanger shoulders
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#cfa66c',
      roughness: 0.48,
      metalness: 0.05,
    });
    const hangerPts = [
      new THREE.Vector3(-0.62, -0.44, 0),
      new THREE.Vector3(-0.22, -0.26, 0),
      new THREE.Vector3(0, -0.2, 0),
      new THREE.Vector3(0.22, -0.26, 0),
      new THREE.Vector3(0.62, -0.44, 0),
    ];
    const hangerBar = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hangerPts), 32, 0.026, 12, false),
      woodMat
    );
    hangerBar.castShadow = true;
    this.garmentPivot.add(hangerBar);

    // Sculpted 3D tailored garment hanging cleanly on the hanger
    const garmentShape = new THREE.Shape();
    garmentShape.moveTo(-0.24, -0.25);
    garmentShape.lineTo(-0.66, -0.45);
    garmentShape.lineTo(-0.84, -0.78);
    garmentShape.lineTo(-0.6, -0.88);
    garmentShape.lineTo(-0.44, -0.66);
    garmentShape.lineTo(-0.46, -1.36);
    garmentShape.lineTo(0.46, -1.36);
    garmentShape.lineTo(0.44, -0.66);
    garmentShape.lineTo(0.6, -0.88);
    garmentShape.lineTo(0.84, -0.78);
    garmentShape.lineTo(0.66, -0.45);
    garmentShape.lineTo(0.24, -0.25);
    garmentShape.quadraticCurveTo(0, -0.38, -0.24, -0.25);

    const garmentGeo = new THREE.ExtrudeGeometry(garmentShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelSegments: 4,
      bevelSize: 0.032,
      bevelThickness: 0.032,
    });
    garmentGeo.translate(0, 0, -0.07);
    const garmentTex = createGarmentTexture(anisotropy);
    this.garmentMat = new THREE.MeshStandardMaterial({
      map: garmentTex,
      roughness: 0.72,
      metalness: 0.04,
    });
    const garmentMesh = new THREE.Mesh(garmentGeo, this.garmentMat);
    garmentMesh.castShadow = true;
    garmentMesh.receiveShadow = true;
    this.garmentPivot.add(garmentMesh);

    // Generous invisible hitbox covering pulley, hanger, and garment for direct 3D dragging
    const garmentHit = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 1.7, 0.65),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    garmentHit.position.set(0, -0.68, 0);
    this.garmentPivot.add(garmentHit);
    this.hitTargets.push({ mesh: garmentHit, mode: 'garment' });

    this.stage.scene.add(this.hookGroup);
  }

  private buildForceOverlay(): void {
    this.arrowT1 = createSculptedArrow(0xbe123c);
    this.arrowT2 = createSculptedArrow(0x2563eb);
    this.arrowG = createSculptedArrow(0x0f172a);
    this.arrowResultant = createSculptedArrow(0x059669, 0.85);

    this.forceOverlayGroup.add(
      this.arrowT1.group,
      this.arrowT2.group,
      this.arrowG.group,
      this.arrowResultant.group
    );

    const makeDashedLine = (color: string, opacity: number) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(0, 1, 0),
      ]);
      const mat = new THREE.LineDashedMaterial({
        color,
        dashSize: 0.12,
        gapSize: 0.08,
        transparent: true,
        opacity,
      });
      return new THREE.Line(geo, mat);
    };

    this.paraLine1 = makeDashedLine('#be123c', 0.55);
    this.paraLine2 = makeDashedLine('#2563eb', 0.55);
    this.plumbLine = makeDashedLine('#475569', 0.55);
    this.proofExtLine = makeDashedLine('#059669', 0.45);

    const makeArc = (color: string) => {
      const pts = Array.from({ length: 25 }, () => new THREE.Vector3());
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 });
      return new THREE.Line(geo, mat);
    };
    this.theta1Arc = makeArc('#be123c');
    this.theta2Arc = makeArc('#2563eb');

    this.forceOverlayGroup.add(
      this.paraLine1,
      this.paraLine2,
      this.plumbLine,
      this.proofExtLine,
      this.theta1Arc,
      this.theta2Arc
    );
    this.stage.scene.add(this.forceOverlayGroup);
  }

  private updateTwoPointLine(line: THREE.Line, p1: THREE.Vector3, p2: THREE.Vector3): void {
    const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    pos.setXYZ(0, p1.x, p1.y, p1.z);
    pos.setXYZ(1, p2.x, p2.y, p2.z);
    pos.needsUpdate = true;
    line.computeLineDistances();
  }

  private updateAngleArc(
    line: THREE.Line,
    origin: THREE.Vector3,
    startAngleFromUp: number,
    endAngleFromUp: number,
    radius: number
  ): void {
    const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const count = pos.count;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const ang = startAngleFromUp + u * (endAngleFromUp - startAngleFromUp);
      pos.setXYZ(
        i,
        origin.x + Math.sin(ang) * radius,
        origin.y + Math.cos(ang) * radius,
        origin.z
      );
    }
    pos.needsUpdate = true;
  }

  private syncToConfig(emitTelemetry: boolean): void {
    const baseTel = solveDryingRack(this.config);
    let tel = baseTel;
    if (
      this.config.knotMode === 'slip' &&
      (this.dragMode === 'garment' || Math.abs(this.slipPhiOffset) > 1e-4)
    ) {
      const ell = getTautRopeEllipse(
        baseTel.leftX,
        baseTel.leftY,
        baseTel.rightX,
        baseTel.rightY,
        this.config.ropeLengthM
      );
      tel = solveSlipRopeAtPhi(this.config, ell.phiEq + this.slipPhiOffset);
    }

    const leftX = toWorldX(tel.leftX);
    const rightX = toWorldX(tel.rightX);
    const leftY = toWorldY(tel.leftY);
    const rightY = toWorldY(tel.rightY);
    const hookX = toWorldX(tel.hookX);
    const hookY = toWorldY(tel.hookY);

    // Subtle pendulum impulse whenever hook slides horizontally
    const dxHook = hookX - this.prevHookWorldX;
    if (Math.abs(dxHook) > 1e-4 && Math.abs(dxHook) < 1.5) {
      this.swayVel = Math.max(-2.2, Math.min(2.2, this.swayVel - dxHook * 3.5));
    }
    this.prevHookWorldX = hookX;

    // Position poles & sliding tie rings
    this.leftPoleGroup.position.set(leftX, 0, 0);
    this.rightPoleGroup.position.set(rightX, 0, 0);
    this.leftRingGroup.position.set(leftX, leftY, 0);
    this.rightRingGroup.position.set(rightX, rightY, 0);

    // Orient 3D taut rope segments
    this.tmpA.set(leftX, leftY, ROPE_Z);
    this.tmpB.set(rightX, rightY, ROPE_Z);
    this.tmpO.set(hookX, hookY, ROPE_Z);
    orientCylinderBetween(this.leftRopeMesh, this.tmpA, this.tmpO, this.upVec, this.tmpDir);
    orientCylinderBetween(this.rightRopeMesh, this.tmpB, this.tmpO, this.upVec, this.tmpDir);

    // Position pulley/knot & hanging garment
    this.hookGroup.position.set(hookX, hookY, ROPE_Z);
    this.slipWheelMesh.visible = this.config.knotMode === 'slip';
    this.fixedClampMesh.visible = this.config.knotMode === 'fixed';

    // Update 3D Force Vector & Parallelogram Overlay
    this.forceOverlayGroup.visible = this.config.showForces;
    const vecZ = ROPE_Z + 0.16;
    const fOrigin = this.tmpV1.set(hookX, hookY, vecZ);
    // Scale forces cleanly so vectors stay balanced around 1.2 .. 2.8 world units
    const fScale = Math.min(0.11, 2.2 / Math.max(tel.weightN, tel.t1N, tel.t2N, 10));

    if (this.config.showForces && tel.valid) {
      const dir1 = new THREE.Vector3(leftX - hookX, leftY - hookY, 0).normalize();
      const dir2 = new THREE.Vector3(rightX - hookX, rightY - hookY, 0).normalize();
      const len1 = Math.max(0.45, tel.t1N * fScale);
      const len2 = Math.max(0.45, tel.t2N * fScale);
      const lenG = Math.max(0.45, tel.weightN * fScale);

      this.arrowT1.setVector(fOrigin, dir1, len1);
      this.arrowT2.setVector(fOrigin, dir2, len2);
      this.arrowG.setVector(fOrigin, new THREE.Vector3(0, -1, 0), lenG);
      this.arrowResultant.setVector(fOrigin, new THREE.Vector3(0, 1, 0), lenG);

      // Parallelogram dashed construction lines (tip of T1 -> tip of F_res, tip of T2 -> tip of F_res)
      const tip1 = fOrigin.clone().addScaledVector(dir1, len1);
      const tip2 = fOrigin.clone().addScaledVector(dir2, len2);
      const tipRes = fOrigin.clone().add(new THREE.Vector3(0, lenG, 0));
      this.updateTwoPointLine(this.paraLine1, tip1, tipRes);
      this.updateTwoPointLine(this.paraLine2, tip2, tipRes);

      // Vertical plumb line through O
      this.updateTwoPointLine(
        this.plumbLine,
        new THREE.Vector3(hookX, hookY - 0.35, vecZ - 0.04),
        new THREE.Vector3(hookX, hookY + Math.max(1.45, lenG + 0.35), vecZ - 0.04)
      );

      // Keep geometric proof line hidden to avoid visual clutter around the parallelogram
      this.proofExtLine.visible = false;

      // Angle sector arcs theta1 (left of vertical) & theta2 (right of vertical)
      const t1Rad = (tel.theta1Deg * Math.PI) / 180;
      const t2Rad = (tel.theta2Deg * Math.PI) / 180;
      this.updateAngleArc(this.theta1Arc, fOrigin, -t1Rad, 0, 0.72);
      this.updateAngleArc(this.theta2Arc, fOrigin, 0, t2Rad, 0.84);
    }

    // Project 3D anchors for 60fps floating glass pills
    const cam = this.stage.camera;
    const el = this.container;

    const leftRing = projectWorldToScreen(
      this.tmpV2.set(leftX - 0.56, leftY + 0.04, ROPE_Z),
      cam,
      el
    );
    const rightRing = projectWorldToScreen(
      this.tmpV2.set(rightX + 0.58, rightY + 0.04, ROPE_Z),
      cam,
      el
    );
    const spanLabel = projectWorldToScreen(
      this.tmpV2.set(0, RAIL_TOP_Y + 0.62, 0.45),
      cam,
      el
    );

    let t1Label: ProjectedPoint = { x: 0, y: 0, visible: false };
    let t2Label: ProjectedPoint = { x: 0, y: 0, visible: false };
    let weightLabel: ProjectedPoint = { x: 0, y: 0, visible: false };
    let theta1Label: ProjectedPoint = { x: 0, y: 0, visible: false };
    let theta2Label: ProjectedPoint = { x: 0, y: 0, visible: false };

    if (this.config.showForces && tel.valid) {
      const dir1 = new THREE.Vector3(leftX - hookX, leftY - hookY, 0).normalize();
      const dir2 = new THREE.Vector3(rightX - hookX, rightY - hookY, 0).normalize();
      const len1 = Math.max(0.45, tel.t1N * fScale);
      const len2 = Math.max(0.45, tel.t2N * fScale);
      const lenG = Math.max(0.45, tel.weightN * fScale);

      t1Label = projectWorldToScreen(
        this.tmpV2
          .set(hookX, hookY, vecZ)
          .addScaledVector(dir1, len1 + 0.34),
        cam,
        el
      );
      t2Label = projectWorldToScreen(
        this.tmpV2
          .set(hookX, hookY, vecZ)
          .addScaledVector(dir2, len2 + 0.34),
        cam,
        el
      );
      weightLabel = projectWorldToScreen(
        this.tmpV2.set(hookX + 0.55, hookY - lenG * 0.72, vecZ),
        cam,
        el
      );

      const t1Half = -(tel.theta1Deg * Math.PI) / 360;
      const t2Half = (tel.theta2Deg * Math.PI) / 360;
      theta1Label = projectWorldToScreen(
        this.tmpV2.set(
          hookX + Math.sin(t1Half) * 1.05,
          hookY + Math.cos(t1Half) * 1.05,
          vecZ
        ),
        cam,
        el
      );
      theta2Label = projectWorldToScreen(
        this.tmpV2.set(
          hookX + Math.sin(t2Half) * 1.16,
          hookY + Math.cos(t2Half) * 1.16,
          vecZ
        ),
        cam,
        el
      );
    }

    this.callbacks.onLabels({
      leftRing,
      rightRing,
      spanLabel,
      t1Label,
      t2Label,
      weightLabel,
      theta1Label,
      theta2Label,
    });

    if (emitTelemetry) {
      this.callbacks.onTelemetry(tel);
    }
  }

  private updateHoverVisuals(): void {
    const active = this.dragMode !== 'none' ? this.dragMode : this.hoveredMode;
    this.leftRingMat.emissive.setHex(active === 'left-ring' ? 0x6b0b22 : 0x000000);
    this.rightRingMat.emissive.setHex(active === 'right-ring' ? 0x163880 : 0x000000);
    this.leftCarriageMat.emissive.setHex(active === 'left-pole' ? 0x2a3b52 : 0x000000);
    this.rightCarriageMat.emissive.setHex(active === 'right-pole' ? 0x2a3b52 : 0x000000);
    this.garmentMat.emissive.setHex(active === 'garment' ? 0x3b0914 : 0x000000);

    const dom = this.stage.renderer.domElement;
    if (this.dragMode !== 'none') {
      dom.style.cursor = 'grabbing';
    } else if (active === 'left-ring' || active === 'right-ring') {
      dom.style.cursor = 'ns-resize';
    } else if (active === 'left-pole' || active === 'right-pole') {
      dom.style.cursor = 'ew-resize';
    } else if (active === 'garment') {
      dom.style.cursor = 'grab';
    } else {
      dom.style.cursor = 'default';
    }
  }

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTest(e: PointerEvent): DragMode {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    const meshes = this.hitTargets.map((t) => t.mesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return 'none';
    const matched = this.hitTargets.find((t) => t.mesh === hits[0].object);
    return matched ? matched.mode : 'none';
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    const hit = this.hitTest(e);
    if (hit === 'none') return;
    this.dragMode = hit;
    this.cameraRig.setEnabled(false);
    this.updateHoverVisuals();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.dragMode === 'none') {
      const hit = this.hitTest(e);
      if (hit !== this.hoveredMode) {
        this.hoveredMode = hit;
        this.updateHoverVisuals();
      }
      return;
    }

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    if (!this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpHit)) return;

    if (this.dragMode === 'left-ring' || this.dragMode === 'right-ring') {
      const rawH = (this.tmpHit.y - RAIL_TOP_Y) / SCALE;
      const snappedH = Math.round(rawH * 20) / 20;
      const clamped = clampHeightPair(
        this.dragMode === 'left-ring' ? snappedH : this.config.leftHeightM,
        this.dragMode === 'right-ring' ? snappedH : this.config.rightHeightM,
        this.config.spanM,
        this.config.ropeLengthM,
        this.dragMode === 'left-ring' ? 'left' : 'right'
      );
      if (
        clamped.leftHeightM !== this.config.leftHeightM ||
        clamped.rightHeightM !== this.config.rightHeightM
      ) {
        this.config = { ...this.config, ...clamped };
        this.syncToConfig(true);
        this.callbacks.onConfigDrag(clamped);
      }
    } else if (this.dragMode === 'left-pole' || this.dragMode === 'right-pole') {
      const absX = Math.abs(this.tmpHit.x) / SCALE;
      const desiredSpan = Math.round(absX * 2 * 20) / 20;
      const nextSpan = clampSpanForRope(desiredSpan, this.config.ropeLengthM);
      const clampedHeights = clampHeightPair(
        this.config.leftHeightM,
        this.config.rightHeightM,
        nextSpan,
        this.config.ropeLengthM,
        'right'
      );
      if (nextSpan !== this.config.spanM) {
        const patch = { spanM: nextSpan, ...clampedHeights };
        this.config = { ...this.config, ...patch };
        this.syncToConfig(true);
        this.callbacks.onConfigDrag(patch);
      }
    } else if (this.dragMode === 'garment') {
      const tel = solveDryingRack(this.config);
      const cursorXM = this.tmpHit.x / SCALE;
      // Offset upward slightly from garment center back to the pulley hook height
      const cursorYM = (this.tmpHit.y + 0.65 - RAIL_TOP_Y) / SCALE;

      if (this.config.knotMode === 'slip') {
        // Project cursor onto the exact taut-rope ellipse (L1 + L2 = L)
        const ell = getTautRopeEllipse(
          tel.leftX,
          tel.leftY,
          tel.rightX,
          tel.rightY,
          this.config.ropeLengthM
        );
        const relX = cursorXM - ell.cx;
        const relY = cursorYM - ell.cy;
        const uProj = relX * ell.ux + relY * ell.uy;
        const cosPhi = Math.max(-0.92, Math.min(0.92, -uProj / ell.a));
        const targetPhi = Math.max(0.28, Math.min(Math.PI - 0.28, Math.acos(cosPhi)));
        this.slipPhiOffset = targetPhi - ell.phiEq;
        this.slipPhiVel = 0;
        this.syncToConfig(true);
      } else {
        // In fixed-knot mode, dragging the garment slides the fixed knot ratio L1 / L
        const frac = (cursorXM - tel.leftX) / Math.max(0.1, tel.rightX - tel.leftX);
        const nextRatio = Math.max(0.25, Math.min(0.75, Math.round(frac * 40) / 40));
        if (nextRatio !== this.config.fixedRatio) {
          this.config = { ...this.config, fixedRatio: nextRatio };
          this.syncToConfig(true);
          this.callbacks.onConfigDrag({ fixedRatio: nextRatio });
        }
      }
    }
  };

  private handlePointerUp = (): void => {
    if (this.dragMode === 'none') return;
    this.dragMode = 'none';
    this.cameraRig.setEnabled(true);
    this.updateHoverVisuals();
  };

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  public updateConfig(next: DryingRackConfig): void {
    this.config = { ...next };
    this.syncToConfig(true);
  }

  public setCameraPreset(presetId: DryingRackCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, (now - this.lastTs) / 1000);
    this.lastTs = now;

    // Smooth gravity glide-back along the taut rope after releasing the garment in slip-knot mode
    let slipGliding = false;
    if (this.config.knotMode === 'slip' && this.dragMode !== 'garment') {
      if (Math.abs(this.slipPhiOffset) > 1e-4 || Math.abs(this.slipPhiVel) > 1e-4) {
        const slipAcc = -24 * this.slipPhiOffset - 5.2 * this.slipPhiVel;
        this.slipPhiVel += slipAcc * dt;
        this.slipPhiOffset += this.slipPhiVel * dt;
        slipGliding = true;
        if (Math.abs(this.slipPhiOffset) < 6e-4 && Math.abs(this.slipPhiVel) < 6e-4) {
          this.slipPhiOffset = 0;
          this.slipPhiVel = 0;
        }
      }
    } else if (this.config.knotMode === 'fixed') {
      this.slipPhiOffset = 0;
      this.slipPhiVel = 0;
    }

    // Gentle damped pendulum sway on the hanging garment
    const kSway = 26;
    const cSway = 4.6;
    const acc = -kSway * this.swayAngle - cSway * this.swayVel;
    this.swayVel += acc * dt;
    this.swayAngle = Math.max(-0.32, Math.min(0.32, this.swayAngle + this.swayVel * dt));
    this.garmentPivot.rotation.z = this.swayAngle;

    this.cameraRig.update(dt);
    const shouldEmit =
      slipGliding && (now - this.lastSlideTelemetryTs > 32 || this.slipPhiOffset === 0);
    if (shouldEmit) {
      this.lastSlideTelemetryTs = now;
    }
    this.syncToConfig(shouldEmit);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
