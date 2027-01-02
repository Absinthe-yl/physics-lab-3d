import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { solveBulbIvCircuit } from './physics';
import {
  createBaseNameplateTexture,
  createBatteryPanelTexture,
  createBreadboardDeckTexture,
  createBulbGlowSpriteTexture,
  createMeterDialTexture,
  createSilkscreenLabelTexture,
} from './textures';
import {
  BULB_CAMERA_PRESETS,
  BulbCameraPresetId,
  BulbIvConfig,
  BulbIvTelemetry,
} from './types';

export interface BulbIvLabels {
  batteryLabel: ProjectedPoint;
  ammeterLabel: ProjectedPoint;
  voltmeterLabel: ProjectedPoint;
  bulbLabel: ProjectedPoint;
  wiperLabel: ProjectedPoint;
}

export interface BulbIvCallbacks {
  onTelemetry: (telemetry: BulbIvTelemetry) => void;
  onWiperChange: (wiperPos: number) => void;
  onLabels: (labels: BulbIvLabels) => void;
}

type InstrumentId = 'battery' | 'ammeter' | 'voltmeter' | 'bulb' | 'rheostat';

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
  role: 'source' | 'bulb' | 'dividerReturn' | 'voltmeter';
}

const DECK_W = 10.2;
const DECK_D = 5.8;
const DECK_H = 0.24;
const DECK_Y = DECK_H;
const DECK_DRAG_MARGIN = 0.22;

const BACK_ROW_Z = -1.55;
const FRONT_ROW_Z = 1.45;

/**
 * Carefully engineered planar layout so BOTH 分压接法 and 限流接法
 * achieve 100% zero-crossing orthogonal wire routing on the workbench.
 */
const DEFAULT_INSTRUMENT_POS: Record<InstrumentId, { x: number; z: number }> = {
  ammeter: { x: -1.35, z: BACK_ROW_Z },
  voltmeter: { x: 2.45, z: BACK_ROW_Z },
  battery: { x: -3.95, z: FRONT_ROW_Z },
  rheostat: { x: -0.75, z: FRONT_ROW_Z },
  bulb: { x: 3.05, z: FRONT_ROW_Z },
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
  bulbLeft: new THREE.Vector3(-0.65, DECK_Y + 0.24, 0),
  bulbRight: new THREE.Vector3(0.65, DECK_Y + 0.24, 0),
  rhBottomLeft: new THREE.Vector3(-1.27, DECK_Y + 0.22, 0.33),
  rhBottomRight: new THREE.Vector3(1.27, DECK_Y + 0.22, 0.33),
  rhTopLeft: new THREE.Vector3(-1.27, DECK_Y + 0.84, 0),
  rhTopRight: new THREE.Vector3(1.27, DECK_Y + 0.84, 0),
};

/**
 * Builds a clean textbook-style orthogonal rounded-corner 3D curve path
 * with zero-length segment protection.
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

/**
 * Helical tungsten filament arch curve inside the miniature glass bulb.
 */
class TungstenCoilCurve extends THREE.Curve<THREE.Vector3> {
  constructor() {
    super();
  }

  getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    // Arch from x = -0.10 to +0.10 with fine helical coil turns
    const archX = THREE.MathUtils.lerp(-0.105, 0.105, t);
    const archY = 0.08 + Math.sin(t * Math.PI) * 0.145;
    const turns = 11;
    const angle = t * turns * Math.PI * 2;
    const envelope = Math.sin(t * Math.PI);
    const coilR = 0.022 * Math.pow(envelope, 0.35);

    const x = archX;
    const y = archY + Math.cos(angle) * coilR;
    const z = Math.sin(angle) * coilR;
    return target.set(x, y, z);
  }
}

export class BulbIvScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: BulbIvCallbacks;
  private anisotropy: number;

  private config: BulbIvConfig;
  private telemetry: BulbIvTelemetry;

  private instruments = {} as Record<InstrumentId, InstrumentRig>;

  // Analog meters
  private ammeterNeedlePivot!: THREE.Group;
  private voltmeterNeedlePivot!: THREE.Group;
  private ammeterFracCurrent = 0;
  private voltmeterFracCurrent = 0;

  // Incandescent light bulb dynamic visuals
  private filamentMat!: THREE.MeshStandardMaterial;
  private bulbGlassMat!: THREE.MeshPhysicalMaterial;
  private bulbHaloSprite!: THREE.Sprite;
  private bulbHaloMat!: THREE.SpriteMaterial;
  private bulbPointLight!: THREE.PointLight;
  private glowSmooth = 0;

  // Rheostat wiper
  private wiperGroup!: THREE.Group;
  private wiperGlowRing!: THREE.Mesh;
  private wiperHitTargets: THREE.Object3D[] = [];

  // Wires & flowing current beads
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

  private ownedTextures: THREE.Texture[] = [];

  private terminals = {
    batNeg: new THREE.Vector3(),
    batPos: new THREE.Vector3(),
    amPos: new THREE.Vector3(),
    amNeg: new THREE.Vector3(),
    vmPos: new THREE.Vector3(),
    vmNeg: new THREE.Vector3(),
    bulbLeft: new THREE.Vector3(),
    bulbRight: new THREE.Vector3(),
    rhBottomLeft: new THREE.Vector3(),
    rhBottomRight: new THREE.Vector3(),
    rhTopLeft: new THREE.Vector3(),
    rhTopRight: new THREE.Vector3(),
  };

  private labelAnchors = {
    battery: new THREE.Vector3(),
    ammeter: new THREE.Vector3(),
    voltmeter: new THREE.Vector3(),
    bulb: new THREE.Vector3(),
    wiper: new THREE.Vector3(),
  };

  // Direct 3D pointer interaction (wiper top priority, then all 5 instruments)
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

  // Color helpers for incandescent blackbody ramp
  private readonly colCold = new THREE.Color('#475569');
  private readonly colDullRed = new THREE.Color('#c8281e');
  private readonly colWarmOrange = new THREE.Color('#ff8a1f');
  private readonly colIncandescent = new THREE.Color('#fff4cc');
  private readonly colOverBright = new THREE.Color('#ffffff');
  private readonly tmpColor = new THREE.Color();

  private rafId = 0;
  private lastTime = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: BulbIvConfig,
    callbacks: BulbIvCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.telemetry = solveBulbIvCircuit(this.config);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 12.0,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      BULB_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.2,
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
    this.buildLightBulb();
    this.buildSlidingRheostat();
    this.stage.scene.add(this.wiresGroup);

    this.updateWorldAnchors();
    this.syncVisualState(true);
    this.bindEvents();

    this.lastTime = performance.now();
    this.animate(this.lastTime);
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.ownedTextures.push(tex);
    return tex;
  }

  private buildWorkbench(): void {
    const deckTex = this.trackTex(
      createBreadboardDeckTexture(DECK_W, DECK_D, this.anisotropy)
    );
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

    // Strict 1:1 base nameplate displaying ONLY 小电珠伏安特性实验台
    const npW = 2.75;
    const npH = 0.2;
    const npTex = this.trackTex(createBaseNameplateTexture(npW, npH, this.anisotropy));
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

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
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
    const panelTex = this.trackTex(createBatteryPanelTexture(pW, pH, this.anisotropy));
    const frontPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(pW, pH),
      new THREE.MeshStandardMaterial({
        map: panelTex,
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
    const def = DEFAULT_INSTRUMENT_POS[kind];
    group.position.set(def.x, 0, def.z);

    const w = 1.48;
    const d = 1.06;
    const hBack = 1.1;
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
    const dialCenterY = DECK_Y + (hBack + hFront) * 0.5 + 0.015;
    const dialCenterZ = (zTop + zBot) * 0.5 + 0.015;

    const dialGroup = new THREE.Group();
    dialGroup.position.set(0, dialCenterY, dialCenterZ);
    dialGroup.rotation.x = -tiltAngle;

    const maxVal = kind === 'ammeter' ? 0.6 : 5.0;
    const dialTex = this.trackTex(
      createMeterDialTexture(kind, maxVal, dialW, dialH, this.anisotropy)
    );
    const dialMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(dialW, dialH),
      new THREE.MeshStandardMaterial({
        map: dialTex,
        roughness: 0.35,
        metalness: 0.02,
      })
    );
    dialGroup.add(dialMesh);

    const pivot = new THREE.Group();
    pivot.position.set(0, -dialH * 0.36, 0.014);

    const needleLen = Math.min(dialW * 0.42, dialH * 0.72);
    const needleBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, needleLen, 0.008),
      new THREE.MeshStandardMaterial({
        color: kind === 'ammeter' ? '#dc2626' : '#1d4ed8',
        roughness: 0.3,
        metalness: 0.2,
      })
    );
    needleBlade.position.y = needleLen * 0.5;
    pivot.add(needleBlade);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.055, 0.022, 16),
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
      this.ammeterNeedlePivot = pivot;
      this.createBindingPost(LOCAL_TERMINALS.amPos, '#dc2626', group);
      this.createBindingPost(LOCAL_TERMINALS.amNeg, '#1e293b', group);
    } else {
      this.voltmeterNeedlePivot = pivot;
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

  private buildLightBulb(): void {
    const g = new THREE.Group();
    const def = DEFAULT_INSTRUMENT_POS.bulb;
    g.position.set(def.x, 0, def.z);

    // Phenolic socket base
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.66, 0.12, 0.8),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.15 })
    );
    base.position.set(0, DECK_Y + 0.06, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Porcelain lamp holder collar
    const holder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.32, 0.16, 28),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.08 })
    );
    holder.position.set(0, DECK_Y + 0.2, 0);
    holder.castShadow = true;
    g.add(holder);

    // Brass Edison E10 screw collar
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a34a',
      roughness: 0.26,
      metalness: 0.86,
    });
    const screw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 0.22, 24),
      brassMat
    );
    screw.position.set(0, DECK_Y + 0.36, 0);
    screw.castShadow = true;
    g.add(screw);

    // Subtle screw thread rings
    const threadGeo = new THREE.TorusGeometry(0.192, 0.012, 8, 24);
    for (let i = 0; i < 3; i++) {
      const thread = new THREE.Mesh(threadGeo, brassMat);
      thread.rotation.x = Math.PI / 2;
      thread.position.set(0, DECK_Y + 0.30 + i * 0.055, 0);
      g.add(thread);
    }

    // Internal glass pinch stem & twin lead-in support wires
    const stemMat = new THREE.MeshPhysicalMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.45,
      roughness: 0.12,
    });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 0.22, 16), stemMat);
    stem.position.set(0, DECK_Y + 0.54, 0);
    g.add(stem);

    const leadMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.28,
      metalness: 0.88,
    });
    for (const sx of [-1, 1]) {
      const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 10), leadMat);
      lead.position.set(sx * 0.105, DECK_Y + 0.67, 0);
      lead.rotation.z = -sx * 0.16;
      g.add(lead);
    }

    // Coiled tungsten filament inside bulb
    const coilCurve = new TungstenCoilCurve();
    const filamentGeo = new THREE.TubeGeometry(coilCurve, 84, 0.011, 8, false);
    this.filamentMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      emissive: '#000000',
      emissiveIntensity: 0,
      roughness: 0.35,
      metalness: 0.75,
    });
    const filament = new THREE.Mesh(filamentGeo, this.filamentMat);
    filament.position.set(0, DECK_Y + 0.68, 0);
    g.add(filament);

    // Clear glass globe + tapered neck
    this.bulbGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      emissive: '#ffaa33',
      emissiveIntensity: 0,
      transparent: true,
      opacity: 0.32,
      roughness: 0.06,
      metalness: 0.0,
      reflectivity: 0.85,
      depthWrite: false,
    });

    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 32, 24), this.bulbGlassMat);
    globe.position.set(0, DECK_Y + 0.82, 0);
    g.add(globe);

    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.185, 0.2, 24, 1, true),
      this.bulbGlassMat
    );
    neck.position.set(0, DECK_Y + 0.56, 0);
    g.add(neck);

    // Soft volumetric incandescent halo sprite
    const haloTex = this.trackTex(createBulbGlowSpriteTexture());
    this.bulbHaloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: '#ffdf8c',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.bulbHaloSprite = new THREE.Sprite(this.bulbHaloMat);
    this.bulbHaloSprite.position.set(0, DECK_Y + 0.82, 0);
    this.bulbHaloSprite.scale.set(1.5, 1.5, 1);
    g.add(this.bulbHaloSprite);

    // Local warm incandescent point light that moves with the bulb
    this.bulbPointLight = new THREE.PointLight('#ffcf75', 0, 5.2, 1.8);
    this.bulbPointLight.position.set(0, DECK_Y + 0.86, 0);
    g.add(this.bulbPointLight);

    // Copper conductor strips from binding posts to lamp holder
    const stripMat = new THREE.MeshStandardMaterial({
      color: '#d4a34a',
      roughness: 0.3,
      metalness: 0.82,
    });
    for (const sx of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.09), stripMat);
      strip.position.set(sx * 0.44, DECK_Y + 0.13, 0);
      g.add(strip);
    }

    // Silkscreen plaque (strict 1:1 aspect ratio)
    const plW = 0.96;
    const plH = 0.22;
    const plaqueTex = this.trackTex(
      createSilkscreenLabelTexture('小电珠 L', plW, plH, '#b45309', this.anisotropy)
    );
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plW, plH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.5,
      })
    );
    plaque.rotation.x = -Math.PI / 2;
    plaque.position.set(0, DECK_Y + 0.005, 0.6);
    g.add(plaque);

    this.createBindingPost(LOCAL_TERMINALS.bulbLeft, '#dc2626', g);
    this.createBindingPost(LOCAL_TERMINALS.bulbRight, '#1e293b', g);

    this.stage.scene.add(g);
    this.instruments.bulb = {
      id: 'bulb',
      group: g,
      defaultPos: def,
      halfW: 0.83,
      halfD: 0.55,
      hitTargets: [base, holder, screw, globe, plaque],
    };
  }

  private buildSlidingRheostat(): void {
    const g = new THREE.Group();
    const def = DEFAULT_INSTRUMENT_POS.rheostat;
    g.position.set(def.x, 0, def.z);
    const tubeLen = 2.24;

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(2.76, 0.09, 0.8),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.2 })
    );
    base.position.set(0, DECK_Y + 0.045, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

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

    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, tubeLen, 28),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.42, metalness: 0.25 })
    );
    tube.rotation.z = Math.PI / 2;
    tube.position.set(0, DECK_Y + 0.39, 0);
    tube.castShadow = true;
    g.add(tube);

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

    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 2.52, 16),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.16, metalness: 0.92 })
    );
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, WIPER_Y, 0);
    rod.castShadow = true;
    g.add(rod);

    this.createBindingPost(LOCAL_TERMINALS.rhBottomLeft, '#1e293b', g);
    this.createBindingPost(LOCAL_TERMINALS.rhBottomRight, '#dc2626', g);
    this.createBindingPost(LOCAL_TERMINALS.rhTopLeft, '#d97706', g);
    this.createBindingPost(LOCAL_TERMINALS.rhTopRight, '#dc2626', g);

    const plW = 1.32;
    const plH = 0.22;
    const plaqueTex = this.trackTex(
      createSilkscreenLabelTexture('滑动变阻器 Rp', plW, plH, '#0f172a', this.anisotropy)
    );
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plW, plH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.5,
      })
    );
    plaque.rotation.x = -Math.PI / 2;
    plaque.position.set(0, DECK_Y + 0.005, 0.6);
    g.add(plaque);

    // Directly draggable 3D Wiper Slider P (top raycast priority)
    this.wiperGroup = new THREE.Group();
    this.wiperGroup.position.set(this.wiperPosToLocalX(this.config.wiperPos), WIPER_Y, 0);

    const knob = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.24, 0.38),
      new THREE.MeshStandardMaterial({
        color: '#1d4ed8',
        roughness: 0.28,
        metalness: 0.15,
      })
    );
    knob.position.y = 0.07;
    knob.castShadow = true;
    this.wiperGroup.add(knob);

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

    const brush = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.19, 0.1),
      new THREE.MeshStandardMaterial({ color: '#d4a34a', roughness: 0.25, metalness: 0.85 })
    );
    brush.position.y = -0.13;
    this.wiperGroup.add(brush);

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
    const t = THREE.MathUtils.clamp(wiperPos, 0, 1);
    return THREE.MathUtils.lerp(WIPER_LOCAL_X_MIN, WIPER_LOCAL_X_MAX, t);
  }

  private localXToWiperPos(localX: number): number {
    return THREE.MathUtils.clamp(
      (localX - WIPER_LOCAL_X_MIN) / (WIPER_LOCAL_X_MAX - WIPER_LOCAL_X_MIN),
      0,
      1
    );
  }

  private updateWorldAnchors(): void {
    const batP = this.instruments.battery.group.position;
    const amP = this.instruments.ammeter.group.position;
    const vmP = this.instruments.voltmeter.group.position;
    const bulbP = this.instruments.bulb.group.position;
    const rhP = this.instruments.rheostat.group.position;

    this.terminals.batNeg.copy(LOCAL_TERMINALS.batNeg).add(batP);
    this.terminals.batPos.copy(LOCAL_TERMINALS.batPos).add(batP);
    this.terminals.amPos.copy(LOCAL_TERMINALS.amPos).add(amP);
    this.terminals.amNeg.copy(LOCAL_TERMINALS.amNeg).add(amP);
    this.terminals.vmPos.copy(LOCAL_TERMINALS.vmPos).add(vmP);
    this.terminals.vmNeg.copy(LOCAL_TERMINALS.vmNeg).add(vmP);
    this.terminals.bulbLeft.copy(LOCAL_TERMINALS.bulbLeft).add(bulbP);
    this.terminals.bulbRight.copy(LOCAL_TERMINALS.bulbRight).add(bulbP);
    this.terminals.rhBottomLeft.copy(LOCAL_TERMINALS.rhBottomLeft).add(rhP);
    this.terminals.rhBottomRight.copy(LOCAL_TERMINALS.rhBottomRight).add(rhP);
    this.terminals.rhTopLeft.copy(LOCAL_TERMINALS.rhTopLeft).add(rhP);
    this.terminals.rhTopRight.copy(LOCAL_TERMINALS.rhTopRight).add(rhP);

    this.labelAnchors.battery.set(batP.x, DECK_Y + 1.18, batP.z);
    this.labelAnchors.ammeter.set(amP.x, DECK_Y + 1.38, amP.z);
    this.labelAnchors.voltmeter.set(vmP.x, DECK_Y + 1.38, vmP.z);
    this.labelAnchors.bulb.set(bulbP.x, DECK_Y + 1.36, bulbP.z);
    this.labelAnchors.wiper.set(
      rhP.x + this.wiperGroup.position.x + 0.14,
      DECK_Y + 1.18,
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
    });
  }

  /**
   * 100% planar zero-crossing orthogonal rounded wire routing in BOTH
   * 分压接法 (divider) and 限流接法 (limiter), adapting dynamically when any
   * of the 5 instruments is dragged across the workbench.
   */
  private rebuildWiresIfNeeded(force = false): void {
    const sig = `${this.config.wiringMode}`;
    if (!force && sig === this.wireSignature) return;
    this.wireSignature = sig;

    const savedPhases = force ? this.wireStreams.map((s) => s.beadPhases) : [];
    this.clearWires();

    const t = this.terminals;
    const batP = this.instruments.battery.group.position;
    const rhP = this.instruments.rheostat.group.position;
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

    const zInnerFront = Math.min(
      DECK_D / 2 - 0.56,
      Math.max(t.batPos.z + 0.52, t.rhBottomRight.z + 0.44)
    );
    const zOuterFront = Math.min(
      DECK_D / 2 - 0.28,
      Math.max(zInnerFront + 0.28, t.bulbRight.z + 1.05)
    );
    const zMidAmmeter = (t.amNeg.z + t.bulbLeft.z) * 0.5 - 0.05;
    const zBackOfFrontRow = Math.min(batP.z, rhP.z) - 0.84;
    const xOuterLeft = Math.max(-DECK_W / 2 + 0.30, batP.x - 0.85);
    const xGapBatRh = Math.min(t.rhBottomLeft.x - 0.34, rhP.x - 1.62);

    // 1. E(+) -> Rp(bottomRight) along inner front lane (shared by both modes)
    pushWire(
      [
        t.batPos,
        v3(t.batPos.x, t.batPos.y + 0.02, t.batPos.z + 0.28),
        v3(t.batPos.x, LANE_Y, zInnerFront),
        v3(t.rhBottomRight.x, LANE_Y, zInnerFront),
        v3(t.rhBottomRight.x, LANE_Y, t.rhBottomRight.z + 0.22),
        t.rhBottomRight,
      ],
      '#dc2626',
      'source'
    );

    // 2. Rp(topLeft, wiper P) -> A(+) straight up-right (shared by both modes)
    pushWire(
      [
        t.rhTopLeft,
        v3(t.rhTopLeft.x, t.rhTopLeft.y, t.rhTopLeft.z - 0.32),
        v3(t.rhTopLeft.x, LANE_Y, zMidAmmeter + 0.16),
        v3(t.amPos.x, LANE_Y, zMidAmmeter + 0.16),
        v3(t.amPos.x, t.amPos.y, t.amPos.z + 0.24),
        t.amPos,
      ],
      '#dc2626',
      'bulb'
    );

    // 3. A(-) -> L(left) cleanly right-down between A and V (shared by both modes)
    pushWire(
      [
        t.amNeg,
        v3(t.amNeg.x, t.amNeg.y, t.amNeg.z + 0.24),
        v3(t.amNeg.x, LANE_Y, zMidAmmeter),
        v3(t.bulbLeft.x - 0.14, LANE_Y, zMidAmmeter),
        v3(t.bulbLeft.x - 0.14, LANE_Y, t.bulbLeft.z),
        t.bulbLeft,
      ],
      '#dc2626',
      'bulb'
    );

    // 4. L(right) -> E(-) along outer front edge completely outside Wire 1 (shared)
    pushWire(
      [
        t.bulbRight,
        v3(t.bulbRight.x, LANE_Y, t.bulbRight.z + 0.34),
        v3(t.bulbRight.x, LANE_Y, zOuterFront),
        v3(t.batNeg.x, LANE_Y, zOuterFront),
        v3(t.batNeg.x, t.batNeg.y + 0.02, t.batNeg.z + 0.32),
        t.batNeg,
      ],
      '#334155',
      'bulb'
    );

    // 5. V(+) -> L(left) (ammeter external connection, strictly right of Wire 3)
    pushWire(
      [
        t.vmPos,
        v3(t.vmPos.x, t.vmPos.y, t.vmPos.z + 0.24),
        v3(t.vmPos.x, V_LANE_Y, t.vmPos.z + 0.56),
        v3(t.bulbLeft.x + 0.06, V_LANE_Y, t.vmPos.z + 0.56),
        v3(t.bulbLeft.x + 0.06, V_LANE_Y, t.bulbLeft.z - 0.28),
        t.bulbLeft,
      ],
      '#2563eb',
      'voltmeter'
    );

    // 6. V(-) -> L(right) straight down on the far right (zero crossings)
    pushWire(
      [
        t.vmNeg,
        v3(t.vmNeg.x, t.vmNeg.y, t.vmNeg.z + 0.24),
        v3(t.vmNeg.x, V_LANE_Y, t.vmNeg.z + 0.56),
        v3(t.bulbRight.x, V_LANE_Y, t.vmNeg.z + 0.56),
        v3(t.bulbRight.x, V_LANE_Y, t.bulbRight.z - 0.28),
        t.bulbRight,
      ],
      '#0284c7',
      'voltmeter'
    );

    // 7. 分压接法 ONLY: Rp(bottomLeft) -> around back of battery -> E(-) (zero crossings!)
    if (this.config.wiringMode === 'divider') {
      pushWire(
        [
          t.rhBottomLeft,
          v3(xGapBatRh, LANE_Y, t.rhBottomLeft.z),
          v3(xGapBatRh, LANE_Y, zBackOfFrontRow),
          v3(xOuterLeft, LANE_Y, zBackOfFrontRow),
          v3(xOuterLeft, LANE_Y, t.batNeg.z),
          v3(xOuterLeft, t.batNeg.y + 0.02, t.batNeg.z),
          t.batNeg,
        ],
        '#475569',
        'dividerReturn'
      );
    }
  }

  private applyBulbGlow(glow: number): void {
    const g = THREE.MathUtils.clamp(glow, 0, 1.25);

    if (g < 0.04) {
      this.filamentMat.color.copy(this.colCold);
      this.filamentMat.emissive.set('#000000');
      this.filamentMat.emissiveIntensity = 0;
    } else if (g < 0.25) {
      const k = (g - 0.04) / 0.21;
      this.tmpColor.copy(this.colCold).lerp(this.colDullRed, k);
      this.filamentMat.color.copy(this.tmpColor);
      this.filamentMat.emissive.copy(this.colDullRed);
      this.filamentMat.emissiveIntensity = k * 1.4;
    } else if (g < 0.62) {
      const k = (g - 0.25) / 0.37;
      this.tmpColor.copy(this.colDullRed).lerp(this.colWarmOrange, k);
      this.filamentMat.color.copy(this.tmpColor);
      this.filamentMat.emissive.copy(this.tmpColor);
      this.filamentMat.emissiveIntensity = 1.4 + k * 2.2;
    } else if (g < 1.0) {
      const k = (g - 0.62) / 0.38;
      this.tmpColor.copy(this.colWarmOrange).lerp(this.colIncandescent, k);
      this.filamentMat.color.copy(this.tmpColor);
      this.filamentMat.emissive.copy(this.tmpColor);
      this.filamentMat.emissiveIntensity = 3.6 + k * 3.4;
    } else {
      const k = Math.min(1, (g - 1.0) / 0.25);
      this.tmpColor.copy(this.colIncandescent).lerp(this.colOverBright, k);
      this.filamentMat.color.copy(this.tmpColor);
      this.filamentMat.emissive.copy(this.tmpColor);
      this.filamentMat.emissiveIntensity = 7.0 + k * 2.4;
    }

    // Glass subtle warm internal scatter
    this.bulbGlassMat.emissive.copy(this.filamentMat.emissive);
    this.bulbGlassMat.emissiveIntensity = Math.max(0, (g - 0.1) * 0.42);

    // Volumetric halo sprite
    const haloAlpha = THREE.MathUtils.clamp((g - 0.08) * 0.92, 0, 0.95);
    this.bulbHaloMat.opacity = haloAlpha;
    if (g < 0.45) {
      this.bulbHaloMat.color.set('#ff8833');
    } else if (g < 0.85) {
      this.bulbHaloMat.color.set('#ffcf66');
    } else {
      this.bulbHaloMat.color.set('#fff3c4');
    }
    const haloScale = 0.6 + g * 1.45;
    this.bulbHaloSprite.scale.set(haloScale, haloScale, 1);

    // Local warm light
    this.bulbPointLight.intensity = Math.pow(Math.max(0, g), 1.5) * 4.2;
    this.bulbPointLight.color.copy(this.bulbHaloMat.color);
  }

  private syncVisualState(immediate = false): void {
    this.telemetry = solveBulbIvCircuit(this.config);

    this.wiperGroup.position.x = this.wiperPosToLocalX(this.config.wiperPos);
    this.updateWorldAnchors();

    if (immediate) {
      this.ammeterFracCurrent = THREE.MathUtils.clamp(
        this.telemetry.currentA / this.telemetry.ammeterMaxA,
        0,
        1.04
      );
      this.voltmeterFracCurrent = THREE.MathUtils.clamp(
        this.telemetry.voltageV / this.telemetry.voltmeterMaxV,
        0,
        1.04
      );
      this.glowSmooth = this.telemetry.glowRatio;
      this.applyNeedleAngles();
      this.applyBulbGlow(this.glowSmooth);
    }

    this.rebuildWiresIfNeeded();

    for (const stream of this.wireStreams) {
      for (const bead of stream.beads) {
        bead.visible = this.config.showCurrentBeads;
      }
    }

    this.callbacks.onTelemetry(this.telemetry);
  }

  private applyNeedleAngles(): void {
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
    const ids: InstrumentId[] = ['battery', 'ammeter', 'voltmeter', 'bulb', 'rheostat'];

    for (const id of ids) {
      const rig = this.instruments[id];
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

    // Priority 2: Any of the 5 workbench instruments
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

  public updateConfig(nextConfig: BulbIvConfig): void {
    this.config = { ...nextConfig };
    this.syncVisualState(false);
  }

  public resetInstrumentPositions(): void {
    const ids: InstrumentId[] = ['battery', 'ammeter', 'voltmeter', 'bulb', 'rheostat'];
    for (const id of ids) {
      const rig = this.instruments[id];
      rig.group.position.set(rig.defaultPos.x, 0, rig.defaultPos.z);
    }
    this.updateWorldAnchors();
    this.rebuildWiresIfNeeded(true);
  }

  public setCameraPreset(presetId: BulbCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.max(0, Math.min(0.05, (now - this.lastTime) / 1000));
    this.lastTime = now;

    // Smooth critically damped analog needles & thermal filament glow
    const targetAmFrac = THREE.MathUtils.clamp(
      this.telemetry.currentA / this.telemetry.ammeterMaxA,
      0,
      1.04
    );
    const targetVmFrac = THREE.MathUtils.clamp(
      this.telemetry.voltageV / this.telemetry.voltmeterMaxV,
      0,
      1.04
    );
    const lerpK = 1 - Math.exp(-14 * dt);
    this.ammeterFracCurrent += (targetAmFrac - this.ammeterFracCurrent) * lerpK;
    this.voltmeterFracCurrent += (targetVmFrac - this.voltmeterFracCurrent) * lerpK;
    this.applyNeedleAngles();

    const thermalK = 1 - Math.exp(-10 * dt);
    this.glowSmooth += (this.telemetry.glowRatio - this.glowSmooth) * thermalK;
    this.applyBulbGlow(this.glowSmooth);

    // Wiper hover/drag highlight ring
    const ringMat = this.wiperGlowRing.material as THREE.MeshBasicMaterial;
    const targetRingOpacity = this.isDraggingWiper
      ? 0.72
      : this.isHoveringWiper
        ? 0.42
        : 0.0;
    ringMat.opacity += (targetRingOpacity - ringMat.opacity) * Math.min(1, dt * 12);

    // Flowing current beads along wires proportional to branch currents
    if (this.config.showCurrentBeads) {
      const iRef = Math.max(0.15, this.telemetry.sourceCurrentA);
      for (const stream of this.wireStreams) {
        let branchI = this.telemetry.sourceCurrentA;
        if (stream.role === 'bulb') {
          branchI = this.telemetry.currentA;
        } else if (stream.role === 'dividerReturn') {
          branchI =
            this.config.wiperPos <= 1e-4
              ? this.telemetry.sourceCurrentA
              : this.telemetry.leftBranchCurrentA;
        } else if (stream.role === 'voltmeter') {
          branchI = this.telemetry.voltageV > 0.02 ? 0.04 * (this.telemetry.voltageV / 4.5) : 0;
        }

        const rel = THREE.MathUtils.clamp(branchI / iRef, 0.05, 1.25);
        const speed = branchI > 1e-4 ? 0.14 + 0.36 * Math.pow(rel, 0.45) : 0;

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

    const cam = this.stage.camera;
    const el = this.container;
    this.callbacks.onLabels({
      batteryLabel: projectWorldToScreen(this.labelAnchors.battery, cam, el),
      ammeterLabel: projectWorldToScreen(this.labelAnchors.ammeter, cam, el),
      voltmeterLabel: projectWorldToScreen(this.labelAnchors.voltmeter, cam, el),
      bulbLabel: projectWorldToScreen(this.labelAnchors.bulb, cam, el),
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
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures = [];

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
