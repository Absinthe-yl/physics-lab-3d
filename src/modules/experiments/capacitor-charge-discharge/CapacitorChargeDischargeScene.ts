import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { CapacitorSimulation } from './physics';
import {
  createBaseNameplateTexture,
  createBatteryPanelTexture,
  createBidirectionalAmmeterDialTexture,
  createBreadboardDeckTexture,
  createChargeBadgeTexture,
  createSilkscreenLabelTexture,
  createVoltmeterDialTexture,
} from './textures';
import {
  CAPACITOR_CAMERA_PRESETS,
  CapacitorCameraPresetId,
  CapacitorConfig,
  CapacitorTelemetry,
  SwitchPosition,
} from './types';

export interface CapacitorLabels {
  switchLabel: ProjectedPoint;
  ammeterLabel: ProjectedPoint;
  voltmeterLabel: ProjectedPoint;
  capacitorLabel: ProjectedPoint;
  resistorLabel: ProjectedPoint;
}

export interface CapacitorSceneCallbacks {
  onTelemetry: (telemetry: CapacitorTelemetry) => void;
  onSwitchChange: (nextPos: SwitchPosition) => void;
  onLabels: (labels: CapacitorLabels) => void;
}

type InstrumentId =
  | 'battery'
  | 'ammeter'
  | 'resistor'
  | 'switch'
  | 'voltmeter'
  | 'capacitor';

interface InstrumentRig {
  id: InstrumentId;
  group: THREE.Group;
  defaultPos: { x: number; z: number };
  halfW: number;
  halfD: number;
  hitTargets: THREE.Object3D[];
}

type WireFlowRole = 'chargeOnly' | 'dischargeOnly' | 'bidirectional' | 'sense';

interface WireStream {
  mesh: THREE.Mesh;
  curve: THREE.Curve<THREE.Vector3>;
  beads: THREE.Mesh[];
  beadPhases: number[];
  role: WireFlowRole;
}

const DECK_W = 10.2;
const DECK_D = 5.8;
const DECK_H = 0.24;
const DECK_Y = DECK_H;
const DECK_DRAG_MARGIN = 0.26;

const BACK_ROW_Z = -1.48;
const FRONT_ROW_Z = 1.25;

const DEFAULT_POS: Record<InstrumentId, { x: number; z: number }> = {
  battery: { x: -3.35, z: BACK_ROW_Z },
  ammeter: { x: -0.15, z: BACK_ROW_Z },
  resistor: { x: 3.25, z: BACK_ROW_Z },
  switch: { x: -3.35, z: FRONT_ROW_Z },
  voltmeter: { x: 0.05, z: FRONT_ROW_Z },
  capacitor: { x: 3.25, z: FRONT_ROW_Z },
};

const WIRE_RADIUS = 0.024;
const BEAD_RADIUS = 0.032;
const LANE_Y = DECK_Y + 0.085;
const SENSE_LANE_Y = DECK_Y + 0.13;

const LOCAL_TERMINALS = {
  batNeg: new THREE.Vector3(-0.4, DECK_Y + 0.8, 0.22),
  batPos: new THREE.Vector3(0.4, DECK_Y + 0.8, 0.22),
  amPos: new THREE.Vector3(-0.4, DECK_Y + 0.38, 0.48),
  amNeg: new THREE.Vector3(0.4, DECK_Y + 0.38, 0.48),
  resLeft: new THREE.Vector3(-0.65, DECK_Y + 0.24, 0),
  resRight: new THREE.Vector3(0.65, DECK_Y + 0.24, 0),
  sw1: new THREE.Vector3(-0.42, DECK_Y + 0.24, -0.3),
  sw2: new THREE.Vector3(-0.42, DECK_Y + 0.24, 0.3),
  swCom: new THREE.Vector3(0.5, DECK_Y + 0.24, 0),
  vmNeg: new THREE.Vector3(-0.4, DECK_Y + 0.38, 0.48),
  vmPos: new THREE.Vector3(0.4, DECK_Y + 0.38, 0.48),
  capPos: new THREE.Vector3(-0.68, DECK_Y + 0.24, 0),
  capNeg: new THREE.Vector3(0.68, DECK_Y + 0.24, 0),
};

function createOrthogonalRoundedCurve(
  rawPoints: THREE.Vector3[],
  cornerRadius = 0.14
): THREE.CurvePath<THREE.Vector3> | null {
  const pts: THREE.Vector3[] = [];
  for (const p of rawPoints) {
    if (pts.length === 0 || pts[pts.length - 1].distanceToSquared(p) > 1e-6) {
      pts.push(p.clone());
    }
  }
  if (pts.length < 2) return null;

  const path = new THREE.CurvePath<THREE.Vector3>();
  if (pts.length === 2) {
    path.add(new THREE.LineCurve3(pts[0], pts[1]));
    return path;
  }

  let cursor = pts[0].clone();
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const vIn = new THREE.Vector3().subVectors(curr, prev);
    const vOut = new THREE.Vector3().subVectors(next, curr);
    const lenIn = vIn.length();
    const lenOut = vOut.length();
    if (lenIn < 1e-4 || lenOut < 1e-4) continue;

    vIn.divideScalar(lenIn);
    vOut.divideScalar(lenOut);

    if (vIn.dot(vOut) > 0.998) continue;

    const r = Math.min(cornerRadius, lenIn * 0.42, lenOut * 0.42);
    const pStart = curr.clone().addScaledVector(vIn, -r);
    const pEnd = curr.clone().addScaledVector(vOut, r);

    if (cursor.distanceToSquared(pStart) > 1e-6) {
      path.add(new THREE.LineCurve3(cursor, pStart));
    }
    path.add(new THREE.QuadraticBezierCurve3(pStart, curr.clone(), pEnd));
    cursor = pEnd;
  }

  const last = pts[pts.length - 1];
  if (cursor.distanceToSquared(last) > 1e-6) {
    path.add(new THREE.LineCurve3(cursor, last));
  }

  return path.curves.length > 0 ? path : null;
}

export class CapacitorChargeDischargeScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: CapacitorSceneCallbacks;
  private anisotropy: number;

  private config: CapacitorConfig;
  private sim: CapacitorSimulation;
  private playing = true;

  private instruments = {} as Record<InstrumentId, InstrumentRig>;

  // Dynamic SPDT knife switch blade
  private switchYawPivot = new THREE.Group();
  private switchPitchPivot = new THREE.Group();
  private switchHandleMat!: THREE.MeshStandardMaterial;
  private currentBladeYaw = -0.34;
  private currentBladePitch = 0;

  // Dynamic meters
  private ammeterNeedlePivot!: THREE.Group;
  private voltmeterNeedlePivot!: THREE.Group;
  private ammeterDialMat!: THREE.MeshStandardMaterial;
  private voltmeterDialMat!: THREE.MeshStandardMaterial;
  private meterDialW = 1.3;
  private meterDialH = 0.86;
  private ammeterRangeRendered = -1;
  private voltmeterRangeRendered = -1;
  private dialTextureCache = new Map<string, THREE.CanvasTexture>();
  private ammeterFracCurrent = 0;
  private voltmeterFracCurrent = 0;

  // Hero transparent parallel-plate capacitor visuals
  private posChargeBadges: THREE.Sprite[] = [];
  private negChargeBadges: THREE.Sprite[] = [];
  private fieldLineMats: THREE.MeshStandardMaterial[] = [];
  private posPlateMat!: THREE.MeshStandardMaterial;
  private negPlateMat!: THREE.MeshStandardMaterial;

  // Dynamic orthogonal wires & animated current particles
  private wiresGroup = new THREE.Group();
  private wireStreams: WireStream[] = [];
  private beadGeo = new THREE.SphereGeometry(BEAD_RADIUS, 12, 10);
  private chargeBeadMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 0.78,
    roughness: 0.25,
    metalness: 0.1,
  });
  private dischargeBeadMat = new THREE.MeshStandardMaterial({
    color: '#fb7185',
    emissive: '#e11d48',
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.1,
  });

  // Live world terminals
  private terminals = {
    batNeg: new THREE.Vector3(),
    batPos: new THREE.Vector3(),
    amPos: new THREE.Vector3(),
    amNeg: new THREE.Vector3(),
    resLeft: new THREE.Vector3(),
    resRight: new THREE.Vector3(),
    sw1: new THREE.Vector3(),
    sw2: new THREE.Vector3(),
    swCom: new THREE.Vector3(),
    vmNeg: new THREE.Vector3(),
    vmPos: new THREE.Vector3(),
    capPos: new THREE.Vector3(),
    capNeg: new THREE.Vector3(),
  };

  // Live world anchors for 3D floating glass labels
  private labelAnchors = {
    switch: new THREE.Vector3(),
    ammeter: new THREE.Vector3(),
    voltmeter: new THREE.Vector3(),
    capacitor: new THREE.Vector3(),
    resistor: new THREE.Vector3(),
  };

  // Pointer drag & click safety
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private deckDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DECK_Y);
  private dragHitPoint = new THREE.Vector3();
  private pointerDownOnCanvas = false;
  private pointerDownPos = { x: 0, y: 0 };
  private draggingInstrument: InstrumentId | null = null;
  private hoveredInstrument: InstrumentId | null = null;
  private dragOffsetX = 0;
  private dragOffsetZ = 0;
  private dragMoved = false;

  private rafId = 0;
  private lastTs = 0;
  private lastUiEmitTs = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: CapacitorConfig,
    callbacks: CapacitorSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.sim = new CapacitorSimulation(this.config);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 12.0,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      CAPACITOR_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.6,
        maxDistance: 22,
        minPolarAngle: 0.12,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 5.6,
      }
    );

    this.buildWorkbench();
    this.buildBatteryPack();
    this.buildAnalogMeter('ammeter');
    this.buildResistor();
    this.buildSpdtSwitch();
    this.buildAnalogMeter('voltmeter');
    this.buildCapacitor();
    this.stage.scene.add(this.wiresGroup);

    this.updateWorldAnchors();
    this.rebuildWires();
    this.syncVisuals(0, true);
    this.bindEvents();

    this.lastTs = performance.now();
    this.animate(this.lastTs);
  }

  private buildWorkbench(): void {
    const deckTex = createBreadboardDeckTexture(DECK_W, DECK_D, this.anisotropy);
    const sideMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.52,
      metalness: 0.14,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.62,
      metalness: 0.04,
    });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(DECK_W, DECK_H, DECK_D), [
      sideMat,
      sideMat,
      topMat,
      sideMat,
      sideMat,
      sideMat,
    ]);
    deck.position.set(0, DECK_H / 2, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    this.stage.scene.add(deck);

    // Rubber feet
    const footGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.04, 16);
    const footMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const foot = new THREE.Mesh(footGeo, footMat);
        foot.position.set(sx * (DECK_W / 2 - 0.35), 0.02, sz * (DECK_D / 2 - 0.35));
        this.stage.scene.add(foot);
      }
    }

    // Front dark anodized base nameplate (ONLY title, strict 1:1 aspect ratio, offset off deck face)
    const npW = 2.7;
    const npH = 0.2;
    const npTex = createBaseNameplateTexture(npW, npH, this.anisotropy);
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: npTex,
        roughness: 0.38,
        metalness: 0.28,
      })
    );
    nameplate.position.set(0, DECK_H * 0.5, DECK_D / 2 + 0.009);
    this.stage.scene.add(nameplate);
  }

  private createBindingPost(
    localPos: THREE.Vector3,
    capColor: string,
    parent: THREE.Object3D
  ): void {
    const g = new THREE.Group();
    g.position.copy(localPos);

    const brass = new THREE.MeshStandardMaterial({
      color: '#d4a34a',
      roughness: 0.28,
      metalness: 0.85,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: capColor,
      roughness: 0.35,
      metalness: 0.08,
    });

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.092, 0.07, 16), brass);
    collar.position.y = -0.05;
    g.add(collar);

    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.11, 16), capMat);
    nut.position.y = 0.03;
    nut.castShadow = true;
    g.add(nut);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 12), brass);
    tip.position.y = 0.095;
    g.add(tip);

    parent.add(g);
  }

  private buildBatteryPack(): void {
    const group = new THREE.Group();
    const def = DEFAULT_POS.battery;
    group.position.set(def.x, 0, def.z);

    const w = 1.44;
    const h = 0.74;
    const d = 0.94;

    const body = new THREE.Mesh(
      new RoundedBoxGeometry(w, h, d, 3, 0.035),
      new THREE.MeshStandardMaterial({
        color: '#283345',
        roughness: 0.42,
        metalness: 0.22,
      })
    );
    body.position.set(0, DECK_Y + h / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const topCap = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.04, 0.05, d + 0.04),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.5 })
    );
    topCap.position.set(0, DECK_Y + h + 0.02, 0);
    topCap.castShadow = true;
    group.add(topCap);

    const pW = w * 0.88;
    const pH = h * 0.62;
    const frontPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(pW, pH),
      new THREE.MeshStandardMaterial({
        map: createBatteryPanelTexture(pW, pH, this.anisotropy),
        roughness: 0.4,
        metalness: 0.15,
      })
    );
    frontPanel.position.set(0, DECK_Y + h * 0.5, d / 2 + 0.008);
    group.add(frontPanel);

    this.createBindingPost(LOCAL_TERMINALS.batNeg, '#1e293b', group);
    this.createBindingPost(LOCAL_TERMINALS.batPos, '#dc2626', group);

    this.stage.scene.add(group);
    this.instruments.battery = {
      id: 'battery',
      group,
      defaultPos: def,
      halfW: w / 2,
      halfD: d / 2,
      hitTargets: [body, topCap, frontPanel],
    };
  }

  private buildAnalogMeter(kind: 'ammeter' | 'voltmeter'): void {
    const group = new THREE.Group();
    const def = DEFAULT_POS[kind];
    group.position.set(def.x, 0, def.z);

    const w = 1.48;
    const d = 1.04;
    const hBack = 1.08;
    const hFront = 0.36;

    const shape = new THREE.Shape();
    shape.moveTo(-d / 2, 0);
    shape.lineTo(d / 2, 0);
    shape.lineTo(d / 2, hFront);
    shape.lineTo(d / 2 - 0.14, hFront);
    shape.lineTo(-d / 2 + 0.16, hBack);
    shape.lineTo(-d / 2, hBack);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: w,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.018,
      bevelThickness: 0.018,
    });
    extrudeGeo.rotateY(-Math.PI / 2);
    extrudeGeo.translate(w / 2, 0, 0);

    const housing = new THREE.Mesh(
      extrudeGeo,
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.44,
        metalness: 0.18,
      })
    );
    housing.position.set(0, DECK_Y, 0);
    housing.castShadow = true;
    housing.receiveShadow = true;
    group.add(housing);

    const zTop = -d / 2 + 0.16;
    const zBot = d / 2 - 0.14;
    const dz = zBot - zTop;
    const dy = hBack - hFront;
    const slopeLen = Math.hypot(dz, dy);
    const tiltAngle = Math.atan2(dz, dy);

    const dialW = w * 0.88;
    const dialH = slopeLen * 0.86;
    this.meterDialW = dialW;
    this.meterDialH = dialH;

    const dialCenterY = DECK_Y + (hBack + hFront) * 0.5 + 0.016;
    const dialCenterZ = (zTop + zBot) * 0.5 + 0.016;

    const dialGroup = new THREE.Group();
    dialGroup.position.set(0, dialCenterY, dialCenterZ);
    dialGroup.rotation.x = -tiltAngle;

    const initialMax = kind === 'ammeter' ? 6 : 6;
    const dialTex = this.getDialTexture(kind, initialMax, dialW, dialH);
    const dialMat = new THREE.MeshStandardMaterial({
      map: dialTex,
      roughness: 0.35,
      metalness: 0.02,
    });

    const dialMesh = new THREE.Mesh(new THREE.PlaneGeometry(dialW, dialH), dialMat);
    dialGroup.add(dialMesh);

    // 3D Pointer Needle
    const pivot = new THREE.Group();
    pivot.position.set(0, -dialH * 0.36, 0.014);

    const needleLen = Math.min(dialW * 0.42, dialH * 0.72);
    const needleMat = new THREE.MeshStandardMaterial({
      color: kind === 'ammeter' ? '#dc2626' : '#1d4ed8',
      roughness: 0.3,
      metalness: 0.2,
    });
    const needleBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, needleLen, 0.008),
      needleMat
    );
    needleBlade.position.y = needleLen * 0.5;
    pivot.add(needleBlade);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.054, 0.022, 16),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3, metalness: 0.6 })
    );
    hub.rotation.x = Math.PI / 2;
    pivot.add(hub);

    dialGroup.add(pivot);

    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(dialW + 0.04, dialH + 0.04),
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.14,
        roughness: 0.08,
        metalness: 0.0,
        reflectivity: 0.7,
      })
    );
    glass.position.z = 0.032;
    dialGroup.add(glass);

    group.add(dialGroup);

    if (kind === 'ammeter') {
      this.ammeterDialMat = dialMat;
      this.ammeterNeedlePivot = pivot;
      this.ammeterRangeRendered = initialMax;
      this.createBindingPost(LOCAL_TERMINALS.amPos, '#dc2626', group);
      this.createBindingPost(LOCAL_TERMINALS.amNeg, '#1e293b', group);
    } else {
      this.voltmeterDialMat = dialMat;
      this.voltmeterNeedlePivot = pivot;
      this.voltmeterRangeRendered = initialMax;
      this.createBindingPost(LOCAL_TERMINALS.vmNeg, '#1e293b', group);
      this.createBindingPost(LOCAL_TERMINALS.vmPos, '#2563eb', group);
    }

    this.stage.scene.add(group);
    this.instruments[kind] = {
      id: kind,
      group,
      defaultPos: def,
      halfW: w / 2,
      halfD: d / 2,
      hitTargets: [housing, dialMesh, glass],
    };
  }

  private getDialTexture(
    kind: 'ammeter' | 'voltmeter',
    maxVal: number,
    dialW: number,
    dialH: number
  ): THREE.CanvasTexture {
    const key = `${kind}:${maxVal}`;
    const cached = this.dialTextureCache.get(key);
    if (cached) return cached;
    const tex =
      kind === 'ammeter'
        ? createBidirectionalAmmeterDialTexture(maxVal, dialW, dialH, this.anisotropy)
        : createVoltmeterDialTexture(maxVal, dialW, dialH, this.anisotropy);
    this.dialTextureCache.set(key, tex);
    return tex;
  }

  private buildResistor(): void {
    const g = new THREE.Group();
    const def = DEFAULT_POS.resistor;
    g.position.set(def.x, 0, def.z);

    const base = new THREE.Mesh(
      new RoundedBoxGeometry(1.66, 0.12, 0.8, 3, 0.02),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.15 })
    );
    base.position.set(0, DECK_Y + 0.06, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.165, 0.82, 24),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.05 })
    );
    body.rotation.z = Math.PI / 2;
    body.position.set(0, DECK_Y + 0.34, 0);
    body.castShadow = true;
    g.add(body);

    const bandColors = ['#b45309', '#0f172a', '#dc2626', '#d97706'];
    bandColors.forEach((col, idx) => {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.17, 0.055, 24),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.4, metalness: 0.15 })
      );
      band.rotation.z = Math.PI / 2;
      band.position.set(-0.24 + idx * 0.155, DECK_Y + 0.34, 0);
      g.add(band);
    });

    const metalMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.25,
      metalness: 0.85,
    });
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.09, 20), metalMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(sx * 0.42, DECK_Y + 0.34, 0);
      g.add(cap);

      const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.22, 12), metalMat);
      lead.rotation.z = Math.PI / 2;
      lead.position.set(sx * 0.54, DECK_Y + 0.34, 0);
      g.add(lead);
    }

    const plW = 0.96;
    const plH = 0.22;
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plW, plH),
      new THREE.MeshStandardMaterial({
        map: createSilkscreenLabelTexture('限流电阻 R', plW, plH, '#b45309', this.anisotropy),
        roughness: 0.5,
      })
    );
    plaque.rotation.x = -Math.PI / 2;
    plaque.position.set(0, DECK_Y + 0.006, 0.58);
    g.add(plaque);

    this.createBindingPost(LOCAL_TERMINALS.resLeft, '#d97706', g);
    this.createBindingPost(LOCAL_TERMINALS.resRight, '#dc2626', g);

    this.stage.scene.add(g);
    this.instruments.resistor = {
      id: 'resistor',
      group: g,
      defaultPos: def,
      halfW: 0.84,
      halfD: 0.55,
      hitTargets: [base, body, plaque],
    };
  }

  private buildSpdtSwitch(): void {
    const g = new THREE.Group();
    const def = DEFAULT_POS.switch;
    g.position.set(def.x, 0, def.z);

    const base = new THREE.Mesh(
      new RoundedBoxGeometry(1.52, 0.14, 1.06, 3, 0.03),
      new THREE.MeshStandardMaterial({
        color: '#3f4756',
        roughness: 0.52,
        metalness: 0.15,
      })
    );
    base.position.set(0, DECK_Y + 0.07, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d9a441',
      roughness: 0.24,
      metalness: 0.86,
    });

    // Three binding posts: 1 (charge, red), 2 (discharge, slate), Com (brass)
    this.createBindingPost(LOCAL_TERMINALS.sw1, '#dc2626', g);
    this.createBindingPost(LOCAL_TERMINALS.sw2, '#1e293b', g);
    this.createBindingPost(LOCAL_TERMINALS.swCom, '#d9a441', g);

    // Contact jaw clips at 1 (back-left) and 2 (front-left)
    for (const cz of [-0.3, 0.3]) {
      for (const dz of [-0.045, 0.045]) {
        const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.03), brassMat);
        jaw.position.set(-0.26, DECK_Y + 0.24, cz + dz);
        jaw.castShadow = true;
        g.add(jaw);
      }
    }

    // Contact silkscreen markers on top of switch base (non-coplanar +0.004 above base top)
    const c1Plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.16),
      new THREE.MeshStandardMaterial({
        map: createSilkscreenLabelTexture('1 充', 0.32, 0.16, '#dc2626', this.anisotropy),
        roughness: 0.5,
      })
    );
    c1Plate.rotation.x = -Math.PI / 2;
    c1Plate.position.set(0.06, DECK_Y + 0.145, -0.32);
    g.add(c1Plate);

    const c2Plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.16),
      new THREE.MeshStandardMaterial({
        map: createSilkscreenLabelTexture('2 放', 0.32, 0.16, '#be123c', this.anisotropy),
        roughness: 0.5,
      })
    );
    c2Plate.rotation.x = -Math.PI / 2;
    c2Plate.position.set(0.06, DECK_Y + 0.145, 0.32);
    g.add(c2Plate);

    // Hinge bracket at Com (right)
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.18), brassMat);
    hinge.position.set(0.36, DECK_Y + 0.24, 0);
    hinge.castShadow = true;
    g.add(hinge);

    // Pivoting SPDT brass knife blade + bakelite insulated handle
    this.switchYawPivot.position.set(0.36, DECK_Y + 0.27, 0);
    this.switchYawPivot.add(this.switchPitchPivot);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.075, 0.042), brassMat);
    blade.position.set(-0.38, 0, 0);
    blade.castShadow = true;

    this.switchHandleMat = new THREE.MeshStandardMaterial({
      color: '#9f1d2c',
      roughness: 0.3,
      metalness: 0.08,
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0,
    });

    const handleNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.042, 0.12, 14),
      brassMat
    );
    handleNeck.rotation.z = Math.PI / 2;
    handleNeck.position.set(-0.82, 0, 0);

    const handleGrip = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.078, 0.22, 10, 18),
      this.switchHandleMat
    );
    handleGrip.rotation.z = Math.PI / 2;
    handleGrip.position.set(-1.02, 0, 0);
    handleGrip.castShadow = true;

    this.switchPitchPivot.add(blade, handleNeck, handleGrip);
    g.add(this.switchYawPivot);

    // Front silkscreen plaque
    const plW = 1.18;
    const plH = 0.22;
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plW, plH),
      new THREE.MeshStandardMaterial({
        map: createSilkscreenLabelTexture('双掷开关 S', plW, plH, '#9f1d2c', this.anisotropy),
        roughness: 0.5,
      })
    );
    plaque.rotation.x = -Math.PI / 2;
    plaque.position.set(0, DECK_Y + 0.006, 0.72);
    g.add(plaque);

    // Generous invisible hitbox for easy clicking/dragging
    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 1.0, 1.3),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.set(-0.15, DECK_Y + 0.5, 0);
    g.add(hitbox);

    this.stage.scene.add(g);
    this.instruments.switch = {
      id: 'switch',
      group: g,
      defaultPos: def,
      halfW: 0.82,
      halfD: 0.62,
      hitTargets: [hitbox, base, blade, handleGrip, plaque],
    };
  }

  private buildCapacitor(): void {
    const g = new THREE.Group();
    const def = DEFAULT_POS.capacitor;
    g.position.set(def.x, 0, def.z);

    // Insulated pedestal base
    const base = new THREE.Mesh(
      new RoundedBoxGeometry(1.74, 0.14, 1.14, 3, 0.03),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.2 })
    );
    base.position.set(0, DECK_Y + 0.07, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Binding posts (+ red left, - black right)
    this.createBindingPost(LOCAL_TERMINALS.capPos, '#dc2626', g);
    this.createBindingPost(LOCAL_TERMINALS.capNeg, '#1e293b', g);

    // Horizontal brass conductor leads into the two parallel plates
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d9a441',
      roughness: 0.26,
      metalness: 0.86,
    });
    for (const sx of [-1, 1]) {
      const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 12), brassMat);
      lead.rotation.z = Math.PI / 2;
      lead.position.set(sx * 0.5, DECK_Y + 0.26, 0);
      g.add(lead);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 12), brassMat);
      post.position.set(sx * 0.34, DECK_Y + 0.42, 0);
      g.add(post);
    }

    // Parallel metal plates inside transparent housing
    const plateH = 0.86;
    const plateD = 0.72;
    const plateY = DECK_Y + 0.74;

    this.posPlateMat = new THREE.MeshStandardMaterial({
      color: '#e2a898',
      roughness: 0.26,
      metalness: 0.72,
      emissive: new THREE.Color('#ef4444'),
      emissiveIntensity: 0,
    });
    this.negPlateMat = new THREE.MeshStandardMaterial({
      color: '#9fb8d8',
      roughness: 0.26,
      metalness: 0.72,
      emissive: new THREE.Color('#2563eb'),
      emissiveIntensity: 0,
    });

    const posPlate = new THREE.Mesh(
      new RoundedBoxGeometry(0.065, plateH, plateD, 2, 0.012),
      this.posPlateMat
    );
    posPlate.position.set(-0.34, plateY, 0);
    posPlate.castShadow = true;
    g.add(posPlate);

    const negPlate = new THREE.Mesh(
      new RoundedBoxGeometry(0.065, plateH, plateD, 2, 0.012),
      this.negPlateMat
    );
    negPlate.position.set(0.34, plateY, 0);
    negPlate.castShadow = true;
    g.add(negPlate);

    // Dynamic + and - charge badges on plate faces (2 x 3 grid per plate)
    const plusTex = createChargeBadgeTexture('+', this.anisotropy);
    const minusTex = createChargeBadgeTexture('−', this.anisotropy);
    const badgeYs = [plateY + 0.26, plateY, plateY - 0.26];
    const badgeZs = [-0.17, 0.17];

    for (const by of badgeYs) {
      for (const bz of badgeZs) {
        const pSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: plusTex,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          })
        );
        pSprite.position.set(-0.4, by, bz);
        pSprite.scale.set(0.16, 0.16, 1);
        g.add(pSprite);
        this.posChargeBadges.push(pSprite);

        const nSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: minusTex,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          })
        );
        nSprite.position.set(0.4, by, bz);
        nSprite.scale.set(0.16, 0.16, 1);
        g.add(nSprite);
        this.negChargeBadges.push(nSprite);
      }
    }

    // Parallel blue electric field lines (+ plate -> - plate)
    for (const fy of badgeYs) {
      for (const fz of badgeZs) {
        const mat = new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.9,
          transparent: true,
          opacity: 0,
          roughness: 0.2,
          depthWrite: false,
        });
        this.fieldLineMats.push(mat);

        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 10), mat);
        shaft.rotation.z = -Math.PI / 2;
        shaft.position.set(-0.04, fy, fz);
        g.add(shaft);

        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.11, 12), mat);
        tip.rotation.z = -Math.PI / 2;
        tip.position.set(0.21, fy, fz);
        g.add(tip);
      }
    }

    // Clear transparent protective acrylic housing + slim aluminum frame rails
    const shellW = 1.12;
    const shellH = 1.1;
    const shellD = 0.94;
    const shellY = DECK_Y + 0.14 + shellH / 2;

    const glassShell = new THREE.Mesh(
      new THREE.BoxGeometry(shellW, shellH, shellD),
      new THREE.MeshPhysicalMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.18,
        roughness: 0.06,
        metalness: 0.0,
        reflectivity: 0.85,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    glassShell.position.set(0, shellY, 0);
    g.add(glassShell);

    // Slim corner frame pillars
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.3,
      metalness: 0.72,
    });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, shellH, 10),
          frameMat
        );
        pillar.position.set(sx * (shellW / 2), shellY, sz * (shellD / 2));
        g.add(pillar);
      }
    }

    // Top thin cap bezel
    const topBezel = new THREE.Mesh(
      new RoundedBoxGeometry(shellW + 0.06, 0.04, shellD + 0.06, 2, 0.01),
      new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.34,
        metalness: 0.55,
      })
    );
    topBezel.position.set(0, DECK_Y + 0.14 + shellH + 0.02, 0);
    g.add(topBezel);

    // Front silkscreen plaque
    const plW = 1.04;
    const plH = 0.22;
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plW, plH),
      new THREE.MeshStandardMaterial({
        map: createSilkscreenLabelTexture('电容器 C', plW, plH, '#0369a1', this.anisotropy),
        roughness: 0.5,
      })
    );
    plaque.rotation.x = -Math.PI / 2;
    plaque.position.set(0, DECK_Y + 0.006, 0.75);
    g.add(plaque);

    this.stage.scene.add(g);
    this.instruments.capacitor = {
      id: 'capacitor',
      group: g,
      defaultPos: def,
      halfW: 0.88,
      halfD: 0.66,
      hitTargets: [base, glassShell, topBezel, posPlate, negPlate, plaque],
    };
  }

  private updateWorldAnchors(): void {
    const bat = this.instruments.battery.group.position;
    const am = this.instruments.ammeter.group.position;
    const res = this.instruments.resistor.group.position;
    const sw = this.instruments.switch.group.position;
    const vm = this.instruments.voltmeter.group.position;
    const cap = this.instruments.capacitor.group.position;

    this.terminals.batNeg.set(
      bat.x + LOCAL_TERMINALS.batNeg.x,
      LOCAL_TERMINALS.batNeg.y,
      bat.z + LOCAL_TERMINALS.batNeg.z
    );
    this.terminals.batPos.set(
      bat.x + LOCAL_TERMINALS.batPos.x,
      LOCAL_TERMINALS.batPos.y,
      bat.z + LOCAL_TERMINALS.batPos.z
    );
    this.terminals.amPos.set(
      am.x + LOCAL_TERMINALS.amPos.x,
      LOCAL_TERMINALS.amPos.y,
      am.z + LOCAL_TERMINALS.amPos.z
    );
    this.terminals.amNeg.set(
      am.x + LOCAL_TERMINALS.amNeg.x,
      LOCAL_TERMINALS.amNeg.y,
      am.z + LOCAL_TERMINALS.amNeg.z
    );
    this.terminals.resLeft.set(
      res.x + LOCAL_TERMINALS.resLeft.x,
      LOCAL_TERMINALS.resLeft.y,
      res.z + LOCAL_TERMINALS.resLeft.z
    );
    this.terminals.resRight.set(
      res.x + LOCAL_TERMINALS.resRight.x,
      LOCAL_TERMINALS.resRight.y,
      res.z + LOCAL_TERMINALS.resRight.z
    );
    this.terminals.sw1.set(
      sw.x + LOCAL_TERMINALS.sw1.x,
      LOCAL_TERMINALS.sw1.y,
      sw.z + LOCAL_TERMINALS.sw1.z
    );
    this.terminals.sw2.set(
      sw.x + LOCAL_TERMINALS.sw2.x,
      LOCAL_TERMINALS.sw2.y,
      sw.z + LOCAL_TERMINALS.sw2.z
    );
    this.terminals.swCom.set(
      sw.x + LOCAL_TERMINALS.swCom.x,
      LOCAL_TERMINALS.swCom.y,
      sw.z + LOCAL_TERMINALS.swCom.z
    );
    this.terminals.vmNeg.set(
      vm.x + LOCAL_TERMINALS.vmNeg.x,
      LOCAL_TERMINALS.vmNeg.y,
      vm.z + LOCAL_TERMINALS.vmNeg.z
    );
    this.terminals.vmPos.set(
      vm.x + LOCAL_TERMINALS.vmPos.x,
      LOCAL_TERMINALS.vmPos.y,
      vm.z + LOCAL_TERMINALS.vmPos.z
    );
    this.terminals.capPos.set(
      cap.x + LOCAL_TERMINALS.capPos.x,
      LOCAL_TERMINALS.capPos.y,
      cap.z + LOCAL_TERMINALS.capPos.z
    );
    this.terminals.capNeg.set(
      cap.x + LOCAL_TERMINALS.capNeg.x,
      LOCAL_TERMINALS.capNeg.y,
      cap.z + LOCAL_TERMINALS.capNeg.z
    );

    // Offset floating label anchors cleanly so labels never overlap in default front view
    this.labelAnchors.switch.set(sw.x - 0.1, DECK_Y + 0.88, sw.z + 0.15);
    this.labelAnchors.ammeter.set(am.x, DECK_Y + 1.38, am.z - 0.15);
    this.labelAnchors.resistor.set(res.x, DECK_Y + 0.82, res.z - 0.1);
    this.labelAnchors.voltmeter.set(vm.x, DECK_Y + 1.38, vm.z - 0.15);
    this.labelAnchors.capacitor.set(cap.x, DECK_Y + 1.54, cap.z - 0.08);
  }

  private clearWires(): void {
    for (const ws of this.wireStreams) {
      ws.mesh.geometry.dispose();
      (ws.mesh.material as THREE.Material).dispose();
      this.wiresGroup.remove(ws.mesh);
      for (const b of ws.beads) {
        this.wiresGroup.remove(b);
      }
    }
    this.wireStreams = [];
  }

  private addWireStream(
    points: THREE.Vector3[],
    colorHex: string,
    role: WireFlowRole
  ): void {
    const curve = createOrthogonalRoundedCurve(points, 0.14);
    if (!curve) return;

    const len = curve.getLength();
    if (len < 0.02) return;

    const segs = Math.max(20, Math.round(len * 18));
    const tubeGeo = new THREE.TubeGeometry(curve, segs, WIRE_RADIUS, 10, false);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.42,
      metalness: 0.18,
    });
    const mesh = new THREE.Mesh(tubeGeo, tubeMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.wiresGroup.add(mesh);

    const beads: THREE.Mesh[] = [];
    const beadPhases: number[] = [];
    if (role !== 'sense') {
      const count = Math.max(2, Math.min(12, Math.round(len * 1.45)));
      for (let i = 0; i < count; i++) {
        const b = new THREE.Mesh(this.beadGeo, this.chargeBeadMat);
        b.visible = false;
        this.wiresGroup.add(b);
        beads.push(b);
        beadPhases.push(i / count);
      }
    }

    this.wireStreams.push({ mesh, curve, beads, beadPhases, role });
  }

  /**
   * Builds strictly planar, zero-crossing orthogonal rounded-corner wiring
   * dynamically anchored to live instrument terminal coordinates.
   */
  private rebuildWires(): void {
    this.clearWires();
    const T = this.terminals;

    // Shared planar routing corridors computed from live instrument positions
    const leftOuterX = Math.min(-4.58, T.batNeg.x - 0.65);
    const rightOuterX = Math.max(4.48, Math.max(T.resRight.x, T.capNeg.x) + 0.55);
    const bottomRailZ = Math.max(2.32, Math.max(T.sw2.z, T.vmNeg.z, T.capNeg.z) + 0.55);
    const upperLaneZ = Math.max(T.amPos.z + 0.35, -0.58);
    const midLaneZ = Math.max(upperLaneZ + 0.38, -0.14);

    // 1. batPos -> sw1 (red, charging branch only)
    const chargeMidZ = (T.batPos.z + T.sw1.z) * 0.5;
    this.addWireStream(
      [
        T.batPos,
        new THREE.Vector3(T.batPos.x, LANE_Y, T.batPos.z + 0.16),
        new THREE.Vector3(T.batPos.x, LANE_Y, chargeMidZ),
        new THREE.Vector3(T.sw1.x, LANE_Y, chargeMidZ),
        new THREE.Vector3(T.sw1.x, LANE_Y, T.sw1.z - 0.12),
        T.sw1,
      ],
      '#dc2626',
      'chargeOnly'
    );

    // 2. swCom -> amPos (amber, common bidirectional branch)
    const swToAmX = (T.swCom.x + T.amPos.x) * 0.5;
    this.addWireStream(
      [
        T.swCom,
        new THREE.Vector3(T.swCom.x + 0.16, LANE_Y, T.swCom.z),
        new THREE.Vector3(swToAmX, LANE_Y, T.swCom.z),
        new THREE.Vector3(swToAmX, LANE_Y, upperLaneZ),
        new THREE.Vector3(T.amPos.x, LANE_Y, upperLaneZ),
        T.amPos,
      ],
      '#d97706',
      'bidirectional'
    );

    // 3. amNeg -> resLeft (amber, common bidirectional branch)
    const amToResX = (T.amNeg.x + T.resLeft.x) * 0.5;
    this.addWireStream(
      [
        T.amNeg,
        new THREE.Vector3(T.amNeg.x, LANE_Y, upperLaneZ),
        new THREE.Vector3(amToResX, LANE_Y, upperLaneZ),
        new THREE.Vector3(amToResX, LANE_Y, T.resLeft.z),
        T.resLeft,
      ],
      '#d97706',
      'bidirectional'
    );

    // 4. resRight -> capPos (amber, common bidirectional branch routed above C)
    this.addWireStream(
      [
        T.resRight,
        new THREE.Vector3(rightOuterX, LANE_Y, T.resRight.z),
        new THREE.Vector3(rightOuterX, LANE_Y, midLaneZ),
        new THREE.Vector3(T.capPos.x, LANE_Y, midLaneZ),
        T.capPos,
      ],
      '#d97706',
      'bidirectional'
    );

    // 5. vmPos -> capPos (blue, voltmeter parallel sense lead — enters capPos from west)
    const vmToCapX = Math.min(T.capPos.x - 0.36, Math.max(T.vmPos.x + 0.35, (T.vmPos.x + T.capPos.x) * 0.5));
    this.addWireStream(
      [
        T.vmPos,
        new THREE.Vector3(T.vmPos.x, SENSE_LANE_Y, T.vmPos.z + 0.14),
        new THREE.Vector3(vmToCapX, SENSE_LANE_Y, T.vmPos.z + 0.14),
        new THREE.Vector3(vmToCapX, SENSE_LANE_Y, T.capPos.z),
        T.capPos,
      ],
      '#2563eb',
      'sense'
    );

    // 6. Ground junction at sw2 X on bottom rail
    const jSw2 = new THREE.Vector3(T.sw2.x, LANE_Y, bottomRailZ);
    const jVmNeg = new THREE.Vector3(T.vmNeg.x, LANE_Y, bottomRailZ);

    // 6a. capNeg -> jSw2 along bottom ground rail (bidirectional: left on charge, right on discharge)
    this.addWireStream(
      [
        T.capNeg,
        new THREE.Vector3(rightOuterX, LANE_Y, T.capNeg.z),
        new THREE.Vector3(rightOuterX, LANE_Y, bottomRailZ),
        jSw2,
      ],
      '#334155',
      'bidirectional'
    );

    // 6b. jSw2 -> batNeg along outer left bus (chargeOnly: flows back into battery -)
    this.addWireStream(
      [
        jSw2,
        new THREE.Vector3(leftOuterX, LANE_Y, bottomRailZ),
        new THREE.Vector3(leftOuterX, LANE_Y, T.batNeg.z),
        T.batNeg,
      ],
      '#334155',
      'chargeOnly'
    );

    // 6c. sw2 -> jSw2 (dischargeOnly: flows from sw2 down to bottom rail during discharge)
    this.addWireStream(
      [
        T.sw2,
        new THREE.Vector3(T.sw2.x, LANE_Y, T.sw2.z + 0.14),
        jSw2,
      ],
      '#475569',
      'dischargeOnly'
    );

    // 6d. vmNeg -> jVmNeg (blue sense lead down to bottom ground rail)
    this.addWireStream(
      [
        T.vmNeg,
        new THREE.Vector3(T.vmNeg.x, SENSE_LANE_Y, T.vmNeg.z + 0.14),
        jVmNeg,
      ],
      '#2563eb',
      'sense'
    );
  }

  private syncVisuals(dt: number, immediate: boolean): void {
    const telemetry = this.sim.getTelemetry(this.config);

    // 1. Animate SPDT knife switch blade smoothly
    const targetYaw =
      this.config.switchPos === 'charge'
        ? -0.36
        : this.config.switchPos === 'discharge'
          ? 0.36
          : 0;
    const targetPitch = this.config.switchPos === 'off' ? -0.58 : 0;

    if (immediate) {
      this.currentBladeYaw = targetYaw;
      this.currentBladePitch = targetPitch;
    } else {
      const k = 1 - Math.exp(-16 * dt);
      this.currentBladeYaw += (targetYaw - this.currentBladeYaw) * k;
      this.currentBladePitch += (targetPitch - this.currentBladePitch) * k;
    }
    this.switchYawPivot.rotation.y = this.currentBladeYaw;
    this.switchPitchPivot.rotation.z = this.currentBladePitch;

    // 2. Auto-scale meter dial textures when range changes
    if (this.ammeterRangeRendered !== telemetry.ammeterMaxMa) {
      this.ammeterRangeRendered = telemetry.ammeterMaxMa;
      this.ammeterDialMat.map = this.getDialTexture(
        'ammeter',
        telemetry.ammeterMaxMa,
        this.meterDialW,
        this.meterDialH
      );
      this.ammeterDialMat.needsUpdate = true;
    }
    if (this.voltmeterRangeRendered !== telemetry.voltmeterMaxV) {
      this.voltmeterRangeRendered = telemetry.voltmeterMaxV;
      this.voltmeterDialMat.map = this.getDialTexture(
        'voltmeter',
        telemetry.voltmeterMaxV,
        this.meterDialW,
        this.meterDialH
      );
      this.voltmeterDialMat.needsUpdate = true;
    }

    // 3. Animate bidirectional ammeter needle (-1..+1 -> +52deg..-52deg) & voltmeter needle (0..1)
    const amTarget = Math.max(-1, Math.min(1, telemetry.iMa / telemetry.ammeterMaxMa));
    const vmTarget = Math.max(0, Math.min(1, telemetry.uC / telemetry.voltmeterMaxV));
    if (immediate) {
      this.ammeterFracCurrent = amTarget;
      this.voltmeterFracCurrent = vmTarget;
    } else {
      const kNeedle = 1 - Math.exp(-14 * dt);
      this.ammeterFracCurrent += (amTarget - this.ammeterFracCurrent) * kNeedle;
      this.voltmeterFracCurrent += (vmTarget - this.voltmeterFracCurrent) * kNeedle;
    }
    const maxSweepRad = (52 * Math.PI) / 180;
    this.ammeterNeedlePivot.rotation.z = -this.ammeterFracCurrent * maxSweepRad;
    this.voltmeterNeedlePivot.rotation.z = (1 - 2 * this.voltmeterFracCurrent) * maxSweepRad;

    // 4. Update hero parallel-plate capacitor charge badges & electric field lines
    const normQ =
      telemetry.qMaxMc > 1e-4 ? Math.max(0, Math.min(1, telemetry.qMc / telemetry.qMaxMc)) : 0;

    this.posPlateMat.emissiveIntensity = normQ * 0.32;
    this.negPlateMat.emissiveIntensity = normQ * 0.32;

    const totalBadges = this.posChargeBadges.length;
    for (let i = 0; i < totalBadges; i++) {
      const threshold = i / totalBadges;
      const localAlpha = Math.max(0, Math.min(1, (normQ - threshold * 0.78) / 0.28));
      const scale = 0.08 + localAlpha * 0.095;

      const pSp = this.posChargeBadges[i];
      (pSp.material as THREE.SpriteMaterial).opacity = localAlpha;
      pSp.scale.set(scale, scale, 1);

      const nSp = this.negChargeBadges[i];
      (nSp.material as THREE.SpriteMaterial).opacity = localAlpha;
      nSp.scale.set(scale, scale, 1);
    }

    for (const mat of this.fieldLineMats) {
      mat.opacity = normQ * 0.85;
      mat.emissiveIntensity = 0.4 + normQ * 1.1;
    }

    // 5. Update animated current flow particles along active wires
    const absI = Math.abs(telemetry.iMa);
    const normI = telemetry.iMaxMa > 1e-4 ? Math.min(1.2, absI / telemetry.iMaxMa) : 0;
    const isCharging = telemetry.iMa > 0.03;
    const isDischarging = telemetry.iMa < -0.03;
    const speedFactor = (0.14 + normI * 0.62) * Math.max(0.25, this.config.speed);

    for (const ws of this.wireStreams) {
      if (ws.role === 'sense') continue;

      let dir = 0;
      if (isCharging && (ws.role === 'chargeOnly' || ws.role === 'bidirectional')) {
        dir = 1;
      } else if (isDischarging && ws.role === 'bidirectional') {
        dir = -1;
      } else if (isDischarging && ws.role === 'dischargeOnly') {
        dir = 1;
      }

      const show = this.config.showCurrentBeads && dir !== 0;
      const activeMat = isDischarging ? this.dischargeBeadMat : this.chargeBeadMat;

      for (let i = 0; i < ws.beads.length; i++) {
        const b = ws.beads[i];
        b.visible = show;
        if (!show) continue;
        b.material = activeMat;
        if (this.playing && dt > 0) {
          ws.beadPhases[i] = (ws.beadPhases[i] + dir * speedFactor * dt + 10) % 1;
        }
        const pt = ws.curve.getPointAt(ws.beadPhases[i]);
        b.position.copy(pt);
      }
    }
  }

  private emitLabels(): void {
    const cam = this.stage.camera;

    this.callbacks.onLabels({
      switchLabel: projectWorldToScreen(this.labelAnchors.switch, cam, this.container),
      ammeterLabel: projectWorldToScreen(this.labelAnchors.ammeter, cam, this.container),
      voltmeterLabel: projectWorldToScreen(this.labelAnchors.voltmeter, cam, this.container),
      capacitorLabel: projectWorldToScreen(this.labelAnchors.capacitor, cam, this.container),
      resistorLabel: projectWorldToScreen(this.labelAnchors.resistor, cam, this.container),
    });
  }

  private animate = (ts: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const rawDt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    if (this.playing && rawDt > 0) {
      this.sim.step(rawDt * this.config.speed, this.config);
    }

    this.syncVisuals(rawDt, false);
    this.cameraRig.update(rawDt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();

    if (ts - this.lastUiEmitTs >= 45) {
      this.lastUiEmitTs = ts;
      this.callbacks.onTelemetry(this.sim.getTelemetry(this.config));
    }
  };

  // --- Pointer Interaction: Click SPDT switch to toggle 1 <-> 2, Drag any of the 6 instruments ---

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTestInstrument(e: PointerEvent): InstrumentId | null {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    const allTargets: THREE.Object3D[] = [];
    const targetToId = new Map<THREE.Object3D, InstrumentId>();
    for (const id of Object.keys(this.instruments) as InstrumentId[]) {
      for (const obj of this.instruments[id].hitTargets) {
        allTargets.push(obj);
        targetToId.set(obj, id);
      }
    }

    const hits = this.raycaster.intersectObjects(allTargets, false);
    if (hits.length === 0) return null;
    return targetToId.get(hits[0].object) ?? null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.dragMoved = false;

    const hitId = this.hitTestInstrument(e);
    if (!hitId) return;

    if (this.raycaster.ray.intersectPlane(this.deckDragPlane, this.dragHitPoint)) {
      const rig = this.instruments[hitId];
      this.draggingInstrument = hitId;
      this.dragOffsetX = rig.group.position.x - this.dragHitPoint.x;
      this.dragOffsetZ = rig.group.position.z - this.dragHitPoint.z;
      this.cameraRig.controls.enabled = false;
      this.stage.renderer.domElement.style.cursor = 'grabbing';
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.draggingInstrument) {
      const dist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (dist > 5) {
        this.dragMoved = true;
      }

      this.updatePointerNDC(e);
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.deckDragPlane, this.dragHitPoint)) {
        const rig = this.instruments[this.draggingInstrument];
        const minX = -DECK_W / 2 + rig.halfW + DECK_DRAG_MARGIN;
        const maxX = DECK_W / 2 - rig.halfW - DECK_DRAG_MARGIN;
        const minZ = -DECK_D / 2 + rig.halfD + DECK_DRAG_MARGIN;
        const maxZ = DECK_D / 2 - rig.halfD - DECK_DRAG_MARGIN;

        let nx = Math.max(minX, Math.min(maxX, this.dragHitPoint.x + this.dragOffsetX));
        let nz = Math.max(minZ, Math.min(maxZ, this.dragHitPoint.z + this.dragOffsetZ));

        // Gentle separation from other instruments so boxes never overlap
        for (const otherId of Object.keys(this.instruments) as InstrumentId[]) {
          if (otherId === this.draggingInstrument) continue;
          const other = this.instruments[otherId];
          const dx = nx - other.group.position.x;
          const dz = nz - other.group.position.z;
          const minDx = rig.halfW + other.halfW + 0.14;
          const minDz = rig.halfD + other.halfD + 0.14;
          if (Math.abs(dx) < minDx && Math.abs(dz) < minDz) {
            const penX = minDx - Math.abs(dx);
            const penZ = minDz - Math.abs(dz);
            if (penX < penZ) {
              nx += dx >= 0 ? penX : -penX;
            } else {
              nz += dz >= 0 ? penZ : -penZ;
            }
          }
        }

        nx = Math.max(minX, Math.min(maxX, nx));
        nz = Math.max(minZ, Math.min(maxZ, nz));

        rig.group.position.x = nx;
        rig.group.position.z = nz;
        this.updateWorldAnchors();
        this.rebuildWires();
      }
      return;
    }

    const hitId = this.hitTestInstrument(e);
    this.hoveredInstrument = hitId;
    this.stage.renderer.domElement.style.cursor =
      hitId === 'switch' ? 'pointer' : hitId ? 'grab' : '';
    this.switchHandleMat.emissive.set(hitId === 'switch' ? '#ef4444' : '#000000');
    this.switchHandleMat.emissiveIntensity = hitId === 'switch' ? 0.35 : 0;
  };

  private handlePointerUp = (): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    const wasSwitchClick = this.draggingInstrument === 'switch' && !this.dragMoved;

    if (this.draggingInstrument) {
      this.draggingInstrument = null;
      this.cameraRig.controls.enabled = true;
      this.stage.renderer.domElement.style.cursor =
        this.hoveredInstrument === 'switch'
          ? 'pointer'
          : this.hoveredInstrument
            ? 'grab'
            : '';
    }

    if (wasSwitchClick) {
      const nextPos: SwitchPosition =
        this.config.switchPos === 'charge' ? 'discharge' : 'charge';
      this.config = { ...this.config, switchPos: nextPos };
      this.sim.setSwitchPos(nextPos, this.config);
      this.callbacks.onSwitchChange(nextPos);
      this.callbacks.onTelemetry(this.sim.getTelemetry(this.config));
    }
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  // --- Public Control API ---

  public updateConfig(next: CapacitorConfig): void {
    const switchChanged = next.switchPos !== this.config.switchPos;
    this.config = { ...next };
    if (switchChanged) {
      this.sim.setSwitchPos(next.switchPos, this.config);
    }
    this.callbacks.onTelemetry(this.sim.getTelemetry(this.config));
  }

  public setPlaying(isPlaying: boolean): void {
    this.playing = isPlaying;
  }

  public restartExperiment(nextConfig?: CapacitorConfig): void {
    if (nextConfig) {
      this.config = { ...nextConfig };
    }
    this.sim.reset(this.config);
    this.syncVisuals(0, true);
    this.callbacks.onTelemetry(this.sim.getTelemetry(this.config));
  }

  public clearWaveforms(): void {
    this.sim.clearWaveforms(this.config);
    this.callbacks.onTelemetry(this.sim.getTelemetry(this.config));
  }

  public resetInstrumentPositions(): void {
    for (const id of Object.keys(this.instruments) as InstrumentId[]) {
      const rig = this.instruments[id];
      rig.group.position.x = rig.defaultPos.x;
      rig.group.position.z = rig.defaultPos.z;
    }
    this.updateWorldAnchors();
    this.rebuildWires();
  }

  public setCameraPreset(presetId: CapacitorCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);

    this.clearWires();
    this.beadGeo.dispose();
    this.chargeBeadMat.dispose();
    this.dischargeBeadMat.dispose();
    for (const tex of this.dialTextureCache.values()) {
      tex.dispose();
    }
    this.dialTextureCache.clear();

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
