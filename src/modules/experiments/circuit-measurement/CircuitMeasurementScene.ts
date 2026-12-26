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

const BACK_ROW_Z = -1.55;
const FRONT_ROW_Z = 1.45;

const WIPER_X_MIN = 0.74;
const WIPER_X_MAX = 2.76;
const WIPER_Y = DECK_Y + 0.78;
const WIPER_Z = FRONT_ROW_Z;

const WIRE_RADIUS = 0.022;
const BEAD_RADIUS = 0.028;
const LANE_Y = DECK_Y + 0.08;
const V_LANE_Y = DECK_Y + 0.135;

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

  // Terminal world anchor positions (spacious 2-row textbook grid)
  private terminals = {
    batPos: new THREE.Vector3(-3.92, DECK_Y + 0.80, BACK_ROW_Z + 0.25),
    batNeg: new THREE.Vector3(-3.18, DECK_Y + 0.80, BACK_ROW_Z + 0.25),
    amPos: new THREE.Vector3(-0.76, DECK_Y + 0.38, BACK_ROW_Z + 0.49),
    amNeg: new THREE.Vector3(0.06, DECK_Y + 0.38, BACK_ROW_Z + 0.49),
    vmPos: new THREE.Vector3(2.44, DECK_Y + 0.38, BACK_ROW_Z + 0.49),
    vmNeg: new THREE.Vector3(3.26, DECK_Y + 0.38, BACK_ROW_Z + 0.49),
    rxLeft: new THREE.Vector3(-3.40, DECK_Y + 0.24, FRONT_ROW_Z),
    rxRight: new THREE.Vector3(-2.10, DECK_Y + 0.24, FRONT_ROW_Z),
    rhBottomLeft: new THREE.Vector3(0.48, DECK_Y + 0.22, FRONT_ROW_Z + 0.33),
    rhBottomRight: new THREE.Vector3(3.02, DECK_Y + 0.22, FRONT_ROW_Z + 0.33),
    rhTopLeft: new THREE.Vector3(0.48, DECK_Y + 0.84, FRONT_ROW_Z),
    rhTopRight: new THREE.Vector3(3.02, DECK_Y + 0.84, FRONT_ROW_Z),
  };

  // Smooth needle spring state
  private ammeterFracCurrent = 0;
  private voltmeterFracCurrent = 0;

  // 3D pointer interaction for direct rheostat wiper dragging
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WIPER_Y);
  private dragHitPoint = new THREE.Vector3();
  private isDraggingWiper = false;
  private isHoveringWiper = false;
  private pointerDownOnCanvas = false;

  // Label anchors (wiperLabel positioned cleanly forward/right so it never clips Voltmeter V)
  private labelAnchors = {
    battery: new THREE.Vector3(-3.55, DECK_Y + 1.18, BACK_ROW_Z),
    ammeter: new THREE.Vector3(-0.35, DECK_Y + 1.38, BACK_ROW_Z),
    voltmeter: new THREE.Vector3(2.85, DECK_Y + 1.38, BACK_ROW_Z),
    rx: new THREE.Vector3(-2.75, DECK_Y + 0.80, FRONT_ROW_Z),
    wiper: new THREE.Vector3(1.88, DECK_Y + 1.16, FRONT_ROW_Z + 0.35),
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
    this.buildAnalogMeter('ammeter', -0.35, BACK_ROW_Z);
    this.buildAnalogMeter('voltmeter', 2.85, BACK_ROW_Z);
    this.buildUnknownResistor();
    this.buildSlidingRheostat();
    this.stage.scene.add(this.wiresGroup);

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
    pos: THREE.Vector3,
    capColor: string,
    parent: THREE.Object3D
  ): void {
    const g = new THREE.Group();
    g.position.copy(pos);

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
    const cx = -3.55;
    const cz = BACK_ROW_Z;
    const w = 1.38;
    const h = 0.74;
    const d = 0.96;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#283345',
      roughness: 0.42,
      metalness: 0.22,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
    body.position.set(cx, DECK_Y + h / 2, cz);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Top metallic trim cap
    const topCap = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.04, 0.05, d + 0.04),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.5 })
    );
    topCap.position.set(cx, DECK_Y + h + 0.02, cz);
    topCap.castShadow = true;
    group.add(topCap);

    // Front 1:1 panel texture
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
    frontPanel.position.set(cx, DECK_Y + h * 0.5, cz + d / 2 + 0.008);
    group.add(frontPanel);

    // Binding posts (+ red, - black)
    this.createBindingPost(this.terminals.batPos, '#dc2626', group);
    this.createBindingPost(this.terminals.batNeg, '#1e293b', group);

    this.stage.scene.add(group);
  }

  private buildAnalogMeter(kind: 'ammeter' | 'voltmeter', cx: number, cz: number): void {
    const group = new THREE.Group();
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
    housing.position.set(cx, DECK_Y, cz);
    housing.castShadow = true;
    housing.receiveShadow = true;
    group.add(housing);

    // Compute exact slope geometry for the dial face
    const zTop = -d / 2 + 0.16;
    const zBot = d / 2 - 0.14;
    const dz = zBot - zTop;
    const dy = hBack - hFront;
    const slopeLen = Math.hypot(dz, dy);
    const tiltAngle = Math.atan2(dz, dy); // tilt back from vertical around X

    const dialW = w * 0.88;
    const dialH = slopeLen * 0.86;
    this.meterDialW = dialW;
    this.meterDialH = dialH;

    const dialCenterY = DECK_Y + (hBack + hFront) * 0.5 + 0.015;
    const dialCenterZ = cz + (zTop + zBot) * 0.5 + 0.015;

    const dialGroup = new THREE.Group();
    dialGroup.position.set(cx, dialCenterY, dialCenterZ);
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

    // 3D Animated Pointer Needle aligned with canvas arc center (cy = 0.86 * height -> y = -0.36 * dialH)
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
      this.createBindingPost(this.terminals.amPos, '#dc2626', group);
      this.createBindingPost(this.terminals.amNeg, '#1e293b', group);
    } else {
      this.voltmeterDialMat = dialMat;
      this.voltmeterNeedlePivot = pivot;
      this.voltmeterRangeRendered = initialMax;
      this.createBindingPost(this.terminals.vmPos, '#2563eb', group);
      this.createBindingPost(this.terminals.vmNeg, '#1e293b', group);
    }

    this.stage.scene.add(group);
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
    const cx = -2.75;
    const cz = FRONT_ROW_Z;

    // Phenolic base block
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.66, 0.12, 0.8),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.15 })
    );
    base.position.set(cx, DECK_Y + 0.06, cz);
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Ceramic precision resistor body
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.8, 24),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.05 })
    );
    body.rotation.z = Math.PI / 2;
    body.position.set(cx, DECK_Y + 0.33, cz);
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
      band.position.set(cx - 0.24 + idx * 0.155, DECK_Y + 0.33, cz);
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
      cap.position.set(cx + sx * 0.42, DECK_Y + 0.33, cz);
      g.add(cap);

      const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.22, 12), metalMat);
      lead.rotation.z = Math.PI / 2;
      lead.position.set(cx + sx * 0.54, DECK_Y + 0.33, cz);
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
    plaque.position.set(cx, DECK_Y + 0.005, cz + 0.6);
    g.add(plaque);

    this.createBindingPost(this.terminals.rxLeft, '#1e293b', g);
    this.createBindingPost(this.terminals.rxRight, '#dc2626', g);

    this.rxGroup = g;
    this.stage.scene.add(g);
  }

  private buildSlidingRheostat(): void {
    const g = new THREE.Group();
    const cx = 1.75;
    const cz = FRONT_ROW_Z;
    const tubeLen = 2.24;

    // Insulated base rail
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(2.76, 0.09, 0.8),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.2 })
    );
    base.position.set(cx, DECK_Y + 0.045, cz);
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Twin cast-metal end brackets
    const legMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.38,
      metalness: 0.65,
    });
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.8, 0.62), legMat);
      leg.position.set(cx + sx * 1.22, DECK_Y + 0.44, cz);
      leg.castShadow = true;
      g.add(leg);
    }

    // Porcelain resistance coil cylinder
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, tubeLen, 28),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.42, metalness: 0.25 })
    );
    tube.rotation.z = Math.PI / 2;
    tube.position.set(cx, DECK_Y + 0.39, cz);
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
      ring.position.set(cx - tubeLen * 0.46 + t * tubeLen * 0.92, DECK_Y + 0.39, cz);
      g.add(ring);
    }

    // Upper polished steel guide rod
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 2.52, 16),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.16, metalness: 0.92 })
    );
    rod.rotation.z = Math.PI / 2;
    rod.position.set(cx, WIPER_Y, cz);
    rod.castShadow = true;
    g.add(rod);

    // 4 Binding posts (A, B bottom; C, D top)
    this.createBindingPost(this.terminals.rhBottomLeft, '#1e293b', g);
    this.createBindingPost(this.terminals.rhBottomRight, '#dc2626', g);
    this.createBindingPost(this.terminals.rhTopLeft, '#d97706', g);
    this.createBindingPost(this.terminals.rhTopRight, '#1e293b', g);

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
    plaque.position.set(cx, DECK_Y + 0.005, cz + 0.6);
    g.add(plaque);

    // Directly draggable 3D Wiper Slider P
    this.wiperGroup = new THREE.Group();
    this.wiperGroup.position.set(this.wiperPosToX(this.config.wiperPos), WIPER_Y, WIPER_Z);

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

    // Generous invisible raycast hit box for effortless mouse/touch dragging
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.6, 0.78),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.wiperGroup.add(hitBox);
    this.wiperHitTargets.push(knob, hitBox);

    g.add(this.wiperGroup);
    this.stage.scene.add(g);
  }

  private wiperPosToX(wiperPos: number): number {
    const t = THREE.MathUtils.clamp((wiperPos - 0.1) / 0.9, 0, 1);
    return THREE.MathUtils.lerp(WIPER_X_MIN, WIPER_X_MAX, t);
  }

  private xToWiperPos(x: number): number {
    const t = THREE.MathUtils.clamp((x - WIPER_X_MIN) / (WIPER_X_MAX - WIPER_X_MIN), 0, 1);
    return 0.1 + t * 0.9;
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
      const phase = i / beadCount;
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

  private rebuildWiresIfNeeded(): void {
    const sig = `${this.config.mode}:${this.config.resistanceWiring}:${this.config.emfWiring}`;
    if (sig === this.wireSignature) return;
    this.wireSignature = sig;
    this.clearWires();

    const t = this.terminals;
    const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

    if (this.config.mode === 'resistance') {
      // 1. Battery (+) -> Ammeter (+) along clean front-of-back-row lane z = -0.62
      this.addWire(
        [
          t.batPos,
          v3(t.batPos.x, t.batPos.y + 0.04, -0.68),
          v3(t.batPos.x, LANE_Y, -0.62),
          v3(t.amPos.x, LANE_Y, -0.62),
          v3(t.amPos.x, t.amPos.y, -0.78),
          t.amPos,
        ],
        '#dc2626',
        'main'
      );

      // 2. Ammeter (-) -> R_x right along center alley x = 0.06 & lower-middle lane z = 0.72
      this.addWire(
        [
          t.amNeg,
          v3(t.amNeg.x, t.amNeg.y, -0.78),
          v3(t.amNeg.x, LANE_Y, -0.62),
          v3(t.amNeg.x, LANE_Y, 0.72),
          v3(t.rxRight.x, LANE_Y, 0.72),
          v3(t.rxRight.x, LANE_Y, 1.15),
          t.rxRight,
        ],
        '#dc2626',
        'ammeter'
      );

      // 3. R_x left -> Rheostat bottom-left along front outer lane z = 2.44
      this.addWire(
        [
          t.rxLeft,
          v3(t.rxLeft.x, LANE_Y, 1.85),
          v3(t.rxLeft.x, LANE_Y, 2.44),
          v3(t.rhBottomLeft.x, LANE_Y, 2.44),
          v3(t.rhBottomLeft.x, LANE_Y, 2.04),
          t.rhBottomLeft,
        ],
        '#334155',
        'return'
      );

      // 4. Rheostat top-right (wiper bar) -> Battery (-) along outer right & back perimeter
      this.addWire(
        [
          t.rhTopRight,
          v3(3.58, t.rhTopRight.y, t.rhTopRight.z),
          v3(3.58, LANE_Y, t.rhTopRight.z),
          v3(4.42, LANE_Y, t.rhTopRight.z),
          v3(4.42, LANE_Y, -2.44),
          v3(t.batNeg.x, LANE_Y, -2.44),
          v3(t.batNeg.x, t.batNeg.y + 0.04, -2.18),
          t.batNeg,
        ],
        '#334155',
        'return'
      );

      // 5. Voltmeter (+) in dedicated middle bus lane z = -0.10 (VISIBLY SWITCHES 内接 / 外接)
      if (this.config.resistanceWiring === 'internal') {
        // 电流表内接: V+ connects outside Ammeter (to amPos)
        this.addWire(
          [
            t.amPos,
            v3(t.amPos.x, t.amPos.y, -0.78),
            v3(t.amPos.x, V_LANE_Y, -0.1),
            v3(t.vmPos.x, V_LANE_Y, -0.1),
            v3(t.vmPos.x, t.vmPos.y, -0.78),
            t.vmPos,
          ],
          '#2563eb',
          'voltmeter'
        );
      } else {
        // 电流表外接: V+ connects directly across R_x (to rxRight, bypassing Ammeter)
        this.addWire(
          [
            t.rxRight,
            v3(t.rxRight.x + 0.3, V_LANE_Y, t.rxRight.z),
            v3(t.rxRight.x + 0.3, V_LANE_Y, -0.1),
            v3(t.vmPos.x, V_LANE_Y, -0.1),
            v3(t.vmPos.x, t.vmPos.y, -0.78),
            t.vmPos,
          ],
          '#2563eb',
          'voltmeter'
        );
      }

      // 6. Voltmeter (-) in dedicated middle bus lane z = 0.30 -> R_x left (never clips rheostat!)
      this.addWire(
        [
          t.vmNeg,
          v3(t.vmNeg.x, t.vmNeg.y, -0.78),
          v3(t.vmNeg.x, V_LANE_Y, 0.3),
          v3(t.rxLeft.x, V_LANE_Y, 0.3),
          v3(t.rxLeft.x, V_LANE_Y, 1.12),
          t.rxLeft,
        ],
        '#0284c7',
        'voltmeter'
      );
    } else {
      // Mode 2: 测电源电动势与内阻 (Battery -> Ammeter -> Rheostat -> Battery)
      // 1. Battery (+) -> Ammeter (+) along clean lane z = -0.62
      this.addWire(
        [
          t.batPos,
          v3(t.batPos.x, t.batPos.y + 0.04, -0.68),
          v3(t.batPos.x, LANE_Y, -0.62),
          v3(t.amPos.x, LANE_Y, -0.62),
          v3(t.amPos.x, t.amPos.y, -0.78),
          t.amPos,
        ],
        '#dc2626',
        'ammeter'
      );

      // 2. Ammeter (-) -> Rheostat bottom-left cleanly down alley x = 0.06
      this.addWire(
        [
          t.amNeg,
          v3(t.amNeg.x, t.amNeg.y, -0.78),
          v3(t.amNeg.x, LANE_Y, -0.62),
          v3(t.amNeg.x, LANE_Y, t.rhBottomLeft.z),
          t.rhBottomLeft,
        ],
        '#dc2626',
        'ammeter'
      );

      // 3. Rheostat top-right (wiper bar) -> Battery (-) along outer right & back perimeter
      this.addWire(
        [
          t.rhTopRight,
          v3(3.58, t.rhTopRight.y, t.rhTopRight.z),
          v3(3.58, LANE_Y, t.rhTopRight.z),
          v3(4.42, LANE_Y, t.rhTopRight.z),
          v3(4.42, LANE_Y, -2.44),
          v3(t.batNeg.x, LANE_Y, -2.44),
          v3(t.batNeg.x, t.batNeg.y + 0.04, -2.18),
          t.batNeg,
        ],
        '#334155',
        'return'
      );

      // 4. Voltmeter (+) in dedicated middle bus lane z = -0.10 (VISIBLY SWITCHES 外接 / 内接)
      if (this.config.emfWiring === 'source-external') {
        // 相对电源外接: V+ directly to Battery (+)
        this.addWire(
          [
            t.batPos,
            v3(t.batPos.x, t.batPos.y + 0.04, -0.9),
            v3(t.batPos.x, V_LANE_Y, -0.1),
            v3(t.vmPos.x, V_LANE_Y, -0.1),
            v3(t.vmPos.x, t.vmPos.y, -0.78),
            t.vmPos,
          ],
          '#2563eb',
          'voltmeter'
        );
      } else {
        // 相对电源内接: V+ jumps to outside Ammeter (amNeg)
        this.addWire(
          [
            t.amNeg,
            v3(t.amNeg.x, t.amNeg.y, -0.78),
            v3(t.amNeg.x, V_LANE_Y, -0.1),
            v3(t.vmPos.x, V_LANE_Y, -0.1),
            v3(t.vmPos.x, t.vmPos.y, -0.78),
            t.vmPos,
          ],
          '#2563eb',
          'voltmeter'
        );
      }

      // 5. Voltmeter (-) in dedicated middle bus lane z = 0.30 -> Battery (-)
      this.addWire(
        [
          t.vmNeg,
          v3(t.vmNeg.x, t.vmNeg.y, -0.78),
          v3(t.vmNeg.x, V_LANE_Y, 0.3),
          v3(t.batNeg.x, V_LANE_Y, 0.3),
          v3(t.batNeg.x, V_LANE_Y, -0.82),
          v3(t.batNeg.x, t.batNeg.y + 0.04, -0.96),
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

    // Update wiper 3D position
    const wx = this.wiperPosToX(this.config.wiperPos);
    this.wiperGroup.position.x = wx;
    this.labelAnchors.wiper.x = wx + 0.14;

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

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownOnCanvas = true;
    this.updatePointerNDC(e);
    if (this.hitTestWiper()) {
      this.isDraggingWiper = true;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);
    if (this.isDraggingWiper) {
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHitPoint)) {
        const nextPos = Number(this.xToWiperPos(this.dragHitPoint.x).toFixed(3));
        if (Math.abs(nextPos - this.config.wiperPos) > 0.002) {
          this.config.wiperPos = nextPos;
          this.syncVisualState(false);
          this.callbacks.onWiperChange(nextPos);
        }
      }
      return;
    }

    const hovered = this.hitTestWiper();
    if (hovered !== this.isHoveringWiper) {
      this.isHoveringWiper = hovered;
      this.stage.renderer.domElement.style.cursor = hovered ? 'grab' : '';
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;
    if (this.isDraggingWiper) {
      this.isDraggingWiper = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = this.isHoveringWiper ? 'grab' : '';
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

        // Visible yet proportional speed so shunt current I_V is visibly slower when Rv >> Rx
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
