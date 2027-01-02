import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  COIL_LENGTH,
  evaluateLenzState,
  GALVO_FULL_SCALE_MA,
  MAGNET_Y_DEFAULT,
  MAGNET_Y_MAX,
  MAGNET_Y_MIN,
} from './physics';
import {
  createBaseNameplateTexture,
  createGalvanometerDialTexture,
  createMagnetPoleTexture,
  createSilkscreenPlateTexture,
  createWorkbenchDeckTexture,
} from './textures';
import {
  AutoMotionMode,
  LENZ_CAMERA_PRESETS,
  LenzCameraPresetId,
  LenzHistorySample,
  LenzLawConfig,
  LenzTelemetry,
} from './types';

export interface LenzLawLabels {
  magnetLabel: ProjectedPoint;
  coilLabel: ProjectedPoint;
  galvoLabel: ProjectedPoint;
  bOrigLabel: ProjectedPoint;
  bIndLabel: ProjectedPoint;
  forceLabel: ProjectedPoint;
}

export interface LenzLawSceneCallbacks {
  onTelemetry: (telemetry: LenzTelemetry) => void;
  onLabels: (labels: LenzLawLabels) => void;
}

const BENCH_W = 9.4;
const BENCH_D = 5.4;
const BENCH_H = 0.34;
const DECK_Y = BENCH_H;

const SOLENOID_DEFAULT_POS = new THREE.Vector2(-2.05, 0.15);
const GALVO_DEFAULT_POS = new THREE.Vector2(2.15, 0.15);

const BASE_DRAG_X_LIMIT = 3.35;
const BASE_DRAG_Z_LIMIT = 1.55;
const MIN_BASE_SEPARATION = 2.85;

/** 螺线管中心相对底座底面 (DECK_Y) 的局部高度 */
const COIL_CENTER_LOCAL_Y = 1.14;
const MAGNET_W = 0.44;
const MAGNET_H = 1.56;
const MAGNET_D = 0.44;

const HISTORY_WINDOW_S = 6.0;
const HISTORY_SAMPLE_INTERVAL_S = 0.04;

interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
}

function createVectorArrow(colorHex: string): VectorArrow3D {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.32,
    metalness: 0.15,
    emissive: colorHex,
    emissiveIntensity: 0.2,
  });

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 1.0, 20),
    material
  );
  shaft.castShadow = true;
  group.add(shaft);

  const head = new THREE.Mesh(
    new THREE.ConeGeometry(0.115, 0.28, 22),
    material
  );
  head.castShadow = true;
  group.add(head);

  return { group, shaft, head, material };
}

function updateVectorArrow(
  arrow: VectorArrow3D,
  dirY: -1 | 0 | 1,
  length: number,
  colorHex?: string
): void {
  if (dirY === 0 || length < 0.08) {
    arrow.group.visible = false;
    return;
  }
  arrow.group.visible = true;
  if (colorHex) {
    arrow.material.color.set(colorHex);
    arrow.material.emissive.set(colorHex);
  }
  const headH = Math.min(0.28, length * 0.38);
  const shaftH = Math.max(0.06, length - headH);
  arrow.shaft.scale.set(1, shaftH, 1);
  arrow.shaft.position.y = dirY * (shaftH * 0.5 - length * 0.5);

  arrow.head.scale.set(1, headH / 0.28, 1);
  arrow.head.position.y = dirY * (length * 0.5 - headH * 0.5);
  arrow.head.rotation.z = dirY === 1 ? 0 : Math.PI;
}

/**
 * 构建带圆角的平面正交折线曲线，用于零交叉电路走线。
 */
function buildRoundedOrthogonalCurve(
  points: THREE.Vector3[],
  cornerRadius = 0.16
): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>();
  if (points.length < 2) return path;

  let prevEnd = points[0].clone();
  for (let i = 1; i < points.length - 1; i++) {
    const pPrev = points[i - 1];
    const pCurr = points[i];
    const pNext = points[i + 1];

    const vIn = pCurr.clone().sub(pPrev);
    const vOut = pNext.clone().sub(pCurr);
    const lenIn = vIn.length();
    const lenOut = vOut.length();
    if (lenIn < 1e-4 || lenOut < 1e-4) continue;

    const r = Math.min(cornerRadius, lenIn * 0.45, lenOut * 0.45);
    const cornerStart = pCurr.clone().sub(vIn.normalize().multiplyScalar(r));
    const cornerEnd = pCurr.clone().add(vOut.normalize().multiplyScalar(r));

    if (prevEnd.distanceTo(cornerStart) > 1e-4) {
      path.add(new THREE.LineCurve3(prevEnd, cornerStart));
    }
    path.add(new THREE.QuadraticBezierCurve3(cornerStart, pCurr.clone(), cornerEnd));
    prevEnd = cornerEnd;
  }

  const last = points[points.length - 1];
  if (prevEnd.distanceTo(last) > 1e-4) {
    path.add(new THREE.LineCurve3(prevEnd, last.clone()));
  }
  return path;
}

/**
 * 3D 螺旋线曲线，用于铜螺线管绕组与电流光点。
 */
class HelixCurve extends THREE.Curve<THREE.Vector3> {
  private radius: number;
  private height: number;
  private turns: number;

  constructor(radius: number, height: number, turns: number) {
    super();
    this.radius = radius;
    this.height = height;
    this.turns = turns;
  }

  getPoint(t: number, optionalTarget = new THREE.Vector3()): THREE.Vector3 {
    const angle = t * this.turns * Math.PI * 2;
    const x = Math.cos(angle) * this.radius;
    const z = Math.sin(angle) * this.radius;
    const y = (t - 0.5) * this.height;
    return optionalTarget.set(x, y, z);
  }
}

export class LenzLawScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: LenzLawSceneCallbacks;
  private anisotropy: number;

  private config: LenzLawConfig;
  private yMag = MAGNET_Y_DEFAULT;
  private vMag = 0;
  private smoothedVMag = 0;
  private autoMode: AutoMotionMode = 'idle';

  // Flip animation state (keeps N / S letters always upright)
  private displayedPolarity: 1 | -1;
  private flipAnim: { active: boolean; progress: number; targetPolarity: 1 | -1 } = {
    active: false,
    progress: 0,
    targetPolarity: 1,
  };

  // Galvanometer needle damped spring state
  private needleAngle = 0;
  private needleVel = 0;

  // Time & scrolling chart history
  private simTime = 0;
  private lastSampleTime = 0;
  private lastEmitTime = 0;
  private history: LenzHistorySample[] = [];
  private beadPhase = 0;

  // Scene groups
  private solenoidGroup = new THREE.Group();
  private galvoGroup = new THREE.Group();
  private magnetGroup = new THREE.Group();
  private coilWindingMesh: THREE.Mesh | null = null;
  private coilHelixCurve: HelixCurve = new HelixCurve(0.57, COIL_LENGTH - 0.16, 18);
  private currentCoilVisualTurns = 18;
  private topPoleRingMat!: THREE.MeshStandardMaterial;

  // Magnet pole meshes & materials (for crisp upright N/S swap)
  private magnetTopMesh!: THREE.Mesh;
  private magnetBottomMesh!: THREE.Mesh;
  private magnetHoverRing!: THREE.Mesh;
  private magnetNMaterials!: THREE.MeshStandardMaterial[];
  private magnetSMaterials!: THREE.MeshStandardMaterial[];

  // Galvanometer needle pivot
  private needlePivot = new THREE.Group();

  // 3D Vector Arrows
  private bOrigArrow!: VectorArrow3D;
  private bIndArrow!: VectorArrow3D;
  private forceArrow!: VectorArrow3D;

  // Binding post local anchors
  private readonly solenoidPostPosLocal = new THREE.Vector3(0.86, 0.34, 0.52);
  private readonly solenoidPostNegLocal = new THREE.Vector3(0.86, 0.34, -0.52);
  private readonly galvoPostPosLocal = new THREE.Vector3(-0.84, 0.34, 0.52);
  private readonly galvoPostNegLocal = new THREE.Vector3(-0.84, 0.34, -0.52);

  // Dynamic wires & current beads
  private wirePosMesh: THREE.Mesh | null = null;
  private wireNegMesh: THREE.Mesh | null = null;
  private wirePosCurve: THREE.CurvePath<THREE.Vector3> | null = null;
  private wireNegCurve: THREE.CurvePath<THREE.Vector3> | null = null;
  private wirePosMat!: THREE.MeshStandardMaterial;
  private wireNegMat!: THREE.MeshStandardMaterial;
  private wireBeadsPos: THREE.Mesh[] = [];
  private wireBeadsNeg: THREE.Mesh[] = [];
  private coilBeads: THREE.Mesh[] = [];
  private beadMat!: THREE.MeshStandardMaterial;

  // Raycasting & direct 3D drag state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private magnetHitTargets: THREE.Object3D[] = [];
  private solenoidHitTargets: THREE.Object3D[] = [];
  private galvoHitTargets: THREE.Object3D[] = [];

  private dragTarget: 'none' | 'magnet' | 'solenoid' | 'galvo' = 'none';
  private pointerDownOnCanvas = false;
  private magnetDragPlane = new THREE.Plane();
  private magnetDragOffsetY = 0;
  private magnetDragTargetY = MAGNET_Y_DEFAULT;
  private deckDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DECK_Y);
  private baseDragOffset = new THREE.Vector3();

  private rafId = 0;
  private lastFrameMs = 0;
  private disposed = false;

  // Reusable projection vectors
  private _v1 = new THREE.Vector3();
  private _v2 = new THREE.Vector3();
  private _v3 = new THREE.Vector3();
  private _v4 = new THREE.Vector3();
  private _v5 = new THREE.Vector3();
  private _v6 = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialConfig: LenzLawConfig,
    callbacks: LenzLawSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.displayedPolarity = initialConfig.polarity;
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 9,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      LENZ_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.4,
        maxDistance: 24,
        minPolarAngle: 0.14,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 4.9,
      }
    );

    this.buildWorkbench();
    this.buildSolenoidAndMagnet();
    this.buildGalvanometer();
    this.buildWiresAndBeads();
    this.updateWiresGeometry();
    this.bindEvents();

    // Seed initial history so chart renders immediately
    this.history.push({ t: 0, fluxMwb: 0, currentMa: 0 });
    this.emitTelemetry(true);

    this.lastFrameMs = performance.now();
    this.animate(this.lastFrameMs);
  }

  private buildWorkbench(): void {
    const benchGroup = new THREE.Group();

    // Main matte deck with subtle precision grid
    const deckTex = createWorkbenchDeckTexture(BENCH_W, BENCH_D, this.anisotropy);
    const sideMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.55,
      metalness: 0.25,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.82,
      metalness: 0.04,
    });

    const benchMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BENCH_W, BENCH_H, BENCH_D),
      [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
    );
    benchMesh.position.y = BENCH_H * 0.5;
    benchMesh.receiveShadow = true;
    benchMesh.castShadow = true;
    benchGroup.add(benchMesh);

    // Subtle brushed aluminum trim feet
    const footMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.6,
      metalness: 0.4,
    });
    const footGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.06, 20);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const foot = new THREE.Mesh(footGeo, footMat);
        foot.position.set(sx * (BENCH_W * 0.5 - 0.5), 0.03, sz * (BENCH_D * 0.5 - 0.45));
        benchGroup.add(foot);
      }
    }

    // 1:1 front engraved nameplate (ONLY title, zero parameters)
    const plateW = 3.2;
    const plateH = 0.24;
    const plateTex = createBaseNameplateTexture(plateW, plateH, this.anisotropy);
    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.42,
        metalness: 0.35,
      })
    );
    plateMesh.position.set(0, BENCH_H * 0.5, BENCH_D * 0.5 + 0.004);
    benchGroup.add(plateMesh);

    this.stage.scene.add(benchGroup);
  }

  private buildBindingPost(isPositive: boolean): THREE.Group {
    const g = new THREE.Group();
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a359',
      roughness: 0.28,
      metalness: 0.86,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: isPositive ? '#dc2626' : '#1e293b',
      roughness: 0.38,
      metalness: 0.15,
    });

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.06, 20), brassMat);
    collar.position.y = 0.03;
    g.add(collar);

    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.14, 18), brassMat);
    stud.position.y = 0.11;
    g.add(stud);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.08, 20), capMat);
    cap.position.y = 0.18;
    cap.castShadow = true;
    g.add(cap);

    return g;
  }

  private buildSolenoidAndMagnet(): void {
    this.solenoidGroup.position.set(SOLENOID_DEFAULT_POS.x, DECK_Y, SOLENOID_DEFAULT_POS.y);

    // Insulated phenolic base (draggable)
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.52,
      metalness: 0.22,
    });
    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.22, 1.95), baseMat);
    baseMesh.position.y = 0.11;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.solenoidGroup.add(baseMesh);
    this.solenoidHitTargets.push(baseMesh);

    // Silkscreen label on front of solenoid base
    const labelW = 1.08;
    const labelH = 0.26;
    const labelPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(labelW, labelH),
      new THREE.MeshStandardMaterial({
        map: createSilkscreenPlateTexture('螺线管', labelW, labelH, '#0f172a', this.anisotropy),
        roughness: 0.5,
      })
    );
    labelPlate.rotation.x = -Math.PI / 2;
    labelPlate.position.set(-0.18, 0.222, 0.72);
    this.solenoidGroup.add(labelPlate);

    // Binding posts (+ front-right, - back-right)
    const postPos = this.buildBindingPost(true);
    postPos.position.set(this.solenoidPostPosLocal.x, 0.22, this.solenoidPostPosLocal.z);
    this.solenoidGroup.add(postPos);

    const postNeg = this.buildBindingPost(false);
    postNeg.position.set(this.solenoidPostNegLocal.x, 0.22, this.solenoidPostNegLocal.z);
    this.solenoidGroup.add(postNeg);

    // Translucent polycarbonate bobbin (allows seeing magnet inside!)
    const flangeMat = new THREE.MeshPhysicalMaterial({
      color: '#e2e8f0',
      roughness: 0.25,
      metalness: 0.05,
      transmission: 0.45,
      transparent: true,
      opacity: 0.85,
    });
    const flangeGeo = new THREE.CylinderGeometry(0.72, 0.72, 0.08, 40);
    const botFlange = new THREE.Mesh(flangeGeo, flangeMat);
    botFlange.position.y = COIL_CENTER_LOCAL_Y - COIL_LENGTH * 0.5 + 0.02;
    botFlange.castShadow = true;
    botFlange.receiveShadow = true;
    this.solenoidGroup.add(botFlange);
    this.solenoidHitTargets.push(botFlange);

    const topFlange = new THREE.Mesh(flangeGeo, flangeMat);
    topFlange.position.y = COIL_CENTER_LOCAL_Y + COIL_LENGTH * 0.5 - 0.02;
    topFlange.castShadow = true;
    this.solenoidGroup.add(topFlange);
    this.solenoidHitTargets.push(topFlange);

    // Inner clear hollow glass bobbin core
    const innerTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, COIL_LENGTH, 36, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: '#f8fafc',
        roughness: 0.12,
        metalness: 0.0,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    innerTube.position.y = COIL_CENTER_LOCAL_Y;
    this.solenoidGroup.add(innerTube);

    // Equivalent top-pole indicator ring on top flange (glows N red / S blue during induction)
    this.topPoleRingMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      emissive: '#94a3b8',
      emissiveIntensity: 0.0,
      roughness: 0.35,
      metalness: 0.2,
    });
    const topPoleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.036, 16, 48),
      this.topPoleRingMat
    );
    topPoleRing.rotation.x = Math.PI / 2;
    topPoleRing.position.y = COIL_CENTER_LOCAL_Y + COIL_LENGTH * 0.5 + 0.035;
    this.solenoidGroup.add(topPoleRing);

    // Copper helical winding
    this.rebuildCoilWinding();

    // Twin sleek vertical brushed-steel guide rods + minimal top arch
    const railMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.26,
      metalness: 0.82,
    });
    const railH = 4.45;
    for (const side of [-1, 1]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, railH, 16), railMat);
      rod.position.set(side * 0.84, 0.22 + railH * 0.5, 0);
      rod.castShadow = true;
      this.solenoidGroup.add(rod);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.06, 0.09), railMat);
    topBar.position.set(0, 0.22 + railH, 0);
    this.solenoidGroup.add(topBar);

    // Subtle vertical axis guide line inside coil
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.26, 0),
      new THREE.Vector3(0, 4.62, 0),
    ]);
    const axisLine = new THREE.Line(
      axisGeo,
      new THREE.LineDashedMaterial({
        color: '#94a3b8',
        dashSize: 0.1,
        gapSize: 0.08,
        transparent: true,
        opacity: 0.55,
      })
    );
    axisLine.computeLineDistances();
    this.solenoidGroup.add(axisLine);

    // 3D Vector Arrows (B原, B感, F磁)
    this.bOrigArrow = createVectorArrow('#dc2626');
    this.bOrigArrow.group.position.set(-1.12, COIL_CENTER_LOCAL_Y, 0.25);
    this.solenoidGroup.add(this.bOrigArrow.group);

    this.bIndArrow = createVectorArrow('#10b981');
    this.bIndArrow.group.position.set(1.12, COIL_CENTER_LOCAL_Y, 0.25);
    this.solenoidGroup.add(this.bIndArrow.group);

    this.forceArrow = createVectorArrow('#f59e0b');
    this.solenoidGroup.add(this.forceArrow.group);

    // Directly 3D-draggable Bar Magnet
    this.buildBarMagnet();
    this.solenoidGroup.add(this.magnetGroup);

    this.stage.scene.add(this.solenoidGroup);
  }

  private buildBarMagnet(): void {
    const halfH = MAGNET_H * 0.5;
    const nSideTex = createMagnetPoleTexture('N', MAGNET_W, halfH, this.anisotropy);
    const sSideTex = createMagnetPoleTexture('S', MAGNET_W, halfH, this.anisotropy);

    const nCapMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.34,
      metalness: 0.32,
    });
    const nFaceMat = new THREE.MeshStandardMaterial({
      map: nSideTex,
      roughness: 0.34,
      metalness: 0.28,
    });
    const sCapMat = new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      roughness: 0.34,
      metalness: 0.32,
    });
    const sFaceMat = new THREE.MeshStandardMaterial({
      map: sSideTex,
      roughness: 0.34,
      metalness: 0.28,
    });

    this.magnetNMaterials = [nFaceMat, nFaceMat, nCapMat, nCapMat, nFaceMat, nFaceMat];
    this.magnetSMaterials = [sFaceMat, sFaceMat, sCapMat, sCapMat, sFaceMat, sFaceMat];

    const halfGeo = new THREE.BoxGeometry(MAGNET_W, halfH, MAGNET_D);
    this.magnetTopMesh = new THREE.Mesh(halfGeo, this.magnetSMaterials);
    this.magnetTopMesh.position.y = halfH * 0.5;
    this.magnetTopMesh.castShadow = true;

    this.magnetBottomMesh = new THREE.Mesh(halfGeo, this.magnetNMaterials);
    this.magnetBottomMesh.position.y = -halfH * 0.5;
    this.magnetBottomMesh.castShadow = true;

    // Subtle metallic center seam
    const seam = new THREE.Mesh(
      new THREE.BoxGeometry(MAGNET_W + 0.012, 0.025, MAGNET_D + 0.012),
      new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.25,
        metalness: 0.8,
      })
    );

    // Subtle grab halo around waist
    this.magnetHoverRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.022, 14, 36),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.magnetHoverRing.rotation.x = Math.PI / 2;

    this.magnetGroup.add(this.magnetTopMesh, this.magnetBottomMesh, seam, this.magnetHoverRing);
    this.magnetGroup.position.set(0, COIL_CENTER_LOCAL_Y + this.yMag, 0);

    // Invisible slightly larger grab hitbox for effortless mouse/touch grabbing
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(MAGNET_W + 0.28, MAGNET_H + 0.2, MAGNET_D + 0.28),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.magnetGroup.add(hitBox);
    this.magnetHitTargets.push(this.magnetTopMesh, this.magnetBottomMesh, hitBox);

    this.applyMagnetPoleMaterials(this.displayedPolarity);
  }

  private applyMagnetPoleMaterials(polarity: 1 | -1): void {
    if (polarity === 1) {
      // N 极朝下
      this.magnetBottomMesh.material = this.magnetNMaterials;
      this.magnetTopMesh.material = this.magnetSMaterials;
    } else {
      // S 极朝下
      this.magnetBottomMesh.material = this.magnetSMaterials;
      this.magnetTopMesh.material = this.magnetNMaterials;
    }
  }

  private rebuildCoilWinding(): void {
    const visualTurns = Math.round(12 + ((this.config.turns - 100) / 400) * 14); // 12 ~ 26 turns
    if (this.coilWindingMesh && visualTurns === this.currentCoilVisualTurns) return;

    if (this.coilWindingMesh) {
      this.solenoidGroup.remove(this.coilWindingMesh);
      this.coilWindingMesh.geometry.dispose();
    }

    this.currentCoilVisualTurns = visualTurns;
    this.coilHelixCurve = new HelixCurve(0.57, COIL_LENGTH - 0.16, visualTurns);

    const tubeGeo = new THREE.TubeGeometry(this.coilHelixCurve, visualTurns * 18, 0.028, 10, false);
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#c87336',
      roughness: 0.28,
      metalness: 0.86,
    });
    this.coilWindingMesh = new THREE.Mesh(tubeGeo, copperMat);
    this.coilWindingMesh.position.y = COIL_CENTER_LOCAL_Y;
    this.coilWindingMesh.castShadow = true;
    this.solenoidGroup.add(this.coilWindingMesh);
  }

  private buildGalvanometer(): void {
    this.galvoGroup.position.set(GALVO_DEFAULT_POS.x, DECK_Y, GALVO_DEFAULT_POS.y);

    // Base plinth (draggable)
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.5,
      metalness: 0.22,
    });
    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 1.95), baseMat);
    baseMesh.position.y = 0.11;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.galvoGroup.add(baseMesh);
    this.galvoHitTargets.push(baseMesh);

    // Silkscreen label on front of galvanometer base
    const plateW = 1.12;
    const plateH = 0.26;
    const labelPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: createSilkscreenPlateTexture('检流计 G', plateW, plateH, '#0f172a', this.anisotropy),
        roughness: 0.5,
      })
    );
    labelPlate.rotation.x = -Math.PI / 2;
    labelPlate.position.set(0.18, 0.222, 0.72);
    this.galvoGroup.add(labelPlate);

    // Binding posts (+ front-left, - back-left — facing solenoid posts for zero wire crossing)
    const postPos = this.buildBindingPost(true);
    postPos.position.set(this.galvoPostPosLocal.x, 0.22, this.galvoPostPosLocal.z);
    this.galvoGroup.add(postPos);

    const postNeg = this.buildBindingPost(false);
    postNeg.position.set(this.galvoPostNegLocal.x, 0.22, this.galvoPostNegLocal.z);
    this.galvoGroup.add(postNeg);

    // Slanted meter housing
    const meterTiltGroup = new THREE.Group();
    meterTiltGroup.position.set(0.12, 0.94, -0.04);
    meterTiltGroup.rotation.x = -0.24; // Tilted slightly upward for crystal-clear reading

    const caseMat = new THREE.MeshStandardMaterial({
      color: '#273449',
      roughness: 0.42,
      metalness: 0.3,
    });
    const caseBody = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.32, 0.92), caseMat);
    caseBody.castShadow = true;
    caseBody.receiveShadow = true;
    meterTiltGroup.add(caseBody);
    this.galvoHitTargets.push(caseBody);

    // Brushed aluminum front bezel
    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(1.66, 1.18, 0.06),
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.32,
        metalness: 0.72,
      })
    );
    bezel.position.z = 0.455;
    meterTiltGroup.add(bezel);

    // 1:1 2K Dial Face
    const dialW = 1.54;
    const dialH = 1.06;
    const dialTex = createGalvanometerDialTexture(dialW, dialH, this.anisotropy);
    const dialFace = new THREE.Mesh(
      new THREE.PlaneGeometry(dialW, dialH),
      new THREE.MeshStandardMaterial({
        map: dialTex,
        roughness: 0.48,
        metalness: 0.02,
      })
    );
    dialFace.position.z = 0.488;
    meterTiltGroup.add(dialFace);

    // Live swinging red needle
    const pivotY = -dialH * 0.36;
    this.needlePivot.position.set(0, pivotY, 0.506);

    const needleLen = dialH * 0.72;
    const needleMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.3,
      metalness: 0.25,
      emissive: '#dc2626',
      emissiveIntensity: 0.12,
    });
    const needleShaft = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, needleLen, 0.012),
      needleMat
    );
    needleShaft.position.y = needleLen * 0.5;
    this.needlePivot.add(needleShaft);

    const pivotCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.026, 20),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.35,
        metalness: 0.6,
      })
    );
    pivotCap.rotation.x = Math.PI / 2;
    this.needlePivot.add(pivotCap);

    meterTiltGroup.add(this.needlePivot);

    // Subtle protective glass cover
    const glassPane = new THREE.Mesh(
      new THREE.PlaneGeometry(dialW, dialH),
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.06,
        metalness: 0.0,
        transparent: true,
        opacity: 0.12,
      })
    );
    glassPane.position.z = 0.525;
    meterTiltGroup.add(glassPane);

    this.galvoGroup.add(meterTiltGroup);
    this.stage.scene.add(this.galvoGroup);
  }

  private buildWiresAndBeads(): void {
    this.wirePosMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.44,
      metalness: 0.12,
    });
    this.wireNegMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.44,
      metalness: 0.12,
    });

    this.beadMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#34d399',
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });

    const beadGeo = new THREE.SphereGeometry(0.048, 12, 12);
    for (let i = 0; i < 14; i++) {
      const b1 = new THREE.Mesh(beadGeo, this.beadMat);
      b1.visible = false;
      this.stage.scene.add(b1);
      this.wireBeadsPos.push(b1);

      const b2 = new THREE.Mesh(beadGeo, this.beadMat);
      b2.visible = false;
      this.stage.scene.add(b2);
      this.wireBeadsNeg.push(b2);
    }

    const coilBeadGeo = new THREE.SphereGeometry(0.046, 12, 12);
    for (let i = 0; i < 16; i++) {
      const bc = new THREE.Mesh(coilBeadGeo, this.beadMat);
      bc.visible = false;
      this.solenoidGroup.add(bc);
      this.coilBeads.push(bc);
    }
  }

  /**
   * 实时重建零交叉平面正交导线（支持底座拖拽时动态跟随）。
   */
  private updateWiresGeometry(): void {
    this.solenoidGroup.updateMatrixWorld();
    this.galvoGroup.updateMatrixWorld();

    const sPos = this.solenoidPostPosLocal.clone().applyMatrix4(this.solenoidGroup.matrixWorld);
    const sNeg = this.solenoidPostNegLocal.clone().applyMatrix4(this.solenoidGroup.matrixWorld);
    const gPos = this.galvoPostPosLocal.clone().applyMatrix4(this.galvoGroup.matrixWorld);
    const gNeg = this.galvoPostNegLocal.clone().applyMatrix4(this.galvoGroup.matrixWorld);

    const deckWireY = DECK_Y + 0.055;

    // Front (+) wire routed along front channel (zFront), Back (-) wire along back channel (zBack)
    // Guarantees zero crossing in planar workbench topology!
    const frontZ = Math.max(sPos.z, gPos.z) + 0.42;
    const backZ = Math.min(sNeg.z, gNeg.z) - 0.42;

    const posPoints = [
      sPos.clone(),
      new THREE.Vector3(sPos.x + 0.24, sPos.y, sPos.z),
      new THREE.Vector3(sPos.x + 0.24, deckWireY, sPos.z),
      new THREE.Vector3(sPos.x + 0.24, deckWireY, frontZ),
      new THREE.Vector3(gPos.x - 0.24, deckWireY, frontZ),
      new THREE.Vector3(gPos.x - 0.24, deckWireY, gPos.z),
      new THREE.Vector3(gPos.x - 0.24, gPos.y, gPos.z),
      gPos.clone(),
    ];

    const negPoints = [
      sNeg.clone(),
      new THREE.Vector3(sNeg.x + 0.24, sNeg.y, sNeg.z),
      new THREE.Vector3(sNeg.x + 0.24, deckWireY, sNeg.z),
      new THREE.Vector3(sNeg.x + 0.24, deckWireY, backZ),
      new THREE.Vector3(gNeg.x - 0.24, deckWireY, backZ),
      new THREE.Vector3(gNeg.x - 0.24, deckWireY, gNeg.z),
      new THREE.Vector3(gNeg.x - 0.24, gNeg.y, gNeg.z),
      gNeg.clone(),
    ];

    this.wirePosCurve = buildRoundedOrthogonalCurve(posPoints, 0.14);
    this.wireNegCurve = buildRoundedOrthogonalCurve(negPoints, 0.14);

    if (this.wirePosMesh) {
      this.stage.scene.remove(this.wirePosMesh);
      this.wirePosMesh.geometry.dispose();
    }
    if (this.wireNegMesh) {
      this.stage.scene.remove(this.wireNegMesh);
      this.wireNegMesh.geometry.dispose();
    }

    this.wirePosMesh = new THREE.Mesh(
      new THREE.TubeGeometry(this.wirePosCurve, 96, 0.028, 10, false),
      this.wirePosMat
    );
    this.wirePosMesh.castShadow = true;
    this.stage.scene.add(this.wirePosMesh);

    this.wireNegMesh = new THREE.Mesh(
      new THREE.TubeGeometry(this.wireNegCurve, 96, 0.028, 10, false),
      this.wireNegMat
    );
    this.wireNegMesh.castShadow = true;
    this.stage.scene.add(this.wireNegMesh);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    // Priority 1: Direct 3D vertical drag of Bar Magnet
    if (this.raycaster.intersectObjects(this.magnetHitTargets, false).length > 0) {
      this.dragTarget = 'magnet';
      this.autoMode = 'idle';
      this.cameraRig.setEnabled(false);

      const camDir = new THREE.Vector3();
      this.stage.camera.getWorldDirection(camDir);
      camDir.y = 0;
      if (camDir.lengthSq() < 1e-4) camDir.set(0, 0, 1);
      camDir.normalize();

      const magnetWorldCenter = new THREE.Vector3();
      this.magnetGroup.getWorldPosition(magnetWorldCenter);
      this.magnetDragPlane.setFromNormalAndCoplanarPoint(camDir, magnetWorldCenter);

      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.magnetDragPlane, hitPt)) {
        this.magnetDragOffsetY = magnetWorldCenter.y - hitPt.y;
      } else {
        this.magnetDragOffsetY = 0;
      }
      this.magnetDragTargetY = this.yMag;
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
      return;
    }

    // Priority 2: Direct 3D workbench drag of Solenoid base
    if (this.raycaster.intersectObjects(this.solenoidHitTargets, false).length > 0) {
      this.dragTarget = 'solenoid';
      this.cameraRig.setEnabled(false);
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.deckDragPlane, hitPt)) {
        this.baseDragOffset.set(
          this.solenoidGroup.position.x - hitPt.x,
          0,
          this.solenoidGroup.position.z - hitPt.z
        );
      }
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
      return;
    }

    // Priority 3: Direct 3D workbench drag of Galvanometer base
    if (this.raycaster.intersectObjects(this.galvoHitTargets, false).length > 0) {
      this.dragTarget = 'galvo';
      this.cameraRig.setEnabled(false);
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.deckDragPlane, hitPt)) {
        this.baseDragOffset.set(
          this.galvoGroup.position.x - hitPt.x,
          0,
          this.galvoGroup.position.z - hitPt.z
        );
      }
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    if (this.dragTarget === 'magnet') {
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.magnetDragPlane, hitPt)) {
        const nextWorldY = hitPt.y + this.magnetDragOffsetY;
        const nextRelY = nextWorldY - (DECK_Y + COIL_CENTER_LOCAL_Y);
        this.magnetDragTargetY = Math.max(MAGNET_Y_MIN, Math.min(MAGNET_Y_MAX, nextRelY));
      }
      return;
    }

    if (this.dragTarget === 'solenoid' || this.dragTarget === 'galvo') {
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.deckDragPlane, hitPt)) {
        const movingGroup = this.dragTarget === 'solenoid' ? this.solenoidGroup : this.galvoGroup;
        const otherGroup = this.dragTarget === 'solenoid' ? this.galvoGroup : this.solenoidGroup;

        let nx = Math.max(
          -BASE_DRAG_X_LIMIT,
          Math.min(BASE_DRAG_X_LIMIT, hitPt.x + this.baseDragOffset.x)
        );
        let nz = Math.max(
          -BASE_DRAG_Z_LIMIT,
          Math.min(BASE_DRAG_Z_LIMIT, hitPt.z + this.baseDragOffset.z)
        );

        // Enforce non-overlapping separation between bases
        const dx = nx - otherGroup.position.x;
        const dz = nz - otherGroup.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < MIN_BASE_SEPARATION) {
          const pushAngle = dist > 1e-4 ? Math.atan2(dz, dx) : this.dragTarget === 'solenoid' ? Math.PI : 0;
          nx = Math.max(
            -BASE_DRAG_X_LIMIT,
            Math.min(BASE_DRAG_X_LIMIT, otherGroup.position.x + Math.cos(pushAngle) * MIN_BASE_SEPARATION)
          );
          nz = Math.max(
            -BASE_DRAG_Z_LIMIT,
            Math.min(BASE_DRAG_Z_LIMIT, otherGroup.position.z + Math.sin(pushAngle) * MIN_BASE_SEPARATION)
          );
        }

        movingGroup.position.set(nx, DECK_Y, nz);
        this.updateWiresGeometry();
      }
      return;
    }

    // Hover feedback
    const hoverMagnet = this.raycaster.intersectObjects(this.magnetHitTargets, false).length > 0;
    const hoverRingMat = this.magnetHoverRing.material as THREE.MeshStandardMaterial;
    hoverRingMat.opacity = hoverMagnet ? 0.85 : 0.0;

    if (hoverMagnet) {
      this.stage.renderer.domElement.style.cursor = 'grab';
    } else if (
      this.raycaster.intersectObjects(this.solenoidHitTargets, false).length > 0 ||
      this.raycaster.intersectObjects(this.galvoHitTargets, false).length > 0
    ) {
      this.stage.renderer.domElement.style.cursor = 'grab';
    } else {
      this.stage.renderer.domElement.style.cursor = 'default';
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (this.dragTarget !== 'none') {
      this.dragTarget = 'none';
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'default';
      if (this.stage.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.stage.renderer.domElement.releasePointerCapture(e.pointerId);
      }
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
    window.addEventListener('resize', this.onResize);
  }

  public updateConfig(next: LenzLawConfig): void {
    const polarityChanged = next.polarity !== this.config.polarity;
    const turnsChanged = next.turns !== this.config.turns;
    this.config = { ...next };

    if (polarityChanged) {
      this.flipAnim = {
        active: true,
        progress: 0,
        targetPolarity: next.polarity,
      };
    }
    if (turnsChanged) {
      this.rebuildCoilWinding();
    }
    this.emitTelemetry(true);
  }

  public triggerAutoInsert(): void {
    if (this.yMag <= MAGNET_Y_MIN + 0.08) {
      this.yMag = MAGNET_Y_MAX;
    }
    this.autoMode = 'insert';
  }

  public triggerAutoExtract(): void {
    if (this.yMag >= MAGNET_Y_MAX - 0.08) {
      this.yMag = MAGNET_Y_MIN;
    }
    this.autoMode = 'extract';
  }

  public setCameraPreset(id: LenzCameraPresetId): void {
    this.cameraRig.goToPreset(id);
  }

  public resetAll(): void {
    this.autoMode = 'idle';
    this.yMag = MAGNET_Y_DEFAULT;
    this.magnetDragTargetY = MAGNET_Y_DEFAULT;
    this.vMag = 0;
    this.smoothedVMag = 0;
    this.needleAngle = 0;
    this.needleVel = 0;
    this.solenoidGroup.position.set(SOLENOID_DEFAULT_POS.x, DECK_Y, SOLENOID_DEFAULT_POS.y);
    this.galvoGroup.position.set(GALVO_DEFAULT_POS.x, DECK_Y, GALVO_DEFAULT_POS.y);
    this.updateWiresGeometry();
    this.history = [{ t: this.simTime, fluxMwb: 0, currentMa: 0 }];
    this.emitTelemetry(true);
  }

  private emitTelemetry(force = false): void {
    if (!force && this.simTime - this.lastEmitTime < 0.032) return;
    this.lastEmitTime = this.simTime;
    const telemetry = evaluateLenzState(
      this.config,
      this.yMag,
      this.smoothedVMag,
      this.autoMode,
      this.history.slice()
    );
    this.callbacks.onTelemetry(telemetry);
  }

  private animate = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    this.simTime += dt;

    // 1. Update bar magnet position & velocity
    const prevY = this.yMag;
    if (this.dragTarget === 'magnet') {
      // Smooth responsive follow toward pointer target
      const followRate = Math.min(1, dt * 26);
      this.yMag += (this.magnetDragTargetY - this.yMag) * followRate;
      const instV = (this.yMag - prevY) / dt;
      this.vMag = instV;
    } else if (this.autoMode === 'insert') {
      this.yMag = Math.max(MAGNET_Y_MIN, this.yMag - this.config.autoSpeed * dt);
      this.vMag = (this.yMag - prevY) / dt;
      if (this.yMag <= MAGNET_Y_MIN + 1e-4) {
        this.yMag = MAGNET_Y_MIN;
        this.autoMode = 'idle';
      }
    } else if (this.autoMode === 'extract') {
      this.yMag = Math.min(MAGNET_Y_MAX, this.yMag + this.config.autoSpeed * dt);
      this.vMag = (this.yMag - prevY) / dt;
      if (this.yMag >= MAGNET_Y_MAX - 1e-4) {
        this.yMag = MAGNET_Y_MAX;
        this.autoMode = 'idle';
      }
    } else {
      this.vMag = 0;
    }

    // Light exponential smoothing on velocity for clean needle & chart response
    const smoothAlpha = this.dragTarget === 'magnet' ? Math.min(1, dt * 16) : Math.min(1, dt * 22);
    this.smoothedVMag += (this.vMag - this.smoothedVMag) * smoothAlpha;
    if (Math.abs(this.smoothedVMag) < 0.01 && Math.abs(this.vMag) < 0.005) {
      this.smoothedVMag = 0;
    }

    // 2. Update magnet flip animation (swaps upright N/S at 90° midpoint!)
    if (this.flipAnim.active) {
      this.flipAnim.progress = Math.min(1, this.flipAnim.progress + dt * 4.2);
      const p = this.flipAnim.progress;
      if (p < 0.5) {
        const ease = p * 2;
        this.magnetGroup.rotation.z = ease * (Math.PI * 0.5);
      } else {
        if (this.displayedPolarity !== this.flipAnim.targetPolarity) {
          this.displayedPolarity = this.flipAnim.targetPolarity;
          this.applyMagnetPoleMaterials(this.displayedPolarity);
        }
        const ease = (p - 0.5) * 2;
        this.magnetGroup.rotation.z = -(1 - ease) * (Math.PI * 0.5);
      }
      if (p >= 1) {
        this.magnetGroup.rotation.z = 0;
        this.flipAnim.active = false;
      }
    }

    this.magnetGroup.position.y = COIL_CENTER_LOCAL_Y + this.yMag;

    // 3. Evaluate exact Lenz's Law physics
    const state = evaluateLenzState(
      this.config,
      this.yMag,
      this.smoothedVMag,
      this.autoMode,
      this.history
    );

    // 4. Record scrolling history sample
    if (this.simTime - this.lastSampleTime >= HISTORY_SAMPLE_INTERVAL_S) {
      this.lastSampleTime = this.simTime;
      this.history.push({
        t: this.simTime,
        fluxMwb: state.fluxMwb,
        currentMa: state.currentMa,
      });
      const cutoff = this.simTime - HISTORY_WINDOW_S;
      while (this.history.length > 2 && this.history[0].t < cutoff) {
        this.history.shift();
      }
    }

    // 5. Update 3D Vector Arrows (B原, B感, F磁)
    if (this.config.showFieldArrows) {
      const bOrigColor = state.bOrigDir === -1 ? '#dc2626' : '#2563eb';
      const origLen = 0.55 + (state.absFluxMwb / 1.2) * 0.72;
      updateVectorArrow(this.bOrigArrow, state.bOrigDir, origLen, bOrigColor);

      const indMag = Math.min(1, Math.abs(state.currentMa) / 55);
      const indLen = indMag > 0.01 ? 0.36 + indMag * 0.92 : 0;
      updateVectorArrow(this.bIndArrow, state.bIndDir, indLen, '#10b981');

      this.forceArrow.group.position.set(0.56, COIL_CENTER_LOCAL_Y + this.yMag, 0.22);
      const forceLen = indMag > 0.01 ? 0.34 + indMag * 0.74 : 0;
      updateVectorArrow(this.forceArrow, state.forceDir, forceLen, '#f59e0b');
    } else {
      this.bOrigArrow.group.visible = false;
      this.bIndArrow.group.visible = false;
      this.forceArrow.group.visible = false;
    }

    // 6. Update solenoid equivalent top-pole ring glow
    const glowStrength = Math.min(1, Math.abs(state.currentMa) / 40);
    if (state.coilTopPole === 'N') {
      this.topPoleRingMat.color.set('#ef4444');
      this.topPoleRingMat.emissive.set('#ef4444');
      this.topPoleRingMat.emissiveIntensity = 0.35 + glowStrength * 0.95;
    } else if (state.coilTopPole === 'S') {
      this.topPoleRingMat.color.set('#3b82f6');
      this.topPoleRingMat.emissive.set('#3b82f6');
      this.topPoleRingMat.emissiveIntensity = 0.35 + glowStrength * 0.95;
    } else {
      this.topPoleRingMat.color.set('#94a3b8');
      this.topPoleRingMat.emissive.set('#94a3b8');
      this.topPoleRingMat.emissiveIntensity = 0;
    }

    // 7. Update center-zero galvanometer needle with damped spring
    const maxAngleRad = (52 * Math.PI) / 180;
    const targetFrac = Math.max(-1, Math.min(1, state.currentMa / GALVO_FULL_SCALE_MA));
    const targetAngle = -targetFrac * maxAngleRad; // +I deflects right (-rotation.z)
    const springK = 140;
    const damping = 18;
    const acc = (targetAngle - this.needleAngle) * springK - this.needleVel * damping;
    this.needleVel += acc * dt;
    this.needleAngle += this.needleVel * dt;
    this.needlePivot.rotation.z = this.needleAngle;

    // 8. Animate glowing current beads along solenoid & orthogonal wires
    const absI = Math.abs(state.currentMa);
    const showBeads = absI >= 0.4;
    if (showBeads) {
      const flowSpeed = Math.min(1.6, 0.22 + (absI / 60) * 1.15);
      // Right-hand rule direction: I > 0 => B感 downward => clockwise from above; I < 0 => CCW
      const dirSign = state.currentMa > 0 ? 1 : -1;
      this.beadPhase = (this.beadPhase + dirSign * flowSpeed * dt) % 1;
      if (this.beadPhase < 0) this.beadPhase += 1;

      const beadColor = state.currentMa > 0 ? '#ef4444' : '#10b981';
      this.beadMat.color.set(beadColor);
      this.beadMat.emissive.set(beadColor);
      this.beadMat.emissiveIntensity = 0.65 + Math.min(1, absI / 50) * 0.9;

      if (this.wirePosCurve && this.wireNegCurve) {
        const nWire = this.wireBeadsPos.length;
        for (let i = 0; i < nWire; i++) {
          const uPos = (i / nWire + this.beadPhase) % 1;
          const uNeg = (i / nWire + (1 - this.beadPhase)) % 1;
          this.wirePosCurve.getPointAt(uPos, this.wireBeadsPos[i].position);
          this.wireBeadsPos[i].visible = true;
          this.wireNegCurve.getPointAt(uNeg, this.wireBeadsNeg[i].position);
          this.wireBeadsNeg[i].visible = true;
        }
      }

      const nCoil = this.coilBeads.length;
      for (let i = 0; i < nCoil; i++) {
        const uCoil = (i / nCoil + this.beadPhase) % 1;
        this.coilHelixCurve.getPoint(uCoil, this.coilBeads[i].position);
        this.coilBeads[i].position.y += COIL_CENTER_LOCAL_Y;
        this.coilBeads[i].visible = true;
      }
    } else {
      for (const b of this.wireBeadsPos) b.visible = false;
      for (const b of this.wireBeadsNeg) b.visible = false;
      for (const b of this.coilBeads) b.visible = false;
    }

    // 9. Camera & render
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    // 10. Project 3D labels at 60fps
    this.solenoidGroup.updateMatrixWorld();
    this.galvoGroup.updateMatrixWorld();

    this._v1
      .set(0, COIL_CENTER_LOCAL_Y + this.yMag + MAGNET_H * 0.5 + 0.34, 0)
      .applyMatrix4(this.solenoidGroup.matrixWorld);
    this._v2
      .set(0, COIL_CENTER_LOCAL_Y - COIL_LENGTH * 0.5 - 0.14, 0.95)
      .applyMatrix4(this.solenoidGroup.matrixWorld);
    this._v3
      .set(0.12, 1.88, 0.25)
      .applyMatrix4(this.galvoGroup.matrixWorld);
    this._v4
      .set(-1.12, COIL_CENTER_LOCAL_Y + 0.78, 0.25)
      .applyMatrix4(this.solenoidGroup.matrixWorld);
    this._v5
      .set(1.12, COIL_CENTER_LOCAL_Y + 0.78, 0.25)
      .applyMatrix4(this.solenoidGroup.matrixWorld);
    this._v6
      .set(0.95, COIL_CENTER_LOCAL_Y + this.yMag, 0.25)
      .applyMatrix4(this.solenoidGroup.matrixWorld);

    const cam = this.stage.camera;
    const el = this.container;
    this.callbacks.onLabels({
      magnetLabel: projectWorldToScreen(this._v1, cam, el),
      coilLabel: projectWorldToScreen(this._v2, cam, el),
      galvoLabel: projectWorldToScreen(this._v3, cam, el),
      bOrigLabel: this.config.showFieldArrows
        ? projectWorldToScreen(this._v4, cam, el)
        : { x: 0, y: 0, visible: false },
      bIndLabel:
        this.config.showFieldArrows && state.bIndDir !== 0
          ? projectWorldToScreen(this._v5, cam, el)
          : { x: 0, y: 0, visible: false },
      forceLabel:
        this.config.showFieldArrows && state.forceDir !== 0
          ? projectWorldToScreen(this._v6, cam, el)
          : { x: 0, y: 0, visible: false },
    });

    this.emitTelemetry(false);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
