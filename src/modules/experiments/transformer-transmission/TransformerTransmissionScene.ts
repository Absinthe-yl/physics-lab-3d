import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { evaluateTransformer } from './physics';
import {
  createAcSourcePanelTexture,
  createBaseNameplateTexture,
  createBulbHaloTexture,
  createComponentPlateTexture,
  createLaminatedCoreTexture,
  createRheostatScaleTexture,
} from './textures';
import {
  TRANSFORMER_CAMERA_PRESETS,
  TransformerCameraPresetId,
  TransformerConfig,
  TransformerTelemetry,
} from './types';

const DECK_Y = 0.28;
const WIRE_Y = DECK_Y + 0.09;

export interface TransformerLabels {
  // Transmission mode labels
  plant: ProjectedPoint;
  stepUp: ProjectedPoint;
  line: ProjectedPoint;
  stepDown: ProjectedPoint;
  userLoad: ProjectedPoint;
  transRheostat: ProjectedPoint;
  // Single transformer mode labels
  singlePrimary: ProjectedPoint;
  singleCore: ProjectedPoint;
  singleSecondary: ProjectedPoint;
  singleRheostat: ProjectedPoint;
}

export interface TransformerSceneCallbacks {
  onTelemetry: (telemetry: TransformerTelemetry) => void;
  onLabels: (labels: TransformerLabels) => void;
  onConfigChange: (patch: Partial<TransformerConfig>) => void;
}

interface LampUnit {
  group: THREE.Group;
  hitMeshes: THREE.Object3D[];
  filamentMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  haloSprite: THREE.Sprite;
  switchLever: THREE.Mesh;
  switchLedMat: THREE.MeshStandardMaterial;
  mode: 'transmission' | 'single';
  index: number;
}

interface RheostatUnit {
  group: THREE.Group;
  wiperGroup: THREE.Group;
  wiperHitbox: THREE.Mesh;
  wiperAccentMat: THREE.MeshStandardMaterial;
  trackMinLocalX: number;
  trackMaxLocalX: number;
  mode: 'transmission' | 'single';
}

interface CoilVisual {
  group: THREE.Group;
  limbX: number;
  centerY: number;
  coilHeight: number;
  coilRadius: number;
  currentTurns: number;
}

interface TransformerRig {
  group: THREE.Group;
  primaryCoil: CoilVisual;
  secondaryCoil: CoilVisual;
  fluxRingMat: THREE.MeshBasicMaterial;
}

interface FlowTrack {
  curve: THREE.CurvePath<THREE.Vector3>;
  markers: THREE.Mesh[];
  phase: number;
  material: THREE.MeshStandardMaterial;
}

function createRoundedPath(
  rawPoints: THREE.Vector3[],
  cornerRadius = 0.14
): THREE.CurvePath<THREE.Vector3> {
  const pts: THREE.Vector3[] = [];
  for (const p of rawPoints) {
    if (pts.length === 0 || pts[pts.length - 1].distanceTo(p) > 1e-3) {
      pts.push(p.clone());
    }
  }
  const path = new THREE.CurvePath<THREE.Vector3>();
  if (pts.length < 2) {
    const p0 = pts[0] ?? new THREE.Vector3(0, WIRE_Y, 0);
    path.add(new THREE.LineCurve3(p0, p0.clone().add(new THREE.Vector3(0.01, 0, 0))));
    return path;
  }

  let cursor = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const v1 = prev.clone().sub(curr);
    const v2 = next.clone().sub(curr);
    const d1 = v1.length();
    const d2 = v2.length();
    if (d1 < 0.04 || d2 < 0.04) {
      if (cursor.distanceTo(curr) > 1e-3) {
        path.add(new THREE.LineCurve3(cursor, curr));
        cursor = curr;
      }
      continue;
    }
    const dir1 = v1.divideScalar(d1);
    const dir2 = v2.divideScalar(d2);
    if (Math.abs(dir1.dot(dir2)) > 0.985) {
      if (cursor.distanceTo(curr) > 1e-3) {
        path.add(new THREE.LineCurve3(cursor, curr));
        cursor = curr;
      }
      continue;
    }
    const r = Math.min(cornerRadius, d1 * 0.42, d2 * 0.42);
    const cornerStart = curr.clone().addScaledVector(dir1, r);
    const cornerEnd = curr.clone().addScaledVector(dir2, r);
    if (cursor.distanceTo(cornerStart) > 1e-3) {
      path.add(new THREE.LineCurve3(cursor, cornerStart));
    }
    path.add(new THREE.QuadraticBezierCurve3(cornerStart, curr, cornerEnd));
    cursor = cornerEnd;
  }

  const last = pts[pts.length - 1];
  if (cursor.distanceTo(last) > 1e-3) {
    path.add(new THREE.LineCurve3(cursor, last));
  }
  return path;
}

function addStaticWire(
  parent: THREE.Object3D,
  points: THREE.Vector3[],
  colorHex: number,
  radius = 0.028,
  cornerRadius = 0.14
): { mesh: THREE.Mesh; path: THREE.CurvePath<THREE.Vector3>; material: THREE.MeshStandardMaterial } {
  const path = createRoundedPath(points, cornerRadius);
  const segs = Math.max(24, points.length * 14);
  const geo = new THREE.TubeGeometry(path, segs, radius, 10, false);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.36,
    metalness: 0.25,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return { mesh, path, material: mat };
}

function createBindingPost(colorHex = 0xd4a24c): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.075, 0.06, 16),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.72 })
  );
  base.position.y = 0.03;
  const stud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.14, 14),
    new THREE.MeshStandardMaterial({ color: 0xe2b85b, roughness: 0.22, metalness: 0.85 })
  );
  stud.position.y = 0.1;
  const nut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.058, 0.055, 14),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.65 })
  );
  nut.position.y = 0.17;
  g.add(base, stud, nut);
  return g;
}

export class TransformerTransmissionScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: TransformerConfig;
  private callbacks: TransformerSceneCallbacks;
  private maxAniso: number;

  private playing = true;
  private speed = 1.0;
  private simPhase = 0;
  private rafId = 0;
  private lastTs = 0;

  private transmissionGroup = new THREE.Group();
  private singleGroup = new THREE.Group();

  // Shared materials / textures for dynamic visual updates
  private coreTexture: THREE.CanvasTexture;
  private haloTexture: THREE.CanvasTexture;
  private copperMat: THREE.MeshStandardMaterial;
  private copperSecondaryMat: THREE.MeshStandardMaterial;

  // Dynamic visual handles
  private stepUpRig!: TransformerRig;
  private stepDownRig!: TransformerRig;
  private singleRig!: TransformerRig;
  private transmissionLineMats: THREE.MeshStandardMaterial[] = [];
  private generatorRotor!: THREE.Mesh;

  private transLamps: LampUnit[] = [];
  private singleLamps: LampUnit[] = [];
  private transRheostat!: RheostatUnit;
  private singleRheostat!: RheostatUnit;

  // Animated current flow tracks
  private transPrimaryTracks: FlowTrack[] = [];
  private transLineTracks: FlowTrack[] = [];
  private transUserTracks: FlowTrack[] = [];
  private singlePrimaryTracks: FlowTrack[] = [];
  private singleSecondaryTracks: FlowTrack[] = [];

  // Pointer interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private dragIntersect = new THREE.Vector3();
  private activeDragRheostat: RheostatUnit | null = null;
  private pointerDownInsideCanvas = false;
  private pointerDownClient = { x: 0, y: 0 };
  private hoveredInteractive = false;

  // Cached telemetry
  private telemetry: TransformerTelemetry;

  // Reusable world vectors for 2D label projection
  private tmpV = new THREE.Vector3();
  private hiddenPoint: ProjectedPoint = { x: 0, y: 0, visible: false };

  constructor(
    container: HTMLElement,
    initialConfig: TransformerConfig,
    callbacks: TransformerSceneCallbacks
  ) {
    this.container = container;
    this.config = {
      ...initialConfig,
      userBulbs: [...initialConfig.userBulbs] as [boolean, boolean, boolean, boolean],
      singleBulbs: [...initialConfig.singleBulbs] as [boolean, boolean, boolean],
    };
    this.callbacks = callbacks;
    this.telemetry = evaluateTransformer(this.config);

    this.stage = createStudioStage(container, {
      fov: 33,
      shadowExtent: 12,
      gridSize: 96,
      gridDivisions: 96,
    });
    this.maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      TRANSFORMER_CAMERA_PRESETS,
      'overview',
      {
        minDistance: 4.5,
        maxDistance: 34,
        minHorizontalHalfSpan: 7.4,
      }
    );

    this.coreTexture = createLaminatedCoreTexture(this.maxAniso);
    this.haloTexture = createBulbHaloTexture();
    this.copperMat = new THREE.MeshStandardMaterial({
      color: 0xc86d3b,
      roughness: 0.28,
      metalness: 0.82,
    });
    this.copperSecondaryMat = new THREE.MeshStandardMaterial({
      color: 0xd98042,
      roughness: 0.26,
      metalness: 0.84,
    });

    this.buildBasePlinth();
    this.buildTransmissionApparatus();
    this.buildSingleTransformerApparatus();

    this.stage.scene.add(this.transmissionGroup);
    this.stage.scene.add(this.singleGroup);

    this.applyConfigVisuals();
    this.bindEvents();

    this.lastTs = performance.now();
    this.tick(this.lastTs);
  }

  private buildBasePlinth(): void {
    const plinthW = 14.8;
    const plinthH = DECK_Y;
    const plinthD = 4.9;

    const plinth = new THREE.Mesh(
      new RoundedBoxGeometry(plinthW, plinthH, plinthD, 4, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0xe6eaf0,
        roughness: 0.72,
        metalness: 0.08,
      })
    );
    plinth.position.set(0, plinthH / 2, 0);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    this.stage.scene.add(plinth);

    // Subtle dark trim strip along front edge
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(plinthW - 0.16, 0.035, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.35 })
    );
    trim.position.set(0, plinthH - 0.02, plinthD / 2 - 0.01);
    this.stage.scene.add(trim);

    // Strictly 1:1 aspect ratio anodized nameplate (ONLY model title)
    const plateW = 3.9;
    const plateH = 0.22;
    const plateTex = createBaseNameplateTexture(plateW, plateH, this.maxAniso);
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.38,
        metalness: 0.22,
      })
    );
    plate.position.set(0, plinthH * 0.5, plinthD / 2 + 0.008);
    this.stage.scene.add(plate);
  }

  private buildAcSourceUnit(
    x: number,
    z: number,
    label: string,
    withRotor: boolean
  ): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, DECK_Y, z);

    const w = 1.45;
    const h = 1.5;
    const d = 1.38;

    const body = new THREE.Mesh(
      new RoundedBoxGeometry(w, h, d, 4, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.42,
        metalness: 0.12,
      })
    );
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Dark top bezel cap
    const cap = new THREE.Mesh(
      new RoundedBoxGeometry(w + 0.04, 0.1, d + 0.04, 3, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.28 })
    );
    cap.position.y = h + 0.03;
    cap.castShadow = true;
    g.add(cap);

    // 1:1 front face panel
    const panelW = 1.2;
    const panelH = 1.26;
    const panelTex = createAcSourcePanelTexture(label, panelW, panelH, this.maxAniso);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(panelW, panelH),
      new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.35, metalness: 0.06 })
    );
    panel.position.set(0, h / 2, d / 2 + 0.006);
    g.add(panel);

    if (withRotor) {
      // Top turbine / generator housing accent
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.72, 24),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.34, metalness: 0.65 })
      );
      drum.rotation.z = Math.PI / 2;
      drum.position.set(0, h + 0.36, 0);
      drum.castShadow = true;
      g.add(drum);

      const rotor = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.44, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.5 })
      );
      rotor.position.set(0.4, h + 0.36, 0);
      g.add(rotor);
      this.generatorRotor = rotor;
    }

    // Two right-side binding posts
    const postBack = createBindingPost(0x2563eb);
    postBack.rotation.z = -Math.PI / 2;
    postBack.position.set(w / 2, 0.24, -0.45);
    const postFront = createBindingPost(0xdc2626);
    postFront.rotation.z = -Math.PI / 2;
    postFront.position.set(w / 2, 0.24, 0.45);
    g.add(postBack, postFront);

    return g;
  }

  private buildTransformerRig(options: {
    x: number;
    z: number;
    width: number;
    height: number;
    depth: number;
    barThick: number;
    plateTitle: string;
    plateSub: string | null;
    accentColor: string;
    hvSide?: 'left' | 'right' | 'none';
  }): TransformerRig {
    const { x, z, width, height, depth, barThick, plateTitle, plateSub, accentColor, hvSide = 'none' } =
      options;
    const g = new THREE.Group();
    g.position.set(x, DECK_Y, z);

    // Insulating plinth base
    const baseH = 0.14;
    const base = new THREE.Mesh(
      new RoundedBoxGeometry(width + 0.36, baseH, depth + 0.62, 3, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.2 })
    );
    base.position.y = baseH / 2;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Laminated silicon-steel closed core ("口" shape)
    const coreMat = new THREE.MeshStandardMaterial({
      map: this.coreTexture,
      color: 0x64748b,
      roughness: 0.42,
      metalness: 0.72,
    });
    const innerH = height - barThick * 2;
    const limbOffsetX = width / 2 - barThick / 2;
    const coreBaseY = baseH;

    const topBar = new THREE.Mesh(
      new RoundedBoxGeometry(width, barThick, depth, 2, 0.02),
      coreMat
    );
    topBar.position.y = coreBaseY + height - barThick / 2;
    topBar.castShadow = true;

    const botBar = new THREE.Mesh(
      new RoundedBoxGeometry(width, barThick, depth, 2, 0.02),
      coreMat
    );
    botBar.position.y = coreBaseY + barThick / 2;
    botBar.castShadow = true;

    const leftLimb = new THREE.Mesh(
      new THREE.BoxGeometry(barThick, innerH + 0.02, depth),
      coreMat
    );
    leftLimb.position.set(-limbOffsetX, coreBaseY + height / 2, 0);
    leftLimb.castShadow = true;

    const rightLimb = new THREE.Mesh(
      new THREE.BoxGeometry(barThick, innerH + 0.02, depth),
      coreMat
    );
    rightLimb.position.set(limbOffsetX, coreBaseY + height / 2, 0);
    rightLimb.castShadow = true;

    g.add(topBar, botBar, leftLimb, rightLimb);

    // Subtle pulsing magnetic flux loop outline on front of core
    const fluxMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.5,
    });
    const fx = limbOffsetX;
    const fyBot = coreBaseY + barThick / 2;
    const fyTop = coreBaseY + height - barThick / 2;
    const fz = depth / 2 + 0.012;
    const fluxPts = [
      new THREE.Vector3(-fx, fyBot, fz),
      new THREE.Vector3(fx, fyBot, fz),
      new THREE.Vector3(fx, fyTop, fz),
      new THREE.Vector3(-fx, fyTop, fz),
      new THREE.Vector3(-fx, fyBot, fz),
    ];
    const fluxPath = createRoundedPath(fluxPts, 0.08);
    const fluxTube = new THREE.Mesh(
      new THREE.TubeGeometry(fluxPath, 44, 0.016, 8, false),
      fluxMat
    );
    g.add(fluxTube);

    // Front 1:1 component badge on plinth front
    const pW = Math.min(width + 0.12, 1.55);
    const pH = 0.26;
    const plateTex = createComponentPlateTexture(
      plateTitle,
      plateSub,
      pW,
      pH,
      accentColor,
      this.maxAniso
    );
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(pW, pH),
      new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35, metalness: 0.15 })
    );
    plate.position.set(0, 0.18, (depth + 0.62) / 2 + 0.01);
    plate.rotation.x = -0.35;
    g.add(plate);

    // Optional porcelain HV bushings on step-up right / step-down left
    if (hvSide !== 'none') {
      const sign = hvSide === 'right' ? 1 : -1;
      const bx = sign * (width / 2 + 0.12);
      for (const bz of [-0.62, 0.62]) {
        const bushingGroup = new THREE.Group();
        bushingGroup.position.set(bx, coreBaseY + height - 0.32, bz);
        const ceramicMat = new THREE.MeshStandardMaterial({
          color: 0xf1f5f9,
          roughness: 0.24,
          metalness: 0.05,
        });
        for (let r = 0; r < 3; r++) {
          const shed = new THREE.Mesh(
            new THREE.CylinderGeometry(0.085, 0.1, 0.045, 16),
            ceramicMat
          );
          shed.position.y = r * 0.075;
          bushingGroup.add(shed);
        }
        const tip = new THREE.Mesh(
          new THREE.SphereGeometry(0.045, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0xe2b85b, roughness: 0.22, metalness: 0.85 })
        );
        tip.position.y = 0.23;
        bushingGroup.add(tip);
        g.add(bushingGroup);
      }
    }

    // Coil containers
    const coilHeight = innerH * 0.84;
    const coilCenterY = coreBaseY + height / 2;
    const coilRadius = Math.max(barThick, depth) * 0.66;

    const primaryGroup = new THREE.Group();
    const secondaryGroup = new THREE.Group();
    g.add(primaryGroup, secondaryGroup);

    const primaryCoil: CoilVisual = {
      group: primaryGroup,
      limbX: -limbOffsetX,
      centerY: coilCenterY,
      coilHeight,
      coilRadius,
      currentTurns: 0,
    };
    const secondaryCoil: CoilVisual = {
      group: secondaryGroup,
      limbX: limbOffsetX,
      centerY: coilCenterY,
      coilHeight,
      coilRadius,
      currentTurns: 0,
    };

    return { group: g, primaryCoil, secondaryCoil, fluxRingMat: fluxMat };
  }

  private updateCoilTurns(
    coil: CoilVisual,
    visualTurns: number,
    mat: THREE.MeshStandardMaterial
  ): void {
    const count = Math.max(4, Math.min(22, Math.round(visualTurns)));
    if (coil.currentTurns === count) return;
    coil.currentTurns = count;

    while (coil.group.children.length > 0) {
      const child = coil.group.children.pop()!;
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }

    const tubeR = Math.min(0.036, (coil.coilHeight / count) * 0.38);
    const geo = new THREE.TorusGeometry(coil.coilRadius, tubeR, 10, 24);
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0.5 : i / (count - 1);
      const y = coil.centerY - coil.coilHeight / 2 + frac * coil.coilHeight;
      const ring = new THREE.Mesh(geo, mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(coil.limbX, y, 0);
      ring.castShadow = true;
      coil.group.add(ring);
    }
  }

  private buildTransmissionTower(x: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, DECK_Y, 0);

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.44,
      metalness: 0.65,
    });
    const darkFootMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.6,
      metalness: 0.3,
    });

    // Concrete/metal footing pad
    const pad = new THREE.Mesh(
      new RoundedBoxGeometry(0.76, 0.1, 0.76, 2, 0.02),
      darkFootMat
    );
    pad.position.y = 0.05;
    pad.receiveShadow = true;
    g.add(pad);

    const towerH = 2.78;
    const baseHalf = 0.28;
    const topHalf = 0.09;

    // 4 tapered truss corner legs
    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (const [sx, sz] of corners) {
      const p0 = new THREE.Vector3(sx * baseHalf, 0.08, sz * baseHalf);
      const p1 = new THREE.Vector3(sx * topHalf, towerH, sz * topHalf);
      const len = p0.distanceTo(p1);
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.028, len, 8),
        steelMat
      );
      leg.position.copy(p0).lerp(p1, 0.5);
      leg.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        p1.clone().sub(p0).normalize()
      );
      leg.castShadow = true;
      g.add(leg);
    }

    // Horizontal & diagonal lattice braces at 4 levels
    const levels = [0.65, 1.3, 1.95, 2.55];
    for (const y of levels) {
      const t = y / towerH;
      const half = THREE.MathUtils.lerp(baseHalf, topHalf, t);
      const braceGeoX = new THREE.BoxGeometry(half * 2, 0.024, 0.024);
      const braceGeoZ = new THREE.BoxGeometry(0.024, 0.024, half * 2);

      const bFront = new THREE.Mesh(braceGeoX, steelMat);
      bFront.position.set(0, y, half);
      const bBack = new THREE.Mesh(braceGeoX, steelMat);
      bBack.position.set(0, y, -half);
      const bLeft = new THREE.Mesh(braceGeoZ, steelMat);
      bLeft.position.set(-half, y, 0);
      const bRight = new THREE.Mesh(braceGeoZ, steelMat);
      bRight.position.set(half, y, 0);
      g.add(bFront, bBack, bLeft, bRight);
    }

    // Top spire tip
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.24, 4),
      steelMat
    );
    spire.position.y = towerH + 0.12;
    g.add(spire);

    // Cross-arm spanning Z = -0.82 to +0.82 at y = 2.48
    const crossArmY = 2.48;
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.07, 1.66),
      steelMat
    );
    arm.position.set(0, crossArmY, 0);
    arm.castShadow = true;
    g.add(arm);

    // Hanging ceramic disc insulator strings at z = ±0.62
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.22,
      metalness: 0.1,
    });
    for (const sz of [-0.62, 0.62]) {
      for (let d = 0; d < 3; d++) {
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.08, 0.032, 14),
          ceramicMat
        );
        disc.position.set(0, crossArmY - 0.08 - d * 0.065, sz);
        g.add(disc);
      }
      const clamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.038, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.7 })
      );
      clamp.position.set(0, crossArmY - 0.29, sz);
      g.add(clamp);
    }

    return g;
  }

  private buildLampUnit(
    x: number,
    z: number,
    mode: 'transmission' | 'single',
    index: number
  ): LampUnit {
    const g = new THREE.Group();
    g.position.set(x, DECK_Y, z);

    // Clean cylindrical lamp base
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.27, 0.12, 22),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.3 })
    );
    base.position.y = 0.06;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Brass screw collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.12, 0.14, 18),
      new THREE.MeshStandardMaterial({ color: 0xd4a24c, roughness: 0.26, metalness: 0.8 })
    );
    collar.position.y = 0.18;
    g.add(collar);

    // Glowing filament arch
    const filamentMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xffa62b,
      emissiveIntensity: 0.2,
      roughness: 0.25,
      metalness: 0.4,
    });
    const filament = new THREE.Mesh(
      new THREE.TorusGeometry(0.065, 0.014, 8, 16, Math.PI),
      filamentMat
    );
    filament.position.y = 0.33;
    g.add(filament);

    // Glass bulb globe
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff8e7,
      emissive: 0xffb703,
      emissiveIntensity: 0.05,
      roughness: 0.1,
      metalness: 0.0,
      transmission: 0.55,
      transparent: true,
      opacity: 0.86,
    });
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 18), glassMat);
    globe.position.y = 0.41;
    globe.castShadow = true;
    g.add(globe);

    // Warm halo sprite
    const haloMat = new THREE.SpriteMaterial({
      map: this.haloTexture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.position.y = 0.41;
    haloSprite.scale.set(0.95, 0.95, 1);
    g.add(haloSprite);

    // Integrated front rocker switch for direct click toggle
    const switchHousing = new THREE.Mesh(
      new RoundedBoxGeometry(0.22, 0.08, 0.18, 2, 0.015),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4, metalness: 0.08 })
    );
    switchHousing.position.set(0, 0.04, 0.34);
    g.add(switchHousing);

    const switchLever = new THREE.Mesh(
      new RoundedBoxGeometry(0.11, 0.09, 0.1, 2, 0.015),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.2 })
    );
    switchLever.position.set(0, 0.09, 0.34);
    g.add(switchLever);

    const switchLedMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.8,
      roughness: 0.25,
    });
    const switchLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.025, 0.025),
      switchLedMat
    );
    switchLed.position.set(0, 0.09, 0.42);
    g.add(switchLed);

    // Generous invisible click hitbox covering bulb + switch
    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.72, 0.82),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.set(0, 0.36, 0.12);
    g.add(hitbox);

    return {
      group: g,
      hitMeshes: [hitbox, globe, switchLever, switchHousing],
      filamentMat,
      glassMat,
      haloSprite,
      switchLever,
      switchLedMat,
      mode,
      index,
    };
  }

  private buildRheostatUnit(
    x: number,
    z: number,
    trackLen: number,
    mode: 'transmission' | 'single'
  ): RheostatUnit {
    const g = new THREE.Group();
    g.position.set(x, DECK_Y, z);

    const halfTrack = trackLen / 2;

    // Two cast metal end-stands
    const standMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.45,
      metalness: 0.55,
    });
    for (const sx of [-halfTrack - 0.14, halfTrack + 0.14]) {
      const stand = new THREE.Mesh(
        new RoundedBoxGeometry(0.14, 0.56, 0.52, 2, 0.02),
        standMat
      );
      stand.position.set(sx, 0.28, 0);
      stand.castShadow = true;
      stand.receiveShadow = true;
      g.add(stand);
    }

    // Porcelain resistance tube wrapped with fine wire
    const coreCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, trackLen + 0.16, 22),
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.48,
        metalness: 0.62,
      })
    );
    coreCyl.rotation.z = Math.PI / 2;
    coreCyl.position.y = 0.27;
    coreCyl.castShadow = true;
    g.add(coreCyl);

    // Subtle wire coil rings along tube
    const coilRingGeo = new THREE.TorusGeometry(0.164, 0.008, 6, 18);
    const coilRingMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.35,
      metalness: 0.78,
    });
    const ringCount = 22;
    for (let i = 0; i < ringCount; i++) {
      const rx = -halfTrack + (i / (ringCount - 1)) * trackLen;
      const r = new THREE.Mesh(coilRingGeo, coilRingMat);
      r.rotation.y = Math.PI / 2;
      r.position.set(rx, 0.27, 0);
      g.add(r);
    }

    // Top chrome slide rod
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, trackLen + 0.28, 14),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.92 })
    );
    rod.rotation.z = Math.PI / 2;
    rod.position.y = 0.56;
    rod.castShadow = true;
    g.add(rod);

    // Front 1:1 scale plate (10 – 100 Ω)
    const scaleW = trackLen + 0.18;
    const scaleH = 0.22;
    const scaleTex = createRheostatScaleTexture(scaleW, scaleH, this.maxAniso);
    const scalePlate = new THREE.Mesh(
      new THREE.PlaneGeometry(scaleW, scaleH),
      new THREE.MeshStandardMaterial({ map: scaleTex, roughness: 0.35, metalness: 0.05 })
    );
    scalePlate.position.set(0, 0.06, 0.36);
    scalePlate.rotation.x = -Math.PI / 3;
    g.add(scalePlate);

    // Binding posts at left & right ends
    const leftPost = createBindingPost(0xdc2626);
    leftPost.position.set(-halfTrack - 0.14, 0.54, 0.16);
    const rightPost = createBindingPost(0x2563eb);
    rightPost.position.set(halfTrack + 0.14, 0.54, 0.16);
    g.add(leftPost, rightPost);

    // Draggable wiper slider carriage
    const wiperGroup = new THREE.Group();
    wiperGroup.position.set(0, 0.56, 0);

    const wiperBody = new THREE.Mesh(
      new RoundedBoxGeometry(0.26, 0.2, 0.32, 3, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.36, metalness: 0.25 })
    );
    wiperBody.castShadow = true;
    wiperGroup.add(wiperBody);

    // Tactile top grip knob with sky-blue accent
    const wiperAccentMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0284c7,
      emissiveIntensity: 0.15,
      roughness: 0.28,
      metalness: 0.3,
    });
    const knob = new THREE.Mesh(
      new RoundedBoxGeometry(0.22, 0.11, 0.24, 3, 0.03),
      wiperAccentMat
    );
    knob.position.y = 0.14;
    knob.castShadow = true;
    wiperGroup.add(knob);

    // Contact brush touching resistance tube
    const brush = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.15, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xe2b85b, roughness: 0.25, metalness: 0.85 })
    );
    brush.position.y = -0.14;
    wiperGroup.add(brush);

    // Generous hitbox for effortless mouse/touch grabbing
    const wiperHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.52, 0.56),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    wiperHitbox.position.y = 0.04;
    wiperGroup.add(wiperHitbox);

    g.add(wiperGroup);

    return {
      group: g,
      wiperGroup,
      wiperHitbox,
      wiperAccentMat,
      trackMinLocalX: -halfTrack + 0.06,
      trackMaxLocalX: halfTrack - 0.06,
      mode,
    };
  }

  private createFlowTrack(
    parent: THREE.Object3D,
    curve: THREE.CurvePath<THREE.Vector3>,
    dotCount: number,
    colorHex: number,
    dotRadius = 0.046
  ): FlowTrack {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const geo = new THREE.SphereGeometry(dotRadius, 10, 10);
    const markers: THREE.Mesh[] = [];
    for (let i = 0; i < dotCount; i++) {
      const m = new THREE.Mesh(geo, mat);
      parent.add(m);
      markers.push(m);
    }
    return { curve, markers, phase: 0, material: mat };
  }

  private buildTransmissionApparatus(): void {
    const g = this.transmissionGroup;

    // 1. Power Station (left, x = -5.75)
    const plant = this.buildAcSourceUnit(-5.75, 0, '交流发电站', true);
    g.add(plant);

    // 2. Step-Up Transformer (x = -3.45)
    this.stepUpRig = this.buildTransformerRig({
      x: -3.45,
      z: 0,
      width: 1.56,
      height: 1.52,
      depth: 0.5,
      barThick: 0.25,
      plateTitle: '升压变压器',
      plateSub: null,
      accentColor: '#0284c7',
      hvSide: 'right',
    });
    g.add(this.stepUpRig.group);

    // Primary connecting wires (Plant -> Step-Up, zero crossing!)
    const pBack = addStaticWire(
      g,
      [
        new THREE.Vector3(-5.02, DECK_Y + 0.24, -0.45),
        new THREE.Vector3(-4.26, DECK_Y + 0.24, -0.45),
      ],
      0x2563eb
    );
    const pFront = addStaticWire(
      g,
      [
        new THREE.Vector3(-5.02, DECK_Y + 0.24, 0.45),
        new THREE.Vector3(-4.26, DECK_Y + 0.24, 0.45),
      ],
      0xdc2626
    );
    this.transPrimaryTracks.push(
      this.createFlowTrack(g, pFront.path, 3, 0xfbbf24, 0.044),
      this.createFlowTrack(g, pBack.path, 3, 0x38bdf8, 0.044)
    );

    // 3. Two High-Voltage Transmission Towers (x = -1.35 and x = +1.35)
    g.add(this.buildTransmissionTower(-1.35));
    g.add(this.buildTransmissionTower(1.35));

    // 4. Step-Down Transformer (x = +3.45)
    this.stepDownRig = this.buildTransformerRig({
      x: 3.45,
      z: 0,
      width: 1.56,
      height: 1.52,
      depth: 0.5,
      barThick: 0.25,
      plateTitle: '降压变压器',
      plateSub: null,
      accentColor: '#10b981',
      hvSide: 'left',
    });
    g.add(this.stepDownRig.group);

    // High-voltage overhead twin transmission lines (z = -0.62 and z = +0.62, zero crossing)
    const bushingY = DECK_Y + 0.14 + 1.52 - 0.32 + 0.23; // 1.85
    const towerAttachY = DECK_Y + 2.48 - 0.29; // 2.47
    const sagY = towerAttachY - 0.28;

    for (const sz of [-0.62, 0.62]) {
      const hvPath = new THREE.CurvePath<THREE.Vector3>();
      const p0 = new THREE.Vector3(-2.55, bushingY, sz);
      const p1 = new THREE.Vector3(-1.35, towerAttachY, sz);
      const pMid = new THREE.Vector3(0, sagY, sz);
      const p2 = new THREE.Vector3(1.35, towerAttachY, sz);
      const p3 = new THREE.Vector3(2.55, bushingY, sz);

      hvPath.add(
        new THREE.QuadraticBezierCurve3(
          p0,
          new THREE.Vector3(-1.95, (bushingY + towerAttachY) * 0.5 - 0.12, sz),
          p1
        )
      );
      hvPath.add(new THREE.QuadraticBezierCurve3(p1, pMid, p2));
      hvPath.add(
        new THREE.QuadraticBezierCurve3(
          p2,
          new THREE.Vector3(1.95, (bushingY + towerAttachY) * 0.5 - 0.12, sz),
          p3
        )
      );

      const lineMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        emissive: 0xef4444,
        emissiveIntensity: 0,
        roughness: 0.32,
        metalness: 0.72,
      });
      const lineMesh = new THREE.Mesh(
        new THREE.TubeGeometry(hvPath, 64, 0.028, 10, false),
        lineMat
      );
      lineMesh.castShadow = true;
      g.add(lineMesh);
      this.transmissionLineMats.push(lineMat);

      this.transLineTracks.push(
        this.createFlowTrack(g, hvPath, 9, sz > 0 ? 0xfbbf24 : 0x38bdf8, 0.05)
      );
    }

    // 5. User Load Area (x = +4.7 to +6.7): 4 parallel lamps + 1 draggable rheostat
    const lampXs = [4.98, 5.52, 6.06, 6.6];
    const lampZ = -1.05;
    for (let i = 0; i < 4; i++) {
      const lamp = this.buildLampUnit(lampXs[i], lampZ, 'transmission', i);
      g.add(lamp.group);
      this.transLamps.push(lamp);
    }

    this.transRheostat = this.buildRheostatUnit(5.76, 1.15, 1.28, 'transmission');
    g.add(this.transRheostat.group);

    // Zero-crossing planar wiring for user load area:
    // Blue outer perimeter busbar: Step-down back -> back of 4 lamps -> right edge -> rheostat right post
    const blueOuter = addStaticWire(
      g,
      [
        new THREE.Vector3(4.24, DECK_Y + 0.24, -0.45),
        new THREE.Vector3(4.56, WIRE_Y, -0.45),
        new THREE.Vector3(4.56, WIRE_Y, -1.78),
        new THREE.Vector3(6.82, WIRE_Y, -1.78),
        new THREE.Vector3(6.82, WIRE_Y, 1.31),
        new THREE.Vector3(6.54, DECK_Y + 0.62, 1.31),
      ],
      0x2563eb,
      0.024
    );

    // Red inner busbar: Step-down front -> branches to front of 4 lamps & left post of rheostat
    const redToLamps = addStaticWire(
      g,
      [
        new THREE.Vector3(4.24, DECK_Y + 0.24, 0.45),
        new THREE.Vector3(4.66, WIRE_Y, 0.45),
        new THREE.Vector3(4.66, WIRE_Y, -0.34),
        new THREE.Vector3(6.6, WIRE_Y, -0.34),
      ],
      0xdc2626,
      0.024
    );

    const redToRheo = addStaticWire(
      g,
      [
        new THREE.Vector3(4.66, WIRE_Y, 0.45),
        new THREE.Vector3(4.66, WIRE_Y, 1.31),
        new THREE.Vector3(4.98, DECK_Y + 0.62, 1.31),
      ],
      0xdc2626,
      0.024
    );

    // Short branch taps for each of the 4 parallel lamps (zero crossings)
    for (const lx of lampXs) {
      addStaticWire(
        g,
        [
          new THREE.Vector3(lx, WIRE_Y, -1.78),
          new THREE.Vector3(lx, WIRE_Y, lampZ - 0.24),
        ],
        0x2563eb,
        0.02,
        0.06
      );
      addStaticWire(
        g,
        [
          new THREE.Vector3(lx, WIRE_Y, -0.34),
          new THREE.Vector3(lx, WIRE_Y, lampZ + 0.34),
        ],
        0xdc2626,
        0.02,
        0.06
      );
    }

    this.transUserTracks.push(
      this.createFlowTrack(g, redToLamps.path, 5, 0xfbbf24, 0.042),
      this.createFlowTrack(g, redToRheo.path, 3, 0xfbbf24, 0.042),
      this.createFlowTrack(g, blueOuter.path, 7, 0x38bdf8, 0.042)
    );
  }

  private buildSingleTransformerApparatus(): void {
    const g = this.singleGroup;

    // 1. Ideal AC Power Supply (left, x = -4.05)
    const acSource = this.buildAcSourceUnit(-4.05, 0, '理想交流源', false);
    g.add(acSource);

    // 2. Hero Closed Laminated Core Transformer (center-left, x = -0.75)
    this.singleRig = this.buildTransformerRig({
      x: -0.75,
      z: 0,
      width: 2.08,
      height: 1.92,
      depth: 0.62,
      barThick: 0.3,
      plateTitle: '理想变压器',
      plateSub: '硅钢片闭合铁芯',
      accentColor: '#0284c7',
      hvSide: 'none',
    });
    g.add(this.singleRig.group);

    // Primary loop wires (AC source -> Primary coil, zero crossing)
    const pBack = addStaticWire(
      g,
      [
        new THREE.Vector3(-3.32, DECK_Y + 0.24, -0.45),
        new THREE.Vector3(-1.82, DECK_Y + 0.24, -0.45),
      ],
      0x2563eb,
      0.03
    );
    const pFront = addStaticWire(
      g,
      [
        new THREE.Vector3(-3.32, DECK_Y + 0.24, 0.45),
        new THREE.Vector3(-1.82, DECK_Y + 0.24, 0.45),
      ],
      0xdc2626,
      0.03
    );
    this.singlePrimaryTracks.push(
      this.createFlowTrack(g, pFront.path, 4, 0xfbbf24, 0.048),
      this.createFlowTrack(g, pBack.path, 4, 0x38bdf8, 0.048)
    );

    // 3. Secondary Load Area (x = +1.4 to +4.6): 3 parallel clickable lamps + 1 draggable rheostat
    const lampXs = [1.85, 2.85, 3.85];
    const lampZ = -1.05;
    for (let i = 0; i < 3; i++) {
      const lamp = this.buildLampUnit(lampXs[i], lampZ, 'single', i);
      g.add(lamp.group);
      this.singleLamps.push(lamp);
    }

    this.singleRheostat = this.buildRheostatUnit(2.85, 1.15, 1.72, 'single');
    g.add(this.singleRheostat.group);

    // Zero-crossing planar wiring for secondary load area
    const blueOuter = addStaticWire(
      g,
      [
        new THREE.Vector3(0.32, DECK_Y + 0.24, -0.45),
        new THREE.Vector3(0.95, WIRE_Y, -0.45),
        new THREE.Vector3(0.95, WIRE_Y, -1.78),
        new THREE.Vector3(4.52, WIRE_Y, -1.78),
        new THREE.Vector3(4.52, WIRE_Y, 1.31),
        new THREE.Vector3(3.85, DECK_Y + 0.62, 1.31),
      ],
      0x2563eb,
      0.028
    );

    const redToLamps = addStaticWire(
      g,
      [
        new THREE.Vector3(0.32, DECK_Y + 0.24, 0.45),
        new THREE.Vector3(1.18, WIRE_Y, 0.45),
        new THREE.Vector3(1.18, WIRE_Y, -0.34),
        new THREE.Vector3(3.85, WIRE_Y, -0.34),
      ],
      0xdc2626,
      0.028
    );

    const redToRheo = addStaticWire(
      g,
      [
        new THREE.Vector3(1.18, WIRE_Y, 0.45),
        new THREE.Vector3(1.18, WIRE_Y, 1.31),
        new THREE.Vector3(1.85, DECK_Y + 0.62, 1.31),
      ],
      0xdc2626,
      0.028
    );

    for (const lx of lampXs) {
      addStaticWire(
        g,
        [
          new THREE.Vector3(lx, WIRE_Y, -1.78),
          new THREE.Vector3(lx, WIRE_Y, lampZ - 0.24),
        ],
        0x2563eb,
        0.022,
        0.06
      );
      addStaticWire(
        g,
        [
          new THREE.Vector3(lx, WIRE_Y, -0.34),
          new THREE.Vector3(lx, WIRE_Y, lampZ + 0.34),
        ],
        0xdc2626,
        0.022,
        0.06
      );
    }

    this.singleSecondaryTracks.push(
      this.createFlowTrack(g, redToLamps.path, 5, 0xfbbf24, 0.046),
      this.createFlowTrack(g, redToRheo.path, 3, 0xfbbf24, 0.046),
      this.createFlowTrack(g, blueOuter.path, 8, 0x38bdf8, 0.046)
    );
  }

  private updateLampVisual(lamp: LampUnit, isOn: boolean, brightness: number): void {
    const b = isOn ? Math.max(0.06, brightness) : 0;
    lamp.switchLever.rotation.x = isOn ? -0.34 : 0.34;
    lamp.switchLedMat.color.setHex(isOn ? 0x10b981 : 0x94a3b8);
    lamp.switchLedMat.emissive.setHex(isOn ? 0x10b981 : 0x000000);
    lamp.switchLedMat.emissiveIntensity = isOn ? 0.85 : 0;

    lamp.filamentMat.emissiveIntensity = isOn ? 0.5 + b * 2.8 : 0;
    lamp.glassMat.emissiveIntensity = isOn ? 0.1 + b * 0.75 : 0;
    lamp.glassMat.color.setHex(isOn ? 0xfff8e1 : 0xe2e8f0);

    const haloMat = lamp.haloSprite.material as THREE.SpriteMaterial;
    haloMat.opacity = isOn ? Math.min(0.95, b * 0.72) : 0;
    const scale = 0.6 + b * 0.65;
    lamp.haloSprite.scale.set(scale, scale, 1);
  }

  private updateRheostatWiper(unit: RheostatUnit, ohm: number): void {
    const t = THREE.MathUtils.clamp((ohm - 10) / 90, 0, 1);
    unit.wiperGroup.position.x = THREE.MathUtils.lerp(
      unit.trackMinLocalX,
      unit.trackMaxLocalX,
      t
    );
  }

  private applyConfigVisuals(): void {
    this.telemetry = evaluateTransformer(this.config);
    const isTrans = this.config.mode === 'transmission';

    this.transmissionGroup.visible = isTrans;
    this.singleGroup.visible = !isTrans;

    // Update coil visual turn densities
    const upN2Visual = Math.min(18, Math.max(5, 5 + Math.round(this.config.stepUpRatio * 1.3)));
    this.updateCoilTurns(this.stepUpRig.primaryCoil, 5, this.copperMat);
    this.updateCoilTurns(this.stepUpRig.secondaryCoil, upN2Visual, this.copperSecondaryMat);

    const downN3Visual = Math.min(
      18,
      Math.max(5, 5 + Math.round(this.config.stepDownRatio * 1.3))
    );
    this.updateCoilTurns(this.stepDownRig.primaryCoil, downN3Visual, this.copperMat);
    this.updateCoilTurns(this.stepDownRig.secondaryCoil, 5, this.copperSecondaryMat);

    const singleN1Visual = Math.round(4 + (this.config.singleN1 / 800) * 16);
    const singleN2Visual = Math.round(4 + (this.config.singleN2 / 800) * 16);
    this.updateCoilTurns(this.singleRig.primaryCoil, singleN1Visual, this.copperMat);
    this.updateCoilTurns(this.singleRig.secondaryCoil, singleN2Visual, this.copperSecondaryMat);

    // Update rheostat positions
    this.updateRheostatWiper(this.transRheostat, this.config.loadRheostatOhm);
    this.updateRheostatWiper(this.singleRheostat, this.config.singleRheostatOhm);

    // Update lamps and line loss red glow
    if (this.telemetry.mode === 'transmission') {
      const b = this.telemetry.bulbBrightness;
      this.transLamps.forEach((lamp, i) => {
        this.updateLampVisual(lamp, this.config.userBulbs[i], b);
      });

      const heat = this.telemetry.lossHeatFactor;
      const coolColor = new THREE.Color(0x475569);
      const hotColor = new THREE.Color(0xdc2626);
      const wireColor = coolColor.clone().lerp(hotColor, heat * 0.85);
      for (const mat of this.transmissionLineMats) {
        mat.color.copy(wireColor);
        mat.emissive.setHex(0xef4444);
        mat.emissiveIntensity = heat * 1.45;
      }
    } else {
      const b = this.telemetry.bulbBrightness;
      this.singleLamps.forEach((lamp, i) => {
        this.updateLampVisual(lamp, this.config.singleBulbs[i], b);
      });
    }

    // Show/hide current flow markers
    const showDots = this.config.showCurrentDots;
    const allTracks = [
      ...this.transPrimaryTracks,
      ...this.transLineTracks,
      ...this.transUserTracks,
      ...this.singlePrimaryTracks,
      ...this.singleSecondaryTracks,
    ];
    for (const tr of allTracks) {
      for (const m of tr.markers) {
        m.visible = showDots;
      }
    }

    this.callbacks.onTelemetry(this.telemetry);
  }

  private updateFlowTracks(tracks: FlowTrack[], dt: number, currentA: number, maxRefA: number): void {
    const normSpeed = Math.min(2.2, Math.max(0.08, currentA / maxRefA));
    for (const tr of tracks) {
      tr.phase = (tr.phase + dt * normSpeed * 0.65) % 1;
      const count = tr.markers.length;
      for (let i = 0; i < count; i++) {
        const u = (tr.phase + i / count) % 1;
        tr.curve.getPointAt(u, tr.markers[i].position);
      }
    }
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const isTrans = this.config.mode === 'transmission';

    if (isTrans) {
      this.callbacks.onLabels({
        plant: projectWorldToScreen(this.tmpV.set(-5.75, 2.38, 0), cam, el),
        stepUp: projectWorldToScreen(this.tmpV.set(-3.45, 2.28, 0), cam, el),
        line: projectWorldToScreen(this.tmpV.set(0, 2.86, 0), cam, el),
        stepDown: projectWorldToScreen(this.tmpV.set(3.45, 2.28, 0), cam, el),
        userLoad: projectWorldToScreen(this.tmpV.set(5.78, 1.32, -1.05), cam, el),
        transRheostat: projectWorldToScreen(this.tmpV.set(5.76, 1.25, 1.15), cam, el),
        singlePrimary: this.hiddenPoint,
        singleCore: this.hiddenPoint,
        singleSecondary: this.hiddenPoint,
        singleRheostat: this.hiddenPoint,
      });
    } else {
      this.callbacks.onLabels({
        plant: this.hiddenPoint,
        stepUp: this.hiddenPoint,
        line: this.hiddenPoint,
        stepDown: this.hiddenPoint,
        userLoad: this.hiddenPoint,
        transRheostat: this.hiddenPoint,
        singlePrimary: projectWorldToScreen(this.tmpV.set(-4.05, 2.22, 0), cam, el),
        singleCore: projectWorldToScreen(this.tmpV.set(-0.75, 2.68, 0), cam, el),
        singleSecondary: projectWorldToScreen(this.tmpV.set(2.85, 1.36, -1.05), cam, el),
        singleRheostat: projectWorldToScreen(this.tmpV.set(2.85, 1.28, 1.15), cam, el),
      });
    }
  }

  private tick = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    if (this.playing) {
      const effDt = dt * this.speed;
      this.simPhase += effDt * 4.2;

      // Subtle AC flux pulse inside transformer cores
      const pulse = 0.25 + 0.55 * Math.abs(Math.sin(this.simPhase));
      this.stepUpRig.fluxRingMat.opacity = pulse;
      this.stepDownRig.fluxRingMat.opacity = pulse;
      this.singleRig.fluxRingMat.opacity = pulse;

      if (this.generatorRotor) {
        this.generatorRotor.rotation.x += effDt * 5.2;
      }

      if (this.telemetry.mode === 'transmission') {
        this.updateFlowTracks(this.transPrimaryTracks, effDt, this.telemetry.i1A, 18);
        this.updateFlowTracks(this.transLineTracks, effDt, this.telemetry.iLineA, 6);
        this.updateFlowTracks(this.transUserTracks, effDt, this.telemetry.i4A, 18);
      } else {
        this.updateFlowTracks(this.singlePrimaryTracks, effDt, this.telemetry.i1A, 5);
        this.updateFlowTracks(this.singleSecondaryTracks, effDt, this.telemetry.i2A, 8);
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private getActiveRheostat(): RheostatUnit {
    return this.config.mode === 'transmission' ? this.transRheostat : this.singleRheostat;
  }

  private getActiveLamps(): LampUnit[] {
    return this.config.mode === 'transmission' ? this.transLamps : this.singleLamps;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInsideCanvas = true;
    this.pointerDownClient = { x: e.clientX, y: e.clientY };

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    const rheo = this.getActiveRheostat();
    const hits = this.raycaster.intersectObject(rheo.wiperHitbox, false);
    if (hits.length > 0) {
      this.activeDragRheostat = rheo;
      const wiperWorld = new THREE.Vector3();
      rheo.wiperGroup.getWorldPosition(wiperWorld);
      this.dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), wiperWorld);
      this.cameraRig.setEnabled(false);
      rheo.wiperAccentMat.emissiveIntensity = 0.7;
      this.stage.renderer.domElement.style.cursor = 'grabbing';
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    if (this.activeDragRheostat) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
        const localPos = this.activeDragRheostat.group.worldToLocal(this.dragIntersect.clone());
        const clampedX = THREE.MathUtils.clamp(
          localPos.x,
          this.activeDragRheostat.trackMinLocalX,
          this.activeDragRheostat.trackMaxLocalX
        );
        const t =
          (clampedX - this.activeDragRheostat.trackMinLocalX) /
          (this.activeDragRheostat.trackMaxLocalX - this.activeDragRheostat.trackMinLocalX);
        const nextOhm = Math.round(10 + t * 90);

        if (this.activeDragRheostat.mode === 'transmission') {
          if (nextOhm !== this.config.loadRheostatOhm) {
            this.config.loadRheostatOhm = nextOhm;
            this.applyConfigVisuals();
            this.callbacks.onConfigChange({ loadRheostatOhm: nextOhm });
          }
        } else {
          if (nextOhm !== this.config.singleRheostatOhm) {
            this.config.singleRheostatOhm = nextOhm;
            this.applyConfigVisuals();
            this.callbacks.onConfigChange({ singleRheostatOhm: nextOhm });
          }
        }
      }
      return;
    }

    // Hover feedback for rheostat wiper and clickable lamps
    const rheo = this.getActiveRheostat();
    const rheoHit = this.raycaster.intersectObject(rheo.wiperHitbox, false);
    if (rheoHit.length > 0) {
      rheo.wiperAccentMat.emissiveIntensity = 0.45;
      this.stage.renderer.domElement.style.cursor = 'grab';
      this.hoveredInteractive = true;
      return;
    }
    rheo.wiperAccentMat.emissiveIntensity = 0.15;

    const lampHits = this.getActiveLamps().flatMap((l) => l.hitMeshes);
    const hitLamp = this.raycaster.intersectObjects(lampHits, false);
    if (hitLamp.length > 0) {
      this.stage.renderer.domElement.style.cursor = 'pointer';
      this.hoveredInteractive = true;
      return;
    }

    if (this.hoveredInteractive) {
      this.stage.renderer.domElement.style.cursor = '';
      this.hoveredInteractive = false;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const wasDownInside = this.pointerDownInsideCanvas;
    this.pointerDownInsideCanvas = false;

    if (this.activeDragRheostat) {
      this.activeDragRheostat.wiperAccentMat.emissiveIntensity = 0.15;
      this.activeDragRheostat = null;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = '';
      return;
    }

    if (!wasDownInside) return;

    const dx = e.clientX - this.pointerDownClient.x;
    const dy = e.clientY - this.pointerDownClient.y;
    if (dx * dx + dy * dy > 36) return; // Dragged camera, not a click

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    const lamps = this.getActiveLamps();
    for (const lamp of lamps) {
      const hits = this.raycaster.intersectObjects(lamp.hitMeshes, false);
      if (hits.length > 0) {
        if (lamp.mode === 'transmission') {
          const nextBulbs = [...this.config.userBulbs] as [boolean, boolean, boolean, boolean];
          nextBulbs[lamp.index] = !nextBulbs[lamp.index];
          this.config.userBulbs = nextBulbs;
          this.applyConfigVisuals();
          this.callbacks.onConfigChange({ userBulbs: nextBulbs });
        } else {
          const nextBulbs = [...this.config.singleBulbs] as [boolean, boolean, boolean];
          nextBulbs[lamp.index] = !nextBulbs[lamp.index];
          this.config.singleBulbs = nextBulbs;
          this.applyConfigVisuals();
          this.callbacks.onConfigChange({ singleBulbs: nextBulbs });
        }
        return;
      }
    }
  };

  private onPointerCancel = (): void => {
    this.pointerDownInsideCanvas = false;
    if (this.activeDragRheostat) {
      this.activeDragRheostat.wiperAccentMat.emissiveIntensity = 0.15;
      this.activeDragRheostat = null;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = '';
    }
  };

  private onResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    window.addEventListener('resize', this.onResize);
  }

  public updateConfig(next: TransformerConfig): void {
    this.config = {
      ...next,
      userBulbs: [...next.userBulbs] as [boolean, boolean, boolean, boolean],
      singleBulbs: [...next.singleBulbs] as [boolean, boolean, boolean],
    };
    this.applyConfigVisuals();
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public setCameraPreset(presetId: TransformerCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('resize', this.onResize);

    this.stage.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m && 'map' in m && m.map instanceof THREE.Texture) {
            m.map.dispose();
          }
          m?.dispose();
        });
      }
    });

    this.coreTexture.dispose();
    this.haloTexture.dispose();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
