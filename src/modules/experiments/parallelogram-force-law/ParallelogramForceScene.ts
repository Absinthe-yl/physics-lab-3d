import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  clampConfig,
  patchFromDraggedF1,
  patchFromDraggedF2,
  solveParallelogram,
} from './physics';
import {
  createBaseNameplateTexture,
  createDrawingPaperTexture,
  createDynamometerScaleTexture,
  createWoodBoardTexture,
  DYN_SCALE_U_FIVE,
  DYN_SCALE_U_ZERO,
} from './textures';
import {
  DYNAMOMETER_RANGE_N,
  MAX_RESULTANT_N,
  MIN_RESULTANT_N,
  PARALLELOGRAM_CAMERA_PRESETS,
  ParallelogramCameraPresetId,
  ParallelogramConfig,
  ParallelogramTelemetry,
} from './types';

const BOARD_W = 9.0;
const BOARD_H = 0.28;
const BOARD_D = 7.4;
const BOARD_CENTER_Z = 0.6;
const BOARD_TOP_Y = 0.36; // 0.08 rubber feet + 0.28 board

const PAPER_W = 8.0;
const PAPER_D = 6.4;
const PAPER_Y = BOARD_TOP_Y + 0.008;
const DRAW_Y = PAPER_Y + 0.018;
const KNOT_Y = PAPER_Y + 0.072;

const P_Z = -1.6;
const O_Z = 0.0;
const FORCE_DRAW_SCALE = 0.48; // 1.0 N = 0.48 world units (matches paper major grid)
const DYN_HOOK_DIST = 0.72;
const DYN_SCALE_LEN = 1.68;
const DYN_SCALE_CENTER_Z = 1.18;

const HIDDEN_PT: ProjectedPoint = { x: 0, y: 0, visible: false };

export interface ParallelogramLabels {
  pointP: ProjectedPoint;
  pointO: ProjectedPoint;
  forceF1: ProjectedPoint;
  forceF2: ProjectedPoint;
  forceResultant: ProjectedPoint;
  forceSingle: ProjectedPoint;
}

export interface ParallelogramCallbacks {
  onTelemetry: (telemetry: ParallelogramTelemetry) => void;
  onLabels: (labels: ParallelogramLabels) => void;
  onConfigDrag: (patch: Partial<ParallelogramConfig>) => void;
}

interface FlatArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  setVector: (origin: THREE.Vector3, target: THREE.Vector3) => void;
  setOpacity: (opacity: number) => void;
  setVisible: (v: boolean) => void;
}

function createFlatArrow(colorHex: number, radius = 0.028): FlatArrow {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.32,
    metalness: 0.12,
    transparent: true,
    opacity: 1,
  });

  const shaftGeo = new THREE.CylinderGeometry(radius, radius, 1, 14);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, material);

  const headGeo = new THREE.ConeGeometry(radius * 2.8, 0.2, 16);
  headGeo.translate(0, 0.1, 0);
  const head = new THREE.Mesh(headGeo, material);

  group.add(shaft, head);

  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  return {
    group,
    shaft,
    head,
    material,
    setVector(origin, target) {
      dir.subVectors(target, origin);
      const len = dir.length();
      if (len < 0.06) {
        group.visible = false;
        return;
      }
      group.visible = true;
      group.position.copy(origin);
      dir.multiplyScalar(1 / len);
      quat.setFromUnitVectors(up, dir);
      group.quaternion.copy(quat);

      const headLen = Math.min(0.2, len * 0.38);
      const shaftLen = Math.max(0.01, len - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.2, 1);
    },
    setOpacity(opacity) {
      material.opacity = opacity;
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

interface SpringDynamometerRig {
  group: THREE.Group;
  hitBox: THREE.Mesh;
  pointerGroup: THREE.Group;
  springBar: THREE.Mesh;
  handleHalo: THREE.Mesh;
  setReading: (forceN: number) => void;
  setHighlighted: (active: boolean) => void;
}

function createSpringDynamometer(
  label: string,
  accentHex: string,
  dragTarget: 'dynA' | 'dynB',
  anisotropy: number
): SpringDynamometerRig {
  const group = new THREE.Group();
  const accentColor = new THREE.Color(accentHex);

  const metalMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.28,
    metalness: 0.78,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#e8edf3',
    roughness: 0.36,
    metalness: 0.24,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.38,
    metalness: 0.15,
  });

  // Steel hook at local z = 0 (connects to silk string)
  const hookRing = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 12, 24), metalMat);
  hookRing.rotation.x = Math.PI / 2;
  hookRing.position.set(0, 0, 0.05);
  group.add(hookRing);

  const hookRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 12), metalMat);
  hookRod.rotation.x = Math.PI / 2;
  hookRod.position.set(0, 0, 0.16);
  group.add(hookRod);

  // Main anodized housing
  const housing = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.14, 1.92, 4, 0.03), bodyMat);
  housing.position.set(0, 0, DYN_SCALE_CENTER_Z);
  housing.castShadow = true;
  housing.receiveShadow = true;
  group.add(housing);

  // Colored end caps (hook end & handle end)
  const frontCap = new THREE.Mesh(new RoundedBoxGeometry(0.47, 0.148, 0.09, 3, 0.02), accentMat);
  frontCap.position.set(0, 0, 0.24);
  frontCap.castShadow = true;
  group.add(frontCap);

  const rearCap = new THREE.Mesh(new RoundedBoxGeometry(0.47, 0.148, 0.09, 3, 0.02), accentMat);
  rearCap.position.set(0, 0, 2.12);
  rearCap.castShadow = true;
  group.add(rearCap);

  // Crisp 1:1 graduated 0–5.0 N scale plate on top face
  const scaleTex = createDynamometerScaleTexture(0.38, DYN_SCALE_LEN, label, accentHex, anisotropy);
  const scaleMat = new THREE.MeshStandardMaterial({
    map: scaleTex,
    roughness: 0.42,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const scalePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.38, DYN_SCALE_LEN), scaleMat);
  scalePlane.rotation.x = -Math.PI / 2;
  scalePlane.position.set(0, 0.072, DYN_SCALE_CENTER_Z);
  group.add(scalePlane);

  // Visible spring inside central slot (stretches from 0 N end toward pointer)
  const springBarMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.3,
    metalness: 0.72,
  });
  const springBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 10), springBarMat);
  springBar.rotation.x = Math.PI / 2;
  springBar.position.set(0, 0.076, 1.6);
  group.add(springBar);

  // Live moving crimson pointer needle
  const pointerGroup = new THREE.Group();
  const pointerMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    roughness: 0.25,
    metalness: 0.2,
    emissive: '#7f1d1d',
    emissiveIntensity: 0.25,
  });
  const needleBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.016, 0.028), pointerMat);
  const needleHub = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.024, 0.052), pointerMat);
  pointerGroup.add(needleBar, needleHub);
  pointerGroup.position.set(0, 0.084, DYN_SCALE_CENTER_Z);
  group.add(pointerGroup);

  // Metallic pull ring handle at far end (+Z)
  const handleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 14), metalMat);
  handleCollar.rotation.x = Math.PI / 2;
  handleCollar.position.set(0, 0, 2.18);
  group.add(handleCollar);

  const handleRing = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.026, 14, 32), metalMat);
  handleRing.rotation.x = Math.PI / 2;
  handleRing.position.set(0, 0, 2.34);
  handleRing.castShadow = true;
  group.add(handleRing);

  // Soft hover/drag highlight ring around handle
  const haloMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const handleHalo = new THREE.Mesh(new THREE.RingGeometry(0.175, 0.235, 32), haloMat);
  handleHalo.rotation.x = -Math.PI / 2;
  handleHalo.position.set(0, 0.01, 2.34);
  group.add(handleHalo);

  // Generous invisible raycast hitbox for effortless mouse/touch dragging
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.36, 2.55),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(0, 0.05, 1.3);
  hitBox.userData.dragTarget = dragTarget;
  group.add(hitBox);

  const zStart = DYN_SCALE_CENTER_Z - DYN_SCALE_LEN / 2; // u = 0 -> 0.34
  const zZero = zStart + DYN_SCALE_U_ZERO * DYN_SCALE_LEN;

  return {
    group,
    hitBox,
    pointerGroup,
    springBar,
    handleHalo,
    setReading(forceN: number) {
      const clamped = Math.max(0, Math.min(DYNAMOMETER_RANGE_N, forceN));
      const u = DYN_SCALE_U_ZERO - (clamped / DYNAMOMETER_RANGE_N) * (DYN_SCALE_U_ZERO - DYN_SCALE_U_FIVE);
      const zPointer = zStart + u * DYN_SCALE_LEN;
      pointerGroup.position.z = zPointer;

      const springLen = Math.max(0.06, zZero - zPointer + 0.04);
      springBar.scale.set(1, springLen, 1);
      springBar.position.z = zPointer + springLen * 0.5;
    },
    setHighlighted(active: boolean) {
      (handleHalo.material as THREE.MeshBasicMaterial).opacity = active ? 0.55 : 0.0;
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

type DragTarget = 'none' | 'dynA' | 'dynB';

export class ParallelogramForceScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: ParallelogramConfig;
  private callbacks: ParallelogramCallbacks;
  private telemetry: ParallelogramTelemetry;

  // 3D apparatus elements
  private dynA!: SpringDynamometerRig;
  private dynB!: SpringDynamometerRig;
  private stringA!: THREE.Mesh;
  private stringB!: THREE.Mesh;
  private knotHalo!: THREE.Mesh;

  // Vector & parallelogram graphics on white paper
  private vectorGroup = new THREE.Group();
  private arrowF1!: FlatArrow;
  private arrowF2!: FlatArrow;
  private arrowResultant!: FlatArrow;
  private arrowSingle!: FlatArrow;
  private dashedSideA!: THREE.Line; // P2 -> Psum (parallel to F1)
  private dashedSideB!: THREE.Line; // P1 -> Psum (parallel to F2)
  private paraFillMesh!: THREE.Mesh;
  private rotateArcLine!: THREE.Line;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -KNOT_Y);
  private planeHit = new THREE.Vector3();
  private dragTarget: DragTarget = 'none';
  private hoveredTarget: DragTarget = 'none';
  private pointerDownOnCanvas = false;
  private dragStartDist = 0;
  private dragStartForce = 2.0;

  // Loop & reusable scratch vectors
  private rafId = 0;
  private lastTime = performance.now();
  private animClock = 0;
  private disposed = false;
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly scratchDir = new THREE.Vector3();
  private readonly scratchB = new THREE.Vector3();
  private readonly knotPos = new THREE.Vector3(0, KNOT_Y, O_Z);
  private readonly paperO = new THREE.Vector3(0, DRAW_Y, O_Z);
  private readonly labelPosP = new THREE.Vector3(0, KNOT_Y + 0.22, P_Z - 0.12);
  private readonly labelPosO = new THREE.Vector3(-0.34, KNOT_Y + 0.18, O_Z - 0.2);
  private readonly labelPosF1 = new THREE.Vector3();
  private readonly labelPosF2 = new THREE.Vector3();
  private readonly labelPosRes = new THREE.Vector3();
  private readonly labelPosSingle = new THREE.Vector3();

  private onResizeBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: () => void;

  constructor(
    container: HTMLElement,
    initialConfig: ParallelogramConfig,
    callbacks: ParallelogramCallbacks
  ) {
    this.container = container;
    this.config = clampConfig(initialConfig);
    this.callbacks = callbacks;
    this.telemetry = solveParallelogram(this.config);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 35,
      shadowExtent: 9,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      PARALLELOGRAM_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.6,
        maxDistance: 22,
        minPolarAngle: 0.08,
        maxPolarAngle: Math.PI * 0.46,
        minHorizontalHalfSpan: 4.8,
      }
    );

    this.buildBoardAndPaper();
    this.buildRubberBandAndKnot();
    this.buildDynamometers();
    this.buildVectorsAndParallelogram();
    this.syncVisuals();

    this.onResizeBound = this.handleResize.bind(this);
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerUpBound = this.handlePointerUp.bind(this);

    window.addEventListener('resize', this.onResizeBound);
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);

    this.callbacks.onTelemetry(this.telemetry);
    this.lastTime = performance.now();
    this.animate();
  }

  private buildBoardAndPaper(): void {
    const aniso = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());
    const scene = this.stage.scene;

    // 4 rubber feet under the wooden board
    const footMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.85,
      metalness: 0.05,
    });
    const footGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.08, 20);
    const footOffsets: [number, number][] = [
      [-BOARD_W / 2 + 0.6, BOARD_CENTER_Z - BOARD_D / 2 + 0.6],
      [BOARD_W / 2 - 0.6, BOARD_CENTER_Z - BOARD_D / 2 + 0.6],
      [-BOARD_W / 2 + 0.6, BOARD_CENTER_Z + BOARD_D / 2 - 0.6],
      [BOARD_W / 2 - 0.6, BOARD_CENTER_Z + BOARD_D / 2 - 0.6],
    ];
    for (const [fx, fz] of footOffsets) {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.04, fz);
      foot.castShadow = true;
      foot.receiveShadow = true;
      scene.add(foot);
    }

    // Warm birch wooden board
    const woodTex = createWoodBoardTexture(BOARD_W, BOARD_D, aniso);
    const woodSideMat = new THREE.MeshStandardMaterial({
      color: '#cfa972',
      roughness: 0.68,
      metalness: 0.02,
    });
    const woodTopMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.62,
      metalness: 0.02,
    });
    const board = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W, BOARD_H, BOARD_D), [
      woodSideMat,
      woodSideMat,
      woodTopMat,
      woodSideMat,
      woodSideMat,
      woodSideMat,
    ]);
    board.position.set(0, 0.08 + BOARD_H / 2, BOARD_CENTER_Z);
    board.castShadow = true;
    board.receiveShadow = true;
    scene.add(board);

    // Front anodized nameplate (STRICTLY title only, exact 1:1 aspect ratio)
    const plaqueW = 2.75;
    const plaqueH = 0.25;
    const nameplateTex = createBaseNameplateTexture(plaqueW, plaqueH, aniso);
    const plaqueBody = new THREE.Mesh(
      new THREE.BoxGeometry(plaqueW + 0.06, plaqueH + 0.04, 0.04),
      new THREE.MeshStandardMaterial({ color: '#1e2530', roughness: 0.4, metalness: 0.5 })
    );
    const plaqueFace = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({
        map: nameplateTex,
        roughness: 0.36,
        metalness: 0.16,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    plaqueFace.position.z = 0.022;
    const plaqueGroup = new THREE.Group();
    plaqueGroup.add(plaqueBody, plaqueFace);
    plaqueGroup.position.set(0, 0.22, BOARD_CENTER_Z + BOARD_D / 2 + 0.025);
    plaqueGroup.rotation.x = -0.18;
    scene.add(plaqueGroup);

    // Crisp white drawing sheet pinned to wooden board
    const paperTex = createDrawingPaperTexture(
      PAPER_W,
      PAPER_D,
      BOARD_CENTER_Z,
      P_Z,
      O_Z,
      aniso
    );
    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(PAPER_W, PAPER_D),
      new THREE.MeshStandardMaterial({
        map: paperTex,
        roughness: 0.88,
        metalness: 0.0,
      })
    );
    paper.rotation.x = -Math.PI / 2;
    paper.position.set(0, PAPER_Y, BOARD_CENTER_Z);
    paper.receiveShadow = true;
    scene.add(paper);

    // 4 brass corner thumbtacks
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a138',
      roughness: 0.28,
      metalness: 0.82,
    });
    const tackGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.032, 20);
    const cornerOffsets: [number, number][] = [
      [-PAPER_W / 2 + 0.24, BOARD_CENTER_Z - PAPER_D / 2 + 0.24],
      [PAPER_W / 2 - 0.24, BOARD_CENTER_Z - PAPER_D / 2 + 0.24],
      [-PAPER_W / 2 + 0.24, BOARD_CENTER_Z + PAPER_D / 2 - 0.24],
      [PAPER_W / 2 - 0.24, BOARD_CENTER_Z + PAPER_D / 2 - 0.24],
    ];
    for (const [tx, tz] of cornerOffsets) {
      const tack = new THREE.Mesh(tackGeo, brassMat);
      tack.position.set(tx, PAPER_Y + 0.016, tz);
      tack.castShadow = true;
      scene.add(tack);
    }
  }

  private buildRubberBandAndKnot(): void {
    const scene = this.stage.scene;

    // Anchor thumbtack P (red plastic cap + brass pin)
    const pinMat = new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      roughness: 0.35,
      metalness: 0.15,
    });
    const pinStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.11, 18),
      new THREE.MeshStandardMaterial({ color: '#d4a138', roughness: 0.28, metalness: 0.82 })
    );
    pinStem.position.set(0, PAPER_Y + 0.055, P_Z);
    pinStem.castShadow = true;
    scene.add(pinStem);

    const pinCap = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.12, 0.055, 22), pinMat);
    pinCap.position.set(0, PAPER_Y + 0.125, P_Z);
    pinCap.castShadow = true;
    scene.add(pinCap);

    // Double-strand red elastic rubber band from P to knot O
    const bandLen = Math.abs(O_Z - P_Z);
    const bandMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.55,
      metalness: 0.04,
    });
    const strandGeo = new THREE.CylinderGeometry(0.022, 0.022, bandLen, 14);
    strandGeo.rotateX(Math.PI / 2);
    const leftStrand = new THREE.Mesh(strandGeo, bandMat);
    leftStrand.position.set(-0.028, KNOT_Y, (P_Z + O_Z) / 2);
    leftStrand.castShadow = true;
    const rightStrand = new THREE.Mesh(strandGeo, bandMat);
    rightStrand.position.set(0.028, KNOT_Y, (P_Z + O_Z) / 2);
    rightStrand.castShadow = true;
    scene.add(leftStrand, rightStrand);

    // Metallic knot ring O
    const knotRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.072, 0.02, 14, 28),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.25, metalness: 0.85 })
    );
    knotRing.rotation.x = Math.PI / 2;
    knotRing.position.copy(this.knotPos);
    knotRing.castShadow = true;
    scene.add(knotRing);

    // Glowing emerald target ring on paper under knot O
    this.knotHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.115, 0.165, 36),
      new THREE.MeshBasicMaterial({
        color: '#10b981',
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    this.knotHalo.rotation.x = -Math.PI / 2;
    this.knotHalo.position.set(0, PAPER_Y + 0.012, O_Z);
    scene.add(this.knotHalo);
  }

  private buildDynamometers(): void {
    const aniso = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());
    const scene = this.stage.scene;

    this.dynA = createSpringDynamometer('a', '#be123c', 'dynA', aniso);
    this.dynB = createSpringDynamometer('b', '#2563eb', 'dynB', aniso);
    scene.add(this.dynA.group, this.dynB.group);

    // Fine braided silk strings from knot O to each dynamometer hook
    const stringMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.72,
      metalness: 0.05,
    });
    const stringGeo = new THREE.CylinderGeometry(0.013, 0.013, 1, 10);
    this.stringA = new THREE.Mesh(stringGeo, stringMat);
    this.stringB = new THREE.Mesh(stringGeo, stringMat);
    this.stringA.castShadow = true;
    this.stringB.castShadow = true;
    scene.add(this.stringA, this.stringB);
  }

  private buildVectorsAndParallelogram(): void {
    const scene = this.stage.scene;

    this.arrowF1 = createFlatArrow(0xdc2626, 0.028);
    this.arrowF2 = createFlatArrow(0x2563eb, 0.028);
    this.arrowResultant = createFlatArrow(0x059669, 0.032);
    this.arrowSingle = createFlatArrow(0xd97706, 0.034);

    // Dashed parallelogram construction lines
    const makeDashedLine = (colorHex: number) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(0, 0, 1),
      ]);
      const mat = new THREE.LineDashedMaterial({
        color: colorHex,
        dashSize: 0.11,
        gapSize: 0.07,
        transparent: true,
        opacity: 0.85,
      });
      const line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      return line;
    };

    this.dashedSideA = makeDashedLine(0xdc2626);
    this.dashedSideB = makeDashedLine(0x2563eb);

    // Translucent parallelogram interior fill (2 triangles, 4 vertices updated in-place)
    const fillGeo = new THREE.BufferGeometry();
    const fillPositions = new Float32Array(6 * 3);
    fillGeo.setAttribute('position', new THREE.BufferAttribute(fillPositions, 3));
    const fillMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.paraFillMesh = new THREE.Mesh(fillGeo, fillMat);

    // Quarter-circle arc guide for rotate90 mode
    const arcGeo = new THREE.BufferGeometry();
    const arcPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 36; i++) {
      arcPts.push(new THREE.Vector3());
    }
    arcGeo.setFromPoints(arcPts);
    const arcMat = new THREE.LineDashedMaterial({
      color: '#2563eb',
      dashSize: 0.09,
      gapSize: 0.07,
      transparent: true,
      opacity: 0.55,
    });
    this.rotateArcLine = new THREE.Line(arcGeo, arcMat);
    this.rotateArcLine.visible = false;

    this.vectorGroup.add(
      this.paraFillMesh,
      this.dashedSideA,
      this.dashedSideB,
      this.rotateArcLine,
      this.arrowF1.group,
      this.arrowF2.group,
      this.arrowResultant.group,
      this.arrowSingle.group
    );
    scene.add(this.vectorGroup);
  }

  public updateConfig(nextConfig: ParallelogramConfig): void {
    this.config = clampConfig(nextConfig);
    this.telemetry = solveParallelogram(this.config);
    this.syncVisuals();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setCameraPreset(presetId: ParallelogramCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private placeDynamometer(
    rig: SpringDynamometerRig,
    stringMesh: THREE.Mesh,
    fx: number,
    fz: number,
    forceN: number,
    lateralShiftX = 0
  ): void {
    const len = Math.max(1e-5, Math.hypot(fx, fz));
    const ux = fx / len;
    const uz = fz / len;

    const hookX = ux * DYN_HOOK_DIST + lateralShiftX;
    const hookZ = O_Z + uz * DYN_HOOK_DIST;

    rig.group.position.set(hookX, KNOT_Y, hookZ);
    // Align local +Z with (ux, 0, uz)
    rig.group.rotation.set(0, Math.atan2(ux, uz), 0);
    rig.setReading(forceN);

    this.scratchB.set(hookX, KNOT_Y, hookZ);
    orientCylinderBetween(stringMesh, this.knotPos, this.scratchB, this.upVec, this.scratchDir);
  }

  private syncVisuals(): void {
    const t = this.telemetry;
    const isSingle = this.config.mode === 'single';
    const isRotate = this.config.mode === 'rotate90';

    if (isSingle) {
      // Single dynamometer a pulls straight along PO (+Z) with F' = F合
      this.dynA.group.visible = true;
      this.stringA.visible = true;
      this.dynB.group.visible = false;
      this.stringB.visible = false;
      this.placeDynamometer(this.dynA, this.stringA, 0, t.fResultantN, t.fResultantN, 0);
    } else {
      this.dynA.group.visible = true;
      this.stringA.visible = true;
      this.dynB.group.visible = true;
      this.stringB.visible = true;

      // Prevent mesh overlap when F1 and F2 become nearly collinear at φ ≈ 90°
      const nearCollinear = Math.max(0, 1 - t.angleBetweenDeg / 22);
      const shift = nearCollinear * 0.27;

      this.placeDynamometer(this.dynA, this.stringA, t.f1Vec.x, t.f1Vec.z, t.f1N, -shift);
      this.placeDynamometer(this.dynB, this.stringB, t.f2Vec.x, t.f2Vec.z, t.f2N, shift);
    }

    // Update paper vector arrows & parallelogram
    this.vectorGroup.visible = this.config.showVectors;
    const s = FORCE_DRAW_SCALE;
    const p1 = new THREE.Vector3(t.f1Vec.x * s, DRAW_Y, O_Z + t.f1Vec.z * s);
    const p2 = new THREE.Vector3(t.f2Vec.x * s, DRAW_Y, O_Z + t.f2Vec.z * s);
    const pSum = new THREE.Vector3(0, DRAW_Y + 0.004, O_Z + t.fResultantN * s);

    const ghostOpacity = isSingle ? 0.36 : 1.0;
    this.arrowF1.setOpacity(ghostOpacity);
    this.arrowF2.setOpacity(ghostOpacity);
    this.arrowResultant.setOpacity(isSingle ? 0.55 : 1.0);

    this.arrowF1.setVector(this.paperO, p1);
    this.arrowF2.setVector(this.paperO, p2);
    this.arrowResultant.setVector(this.paperO, pSum);

    if (isSingle) {
      // Slightly offset F' beside F合 so both arrows are clearly comparable
      const singleOrigin = new THREE.Vector3(0.065, DRAW_Y + 0.008, O_Z);
      const singleTip = new THREE.Vector3(0.065, DRAW_Y + 0.008, O_Z + t.fResultantN * s);
      this.arrowSingle.setVisible(true);
      this.arrowSingle.setVector(singleOrigin, singleTip);
    } else {
      this.arrowSingle.setVisible(false);
    }

    // Update dashed parallelogram sides
    const posA = this.dashedSideA.geometry.attributes.position as THREE.BufferAttribute;
    posA.setXYZ(0, p2.x, DRAW_Y, p2.z);
    posA.setXYZ(1, pSum.x, DRAW_Y, pSum.z);
    posA.needsUpdate = true;
    this.dashedSideA.computeLineDistances();

    const posB = this.dashedSideB.geometry.attributes.position as THREE.BufferAttribute;
    posB.setXYZ(0, p1.x, DRAW_Y, p1.z);
    posB.setXYZ(1, pSum.x, DRAW_Y, pSum.z);
    posB.needsUpdate = true;
    this.dashedSideB.computeLineDistances();

    // Update parallelogram translucent fill (O -> P1 -> Psum -> P2)
    const fillAttr = this.paraFillMesh.geometry.attributes.position as THREE.BufferAttribute;
    const fy = PAPER_Y + 0.011;
    fillAttr.setXYZ(0, 0, fy, O_Z);
    fillAttr.setXYZ(1, p1.x, fy, p1.z);
    fillAttr.setXYZ(2, pSum.x, fy, pSum.z);
    fillAttr.setXYZ(3, 0, fy, O_Z);
    fillAttr.setXYZ(4, pSum.x, fy, pSum.z);
    fillAttr.setXYZ(5, p2.x, fy, p2.z);
    fillAttr.needsUpdate = true;
    (this.paraFillMesh.material as THREE.MeshBasicMaterial).opacity = isSingle ? 0.06 : 0.11;

    // Update quarter-circle rotation arc in rotate90 mode
    this.rotateArcLine.visible = isRotate;
    if (isRotate) {
      const arcAttr = this.rotateArcLine.geometry.attributes.position as THREE.BufferAttribute;
      const r = t.f2N * s;
      for (let i = 0; i <= 36; i++) {
        const rad = ((i / 36) * Math.PI) / 2;
        arcAttr.setXYZ(i, Math.cos(rad) * r, DRAW_Y, O_Z + Math.sin(rad) * r);
      }
      arcAttr.needsUpdate = true;
      this.rotateArcLine.computeLineDistances();
    }

    // Update 3D anchor positions for floating 2D labels
    this.labelPosF1.set(p1.x * 0.62 - 0.22, DRAW_Y + 0.22, O_Z + (p1.z - O_Z) * 0.62);
    this.labelPosF2.set(p2.x * 0.62 + 0.22, DRAW_Y + 0.22, O_Z + (p2.z - O_Z) * 0.62);
    this.labelPosRes.set(isSingle ? -0.34 : 0.0, DRAW_Y + 0.22, O_Z + t.fResultantN * s + 0.22);
    this.labelPosSingle.set(0.42, DRAW_Y + 0.24, O_Z + t.fResultantN * s * 0.65);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTestDynamometers(e: PointerEvent): DragTarget {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const targets: THREE.Object3D[] = [this.dynA.hitBox];
    if (this.config.mode !== 'single') {
      targets.push(this.dynB.hitBox);
    }
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return 'none';
    return (hits[0].object.userData.dragTarget as DragTarget) ?? 'none';
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.pointerDownOnCanvas = true;

    const hit = this.hitTestDynamometers(e);
    if (hit === 'none') return;

    // In rotate90 mode, only dynamometer b is directly rotated
    if (this.config.mode === 'rotate90' && hit === 'dynA') return;

    this.dragTarget = hit;
    this.cameraRig.setEnabled(false);
    this.stage.renderer.domElement.style.cursor = 'grabbing';
    this.dynA.setHighlighted(hit === 'dynA');
    this.dynB.setHighlighted(hit === 'dynB');

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    if (this.raycaster.ray.intersectPlane(this.boardPlane, this.planeHit)) {
      this.dragStartDist = Math.hypot(this.planeHit.x, this.planeHit.z - O_Z);
      if (this.config.mode === 'single') {
        this.dragStartForce = this.telemetry.fResultantN;
      } else {
        this.dragStartForce = hit === 'dynA' ? this.telemetry.f1N : this.telemetry.f2N;
      }
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.dragTarget !== 'none' && this.pointerDownOnCanvas) {
      this.updatePointerNdc(e);
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      if (!this.raycaster.ray.intersectPlane(this.boardPlane, this.planeHit)) return;

      const dx = this.planeHit.x;
      const dz = this.planeHit.z - O_Z;
      const dist = Math.max(0.2, Math.hypot(dx, dz));

      if (this.config.mode === 'single') {
        const nextRes = Math.max(
          MIN_RESULTANT_N,
          Math.min(MAX_RESULTANT_N, Math.round((this.dragStartForce + (dist - this.dragStartDist) * 1.4) * 20) / 20)
        );
        this.callbacks.onConfigDrag({ resultantN: nextRes });
        return;
      }

      if (this.config.mode === 'rotate90') {
        const rawDeg = (Math.atan2(dz, dx) * 180) / Math.PI;
        const phiDeg = Math.max(0, Math.min(90, Math.round(rawDeg * 2) / 2));
        this.callbacks.onConfigDrag({ phiDeg, isPlaying: false });
        return;
      }

      // Dual mode: smooth radial force control + free angle control
      const nextMag = Math.max(
        0.8,
        Math.min(4.5, this.dragStartForce + (dist - this.dragStartDist) * 1.55)
      );
      const ux = dx / dist;
      const uz = dz / dist;

      if (this.dragTarget === 'dynB') {
        const patch = patchFromDraggedF2(this.config, { x: ux * nextMag, z: uz * nextMag });
        this.callbacks.onConfigDrag(patch);
      } else if (this.dragTarget === 'dynA') {
        const patch = patchFromDraggedF1(this.config, { x: ux * nextMag, z: uz * nextMag });
        this.callbacks.onConfigDrag(patch);
      }
      return;
    }

    // Hover feedback when not dragging
    const dom = this.stage.renderer.domElement;
    if (e.target !== dom) {
      if (this.hoveredTarget !== 'none') {
        this.hoveredTarget = 'none';
        this.dynA.setHighlighted(false);
        this.dynB.setHighlighted(false);
        dom.style.cursor = 'auto';
      }
      return;
    }

    const hit = this.hitTestDynamometers(e);
    const interactiveHit =
      this.config.mode === 'rotate90' && hit === 'dynA' ? 'none' : hit;

    if (interactiveHit !== this.hoveredTarget) {
      this.hoveredTarget = interactiveHit;
      this.dynA.setHighlighted(interactiveHit === 'dynA');
      this.dynB.setHighlighted(interactiveHit === 'dynB');
      dom.style.cursor = interactiveHit !== 'none' ? 'grab' : 'auto';
    }
  }

  private handlePointerUp(): void {
    this.pointerDownOnCanvas = false;
    if (this.dragTarget !== 'none') {
      this.dragTarget = 'none';
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor =
        this.hoveredTarget !== 'none' ? 'grab' : 'auto';
      this.dynA.setHighlighted(this.hoveredTarget === 'dynA');
      this.dynB.setHighlighted(this.hoveredTarget === 'dynB');
    }
  }

  private handleResize(): void {
    this.stage.resize();
    this.cameraRig.handleResize();
  }

  private projectLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const isSingle = this.config.mode === 'single';
    const showVec = this.config.showVectors;

    const labels: ParallelogramLabels = {
      pointP: projectWorldToScreen(this.labelPosP, cam, el),
      pointO: projectWorldToScreen(this.labelPosO, cam, el),
      forceF1: !isSingle && showVec ? projectWorldToScreen(this.labelPosF1, cam, el) : HIDDEN_PT,
      forceF2: !isSingle && showVec ? projectWorldToScreen(this.labelPosF2, cam, el) : HIDDEN_PT,
      forceResultant: showVec ? projectWorldToScreen(this.labelPosRes, cam, el) : HIDDEN_PT,
      forceSingle: isSingle && showVec ? projectWorldToScreen(this.labelPosSingle, cam, el) : HIDDEN_PT,
    };
    this.callbacks.onLabels(labels);
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.animClock += dt;

    // Gentle pulse on target knot O ring
    const haloScale = 1 + Math.sin(this.animClock * 3.2) * 0.06;
    this.knotHalo.scale.set(haloScale, haloScale, 1);

    // Clockwise 90° playback in rotate90 mode
    if (this.config.mode === 'rotate90' && this.config.isPlaying) {
      const nextPhi = this.config.phiDeg + dt * 24;
      if (nextPhi >= 90) {
        this.config = clampConfig({ ...this.config, phiDeg: 90, isPlaying: false });
        this.telemetry = solveParallelogram(this.config);
        this.syncVisuals();
        this.callbacks.onTelemetry(this.telemetry);
        this.callbacks.onConfigDrag({ phiDeg: 90, isPlaying: false });
      } else {
        const rounded = Math.round(nextPhi * 10) / 10;
        this.config = clampConfig({ ...this.config, phiDeg: rounded });
        this.telemetry = solveParallelogram(this.config);
        this.syncVisuals();
        this.callbacks.onTelemetry(this.telemetry);
        this.callbacks.onConfigDrag({ phiDeg: rounded });
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.projectLabels();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResizeBound);
    this.stage.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
