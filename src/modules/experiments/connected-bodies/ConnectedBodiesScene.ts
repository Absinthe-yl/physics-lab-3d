import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { solveConnectedAtTime } from './physics';
import {
  createBlockFaceTexture,
  createBrassWeightTexture,
  createCutPlaneTexture,
  createForceDialTexture,
  createNameplateTexture,
  createScaleRailTexture,
  createTabletopTextures,
} from './textures';
import {
  CONNECTED_BODIES_CAMERA_PRESETS,
  ConnectedBodiesCameraPresetId,
  ConnectedBodiesConfig,
  ConnectedBodiesTelemetry,
  F1_MAX,
  F1_MIN,
  F2_MAX,
  F2_MIN,
  GRAVITY,
  MU_MAX,
  SIM_DURATION,
} from './types';

export interface ConnectedBodiesLabels {
  f1Ext: ProjectedPoint;
  f2Ext: ProjectedPoint;
  frictionTotal: ProjectedPoint;
  friction1: ProjectedPoint;
  friction2: ProjectedPoint;
  internal1: ProjectedPoint;
  internal2: ProjectedPoint;
  accelWhole: ProjectedPoint;
  accel1: ProjectedPoint;
  accel2: ProjectedPoint;
  systemTag: ProjectedPoint;
}

export interface ConnectedBodiesSceneCallbacks {
  onTelemetry: (telemetry: ConnectedBodiesTelemetry) => void;
  onLabels: (labels: ConnectedBodiesLabels) => void;
  onForceChange: (which: 'F1' | 'F2', valueN: number) => void;
  onToggleIsolatedView: () => void;
  onPlaybackEnd: () => void;
}

interface ForceArrowRig {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  handle?: THREE.Mesh;
  handleRing?: THREE.Mesh;
  tipWorld: THREE.Vector3;
  midWorld: THREE.Vector3;
  startWorld: THREE.Vector3;
}

interface CartRig {
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  frontPlate: THREE.Mesh;
  frontTex: THREE.CanvasTexture | null;
  topTray: THREE.Mesh;
  runnerLeft: THREE.Mesh;
  runnerRight: THREE.Mesh;
  weights: THREE.Group[];
  dims: { w: number; h: number; d: number };
  lastMass: number;
}

const TABLE_TOP_Y = 2.0;
const TABLE_H = 0.28;
const TABLE_W = 8.4;
const TABLE_D = 2.25;
const TABLE_CENTER_X = -0.25;
const PULLEY_R = 0.27;
const PULLEY_X = 4.18;
const COUPLING_REST_LEN = 0.44;
const ROPE_REST_LEN = 1.48;
const RUNNER_H = 0.055;
const WEIGHT_R = 0.115;
const WEIGHT_H = 0.165;
const MAX_WEIGHTS = 8;

const UP_VEC = new THREE.Vector3(0, 1, 0);

function getCartDims(massKg: number): { w: number; h: number; d: number } {
  return {
    w: 0.92 + 0.045 * massKg,
    h: 0.62 + 0.024 * massKg,
    d: 0.86 + 0.025 * massKg,
  };
}

function forceToArrowLen(forceN: number): number {
  return 0.42 + (Math.max(0, forceN) / 40) * 1.85;
}

function arrowLenToForce(len: number, minN: number, maxN: number): number {
  const raw = ((len - 0.42) / 1.85) * 40;
  const clamped = Math.max(minN, Math.min(maxN, raw));
  return Math.round(clamped * 2) / 2;
}

function createForceArrow(
  color: number,
  radius = 0.036,
  withHandle = false
): ForceArrowRig {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.3,
    metalness: 0.2,
  });

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 1, 18),
    mat
  );
  shaft.castShadow = true;
  group.add(shaft);

  const head = new THREE.Mesh(
    new THREE.ConeGeometry(radius * 2.55, radius * 5.8, 20),
    mat
  );
  head.castShadow = true;
  group.add(head);

  let handle: THREE.Mesh | undefined;
  let handleRing: THREE.Mesh | undefined;
  if (withHandle) {
    const handleMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.2,
      metalness: 0.35,
      emissive: color,
      emissiveIntensity: 0.16,
    });
    handle = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), handleMat);
    handle.castShadow = true;
    group.add(handle);

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.2,
      transparent: true,
      opacity: 0.82,
    });
    handleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.155, 0.018, 12, 28),
      ringMat
    );
    group.add(handleRing);
  }

  return {
    group,
    shaft,
    head,
    handle,
    handleRing,
    tipWorld: new THREE.Vector3(),
    midWorld: new THREE.Vector3(),
    startWorld: new THREE.Vector3(),
  };
}

function positionForceArrow(
  rig: ForceArrowRig,
  start: THREE.Vector3,
  dir: THREE.Vector3,
  length: number,
  handleAt: 'start' | 'end' = 'end'
): void {
  const safeLen = Math.max(0.22, length);
  const unit = dir.clone().normalize();
  const headLen = Math.min(0.24, safeLen * 0.42);
  const shaftLen = Math.max(0.02, safeLen - headLen);

  rig.group.visible = true;
  rig.group.position.copy(start);
  rig.group.quaternion.setFromUnitVectors(UP_VEC, unit);

  rig.shaft.scale.set(1, shaftLen, 1);
  rig.shaft.position.set(0, shaftLen * 0.5, 0);

  rig.head.scale.set(1, headLen / (0.036 * 5.8), 1);
  rig.head.position.set(0, shaftLen + headLen * 0.5, 0);

  if (rig.handle && rig.handleRing) {
    const hy = handleAt === 'start' ? 0.0 : safeLen;
    rig.handle.position.set(0, hy, 0);
    rig.handleRing.position.set(0, hy, 0);
    rig.handleRing.rotation.x = Math.PI / 2;
  }

  rig.startWorld.copy(start);
  rig.tipWorld.copy(start).addScaledVector(unit, safeLen);
  rig.midWorld.copy(start).addScaledVector(unit, safeLen * 0.52);
}

/** Creates a 12-edge 3D dashed wireframe bounding box with dynamic zero-alloc resizing. */
function createDashedWireBox(
  color: number,
  dashSize = 0.14,
  gapSize = 0.09
): THREE.LineSegments {
  const positions = new Float32Array(24 * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineDashedMaterial({
    color,
    dashSize,
    gapSize,
    transparent: true,
    opacity: 0.9,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.renderOrder = 6;
  return lines;
}

function updateDashedWireBox(
  lines: THREE.LineSegments,
  w: number,
  h: number,
  d: number
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;
  const pos = lines.geometry.getAttribute('position') as THREE.BufferAttribute;
  const arr = pos.array as Float32Array;

  const edges: [number, number, number, number, number, number][] = [
    // bottom rectangle
    [-hw, -hh, -hd, hw, -hh, -hd],
    [hw, -hh, -hd, hw, -hh, hd],
    [hw, -hh, hd, -hw, -hh, hd],
    [-hw, -hh, hd, -hw, -hh, -hd],
    // top rectangle
    [-hw, hh, -hd, hw, hh, -hd],
    [hw, hh, -hd, hw, hh, hd],
    [hw, hh, hd, -hw, hh, hd],
    [-hw, hh, hd, -hw, hh, -hd],
    // vertical posts
    [-hw, -hh, -hd, -hw, hh, -hd],
    [hw, -hh, -hd, hw, hh, -hd],
    [hw, -hh, hd, hw, hh, hd],
    [-hw, -hh, hd, -hw, hh, hd],
  ];

  let idx = 0;
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    arr[idx++] = e[0];
    arr[idx++] = e[1];
    arr[idx++] = e[2];
    arr[idx++] = e[3];
    arr[idx++] = e[4];
    arr[idx++] = e[5];
  }
  pos.needsUpdate = true;
  lines.geometry.computeBoundingSphere();
  lines.computeLineDistances();
}

/** Creates a helical compression/tension spring mesh aligned along the X axis in [-0.5, 0.5]. */
function createHelicalSpringGeometry(
  turns = 7.5,
  coilRadius = 0.088,
  wireRadius = 0.017
): THREE.TubeGeometry {
  const points: THREE.Vector3[] = [];
  const totalSamples = 140;
  for (let i = 0; i <= totalSamples; i++) {
    const u = i / totalSamples;
    const x = -0.48 + u * 0.96;
    const angle = u * turns * Math.PI * 2;
    const y = Math.cos(angle) * coilRadius;
    const z = Math.sin(angle) * coilRadius;
    points.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, 140, wireRadius, 10, false);
}

export class ConnectedBodiesScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: ConnectedBodiesSceneCallbacks;
  private maxAnisotropy: number;

  private config: ConnectedBodiesConfig;
  private telemetry: ConnectedBodiesTelemetry;
  private simTime = 0;
  private playing = false;
  private playbackSpeed = 1;
  private isolationAlpha = 0;
  private displayedForceN = 0;

  // Dynamic friction track material
  private tabletopMat!: THREE.MeshStandardMaterial;

  // Precision machined carts + brass weights
  private cart1!: CartRig;
  private cart2!: CartRig;
  private brassWeightTex!: THREE.CanvasTexture;

  // Eye hooks on carts for rope / pulley
  private hook1Right!: THREE.Mesh;
  private hook2Left!: THREE.Mesh;
  private hook2Top!: THREE.Mesh;

  // Mechanical push-rod actuators (for 'push' mode)
  private actuatorLeft!: THREE.Group;
  private actuatorRight!: THREE.Group;

  // Real physical internal force dynamometer (helical spring in glass tube + 2K circular dial)
  private dynamometerGroup!: THREE.Group;
  private couplingTubeGroup!: THREE.Group;
  private couplingSpringMesh!: THREE.Mesh;
  private couplingEndCapLeft!: THREE.Mesh;
  private couplingEndCapRight!: THREE.Mesh;
  private dialAssemblyGroup!: THREE.Group;
  private dialStemMesh!: THREE.Mesh;
  private dialFaceMat!: THREE.MeshStandardMaterial;
  private dialTexN!: THREE.CanvasTexture;
  private dialTexT!: THREE.CanvasTexture;
  private dialNeedlePivot!: THREE.Group;
  private currentDialSymbol: 'N' | 'T' = 'N';

  // 整体法 vs 隔离法 3D dashed wireframe boxes & cut-planes
  private wholeWireBox!: THREE.LineSegments;
  private isoWireBox1!: THREE.LineSegments;
  private isoWireBox2!: THREE.LineSegments;
  private cutPlaneH!: THREE.Mesh;
  private cutPlaneV!: THREE.Mesh;

  // Topology-specific bench & rope apparatus
  private rightBumper!: THREE.Mesh;
  private ropeHorizontalMesh!: THREE.Mesh;
  private ropeHorizontalLeftMesh!: THREE.Mesh;
  private ropeHorizontalRightMesh!: THREE.Mesh;
  private ropeVerticalTopMesh!: THREE.Mesh;
  private ropeVerticalBotMesh!: THREE.Mesh;
  private ropeArcMesh!: THREE.Mesh;

  private pulleyGroup!: THREE.Group;
  private pulleyWheel!: THREE.Group;
  private dropCushion!: THREE.Mesh;

  // Clickable interface hit zone & hover halo
  private interfaceHitMesh!: THREE.Mesh;
  private interfaceGlowRing!: THREE.Mesh;

  // 3D Force & acceleration arrows
  private arrowF1!: ForceArrowRig;
  private arrowF2!: ForceArrowRig;
  private arrowFrictionTotal!: ForceArrowRig;
  private arrowFriction1!: ForceArrowRig;
  private arrowFriction2!: ForceArrowRig;
  private arrowInternal1!: ForceArrowRig;
  private arrowInternal2!: ForceArrowRig;
  private arrowAccelWhole!: ForceArrowRig;
  private arrowAccel1!: ForceArrowRig;
  private arrowAccel2!: ForceArrowRig;

  // Pointer & drag interaction
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane();
  private dragHitPoint = new THREE.Vector3();
  private activeDrag: 'F1' | 'F2' | null = null;
  private pointerDownInCanvas = false;
  private pointerDownPos = { x: 0, y: 0 };
  private pointerMoved = false;
  private dragAnchorFaceX = 0;

  // Cached positions for 2D labels
  private systemTagWorld = new THREE.Vector3();
  private rafId = 0;
  private lastFrameTime = performance.now();
  private lastEmittedTelemetryTime = -1;

  constructor(
    container: HTMLElement,
    initialConfig: ConnectedBodiesConfig,
    callbacks: ConnectedBodiesSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.isolationAlpha = initialConfig.isolatedView ? 1 : 0;

    this.stage = createStudioStage(container, {
      fov: 33,
      shadowExtent: 10.0,
    });
    this.maxAnisotropy = Math.min(
      16,
      this.stage.renderer.capabilities.getMaxAnisotropy()
    );

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      CONNECTED_BODIES_CAMERA_PRESETS,
      'front',
      {
        minDistance: 5.5,
        maxDistance: 26,
        minHorizontalHalfSpan: 5.4,
      }
    );

    this.brassWeightTex = createBrassWeightTexture(
      WEIGHT_R,
      WEIGHT_H,
      this.maxAnisotropy
    );

    this.buildLabBench();
    this.buildCarts();
    this.buildDynamometerAndConnectors();
    this.buildWireframesAndCutPlanes();
    this.buildForceArrows();

    this.telemetry = solveConnectedAtTime(this.config, 0);
    this.displayedForceN = this.telemetry.internalForce;
    this.syncCartGeometryIfNeeded();
    this.updateTrackFrictionAppearance();
    this.updateSceneVisuals(0);
    this.emitTelemetry();

    this.bindEvents();
    this.animate();
  }

  private buildLabBench(): void {
    const bench = new THREE.Group();
    const slateMat = new THREE.MeshStandardMaterial({
      color: '#2b3445',
      roughness: 0.48,
      metalness: 0.35,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#1e2532',
      roughness: 0.42,
      metalness: 0.45,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.82,
      metalness: 0.05,
    });

    // Dynamic-friction tabletop
    const { map: topTex, bumpMap: topBump } = createTabletopTextures(
      TABLE_W,
      TABLE_D,
      this.maxAnisotropy
    );
    const sideMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.38,
      metalness: 0.25,
    });
    this.tabletopMat = new THREE.MeshStandardMaterial({
      map: topTex,
      bumpMap: topBump,
      bumpScale: 0.008,
      color: '#edf2f7',
      roughness: 0.36,
      metalness: 0.18,
    });

    const tabletop = new THREE.Mesh(
      new THREE.BoxGeometry(TABLE_W, TABLE_H, TABLE_D),
      [sideMat, sideMat, this.tabletopMat, darkMetalMat, sideMat, sideMat]
    );
    tabletop.position.set(TABLE_CENTER_X, TABLE_TOP_Y - TABLE_H / 2, 0);
    tabletop.castShadow = true;
    tabletop.receiveShadow = true;
    bench.add(tabletop);

    // 4K 1:1 centimeter scale rail on front apron
    const railW = 7.8;
    const railH = 0.24;
    const railTex = createScaleRailTexture(railW, railH, 400, this.maxAnisotropy);
    const railMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(railW, railH),
      new THREE.MeshStandardMaterial({
        map: railTex,
        roughness: 0.36,
        metalness: 0.08,
      })
    );
    railMesh.position.set(
      TABLE_CENTER_X,
      TABLE_TOP_Y - TABLE_H / 2,
      TABLE_D / 2 + 0.008
    );
    bench.add(railMesh);

    // Bench legs
    const legH = TABLE_TOP_Y - TABLE_H - 0.44;
    const legGeo = new THREE.BoxGeometry(0.46, legH, 1.76);
    const leftLeg = new THREE.Mesh(legGeo, slateMat);
    leftLeg.position.set(-3.72, 0.44 + legH / 2, 0);
    leftLeg.castShadow = true;
    leftLeg.receiveShadow = true;
    bench.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, slateMat);
    rightLeg.position.set(3.22, 0.44 + legH / 2, 0);
    rightLeg.castShadow = true;
    rightLeg.receiveShadow = true;
    bench.add(rightLeg);

    // Heavy lower base plinth
    const basePlinth = new THREE.Mesh(
      new THREE.BoxGeometry(8.05, 0.44, 2.04),
      darkMetalMat
    );
    basePlinth.position.set(TABLE_CENTER_X, 0.22, 0);
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    bench.add(basePlinth);

    // Dedicated 1:1 anodized nameplate (ONLY apparatus title: 连接体内力模型)
    const npW = 2.35;
    const npH = 0.34;
    const npTex = createNameplateTexture(npW, npH, this.maxAnisotropy);
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: npTex,
        roughness: 0.32,
        metalness: 0.25,
      })
    );
    nameplate.position.set(TABLE_CENTER_X, 0.22, 1.028);
    bench.add(nameplate);

    // Left end rubber stopper
    const bumperGeo = new THREE.BoxGeometry(0.16, 0.34, 1.36);
    const leftBumper = new THREE.Mesh(bumperGeo, rubberMat);
    leftBumper.position.set(-4.32, TABLE_TOP_Y + 0.17, 0);
    leftBumper.castShadow = true;
    bench.add(leftBumper);

    // Right end rubber stopper (hidden in pulley mode)
    this.rightBumper = new THREE.Mesh(bumperGeo, rubberMat);
    this.rightBumper.position.set(3.82, TABLE_TOP_Y + 0.17, 0);
    this.rightBumper.castShadow = true;
    bench.add(this.rightBumper);

    // Floor drop cushion for pulley mode
    this.dropCushion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.64, 0.1, 32),
      rubberMat
    );
    this.dropCushion.position.set(PULLEY_X + PULLEY_R, 0.05, 0);
    this.dropCushion.receiveShadow = true;
    this.dropCushion.castShadow = true;
    bench.add(this.dropCushion);

    this.stage.scene.add(bench);
  }

  private updateTrackFrictionAppearance(): void {
    const t = Math.max(0, Math.min(1, this.config.mu / MU_MAX));
    const smoothCol = new THREE.Color('#f4f7fb');
    const roughCol = new THREE.Color('#64748b');
    this.tabletopMat.color.copy(smoothCol).lerp(roughCol, t);
    this.tabletopMat.roughness = 0.18 + t * 0.76;
    this.tabletopMat.metalness = 0.26 * (1 - t * 0.85);
    this.tabletopMat.bumpScale = 0.001 + t * 0.026;
  }

  private createMachinedCart(
    variant: 'm1' | 'm2',
    initialMass: number
  ): CartRig {
    const group = new THREE.Group();
    const baseColor = variant === 'm1' ? '#be123c' : '#2563eb';

    const chassisMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.3,
      metalness: 0.28,
    });
    const runnerMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.34,
      metalness: 0.65,
    });
    const trayMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.45,
      metalness: 0.42,
    });
    const plateMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.28,
      metalness: 0.14,
    });

    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), chassisMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    group.add(bodyMesh);

    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), plateMat);
    group.add(frontPlate);

    const topTray = new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, 1), trayMat);
    topTray.receiveShadow = true;
    group.add(topTray);

    const runnerLeft = new THREE.Mesh(new THREE.BoxGeometry(1, RUNNER_H, 0.14), runnerMat);
    runnerLeft.castShadow = true;
    group.add(runnerLeft);

    const runnerRight = new THREE.Mesh(new THREE.BoxGeometry(1, RUNNER_H, 0.14), runnerMat);
    runnerRight.castShadow = true;
    group.add(runnerRight);

    // Pre-build 8 stackable machined brass 1 kg cylindrical weights
    const brassSideMat = new THREE.MeshStandardMaterial({
      map: this.brassWeightTex,
      roughness: 0.28,
      metalness: 0.68,
    });
    const brassCapMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.24,
      metalness: 0.78,
    });
    const cylGeo = new THREE.CylinderGeometry(WEIGHT_R, WEIGHT_R, WEIGHT_H, 24);
    const knobGeo = new THREE.CylinderGeometry(0.036, 0.045, 0.042, 16);

    const weights: THREE.Group[] = [];
    for (let i = 0; i < MAX_WEIGHTS; i++) {
      const wg = new THREE.Group();
      const cyl = new THREE.Mesh(cylGeo, [brassSideMat, brassCapMat, brassCapMat]);
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      wg.add(cyl);

      const knob = new THREE.Mesh(knobGeo, brassCapMat);
      knob.position.y = WEIGHT_H * 0.5 + 0.02;
      knob.castShadow = true;
      wg.add(knob);

      wg.visible = false;
      group.add(wg);
      weights.push(wg);
    }

    this.stage.scene.add(group);
    return {
      group,
      bodyMesh,
      frontPlate,
      frontTex: null,
      topTray,
      runnerLeft,
      runnerRight,
      weights,
      dims: getCartDims(initialMass),
      lastMass: -1,
    };
  }

  private buildCarts(): void {
    this.cart1 = this.createMachinedCart('m1', this.config.m1);
    this.cart2 = this.createMachinedCart('m2', this.config.m2);

    // Brass eye hooks for rope & pulley attachments
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.26,
      metalness: 0.76,
    });
    const hookGeo = new THREE.TorusGeometry(0.068, 0.02, 12, 24);
    this.hook1Right = new THREE.Mesh(hookGeo, brassMat);
    this.hook2Left = new THREE.Mesh(hookGeo, brassMat);
    this.hook2Top = new THREE.Mesh(hookGeo, brassMat);
    this.hook2Top.rotation.y = Math.PI / 2;

    this.stage.scene.add(this.hook1Right, this.hook2Left, this.hook2Top);
  }

  private syncSingleCart(
    cart: CartRig,
    symbol: 'm₁' | 'm₂',
    variant: 'm1' | 'm2',
    massKg: number
  ): void {
    if (Math.abs(cart.lastMass - massKg) < 1e-4 && cart.frontTex) return;
    cart.lastMass = massKg;
    const dims = getCartDims(massKg);
    cart.dims = dims;

    const bodyH = dims.h - RUNNER_H;
    // Center cart group at total geometric center y = TABLE_TOP_Y + dims.h / 2
    const bodyCenterY = RUNNER_H * 0.5;

    cart.bodyMesh.geometry.dispose();
    cart.bodyMesh.geometry = new THREE.BoxGeometry(dims.w, bodyH, dims.d);
    cart.bodyMesh.position.set(0, bodyCenterY, 0);

    // Recessed front 1:1 mass plate
    const plateW = dims.w * 0.86;
    const plateH = bodyH * 0.82;
    cart.frontPlate.geometry.dispose();
    cart.frontPlate.geometry = new THREE.PlaneGeometry(plateW, plateH);
    cart.frontPlate.position.set(0, bodyCenterY, dims.d * 0.5 + 0.006);

    if (cart.frontTex) cart.frontTex.dispose();
    cart.frontTex = createBlockFaceTexture(
      plateW,
      plateH,
      symbol,
      massKg,
      variant,
      this.maxAnisotropy
    );
    const pMat = cart.frontPlate.material as THREE.MeshStandardMaterial;
    pMat.map = cart.frontTex;
    pMat.needsUpdate = true;

    // Top recessed weight tray
    cart.topTray.geometry.dispose();
    cart.topTray.geometry = new THREE.BoxGeometry(
      dims.w * 0.88,
      0.032,
      dims.d * 0.84
    );
    cart.topTray.position.set(0, dims.h * 0.5 + 0.008, 0);

    // Bottom low-friction slider runners
    cart.runnerLeft.geometry.dispose();
    cart.runnerLeft.geometry = new THREE.BoxGeometry(dims.w * 0.96, RUNNER_H, 0.14);
    cart.runnerLeft.position.set(0, -dims.h * 0.5 + RUNNER_H * 0.5, dims.d * 0.34);

    cart.runnerRight.geometry.dispose();
    cart.runnerRight.geometry = new THREE.BoxGeometry(dims.w * 0.96, RUNNER_H, 0.14);
    cart.runnerRight.position.set(0, -dims.h * 0.5 + RUNNER_H * 0.5, -dims.d * 0.34);

    // Stackable machined brass 1 kg weights on top tray (1 per ~1 kg)
    const count = Math.max(1, Math.min(MAX_WEIGHTS, Math.round(massKg)));
    const trayTopY = dims.h * 0.5 + 0.024;

    // Layout: up to 4 on bottom tier (2x2 or 3-in-row for 3), remaining stacked on second tier
    const tier1Count = Math.min(4, count);
    const spacingX = Math.min(0.28, (dims.w * 0.68) / Math.max(1, Math.min(3, tier1Count)));
    const spacingZ = 0.25;

    for (let i = 0; i < MAX_WEIGHTS; i++) {
      const wg = cart.weights[i];
      if (i >= count) {
        wg.visible = false;
        continue;
      }
      wg.visible = true;
      const tier = Math.floor(i / 4);
      const idxInTier = i % 4;
      const countInTier = tier === 0 ? tier1Count : count - 4;

      let wx = 0;
      let wz = 0;
      if (countInTier === 1) {
        wx = 0;
        wz = 0;
      } else if (countInTier === 2) {
        wx = (idxInTier - 0.5) * 0.31;
        wz = 0;
      } else if (countInTier === 3) {
        wx = (idxInTier - 1) * Math.max(0.26, spacingX);
        wz = 0;
      } else {
        const col = idxInTier % 2;
        const row = Math.floor(idxInTier / 2);
        wx = (col - 0.5) * 0.31;
        wz = (row - 0.5) * spacingZ;
      }

      const wy = trayTopY + WEIGHT_H * 0.5 + tier * (WEIGHT_H + 0.012);
      wg.position.set(wx, wy, wz);
    }
  }

  private syncCartGeometryIfNeeded(): void {
    this.syncSingleCart(this.cart1, 'm₁', 'm1', this.config.m1);
    this.syncSingleCart(this.cart2, 'm₂', 'm2', this.config.m2);
  }

  private createPushActuator(): THREE.Group {
    const g = new THREE.Group();
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.18,
      metalness: 0.88,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.38,
      metalness: 0.62,
    });
    const padMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.28,
      metalness: 0.72,
    });

    // Brass contact pad at x = 0
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.045, 22),
      padMat
    );
    pad.rotation.z = Math.PI / 2;
    pad.position.x = -0.022;
    pad.castShadow = true;
    g.add(pad);

    // Chrome push rod extending along -X
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.38, 16),
      chromeMat
    );
    rod.rotation.z = Math.PI / 2;
    rod.position.x = -0.23;
    rod.castShadow = true;
    g.add(rod);

    // Dark anodized actuator sleeve collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.14, 18),
      collarMat
    );
    collar.rotation.z = Math.PI / 2;
    collar.position.x = -0.32;
    collar.castShadow = true;
    g.add(collar);

    return g;
  }

  private buildDynamometerAndConnectors(): void {
    // 1. Real Physical Internal Force Dynamometer (glass tube + helical spring + 2K dial)
    this.dynamometerGroup = new THREE.Group();

    this.couplingTubeGroup = new THREE.Group();
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.34,
      transmission: 0.45,
      depthWrite: false,
    });
    const glassTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.135, 0.38, 28, 1, true),
      glassMat
    );
    glassTube.rotation.z = Math.PI / 2;
    this.couplingTubeGroup.add(glassTube);

    const endCapMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.32,
      metalness: 0.72,
    });
    const capGeo = new THREE.CylinderGeometry(0.148, 0.148, 0.052, 24);
    this.couplingEndCapLeft = new THREE.Mesh(capGeo, endCapMat);
    this.couplingEndCapLeft.rotation.z = Math.PI / 2;
    this.couplingEndCapLeft.position.x = -0.195;
    this.couplingEndCapLeft.castShadow = true;
    this.couplingTubeGroup.add(this.couplingEndCapLeft);

    this.couplingEndCapRight = new THREE.Mesh(capGeo, endCapMat);
    this.couplingEndCapRight.rotation.z = Math.PI / 2;
    this.couplingEndCapRight.position.x = 0.195;
    this.couplingEndCapRight.castShadow = true;
    this.couplingTubeGroup.add(this.couplingEndCapRight);

    // Helical brass-steel spring inside the glass tube
    const springMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.24,
      metalness: 0.82,
    });
    this.couplingSpringMesh = new THREE.Mesh(
      createHelicalSpringGeometry(7.5, 0.086, 0.017),
      springMat
    );
    this.couplingSpringMesh.scale.set(0.36, 1, 1);
    this.couplingSpringMesh.castShadow = true;
    this.couplingTubeGroup.add(this.couplingSpringMesh);

    this.dynamometerGroup.add(this.couplingTubeGroup);

    // Precision 2K Circular Force Dial mounted above coupling
    this.dialAssemblyGroup = new THREE.Group();
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.85,
    });
    const bezelMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.32,
      metalness: 0.7,
    });

    this.dialStemMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.028, 0.42, 14),
      chromeMat
    );
    this.dialStemMesh.position.y = -0.54;
    this.dialStemMesh.castShadow = true;
    this.dialAssemblyGroup.add(this.dialStemMesh);

    const dialR = 0.37;
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(dialR, dialR, 0.085, 36),
      bezelMat
    );
    housing.rotation.x = Math.PI / 2;
    housing.castShadow = true;
    this.dialAssemblyGroup.add(housing);

    // Chrome rim ring
    const chromeRim = new THREE.Mesh(
      new THREE.TorusGeometry(dialR - 0.008, 0.018, 12, 36),
      chromeMat
    );
    chromeRim.position.z = 0.044;
    this.dialAssemblyGroup.add(chromeRim);

    // 2K 1:1 Dial face
    this.dialTexN = createForceDialTexture('N', this.maxAnisotropy);
    this.dialTexT = createForceDialTexture('T', this.maxAnisotropy);
    this.dialFaceMat = new THREE.MeshStandardMaterial({
      map: this.dialTexN,
      roughness: 0.3,
      metalness: 0.06,
    });
    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(dialR - 0.022, 40),
      this.dialFaceMat
    );
    dialFace.position.z = 0.045;
    this.dialAssemblyGroup.add(dialFace);

    // Rotating crimson pointer needle
    this.dialNeedlePivot = new THREE.Group();
    this.dialNeedlePivot.position.z = 0.056;

    const needleMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.25,
      metalness: 0.3,
      emissive: '#991b1b',
      emissiveIntensity: 0.12,
    });
    const needleTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.018, 0.25, 10),
      needleMat
    );
    needleTip.position.y = 0.115;
    this.dialNeedlePivot.add(needleTip);

    const needleTail = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.075, 0.008),
      needleMat
    );
    needleTail.position.y = -0.028;
    this.dialNeedlePivot.add(needleTail);

    const pivotCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.018, 18),
      new THREE.MeshStandardMaterial({
        color: '#eab308',
        roughness: 0.22,
        metalness: 0.82,
      })
    );
    pivotCap.rotation.x = Math.PI / 2;
    this.dialNeedlePivot.add(pivotCap);

    this.dialAssemblyGroup.add(this.dialNeedlePivot);
    this.dynamometerGroup.add(this.dialAssemblyGroup);
    this.stage.scene.add(this.dynamometerGroup);

    // 2. Mechanical Push-Rod Actuators (for 'push' mode)
    this.actuatorLeft = this.createPushActuator();
    this.actuatorRight = this.createPushActuator();
    this.actuatorRight.rotation.y = Math.PI;
    this.stage.scene.add(this.actuatorLeft, this.actuatorRight);

    // 3. Braided light rope meshes (whole + split halves for isolated view)
    const ropeMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      roughness: 0.72,
      metalness: 0.08,
    });
    const unitCyl = new THREE.CylinderGeometry(0.024, 0.024, 1, 12);
    this.ropeHorizontalMesh = new THREE.Mesh(unitCyl, ropeMat);
    this.ropeHorizontalMesh.rotation.z = Math.PI / 2;
    this.ropeHorizontalMesh.castShadow = true;

    this.ropeHorizontalLeftMesh = new THREE.Mesh(unitCyl, ropeMat);
    this.ropeHorizontalLeftMesh.rotation.z = Math.PI / 2;

    this.ropeHorizontalRightMesh = new THREE.Mesh(unitCyl, ropeMat);
    this.ropeHorizontalRightMesh.rotation.z = Math.PI / 2;

    this.ropeVerticalTopMesh = new THREE.Mesh(unitCyl, ropeMat);
    this.ropeVerticalBotMesh = new THREE.Mesh(unitCyl, ropeMat);

    this.ropeArcMesh = new THREE.Mesh(
      new THREE.TorusGeometry(PULLEY_R, 0.024, 10, 24, Math.PI / 2),
      ropeMat
    );

    this.stage.scene.add(
      this.ropeHorizontalMesh,
      this.ropeHorizontalLeftMesh,
      this.ropeHorizontalRightMesh,
      this.ropeVerticalTopMesh,
      this.ropeVerticalBotMesh,
      this.ropeArcMesh
    );

    // 4. Detailed Spoked Brass Corner Pulley (for 'pulley' mode)
    this.pulleyGroup = new THREE.Group();
    const bracketMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.34,
      metalness: 0.68,
    });
    // Dual-cheek mounting bracket
    const cheekGeo = new THREE.BoxGeometry(0.56, 0.14, 0.045);
    const cheekFront = new THREE.Mesh(cheekGeo, bracketMat);
    cheekFront.position.set(-0.22, -0.14, 0.105);
    cheekFront.rotation.z = 0.36;
    const cheekBack = new THREE.Mesh(cheekGeo, bracketMat);
    cheekBack.position.set(-0.22, -0.14, -0.105);
    cheekBack.rotation.z = 0.36;
    const clampBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.3, 0.32),
      bracketMat
    );
    clampBlock.position.set(-0.42, -0.24, 0);
    this.pulleyGroup.add(cheekFront, cheekBack, clampBlock);

    this.pulleyWheel = new THREE.Group();
    const brassWheelMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.24,
      metalness: 0.8,
    });
    const wheelRim = new THREE.Mesh(
      new THREE.TorusGeometry(PULLEY_R - 0.025, 0.036, 14, 36),
      brassWheelMat
    );
    wheelRim.castShadow = true;
    this.pulleyWheel.add(wheelRim);

    const innerHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.12, 20),
      brassWheelMat
    );
    innerHub.rotation.x = Math.PI / 2;
    this.pulleyWheel.add(innerHub);

    // 6 machined brass spokes so wheel rotation is unmistakably crisp
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(PULLEY_R * 1.72, 0.026, 0.05),
        brassWheelMat
      );
      spoke.rotation.z = (s * Math.PI) / 3;
      this.pulleyWheel.add(spoke);
    }

    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.038, 0.28, 16),
      bracketMat
    );
    axle.rotation.x = Math.PI / 2;
    this.pulleyWheel.add(axle);

    this.pulleyGroup.add(this.pulleyWheel);
    this.stage.scene.add(this.pulleyGroup);

    // 5. Interactive clickable interface hit zone (covers coupling + dial)
    this.interfaceHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 1.55, 0.96),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.stage.scene.add(this.interfaceHitMesh);

    this.interfaceGlowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.39, 0.43, 36),
      new THREE.MeshBasicMaterial({
        color: '#10b981',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      })
    );
    this.stage.scene.add(this.interfaceGlowRing);
  }

  private buildWireframesAndCutPlanes(): void {
    // Sky-blue dashed wireframe box for 整体法 (wrapping m1 + m2)
    this.wholeWireBox = createDashedWireBox(0x0284c7, 0.16, 0.09);
    // Crimson & Cobalt dashed wireframe boxes for 隔离法
    this.isoWireBox1 = createDashedWireBox(0xe11d48, 0.13, 0.08);
    this.isoWireBox2 = createDashedWireBox(0x2563eb, 0.13, 0.08);

    const cutTex = createCutPlaneTexture(this.maxAnisotropy);
    const cutMatH = new THREE.MeshBasicMaterial({
      map: cutTex,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cutPlaneH = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 1.25), cutMatH);
    this.cutPlaneH.rotation.y = Math.PI / 2;

    const cutMatV = cutMatH.clone();
    this.cutPlaneV = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.95), cutMatV);
    this.cutPlaneV.rotation.x = Math.PI / 2;

    this.stage.scene.add(
      this.wholeWireBox,
      this.isoWireBox1,
      this.isoWireBox2,
      this.cutPlaneH,
      this.cutPlaneV
    );
  }

  private buildForceArrows(): void {
    this.arrowF1 = createForceArrow(0xf59e0b, 0.04, true);
    this.arrowF2 = createForceArrow(0xea580c, 0.04, true);
    this.arrowFrictionTotal = createForceArrow(0x475569, 0.032, false);
    this.arrowFriction1 = createForceArrow(0x475569, 0.028, false);
    this.arrowFriction2 = createForceArrow(0x475569, 0.028, false);
    this.arrowInternal1 = createForceArrow(0x059669, 0.04, false);
    this.arrowInternal2 = createForceArrow(0x059669, 0.04, false);

    // Bold emerald acceleration arrows (whole-system + isolated per-block)
    this.arrowAccelWhole = createForceArrow(0x10b981, 0.042, false);
    this.arrowAccel1 = createForceArrow(0x10b981, 0.036, false);
    this.arrowAccel2 = createForceArrow(0x10b981, 0.036, false);

    this.stage.scene.add(
      this.arrowF1.group,
      this.arrowF2.group,
      this.arrowFrictionTotal.group,
      this.arrowFriction1.group,
      this.arrowFriction2.group,
      this.arrowInternal1.group,
      this.arrowInternal2.group,
      this.arrowAccelWhole.group,
      this.arrowAccel1.group,
      this.arrowAccel2.group
    );
  }

  private updateSceneVisuals(dt: number): void {
    // Smoothly animate isolation separation
    const targetIso = this.config.isolatedView ? 1 : 0;
    const lerpRate = Math.min(1, dt * 9.5);
    this.isolationAlpha += (targetIso - this.isolationAlpha) * lerpRate;
    if (Math.abs(targetIso - this.isolationAlpha) < 0.002) {
      this.isolationAlpha = targetIso;
    }

    // Smoothly animate dial needle to real-time internalForce
    const targetForce = this.telemetry.internalForce;
    this.displayedForceN += (targetForce - this.displayedForceN) * Math.min(1, dt * 14);
    if (Math.abs(targetForce - this.displayedForceN) < 0.01) {
      this.displayedForceN = targetForce;
    }

    // Switch dial face texture between N and T when topology changes
    if (this.currentDialSymbol !== this.telemetry.internalSymbol) {
      this.currentDialSymbol = this.telemetry.internalSymbol;
      this.dialFaceMat.map =
        this.currentDialSymbol === 'N' ? this.dialTexN : this.dialTexT;
      this.dialFaceMat.needsUpdate = true;
    }

    // Rotate crimson pointer needle (0 N = +135 deg, 20 N = 0 deg, 40 N = -135 deg)
    const dialFrac = Math.max(0, Math.min(1, this.displayedForceN / 40));
    this.dialNeedlePivot.rotation.z =
      (3 * Math.PI) / 4 - dialFrac * ((3 * Math.PI) / 2);

    const iso = this.isolationAlpha;
    const { topology, F1, F2, showForces } = this.config;
    const { w: w1, h: h1, d: d1 } = this.cart1.dims;
    const { w: w2, h: h2, d: d2 } = this.cart2.dims;
    const disp = this.telemetry.displacement;

    const y1 = TABLE_TOP_Y + h1 / 2;
    const y2Table = TABLE_TOP_Y + h2 / 2;

    // Reset visibility
    this.actuatorLeft.visible = false;
    this.actuatorRight.visible = false;
    this.ropeHorizontalMesh.visible = false;
    this.ropeHorizontalLeftMesh.visible = false;
    this.ropeHorizontalRightMesh.visible = false;
    this.ropeVerticalTopMesh.visible = false;
    this.ropeVerticalBotMesh.visible = false;
    this.ropeArcMesh.visible = false;
    this.pulleyGroup.visible = false;
    this.dropCushion.visible = false;
    this.rightBumper.visible = topology !== 'pulley';
    this.hook1Right.visible = false;
    this.hook2Left.visible = false;
    this.hook2Top.visible = false;
    this.cutPlaneH.visible = false;
    this.cutPlaneV.visible = false;

    this.wholeWireBox.visible = false;
    this.isoWireBox1.visible = false;
    this.isoWireBox2.visible = false;

    this.arrowF1.group.visible = false;
    this.arrowF2.group.visible = false;
    this.arrowFrictionTotal.group.visible = false;
    this.arrowFriction1.group.visible = false;
    this.arrowFriction2.group.visible = false;
    this.arrowInternal1.group.visible = false;
    this.arrowInternal2.group.visible = false;
    this.arrowAccelWhole.group.visible = false;
    this.arrowAccel1.group.visible = false;
    this.arrowAccel2.group.visible = false;

    let x1 = 0;
    let x2 = 0;
    let y2 = y2Table;
    const dialCenterWorld = new THREE.Vector3();
    const cart1TopH = h1 + (Math.round(this.config.m1) > 4 ? WEIGHT_H * 2 + 0.08 : WEIGHT_H + 0.06);
    const cart2TopH = h2 + (Math.round(this.config.m2) > 4 ? WEIGHT_H * 2 + 0.08 : WEIGHT_H + 0.06);

    if (topology === 'push') {
      const worldOffset = disp * 0.92;
      const splitExtra = 1.56 * iso; // wide clear gap in isolated view so N21/N12 arrows sit cleanly outside sleds
      const baseMidX = -0.82 + worldOffset;
      const halfGap = COUPLING_REST_LEN * 0.5 + splitExtra * 0.5;

      x1 = baseMidX - halfGap - w1 * 0.5;
      x2 = baseMidX + halfGap + w2 * 0.5;
      y2 = y2Table;

      this.cart1.group.position.set(x1, y1, 0);
      this.cart2.group.position.set(x2, y2, 0);

      // Mechanical push-rod actuators pressing against outer faces
      if (F1 > 0.05) {
        this.actuatorLeft.visible = true;
        this.actuatorLeft.position.set(x1 - w1 * 0.5, y1, 0);
      }
      if (F2 > 0.05) {
        this.actuatorRight.visible = true;
        this.actuatorRight.position.set(x2 + w2 * 0.5, y2, 0);
      }

      // Real physical compression dynamometer between m1 and m2
      const couplingY = TABLE_TOP_Y + Math.min(h1, h2) * 0.5;
      this.dynamometerGroup.visible = true;
      this.dynamometerGroup.position.set(baseMidX, couplingY, 0);

      // Compress helical spring smoothly with N (1.0 -> 0.60 as N goes 0 -> 40 N)
      const compScale = 0.36 * (1 - 0.38 * dialFrac);
      this.couplingSpringMesh.scale.set(compScale, 1, 1);

      // Coupling glass tube smoothly shrinks out when separated so N21/N12 arrows own the gap
      this.couplingTubeGroup.visible = iso < 0.85;
      const tubeScale = Math.max(0.01, 1 - iso * 0.92);
      this.couplingTubeGroup.scale.set(tubeScale, tubeScale, tubeScale);

      // Dial sits prominently above coupling, rising gently in isolated view
      const dialY = 1.06 + 0.24 * iso;
      this.dialAssemblyGroup.position.set(0, dialY, 0.04);
      this.dialStemMesh.visible = iso < 0.72;
      this.dialStemMesh.scale.set(1, Math.max(0.01, 1 - iso * 1.2), 1);

      dialCenterWorld.set(baseMidX, couplingY + dialY, 0.04);

      // Glowing vertical dashed cut-plane in isolated view
      if (iso > 0.12) {
        this.cutPlaneH.visible = true;
        this.cutPlaneH.position.set(baseMidX, TABLE_TOP_Y + 0.62, 0);
        (this.cutPlaneH.material as THREE.MeshBasicMaterial).opacity = 0.85 * iso;
      }

      // 3D dashed wireframe boxes: Whole-system (sky-blue) vs Isolated (crimson + cobalt)
      const maxTopY = TABLE_TOP_Y + Math.max(cart1TopH, cart2TopH);
      if (iso < 0.85) {
        const minX = x1 - w1 * 0.5 - 0.14;
        const maxX = x2 + w2 * 0.5 + 0.14;
        const boxW = maxX - minX;
        const boxH = maxTopY - TABLE_TOP_Y + 0.18;
        const boxD = Math.max(d1, d2) + 0.26;
        this.wholeWireBox.visible = true;
        this.wholeWireBox.position.set(
          (minX + maxX) * 0.5,
          TABLE_TOP_Y + boxH * 0.5 - 0.04,
          0
        );
        updateDashedWireBox(this.wholeWireBox, boxW, boxH, boxD);
        (this.wholeWireBox.material as THREE.LineDashedMaterial).opacity =
          0.88 * (1 - iso);
        this.systemTagWorld.set(
          minX + 0.62,
          TABLE_TOP_Y + boxH + 0.12,
          0
        );
      }
      if (iso > 0.15) {
        const b1H = cart1TopH + 0.16;
        this.isoWireBox1.visible = true;
        this.isoWireBox1.position.set(x1, TABLE_TOP_Y + b1H * 0.5 - 0.03, 0);
        updateDashedWireBox(this.isoWireBox1, w1 + 0.22, b1H, d1 + 0.24);
        (this.isoWireBox1.material as THREE.LineDashedMaterial).opacity = 0.9 * iso;

        const b2H = cart2TopH + 0.16;
        this.isoWireBox2.visible = true;
        this.isoWireBox2.position.set(x2, TABLE_TOP_Y + b2H * 0.5 - 0.03, 0);
        updateDashedWireBox(this.isoWireBox2, w2 + 0.22, b2H, d2 + 0.24);
        (this.isoWireBox2.material as THREE.LineDashedMaterial).opacity = 0.9 * iso;
      }

      // External & internal force arrows
      if (showForces) {
        const f1Len = F1 > 0.05 ? forceToArrowLen(F1) : 0.24;
        const leftFaceX = x1 - w1 * 0.5 - 0.06;
        positionForceArrow(
          this.arrowF1,
          new THREE.Vector3(leftFaceX - f1Len, y1, 0),
          new THREE.Vector3(1, 0, 0),
          f1Len,
          'start'
        );
        if (this.arrowF1.handle) this.arrowF1.handle.visible = true;
        if (this.arrowF1.handleRing) this.arrowF1.handleRing.visible = true;

        const f2Len = F2 > 0.05 ? forceToArrowLen(F2) : 0.24;
        const rightFaceX = x2 + w2 * 0.5 + 0.06;
        positionForceArrow(
          this.arrowF2,
          new THREE.Vector3(rightFaceX + f2Len, y2, 0),
          new THREE.Vector3(-1, 0, 0),
          f2Len,
          'start'
        );

        // Paired internal normal forces N21 (left on m1) & N12 (right on m2) cleanly inside the open gap
        if (iso > 0.25 && this.telemetry.internalForce > 0.05) {
          const maxGapArrowLen = Math.max(0.28, halfGap - 0.12);
          const nLen = Math.min(
            maxGapArrowLen,
            forceToArrowLen(this.telemetry.internalForce) * 0.62 * iso
          );
          const contactY = couplingY + 0.02;
          // N21 sits in the left half of the open gap, pointing left onto m1's right face
          positionForceArrow(
            this.arrowInternal1,
            new THREE.Vector3(baseMidX - 0.05, contactY + 0.12, 0.12),
            new THREE.Vector3(-1, 0, 0),
            nLen
          );
          // N12 sits in the right half of the open gap, pointing right onto m2's left face
          positionForceArrow(
            this.arrowInternal2,
            new THREE.Vector3(baseMidX + 0.05, contactY - 0.12, 0.12),
            new THREE.Vector3(1, 0, 0),
            nLen
          );
        }
      }
    } else if (topology === 'rope') {
      const worldOffset = disp * 0.9;
      const splitExtra = 0.72 * iso;
      const baseMidX = -1.1 + worldOffset;
      const halfRope = ROPE_REST_LEN * 0.5 + splitExtra * 0.5;

      x1 = baseMidX - halfRope - w1 * 0.5;
      x2 = baseMidX + halfRope + w2 * 0.5;
      y2 = y2Table;

      this.cart1.group.position.set(x1, y1, 0);
      this.cart2.group.position.set(x2, y2, 0);

      const ropeY = TABLE_TOP_Y + Math.min(h1, h2) * 0.5;
      const ropeStartX = x1 + w1 * 0.5;
      const ropeEndX = x2 - w2 * 0.5;

      this.hook1Right.visible = true;
      this.hook1Right.position.set(ropeStartX + 0.03, ropeY, 0);
      this.hook2Left.visible = true;
      this.hook2Left.position.set(ropeEndX - 0.03, ropeY, 0);

      // Inline tension dynamometer centered on the rope
      this.dynamometerGroup.visible = true;
      this.dynamometerGroup.position.set(baseMidX, ropeY, 0);
      // Spring stretches as T increases
      const stretchScale = 0.34 * (0.86 + 0.34 * dialFrac);
      this.couplingSpringMesh.scale.set(stretchScale, 1, 1);

      this.couplingTubeGroup.visible = iso < 0.85;
      const tubeScale = Math.max(0.01, 1 - iso * 0.92);
      this.couplingTubeGroup.scale.set(tubeScale, tubeScale, tubeScale);

      const dialY = 1.02 + 0.22 * iso;
      this.dialAssemblyGroup.position.set(0, dialY, 0.04);
      this.dialStemMesh.visible = iso < 0.72;
      this.dialStemMesh.scale.set(1, Math.max(0.01, 1 - iso * 1.2), 1);
      dialCenterWorld.set(baseMidX, ropeY + dialY, 0.04);

      if (iso < 0.15) {
        this.ropeHorizontalMesh.visible = true;
        const len = Math.max(0.05, ropeEndX - ropeStartX);
        this.ropeHorizontalMesh.scale.set(1, len, 1);
        this.ropeHorizontalMesh.position.set(
          (ropeStartX + ropeEndX) * 0.5,
          ropeY,
          0
        );
      } else {
        const cutHalf = 0.42 * iso;
        const leftLen = Math.max(0.05, baseMidX - cutHalf - ropeStartX);
        const rightLen = Math.max(0.05, ropeEndX - (baseMidX + cutHalf));
        this.ropeHorizontalLeftMesh.visible = true;
        this.ropeHorizontalLeftMesh.scale.set(1, leftLen, 1);
        this.ropeHorizontalLeftMesh.position.set(
          ropeStartX + leftLen * 0.5,
          ropeY,
          0
        );
        this.ropeHorizontalRightMesh.visible = true;
        this.ropeHorizontalRightMesh.scale.set(1, rightLen, 1);
        this.ropeHorizontalRightMesh.position.set(
          baseMidX + cutHalf + rightLen * 0.5,
          ropeY,
          0
        );
        this.cutPlaneH.visible = true;
        this.cutPlaneH.position.set(baseMidX, ropeY + 0.18, 0);
        (this.cutPlaneH.material as THREE.MeshBasicMaterial).opacity = 0.85 * iso;
      }

      // Wireframe boxes
      const maxTopY = TABLE_TOP_Y + Math.max(cart1TopH, cart2TopH);
      if (iso < 0.85) {
        const minX = x1 - w1 * 0.5 - 0.14;
        const maxX = x2 + w2 * 0.5 + 0.14;
        const boxW = maxX - minX;
        const boxH = maxTopY - TABLE_TOP_Y + 0.18;
        const boxD = Math.max(d1, d2) + 0.26;
        this.wholeWireBox.visible = true;
        this.wholeWireBox.position.set(
          (minX + maxX) * 0.5,
          TABLE_TOP_Y + boxH * 0.5 - 0.04,
          0
        );
        updateDashedWireBox(this.wholeWireBox, boxW, boxH, boxD);
        (this.wholeWireBox.material as THREE.LineDashedMaterial).opacity =
          0.88 * (1 - iso);
        this.systemTagWorld.set(minX + 0.62, TABLE_TOP_Y + boxH + 0.12, 0);
      }
      if (iso > 0.15) {
        const b1H = cart1TopH + 0.16;
        this.isoWireBox1.visible = true;
        this.isoWireBox1.position.set(x1, TABLE_TOP_Y + b1H * 0.5 - 0.03, 0);
        updateDashedWireBox(this.isoWireBox1, w1 + 0.22, b1H, d1 + 0.24);
        (this.isoWireBox1.material as THREE.LineDashedMaterial).opacity = 0.9 * iso;

        const b2H = cart2TopH + 0.16;
        this.isoWireBox2.visible = true;
        this.isoWireBox2.position.set(x2, TABLE_TOP_Y + b2H * 0.5 - 0.03, 0);
        updateDashedWireBox(this.isoWireBox2, w2 + 0.22, b2H, d2 + 0.24);
        (this.isoWireBox2.material as THREE.LineDashedMaterial).opacity = 0.9 * iso;
      }

      if (showForces) {
        const f1Len = F1 > 0.05 ? forceToArrowLen(F1) : 0.24;
        const rightFaceX = x2 + w2 * 0.5 + 0.04;
        positionForceArrow(
          this.arrowF1,
          new THREE.Vector3(rightFaceX, y2, 0),
          new THREE.Vector3(1, 0, 0),
          f1Len,
          'end'
        );
        if (this.arrowF1.handle) this.arrowF1.handle.visible = true;
        if (this.arrowF1.handleRing) this.arrowF1.handleRing.visible = true;

        if (iso > 0.25 && this.telemetry.internalForce > 0.05) {
          const tLen =
            Math.min(1.0, forceToArrowLen(this.telemetry.internalForce) * 0.68) * iso;
          positionForceArrow(
            this.arrowInternal1,
            new THREE.Vector3(ropeStartX + 0.06, ropeY + 0.12, 0.08),
            new THREE.Vector3(1, 0, 0),
            tLen
          );
          positionForceArrow(
            this.arrowInternal2,
            new THREE.Vector3(ropeEndX - 0.06, ropeY - 0.12, 0.08),
            new THREE.Vector3(-1, 0, 0),
            tLen
          );
        }
      }
    } else {
      // topology === 'pulley'
      const worldOffset = disp * 0.78;
      const pulleyY = y1 - PULLEY_R;
      const ropeTopY = y1;
      const dropX = PULLEY_X + PULLEY_R;

      x1 = 0.35 + worldOffset - 0.35 * iso;
      x2 = dropX;
      y2 = Math.max(0.16 + h2 * 0.5, 1.56 - worldOffset - 0.22 * iso);

      this.cart1.group.position.set(x1, y1, 0);
      this.cart2.group.position.set(x2, y2, 0);

      this.pulleyGroup.visible = true;
      this.pulleyGroup.position.set(PULLEY_X, pulleyY, 0);
      this.pulleyWheel.rotation.z = -worldOffset / PULLEY_R;
      this.dropCushion.visible = true;

      const hook1X = x1 + w1 * 0.5;
      const hook2Y = y2 + h2 * 0.5;
      this.hook1Right.visible = true;
      this.hook1Right.position.set(hook1X + 0.03, ropeTopY, 0);
      this.hook2Top.visible = true;
      this.hook2Top.position.set(dropX, hook2Y + 0.03, 0);

      this.ropeArcMesh.visible = true;
      this.ropeArcMesh.position.set(PULLEY_X, pulleyY, 0);

      // Inline tension dynamometer on horizontal rope segment
      const hMid = (hook1X + PULLEY_X) * 0.5;
      this.dynamometerGroup.visible = true;
      this.dynamometerGroup.position.set(hMid, ropeTopY, 0);
      const stretchScale = 0.34 * (0.86 + 0.34 * dialFrac);
      this.couplingSpringMesh.scale.set(stretchScale, 1, 1);

      this.couplingTubeGroup.visible = iso < 0.85;
      const tubeScale = Math.max(0.01, 1 - iso * 0.92);
      this.couplingTubeGroup.scale.set(tubeScale, tubeScale, tubeScale);

      const dialY = 0.96 + 0.2 * iso;
      this.dialAssemblyGroup.position.set(0, dialY, 0.04);
      this.dialStemMesh.visible = iso < 0.72;
      this.dialStemMesh.scale.set(1, Math.max(0.01, 1 - iso * 1.2), 1);
      dialCenterWorld.set(hMid, ropeTopY + dialY, 0.04);

      if (iso < 0.15) {
        const horizLen = Math.max(0.05, PULLEY_X - hook1X);
        this.ropeHorizontalMesh.visible = true;
        this.ropeHorizontalMesh.scale.set(1, horizLen, 1);
        this.ropeHorizontalMesh.position.set(
          hook1X + horizLen * 0.5,
          ropeTopY,
          0
        );

        const vertLen = Math.max(0.05, pulleyY - hook2Y);
        this.ropeVerticalTopMesh.visible = true;
        this.ropeVerticalTopMesh.scale.set(1, vertLen, 1);
        this.ropeVerticalTopMesh.position.set(
          dropX,
          hook2Y + vertLen * 0.5,
          0
        );
      } else {
        const cutH = 0.3 * iso;
        const hLeft = Math.max(0.05, hMid - cutH - hook1X);
        const hRight = Math.max(0.05, PULLEY_X - (hMid + cutH));
        this.ropeHorizontalLeftMesh.visible = true;
        this.ropeHorizontalLeftMesh.scale.set(1, hLeft, 1);
        this.ropeHorizontalLeftMesh.position.set(hook1X + hLeft * 0.5, ropeTopY, 0);
        this.ropeHorizontalRightMesh.visible = true;
        this.ropeHorizontalRightMesh.scale.set(1, hRight, 1);
        this.ropeHorizontalRightMesh.position.set(
          hMid + cutH + hRight * 0.5,
          ropeTopY,
          0
        );

        const vMid = (pulleyY + hook2Y) * 0.5;
        const cutV = 0.16 * iso;
        const vTop = Math.max(0.05, pulleyY - (vMid + cutV));
        const vBot = Math.max(0.05, vMid - cutV - hook2Y);
        this.ropeVerticalTopMesh.visible = true;
        this.ropeVerticalTopMesh.scale.set(1, vTop, 1);
        this.ropeVerticalTopMesh.position.set(dropX, vMid + cutV + vTop * 0.5, 0);
        this.ropeVerticalBotMesh.visible = true;
        this.ropeVerticalBotMesh.scale.set(1, vBot, 1);
        this.ropeVerticalBotMesh.position.set(dropX, hook2Y + vBot * 0.5, 0);

        this.cutPlaneH.visible = true;
        this.cutPlaneH.position.set(hMid, ropeTopY, 0);
        (this.cutPlaneH.material as THREE.MeshBasicMaterial).opacity = 0.8 * iso;

        this.cutPlaneV.visible = true;
        this.cutPlaneV.position.set(dropX, vMid, 0);
        (this.cutPlaneV.material as THREE.MeshBasicMaterial).opacity = 0.8 * iso;
      }

      // Wireframe boxes
      if (iso < 0.85) {
        const minX = x1 - w1 * 0.5 - 0.16;
        const maxX = dropX + w2 * 0.5 + 0.16;
        const minY = y2 - h2 * 0.5 - 0.12;
        const maxY = TABLE_TOP_Y + cart1TopH + 0.16;
        this.wholeWireBox.visible = true;
        this.wholeWireBox.position.set(
          (minX + maxX) * 0.5,
          (minY + maxY) * 0.5,
          0
        );
        updateDashedWireBox(
          this.wholeWireBox,
          maxX - minX,
          maxY - minY,
          Math.max(d1, d2) + 0.28
        );
        (this.wholeWireBox.material as THREE.LineDashedMaterial).opacity =
          0.85 * (1 - iso);
        this.systemTagWorld.set(minX + 0.72, maxY + 0.12, 0);
      }
      if (iso > 0.15) {
        const b1H = cart1TopH + 0.16;
        this.isoWireBox1.visible = true;
        this.isoWireBox1.position.set(x1, TABLE_TOP_Y + b1H * 0.5 - 0.03, 0);
        updateDashedWireBox(this.isoWireBox1, w1 + 0.22, b1H, d1 + 0.24);
        (this.isoWireBox1.material as THREE.LineDashedMaterial).opacity = 0.9 * iso;

        const b2H = cart2TopH + 0.16;
        this.isoWireBox2.visible = true;
        this.isoWireBox2.position.set(x2, y2 + (b2H - h2) * 0.5, 0);
        updateDashedWireBox(this.isoWireBox2, w2 + 0.22, b2H, d2 + 0.24);
        (this.isoWireBox2.material as THREE.LineDashedMaterial).opacity = 0.9 * iso;
      }

      if (showForces) {
        const mg = this.config.m2 * GRAVITY;
        const gLen = Math.min(1.2, forceToArrowLen(mg) * 0.62);
        positionForceArrow(
          this.arrowF1,
          new THREE.Vector3(x2, y2 - h2 * 0.5 - 0.03, 0),
          new THREE.Vector3(0, -1, 0),
          gLen,
          'end'
        );
        if (this.arrowF1.handle) this.arrowF1.handle.visible = false;
        if (this.arrowF1.handleRing) this.arrowF1.handleRing.visible = false;

        if (iso > 0.25 && this.telemetry.internalForce > 0.05) {
          const tLen =
            Math.min(1.0, forceToArrowLen(this.telemetry.internalForce) * 0.65) * iso;
          positionForceArrow(
            this.arrowInternal1,
            new THREE.Vector3(hook1X + 0.06, ropeTopY, 0.08),
            new THREE.Vector3(1, 0, 0),
            tLen
          );
          positionForceArrow(
            this.arrowInternal2,
            new THREE.Vector3(dropX, hook2Y + 0.06, 0.08),
            new THREE.Vector3(0, 1, 0),
            tLen
          );
        }
      }
    }

    // Friction arrows: 整体法 shows single f总; 隔离法 shows separate f1 and f2
    if (showForces) {
      if (iso < 0.45) {
        const fTot = this.telemetry.f1 + this.telemetry.f2;
        if (Math.abs(fTot) > 0.05) {
          const dir = fTot > 0 ? 1 : -1;
          const len = Math.min(1.35, forceToArrowLen(Math.abs(fTot)) * 0.7);
          const anchorX = topology === 'pulley' ? x1 : (x1 + x2) * 0.5;
          positionForceArrow(
            this.arrowFrictionTotal,
            new THREE.Vector3(anchorX, TABLE_TOP_Y + 0.06, Math.max(d1, d2) * 0.5 + 0.1),
            new THREE.Vector3(dir, 0, 0),
            len
          );
        }
      } else {
        if (Math.abs(this.telemetry.f1) > 0.05) {
          const dir1 = this.telemetry.f1 > 0 ? 1 : -1;
          const f1Len = Math.min(1.05, forceToArrowLen(Math.abs(this.telemetry.f1)) * 0.65);
          positionForceArrow(
            this.arrowFriction1,
            new THREE.Vector3(x1, TABLE_TOP_Y + 0.06, d1 * 0.5 + 0.1),
            new THREE.Vector3(dir1, 0, 0),
            f1Len
          );
        }
        if (topology !== 'pulley' && Math.abs(this.telemetry.f2) > 0.05) {
          const dir2 = this.telemetry.f2 > 0 ? 1 : -1;
          const f2Len = Math.min(1.05, forceToArrowLen(Math.abs(this.telemetry.f2)) * 0.65);
          positionForceArrow(
            this.arrowFriction2,
            new THREE.Vector3(x2, TABLE_TOP_Y + 0.06, d2 * 0.5 + 0.1),
            new THREE.Vector3(dir2, 0, 0),
            f2Len
          );
        }
      }

      // Bold emerald acceleration arrows: single system `a` in 整体法, separate equal `a` in 隔离法
      const absA = Math.abs(this.telemetry.a);
      if (absA > 0.05) {
        const aDir = this.telemetry.a > 0 ? 1 : -1;
        const aLen = Math.min(1.25, 0.5 + absA * 0.1);
        const topClearY = TABLE_TOP_Y + Math.max(cart1TopH, cart2TopH) + 0.45;

        if (iso < 0.45) {
          const aCenterX = topology === 'pulley' ? x1 : (x1 + x2) * 0.5;
          const aY = Math.max(topClearY, dialCenterWorld.y + 0.58);
          positionForceArrow(
            this.arrowAccelWhole,
            new THREE.Vector3(aCenterX - aDir * aLen * 0.5, aY, 0),
            new THREE.Vector3(aDir, 0, 0),
            aLen
          );
        } else {
          const aLenIso = Math.min(0.95, 0.45 + absA * 0.08);
          positionForceArrow(
            this.arrowAccel1,
            new THREE.Vector3(
              x1 - aDir * aLenIso * 0.5,
              TABLE_TOP_Y + cart1TopH + 0.36,
              0
            ),
            new THREE.Vector3(aDir, 0, 0),
            aLenIso
          );

          if (topology === 'pulley') {
            positionForceArrow(
              this.arrowAccel2,
              new THREE.Vector3(x2 + w2 * 0.5 + 0.32, y2 + aLenIso * 0.5, 0),
              new THREE.Vector3(0, -1, 0),
              aLenIso
            );
          } else {
            positionForceArrow(
              this.arrowAccel2,
              new THREE.Vector3(
                x2 - aDir * aLenIso * 0.5,
                TABLE_TOP_Y + cart2TopH + 0.36,
                0
              ),
              new THREE.Vector3(aDir, 0, 0),
              aLenIso
            );
          }
        }
      }
    }

    // Update clickable interface hit zone & hover glow ring centered on dial/coupling
    this.interfaceHitMesh.position.set(
      dialCenterWorld.x,
      (dialCenterWorld.y + this.dynamometerGroup.position.y) * 0.5,
      0
    );
    this.interfaceGlowRing.position.set(
      dialCenterWorld.x,
      dialCenterWorld.y,
      dialCenterWorld.z + 0.06
    );

    this.emitLabels();
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const dom = this.container;
    const hidden: ProjectedPoint = { x: 0, y: 0, visible: false };
    const { showForces } = this.config;

    const projectIf = (visible: boolean, pos: THREE.Vector3): ProjectedPoint =>
      visible ? projectWorldToScreen(pos, cam, dom) : hidden;

    const f1Pos = this.arrowF1.midWorld.clone().add(new THREE.Vector3(0, 0.28, 0));
    const f2Pos = this.arrowF2.midWorld.clone().add(new THREE.Vector3(0, 0.28, 0));
    const fricTotPos = this.arrowFrictionTotal.tipWorld
      .clone()
      .add(new THREE.Vector3(0, -0.2, 0));
    const fric1Pos = this.arrowFriction1.tipWorld
      .clone()
      .add(new THREE.Vector3(0, -0.2, 0));
    const fric2Pos = this.arrowFriction2.tipWorld
      .clone()
      .add(new THREE.Vector3(0, -0.2, 0));
    const int1Pos = this.arrowInternal1.midWorld
      .clone()
      .add(new THREE.Vector3(0, 0.24, 0));
    const int2Pos = this.arrowInternal2.midWorld
      .clone()
      .add(new THREE.Vector3(0, -0.24, 0));
    const accelWholePos = this.arrowAccelWhole.midWorld
      .clone()
      .add(new THREE.Vector3(0, 0.24, 0));
    const accel1Pos = this.arrowAccel1.midWorld
      .clone()
      .add(new THREE.Vector3(0, 0.22, 0));
    const accel2Pos =
      this.config.topology === 'pulley'
        ? this.arrowAccel2.midWorld.clone().add(new THREE.Vector3(0.42, 0, 0))
        : this.arrowAccel2.midWorld.clone().add(new THREE.Vector3(0, 0.22, 0));

    this.callbacks.onLabels({
      f1Ext: projectIf(
        showForces &&
          this.arrowF1.group.visible &&
          (this.config.topology === 'pulley' || this.config.F1 > 0.05),
        f1Pos
      ),
      f2Ext: projectIf(
        showForces &&
          this.arrowF2.group.visible &&
          this.config.topology === 'push' &&
          this.config.F2 > 0.05,
        f2Pos
      ),
      frictionTotal: projectIf(
        showForces && this.arrowFrictionTotal.group.visible,
        fricTotPos
      ),
      friction1: projectIf(
        showForces && this.arrowFriction1.group.visible,
        fric1Pos
      ),
      friction2: projectIf(
        showForces && this.arrowFriction2.group.visible,
        fric2Pos
      ),
      internal1: projectIf(
        showForces &&
          this.arrowInternal1.group.visible &&
          this.isolationAlpha > 0.35,
        int1Pos
      ),
      internal2: projectIf(
        showForces &&
          this.arrowInternal2.group.visible &&
          this.isolationAlpha > 0.35,
        int2Pos
      ),
      accelWhole: projectIf(
        showForces && this.arrowAccelWhole.group.visible,
        accelWholePos
      ),
      accel1: projectIf(showForces && this.arrowAccel1.group.visible, accel1Pos),
      accel2: projectIf(showForces && this.arrowAccel2.group.visible, accel2Pos),
      systemTag: projectIf(
        this.wholeWireBox.visible && this.isolationAlpha < 0.25,
        this.systemTagWorld
      ),
    });
  }

  private emitTelemetry(): void {
    this.callbacks.onTelemetry(this.telemetry);
  }

  private getPointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private setDragPlaneAt(anchorY: number): void {
    const camPos = this.stage.camera.position;
    if (Math.abs(camPos.y - anchorY) > Math.abs(camPos.z) * 1.35) {
      this.dragPlane.setFromNormalAndCoplanarPoint(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, anchorY, 0)
      );
    } else {
      this.dragPlane.setFromNormalAndCoplanarPoint(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, anchorY, 0)
      );
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInCanvas = true;
    this.pointerMoved = false;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };

    this.getPointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    const f1Targets: THREE.Object3D[] = [];
    if (
      this.config.showForces &&
      this.config.topology !== 'pulley' &&
      this.arrowF1.group.visible &&
      this.arrowF1.handle
    ) {
      f1Targets.push(this.arrowF1.handle, this.arrowF1.head, this.arrowF1.shaft);
    }
    if (
      f1Targets.length > 0 &&
      this.raycaster.intersectObjects(f1Targets, false).length > 0
    ) {
      this.activeDrag = 'F1';
      this.cameraRig.setEnabled(false);
      const anchorY =
        this.config.topology === 'push'
          ? this.cart1.group.position.y
          : this.cart2.group.position.y;
      this.dragAnchorFaceX =
        this.config.topology === 'push'
          ? this.cart1.group.position.x - this.cart1.dims.w * 0.5 - 0.06
          : this.cart2.group.position.x + this.cart2.dims.w * 0.5 + 0.04;
      this.setDragPlaneAt(anchorY);
      this.stage.renderer.domElement.style.cursor = 'ew-resize';
      return;
    }

    const f2Targets: THREE.Object3D[] = [];
    if (
      this.config.showForces &&
      this.config.topology === 'push' &&
      this.arrowF2.group.visible &&
      this.arrowF2.handle
    ) {
      f2Targets.push(this.arrowF2.handle, this.arrowF2.head, this.arrowF2.shaft);
    }
    if (
      f2Targets.length > 0 &&
      this.raycaster.intersectObjects(f2Targets, false).length > 0
    ) {
      this.activeDrag = 'F2';
      this.cameraRig.setEnabled(false);
      this.dragAnchorFaceX =
        this.cart2.group.position.x + this.cart2.dims.w * 0.5 + 0.06;
      this.setDragPlaneAt(this.cart2.group.position.y);
      this.stage.renderer.domElement.style.cursor = 'ew-resize';
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) {
      this.pointerMoved = true;
    }

    this.getPointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    if (this.activeDrag) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHitPoint)) {
        if (this.activeDrag === 'F1') {
          const len =
            this.config.topology === 'push'
              ? this.dragAnchorFaceX - this.dragHitPoint.x
              : this.dragHitPoint.x - this.dragAnchorFaceX;
          const nextVal = arrowLenToForce(len, F1_MIN, F1_MAX);
          if (Math.abs(nextVal - this.config.F1) >= 0.49) {
            this.config.F1 = nextVal;
            this.telemetry = solveConnectedAtTime(this.config, this.simTime);
            this.callbacks.onForceChange('F1', nextVal);
            this.emitTelemetry();
          }
        } else if (this.activeDrag === 'F2') {
          const len = this.dragHitPoint.x - this.dragAnchorFaceX;
          const nextVal = arrowLenToForce(len, F2_MIN, F2_MAX);
          if (Math.abs(nextVal - this.config.F2) >= 0.49) {
            this.config.F2 = nextVal;
            this.telemetry = solveConnectedAtTime(this.config, this.simTime);
            this.callbacks.onForceChange('F2', nextVal);
            this.emitTelemetry();
          }
        }
      }
      return;
    }

    const dragHits: THREE.Object3D[] = [];
    if (
      this.config.showForces &&
      this.config.topology !== 'pulley' &&
      this.arrowF1.handle
    ) {
      dragHits.push(this.arrowF1.handle, this.arrowF1.head, this.arrowF1.shaft);
    }
    if (
      this.config.showForces &&
      this.config.topology === 'push' &&
      this.arrowF2.handle
    ) {
      dragHits.push(this.arrowF2.handle, this.arrowF2.head, this.arrowF2.shaft);
    }

    if (
      dragHits.length > 0 &&
      this.raycaster.intersectObjects(dragHits, false).length > 0
    ) {
      this.stage.renderer.domElement.style.cursor = 'ew-resize';
      (this.interfaceGlowRing.material as THREE.MeshBasicMaterial).opacity = 0;
      return;
    }

    const overInterface =
      this.raycaster.intersectObject(this.interfaceHitMesh, false).length > 0;
    this.stage.renderer.domElement.style.cursor = overInterface
      ? 'pointer'
      : 'grab';
    (this.interfaceGlowRing.material as THREE.MeshBasicMaterial).opacity =
      overInterface ? 0.65 : 0;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.activeDrag) {
      this.activeDrag = null;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'grab';
      this.pointerDownInCanvas = false;
      return;
    }

    if (this.pointerDownInCanvas && !this.pointerMoved) {
      this.getPointerNdc(e);
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      if (this.raycaster.intersectObject(this.interfaceHitMesh, false).length > 0) {
        this.callbacks.onToggleIsolatedView();
      }
    }
    this.pointerDownInCanvas = false;
  };

  private onPointerCancel = (): void => {
    if (this.activeDrag) {
      this.activeDrag = null;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'grab';
    }
    this.pointerDownInCanvas = false;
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

  public updateConfig(next: ConnectedBodiesConfig): void {
    const topologyChanged = next.topology !== this.config.topology;
    this.config = { ...next };
    if (topologyChanged) {
      this.simTime = 0;
    }
    this.syncCartGeometryIfNeeded();
    this.updateTrackFrictionAppearance();
    this.telemetry = solveConnectedAtTime(this.config, this.simTime);
    this.emitTelemetry();
  }

  public setPlayback(playing: boolean, speed: number): void {
    this.playing = playing;
    this.playbackSpeed = speed;
    if (playing && this.simTime >= SIM_DURATION - 1e-4) {
      this.simTime = 0;
    }
  }

  public seekTime(t: number): void {
    this.simTime = Math.max(0, Math.min(SIM_DURATION, t));
    this.telemetry = solveConnectedAtTime(this.config, this.simTime);
    this.emitTelemetry();
  }

  public setCameraPreset(presetId: ConnectedBodiesCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (this.playing) {
      this.simTime += dt * this.playbackSpeed;
      if (this.simTime >= SIM_DURATION) {
        this.simTime = SIM_DURATION;
        this.playing = false;
        this.telemetry = solveConnectedAtTime(this.config, this.simTime);
        this.emitTelemetry();
        this.callbacks.onPlaybackEnd();
      } else {
        this.telemetry = solveConnectedAtTime(this.config, this.simTime);
        if (now - this.lastEmittedTelemetryTime > 33) {
          this.lastEmittedTelemetryTime = now;
          this.emitTelemetry();
        }
      }
    }

    this.cameraRig.update(dt);
    this.updateSceneVisuals(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('resize', this.onResize);

    if (this.cart1.frontTex) this.cart1.frontTex.dispose();
    if (this.cart2.frontTex) this.cart2.frontTex.dispose();
    this.brassWeightTex.dispose();
    this.dialTexN.dispose();
    this.dialTexT.dispose();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
