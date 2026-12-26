import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { solveCircuitMeasurement } from './physics';
import {
  createBaseNameplateTexture,
  createBatteryPanelTexture,
  createBreadboardDeckTexture,
  createMeterDialTexture,
  createSilkscreenLabelTexture,
} from './textures';
import {
  CIRCUIT_CAMERA_PRESETS,
  CircuitCameraPresetId,
  CircuitMeasurementConfig,
  CircuitMeasurementTelemetry,
} from './types';

export interface CircuitMeasurementLabels {
  batteryLabel: ProjectedPoint;
  ammeterLabel: ProjectedPoint;
  voltmeterLabel: ProjectedPoint;
  rxLabel: ProjectedPoint;
  wiperLabel: ProjectedPoint;
}

export interface CircuitMeasurementCallbacks {
  onTelemetry: (telemetry: CircuitMeasurementTelemetry) => void;
  onWiperChange: (wiperPos: number) => void;
  onLabels: (labels: CircuitMeasurementLabels) => void;
}

type InstrumentId = 'battery' | 'ammeter' | 'voltmeter' | 'rx' | 'rheostat';

interface InstrumentRig {
  id: InstrumentId;
  group: THREE.Group;
  defaultPos: { x: number; z: number };
  halfW: number;
  halfD: number;
  hitTargets: THREE.Object3D[];
}

interface WireStream {
  mesh: THREE.Mesh;
  curve: THREE.Curve<THREE.Vector3>;
  beads: THREE.Mesh[];
  beadPhases: number[];
  role: 'main' | 'ammeter' | 'voltmeter' | 'return';
  currentScale: number;
}

const DECK_W = 10.2;
const DECK_D = 5.8;
const DECK_H = 0.24;
const DECK_Y = DECK_H;
const DECK_DRAG_MARGIN = 0.22;

const BACK_ROW_Z = -1.55;
const FRONT_ROW_Z = 1.45;

const DEFAULT_INSTRUMENT_POS: Record<InstrumentId, { x: number; z: number }> = {
  battery: { x: -3.55, z: BACK_ROW_Z },
  ammeter: { x: -0.35, z: BACK_ROW_Z },
  voltmeter: { x: 2.85, z: BACK_ROW_Z },
  rheostat: { x: -1.75, z: FRONT_ROW_Z },
  rx: { x: 2.75, z: FRONT_ROW_Z },
};

const WIPER_LOCAL_X_MIN = -1.01;
const WIPER_LOCAL_X_MAX = 1.01;
const WIPER_Y = DECK_Y + 0.78;

const WIRE_RADIUS = 0.022;
const BEAD_RADIUS = 0.028;
const LANE_Y = DECK_Y + 0.08;
const V_LANE_Y = DECK_Y + 0.135;

const LOCAL_TERMINALS = {
  batNeg: new THREE.Vector3(-0.37, DECK_Y + 0.80, 0.25),
  batPos: new THREE.Vector3(0.37, DECK_Y + 0.80, 0.25),
  amPos: new THREE.Vector3(-0.41, DECK_Y + 0.38, 0.49),
  amNeg: new THREE.Vector3(0.41, DECK_Y + 0.38, 0.49),
  vmPos: new THREE.Vector3(-0.41, DECK_Y + 0.38, 0.49),
  vmNeg: new THREE.Vector3(0.41, DECK_Y + 0.38, 0.49),
  rxLeft: new THREE.Vector3(-0.65, DECK_Y + 0.24, 0),
  rxRight: new THREE.Vector3(0.65, DECK_Y + 0.24, 0),
  rhBottomLeft: new THREE.Vector3(-1.27, DECK_Y + 0.22, 0.33),
  rhBottomRight: new THREE.Vector3(1.27, DECK_Y + 0.22, 0.33),
  rhTopLeft: new THREE.Vector3(-1.27, DECK_Y + 0.84, 0),
  rhTopRight: new THREE.Vector3(1.27, DECK_Y + 0.84, 0),
};

/**
 * Builds a clean textbook-style orthogonal rounded-corner 3D curve path
 * with strict zero-length segment protection so TubeGeometry and getPointAt never produce NaN/undefined.
 */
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

    // If nearly collinear, skip corner fillet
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

export class CircuitMeasurementScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: CircuitMeasurementCallbacks;
  private anisotropy: number;

  private config: CircuitMeasurementConfig;
  private telemetry: CircuitMeasurementTelemetry;

  // Draggable instrument rigs
  private instruments = {} as Record<InstrumentId, InstrumentRig>;

  // Dynamic 3D references
  private ammeterNeedlePivot!: THREE.Group;
  private voltmeterNeedlePivot!: THREE.Group;
  private ammeterDialMat!: THREE.MeshStandardMaterial;
  private voltmeterDialMat!: THREE.MeshStandardMaterial;
  private meterDialW = 1.3;
  private meterDialH = 0.86;
  private ammeterRangeRendered = -1;
  private voltmeterRangeRendered = -1;
  private dialTextureCache = new Map<string, THREE.CanvasTexture>();

  private batteryPanelMat!: THREE.MeshStandardMaterial;
  private batteryTexRes!: THREE.CanvasTexture;
  private batteryTexEmf!: THREE.CanvasTexture;

  private rxGroup!: THREE.Group;
  private wiperGroup!: THREE.Group;
  private wiperGlowRing!: THREE.Mesh;
  private wiperHitTargets: THREE.Object3D[] = [];

  // Wires & animated current beads
  private wiresGroup = new THREE.Group();
  private wireStreams: WireStream[] = [];
  private wireSignature = '';
  private beadGeo = new THREE.SphereGeometry(BEAD_RADIUS, 12, 10);
  private mainBeadMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 0.72,
    roughness: 0.25,
    metalness: 0.1,
  });
  private voltBeadMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.78,
    roughness: 0.25,
    metalness: 0.1,
  });

  // Live world terminal coordinates (updated whenever any instrument moves)
  private terminals = {
    batNeg: new THREE.Vector3(),
    batPos: new THREE.Vector3(),
    amPos: new THREE.Vector3(),
    amNeg: new THREE.Vector3(),
    vmPos: new THREE.Vector3(),
    vmNeg: new THREE.Vector3(),
    rxLeft: new THREE.Vector3(),
    rxRight: new THREE.Vector3(),
    rhBottomLeft: new THREE.Vector3(),
    rhBottomRight: new THREE.Vector3(),
    rhTopLeft: new THREE.Vector3(),
    rhTopRight: new THREE.Vector3(),
  };

  // Smooth needle spring state
  private ammeterFracCurrent = 0;
  private voltmeterFracCurrent = 0;

  // 3D pointer interaction for rheostat wiper AND all 5 lab instruments
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private wiperDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WIPER_Y);
  private deckDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DECK_Y);
  private dragHitPoint = new THREE.Vector3();
  private isDraggingWiper = false;
  private isHoveringWiper = false;
  private draggingInstrument: InstrumentId | null = null;
  private hoveredInstrument: InstrumentId | null = null;
  private dragOffsetX = 0;
  private dragOffsetZ = 0;
  private pointerDownOnCanvas = false;

  // Live world label anchors
  private labelAnchors = {
    battery: new THREE.Vector3(),
    ammeter: new THREE.Vector3(),
    voltmeter: new THREE.Vector3(),
    rx: new THREE.Vector3(),
    wiper: new THREE.Vector3(),
  };

  private rafId = 0;
  private lastTime = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: CircuitMeasurementConfig,
    callbacks: CircuitMeasurementCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.telemetry = solveCircuitMeasurement(this.config);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 12.0,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      CIRCUIT_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.8,
        maxDistance: 22,
        minPolarAngle: 0.12,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 5.6,
      }
    );

    this.buildWorkbench();
    this.buildBatteryPack();
    this.buildAnalogMeter('ammeter');
    this.buildAnalogMeter('voltmeter');
    this.buildUnknownResistor();
    this.buildSlidingRheostat();
    this.stage.scene.add(this.wiresGroup);

    this.updateWorldAnchors();
    this.syncVisualState(true);
    this.bindEvents();

    this.lastTime = performance.now();
    this.animate(this.lastTime);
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

    // Rubber laboratory feet
    const footGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.04, 16);
    const footMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const foot = new THREE.Mesh(footGeo, footMat);
        foot.position.set(sx * (DECK_W / 2 - 0.35), 0.02, sz * (DECK_D / 2 - 0.35));
        this.stage.scene.add(foot);
      }
    }

    // Dedicated front anodized base nameplate (title ONLY, strict 1:1 aspect ratio)
    const npW = 2.6;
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
    nameplate.position.set(0, DECK_H * 0.5, DECK_D / 2 + 0.008);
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

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.07, 16), brass);
    collar.position.y = -0.05;
    g.add(collar);

    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.11, 16), capMat);
    nut.position.y = 0.03;
    nut.castShadow = true;
    g.add(nut);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 12), brass);
    tip.position.y = 0.095;
    g.add(tip);

    parent.add(g);
  }

  private buildBatteryPack(): void {
    const group = new THREE.Group();
    const def = DEFAULT_INSTRUMENT_POS.battery;
    group.position.set(def.x, 0, def.z);

    const w = 1.38;
    const h = 0.74;
    const d = 0.96;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#283345',
      roughness: 0.42,
      metalness: 0.22,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
    body.position.set(0, DECK_Y + h / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Top metallic trim cap
    const topCap = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.04, 0.05, d + 0.04),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.5 })
    );
    topCap.position.set(0, DECK_Y + h + 0.02, 0);
    topCap.castShadow = true;
    group.add(topCap);

    // Front 1:1 panel texture (- on left, + on right)
    const pW = w * 0.88;
    const pH = h * 0.62;
    this.batteryTexRes = createBatteryPanelTexture(pW, pH, '直流电源', this.anisotropy);
    this.batteryTexEmf = createBatteryPanelTexture(pW, pH, '待测电源', this.anisotropy);
    this.batteryPanelMat = new THREE.MeshStandardMaterial({
      map: this.batteryTexRes,
      roughness: 0.4,
      metalness: 0.15,
    });
    const frontPanel = new THREE.Mesh(new THREE.PlaneGeometry(pW, pH), this.batteryPanelMat);
    frontPanel.position.set(0, DECK_Y + h * 0.5, d / 2 + 0.008);
    group.add(frontPanel);

    // Binding posts (- black on left, + red on right)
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
    const def = DEFAULT_INSTRUMENT_POS[kind];
    group.position.set(def.x, 0, def.z);

    const w = 1.48;
    const d = 1.06;
    const hBack = 1.1;
    const hFront = 0.36;

    // Wedge-shaped student laboratory meter housing (extruded side profile)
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
    // Rotate so width is along X and sloped face faces +Z
    extrudeGeo.rotateY(-Math.PI / 2);
    extrudeGeo.translate(w / 2, 0, 0);

    const housingMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.44,
      metalness: 0.18,
    });
    const housing = new THREE.Mesh(extrudeGeo, housingMat);
    housing.position.set(0, DECK_Y, 0);
    housing.castShadow = true;
    housing.receiveShadow = true;
    group.add(housing);

    // Compute exact slope geometry for the dial face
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

    const dialCenterY = DECK_Y + (hBack + hFront) * 0.5 + 0.015;
    const dialCenterZ = (zTop + zBot) * 0.5 + 0.015;

    const dialGroup = new THREE.Group();
    dialGroup.position.set(0, dialCenterY, dialCenterZ);
    dialGroup.rotation.x = -tiltAngle;

    const initialMax = kind === 'ammeter' ? 0.6 : 6.0;
    const dialTex = this.getDialTexture(kind, initialMax, dialW, dialH);
    const dialMat = new THREE.MeshStandardMaterial({
      map: dialTex,
      roughness: 0.35,
      metalness: 0.02,
    });

    const dialMesh = new THREE.Mesh(new THREE.PlaneGeometry(dialW, dialH), dialMat);
    dialGroup.add(dialMesh);

    // 3D Animated Pointer Needle aligned with canvas arc center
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

    // Pivot hub cap
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.055, 0.022, 16),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3, metalness: 0.6 })
    );
    hub.rotation.x = Math.PI / 2;
    pivot.add(hub);

    dialGroup.add(pivot);

    // Subtle protective glass cover over dial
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
      this.createBindingPost(LOCAL_TERMINALS.vmPos, '#2563eb', group);
      this.createBindingPost(LOCAL_TERMINALS.vmNeg, '#1e293b', group);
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
    const tex = createMeterDialTexture(kind, maxVal, dialW, dialH, this.anisotropy);
    this.dialTextureCache.set(key, tex);
    return tex;
  }

  private buildUnknownResistor(): void {
    const g = new THREE.Group();
    const def = DEFAULT_INSTRUMENT_POS.rx;
    g.position.set(def.x, 0, def.z);

    // Phenolic base block
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.66, 0.12, 0.8),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.15 })
    );
    base.position.set(0, DECK_Y + 0.06, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Ceramic precision resistor body
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.8, 24),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.05 })
    );
    body.rotation.z = Math.PI / 2;
    body.position.set(0, DECK_Y + 0.33, 0);
    body.castShadow = true;
    g.add(body);

    // Precision resistor color bands
    const bandColors = ['#b45309', '#0f172a', '#dc2626', '#d97706'];
    bandColors.forEach((col, idx) => {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.165, 0.165, 0.055, 24),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.4, metalness: 0.15 })
      );
      band.rotation.z = Math.PI / 2;
      band.position.set(-0.24 + idx * 0.155, DECK_Y + 0.33, 0);
      g.add(band);
    });

    // Metallic end caps & support leads
    const metalMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.25,
      metalness: 0.85,
    });
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 20), metalMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(sx * 0.42, DECK_Y + 0.33, 0);
      g.add(cap);

      const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.22, 12), metalMat);
      lead.rotation.z = Math.PI / 2;
      lead.position.set(sx * 0.54, DECK_Y + 0.33, 0);
      g.add(lead);
    }

    // Silkscreen plaque on deck in front of resistor (strict 1:1 aspect ratio)
    const plW = 0.96;
    const plH = 0.22;
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plW, plH),
      new THREE.MeshStandardMaterial({
        map: createSilkscreenLabelTexture('待测电阻 Rx', plW, plH, '#b45309', this.anisotropy),
        roughness: 0.5,
      })
    );
    plaque.rotation.x = -Math.PI / 2;
    plaque.position.set(0, DECK_Y + 0.005, 0.6);
    g.add(plaque);

    this.createBindingPost(LOCAL_TERMINALS.rxLeft, '#dc2626', g);
    this.createBindingPost(LOCAL_TERMINALS.rxRight, '#1e293b', g);

    this.rxGroup = g;
    this.stage.scene.add(g);
    this.instruments.rx = {
      id: 'rx',
      group: g,
      defaultPos: def,
      halfW: 0.83,
      halfD: 0.55,
      hitTargets: [base, body, plaque],
    };
  }

  private buildSlidingRheostat(): void {
    const g = new THREE.Group();
    const def = DEFAULT_INSTRUMENT_POS.rheostat;
    g.position.set(def.x, 0, def.z);
    const tubeLen = 2.24;

    // Insulated base rail
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(2.76, 0.09, 0.8),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.2 })
    );
    base.position.set(0, DECK_Y + 0.045, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Twin cast-metal end brackets
    const legMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.38,
      metalness: 0.65,
    });
    const legs: THREE.Mesh[] = [];
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.8, 0.62), legMat);
      leg.position.set(sx * 1.22, DECK_Y + 0.44, 0);
      leg.castShadow = true;
      g.add(leg);
      legs.push(leg);
    }

    // Porcelain resistance coil cylinder
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, tubeLen, 28),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.42, metalness: 0.25 })
    );
    tube.rotation.z = Math.PI / 2;
    tube.position.set(0, DECK_Y + 0.39, 0);
    tube.castShadow = true;
    g.add(tube);

    // Fine coiled resistance wire rings along the porcelain cylinder
    const coilMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.32,
      metalness: 0.78,
    });
    const ringGeo = new THREE.TorusGeometry(0.204, 0.01, 8, 24);
    const ringCount = 34;
    for (let i = 0; i < ringCount; i++) {
      const t = i / (ringCount - 1);
      const ring = new THREE.Mesh(ringGeo, coilMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-tubeLen * 0.46 + t * tubeLen * 0.92, DECK_Y + 0.39, 0);
      g.add(ring);
    }

    // Upper polished steel guide rod
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 2.52, 16),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.16, metalness: 0.92 })
    );
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, WIPER_Y, 0);
    rod.castShadow = true;
    g.add(rod);

    // 4 Binding posts (A, B bottom; C, D top)
    this.createBindingPost(LOCAL_TERMINALS.rhBottomLeft, '#1e293b', g);
    this.createBindingPost(LOCAL_TERMINALS.rhBottomRight, '#dc2626', g);
    this.createBindingPost(LOCAL_TERMINALS.rhTopLeft, '#d97706', g);
    this.createBindingPost(LOCAL_TERMINALS.rhTopRight, '#dc2626', g);

    // Silkscreen label in front of rheostat (strict 1:1 aspect ratio)
    const plW = 1.32;
    const plH = 0.22;
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plW, plH),
      new THREE.MeshStandardMaterial({
        map: createSilkscreenLabelTexture('滑动变阻器 Rp', plW, plH, '#0f172a', this.anisotropy),
        roughness: 0.5,
      })
    );
    plaque.rotation.x = -Math.PI / 2;
    plaque.position.set(0, DECK_Y + 0.005, 0.6);
    g.add(plaque);

    // Directly draggable 3D Wiper Slider P (child of rheostat group so it moves with rheostat)
    this.wiperGroup = new THREE.Group();
    this.wiperGroup.position.set(this.wiperPosToLocalX(this.config.wiperPos), WIPER_Y, 0);

    const knobMat = new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      roughness: 0.28,
      metalness: 0.15,
    });
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.38), knobMat);
    knob.position.y = 0.07;
    knob.castShadow = true;
    this.wiperGroup.add(knob);

    // Ridged grip fins on top of knob
    const finMat = new THREE.MeshStandardMaterial({
      color: '#3b82f6',
      roughness: 0.35,
      metalness: 0.1,
    });
    for (let i = -2; i <= 2; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.03, 0.32), finMat);
      fin.position.set(i * 0.052, 0.2, 0);
      this.wiperGroup.add(fin);
    }

    // Phosphor-bronze wiper contact brush reaching down to the coil
    const brushMat = new THREE.MeshStandardMaterial({
      color: '#d4a34a',
      roughness: 0.25,
      metalness: 0.85,
    });
    const brush = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.19, 0.1), brushMat);
    brush.position.y = -0.13;
    this.wiperGroup.add(brush);

    // Subtle hover/drag indicator ring around wiper
    this.wiperGlowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.3, 32),
      new THREE.MeshBasicMaterial({
        color: '#2563eb',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      })
    );
    this.wiperGlowRing.rotation.x = -Math.PI / 2;
    this.wiperGlowRing.position.y = 0.23;
    this.wiperGroup.add(this.wiperGlowRing);

    // Generous invisible raycast hit box for effortless wiper dragging
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.56, 0.68),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.wiperGroup.add(hitBox);
    this.wiperHitTargets.push(knob, hitBox);

    g.add(this.wiperGroup);
    this.stage.scene.add(g);

    this.instruments.rheostat = {
      id: 'rheostat',
      group: g,
      defaultPos: def,
      halfW: 1.38,
      halfD: 0.55,
      hitTargets: [base, tube, plaque, ...legs],
    };
  }

  private wiperPosToLocalX(wiperPos: number): number {
    const t = THREE.MathUtils.clamp((wiperPos - 0.1) / 0.9, 0, 1);
    return THREE.MathUtils.lerp(WIPER_LOCAL_X_MIN, WIPER_LOCAL_X_MAX, t);
  }

  private localXToWiperPos(localX: number): number {
    const t = THREE.MathUtils.clamp(
      (localX - WIPER_LOCAL_X_MIN) / (WIPER_LOCAL_X_MAX - WIPER_LOCAL_X_MIN),
      0,
      1
    );
    return 0.1 + t * 0.9;
  }

  /**
   * Recomputes all world-space binding post anchors and 3D floating label anchors
   * from the live positions of the 5 movable instrument groups.
   */
  private updateWorldAnchors(): void {
    const batP = this.instruments.battery.group.position;
    const amP = this.instruments.ammeter.group.position;
    const vmP = this.instruments.voltmeter.group.position;
    const rxP = this.instruments.rx.group.position;
    const rhP = this.instruments.rheostat.group.position;

    this.terminals.batNeg.copy(LOCAL_TERMINALS.batNeg).add(batP);
    this.terminals.batPos.copy(LOCAL_TERMINALS.batPos).add(batP);
    this.terminals.amPos.copy(LOCAL_TERMINALS.amPos).add(amP);
    this.terminals.amNeg.copy(LOCAL_TERMINALS.amNeg).add(amP);
    this.terminals.vmPos.copy(LOCAL_TERMINALS.vmPos).add(vmP);
    this.terminals.vmNeg.copy(LOCAL_TERMINALS.vmNeg).add(vmP);
    this.terminals.rxLeft.copy(LOCAL_TERMINALS.rxLeft).add(rxP);
    this.terminals.rxRight.copy(LOCAL_TERMINALS.rxRight).add(rxP);
    this.terminals.rhBottomLeft.copy(LOCAL_TERMINALS.rhBottomLeft).add(rhP);
    this.terminals.rhBottomRight.copy(LOCAL_TERMINALS.rhBottomRight).add(rhP);
    this.terminals.rhTopLeft.copy(LOCAL_TERMINALS.rhTopLeft).add(rhP);
    this.terminals.rhTopRight.copy(LOCAL_TERMINALS.rhTopRight).add(rhP);

    this.labelAnchors.battery.set(batP.x, DECK_Y + 1.18, batP.z);
    this.labelAnchors.ammeter.set(amP.x, DECK_Y + 1.38, amP.z);
    this.labelAnchors.voltmeter.set(vmP.x, DECK_Y + 1.38, vmP.z);
    this.labelAnchors.rx.set(rxP.x, DECK_Y + 0.80, rxP.z);
    this.labelAnchors.wiper.set(
      rhP.x + this.wiperGroup.position.x + 0.14,
      DECK_Y + 1.16,
      rhP.z + 0.35
    );
  }

  private clearWires(): void {
    for (const stream of this.wireStreams) {
      stream.mesh.geometry.dispose();
      (stream.mesh.material as THREE.Material).dispose();
    }
    this.wireStreams = [];
    while (this.wiresGroup.children.length > 0) {
      this.wiresGroup.remove(this.wiresGroup.children[0]);
    }
  }

  private addWire(
    points: THREE.Vector3[],
    color: string,
    role: WireStream['role'],
    prevPhases?: number[],
    radius = WIRE_RADIUS
  ): void {
    const curve = createOrthogonalRoundedCurve(points, 0.15);
    if (!curve) return;

    const len = curve.getLength();
    if (!Number.isFinite(len) || len < 1e-4) return;

    const tubularSegments = Math.max(24, Math.min(120, Math.round(len * 10)));
    const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, 10, false);
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.42,
      metalness: 0.12,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    this.wiresGroup.add(mesh);

    // Subtle flowing current beads along the wire
    const beadCount = Math.max(3, Math.min(10, Math.round(len * 1.15)));
    const beads: THREE.Mesh[] = [];
    const beadPhases: number[] = [];
    const bMat = role === 'voltmeter' ? this.voltBeadMat : this.mainBeadMat;

    for (let i = 0; i < beadCount; i++) {
      let phase =
        prevPhases && prevPhases.length === beadCount ? prevPhases[i] : i / beadCount;
      if (!Number.isFinite(phase)) phase = i / beadCount;
      phase = THREE.MathUtils.clamp(((phase % 1) + 1) % 1, 0, 0.999999);
      const bead = new THREE.Mesh(this.beadGeo, bMat);
      bead.visible = this.config.showCurrentBeads;
      const initPt = curve.getPointAt(phase);
      if (initPt) bead.position.copy(initPt);
      this.wiresGroup.add(bead);
      beads.push(bead);
      beadPhases.push(phase);
    }

    this.wireStreams.push({
      mesh,
      curve,
      beads,
      beadPhases,
      role,
      currentScale: 1,
    });
  }

  /**
   * Builds 100% planar zero-crossing orthogonal rounded wire paths across all 4 modes,
   * adapting dynamically as any instrument is dragged on the workbench.
   */
  private rebuildWiresIfNeeded(force = false): void {
    const sig = `${this.config.mode}:${this.config.resistanceWiring}:${this.config.emfWiring}`;
    if (!force && sig === this.wireSignature) return;
    this.wireSignature = sig;

    const savedPhases = force ? this.wireStreams.map((s) => s.beadPhases) : [];
    this.clearWires();

    const t = this.terminals;
    const batP = this.instruments.battery.group.position;
    const amP = this.instruments.ammeter.group.position;
    const vmP = this.instruments.voltmeter.group.position;
    const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

    let streamIdx = 0;
    const pushWire = (
      points: THREE.Vector3[],
      color: string,
      role: WireStream['role']
    ) => {
      const prev = savedPhases[streamIdx];
      streamIdx += 1;
      this.addWire(points, color, role, prev);
    };

    if (this.config.mode === 'resistance') {
      const zFrontBackRow = Math.max(t.batPos.z, t.amPos.z) + 0.50;
      const zMid = (t.amNeg.z + t.rxLeft.z) * 0.5 + 0.16;
      const zFrontEdge = Math.min(
        DECK_D / 2 - 0.34,
        Math.max(t.rxRight.z + 0.98, t.rhBottomRight.z + 0.66)
      );
      const xOuterLeft = Math.max(
        -DECK_W / 2 + 0.42,
        Math.min(t.rhTopLeft.x - 1.50, t.batNeg.x - 0.65)
      );

      // 1. E(+) -> A(+) straight horizontal in front of back row
      pushWire(
        [
          t.batPos,
          v3(t.batPos.x, t.batPos.y + 0.03, t.batPos.z + 0.30),
          v3(t.batPos.x, LANE_Y, zFrontBackRow),
          v3(t.amPos.x, LANE_Y, zFrontBackRow),
          v3(t.amPos.x, t.amPos.y, t.amPos.z + 0.24),
          t.amPos,
        ],
        '#dc2626',
        'main'
      );

      // 2. A(-) -> Rx(left) cleanly down-right between A and V
      pushWire(
        [
          t.amNeg,
          v3(t.amNeg.x, t.amNeg.y, t.amNeg.z + 0.26),
          v3(t.amNeg.x, LANE_Y, t.amNeg.z + 0.48),
          v3(t.amNeg.x, LANE_Y, zMid),
          v3(t.rxLeft.x - 0.10, LANE_Y, zMid),
          v3(t.rxLeft.x - 0.08, LANE_Y, t.rxLeft.z - 0.30),
          t.rxLeft,
        ],
        '#dc2626',
        'ammeter'
      );

      // 3. Rx(right) -> around front edge left to Rp(bottomRight)
      pushWire(
        [
          t.rxRight,
          v3(t.rxRight.x, LANE_Y, t.rxRight.z + 0.36),
          v3(t.rxRight.x, LANE_Y, zFrontEdge),
          v3(t.rhBottomRight.x, LANE_Y, zFrontEdge),
          v3(t.rhBottomRight.x, LANE_Y, t.rhBottomRight.z + 0.24),
          t.rhBottomRight,
        ],
        '#334155',
        'return'
      );

      // 4. Rp(topLeft) -> up outer left edge to E(-)
      pushWire(
        [
          t.rhTopLeft,
          v3(t.rhTopLeft.x - 0.38, t.rhTopLeft.y, t.rhTopLeft.z),
          v3(t.rhTopLeft.x - 0.38, LANE_Y, t.rhTopLeft.z),
          v3(xOuterLeft, LANE_Y, t.rhTopLeft.z),
          v3(xOuterLeft, LANE_Y, t.batNeg.z),
          v3(xOuterLeft, t.batNeg.y + 0.04, t.batNeg.z),
          t.batNeg,
        ],
        '#334155',
        'return'
      );

      // 5. V(+) — zero crossings in both 内接 and 外接
      if (this.config.resistanceWiring === 'internal') {
        // 内接: V(+) routes via back bus lane behind A to A(+)
        const xAlleyR = Math.min(t.vmPos.x - 0.56, vmP.x - 0.94);
        const zBackBus = Math.max(
          -DECK_D / 2 + 0.36,
          Math.min(amP.z, vmP.z) - 0.77
        );
        const xAlleyL = amP.x - 1.02;
        const zApproach = t.amPos.z + 0.22;

        pushWire(
          [
            t.vmPos,
            v3(t.vmPos.x, t.vmPos.y, t.vmPos.z + 0.22),
            v3(xAlleyR, V_LANE_Y, t.vmPos.z + 0.22),
            v3(xAlleyR, V_LANE_Y, zBackBus),
            v3(xAlleyL, V_LANE_Y, zBackBus),
            v3(xAlleyL, V_LANE_Y, zApproach),
            v3(t.amPos.x - 0.08, V_LANE_Y, zApproach),
            t.amPos,
          ],
          '#2563eb',
          'voltmeter'
        );
      } else {
        // 外接: V(+) goes cleanly down to Rx(left) right beside A(-) -> Rx(left)
        pushWire(
          [
            t.vmPos,
            v3(t.vmPos.x, t.vmPos.y, t.vmPos.z + 0.26),
            v3(t.vmPos.x, V_LANE_Y, t.vmPos.z + 0.48),
            v3(t.vmPos.x, V_LANE_Y, zMid),
            v3(t.rxLeft.x + 0.10, V_LANE_Y, zMid),
            v3(t.rxLeft.x + 0.08, V_LANE_Y, t.rxLeft.z - 0.30),
            t.rxLeft,
          ],
          '#2563eb',
          'voltmeter'
        );
      }

      // 6. V(-) -> goes cleanly straight down on the right to Rx(right)
      pushWire(
        [
          t.vmNeg,
          v3(t.vmNeg.x, t.vmNeg.y, t.vmNeg.z + 0.26),
          v3(t.vmNeg.x, V_LANE_Y, t.vmNeg.z + 0.48),
          v3(t.rxRight.x, V_LANE_Y, t.vmNeg.z + 0.48),
          v3(t.rxRight.x, V_LANE_Y, t.rxRight.z - 0.30),
          t.rxRight,
        ],
        '#0284c7',
        'voltmeter'
      );
    } else {
      // Mode 2: 测电源电动势与内阻 (Rx hidden) — 0 crossings in both wiring modes
      const zFrontBackRow = Math.max(t.batPos.z, t.amPos.z) + 0.50;
      const zMid = (t.amNeg.z + t.rhTopRight.z) * 0.5;
      const zFrontEdge = Math.min(DECK_D / 2 - 0.34, t.rhBottomLeft.z + 0.58);
      const xOuterLeft = Math.max(
        -DECK_W / 2 + 0.42,
        Math.min(t.rhBottomLeft.x - 1.50, t.batNeg.x - 0.65)
      );
      const xOuterRight = Math.min(
        DECK_W / 2 - 0.42,
        Math.max(t.vmNeg.x + 0.58, vmP.x + 0.96)
      );
      const zBackOuter = Math.max(
        -DECK_D / 2 + 0.34,
        Math.min(batP.z, amP.z, vmP.z) - 0.93
      );

      // 1. E(+) -> A(+)
      pushWire(
        [
          t.batPos,
          v3(t.batPos.x, t.batPos.y + 0.03, t.batPos.z + 0.30),
          v3(t.batPos.x, LANE_Y, zFrontBackRow),
          v3(t.amPos.x, LANE_Y, zFrontBackRow),
          v3(t.amPos.x, t.amPos.y, t.amPos.z + 0.24),
          t.amPos,
        ],
        '#dc2626',
        'ammeter'
      );

      // 2. A(-) -> Rp(topRight)
      const xRhExit = t.rhTopRight.x + 0.32;
      pushWire(
        [
          t.amNeg,
          v3(t.amNeg.x, t.amNeg.y, t.amNeg.z + 0.24),
          v3(t.amNeg.x, LANE_Y, zMid),
          v3(xRhExit, LANE_Y, zMid),
          v3(xRhExit, t.rhTopRight.y, t.rhTopRight.z),
          t.rhTopRight,
        ],
        '#dc2626',
        'ammeter'
      );

      // 3. Rp(bottomLeft) -> outer left edge -> E(-)
      pushWire(
        [
          t.rhBottomLeft,
          v3(t.rhBottomLeft.x, LANE_Y, zFrontEdge),
          v3(xOuterLeft, LANE_Y, zFrontEdge),
          v3(xOuterLeft, LANE_Y, t.batNeg.z),
          v3(xOuterLeft, t.batNeg.y + 0.04, t.batNeg.z),
          t.batNeg,
        ],
        '#334155',
        'return'
      );

      // 4. V(+) — nested inner back lane (外接) or direct to A(-) (内接)
      if (this.config.emfWiring === 'source-external') {
        // 相对电源外接: V(+) routes along inner back lane z = -2.22 to E(+)
        const xAlleyR = Math.min(t.vmPos.x - 0.56, vmP.x - 0.94);
        const zBackInner = Math.max(
          -DECK_D / 2 + 0.58,
          Math.min(batP.z, amP.z, vmP.z) - 0.67
        );

        pushWire(
          [
            t.vmPos,
            v3(t.vmPos.x, t.vmPos.y, t.vmPos.z + 0.22),
            v3(xAlleyR, V_LANE_Y, t.vmPos.z + 0.22),
            v3(xAlleyR, V_LANE_Y, zBackInner),
            v3(t.batPos.x, V_LANE_Y, zBackInner),
            v3(t.batPos.x, t.batPos.y + 0.04, batP.z - 0.56),
            t.batPos,
          ],
          '#2563eb',
          'voltmeter'
        );
      } else {
        // 相对电源内接: V(+) connects directly to A(-)
        const zDirect = Math.max(t.vmPos.z, t.amNeg.z) + 0.44;
        pushWire(
          [
            t.vmPos,
            v3(t.vmPos.x, t.vmPos.y, t.vmPos.z + 0.24),
            v3(t.vmPos.x, V_LANE_Y, zDirect),
            v3(t.amNeg.x + 0.12, V_LANE_Y, zDirect),
            v3(t.amNeg.x + 0.08, t.amNeg.y, t.amNeg.z + 0.24),
            t.amNeg,
          ],
          '#2563eb',
          'voltmeter'
        );
      }

      // 5. V(-) -> outer back lane z = -2.48 -> E(-) (zero crossings in both modes)
      pushWire(
        [
          t.vmNeg,
          v3(t.vmNeg.x, t.vmNeg.y, t.vmNeg.z + 0.22),
          v3(xOuterRight, V_LANE_Y, t.vmNeg.z + 0.22),
          v3(xOuterRight, V_LANE_Y, zBackOuter),
          v3(t.batNeg.x, V_LANE_Y, zBackOuter),
          v3(t.batNeg.x, t.batNeg.y + 0.04, batP.z - 0.56),
          t.batNeg,
        ],
        '#0284c7',
        'voltmeter'
      );
    }
  }

  private syncVisualState(immediateNeedles = false): void {
    this.telemetry = solveCircuitMeasurement(this.config);

    // Update battery front panel label
    const targetBatTex =
      this.config.mode === 'emf' ? this.batteryTexEmf : this.batteryTexRes;
    if (this.batteryPanelMat.map !== targetBatTex) {
      this.batteryPanelMat.map = targetBatTex;
      this.batteryPanelMat.needsUpdate = true;
    }

    // Show/hide R_x subtly depending on mode
    this.rxGroup.visible = this.config.mode === 'resistance';

    // Update wiper local X position & world label anchor
    this.wiperGroup.position.x = this.wiperPosToLocalX(this.config.wiperPos);
    this.updateWorldAnchors();

    // Update analog meter dial scales if full-scale range changed
    if (this.ammeterRangeRendered !== this.telemetry.ammeterMaxA) {
      this.ammeterRangeRendered = this.telemetry.ammeterMaxA;
      this.ammeterDialMat.map = this.getDialTexture(
        'ammeter',
        this.telemetry.ammeterMaxA,
        this.meterDialW,
        this.meterDialH
      );
      this.ammeterDialMat.needsUpdate = true;
    }
    if (this.voltmeterRangeRendered !== this.telemetry.voltmeterMaxV) {
      this.voltmeterRangeRendered = this.telemetry.voltmeterMaxV;
      this.voltmeterDialMat.map = this.getDialTexture(
        'voltmeter',
        this.telemetry.voltmeterMaxV,
        this.meterDialW,
        this.meterDialH
      );
      this.voltmeterDialMat.needsUpdate = true;
    }

    if (immediateNeedles) {
      this.ammeterFracCurrent = THREE.MathUtils.clamp(
        this.telemetry.iMeasuredA / this.telemetry.ammeterMaxA,
        0,
        1.04
      );
      this.voltmeterFracCurrent = THREE.MathUtils.clamp(
        this.telemetry.uMeasuredV / this.telemetry.voltmeterMaxV,
        0,
        1.04
      );
      this.applyNeedleAngles();
    }

    this.rebuildWiresIfNeeded();

    // Update bead visibility
    for (const stream of this.wireStreams) {
      for (const bead of stream.beads) {
        bead.visible = this.config.showCurrentBeads;
      }
    }

    this.callbacks.onTelemetry(this.telemetry);
  }

  private applyNeedleAngles(): void {
    // 0% -> +52 deg (left), 100% -> -52 deg (right)
    this.ammeterNeedlePivot.rotation.z = THREE.MathUtils.degToRad(
      52 - this.ammeterFracCurrent * 104
    );
    this.voltmeterNeedlePivot.rotation.z = THREE.MathUtils.degToRad(
      52 - this.voltmeterFracCurrent * 104
    );
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTestWiper(): boolean {
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    return this.raycaster.intersectObjects(this.wiperHitTargets, false).length > 0;
  }

  private hitTestInstrument(): InstrumentId | null {
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    const targets: THREE.Object3D[] = [];
    const ids: InstrumentId[] = ['battery', 'ammeter', 'voltmeter', 'rx', 'rheostat'];

    for (const id of ids) {
      const rig = this.instruments[id];
      if (!rig.group.visible) continue;
      for (const obj of rig.hitTargets) {
        obj.userData.instrumentId = id;
        targets.push(obj);
      }
    }

    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;
    return (hits[0].object.userData.instrumentId as InstrumentId) ?? null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownOnCanvas = true;
    this.updatePointerNDC(e);

    // Priority 1: Blue rheostat wiper slider P
    if (this.hitTestWiper()) {
      this.isDraggingWiper = true;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
      return;
    }

    // Priority 2: Any of the 5 lab instruments on the workbench
    const hitId = this.hitTestInstrument();
    if (hitId) {
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.deckDragPlane, this.dragHitPoint)) {
        const rig = this.instruments[hitId];
        this.draggingInstrument = hitId;
        this.dragOffsetX = rig.group.position.x - this.dragHitPoint.x;
        this.dragOffsetZ = rig.group.position.z - this.dragHitPoint.z;
        this.cameraRig.setEnabled(false);
        this.stage.renderer.domElement.style.cursor = 'grabbing';
        this.stage.renderer.domElement.setPointerCapture(e.pointerId);
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);

    if (this.isDraggingWiper) {
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.wiperDragPlane, this.dragHitPoint)) {
        const localX =
          this.dragHitPoint.x - this.instruments.rheostat.group.position.x;
        const nextPos = Number(this.localXToWiperPos(localX).toFixed(3));
        if (Math.abs(nextPos - this.config.wiperPos) > 0.002) {
          this.config.wiperPos = nextPos;
          this.syncVisualState(false);
          this.callbacks.onWiperChange(nextPos);
        }
      }
      return;
    }

    if (this.draggingInstrument) {
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.deckDragPlane, this.dragHitPoint)) {
        const rig = this.instruments[this.draggingInstrument];
        const minX = -DECK_W / 2 + rig.halfW + DECK_DRAG_MARGIN;
        const maxX = DECK_W / 2 - rig.halfW - DECK_DRAG_MARGIN;
        const minZ = -DECK_D / 2 + rig.halfD + DECK_DRAG_MARGIN;
        const maxZ = DECK_D / 2 - rig.halfD - DECK_DRAG_MARGIN;

        const nextX = THREE.MathUtils.clamp(
          this.dragHitPoint.x + this.dragOffsetX,
          minX,
          maxX
        );
        const nextZ = THREE.MathUtils.clamp(
          this.dragHitPoint.z + this.dragOffsetZ,
          minZ,
          maxZ
        );

        if (
          Math.abs(nextX - rig.group.position.x) > 1e-4 ||
          Math.abs(nextZ - rig.group.position.z) > 1e-4
        ) {
          rig.group.position.x = nextX;
          rig.group.position.z = nextZ;
          this.updateWorldAnchors();
          this.rebuildWiresIfNeeded(true);
        }
      }
      return;
    }

    const wiperHovered = this.hitTestWiper();
    const instHovered = wiperHovered ? null : this.hitTestInstrument();
    if (
      wiperHovered !== this.isHoveringWiper ||
      instHovered !== this.hoveredInstrument
    ) {
      this.isHoveringWiper = wiperHovered;
      this.hoveredInstrument = instHovered;
      this.stage.renderer.domElement.style.cursor =
        wiperHovered || instHovered !== null ? 'grab' : '';
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;
    if (this.isDraggingWiper || this.draggingInstrument !== null) {
      this.isDraggingWiper = false;
      this.draggingInstrument = null;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor =
        this.isHoveringWiper || this.hoveredInstrument !== null ? 'grab' : '';
      if (this.stage.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.stage.renderer.domElement.releasePointerCapture(e.pointerId);
      }
    }
  };

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
  }

  public updateConfig(nextConfig: CircuitMeasurementConfig): void {
    this.config = { ...nextConfig };
    this.syncVisualState(false);
  }

  public resetInstrumentPositions(): void {
    const ids: InstrumentId[] = ['battery', 'ammeter', 'voltmeter', 'rx', 'rheostat'];
    for (const id of ids) {
      const rig = this.instruments[id];
      rig.group.position.set(rig.defaultPos.x, 0, rig.defaultPos.z);
    }
    this.updateWorldAnchors();
    this.rebuildWiresIfNeeded(true);
  }

  public setCameraPreset(presetId: CircuitCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.max(0, Math.min(0.05, (now - this.lastTime) / 1000));
    this.lastTime = now;

    // Smooth critically damped analog needle response
    const targetAmFrac = THREE.MathUtils.clamp(
      this.telemetry.iMeasuredA / this.telemetry.ammeterMaxA,
      0,
      1.04
    );
    const targetVmFrac = THREE.MathUtils.clamp(
      this.telemetry.uMeasuredV / this.telemetry.voltmeterMaxV,
      0,
      1.04
    );
    const lerpK = 1 - Math.exp(-14 * dt);
    this.ammeterFracCurrent += (targetAmFrac - this.ammeterFracCurrent) * lerpK;
    this.voltmeterFracCurrent += (targetVmFrac - this.voltmeterFracCurrent) * lerpK;
    this.applyNeedleAngles();

    // Wiper hover/drag visual highlight ring
    const ringMat = this.wiperGlowRing.material as THREE.MeshBasicMaterial;
    const targetRingOpacity = this.isDraggingWiper ? 0.72 : this.isHoveringWiper ? 0.42 : 0.0;
    ringMat.opacity += (targetRingOpacity - ringMat.opacity) * Math.min(1, dt * 12);

    // Animate flowing current beads along wires proportional to branch currents
    if (this.config.showCurrentBeads) {
      const iRef = Math.max(0.02, this.telemetry.iTotalA);
      for (const stream of this.wireStreams) {
        let branchI = this.telemetry.iTotalA;
        if (stream.role === 'ammeter') branchI = this.telemetry.iMeasuredA;
        else if (stream.role === 'voltmeter') branchI = this.telemetry.iVoltmeterA;

        const rel = THREE.MathUtils.clamp(branchI / iRef, 0.05, 1.2);
        const speed = branchI > 1e-5 ? 0.14 + 0.36 * Math.pow(rel, 0.45) : 0;

        for (let i = 0; i < stream.beads.length; i++) {
          let phase = (stream.beadPhases[i] + speed * dt) % 1;
          if (!Number.isFinite(phase) || phase < 0) {
            phase = ((phase % 1) + 1) % 1;
          }
          phase = THREE.MathUtils.clamp(phase, 0, 0.999999);
          stream.beadPhases[i] = phase;
          const pt = stream.curve.getPointAt(phase);
          if (pt) {
            stream.beads[i].position.copy(pt);
          }
        }
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    // Project 3D anchors to 2D floating glass labels
    const cam = this.stage.camera;
    const el = this.container;
    const rxPt = projectWorldToScreen(this.labelAnchors.rx, cam, el);
    if (this.config.mode !== 'resistance') {
      rxPt.visible = false;
    }

    this.callbacks.onLabels({
      batteryLabel: projectWorldToScreen(this.labelAnchors.battery, cam, el),
      ammeterLabel: projectWorldToScreen(this.labelAnchors.ammeter, cam, el),
      voltmeterLabel: projectWorldToScreen(this.labelAnchors.voltmeter, cam, el),
      rxLabel: rxPt,
      wiperLabel: projectWorldToScreen(this.labelAnchors.wiper, cam, el),
    });
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);

    this.clearWires();
    this.beadGeo.dispose();
    this.mainBeadMat.dispose();
    this.voltBeadMat.dispose();
    this.batteryTexRes.dispose();
    this.batteryTexEmf.dispose();
    this.dialTextureCache.forEach((tex) => tex.dispose());
    this.dialTextureCache.clear();

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
