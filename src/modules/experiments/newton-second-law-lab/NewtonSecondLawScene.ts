import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { solveNewtonLabAtTime } from './physics';
import {
  createBoardFrontRulerTexture,
  createCartFrontTexture,
  createLabNameplateTexture,
  createTickerFrontTexture,
  createWoodBoardTexture,
  PaperTapeRenderer,
} from './textures';
import {
  NEWTON_LAB_CAMERA_PRESETS,
  NewtonLabCameraPresetId,
  NewtonLabConfig,
  NewtonLabTelemetry,
  TILT_MAX_DEG,
  TILT_MIN_DEG,
  TRACK_TRAVEL_M,
} from './types';

export interface NewtonLabLabels {
  cart: ProjectedPoint;
  hanger: ProjectedPoint;
  wedge: ProjectedPoint;
  tape: ProjectedPoint;
}

export interface NewtonSecondLawSceneCallbacks {
  onTelemetry: (t: NewtonLabTelemetry) => void;
  onLabels: (labels: NewtonLabLabels) => void;
  onTiltDrag: (tiltDeg: number) => void;
  onCartClick: () => void;
  onPlaybackEnd: () => void;
}

// World-space apparatus dimensions (calibrated for 1440x900 full framing & 1:1 string conservation)
const PLINTH_H = 0.30;
const BENCH_TOP_Y = 3.65;
const BENCH_THICK = 0.20;
const BENCH_LEFT_X = -4.65;
const BENCH_RIGHT_X = 3.05;
const BENCH_W = BENCH_RIGHT_X - BENCH_LEFT_X; // 7.70
const BENCH_CENTER_X = (BENCH_LEFT_X + BENCH_RIGHT_X) / 2; // -0.80
const BENCH_D = 1.92;

const PIVOT_X = 2.85;
const PIVOT_Y = BENCH_TOP_Y;
const BOARD_W = 5.80;
const BOARD_H = 0.16;
const BOARD_D = 1.18;

const WEDGE_H = 0.82;
const WEDGE_TOP_FLAT = 0.38;
const WEDGE_RAMP_RUN = 1.15;
const WEDGE_CRIT_DEG = (Math.asin(WEDGE_H / BOARD_W) * 180) / Math.PI; // ~8.128 deg

const TRACK_SCALE = 3.6; // world units per meter (0.80 m = 2.88 units)
const CART_W = 0.88;
const CART_H = 0.20;
const CART_D = 0.60;
const WHEEL_R = 0.075;
const CART_START_LOCAL_X = -BOARD_W + 1.56; // -4.24
const TAPE_START_LOCAL_X = -BOARD_W + 0.68; // -5.12
const TAPE_MAX_WORLD_W = CART_START_LOCAL_X - CART_W / 2 - TAPE_START_LOCAL_X + TRACK_TRAVEL_M * TRACK_SCALE;
const TAPE_WORLD_D = 0.24;

const PULLEY_LOCAL_X = 0.18;
const PULLEY_LOCAL_Y = BOARD_H + 0.16;
const PULLEY_R = 0.15;

interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  head2?: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

function createVectorArrow(color: string, doubleHead = false): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: doubleHead ? 0.16 : 0.08,
    roughness: 0.3,
    metalness: 0.2,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.024, 0.024, 1, 14);
  shaftGeo.rotateZ(-Math.PI / 2); // along +X
  shaftGeo.translate(0.5, 0, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.064, 0.17, 16);
  headGeo.rotateZ(-Math.PI / 2); // pointing +X
  headGeo.translate(0.085, 0, 0);
  const head = new THREE.Mesh(headGeo, mat);

  if (doubleHead) {
    const head2 = new THREE.Mesh(headGeo, mat);
    group.add(shaft, head, head2);
    return { group, shaft, head, head2, mat };
  }

  group.add(shaft, head);
  return { group, shaft, head, mat };
}

function updateHorizontalArrow(
  arrow: VectorArrow3D,
  origin: THREE.Vector3,
  dirSign: 1 | -1,
  length: number,
  visible: boolean
): void {
  arrow.group.visible = visible && length > 0.05;
  if (!arrow.group.visible) return;
  arrow.group.position.copy(origin);
  arrow.group.rotation.set(0, dirSign === 1 ? 0 : Math.PI, 0);
  if (arrow.head2) {
    const shaftLen = Math.max(0.08, length - 0.26);
    arrow.shaft.scale.set(shaftLen, 1, 1);
    arrow.head.position.set(shaftLen, 0, 0);
    arrow.head2.position.set(shaftLen + 0.10, 0, 0);
  } else {
    const shaftLen = Math.max(0.06, length - 0.17);
    arrow.shaft.scale.set(shaftLen, 1, 1);
    arrow.head.position.set(shaftLen, 0, 0);
  }
}

function updateDownwardArrow(
  arrow: VectorArrow3D,
  origin: THREE.Vector3,
  length: number,
  visible: boolean
): void {
  arrow.group.visible = visible && length > 0.05;
  if (!arrow.group.visible) return;
  arrow.group.position.copy(origin);
  arrow.group.rotation.set(0, 0, -Math.PI / 2); // +X rotated to -Y
  const shaftLen = Math.max(0.06, length - 0.17);
  arrow.shaft.scale.set(shaftLen, 1, 1);
  arrow.head.position.set(shaftLen, 0, 0);
}

/**
 * Maps board inclination θ (deg) to the wedge shoulder's world X coordinate.
 * Guarantees exact C0 physical contact with zero clipping for all θ in [0°, 16°].
 */
function tiltDegToWedgeX(tiltDeg: number): number {
  const clamped = Math.max(TILT_MIN_DEG, Math.min(TILT_MAX_DEG, tiltDeg));
  const rad = (clamped * Math.PI) / 180;
  if (clamped <= WEDGE_CRIT_DEG) {
    const xL = PIVOT_X - BOARD_W * Math.cos(rad);
    const hL = BOARD_W * Math.sin(rad);
    const rampFrac = Math.max(0, Math.min(1, 1 - Math.max(0, hL - 0.02) / (WEDGE_H - 0.02)));
    return xL - WEDGE_RAMP_RUN * rampFrac;
  }
  return PIVOT_X - WEDGE_H / Math.tan(rad);
}

const WEDGE_X_AT_ZERO = tiltDegToWedgeX(0);
const WEDGE_X_AT_CRIT = tiltDegToWedgeX(WEDGE_CRIT_DEG);
const WEDGE_X_AT_MAX = tiltDegToWedgeX(TILT_MAX_DEG);

function wedgeXToTiltDeg(worldX: number): number {
  const x = Math.max(WEDGE_X_AT_ZERO, Math.min(WEDGE_X_AT_MAX, worldX));
  if (x <= WEDGE_X_AT_CRIT) {
    const u = (x - WEDGE_X_AT_ZERO) / Math.max(1e-4, WEDGE_X_AT_CRIT - WEDGE_X_AT_ZERO);
    return Math.round(u * WEDGE_CRIT_DEG * 10) / 10;
  }
  const rad = Math.atan(WEDGE_H / Math.max(0.2, PIVOT_X - x));
  const deg = (rad * 180) / Math.PI;
  return Math.max(TILT_MIN_DEG, Math.min(TILT_MAX_DEG, Math.round(deg * 10) / 10));
}

export class NewtonSecondLawScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: NewtonSecondLawSceneCallbacks;
  private anisotropy: number;

  private config: NewtonLabConfig;
  private telemetry: NewtonLabTelemetry;
  private currentTime = 0;
  private playing = false;
  private playbackSpeed = 1;

  // Main groups
  private boardGroup = new THREE.Group();
  private wedgeGroup = new THREE.Group();
  private wedgeAccentMat!: THREE.MeshStandardMaterial;
  private cartGroup = new THREE.Group();
  private cartWheels: THREE.Mesh[] = [];
  private cartWeightMeshes: THREE.Mesh[] = [];

  private tickerNeedle!: THREE.Mesh;
  private tickerLedMat!: THREE.MeshStandardMaterial;
  private paperTapeRenderer!: PaperTapeRenderer;
  private paperTapeMesh!: THREE.Mesh;

  private pulleyWheel!: THREE.Mesh;
  private boardStringMesh!: THREE.Mesh;
  private verticalStringMesh!: THREE.Mesh;
  private hangerGroup = new THREE.Group();
  private hangerDiscMeshes: THREE.Mesh[] = [];

  // 3D Force & Acceleration Vectors
  private arrowT = createVectorArrow('#2563eb', false);
  private arrowFric = createVectorArrow('#d97706', false);
  private arrowA = createVectorArrow('#e11d48', true);
  private arrowMg = createVectorArrow('#be123c', false);

  // Owned disposable textures
  private ownedTextures: THREE.Texture[] = [];

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragIntersect = new THREE.Vector3();
  private pointerDownOnCanvas = false;
  private pointerDownClient = { x: 0, y: 0 };
  private dragMode: 'none' | 'wedge' | 'candidate-cart' = 'none';
  private dragOffsetWorldX = 0;

  private rafId = 0;
  private lastFrameTime = performance.now();
  private lastTelemetryEmit = 0;
  private resizeObserver: ResizeObserver;
  private unbindEvents: () => void = () => {};

  constructor(
    container: HTMLElement,
    initialConfig: NewtonLabConfig,
    callbacks: NewtonSecondLawSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.telemetry = solveNewtonLabAtTime(this.config, 0);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 32,
      shadowExtent: 12,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      NEWTON_LAB_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.5,
        maxDistance: 24,
        minHorizontalHalfSpan: 5.8,
      }
    );

    this.buildLabBench();
    this.buildWedgeBlock();
    this.buildInclinedBoard();
    this.buildTickerAndTape();
    this.buildCart();
    this.buildPulleyAndHanger();
    this.buildVectors();

    this.applyGeometryState();
    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.callbacks.onTelemetry(this.telemetry);
    this.lastFrameTime = performance.now();
    this.animate();
  }

  private buildLabBench(): void {
    // 1. Lower dark anodized studio plinth (y = 0 .. PLINTH_H)
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.56,
      metalness: 0.28,
    });
    const plinthD = BENCH_D + 0.14;
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(BENCH_W + 0.16, PLINTH_H, plinthD),
      plinthMat
    );
    plinth.position.set(BENCH_CENTER_X, PLINTH_H / 2, 0);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    this.stage.scene.add(plinth);

    // 2. Dedicated 1:1 front nameplate plaque on lower plinth (title only, zero params)
    const plaqueW = 3.24;
    const plaqueH = 0.23;
    const plaqueTex = createLabNameplateTexture(plaqueW, plaqueH, this.anisotropy);
    this.ownedTextures.push(plaqueTex);
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.35,
      metalness: 0.5,
    });
    const frontMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.38,
      metalness: 0.22,
    });
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(plaqueW, plaqueH, 0.032), [
      frameMat,
      frameMat,
      frameMat,
      frameMat,
      frontMat,
      frameMat,
    ]);
    plaque.position.set(BENCH_CENTER_X, PLINTH_H * 0.5, plinthD / 2 + 0.018);
    plaque.castShadow = true;
    this.stage.scene.add(plaque);

    // 3. Brushed aluminum lab table legs + crossbeam
    const legMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.38,
      metalness: 0.58,
    });
    const legH = BENCH_TOP_Y - BENCH_THICK - PLINTH_H;
    const legGeo = new THREE.BoxGeometry(0.18, legH, 0.18);
    const legXs = [BENCH_LEFT_X + 0.45, BENCH_RIGHT_X - 0.45];
    const legZs = [-BENCH_D / 2 + 0.22, BENCH_D / 2 - 0.22];
    for (const lx of legXs) {
      for (const lz of legZs) {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(lx, PLINTH_H + legH / 2, lz);
        leg.castShadow = true;
        leg.receiveShadow = true;
        this.stage.scene.add(leg);
      }
      // Side stretcher bar
      const sideBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.10, BENCH_D - 0.44),
        legMat
      );
      sideBar.position.set(lx, PLINTH_H + 0.55, 0);
      sideBar.castShadow = true;
      this.stage.scene.add(sideBar);
    }

    // Horizontal rear stabilizer beam
    const crossBar = new THREE.Mesh(
      new THREE.BoxGeometry(BENCH_W - 0.9, 0.12, 0.12),
      legMat
    );
    crossBar.position.set(BENCH_CENTER_X, PLINTH_H + 0.55, -BENCH_D / 2 + 0.22);
    this.stage.scene.add(crossBar);

    // 4. Clean matte lab tabletop (top at y = BENCH_TOP_Y)
    const topMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.52,
      metalness: 0.1,
    });
    const apronMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.46,
      metalness: 0.28,
    });
    const tabletop = new THREE.Mesh(
      new THREE.BoxGeometry(BENCH_W, BENCH_THICK, BENCH_D),
      [apronMat, apronMat, topMat, apronMat, apronMat, apronMat]
    );
    tabletop.position.set(BENCH_CENTER_X, BENCH_TOP_Y - BENCH_THICK / 2, 0);
    tabletop.castShadow = true;
    tabletop.receiveShadow = true;
    this.stage.scene.add(tabletop);

    // 5. Right-end metal pivot saddle on tabletop
    const hingeMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.34,
      metalness: 0.65,
    });
    const hingeCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, BOARD_D + 0.08, 18),
      hingeMat
    );
    hingeCyl.rotation.x = Math.PI / 2;
    hingeCyl.position.set(PIVOT_X, PIVOT_Y, 0);
    hingeCyl.castShadow = true;
    this.stage.scene.add(hingeCyl);
  }

  private buildWedgeBlock(): void {
    // Trapezoidal wooden wedge: flat top [-WEDGE_TOP_FLAT, 0] at y=WEDGE_H,
    // sloping smoothly down to [WEDGE_RAMP_RUN, 0.02] on the right.
    const shape = new THREE.Shape();
    shape.moveTo(-WEDGE_TOP_FLAT, 0);
    shape.lineTo(WEDGE_RAMP_RUN, 0);
    shape.lineTo(WEDGE_RAMP_RUN, 0.02);
    shape.lineTo(0, WEDGE_H);
    shape.lineTo(-WEDGE_TOP_FLAT, WEDGE_H);
    shape.closePath();

    const wedgeD = 1.12;
    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: wedgeD,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    extrudeGeo.translate(0, 0, -wedgeD / 2);

    const wedgeMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      roughness: 0.52,
      metalness: 0.08,
    });
    const wedgeMesh = new THREE.Mesh(extrudeGeo, wedgeMat);
    wedgeMesh.castShadow = true;
    wedgeMesh.receiveShadow = true;
    this.wedgeGroup.add(wedgeMesh);

    // Tactile draggable grip indicator bar on front face of wedge
    this.wedgeAccentMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.25,
      roughness: 0.3,
      metalness: 0.35,
    });
    const gripBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.14, 0.03),
      this.wedgeAccentMat
    );
    gripBar.position.set(-WEDGE_TOP_FLAT / 2, WEDGE_H * 0.48, wedgeD / 2 + 0.02);
    this.wedgeGroup.add(gripBar);

    // Enlarged invisible hit box for effortless mouse/touch dragging
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(WEDGE_TOP_FLAT + WEDGE_RAMP_RUN + 0.25, WEDGE_H + 0.2, wedgeD + 0.25),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.set((WEDGE_RAMP_RUN - WEDGE_TOP_FLAT) / 2, WEDGE_H / 2, 0);
    this.wedgeGroup.add(hitMesh);

    this.wedgeGroup.position.set(tiltDegToWedgeX(this.config.tiltDeg), BENCH_TOP_Y + 0.002, 0);
    this.stage.scene.add(this.wedgeGroup);
  }

  private buildInclinedBoard(): void {
    this.boardGroup.position.set(PIVOT_X, PIVOT_Y, 0);

    const woodTex = createWoodBoardTexture(BOARD_W, BOARD_D, this.anisotropy);
    this.ownedTextures.push(woodTex);

    const travelStartRatio = (CART_START_LOCAL_X + BOARD_W) / BOARD_W;
    const travelSpanRatio = (TRACK_TRAVEL_M * TRACK_SCALE) / BOARD_W;
    const rulerTex = createBoardFrontRulerTexture(
      BOARD_W,
      BOARD_H,
      travelStartRatio,
      travelSpanRatio,
      this.anisotropy
    );
    this.ownedTextures.push(rulerTex);

    const woodTopMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.62,
      metalness: 0.05,
    });
    const woodSideMat = new THREE.MeshStandardMaterial({
      color: '#c9a476',
      roughness: 0.66,
      metalness: 0.05,
    });
    const rulerFrontMat = new THREE.MeshStandardMaterial({
      map: rulerTex,
      roughness: 0.45,
      metalness: 0.14,
    });

    const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W, BOARD_H, BOARD_D), [
      woodSideMat,
      woodSideMat,
      woodTopMat,
      woodSideMat,
      rulerFrontMat,
      woodSideMat,
    ]);
    boardMesh.position.set(-BOARD_W / 2, BOARD_H / 2, 0);
    boardMesh.castShadow = true;
    boardMesh.receiveShadow = true;
    this.boardGroup.add(boardMesh);

    // Subtle low side guide rails (offset above board top so zero z-fighting)
    const railMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.36,
      metalness: 0.55,
    });
    const railGeo = new THREE.BoxGeometry(BOARD_W - 0.16, 0.036, 0.036);
    const frontRail = new THREE.Mesh(railGeo, railMat);
    frontRail.position.set(-BOARD_W / 2, BOARD_H + 0.018, BOARD_D / 2 - 0.03);
    const backRail = new THREE.Mesh(railGeo, railMat);
    backRail.position.set(-BOARD_W / 2, BOARD_H + 0.018, -BOARD_D / 2 + 0.03);
    this.boardGroup.add(frontRail, backRail);

    // Rubber bumper near right end before pulley
    const bumper = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.14, 0.56),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72 })
    );
    bumper.position.set(-0.24, BOARD_H + 0.07, 0);
    bumper.castShadow = true;
    this.boardGroup.add(bumper);

    this.stage.scene.add(this.boardGroup);
  }

  private buildTickerAndTape(): void {
    // 1. Electromagnetic Ticker Timer housing at left end of board
    const tickerW = 0.52;
    const tickerH = 0.30;
    const tickerD = 0.48;
    const tickerTex = createTickerFrontTexture(tickerW, tickerH, this.anisotropy);
    this.ownedTextures.push(tickerTex);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.42,
      metalness: 0.32,
    });
    const frontMat = new THREE.MeshStandardMaterial({
      map: tickerTex,
      roughness: 0.4,
      metalness: 0.25,
    });
    const tickerBox = new THREE.Mesh(new THREE.BoxGeometry(tickerW, tickerH, tickerD), [
      bodyMat,
      bodyMat,
      bodyMat,
      bodyMat,
      frontMat,
      bodyMat,
    ]);
    const tickerX = -BOARD_W + 0.40;
    tickerBox.position.set(tickerX, BOARD_H + tickerH / 2 + 0.002, 0);
    tickerBox.castShadow = true;
    tickerBox.receiveShadow = true;
    this.boardGroup.add(tickerBox);

    // Brass binding posts on top
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.28,
      metalness: 0.75,
    });
    for (const zOff of [-0.12, 0.12]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.08, 14), brassMat);
      post.position.set(tickerX - 0.12, BOARD_H + tickerH + 0.04, zOff);
      this.boardGroup.add(post);
    }

    // Vibrating reed & striker needle (震针) at right exit of timer
    const needleMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      roughness: 0.3,
      metalness: 0.5,
    });
    this.tickerNeedle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.006, 0.14, 10), needleMat);
    this.tickerNeedle.position.set(TAPE_START_LOCAL_X + 0.02, BOARD_H + 0.10, 0);
    this.boardGroup.add(this.tickerNeedle);

    // 50 Hz active status LED on top
    this.tickerLedMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 12), this.tickerLedMat);
    led.position.set(tickerX + 0.14, BOARD_H + tickerH + 0.022, 0.14);
    this.boardGroup.add(led);

    // 2. Dynamic white paper tape with real-time 50 Hz & counting dots
    this.paperTapeRenderer = new PaperTapeRenderer(
      TAPE_MAX_WORLD_W,
      TAPE_WORLD_D,
      this.anisotropy
    );
    const tapeGeo = new THREE.PlaneGeometry(TAPE_MAX_WORLD_W, TAPE_WORLD_D);
    tapeGeo.rotateX(-Math.PI / 2); // lay flat on XZ plane
    tapeGeo.translate(TAPE_MAX_WORLD_W / 2, 0, 0); // anchor left edge at x = 0

    const tapeMat = new THREE.MeshStandardMaterial({
      map: this.paperTapeRenderer.texture,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    this.paperTapeMesh = new THREE.Mesh(tapeGeo, tapeMat);
    this.paperTapeMesh.position.set(TAPE_START_LOCAL_X, BOARD_H + 0.012, 0);
    this.paperTapeMesh.receiveShadow = true;
    this.boardGroup.add(this.paperTapeMesh);
  }

  private buildCart(): void {
    const cartTex = createCartFrontTexture(CART_W, CART_H, this.anisotropy);
    this.ownedTextures.push(cartTex);

    const blueSideMat = new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      roughness: 0.36,
      metalness: 0.24,
    });
    const blueTopMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.34,
      metalness: 0.2,
    });
    const frontMat = new THREE.MeshStandardMaterial({
      map: cartTex,
      roughness: 0.34,
      metalness: 0.18,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(CART_W, CART_H, CART_D), [
      blueSideMat,
      blueSideMat,
      blueTopMat,
      blueSideMat,
      frontMat,
      frontMat,
    ]);
    chassis.position.set(0, WHEEL_R * 2 + CART_H / 2 - 0.02, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.cartGroup.add(chassis);

    // 4 rubber wheels with metallic hubs
    const wheelMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.65,
      metalness: 0.18,
    });
    const hubMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.28,
      metalness: 0.72,
    });
    const wheelGeo = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.06, 20);
    wheelGeo.rotateX(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(WHEEL_R * 0.45, WHEEL_R * 0.45, 0.066, 12);
    hubGeo.rotateX(Math.PI / 2);

    const wx = [-CART_W * 0.32, CART_W * 0.32];
    const wz = [-CART_D * 0.5 - 0.02, CART_D * 0.5 + 0.02];
    for (const x of wx) {
      for (const z of wz) {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        const hub = new THREE.Mesh(hubGeo, hubMat);
        wheel.add(hub);
        wheel.position.set(x, WHEEL_R, z);
        wheel.castShadow = true;
        this.cartGroup.add(wheel);
        this.cartWheels.push(wheel);
      }
    }

    // Front brass string hook & rear paper-tape clamp
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.28,
      metalness: 0.75,
    });
    const frontHook = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 10, 18), brassMat);
    frontHook.position.set(CART_W / 2 + 0.03, WHEEL_R * 2 + CART_H / 2 - 0.02, 0);
    this.cartGroup.add(frontHook);

    const rearClamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.06, 0.26),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.4, metalness: 0.6 })
    );
    rearClamp.position.set(-CART_W / 2 - 0.025, 0.04, 0);
    this.cartGroup.add(rearClamp);

    // Up to 8 removable brass calibration weights seated cleanly on cart top
    const weightMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.26,
      metalness: 0.76,
    });
    const trayY = WHEEL_R * 2 + CART_H - 0.02;
    const weightGeo = new THREE.CylinderGeometry(0.075, 0.078, 0.095, 20);
    for (let i = 0; i < 8; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const wMesh = new THREE.Mesh(weightGeo, weightMat);
      wMesh.position.set(
        -0.27 + col * 0.18,
        trayY + 0.048 + row * 0.098,
        0
      );
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      this.cartGroup.add(wMesh);
      this.cartWeightMeshes.push(wMesh);
    }

    this.cartGroup.position.set(CART_START_LOCAL_X, BOARD_H, 0);
    this.boardGroup.add(this.cartGroup);
  }

  private buildPulleyAndHanger(): void {
    // 1. Pulley clamp bracket & grooved wheel on right end of boardGroup
    const bracketMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.36,
      metalness: 0.65,
    });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.18), bracketMat);
    arm.position.set(0.06, BOARD_H + 0.08, 0);
    arm.castShadow = true;
    this.boardGroup.add(arm);

    const wheelMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.26,
      metalness: 0.78,
    });
    const wheelGeo = new THREE.CylinderGeometry(PULLEY_R, PULLEY_R, 0.075, 28);
    wheelGeo.rotateX(Math.PI / 2);
    this.pulleyWheel = new THREE.Mesh(wheelGeo, wheelMat);
    this.pulleyWheel.position.set(PULLEY_LOCAL_X, PULLEY_LOCAL_Y, 0);
    this.pulleyWheel.castShadow = true;

    // Subtle radial spoke mark so pulley rotation is visually unmistakable
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(PULLEY_R * 1.5, 0.022, 0.082),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 })
    );
    this.pulleyWheel.add(spoke);
    this.boardGroup.add(this.pulleyWheel);

    // 2. Two-segment taut string (along-board segment in boardGroup, vertical segment in world scene)
    const stringMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.55,
      metalness: 0.1,
    });
    const hStringGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 10);
    hStringGeo.rotateZ(-Math.PI / 2);
    hStringGeo.translate(0.5, 0, 0);
    this.boardStringMesh = new THREE.Mesh(hStringGeo, stringMat);
    this.boardGroup.add(this.boardStringMesh);

    const vStringGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 10);
    vStringGeo.translate(0, -0.5, 0);
    this.verticalStringMesh = new THREE.Mesh(vStringGeo, stringMat);
    this.stage.scene.add(this.verticalStringMesh);

    // 3. Hanging slotted weight pan & discs in world space
    const hookMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.32,
      metalness: 0.72,
    });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 12), hookMat);
    stem.position.set(0, -0.21, 0);
    stem.castShadow = true;
    this.hangerGroup.add(stem);

    const basePan = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.036, 24), hookMat);
    basePan.position.set(0, -0.42, 0);
    basePan.castShadow = true;
    this.hangerGroup.add(basePan);

    // Up to 10 slotted brass discs stacked on the pan
    const discMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.28,
      metalness: 0.76,
    });
    const discGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.032, 24);
    for (let i = 0; i < 10; i++) {
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.set(0, -0.386 + i * 0.035, 0);
      disc.castShadow = true;
      this.hangerGroup.add(disc);
      this.hangerDiscMeshes.push(disc);
    }

    this.stage.scene.add(this.hangerGroup);
  }

  private buildVectors(): void {
    // T, f, and a live in boardGroup so they automatically tilt parallel to the inclined board!
    this.boardGroup.add(this.arrowT.group, this.arrowFric.group, this.arrowA.group);
    // mg lives in world scene so it always points straight down (-Y)
    this.stage.scene.add(this.arrowMg.group);
  }

  private applyGeometryState(): void {
    const t = this.telemetry;
    const thetaRad = (this.config.tiltDeg * Math.PI) / 180;

    // 1. Inclined board tilt & left-end wedge position
    this.boardGroup.rotation.z = -thetaRad;
    this.wedgeGroup.position.x = tiltDegToWedgeX(this.config.tiltDeg);
    this.boardGroup.updateMatrixWorld(true);

    // 2. Cart position, wheel spin & top calibration weights
    const travelWorld = t.dispM * TRACK_SCALE;
    const cartLocalX = CART_START_LOCAL_X + travelWorld;
    this.cartGroup.position.set(cartLocalX, BOARD_H, 0);

    const wheelSpin = -travelWorld / WHEEL_R;
    for (const w of this.cartWheels) {
      w.rotation.z = wheelSpin;
    }

    // Cart base is 0.20 kg; show 1 brass block per 0.10 kg above base
    const numWeights = Math.max(
      0,
      Math.min(8, Math.round((this.config.cartMassKg - 0.20) / 0.10))
    );
    this.cartWeightMeshes.forEach((mesh, idx) => {
      mesh.visible = idx < numWeights;
    });

    // 3. Paper tape pulled from ticker timer to cart rear clamp (strict 1:1 UV)
    const cartRearX = cartLocalX - CART_W / 2 - 0.02;
    const visibleTapeW = Math.max(0.22, cartRearX - TAPE_START_LOCAL_X);
    this.paperTapeMesh.scale.set(visibleTapeW / TAPE_MAX_WORLD_W, 1, 1);
    this.paperTapeRenderer.draw(
      t.dispM,
      t.accel,
      t.countingDots,
      visibleTapeW,
      TAPE_MAX_WORLD_W,
      TRACK_SCALE
    );

    // 4. Ticker timer needle vibration & LED feedback
    if (this.playing && t.accel > 1e-4 && !t.finished) {
      const vib = Math.sin(performance.now() * 0.09);
      this.tickerNeedle.position.y = BOARD_H + 0.095 + vib * 0.022;
      this.tickerLedMat.emissiveIntensity = 0.55 + 0.4 * Math.abs(vib);
    } else {
      this.tickerNeedle.position.y = BOARD_H + 0.105;
      this.tickerLedMat.emissiveIntensity = 0.18;
    }

    // 5. Pulley wheel rotation & taut two-segment string
    this.pulleyWheel.rotation.z = -travelWorld / PULLEY_R;

    const cartHookX = cartLocalX + CART_W / 2 + 0.03;
    const stringY = PULLEY_LOCAL_Y + PULLEY_R - 0.01;
    const boardStringLen = Math.max(0.1, PULLEY_LOCAL_X - cartHookX);
    this.boardStringMesh.position.set(cartHookX, stringY, 0);
    this.boardStringMesh.scale.set(boardStringLen, 1, 1);

    // Vertical string & hanging weight pan in world space
    const pulleyRightLocal = new THREE.Vector3(PULLEY_LOCAL_X + PULLEY_R - 0.01, PULLEY_LOCAL_Y, 0);
    const pulleyRightWorld = this.boardGroup.localToWorld(pulleyRightLocal.clone());

    const baseDrop = 0.42;
    const totalDrop = baseDrop + travelWorld;
    this.verticalStringMesh.position.copy(pulleyRightWorld);
    this.verticalStringMesh.scale.set(1, totalDrop, 1);

    this.hangerGroup.position.set(
      pulleyRightWorld.x,
      pulleyRightWorld.y - totalDrop,
      pulleyRightWorld.z
    );

    // Slotted discs on pan (1 to 10 discs proportional to m)
    const numDiscs = Math.max(1, Math.min(10, Math.round(this.config.hangerMassKg / 0.05)));
    this.hangerDiscMeshes.forEach((mesh, idx) => {
      mesh.visible = idx < numDiscs;
    });

    // 6. 3D Force & Acceleration Vectors
    const showV = this.config.showVectors;
    const forceScale = 0.34;
    const tLen = Math.min(1.65, t.tensionN * forceScale);
    const fLen = Math.min(1.45, t.frictionN * forceScale);
    const mgLen = Math.min(1.35, t.mgN * forceScale);
    const aLen = Math.min(1.75, t.accel * 0.28);

    updateHorizontalArrow(
      this.arrowT,
      new THREE.Vector3(cartLocalX + CART_W / 2 + 0.08, BOARD_H + WHEEL_R * 2 + CART_H / 2 + 0.06, 0),
      1,
      tLen,
      showV && t.tensionN > 0.02
    );

    updateHorizontalArrow(
      this.arrowFric,
      new THREE.Vector3(cartLocalX - CART_W * 0.15, BOARD_H + 0.08, CART_D / 2 + 0.08),
      -1,
      fLen,
      showV && t.frictionN > 0.02
    );

    updateHorizontalArrow(
      this.arrowA,
      new THREE.Vector3(cartLocalX - aLen * 0.3, BOARD_H + WHEEL_R * 2 + CART_H + 0.32, 0),
      1,
      aLen,
      showV && t.accel > 0.02
    );

    updateDownwardArrow(
      this.arrowMg,
      new THREE.Vector3(
        this.hangerGroup.position.x,
        this.hangerGroup.position.y - 0.45,
        this.hangerGroup.position.z
      ),
      mgLen,
      showV && t.mgN > 0.02
    );
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const t = this.telemetry;
    const cartLocalX = CART_START_LOCAL_X + t.dispM * TRACK_SCALE;

    // 1. Cart label (high above cart & acceleration arrow)
    const cartWorld = this.boardGroup.localToWorld(
      new THREE.Vector3(cartLocalX, BOARD_H + WHEEL_R * 2 + CART_H + 0.68, 0)
    );

    // 2. Hanging weight pan label (cleanly to the right of hanger)
    const hangerWorld = new THREE.Vector3(
      this.hangerGroup.position.x + 0.62,
      this.hangerGroup.position.y - 0.24,
      0
    );

    // 3. Left wedge label (cleanly below tabletop front near wedge X)
    const wedgeWorld = new THREE.Vector3(
      this.wedgeGroup.position.x - 0.08,
      BENCH_TOP_Y - 0.46,
      BENCH_D / 2 + 0.12
    );

    // 4. Paper tape label (above left-mid section of paper tape, zero overlap with cart)
    const tapeWorld = this.boardGroup.localToWorld(
      new THREE.Vector3(TAPE_START_LOCAL_X + 0.32, BOARD_H + 0.56, 0)
    );

    this.callbacks.onLabels({
      cart: projectWorldToScreen(cartWorld, cam, el),
      hanger: projectWorldToScreen(hangerWorld, cam, el),
      wedge: projectWorldToScreen(wedgeWorld, cam, el),
      tape:
        t.accel > 0.02
          ? projectWorldToScreen(tapeWorld, cam, el)
          : { x: 0, y: 0, visible: false },
    });
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private bindEvents(): void {
    const canvas = this.stage.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      this.pointerDownOnCanvas = true;
      this.pointerDownClient = { x: e.clientX, y: e.clientY };
      this.updatePointerNDC(e);
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

      // 1. Direct horizontal drag on left-end wooden wedge to balance friction
      const wedgeHits = this.raycaster.intersectObject(this.wedgeGroup, true);
      if (wedgeHits.length > 0) {
        this.dragMode = 'wedge';
        this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect);
        this.dragOffsetWorldX = this.wedgeGroup.position.x - this.dragIntersect.x;
        this.cameraRig.setEnabled(false);
        this.wedgeAccentMat.emissiveIntensity = 0.72;
        canvas.style.cursor = 'grabbing';
        return;
      }

      // 2. Click on blue cart to reset and release
      const cartHits = this.raycaster.intersectObject(this.cartGroup, true);
      if (cartHits.length > 0) {
        this.dragMode = 'candidate-cart';
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      this.updatePointerNDC(e);
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

      if (this.dragMode === 'wedge') {
        if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
          const targetWedgeX = this.dragIntersect.x + this.dragOffsetWorldX;
          const nextDeg = wedgeXToTiltDeg(targetWedgeX);
          if (Math.abs(nextDeg - this.config.tiltDeg) >= 0.05) {
            this.config = { ...this.config, tiltDeg: nextDeg };
            this.telemetry = solveNewtonLabAtTime(this.config, this.currentTime);
            this.applyGeometryState();
            this.callbacks.onTiltDrag(nextDeg);
            this.callbacks.onTelemetry(this.telemetry);
          }
        }
        return;
      }

      if (this.dragMode === 'candidate-cart') {
        const dist = Math.hypot(
          e.clientX - this.pointerDownClient.x,
          e.clientY - this.pointerDownClient.y
        );
        if (dist > 8) {
          this.dragMode = 'none';
        }
        return;
      }

      // Hover cursor & accent feedback
      const wedgeHits = this.raycaster.intersectObject(this.wedgeGroup, true);
      if (wedgeHits.length > 0) {
        canvas.style.cursor = 'grab';
        this.wedgeAccentMat.emissiveIntensity = 0.55;
      } else {
        this.wedgeAccentMat.emissiveIntensity = 0.25;
        const cartHits = this.raycaster.intersectObject(this.cartGroup, true);
        canvas.style.cursor = cartHits.length > 0 ? 'pointer' : 'default';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasDownOnCanvas = this.pointerDownOnCanvas;
      const mode = this.dragMode;
      this.pointerDownOnCanvas = false;
      this.dragMode = 'none';
      this.cameraRig.setEnabled(true);
      this.wedgeAccentMat.emissiveIntensity = 0.25;
      canvas.style.cursor = 'default';

      if (!wasDownOnCanvas) return;

      if (mode === 'candidate-cart') {
        const dist = Math.hypot(
          e.clientX - this.pointerDownClient.x,
          e.clientY - this.pointerDownClient.y
        );
        if (dist <= 6) {
          this.callbacks.onCartClick();
        }
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    this.unbindEvents = () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }

  public updateConfig(next: NewtonLabConfig): void {
    this.config = { ...next };
    const nextTelem = solveNewtonLabAtTime(this.config, this.currentTime);
    if (this.currentTime > nextTelem.duration) {
      this.currentTime = nextTelem.duration;
    }
    this.telemetry = solveNewtonLabAtTime(this.config, this.currentTime);
    this.applyGeometryState();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setPlayback(playing: boolean, speed: number): void {
    this.playing = playing;
    this.playbackSpeed = speed;
    if (playing && this.currentTime >= this.telemetry.duration - 1e-4) {
      this.currentTime = 0;
      this.telemetry = solveNewtonLabAtTime(this.config, 0);
      this.applyGeometryState();
      this.callbacks.onTelemetry(this.telemetry);
    }
  }

  public seekTime(t: number): void {
    this.currentTime = Math.max(0, t);
    this.telemetry = solveNewtonLabAtTime(this.config, this.currentTime);
    this.currentTime = this.telemetry.time;
    this.applyGeometryState();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setCameraPreset(presetId: NewtonLabCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.playing) {
      this.currentTime += dt * this.playbackSpeed;
      const nextTelem = solveNewtonLabAtTime(this.config, this.currentTime);
      this.telemetry = nextTelem;

      if (this.currentTime >= nextTelem.duration) {
        this.currentTime = nextTelem.duration;
        this.playing = false;
        this.applyGeometryState();
        this.callbacks.onTelemetry(this.telemetry);
        this.callbacks.onPlaybackEnd();
      } else {
        this.applyGeometryState();
        if (now - this.lastTelemetryEmit >= 33) {
          this.lastTelemetryEmit = now;
          this.callbacks.onTelemetry(this.telemetry);
        }
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.unbindEvents();
    this.resizeObserver.disconnect();
    this.paperTapeRenderer.dispose();
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
