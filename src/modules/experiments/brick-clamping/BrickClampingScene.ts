import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { solveBrickClamping } from './physics';
import {
  createBaseNameplateTexture,
  createBrickBodyTexture,
  createBrickFrontTexture,
  createWoodBoardTexture,
} from './textures';
import {
  BRICK_CLAMPING_CAMERA_PRESETS,
  BrickClampingCameraPresetId,
  BrickClampingConfig,
  BrickClampingTelemetry,
} from './types';

export const CLAMP_FORCE_MIN_N = 0;
export const CLAMP_FORCE_MAX_N = 30;

export interface BrickClampingLabels {
  forceLeft: ProjectedPoint;
  forceRight: ProjectedPoint;
  centerHint: ProjectedPoint;
  outerFLeft: ProjectedPoint;
  outerFRight: ProjectedPoint;
  selectedMg: ProjectedPoint;
  selectedFLeft: ProjectedPoint;
  selectedFRight: ProjectedPoint;
  selectedFN: ProjectedPoint;
}

export interface BrickClampingSceneCallbacks {
  onTelemetry: (telemetry: BrickClampingTelemetry) => void;
  onLabels: (labels: BrickClampingLabels) => void;
  onClampForceChange: (forceN: number) => void;
  onSelectBrick: (brickIndex: number | null) => void;
}

// World dimensions (1 unit ≈ 10 cm)
const BASE_W = 8.2;
const BASE_H = 0.34;
const BASE_D = 2.45;
const PAD_H = 0.06;
const PAD_TOP_Y = BASE_H + PAD_H;

const BRICK_W = 0.52;
const BRICK_H = 1.48;
const BRICK_D = 1.05;
const BRICK_GAP = 0.008;
const BRICK_PITCH = BRICK_W + BRICK_GAP;
const BRICK_REST_Y = 2.28;
const BRICK_MIN_Y = PAD_TOP_Y + BRICK_H / 2;

const BOARD_W = 0.24;
const BOARD_H = 2.15;
const BOARD_D = 1.32;
const TOWER_X = 3.55;
const TOWER_H = 3.55;

interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
}

function createVectorArrow(color: string, radius = 0.028): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.3,
    metalness: 0.18,
  });

  // Unit shaft along +Y from 0 to 1
  const shaftGeo = new THREE.CylinderGeometry(radius, radius, 1, 16);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  // Cone pointing +Y
  const headGeo = new THREE.ConeGeometry(radius * 2.55, 0.18, 18);
  headGeo.translate(0, 0.09, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);
  return { group, shaft, head };
}

const UP_VEC = new THREE.Vector3(0, 1, 0);

function updateVectorArrow(
  arrow: VectorArrow3D,
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  length: number,
  visible: boolean
): void {
  arrow.group.visible = visible && length > 0.05;
  if (!arrow.group.visible) return;
  arrow.group.position.copy(origin);
  arrow.group.quaternion.setFromUnitVectors(UP_VEC, dir.clone().normalize());
  const shaftLen = Math.max(0.05, length - 0.18);
  arrow.shaft.scale.set(1, shaftLen, 1);
  arrow.head.position.set(0, shaftLen, 0);
}

function createCoilSpringGeometry(): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const turns = 8;
  const samples = 128;
  const r = 0.075;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const angle = u * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(u, Math.cos(angle) * r, Math.sin(angle) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 128, 0.016, 8, false);
}

interface BrickEntry {
  index: number; // 1..N
  mesh: THREE.Mesh;
  frontMat: THREE.MeshStandardMaterial;
  frontTex: THREE.CanvasTexture;
  isSelectedRendered: boolean;
  y: number;
  vy: number;
}

export class BrickClampingScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: BrickClampingSceneCallbacks;
  private anisotropy: number;

  private config: BrickClampingConfig;
  private telemetry: BrickClampingTelemetry;

  // Bricks
  private bricksGroup = new THREE.Group();
  private bricks: BrickEntry[] = [];
  private brickBodyTex: THREE.CanvasTexture;
  private brickBodyMat: THREE.MeshStandardMaterial;

  // Center symmetry visual highlight
  private centerSeamPlane!: THREE.Mesh;
  private centerSeamMat!: THREE.MeshBasicMaterial;
  private centerBrickFrame!: THREE.LineSegments;
  private centerFrameMat!: THREE.LineBasicMaterial;

  // Clamping boards & interactive handles
  private leftJawGroup = new THREE.Group();
  private rightJawGroup = new THREE.Group();
  private leftHandleRingMat!: THREE.MeshStandardMaterial;
  private rightHandleRingMat!: THREE.MeshStandardMaterial;
  private leftSpringMesh!: THREE.Mesh;
  private rightSpringMesh!: THREE.Mesh;
  private leftRodMesh!: THREE.Mesh;
  private rightRodMesh!: THREE.Mesh;

  // 3D Force Vectors
  private arrowFLeft = createVectorArrow('#0f172a', 0.032);
  private arrowFRight = createVectorArrow('#0f172a', 0.032);
  private arrowOuterFLeft = createVectorArrow('#d97706', 0.028);
  private arrowOuterFRight = createVectorArrow('#d97706', 0.028);

  // Selected brick FBD vectors
  private arrowSelMg = createVectorArrow('#e11d48', 0.03);
  private arrowSelFLeft = createVectorArrow('#d97706', 0.028);
  private arrowSelFRight = createVectorArrow('#7c3aed', 0.028);
  private arrowSelFNLeft = createVectorArrow('#0284c7', 0.026);
  private arrowSelFNRight = createVectorArrow('#0284c7', 0.026);

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragIntersect = new THREE.Vector3();
  private pointerDownOnCanvas = false;
  private pointerDownClient = { x: 0, y: 0 };
  private dragMode: 'none' | 'jaw-left' | 'jaw-right' | 'candidate-brick' | 'candidate-bg' = 'none';
  private candidateBrickIndex: number | null = null;
  private dragStartWorldX = 0;
  private dragStartForceN = 0;

  // Animation loop
  private rafId = 0;
  private lastFrameTime = performance.now();
  private resizeObserver: ResizeObserver;
  private unbindEvents: () => void = () => {};

  constructor(
    container: HTMLElement,
    initialConfig: BrickClampingConfig,
    callbacks: BrickClampingSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.telemetry = solveBrickClamping(this.config);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 32,
      shadowExtent: 10,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      BRICK_CLAMPING_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.8,
        maxDistance: 22,
        minHorizontalHalfSpan: 4.5,
      }
    );

    this.brickBodyTex = createBrickBodyTexture(this.anisotropy);
    this.brickBodyMat = new THREE.MeshStandardMaterial({
      map: this.brickBodyTex,
      roughness: 0.78,
      metalness: 0.04,
    });

    this.buildBaseAndFrame();
    this.buildClampingJaws();
    this.buildCenterIndicators();
    this.buildForceArrows();
    this.stage.scene.add(this.bricksGroup);

    this.rebuildBricks();
    this.applySceneTransforms();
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

  private getStackWidth(n: number): number {
    return n * BRICK_W + (n - 1) * BRICK_GAP;
  }

  private getBrickX(brickIndex: number, n: number): number {
    const halfSpan = ((n - 1) * BRICK_PITCH) / 2;
    return -halfSpan + (brickIndex - 1) * BRICK_PITCH;
  }

  private buildBaseAndFrame(): void {
    // Main laboratory base plinth
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#dce2ec',
      roughness: 0.58,
      metalness: 0.14,
    });
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BASE_W, BASE_H, BASE_D),
      baseMat
    );
    baseMesh.position.set(0, BASE_H / 2, 0);
    baseMesh.receiveShadow = true;
    baseMesh.castShadow = true;
    this.stage.scene.add(baseMesh);

    // Cushioned dark rubber landing pad under the bricks
    const padMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.88,
      metalness: 0.06,
    });
    const padMesh = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, PAD_H, 1.48),
      padMat
    );
    padMesh.position.set(0, BASE_H + PAD_H / 2, 0);
    padMesh.receiveShadow = true;
    this.stage.scene.add(padMesh);

    // Dedicated 1:1 aspect ratio nameplate plaque (ONLY apparatus title)
    const plaqueW = 2.4;
    const plaqueH = 0.3;
    const plaqueTex = createBaseNameplateTexture(plaqueW, plaqueH, this.anisotropy);
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.35,
      metalness: 0.5,
    });
    const plaqueFrontMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.38,
      metalness: 0.22,
    });
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(plaqueW, plaqueH, 0.04),
      [frameMat, frameMat, frameMat, frameMat, plaqueFrontMat, frameMat]
    );
    plaque.position.set(0, BASE_H * 0.5, BASE_D / 2 + 0.02);
    plaque.castShadow = true;
    this.stage.scene.add(plaque);

    // Left & Right anodized steel support towers
    const towerMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.36,
      metalness: 0.55,
    });
    const towerGeo = new THREE.BoxGeometry(0.28, TOWER_H, 1.45);
    const leftTower = new THREE.Mesh(towerGeo, towerMat);
    leftTower.position.set(-TOWER_X, BASE_H + TOWER_H / 2, 0);
    leftTower.castShadow = true;
    leftTower.receiveShadow = true;

    const rightTower = new THREE.Mesh(towerGeo, towerMat);
    rightTower.position.set(TOWER_X, BASE_H + TOWER_H / 2, 0);
    rightTower.castShadow = true;
    rightTower.receiveShadow = true;
    this.stage.scene.add(leftTower, rightTower);

    // Top crossbeam connecting towers (open visual window, keeps front clean)
    const railMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.28,
      metalness: 0.72,
    });
    const railGeo = new THREE.CylinderGeometry(0.036, 0.036, TOWER_X * 2, 16);
    railGeo.rotateZ(Math.PI / 2);

    const rearUpperRail = new THREE.Mesh(railGeo, railMat);
    rearUpperRail.position.set(0, BASE_H + TOWER_H - 0.18, -0.58);
    rearUpperRail.castShadow = true;

    const rearLowerRail = new THREE.Mesh(railGeo, railMat);
    rearLowerRail.position.set(0, BRICK_REST_Y, -0.62);
    rearLowerRail.castShadow = true;

    this.stage.scene.add(rearUpperRail, rearLowerRail);
  }

  private buildClampingJaws(): void {
    const woodTex = createWoodBoardTexture(this.anisotropy);
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.64,
      metalness: 0.06,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.32,
      metalness: 0.68,
    });
    const springMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.28,
      metalness: 0.75,
    });

    const boardGeo = new THREE.BoxGeometry(BOARD_W, BOARD_H, BOARD_D);
    const flangeGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.08, 24);
    flangeGeo.rotateZ(Math.PI / 2);
    const gripGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.24, 24);
    gripGeo.rotateZ(Math.PI / 2);
    const ringGeo = new THREE.TorusGeometry(0.09, 0.015, 12, 28);
    ringGeo.rotateY(Math.PI / 2);
    const hitGeo = new THREE.BoxGeometry(0.75, BOARD_H + 0.1, BOARD_D + 0.1);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    // Left clamping board + handle
    const leftBoard = new THREE.Mesh(boardGeo, woodMat);
    leftBoard.castShadow = true;
    leftBoard.receiveShadow = true;

    const leftFlange = new THREE.Mesh(flangeGeo, steelMat);
    leftFlange.position.set(-BOARD_W / 2 - 0.04, 0, 0);

    const leftGrip = new THREE.Mesh(gripGeo, steelMat);
    leftGrip.position.set(-BOARD_W / 2 - 0.2, 0, 0);
    leftGrip.castShadow = true;

    this.leftHandleRingMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.4,
    });
    const leftRing = new THREE.Mesh(ringGeo, this.leftHandleRingMat);
    leftRing.position.set(-BOARD_W / 2 - 0.2, 0, 0);

    const leftHit = new THREE.Mesh(hitGeo, hitMat);
    leftHit.position.set(-0.18, 0, 0);

    this.leftJawGroup.add(leftBoard, leftFlange, leftGrip, leftRing, leftHit);
    this.stage.scene.add(this.leftJawGroup);

    // Right clamping board + handle
    const rightBoard = new THREE.Mesh(boardGeo, woodMat);
    rightBoard.castShadow = true;
    rightBoard.receiveShadow = true;

    const rightFlange = new THREE.Mesh(flangeGeo, steelMat);
    rightFlange.position.set(BOARD_W / 2 + 0.04, 0, 0);

    const rightGrip = new THREE.Mesh(gripGeo, steelMat);
    rightGrip.position.set(BOARD_W / 2 + 0.2, 0, 0);
    rightGrip.castShadow = true;

    this.rightHandleRingMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.4,
    });
    const rightRing = new THREE.Mesh(ringGeo, this.rightHandleRingMat);
    rightRing.position.set(BOARD_W / 2 + 0.2, 0, 0);

    const rightHit = new THREE.Mesh(hitGeo, hitMat);
    rightHit.position.set(0.18, 0, 0);

    this.rightJawGroup.add(rightBoard, rightFlange, rightGrip, rightRing, rightHit);
    this.stage.scene.add(this.rightJawGroup);

    // Horizontal compression springs & inner guide rods connecting towers to jaws
    const springGeo = createCoilSpringGeometry();
    this.leftSpringMesh = new THREE.Mesh(springGeo, springMat);
    this.leftSpringMesh.castShadow = true;
    this.rightSpringMesh = new THREE.Mesh(springGeo, springMat);
    this.rightSpringMesh.castShadow = true;

    const rodGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 16);
    rodGeo.rotateZ(-Math.PI / 2);
    rodGeo.translate(0.5, 0, 0);
    const rodMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.82,
    });
    this.leftRodMesh = new THREE.Mesh(rodGeo, rodMat);
    this.rightRodMesh = new THREE.Mesh(rodGeo, rodMat);

    this.stage.scene.add(
      this.leftSpringMesh,
      this.rightSpringMesh,
      this.leftRodMesh,
      this.rightRodMesh
    );
  }

  private buildCenterIndicators(): void {
    // Even-N center zero-friction plane highlight
    this.centerSeamMat = new THREE.MeshBasicMaterial({
      color: '#0ea5e9',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.centerSeamPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(BRICK_D + 0.16, BRICK_H + 0.14),
      this.centerSeamMat
    );
    this.centerSeamPlane.rotation.y = Math.PI / 2;
    this.stage.scene.add(this.centerSeamPlane);

    // Odd-N center brick subtle outline highlight
    const edges = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(BRICK_W + 0.03, BRICK_H + 0.03, BRICK_D + 0.03)
    );
    this.centerFrameMat = new THREE.LineBasicMaterial({
      color: '#0ea5e9',
      transparent: true,
      opacity: 0.72,
    });
    this.centerBrickFrame = new THREE.LineSegments(edges, this.centerFrameMat);
    this.stage.scene.add(this.centerBrickFrame);
  }

  private buildForceArrows(): void {
    this.stage.scene.add(
      this.arrowFLeft.group,
      this.arrowFRight.group,
      this.arrowOuterFLeft.group,
      this.arrowOuterFRight.group,
      this.arrowSelMg.group,
      this.arrowSelFLeft.group,
      this.arrowSelFRight.group,
      this.arrowSelFNLeft.group,
      this.arrowSelFNRight.group
    );
  }

  private disposeBricks(): void {
    for (const b of this.bricks) {
      this.bricksGroup.remove(b.mesh);
      b.mesh.geometry.dispose();
      b.frontMat.dispose();
      b.frontTex.dispose();
    }
    this.bricks = [];
  }

  private rebuildBricks(): void {
    this.disposeBricks();
    const n = this.config.brickCount;

    for (let i = 1; i <= n; i++) {
      const isSelected = this.config.selectedBrick === i;
      const frontTex = createBrickFrontTexture(
        i,
        BRICK_W,
        BRICK_H,
        isSelected,
        this.anisotropy
      );
      const frontMat = new THREE.MeshStandardMaterial({
        map: frontTex,
        roughness: 0.72,
        metalness: 0.05,
      });
      const geo = new THREE.BoxGeometry(BRICK_W, BRICK_H, BRICK_D);
      const mesh = new THREE.Mesh(geo, [
        this.brickBodyMat,
        this.brickBodyMat,
        this.brickBodyMat,
        this.brickBodyMat,
        frontMat,
        frontMat,
      ]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.brickIndex = i;
      this.bricksGroup.add(mesh);

      this.bricks.push({
        index: i,
        mesh,
        frontMat,
        frontTex,
        isSelectedRendered: isSelected,
        y: BRICK_REST_Y,
        vy: 0,
      });
    }
  }

  private syncBrickSelectionTextures(): void {
    for (const b of this.bricks) {
      const shouldSelect = this.config.selectedBrick === b.index;
      if (shouldSelect !== b.isSelectedRendered) {
        const nextTex = createBrickFrontTexture(
          b.index,
          BRICK_W,
          BRICK_H,
          shouldSelect,
          this.anisotropy
        );
        b.frontMat.map = nextTex;
        b.frontMat.needsUpdate = true;
        b.frontTex.dispose();
        b.frontTex = nextTex;
        b.isSelectedRendered = shouldSelect;
      }
    }
  }

  private applySceneTransforms(): void {
    const n = this.config.brickCount;
    const stackW = this.getStackWidth(n);
    const forceNorm = Math.min(1, this.config.clampForceN / CLAMP_FORCE_MAX_N);
    // Subtle visual elastic squeeze when clamping force increases, or slight gap when F=0
    const jawOffset = this.config.clampForceN <= 0.1 ? 0.08 : -forceNorm * 0.015;
    const leftBoardX = -stackW / 2 - BOARD_W / 2 - jawOffset;
    const rightBoardX = stackW / 2 + BOARD_W / 2 + jawOffset;

    this.leftJawGroup.position.set(leftBoardX, BRICK_REST_Y, 0);
    this.rightJawGroup.position.set(rightBoardX, BRICK_REST_Y, 0);

    // Springs & guide rods between towers and boards
    const leftTowerInnerX = -TOWER_X + 0.14;
    const leftSpan = Math.max(0.2, leftBoardX - BOARD_W / 2 - leftTowerInnerX);
    this.leftSpringMesh.position.set(leftTowerInnerX, BRICK_REST_Y, 0);
    this.leftSpringMesh.scale.set(leftSpan, 1, 1);
    this.leftRodMesh.position.set(leftTowerInnerX, BRICK_REST_Y, 0);
    this.leftRodMesh.scale.set(leftSpan, 1, 1);

    const rightTowerInnerX = TOWER_X - 0.14;
    const rightStart = rightBoardX + BOARD_W / 2;
    const rightSpan = Math.max(0.2, rightTowerInnerX - rightStart);
    this.rightSpringMesh.position.set(rightStart, BRICK_REST_Y, 0);
    this.rightSpringMesh.scale.set(rightSpan, 1, 1);
    this.rightRodMesh.position.set(rightStart, BRICK_REST_Y, 0);
    this.rightRodMesh.scale.set(rightSpan, 1, 1);

    // Position bricks
    for (const b of this.bricks) {
      const x = this.getBrickX(b.index, n);
      const z = this.config.selectedBrick === b.index ? 0.08 : 0;
      b.mesh.position.set(x, b.y, z);
    }

    // Center symmetry indicator (even: zero-friction center plane; odd: middle brick outline)
    const isEven = n % 2 === 0;
    const centerBrickIdx = Math.ceil(n / 2);
    const centerBrick = this.bricks[centerBrickIdx - 1];
    const centerY = centerBrick ? centerBrick.y : BRICK_REST_Y;

    this.centerSeamPlane.visible = isEven && this.config.showForces;
    this.centerSeamPlane.position.set(0, centerY, 0);

    this.centerBrickFrame.visible = !isEven && this.config.showForces && this.config.selectedBrick === null;
    this.centerBrickFrame.position.set(0, centerY, 0);

    this.updateForceVectors(leftBoardX, rightBoardX);
  }

  private updateForceVectors(leftBoardX: number, rightBoardX: number): void {
    const showF = this.config.showForces;
    const t = this.telemetry;
    const n = this.config.brickCount;

    // Clamping force F arrows pushing inward on the wooden boards
    const clampLen = 0.35 + (this.config.clampForceN / CLAMP_FORCE_MAX_N) * 0.95;
    const showClamp = showF && this.config.clampForceN > 0.1;

    updateVectorArrow(
      this.arrowFLeft,
      new THREE.Vector3(leftBoardX - BOARD_W / 2 - 0.35 - clampLen, BRICK_REST_Y, 0.25),
      new THREE.Vector3(1, 0, 0),
      clampLen,
      showClamp
    );
    updateVectorArrow(
      this.arrowFRight,
      new THREE.Vector3(rightBoardX + BOARD_W / 2 + 0.35 + clampLen, BRICK_REST_Y, 0.25),
      new THREE.Vector3(-1, 0, 0),
      clampLen,
      showClamp
    );

    const sel = t.selectedForces;
    const fScale = Math.min(0.45, 0.9 / Math.max(1, t.unitWeightN * 2.2));

    if (sel !== null && showF) {
      // Hide global outer seam arrows when isolating a single brick FBD
      this.arrowOuterFLeft.group.visible = false;
      this.arrowOuterFRight.group.visible = false;

      const brick = this.bricks[sel.brickIndex - 1];
      if (brick) {
        const bx = brick.mesh.position.x;
        const by = brick.mesh.position.y;
        const bz = brick.mesh.position.z + BRICK_D / 2 + 0.08;

        // Gravity mg (downward from brick center)
        const mgLen = Math.min(1.05, Math.max(0.42, sel.weightN * fScale * 1.15));
        updateVectorArrow(
          this.arrowSelMg,
          new THREE.Vector3(bx, by - 0.12, bz),
          new THREE.Vector3(0, -1, 0),
          mgLen,
          true
        );

        // Left face friction f_左
        const fLeftAbs = Math.abs(sel.leftFrictionN);
        const fLeftLen = Math.min(1.15, Math.max(0.32, fLeftAbs * fScale));
        updateVectorArrow(
          this.arrowSelFLeft,
          new THREE.Vector3(bx - BRICK_W / 2 - 0.015, by, bz),
          new THREE.Vector3(0, sel.leftFrictionN >= 0 ? 1 : -1, 0),
          fLeftLen,
          fLeftAbs > 1e-4
        );

        // Right face friction f_右
        const fRightAbs = Math.abs(sel.rightFrictionN);
        const fRightLen = Math.min(1.15, Math.max(0.32, fRightAbs * fScale));
        updateVectorArrow(
          this.arrowSelFRight,
          new THREE.Vector3(bx + BRICK_W / 2 + 0.015, by, bz),
          new THREE.Vector3(0, sel.rightFrictionN >= 0 ? 1 : -1, 0),
          fRightLen,
          fRightAbs > 1e-4
        );

        // Horizontal normal forces F_N on left & right faces of selected brick
        const fnLen = Math.min(0.68, 0.28 + (sel.normalForceN / CLAMP_FORCE_MAX_N) * 0.42);
        const showFN = sel.normalForceN > 0.1;
        updateVectorArrow(
          this.arrowSelFNLeft,
          new THREE.Vector3(bx - BRICK_W / 2 - fnLen - 0.04, by + 0.28, bz),
          new THREE.Vector3(1, 0, 0),
          fnLen,
          showFN
        );
        updateVectorArrow(
          this.arrowSelFNRight,
          new THREE.Vector3(bx + BRICK_W / 2 + fnLen + 0.04, by + 0.28, bz),
          new THREE.Vector3(-1, 0, 0),
          fnLen,
          showFN
        );
      }
    } else {
      // Hide isolated brick arrows
      this.arrowSelMg.group.visible = false;
      this.arrowSelFLeft.group.visible = false;
      this.arrowSelFRight.group.visible = false;
      this.arrowSelFNLeft.group.visible = false;
      this.arrowSelFNRight.group.visible = false;

      // Show outer board-brick upward friction arrows
      const leftSeam = t.seams[0];
      const rightSeam = t.seams[n];
      const leftBrick = this.bricks[0];
      const rightBrick = this.bricks[n - 1];

      if (leftSeam && leftBrick && rightSeam && rightBrick) {
        const stackW = this.getStackWidth(n);
        const fOutLen = Math.min(1.25, Math.max(0.38, leftSeam.actualN * fScale * 0.72));
        const showOut = showF && leftSeam.actualN > 1e-4;

        updateVectorArrow(
          this.arrowOuterFLeft,
          new THREE.Vector3(-stackW / 2 - 0.01, leftBrick.y - 0.1, BRICK_D / 2 + 0.08),
          new THREE.Vector3(0, 1, 0),
          fOutLen,
          showOut
        );
        updateVectorArrow(
          this.arrowOuterFRight,
          new THREE.Vector3(stackW / 2 + 0.01, rightBrick.y - 0.1, BRICK_D / 2 + 0.08),
          new THREE.Vector3(0, 1, 0),
          fOutLen,
          showOut
        );
      }
    }
  }

  private stepPhysics(dt: number): void {
    const n = this.config.brickCount;
    const t = this.telemetry;
    // Scale physical gravity into comfortable 3D studio drop speed
    const worldAccelScale = 0.55;

    for (const b of this.bricks) {
      const isOuter = b.index === 1 || b.index === n;
      const shouldSlide =
        t.regime === 'all-slip' || (t.regime === 'inner-slip' && !isOuter);

      if (shouldSlide) {
        const a = (isOuter ? t.outerAccelDown : t.innerAccelDown) * worldAccelScale;
        b.vy += a * dt;
        b.y -= b.vy * dt;
        if (b.y <= BRICK_MIN_Y) {
          b.y = BRICK_MIN_Y;
          b.vy = 0;
        }
      } else {
        // Smoothly lift back to clamped rest height when held
        b.vy = 0;
        const diff = BRICK_REST_Y - b.y;
        if (Math.abs(diff) > 0.002) {
          b.y += diff * Math.min(1, dt * 8.5);
        } else {
          b.y = BRICK_REST_Y;
        }
      }
    }
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const t = this.telemetry;
    const n = this.config.brickCount;
    const hidden: ProjectedPoint = { x: 0, y: 0, visible: false };

    const showF = this.config.showForces;
    const leftBoardX = this.leftJawGroup.position.x;
    const rightBoardX = this.rightJawGroup.position.x;
    const showClamp = showF && this.config.clampForceN > 0.1;

    const forceLeft = showClamp
      ? projectWorldToScreen(
          new THREE.Vector3(leftBoardX - BOARD_W / 2 - 0.65, BRICK_REST_Y + 0.34, 0.25),
          cam,
          el
        )
      : hidden;

    const forceRight = showClamp
      ? projectWorldToScreen(
          new THREE.Vector3(rightBoardX + BOARD_W / 2 + 0.65, BRICK_REST_Y + 0.34, 0.25),
          cam,
          el
        )
      : hidden;

    const centerBrick = this.bricks[Math.ceil(n / 2) - 1];
    const centerY = centerBrick ? centerBrick.y : BRICK_REST_Y;
    const centerHint =
      showF && t.selectedForces === null
        ? projectWorldToScreen(
            new THREE.Vector3(0, centerY + BRICK_H / 2 + 0.36, 0.1),
            cam,
            el
          )
        : hidden;

    let outerFLeft = hidden;
    let outerFRight = hidden;
    let selectedMg = hidden;
    let selectedFLeft = hidden;
    let selectedFRight = hidden;
    let selectedFN = hidden;

    if (showF && t.selectedForces !== null) {
      const sel = t.selectedForces;
      const brick = this.bricks[sel.brickIndex - 1];
      if (brick) {
        const bx = brick.mesh.position.x;
        const by = brick.mesh.position.y;
        const bz = brick.mesh.position.z + BRICK_D / 2 + 0.1;

        selectedMg = projectWorldToScreen(
          new THREE.Vector3(bx, by - BRICK_H / 2 - 0.26, bz),
          cam,
          el
        );
        selectedFLeft = projectWorldToScreen(
          new THREE.Vector3(
            bx - BRICK_W / 2 - 0.28,
            by + (sel.leftFrictionN >= 0 ? 0.42 : -0.42),
            bz
          ),
          cam,
          el
        );
        selectedFRight = projectWorldToScreen(
          new THREE.Vector3(
            bx + BRICK_W / 2 + 0.28,
            by + (sel.rightFrictionN >= 0 ? 0.42 : -0.42),
            bz
          ),
          cam,
          el
        );
        selectedFN =
          sel.normalForceN > 0.1
            ? projectWorldToScreen(
                new THREE.Vector3(bx, by + BRICK_H / 2 + 0.32, bz),
                cam,
                el
              )
            : hidden;
      }
    } else if (showF) {
      const stackW = this.getStackWidth(n);
      const leftBrick = this.bricks[0];
      const rightBrick = this.bricks[n - 1];
      if (leftBrick && rightBrick && t.seams[0].actualN > 1e-4) {
        outerFLeft = projectWorldToScreen(
          new THREE.Vector3(-stackW / 2 - 0.28, leftBrick.y + 0.72, BRICK_D / 2 + 0.1),
          cam,
          el
        );
        outerFRight = projectWorldToScreen(
          new THREE.Vector3(stackW / 2 + 0.28, rightBrick.y + 0.72, BRICK_D / 2 + 0.1),
          cam,
          el
        );
      }
    }

    this.callbacks.onLabels({
      forceLeft,
      forceRight,
      centerHint,
      outerFLeft,
      outerFRight,
      selectedMg,
      selectedFLeft,
      selectedFRight,
      selectedFN,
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

      // 1. Check left or right clamping jaw handles first -> direct force drag
      const leftHits = this.raycaster.intersectObject(this.leftJawGroup, true);
      if (leftHits.length > 0) {
        this.dragMode = 'jaw-left';
        this.dragStartForceN = this.config.clampForceN;
        this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect);
        this.dragStartWorldX = this.dragIntersect.x;
        this.cameraRig.setEnabled(false);
        this.leftHandleRingMat.emissiveIntensity = 0.72;
        canvas.style.cursor = 'grabbing';
        return;
      }

      const rightHits = this.raycaster.intersectObject(this.rightJawGroup, true);
      if (rightHits.length > 0) {
        this.dragMode = 'jaw-right';
        this.dragStartForceN = this.config.clampForceN;
        this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect);
        this.dragStartWorldX = this.dragIntersect.x;
        this.cameraRig.setEnabled(false);
        this.rightHandleRingMat.emissiveIntensity = 0.72;
        canvas.style.cursor = 'grabbing';
        return;
      }

      // 2. Check bricks -> click to isolate/toggle FBD
      const brickMeshes = this.bricks.map((b) => b.mesh);
      const brickHits = this.raycaster.intersectObjects(brickMeshes, false);
      if (brickHits.length > 0) {
        const idx = brickHits[0].object.userData.brickIndex as number | undefined;
        if (typeof idx === 'number') {
          this.dragMode = 'candidate-brick';
          this.candidateBrickIndex = idx;
          return;
        }
      }

      // 3. Background click candidate (deselects brick on short click)
      this.dragMode = 'candidate-bg';
    };

    const onPointerMove = (e: PointerEvent) => {
      this.updatePointerNDC(e);
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

      if (this.dragMode === 'jaw-left' || this.dragMode === 'jaw-right') {
        if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
          const dx = this.dragIntersect.x - this.dragStartWorldX;
          // Inward motion increases clamping force F; outward motion decreases F
          const inwardDx = this.dragMode === 'jaw-left' ? dx : -dx;
          const nextF = Math.max(
            CLAMP_FORCE_MIN_N,
            Math.min(
              CLAMP_FORCE_MAX_N,
              Math.round((this.dragStartForceN + inwardDx * 14) * 2) / 2
            )
          );
          if (Math.abs(nextF - this.config.clampForceN) >= 0.05) {
            this.config = { ...this.config, clampForceN: nextF };
            this.telemetry = solveBrickClamping(this.config);
            this.callbacks.onClampForceChange(nextF);
            this.callbacks.onTelemetry(this.telemetry);
          }
        }
        return;
      }

      if (this.dragMode === 'candidate-brick' || this.dragMode === 'candidate-bg') {
        const dist = Math.hypot(
          e.clientX - this.pointerDownClient.x,
          e.clientY - this.pointerDownClient.y
        );
        if (dist > 8) {
          this.dragMode = 'none';
          this.candidateBrickIndex = null;
        }
        return;
      }

      // Hover cursor feedback
      const leftHover = this.raycaster.intersectObject(this.leftJawGroup, true).length > 0;
      const rightHover = this.raycaster.intersectObject(this.rightJawGroup, true).length > 0;
      this.leftHandleRingMat.emissiveIntensity = leftHover ? 0.55 : 0.22;
      this.rightHandleRingMat.emissiveIntensity = rightHover ? 0.55 : 0.22;

      if (leftHover || rightHover) {
        canvas.style.cursor = 'grab';
      } else {
        const brickMeshes = this.bricks.map((b) => b.mesh);
        const brickHover = this.raycaster.intersectObjects(brickMeshes, false).length > 0;
        canvas.style.cursor = brickHover ? 'pointer' : 'default';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasDown = this.pointerDownOnCanvas;
      const mode = this.dragMode;
      const candIdx = this.candidateBrickIndex;

      this.pointerDownOnCanvas = false;
      this.dragMode = 'none';
      this.candidateBrickIndex = null;
      this.cameraRig.setEnabled(true);
      this.leftHandleRingMat.emissiveIntensity = 0.22;
      this.rightHandleRingMat.emissiveIntensity = 0.22;
      canvas.style.cursor = 'default';

      if (!wasDown) return;

      const dist = Math.hypot(
        e.clientX - this.pointerDownClient.x,
        e.clientY - this.pointerDownClient.y
      );
      if (dist > 6) return;

      if (mode === 'candidate-brick' && candIdx !== null) {
        const nextSel = this.config.selectedBrick === candIdx ? null : candIdx;
        this.config = { ...this.config, selectedBrick: nextSel };
        this.telemetry = solveBrickClamping(this.config);
        this.syncBrickSelectionTextures();
        this.callbacks.onSelectBrick(nextSel);
        this.callbacks.onTelemetry(this.telemetry);
      } else if (mode === 'candidate-bg' && this.config.selectedBrick !== null) {
        this.config = { ...this.config, selectedBrick: null };
        this.telemetry = solveBrickClamping(this.config);
        this.syncBrickSelectionTextures();
        this.callbacks.onSelectBrick(null);
        this.callbacks.onTelemetry(this.telemetry);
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

  public updateConfig(next: BrickClampingConfig): void {
    const countChanged = next.brickCount !== this.config.brickCount;
    this.config = { ...next };
    this.telemetry = solveBrickClamping(this.config);

    if (countChanged) {
      this.rebuildBricks();
    } else {
      this.syncBrickSelectionTextures();
    }
    this.applySceneTransforms();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public liftBricks(): void {
    for (const b of this.bricks) {
      b.y = BRICK_REST_Y;
      b.vy = 0;
    }
  }

  public setCameraPreset(presetId: BrickClampingCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    this.stepPhysics(dt);
    this.applySceneTransforms();
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.unbindEvents();
    this.disposeBricks();
    this.brickBodyTex.dispose();
    this.brickBodyMat.dispose();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
