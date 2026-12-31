import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  buildTelemetry,
  clamp,
  getModeDuration,
  HEADING_MAX_DEG,
  HEADING_MIN_DEG,
  PULLEY_X_MAX_M,
  PULLEY_X_MIN_M,
  pulleyXToTime,
  solvePulleyPullAt,
  solveRiverCrossingAt,
} from './physics';
import {
  createBankRulerTexture,
  createNameplateTexture,
  createPulleyWheelTexture,
  createWaterSurfaceTexture,
} from './textures';
import {
  PULLEY_FRONT_PRESET,
  RIVER_PULLEY_CAMERA_PRESETS,
  RiverPulleyConfig,
  RiverPulleyLabels,
  RiverPulleyPresetId,
  RiverPulleyTelemetry,
} from './types';

export interface RiverCrossingPulleySceneCallbacks {
  onTelemetry: (telemetry: RiverPulleyTelemetry) => void;
  onLabels: (labels: RiverPulleyLabels) => void;
  onConfigDrag: (patch: Partial<RiverPulleyConfig>) => void;
}

const HIDDEN_PT: ProjectedPoint = { x: 0, y: 0, visible: false };

// Plinth dimensions
const PLINTH_W = 11.4;
const PLINTH_D = 6.6;
const PLINTH_H = 0.36;

// River mode geometry constants
const RIVER_Z_NEAR = 2.05;
const RIVER_Z_FAR = -2.05;
const RIVER_WORLD_WIDTH = RIVER_Z_NEAR - RIVER_Z_FAR; // 4.10
const RIVER_X_MIN = -5.1;
const RIVER_X_MAX = 5.1;
const RIVER_X_START = -1.35;
const RIVER_WATER_Y = PLINTH_H + 0.08;
const RIVER_VEC_Y = RIVER_WATER_Y + 0.24;
const RIVER_VEC_SCALE = 0.38;

// Pulley mode geometry constants (uniform scale keeps angles 100% geometrically true)
const PULLEY_SCALE = 0.64;
const PULLEY_X_ANCHOR = -2.95;
const PULLEY_WATER_Y = PLINTH_H + 0.32;
const PULLEY_BOW_Y = PULLEY_WATER_Y + 0.14;
const PULLEY_WHEEL_R = 0.24;
const PULLEY_VEC_Z = 0.34;
const PULLEY_VEC_SCALE = 0.56;

interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dirVec: THREE.Vector3) => void;
}

function createVectorArrow3D(
  color: string,
  shaftRadius = 0.032,
  headRadius = 0.088,
  headLength = 0.25
): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.32,
    metalness: 0.16,
  });

  const shaftGeo = new THREE.CylinderGeometry(shaftRadius, shaftRadius, 1, 16);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);
  shaft.castShadow = true;

  const headGeo = new THREE.ConeGeometry(headRadius, headLength, 20);
  headGeo.translate(0, headLength * 0.5, 0);
  const head = new THREE.Mesh(headGeo, mat);
  head.castShadow = true;

  group.add(shaft, head);

  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  const setVector = (origin: THREE.Vector3, dirVec: THREE.Vector3) => {
    const len = dirVec.length();
    if (len < 0.05) {
      group.visible = false;
      return;
    }
    group.visible = true;
    group.position.copy(origin);
    dir.copy(dirVec).divideScalar(len);
    quat.setFromUnitVectors(up, dir);
    group.quaternion.copy(quat);

    const actualHeadLen = Math.min(headLength, len * 0.44);
    const shaftLen = Math.max(0.01, len - actualHeadLen);
    shaft.scale.set(1, shaftLen, 1);
    head.position.set(0, shaftLen, 0);
    head.scale.set(1, actualHeadLen / headLength, 1);
  };

  return { group, shaft, head, setVector };
}

function createDashedLine(
  color: string,
  dashSize = 0.14,
  gapSize = 0.09,
  opacity = 0.85,
  maxPoints = 2
): THREE.Line {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(maxPoints * 3), 3)
  );
  const mat = new THREE.LineDashedMaterial({
    color,
    dashSize,
    gapSize,
    transparent: true,
    opacity,
  });
  const line = new THREE.Line(geo, mat);
  line.computeLineDistances();
  return line;
}

function updateLineSegment(
  line: THREE.Line,
  a: THREE.Vector3,
  b: THREE.Vector3
): void {
  const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
  attr.setXYZ(0, a.x, a.y, a.z);
  attr.setXYZ(1, b.x, b.y, b.z);
  attr.needsUpdate = true;
  line.geometry.setDrawRange(0, 2);
  line.geometry.computeBoundingSphere();
  line.computeLineDistances();
}

function createBoatMesh(): THREE.Group {
  const boat = new THREE.Group();

  // Hull shape pointing along +X by default (bow at +X, stern at -X)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-0.46, -0.2);
  hullShape.lineTo(0.24, -0.22);
  hullShape.quadraticCurveTo(0.48, -0.14, 0.62, 0);
  hullShape.quadraticCurveTo(0.48, 0.14, 0.24, 0.22);
  hullShape.lineTo(-0.46, 0.2);
  hullShape.quadraticCurveTo(-0.54, 0, -0.46, -0.2);

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 3,
  });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.translate(0, 0.14, 0);

  const hullMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.38,
    metalness: 0.08,
  });
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  boat.add(hull);

  // Warm wooden gunwale deck trim
  const deckGeo = new THREE.BoxGeometry(0.64, 0.04, 0.32);
  const deckMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    roughness: 0.58,
    metalness: 0.04,
  });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(-0.04, 0.16, 0);
  deck.castShadow = true;
  boat.add(deck);

  // Sleek cobalt bow accent stripe
  const bowAccent = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.28, 12),
    new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      roughness: 0.34,
      metalness: 0.15,
    })
  );
  bowAccent.rotation.z = -Math.PI / 2;
  bowAccent.position.set(0.46, 0.16, 0);
  boat.add(bowAccent);

  // Small cabin / bench
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.12, 0.22),
    new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.4,
      metalness: 0.2,
    })
  );
  cabin.position.set(-0.14, 0.23, 0);
  cabin.castShadow = true;
  boat.add(cabin);

  return boat;
}

export class RiverCrossingPulleyScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: RiverCrossingPulleySceneCallbacks;

  private config: RiverPulleyConfig;
  private timeS: number;
  private playing = false;
  private playbackSpeed = 0.5;
  private waterScrollPhase = 0;

  private rafId = 0;
  private lastFrameMs = 0;
  private lastTelemetryEmitMs = 0;
  private activePresetId: RiverPulleyPresetId = 'front';

  // Mode root groups
  private riverGroup = new THREE.Group();
  private pulleyGroup = new THREE.Group();

  // Shared water texture (animated)
  private riverWaterTex!: THREE.CanvasTexture;
  private pulleyWaterTex!: THREE.CanvasTexture;

  // River mode objects
  private riverBoat!: THREE.Group;
  private currentArrows: THREE.Group[] = [];
  private rVecBoat!: VectorArrow3D;
  private rVecWater!: VectorArrow3D;
  private rVecResult!: VectorArrow3D;
  private rParaLineA!: THREE.Line;
  private rParaLineB!: THREE.Line;
  private rVelCircle!: THREE.Line;
  private rPerpGuide!: THREE.Line;
  private rPathGuide!: THREE.Line;
  private rWakeLine!: THREE.Line;
  private rDriftLine!: THREE.Line;
  private rLandRing!: THREE.Mesh;
  private rHeadingRing!: THREE.Mesh;
  private rHeadingHitbox!: THREE.Mesh;

  // Pulley mode objects
  private pPierBody!: THREE.Mesh;
  private pPierCap!: THREE.Mesh;
  private pGantryGroup = new THREE.Group();
  private pWheelMesh!: THREE.Mesh;
  private pWinchCarriage = new THREE.Group();
  private pShorePullArrow!: VectorArrow3D;
  private pBoatGroup!: THREE.Group;
  private pBoatHoverRing!: THREE.Mesh;
  private pBoatHitbox!: THREE.Mesh;
  private pRopeSlant!: THREE.Mesh;
  private pRopeHoriz!: THREE.Mesh;
  private pVecBoat!: VectorArrow3D;
  private pVecRope!: VectorArrow3D;
  private pVecPerp!: VectorArrow3D;
  private pProjLineA!: THREE.Line;
  private pProjLineB!: THREE.Line;
  private pRightAngleLine!: THREE.Line;
  private pHorizRefLine!: THREE.Line;
  private pThetaArc!: THREE.Line;
  private pHeightGuideLine!: THREE.Line;

  // Interaction & raycasting
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private riverDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -RIVER_VEC_Y);
  private pulleyDragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragHitPoint = new THREE.Vector3();
  private activeDrag: 'none' | 'heading' | 'pulley-boat' = 'none';
  private pointerDownInCanvas = false;

  // Reusable scratch vectors
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();
  private tmpC = new THREE.Vector3();
  private tmpD = new THREE.Vector3();
  private tmpE = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialConfig: RiverPulleyConfig,
    callbacks: RiverCrossingPulleySceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.timeS = getModeDuration(this.config) * 0.36;

    this.stage = createStudioStage(container, {
      fov: 34,
      shadowExtent: 10.5,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      RIVER_PULLEY_CAMERA_PRESETS,
      'front',
      {
        minDistance: 5.5,
        maxDistance: 28,
        minHorizontalHalfSpan: 5.8,
      }
    );

    this.buildStaticPlinth();
    this.buildRiverModeApparatus();
    this.buildPulleyModeApparatus();

    this.stage.scene.add(this.riverGroup, this.pulleyGroup);

    this.syncModeVisibility();
    this.syncSceneState();
    this.emitTelemetry(true);

    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.animate(this.lastFrameMs);
  }

  private buildStaticPlinth(): void {
    const aniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    // Main laboratory plinth base
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.65,
      metalness: 0.08,
    });
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(PLINTH_W, PLINTH_H, PLINTH_D),
      plinthMat
    );
    plinth.position.set(0, PLINTH_H * 0.5, 0);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    this.stage.scene.add(plinth);

    // Subtle dark aluminum perimeter trim at bottom
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(PLINTH_W + 0.08, 0.06, PLINTH_D + 0.08),
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.45,
        metalness: 0.35,
      })
    );
    trim.position.set(0, 0.03, 0);
    trim.receiveShadow = true;
    this.stage.scene.add(trim);

    // Front bevelled anodized nameplate (1:1 aspect ratio, title ONLY)
    const plateW = 4.6;
    const plateH = 0.28;
    const plateTex = createNameplateTexture(plateW, plateH, aniso);
    const plateBacking = new THREE.Mesh(
      new THREE.BoxGeometry(plateW + 0.08, plateH + 0.04, 0.05),
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.4,
        metalness: 0.5,
      })
    );
    plateBacking.position.set(0, PLINTH_H * 0.54, PLINTH_D * 0.5 + 0.025);
    this.stage.scene.add(plateBacking);

    const plateFace = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.35,
        metalness: 0.12,
      })
    );
    plateFace.position.set(0, PLINTH_H * 0.54, PLINTH_D * 0.5 + 0.054);
    this.stage.scene.add(plateFace);
  }

  private buildRiverModeApparatus(): void {
    const aniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const channelW = RIVER_X_MAX - RIVER_X_MIN + 0.6; // 10.8

    // Riverbed recessed floor
    const bed = new THREE.Mesh(
      new THREE.PlaneGeometry(channelW, RIVER_WORLD_WIDTH),
      new THREE.MeshStandardMaterial({
        color: '#0c4a6e',
        roughness: 0.85,
        metalness: 0.02,
      })
    );
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(0, PLINTH_H + 0.015, 0);
    bed.receiveShadow = true;
    this.riverGroup.add(bed);

    // Translucent flowing water surface
    this.riverWaterTex = createWaterSurfaceTexture(channelW, RIVER_WORLD_WIDTH, aniso);
    const waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(channelW, RIVER_WORLD_WIDTH),
      new THREE.MeshPhysicalMaterial({
        map: this.riverWaterTex,
        color: '#e0f2fe',
        roughness: 0.14,
        metalness: 0.02,
        transmission: 0.25,
        transparent: true,
        opacity: 0.86,
      })
    );
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(0, RIVER_WATER_Y, 0);
    waterMesh.receiveShadow = true;
    this.riverGroup.add(waterMesh);

    // Near & Far stone embankments
    const bankMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.72,
      metalness: 0.04,
    });
    const bankH = 0.24;
    const bankDepth = (PLINTH_D - RIVER_WORLD_WIDTH) * 0.5 - 0.1; // ~1.15
    const nearBank = new THREE.Mesh(
      new THREE.BoxGeometry(channelW, bankH, bankDepth),
      bankMat
    );
    nearBank.position.set(0, PLINTH_H + bankH * 0.5, RIVER_Z_NEAR + bankDepth * 0.5);
    nearBank.receiveShadow = true;
    nearBank.castShadow = true;
    this.riverGroup.add(nearBank);

    const farBank = new THREE.Mesh(
      new THREE.BoxGeometry(channelW, bankH, bankDepth),
      bankMat
    );
    farBank.position.set(0, PLINTH_H + bankH * 0.5, RIVER_Z_FAR - bankDepth * 0.5);
    farBank.receiveShadow = true;
    farBank.castShadow = true;
    this.riverGroup.add(farBank);

    // Calibrated ruler strip along far embankment edge (1:1 aspect ratio)
    const rulerW = channelW - 0.4;
    const rulerH = 0.24;
    const rulerTex = createBankRulerTexture(rulerW, rulerH, aniso);
    const farRuler = new THREE.Mesh(
      new THREE.PlaneGeometry(rulerW, rulerH),
      new THREE.MeshStandardMaterial({
        map: rulerTex,
        roughness: 0.5,
        metalness: 0.05,
      })
    );
    farRuler.rotation.x = -Math.PI / 2;
    farRuler.position.set(0, PLINTH_H + bankH + 0.015, RIVER_Z_FAR - rulerH * 0.5 - 0.04);
    this.riverGroup.add(farRuler);

    // Wooden start pier on near bank
    const pierMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      roughness: 0.65,
      metalness: 0.04,
    });
    const startPier = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.08, 0.56),
      pierMat
    );
    startPier.position.set(RIVER_X_START, PLINTH_H + bankH + 0.02, RIVER_Z_NEAR + 0.14);
    startPier.castShadow = true;
    this.riverGroup.add(startPier);

    // Subtle floating water current arrows (3 rows)
    const arrowMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.35,
      metalness: 0.1,
      transparent: true,
      opacity: 0.65,
    });
    const rowZs = [-1.25, 0.0, 1.25];
    for (let r = 0; r < rowZs.length; r++) {
      for (let c = 0; c < 3; c++) {
        const g = new THREE.Group();
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.018, 0.045), arrowMat);
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.18, 10), arrowMat);
        head.rotation.z = -Math.PI / 2;
        head.position.x = 0.3;
        g.add(shaft, head);
        g.position.set(-3.4 + c * 3.4 + r * 0.6, RIVER_WATER_Y + 0.02, rowZs[r]);
        this.currentArrows.push(g);
        this.riverGroup.add(g);
      }
    }

    // River boat
    this.riverBoat = createBoatMesh();
    this.riverGroup.add(this.riverBoat);

    // 3 semantic velocity vectors
    this.rVecBoat = createVectorArrow3D('#2563eb', 0.032, 0.09, 0.24);
    this.rVecWater = createVectorArrow3D('#0891b2', 0.03, 0.085, 0.23);
    this.rVecResult = createVectorArrow3D('#e11d48', 0.036, 0.098, 0.26);
    this.riverGroup.add(this.rVecBoat.group, this.rVecWater.group, this.rVecResult.group);

    // Parallelogram dashed lines
    this.rParaLineA = createDashedLine('#64748b', 0.12, 0.08, 0.78);
    this.rParaLineB = createDashedLine('#64748b', 0.12, 0.08, 0.78);
    this.riverGroup.add(this.rParaLineA, this.rParaLineB);

    // Velocity circle (for vBoat < vWater tangent construction)
    this.rVelCircle = createDashedLine('#2563eb', 0.1, 0.08, 0.65, 65);
    this.riverGroup.add(this.rVelCircle);

    // Reference guides on water surface
    this.rPerpGuide = createDashedLine('#475569', 0.14, 0.1, 0.6);
    this.rPathGuide = createDashedLine('#e11d48', 0.16, 0.1, 0.72);
    this.rWakeLine = createDashedLine('#e11d48', 0.5, 0.01, 0.95);
    this.rDriftLine = createDashedLine('#f59e0b', 0.12, 0.07, 0.92);
    this.riverGroup.add(this.rPerpGuide, this.rPathGuide, this.rWakeLine, this.rDriftLine);

    // Landing target marker ring on far bank
    this.rLandRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.032, 12, 28),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#e11d48',
        emissiveIntensity: 0.25,
        roughness: 0.3,
      })
    );
    this.rLandRing.rotation.x = Math.PI / 2;
    this.riverGroup.add(this.rLandRing);

    // Interactive heading drag handle at tip of vBoat arrow
    this.rHeadingRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.035, 14, 32),
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        emissive: '#3b82f6',
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    );
    this.rHeadingRing.rotation.x = Math.PI / 2;
    this.riverGroup.add(this.rHeadingRing);

    this.rHeadingHitbox = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.riverGroup.add(this.rHeadingHitbox);
  }

  private buildPulleyModeApparatus(): void {
    const aniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    // Water flume tank on right side (x from PULLEY_X_ANCHOR to +5.15)
    const flumeX0 = PULLEY_X_ANCHOR;
    const flumeX1 = 5.15;
    const flumeW = flumeX1 - flumeX0;
    const flumeCenterX = (flumeX0 + flumeX1) * 0.5;
    const flumeD = 3.2;

    // Dark recessed flume floor
    const flumeFloor = new THREE.Mesh(
      new THREE.BoxGeometry(flumeW, 0.04, flumeD),
      new THREE.MeshStandardMaterial({
        color: '#0c4a6e',
        roughness: 0.8,
      })
    );
    flumeFloor.position.set(flumeCenterX, PLINTH_H + 0.02, 0);
    flumeFloor.receiveShadow = true;
    this.pulleyGroup.add(flumeFloor);

    // Translucent water volume
    this.pulleyWaterTex = createWaterSurfaceTexture(flumeW, flumeD, aniso);
    const waterTop = new THREE.Mesh(
      new THREE.PlaneGeometry(flumeW - 0.04, flumeD - 0.04),
      new THREE.MeshPhysicalMaterial({
        map: this.pulleyWaterTex,
        color: '#e0f2fe',
        roughness: 0.14,
        metalness: 0.02,
        transparent: true,
        opacity: 0.82,
      })
    );
    waterTop.rotation.x = -Math.PI / 2;
    waterTop.position.set(flumeCenterX, PULLEY_WATER_Y, 0);
    waterTop.receiveShadow = true;
    this.pulleyGroup.add(waterTop);

    // Front & back subtle glass walls for cutaway flume aesthetic
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.24,
    });
    const wallH = PULLEY_WATER_Y - PLINTH_H + 0.06;
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(flumeW, wallH, 0.04), glassMat);
    frontGlass.position.set(flumeCenterX, PLINTH_H + wallH * 0.5, flumeD * 0.5);
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(flumeW, wallH, 0.04), glassMat);
    backGlass.position.set(flumeCenterX, PLINTH_H + wallH * 0.5, -flumeD * 0.5);
    const rightWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, wallH + 0.06, flumeD + 0.08),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65 })
    );
    rightWall.position.set(flumeX1 + 0.04, PLINTH_H + (wallH + 0.06) * 0.5, 0);
    this.pulleyGroup.add(frontGlass, backGlass, rightWall);

    // Elevated left shore pier (height dynamically scaled to pulleyHeightM)
    const pierW = 2.25;
    const pierX = PULLEY_X_ANCHOR - pierW * 0.5;
    this.pPierBody = new THREE.Mesh(
      new THREE.BoxGeometry(pierW, 1, flumeD + 0.2),
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.72,
        metalness: 0.05,
      })
    );
    this.pPierBody.position.set(pierX, PLINTH_H + 0.5, 0);
    this.pPierBody.castShadow = true;
    this.pPierBody.receiveShadow = true;
    this.pulleyGroup.add(this.pPierBody);

    this.pPierCap = new THREE.Mesh(
      new THREE.BoxGeometry(pierW + 0.14, 0.12, flumeD + 0.3),
      new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.55,
        metalness: 0.15,
      })
    );
    this.pPierCap.position.set(pierX, PLINTH_H + 1, 0);
    this.pPierCap.castShadow = true;
    this.pulleyGroup.add(this.pPierCap);

    // Pulley bracket & spinning wheel
    const bracketMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.35,
      metalness: 0.55,
    });
    const bracketArmL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.06), bracketMat);
    bracketArmL.position.set(0, -0.14, 0.12);
    const bracketArmR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.06), bracketMat);
    bracketArmR.position.set(0, -0.14, -0.12);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.32, 16), bracketMat);
    axle.rotation.x = Math.PI / 2;

    const wheelTex = createPulleyWheelTexture(aniso);
    const wheelGeo = new THREE.CylinderGeometry(PULLEY_WHEEL_R, PULLEY_WHEEL_R, 0.1, 32);
    wheelGeo.rotateX(Math.PI / 2);
    const wheelSideMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      roughness: 0.35,
      metalness: 0.5,
    });
    const wheelFaceMat = new THREE.MeshStandardMaterial({
      map: wheelTex,
      roughness: 0.35,
      metalness: 0.45,
    });
    this.pWheelMesh = new THREE.Mesh(wheelGeo, [wheelSideMat, wheelFaceMat, wheelFaceMat]);
    this.pWheelMesh.castShadow = true;

    this.pGantryGroup.add(bracketArmL, bracketArmR, axle, this.pWheelMesh);
    this.pulleyGroup.add(this.pGantryGroup);

    // Shore traction carriage / winch block on top of pier
    const carriageBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.24, 0.38),
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.4,
        metalness: 0.4,
      })
    );
    carriageBody.position.set(0, 0.12, 0);
    carriageBody.castShadow = true;
    const carriageAccent = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.06, 0.32),
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        roughness: 0.3,
        metalness: 0.2,
      })
    );
    carriageAccent.position.set(0, 0.26, 0);
    this.pWinchCarriage.add(carriageBody, carriageAccent);
    this.pulleyGroup.add(this.pWinchCarriage);

    this.pShorePullArrow = createVectorArrow3D('#2563eb', 0.026, 0.075, 0.2);
    this.pulleyGroup.add(this.pShorePullArrow.group);

    // Pulley mode boat (facing left toward the dock)
    this.pBoatGroup = createBoatMesh();
    this.pBoatGroup.rotation.y = Math.PI; // bow points along -X
    this.pulleyGroup.add(this.pBoatGroup);

    // Subtle hover/drag ring around boat
    this.pBoatHoverRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.026, 12, 36),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#38bdf8',
        emissiveIntensity: 0.3,
        transparent: true,
        opacity: 0.72,
      })
    );
    this.pBoatHoverRing.rotation.x = Math.PI / 2;
    this.pBoatHoverRing.position.set(0, 0.06, 0);
    this.pBoatGroup.add(this.pBoatHoverRing);

    this.pBoatHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.7, 0.9),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.pBoatHitbox.position.set(0, 0.22, 0);
    this.pBoatGroup.add(this.pBoatHitbox);

    // Taut braided rope (slanted section + horizontal section on pier)
    const ropeMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.7,
      metalness: 0.1,
    });
    const ropeGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 10);
    ropeGeo.translate(0, 0.5, 0);
    this.pRopeSlant = new THREE.Mesh(ropeGeo, ropeMat);
    this.pRopeHoriz = new THREE.Mesh(ropeGeo, ropeMat);
    this.pulleyGroup.add(this.pRopeSlant, this.pRopeHoriz);

    // Orthogonal velocity decomposition vectors at boat bow
    this.pVecBoat = createVectorArrow3D('#e11d48', 0.036, 0.095, 0.25);
    this.pVecRope = createVectorArrow3D('#2563eb', 0.032, 0.088, 0.23);
    this.pVecPerp = createVectorArrow3D('#059669', 0.032, 0.088, 0.23);
    this.pulleyGroup.add(this.pVecBoat.group, this.pVecRope.group, this.pVecPerp.group);

    // Projection dashed rectangle + right-angle square + angle arc θ + height guide
    this.pProjLineA = createDashedLine('#64748b', 0.1, 0.07, 0.8);
    this.pProjLineB = createDashedLine('#64748b', 0.1, 0.07, 0.8);
    this.pRightAngleLine = createDashedLine('#0f172a', 0.5, 0.001, 0.85, 3);
    this.pHorizRefLine = createDashedLine('#475569', 0.14, 0.09, 0.6);
    this.pThetaArc = createDashedLine('#d97706', 0.5, 0.001, 0.95, 28);
    this.pHeightGuideLine = createDashedLine('#64748b', 0.12, 0.08, 0.55);
    this.pulleyGroup.add(
      this.pProjLineA,
      this.pProjLineB,
      this.pRightAngleLine,
      this.pHorizRefLine,
      this.pThetaArc,
      this.pHeightGuideLine
    );
  }

  private syncModeVisibility(): void {
    const isRiver = this.config.mode === 'river';
    this.riverGroup.visible = isRiver;
    this.pulleyGroup.visible = !isRiver;
  }

  private placeCylinderBetween(
    mesh: THREE.Mesh,
    a: THREE.Vector3,
    b: THREE.Vector3
  ): void {
    const dir = this.tmpE.copy(b).sub(a);
    const len = dir.length();
    if (len < 1e-4) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    mesh.position.copy(a);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.divideScalar(len));
    mesh.scale.set(1, len, 1);
  }

  private syncSceneState(): void {
    if (this.config.mode === 'river') {
      this.syncRiverMode();
    } else {
      this.syncPulleyMode();
    }
  }

  private syncRiverMode(): void {
    const snap = solveRiverCrossingAt(this.config, this.timeS);
    const worldPerM = RIVER_WORLD_WIDTH / this.config.riverWidthM;

    const boatX = clamp(
      RIVER_X_START + snap.xDownstreamM * worldPerM,
      RIVER_X_MIN + 0.5,
      RIVER_X_MAX - 0.5
    );
    const boatZ = RIVER_Z_NEAR - snap.yAcrossM * worldPerM;

    this.riverBoat.position.set(boatX, RIVER_WATER_Y - 0.03, boatZ);
    // Heading θ relative to upstream bank (-X): direction vector is (-cosθ, 0, -sinθ)
    const thetaRad = (snap.headingDeg * Math.PI) / 180;
    const headingX = -Math.cos(thetaRad);
    const headingZ = -Math.sin(thetaRad);
    // Boat local +X faces bow; rotation.y maps (+1,0,0) -> (cos(rot), 0, -sin(rot))
    this.riverBoat.rotation.y = Math.atan2(-headingZ, headingX);

    // 3D Velocity Vectors
    const origin = this.tmpA.set(boatX, RIVER_VEC_Y, boatZ);
    const vBoatVec = this.tmpB.set(
      headingX * this.config.vBoat * RIVER_VEC_SCALE,
      0,
      headingZ * this.config.vBoat * RIVER_VEC_SCALE
    );
    const vWaterVec = this.tmpC.set(this.config.vWater * RIVER_VEC_SCALE, 0, 0);
    const vResultVec = this.tmpD.copy(vBoatVec).add(vWaterVec);

    const showVec = this.config.showVectors;
    this.rVecBoat.group.visible = showVec;
    this.rVecWater.group.visible = showVec;
    this.rVecResult.group.visible = showVec;

    if (showVec) {
      this.rVecBoat.setVector(origin, vBoatVec);
      this.rVecWater.setVector(origin, vWaterVec);
      this.rVecResult.setVector(origin, vResultVec);
    }

    // Heading interactive drag handle always visible at tip of vBoat
    const tipBoat = this.tmpE.copy(origin).add(vBoatVec);
    this.rHeadingRing.position.copy(tipBoat);
    this.rHeadingHitbox.position.copy(tipBoat);

    // Parallelogram completion lines
    const tipWater = new THREE.Vector3().copy(origin).add(vWaterVec);
    const tipResult = new THREE.Vector3().copy(origin).add(vResultVec);
    this.rParaLineA.visible = showVec;
    this.rParaLineB.visible = showVec;
    if (showVec) {
      updateLineSegment(this.rParaLineA, tipBoat, tipResult);
      updateLineSegment(this.rParaLineB, tipWater, tipResult);
    }

    // Velocity circle when vBoat < vWater (highlights shortest-displacement tangent!)
    const showCircle = this.config.showGuides && showVec && !snap.canCrossStraight;
    this.rVelCircle.visible = showCircle;
    if (showCircle) {
      const r = this.config.vBoat * RIVER_VEC_SCALE;
      const attr = this.rVelCircle.geometry.getAttribute('position') as THREE.BufferAttribute;
      const segs = 64;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        attr.setXYZ(i, tipWater.x + Math.cos(a) * r, RIVER_VEC_Y - 0.02, tipWater.z + Math.sin(a) * r);
      }
      attr.needsUpdate = true;
      this.rVelCircle.geometry.setDrawRange(0, segs + 1);
      this.rVelCircle.geometry.computeBoundingSphere();
      this.rVelCircle.computeLineDistances();
    }

    // Crossing guides & trajectory
    const showGuides = this.config.showGuides;
    const guideY = RIVER_WATER_Y + 0.03;
    const startPt = new THREE.Vector3(RIVER_X_START, guideY, RIVER_Z_NEAR);
    const perpEndPt = new THREE.Vector3(RIVER_X_START, guideY, RIVER_Z_FAR);
    const landX = clamp(
      RIVER_X_START + snap.totalDriftM * worldPerM,
      RIVER_X_MIN + 0.35,
      RIVER_X_MAX - 0.35
    );
    const landPt = new THREE.Vector3(landX, guideY, RIVER_Z_FAR);
    const boatPt = new THREE.Vector3(boatX, guideY + 0.01, boatZ);

    this.rPerpGuide.visible = showGuides;
    this.rPathGuide.visible = showGuides;
    this.rWakeLine.visible = showGuides;
    this.rDriftLine.visible = showGuides && Math.abs(snap.totalDriftM) > 0.3;
    this.rLandRing.visible = showGuides;

    if (showGuides) {
      updateLineSegment(this.rPerpGuide, startPt, perpEndPt);
      updateLineSegment(this.rPathGuide, startPt, landPt);
      updateLineSegment(this.rWakeLine, startPt, boatPt);
      updateLineSegment(
        this.rDriftLine,
        new THREE.Vector3(RIVER_X_START, guideY + 0.03, RIVER_Z_FAR - 0.08),
        new THREE.Vector3(landX, guideY + 0.03, RIVER_Z_FAR - 0.08)
      );
      this.rLandRing.position.set(landX, guideY + 0.02, RIVER_Z_FAR);
    }
  }

  private syncPulleyMode(): void {
    const snap = solvePulleyPullAt(this.config, this.timeS);
    const H = this.config.pulleyHeightM;
    const yPulley = PULLEY_BOW_Y + H * PULLEY_SCALE;

    // Resize pier height smoothly to match pulley height H
    const pierHeight = Math.max(0.6, yPulley - PULLEY_WHEEL_R - 0.14 - PLINTH_H);
    this.pPierBody.scale.set(1, pierHeight, 1);
    this.pPierBody.position.y = PLINTH_H + pierHeight * 0.5;
    this.pPierCap.position.y = PLINTH_H + pierHeight + 0.06;

    // Position pulley gantry & rotate wheel proportionally to rope pulled in
    this.pGantryGroup.position.set(PULLEY_X_ANCHOR, yPulley, 0);
    const wheelAngle = (snap.pulledLengthM * PULLEY_SCALE) / PULLEY_WHEEL_R;
    this.pWheelMesh.rotation.z = wheelAngle;

    // Position shore winch carriage moving left as rope is pulled in
    const winchTravel = clamp(snap.pulledLengthM / 8.5, 0, 1);
    const winchX = PULLEY_X_ANCHOR - 0.72 - winchTravel * 1.18;
    const pierTopY = PLINTH_H + pierHeight + 0.12;
    this.pWinchCarriage.position.set(winchX, pierTopY, 0);

    // Shore constant pulling speed arrow v绳
    const shoreArrowOrigin = new THREE.Vector3(winchX - 0.08, pierTopY + 0.42, 0);
    const shoreArrowVec = new THREE.Vector3(-this.config.vRope * PULLEY_VEC_SCALE, 0, 0);
    this.pShorePullArrow.setVector(shoreArrowOrigin, shoreArrowVec);

    // Position boat on water surface (bow at xBow, boat center offset +0.58 to right)
    const xBow = PULLEY_X_ANCHOR + snap.xM * PULLEY_SCALE;
    this.pBoatGroup.position.set(xBow + 0.58, PULLEY_WATER_Y - 0.04, 0);

    // Taut rope from boat bow to pulley tangent, and from pulley top to winch carriage
    const bowPt = new THREE.Vector3(xBow, PULLEY_BOW_Y, 0);
    const pulleyBottomTangent = new THREE.Vector3(
      PULLEY_X_ANCHOR + PULLEY_WHEEL_R * 0.35,
      yPulley - PULLEY_WHEEL_R * 0.18,
      0
    );
    const pulleyTopTangent = new THREE.Vector3(
      PULLEY_X_ANCHOR - 0.04,
      yPulley + PULLEY_WHEEL_R * 0.85,
      0
    );
    const winchHook = new THREE.Vector3(winchX + 0.22, pierTopY + 0.16, 0);
    this.placeCylinderBetween(this.pRopeSlant, bowPt, pulleyBottomTangent);
    this.placeCylinderBetween(this.pRopeHoriz, pulleyTopTangent, winchHook);

    // Orthogonal velocity decomposition at boat bow (offset in +Z for unobstructed clarity)
    const thetaRad = (snap.thetaDeg * Math.PI) / 180;
    const cosT = Math.cos(thetaRad);
    const sinT = Math.sin(thetaRad);

    // Cap visual scale gracefully if vBoatActual gets huge at very steep angles
    const effectiveScale = Math.min(PULLEY_VEC_SCALE, 2.7 / Math.max(snap.vBoatActual, 1.0));
    const vecOrigin = new THREE.Vector3(xBow, PULLEY_BOW_Y, PULLEY_VEC_Z);

    const vBoatVec = new THREE.Vector3(-snap.vBoatActual * effectiveScale, 0, 0);
    const vRopeVec = new THREE.Vector3(
      -cosT * snap.vAlongRope * effectiveScale,
      sinT * snap.vAlongRope * effectiveScale,
      0
    );
    const vPerpVec = new THREE.Vector3(
      -sinT * snap.vPerpRope * effectiveScale,
      -cosT * snap.vPerpRope * effectiveScale,
      0
    );

    const showVec = this.config.showVectors;
    this.pVecBoat.group.visible = showVec;
    this.pVecRope.group.visible = showVec;
    this.pVecPerp.group.visible = showVec;
    this.pProjLineA.visible = showVec;
    this.pProjLineB.visible = showVec;
    this.pRightAngleLine.visible = showVec;

    if (showVec) {
      this.pVecBoat.setVector(vecOrigin, vBoatVec);
      this.pVecRope.setVector(vecOrigin, vRopeVec);
      this.pVecPerp.setVector(vecOrigin, vPerpVec);

      const tipBoat = vecOrigin.clone().add(vBoatVec);
      const tipRope = vecOrigin.clone().add(vRopeVec);
      const tipPerp = vecOrigin.clone().add(vPerpVec);

      updateLineSegment(this.pProjLineA, tipRope, tipBoat);
      updateLineSegment(this.pProjLineB, tipPerp, tipBoat);

      // Right-angle square marker between vRope and vPerp
      const sq = 0.2;
      const uRope = vRopeVec.clone().normalize().multiplyScalar(sq);
      const uPerp = vPerpVec.clone().normalize().multiplyScalar(sq);
      const p1 = vecOrigin.clone().add(uRope);
      const p2 = p1.clone().add(uPerp);
      const p3 = vecOrigin.clone().add(uPerp);
      const attr = this.pRightAngleLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      attr.setXYZ(0, p1.x, p1.y, p1.z);
      attr.setXYZ(1, p2.x, p2.y, p2.z);
      attr.setXYZ(2, p3.x, p3.y, p3.z);
      attr.needsUpdate = true;
      this.pRightAngleLine.geometry.setDrawRange(0, 3);
      this.pRightAngleLine.geometry.computeBoundingSphere();
      this.pRightAngleLine.computeLineDistances();
    }

    // Angle arc θ & geometric reference lines
    const showGuides = this.config.showGuides;
    this.pHorizRefLine.visible = showGuides;
    this.pThetaArc.visible = showGuides;
    this.pHeightGuideLine.visible = showGuides;

    if (showGuides) {
      updateLineSegment(
        this.pHorizRefLine,
        new THREE.Vector3(PULLEY_X_ANCHOR, PULLEY_BOW_Y, 0.08),
        new THREE.Vector3(xBow, PULLEY_BOW_Y, 0.08)
      );
      updateLineSegment(
        this.pHeightGuideLine,
        new THREE.Vector3(PULLEY_X_ANCHOR, PULLEY_BOW_Y, 0.08),
        new THREE.Vector3(PULLEY_X_ANCHOR, yPulley, 0.08)
      );

      // Arc from angle π (horizontal left) to angle π - θ (along rope)
      const arcR = 0.68;
      const segs = 24;
      const attr = this.pThetaArc.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i <= segs; i++) {
        const a = Math.PI - (i / segs) * thetaRad;
        attr.setXYZ(
          i,
          xBow + Math.cos(a) * arcR,
          PULLEY_BOW_Y + Math.sin(a) * arcR,
          0.16
        );
      }
      attr.needsUpdate = true;
      this.pThetaArc.geometry.setDrawRange(0, segs + 1);
      this.pThetaArc.geometry.computeBoundingSphere();
      this.pThetaArc.computeLineDistances();
    }
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;

    if (this.config.mode === 'river') {
      const snap = solveRiverCrossingAt(this.config, this.timeS);
      const worldPerM = RIVER_WORLD_WIDTH / this.config.riverWidthM;
      const boatX = clamp(
        RIVER_X_START + snap.xDownstreamM * worldPerM,
        RIVER_X_MIN + 0.5,
        RIVER_X_MAX - 0.5
      );
      const boatZ = RIVER_Z_NEAR - snap.yAcrossM * worldPerM;
      const thetaRad = (snap.headingDeg * Math.PI) / 180;
      const hx = -Math.cos(thetaRad);
      const hz = -Math.sin(thetaRad);

      const showVec = this.config.showVectors;
      const showGuides = this.config.showGuides;

      // Staggered anchor offsets prevent pill overlap
      const vBoatPos = this.tmpA.set(
        boatX + hx * this.config.vBoat * RIVER_VEC_SCALE * 1.15 - 0.25,
        RIVER_VEC_Y + 0.28,
        boatZ + hz * this.config.vBoat * RIVER_VEC_SCALE * 1.15
      );
      const vWaterPos = this.tmpB.set(
        boatX + this.config.vWater * RIVER_VEC_SCALE * 0.85 + 0.25,
        RIVER_VEC_Y + 0.14,
        boatZ + 0.34
      );
      const vResultPos = this.tmpC.set(
        boatX + (this.config.vWater + hx * this.config.vBoat) * RIVER_VEC_SCALE * 1.12 + 0.2,
        RIVER_VEC_Y + 0.36,
        boatZ + hz * this.config.vBoat * RIVER_VEC_SCALE * 1.12 - 0.22
      );

      const landX = clamp(
        RIVER_X_START + snap.totalDriftM * worldPerM,
        RIVER_X_MIN + 0.35,
        RIVER_X_MAX - 0.35
      );
      const driftPos = this.tmpD.set(
        (RIVER_X_START + landX) * 0.5,
        RIVER_WATER_Y + 0.32,
        RIVER_Z_FAR - 0.32
      );
      const riverDPos = this.tmpE.set(
        RIVER_X_START - 0.72,
        RIVER_WATER_Y + 0.24,
        0.15
      );

      this.callbacks.onLabels({
        vBoat: showVec ? projectWorldToScreen(vBoatPos, cam, el) : HIDDEN_PT,
        vWater: showVec ? projectWorldToScreen(vWaterPos, cam, el) : HIDDEN_PT,
        vResult: showVec ? projectWorldToScreen(vResultPos, cam, el) : HIDDEN_PT,
        driftX:
          showGuides && Math.abs(snap.totalDriftM) > 0.4
            ? projectWorldToScreen(driftPos, cam, el)
            : HIDDEN_PT,
        riverD: showGuides ? projectWorldToScreen(riverDPos, cam, el) : HIDDEN_PT,
        pVBoat: HIDDEN_PT,
        pVRope: HIDDEN_PT,
        pVPerp: HIDDEN_PT,
        pTheta: HIDDEN_PT,
        pShorePull: HIDDEN_PT,
      });
    } else {
      const snap = solvePulleyPullAt(this.config, this.timeS);
      const xBow = PULLEY_X_ANCHOR + snap.xM * PULLEY_SCALE;
      const thetaRad = (snap.thetaDeg * Math.PI) / 180;
      const cosT = Math.cos(thetaRad);
      const sinT = Math.sin(thetaRad);
      const effectiveScale = Math.min(PULLEY_VEC_SCALE, 2.7 / Math.max(snap.vBoatActual, 1.0));

      const showVec = this.config.showVectors;
      const showGuides = this.config.showGuides;

      const pVBoatPos = this.tmpA.set(
        xBow - snap.vBoatActual * effectiveScale * 1.15 - 0.25,
        PULLEY_BOW_Y + 0.14,
        PULLEY_VEC_Z
      );
      const pVRopePos = this.tmpB.set(
        xBow - cosT * snap.vAlongRope * effectiveScale * 1.08,
        PULLEY_BOW_Y + sinT * snap.vAlongRope * effectiveScale * 1.08 + 0.34,
        PULLEY_VEC_Z
      );
      const pVPerpPos = this.tmpC.set(
        xBow - sinT * snap.vPerpRope * effectiveScale * 1.05 + 0.25,
        PULLEY_BOW_Y - cosT * snap.vPerpRope * effectiveScale * 1.05 - 0.26,
        PULLEY_VEC_Z
      );
      const pThetaPos = this.tmpD.set(
        xBow - Math.cos(thetaRad * 0.5) * 1.02,
        PULLEY_BOW_Y + Math.sin(thetaRad * 0.5) * 1.02,
        0.2
      );
      const pShorePos = this.tmpE.set(
        this.pWinchCarriage.position.x - 0.2,
        this.pWinchCarriage.position.y + 0.85,
        0
      );

      this.callbacks.onLabels({
        vBoat: HIDDEN_PT,
        vWater: HIDDEN_PT,
        vResult: HIDDEN_PT,
        driftX: HIDDEN_PT,
        riverD: HIDDEN_PT,
        pVBoat: showVec ? projectWorldToScreen(pVBoatPos, cam, el) : HIDDEN_PT,
        pVRope: showVec ? projectWorldToScreen(pVRopePos, cam, el) : HIDDEN_PT,
        pVPerp: showVec ? projectWorldToScreen(pVPerpPos, cam, el) : HIDDEN_PT,
        pTheta: showGuides ? projectWorldToScreen(pThetaPos, cam, el) : HIDDEN_PT,
        pShorePull: projectWorldToScreen(pShorePos, cam, el),
      });
    }
  }

  private emitTelemetry(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryEmitMs < 48) return;
    this.lastTelemetryEmitMs = now;
    this.callbacks.onTelemetry(buildTelemetry(this.config, this.timeS, this.playing));
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInCanvas = true;
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    if (this.config.mode === 'river') {
      const hits = this.raycaster.intersectObject(this.rHeadingHitbox, false);
      if (hits.length > 0) {
        this.activeDrag = 'heading';
        this.cameraRig.setEnabled(false);
        this.stage.renderer.domElement.style.cursor = 'grabbing';
      }
    } else {
      const hits = this.raycaster.intersectObject(this.pBoatHitbox, false);
      if (hits.length > 0) {
        this.activeDrag = 'pulley-boat';
        this.playing = false;
        this.cameraRig.setEnabled(false);
        this.stage.renderer.domElement.style.cursor = 'grabbing';
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    if (this.activeDrag === 'heading') {
      if (this.raycaster.ray.intersectPlane(this.riverDragPlane, this.dragHitPoint)) {
        const dx = this.dragHitPoint.x - this.riverBoat.position.x;
        const dz = this.dragHitPoint.z - this.riverBoat.position.z;
        // Upstream is -X, across river is -Z => θ = atan2(-dz, -dx)
        const rawDeg = (Math.atan2(Math.max(0.05, -dz), -dx) * 180) / Math.PI;
        const headingDeg = Math.round(clamp(rawDeg, HEADING_MIN_DEG, HEADING_MAX_DEG) * 2) / 2;
        if (Math.abs(headingDeg - this.config.headingDeg) >= 0.4) {
          this.config = { ...this.config, headingDeg };
          const dur = getModeDuration(this.config);
          this.timeS = clamp(this.timeS, 0, dur);
          this.syncSceneState();
          this.emitTelemetry(true);
          this.callbacks.onConfigDrag({ headingDeg });
        }
      }
      return;
    }

    if (this.activeDrag === 'pulley-boat') {
      if (this.raycaster.ray.intersectPlane(this.pulleyDragPlane, this.dragHitPoint)) {
        const rawXM = (this.dragHitPoint.x - 0.58 - PULLEY_X_ANCHOR) / PULLEY_SCALE;
        const xM = clamp(rawXM, PULLEY_X_MIN_M, PULLEY_X_MAX_M);
        this.timeS = pulleyXToTime(this.config, xM);
        this.syncSceneState();
        this.emitTelemetry(true);
      }
      return;
    }

    // Hover cursor feedback
    if (this.config.mode === 'river') {
      const hit = this.raycaster.intersectObject(this.rHeadingHitbox, false).length > 0;
      this.stage.renderer.domElement.style.cursor = hit ? 'grab' : 'default';
      this.rHeadingRing.scale.setScalar(hit ? 1.18 : 1.0);
    } else {
      const hit = this.raycaster.intersectObject(this.pBoatHitbox, false).length > 0;
      this.stage.renderer.domElement.style.cursor = hit ? 'grab' : 'default';
      this.pBoatHoverRing.scale.setScalar(hit ? 1.08 : 1.0);
    }
  };

  private onPointerUp = (): void => {
    if (!this.pointerDownInCanvas) return;
    this.pointerDownInCanvas = false;
    if (this.activeDrag !== 'none') {
      this.activeDrag = 'none';
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'default';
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
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  private animate = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    // Animate water flow texture & drifting current arrows
    if (this.config.mode === 'river') {
      const flowRate = 0.09 + this.config.vWater * 0.055;
      this.waterScrollPhase = (this.waterScrollPhase + dt * flowRate) % 1;
      this.riverWaterTex.offset.x = -this.waterScrollPhase;

      const arrowSpeed = 0.45 + this.config.vWater * 0.35;
      for (const arrow of this.currentArrows) {
        arrow.position.x += dt * arrowSpeed;
        if (arrow.position.x > 4.6) {
          arrow.position.x = -4.6;
        }
      }
    } else {
      this.waterScrollPhase = (this.waterScrollPhase + dt * 0.04) % 1;
      this.pulleyWaterTex.offset.x = -this.waterScrollPhase;
    }

    if (this.playing) {
      const duration = getModeDuration(this.config);
      this.timeS += dt * this.playbackSpeed * (this.config.mode === 'river' ? 2.2 : 1.0);
      if (this.timeS >= duration) {
        this.timeS = duration;
        this.playing = false;
        this.syncSceneState();
        this.emitTelemetry(true);
      } else {
        this.syncSceneState();
        this.emitTelemetry(false);
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  public updateConfig(next: RiverPulleyConfig): void {
    const modeChanged = next.mode !== this.config.mode;
    const prevDuration = getModeDuration(this.config);
    const ratio = prevDuration > 1e-4 ? clamp(this.timeS / prevDuration, 0, 1) : 0.35;

    this.config = { ...next };

    if (modeChanged) {
      this.playing = false;
      this.timeS = getModeDuration(this.config) * 0.36;
      this.syncModeVisibility();

      // Smoothly adapt front camera for optimal viewing of each mode
      if (this.activePresetId === 'front') {
        const targetPreset =
          this.config.mode === 'river'
            ? RIVER_PULLEY_CAMERA_PRESETS[0]
            : PULLEY_FRONT_PRESET;
        this.stage.camera.position.set(...targetPreset.position);
        this.cameraRig.controls.target.set(...targetPreset.target);
        this.cameraRig.controls.update();
      }
    } else {
      const nextDuration = getModeDuration(this.config);
      this.timeS = clamp(ratio * nextDuration, 0, nextDuration);
    }

    this.syncSceneState();
    this.emitTelemetry(true);
  }

  public setCameraPreset(presetId: RiverPulleyPresetId): void {
    this.activePresetId = presetId;
    if (presetId === 'front' && this.config.mode === 'pulley') {
      // Smoothly transition to pulley front view
      this.stage.camera.position.set(...PULLEY_FRONT_PRESET.position);
      this.cameraRig.controls.target.set(...PULLEY_FRONT_PRESET.target);
      this.cameraRig.controls.update();
      return;
    }
    this.cameraRig.goToPreset(presetId);
  }

  public togglePlay(): void {
    const duration = getModeDuration(this.config);
    if (!this.playing && this.timeS >= duration - 0.02) {
      this.timeS = 0;
    }
    this.playing = !this.playing;
    this.syncSceneState();
    this.emitTelemetry(true);
  }

  public seekTime(t: number): void {
    const duration = getModeDuration(this.config);
    this.timeS = clamp(t, 0, duration);
    this.syncSceneState();
    this.emitTelemetry(true);
  }

  public restartPlayback(): void {
    this.timeS = 0;
    this.playing = true;
    this.syncSceneState();
    this.emitTelemetry(true);
  }

  public setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = speed;
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
