import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { evaluateOverweightState, getScenarioDuration } from './physics';
import {
  createBaseNameplateTexture,
  createScaleDialTexture,
  createShaftRulerTexture,
  createSpringScaleTexture,
  createWeightLabelTexture,
} from './textures';
import {
  GRAVITY_G,
  MAX_MANUAL_A,
  MAX_MASS_KG,
  MIN_MANUAL_A,
  MIN_MASS_KG,
  OVERWEIGHT_CAMERA_PRESETS,
  OverweightCameraPresetId,
  OverweightConfig,
  OverweightLabels,
  OverweightTelemetry,
  SPRING_BOB_MASS_KG,
} from './types';

const CABIN_Y_MIN = 0.78;
const CABIN_Y_MAX = 5.48;
const CABIN_HEIGHT = 2.55;
const PULLEY_Y = 8.92;
const PULLEY_RADIUS = 0.34;
const DIAL_MAX_N = 160;
const SPRING_MAX_N = 10;

class VectorArrow3D {
  public readonly group = new THREE.Group();
  private readonly shaft: THREE.Mesh;
  private readonly head: THREE.Mesh;
  private readonly mat: THREE.MeshStandardMaterial;

  constructor(colorHex: string, radius = 0.028) {
    this.mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.32,
      metalness: 0.12,
    });
    const shaftGeo = new THREE.CylinderGeometry(radius, radius, 1, 16);
    shaftGeo.translate(0, 0.5, 0);
    this.shaft = new THREE.Mesh(shaftGeo, this.mat);

    const headGeo = new THREE.ConeGeometry(radius * 2.55, 0.22, 18);
    headGeo.translate(0, 0.11, 0);
    this.head = new THREE.Mesh(headGeo, this.mat);

    this.group.add(this.shaft, this.head);
  }

  public setColor(colorHex: string): void {
    this.mat.color.set(colorHex);
  }

  /**
   * Positions the arrow vertically starting at `origin` with signed length `signedLen`.
   * Returns tip world position for 2D label projection.
   */
  public setVertical(origin: THREE.Vector3, signedLen: number, outTip: THREE.Vector3): boolean {
    const absLen = Math.abs(signedLen);
    if (absLen < 0.08) {
      this.group.visible = false;
      return false;
    }
    this.group.visible = true;
    const dir = signedLen >= 0 ? 1 : -1;
    const headLen = Math.min(0.22, absLen * 0.42);
    const shaftLen = Math.max(0.02, absLen - headLen);

    this.group.position.copy(origin);
    this.group.rotation.set(0, 0, dir > 0 ? 0 : Math.PI);

    this.shaft.scale.set(1, shaftLen, 1);
    this.head.position.set(0, shaftLen, 0);
    this.head.scale.set(1, headLen / 0.22, 1);

    outTip.copy(origin).add(new THREE.Vector3(0, dir * (absLen + 0.16), 0));
    return true;
  }

  public dispose(): void {
    this.shaft.geometry.dispose();
    this.head.geometry.dispose();
    this.mat.dispose();
  }
}

function buildHelixGeometry(
  radius: number,
  turns: number,
  height: number,
  tubeRadius: number
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const segments = turns * 18;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const angle = u * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(angle) * radius, -u * height, Math.sin(angle) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, segments, tubeRadius, 8, false);
}

export interface OverweightSceneCallbacks {
  onTelemetry: (telemetry: OverweightTelemetry) => void;
  onLabels: (labels: OverweightLabels) => void;
  onMassChange: (massKg: number) => void;
}

export function buildInitialOverweightTelemetry(config: OverweightConfig): OverweightTelemetry {
  const state = evaluateOverweightState(config, 0);
  return {
    ...state,
    playing: true,
    speed: 1,
    isDraggingCabin: false,
    isDraggingWeight: false,
  };
}

export class OverweightScene {
  private readonly container: HTMLElement;
  private readonly stage: StudioStage;
  private readonly cameraRig: CameraRig;
  private readonly callbacks: OverweightSceneCallbacks;

  private config: OverweightConfig;
  private activePreset: OverweightCameraPresetId = 'front';
  private simTime = 0;
  private playing = true;
  private speed = 1;

  // Spring-damper display state for realistic dial needle & spring response
  private displayFn = 0;
  private displayFnVel = 0;
  private displaySpringT = 0;
  private displaySpringVel = 0;
  private currentCabinY = CABIN_Y_MIN;
  private prevCabinYForCamera = CABIN_Y_MIN;

  // Direct 3D interaction state
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly dragHit = new THREE.Vector3();
  private pointerDownInCanvas = false;
  private pointerDownClient = { x: 0, y: 0 };
  private dragMode: 'none' | 'cabin' | 'weight-add' | 'weight-remove' = 'none';
  private dragCabinOffsetY = 0;
  private dragTargetCabinY = CABIN_Y_MIN;
  private dragPrevY = CABIN_Y_MIN;
  private dragVelY = 0;
  private dragAccY = 0;
  private dragGhostMesh: THREE.Mesh | null = null;

  // Scene objects
  private readonly cabinGroup = new THREE.Group();
  private readonly panGroup = new THREE.Group();
  private readonly panWeightsGroup = new THREE.Group();
  private readonly trayWeightsGroup = new THREE.Group();
  private readonly panHighlightRing: THREE.Mesh;
  private readonly dialNeedlePivot = new THREE.Group();
  private readonly dialMgMarkerPivot = new THREE.Group();
  private readonly pulleyWheel = new THREE.Group();
  private readonly intactCable: THREE.Mesh;
  private readonly brokenCableTop: THREE.Mesh;
  private readonly brokenCableBottom: THREE.Mesh;

  // Spring dynamometer parts
  private readonly springCoilMesh: THREE.Mesh;
  private readonly springBobGroup = new THREE.Group();
  private readonly springPointer: THREE.Mesh;
  private readonly springTopLocalY = 2.26;
  private readonly springNaturalLen = 0.28;
  private readonly springMaxStretch = 0.54;

  // Interactive meshes lists
  private readonly cabinHitMeshes: THREE.Object3D[] = [];
  private readonly panWeightHitMeshes: THREE.Object3D[] = [];
  private readonly trayWeightHitMeshes: THREE.Object3D[] = [];
  private readonly weightLabelTex: THREE.CanvasTexture;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  // 3D Force & Motion Arrows
  private readonly mgArrow = new VectorArrow3D('#1e293b', 0.032);
  private readonly fnArrow = new VectorArrow3D('#e11d48', 0.034);
  private readonly vArrow = new VectorArrow3D('#0284c7', 0.03);
  private readonly aArrow = new VectorArrow3D('#d97706', 0.032);

  // Scratch vectors
  private readonly tipMg = new THREE.Vector3();
  private readonly tipFn = new THREE.Vector3();
  private readonly tipV = new THREE.Vector3();
  private readonly tipA = new THREE.Vector3();
  private readonly tipSpring = new THREE.Vector3();

  private rafId = 0;
  private lastFrameMs = 0;
  private lastTelemetryEmitMs = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: OverweightConfig,
    callbacks: OverweightSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      shadowExtent: 12,
      fogNear: 48,
      fogFar: 145,
      fov: 34,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      OVERWEIGHT_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.4,
        maxDistance: 28,
        minHorizontalHalfSpan: 2.8,
      }
    );

    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    this.weightLabelTex = createWeightLabelTexture('1 kg', 0.34, 0.11, maxAniso);
    this.disposables.push(this.weightLabelTex);

    // Build apparatus
    this.buildBaseAndShaft(maxAniso);
    const cables = this.buildTopPulleyAndCables();
    this.intactCable = cables.intact;
    this.brokenCableTop = cables.brokenTop;
    this.brokenCableBottom = cables.brokenBottom;

    const cabinParts = this.buildElevatorCabin(maxAniso);
    this.panHighlightRing = cabinParts.panHighlightRing;
    this.springCoilMesh = cabinParts.springCoil;
    this.springPointer = cabinParts.springPointer;

    // Add arrows
    this.stage.scene.add(
      this.mgArrow.group,
      this.fnArrow.group,
      this.vArrow.group,
      this.aArrow.group
    );

    // Build initial weight stack
    this.rebuildWeightBlocks();

    // Initialize physics display values cleanly
    const initState = evaluateOverweightState(this.config, 0);
    this.displayFn = initState.Fn;
    this.displaySpringT = initState.springTensionN;
    this.currentCabinY = CABIN_Y_MIN + initState.normalizedY * (CABIN_Y_MAX - CABIN_Y_MIN);
    this.prevCabinYForCamera = this.currentCabinY;
    this.applyStateToScene(initState, 0);

    // Bind events
    window.addEventListener('resize', this.handleResize);
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);

    this.lastFrameMs = performance.now();
    this.emitTelemetry(initState, true);
    this.animate();
  }

  private buildBaseAndShaft(maxAniso: number): void {
    const scene = this.stage.scene;

    // Materials
    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: '#252e3d',
      roughness: 0.42,
      metalness: 0.55,
    });
    const brushedAlumMat = new THREE.MeshStandardMaterial({
      color: '#cfd6df',
      roughness: 0.32,
      metalness: 0.72,
    });
    const steelRailMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.22,
      metalness: 0.88,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#e2ecf8',
      roughness: 0.08,
      metalness: 0.0,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.disposables.push(darkAnodizedMat, brushedAlumMat, steelRailMat, glassMat);

    // Heavy studio base pedestal
    const baseGeo = new THREE.BoxGeometry(4.2, 0.36, 3.0);
    const baseMesh = new THREE.Mesh(baseGeo, darkAnodizedMat);
    baseMesh.position.set(0, 0.18, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    scene.add(baseMesh);
    this.disposables.push(baseGeo);

    // Brushed top steel plate on base
    const deckGeo = new THREE.BoxGeometry(4.06, 0.04, 2.86);
    const deckMesh = new THREE.Mesh(deckGeo, brushedAlumMat);
    deckMesh.position.set(0, 0.38, 0);
    deckMesh.receiveShadow = true;
    scene.add(deckMesh);
    this.disposables.push(deckGeo);

    // Base front 1:1 nameplate ("超重与失重" ONLY)
    const npW = 1.62;
    const npH = 0.24;
    const npTex = createBaseNameplateTexture(npW, npH, maxAniso);
    const npMat = new THREE.MeshStandardMaterial({
      map: npTex,
      roughness: 0.36,
      metalness: 0.25,
    });
    const npGeo = new THREE.PlaneGeometry(npW, npH);
    const npMesh = new THREE.Mesh(npGeo, npMat);
    npMesh.position.set(0, 0.18, 1.505);
    scene.add(npMesh);
    this.disposables.push(npTex, npMat, npGeo);

    // Twin hydraulic buffer springs on shaft floor
    const bufferGeo = buildHelixGeometry(0.11, 5, 0.32, 0.02);
    const bufferMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.3,
      metalness: 0.65,
    });
    const capGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.04, 20);
    for (const bx of [-0.72, 0.72]) {
      const spring = new THREE.Mesh(bufferGeo, bufferMat);
      spring.position.set(bx, 0.72, 0);
      scene.add(spring);
      const cap = new THREE.Mesh(capGeo, darkAnodizedMat);
      cap.position.set(bx, 0.74, 0);
      scene.add(cap);
    }
    this.disposables.push(bufferGeo, bufferMat, capGeo);

    // 4 vertical structural aluminum columns (y = 0.40 to y = 8.56)
    const colH = 8.16;
    const colGeo = new THREE.BoxGeometry(0.11, colH, 0.11);
    const colCoords: [number, number][] = [
      [-1.48, -1.04],
      [1.48, -1.04],
      [-1.48, 1.04],
      [1.48, 1.04],
    ];
    for (const [cx, cz] of colCoords) {
      const col = new THREE.Mesh(colGeo, brushedAlumMat);
      col.position.set(cx, 0.4 + colH / 2, cz);
      col.castShadow = true;
      scene.add(col);
    }
    this.disposables.push(colGeo);

    // Twin polished steel guide rails
    const railGeo = new THREE.CylinderGeometry(0.036, 0.036, colH, 16);
    for (const rx of [-1.32, 1.32]) {
      const rail = new THREE.Mesh(railGeo, steelRailMat);
      rail.position.set(rx, 0.4 + colH / 2, 0);
      scene.add(rail);
    }
    this.disposables.push(railGeo);

    // Translucent glass shaft panels (back + left + right, open front)
    const backGlassGeo = new THREE.PlaneGeometry(2.86, colH);
    const backGlass = new THREE.Mesh(backGlassGeo, glassMat);
    backGlass.position.set(0, 0.4 + colH / 2, -1.04);
    scene.add(backGlass);

    const sideGlassGeo = new THREE.PlaneGeometry(1.98, colH);
    for (const sx of [-1.48, 1.48]) {
      const sg = new THREE.Mesh(sideGlassGeo, glassMat);
      sg.position.set(sx, 0.4 + colH / 2, 0);
      sg.rotation.y = Math.PI / 2;
      scene.add(sg);
    }
    this.disposables.push(backGlassGeo, sideGlassGeo);

    // Top crown gantry beam
    const crownGeo = new THREE.BoxGeometry(3.3, 0.22, 2.36);
    const crown = new THREE.Mesh(crownGeo, darkAnodizedMat);
    crown.position.set(0, 8.67, 0);
    crown.castShadow = true;
    scene.add(crown);
    this.disposables.push(crownGeo);

    // 4K Vertical Shaft Height Scale Ruler on left exterior (1:1 aspect ratio)
    const rulerW = 0.34;
    const rulerH = 7.4;
    const rulerTex = createShaftRulerTexture(rulerW, rulerH, maxAniso);
    const rulerMat = new THREE.MeshStandardMaterial({
      map: rulerTex,
      roughness: 0.45,
      metalness: 0.15,
    });
    const rulerBackGeo = new THREE.BoxGeometry(rulerW + 0.04, rulerH + 0.06, 0.04);
    const rulerBack = new THREE.Mesh(rulerBackGeo, brushedAlumMat);
    rulerBack.position.set(-1.74, 4.46, 0.56);
    scene.add(rulerBack);

    const rulerFaceGeo = new THREE.PlaneGeometry(rulerW, rulerH);
    const rulerFace = new THREE.Mesh(rulerFaceGeo, rulerMat);
    rulerFace.position.set(-1.74, 4.46, 0.583);
    scene.add(rulerFace);
    this.disposables.push(rulerTex, rulerMat, rulerBackGeo, rulerFaceGeo);
  }

  private buildTopPulleyAndCables(): {
    intact: THREE.Mesh;
    brokenTop: THREE.Mesh;
    brokenBottom: THREE.Mesh;
  } {
    const scene = this.stage.scene;

    const bracketMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.38,
      metalness: 0.65,
    });
    const pulleyMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.25,
      metalness: 0.85,
    });
    const cableMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.45,
      metalness: 0.72,
    });
    this.disposables.push(bracketMat, pulleyMat, cableMat);

    // Support brackets
    const bracketGeo = new THREE.BoxGeometry(0.1, 0.44, 0.34);
    for (const bz of [-0.2, 0.2]) {
      const b = new THREE.Mesh(bracketGeo, bracketMat);
      b.position.set(0, 8.95, bz);
      scene.add(b);
    }
    this.disposables.push(bracketGeo);

    // Rotating hoisting pulley wheel
    this.pulleyWheel.position.set(0, PULLEY_Y, 0);
    const rimGeo = new THREE.CylinderGeometry(PULLEY_RADIUS, PULLEY_RADIUS, 0.14, 32);
    rimGeo.rotateX(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, pulleyMat);
    this.pulleyWheel.add(rim);

    const spokeGeo = new THREE.BoxGeometry(PULLEY_RADIUS * 1.65, 0.055, 0.16);
    const spoke1 = new THREE.Mesh(spokeGeo, bracketMat);
    const spoke2 = new THREE.Mesh(spokeGeo, bracketMat);
    spoke2.rotation.z = Math.PI / 2;
    this.pulleyWheel.add(spoke1, spoke2);
    scene.add(this.pulleyWheel);
    this.disposables.push(rimGeo, spokeGeo);

    // Intact vertical hoisting steel cable (unit length, scaled dynamically)
    const intactGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 12);
    const intact = new THREE.Mesh(intactGeo, cableMat);
    scene.add(intact);

    // Snapped cable visual for free-fall mode: short top stub + slack curved lower segment
    const topStubGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.55, 12);
    const brokenTop = new THREE.Mesh(topStubGeo, cableMat);
    brokenTop.position.set(0, PULLEY_Y - PULLEY_RADIUS - 0.28, 0);
    brokenTop.visible = false;
    scene.add(brokenTop);

    const slackCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.08, 0.22, 0.04),
      new THREE.Vector3(-0.07, 0.44, -0.03),
      new THREE.Vector3(0.04, 0.62, 0.02),
    ]);
    const brokenBottomGeo = new THREE.TubeGeometry(slackCurve, 20, 0.02, 8, false);
    const brokenBottom = new THREE.Mesh(brokenBottomGeo, cableMat);
    brokenBottom.visible = false;
    scene.add(brokenBottom);

    this.disposables.push(intactGeo, topStubGeo, brokenBottomGeo);
    return { intact, brokenTop, brokenBottom };
  }

  private buildElevatorCabin(maxAniso: number): {
    panHighlightRing: THREE.Mesh;
    springCoil: THREE.Mesh;
    springPointer: THREE.Mesh;
  } {
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.35,
      metalness: 0.65,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.42,
      metalness: 0.45,
    });
    const backWallMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.78,
      metalness: 0.05,
    });
    const scaleBodyMat = new THREE.MeshStandardMaterial({
      color: '#3b475a',
      roughness: 0.36,
      metalness: 0.48,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.16,
      metalness: 0.9,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a13e',
      roughness: 0.28,
      metalness: 0.82,
    });
    const redNeedleMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      roughness: 0.28,
      metalness: 0.18,
    });
    const greenMarkerMat = new THREE.MeshStandardMaterial({
      color: '#059669',
      roughness: 0.3,
      metalness: 0.2,
    });
    this.disposables.push(
      frameMat,
      floorMat,
      backWallMat,
      scaleBodyMat,
      chromeMat,
      brassMat,
      redNeedleMat,
      greenMarkerMat
    );

    // Cabin floor & ceiling
    const floorGeo = new THREE.BoxGeometry(2.38, 0.12, 1.82);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(0, 0.06, 0);
    floorMesh.castShadow = true;
    floorMesh.receiveShadow = true;
    this.cabinGroup.add(floorMesh);
    this.cabinHitMeshes.push(floorMesh);

    const ceilGeo = new THREE.BoxGeometry(2.38, 0.1, 1.82);
    const ceilMesh = new THREE.Mesh(ceilGeo, frameMat);
    ceilMesh.position.set(0, CABIN_HEIGHT - 0.05, 0);
    ceilMesh.castShadow = true;
    this.cabinGroup.add(ceilMesh);
    this.cabinHitMeshes.push(ceilMesh);

    // Roof cable hitch eye-bolt
    const hitchGeo = new THREE.TorusGeometry(0.08, 0.022, 12, 24);
    const hitch = new THREE.Mesh(hitchGeo, chromeMat);
    hitch.position.set(0, CABIN_HEIGHT + 0.05, 0);
    this.cabinGroup.add(hitch);

    // 4 slender cabin corner posts
    const postGeo = new THREE.BoxGeometry(0.075, CABIN_HEIGHT - 0.16, 0.075);
    for (const [px, pz] of [
      [-1.14, -0.86],
      [1.14, -0.86],
      [-1.14, 0.86],
      [1.14, 0.86],
    ] as [number, number][]) {
      const post = new THREE.Mesh(postGeo, frameMat);
      post.position.set(px, CABIN_HEIGHT / 2, pz);
      this.cabinGroup.add(post);
      this.cabinHitMeshes.push(post);
    }

    // Guide shoes hugging the left/right shaft rails
    const shoeGeo = new THREE.BoxGeometry(0.18, 0.2, 0.16);
    for (const sx of [-1.25, 1.25]) {
      for (const sy of [0.24, CABIN_HEIGHT - 0.24]) {
        const shoe = new THREE.Mesh(shoeGeo, frameMat);
        shoe.position.set(sx, sy, 0);
        this.cabinGroup.add(shoe);
      }
    }

    // Crisp light studio back wall for high visual contrast
    const backGeo = new THREE.BoxGeometry(2.26, CABIN_HEIGHT - 0.18, 0.04);
    const backWall = new THREE.Mesh(backGeo, backWallMat);
    backWall.position.set(0, CABIN_HEIGHT / 2, -0.88);
    backWall.receiveShadow = true;
    this.cabinGroup.add(backWall);
    this.cabinHitMeshes.push(backWall);

    this.disposables.push(floorGeo, ceilGeo, hitchGeo, postGeo, shoeGeo, backGeo);

    // --- Precision Dial Platform Scale (台秤) at x = -0.28 ---
    const scaleGroup = new THREE.Group();
    scaleGroup.position.set(-0.28, 0.12, 0.04);
    this.cabinGroup.add(scaleGroup);

    const scaleBaseGeo = new THREE.BoxGeometry(1.16, 0.62, 0.88);
    const scaleBase = new THREE.Mesh(scaleBaseGeo, scaleBodyMat);
    scaleBase.position.set(0, 0.31, 0);
    scaleBase.castShadow = true;
    scaleBase.receiveShadow = true;
    scaleGroup.add(scaleBase);

    // Large 2K Circular Dial Housing facing +Z (radius = 0.365)
    const bezelGeo = new THREE.CylinderGeometry(0.4, 0.42, 0.09, 40);
    bezelGeo.rotateX(Math.PI / 2);
    const bezel = new THREE.Mesh(bezelGeo, chromeMat);
    bezel.position.set(0, 0.31, 0.44);
    scaleGroup.add(bezel);

    const dialTex = createScaleDialTexture(maxAniso);
    const dialMat = new THREE.MeshStandardMaterial({
      map: dialTex,
      roughness: 0.35,
      metalness: 0.04,
    });
    const dialGeo = new THREE.CircleGeometry(0.365, 48);
    const dialFace = new THREE.Mesh(dialGeo, dialMat);
    dialFace.position.set(0, 0.31, 0.488);
    scaleGroup.add(dialFace);

    // True weight (mg) reference triangle on dial rim
    this.dialMgMarkerPivot.position.set(0, 0.31, 0.494);
    const markerGeo = new THREE.ConeGeometry(0.026, 0.055, 3);
    markerGeo.rotateZ(Math.PI);
    const markerMesh = new THREE.Mesh(markerGeo, greenMarkerMat);
    markerMesh.position.set(0, 0.345, 0);
    this.dialMgMarkerPivot.add(markerMesh);
    scaleGroup.add(this.dialMgMarkerPivot);

    // Rotating Red Dial Needle
    this.dialNeedlePivot.position.set(0, 0.31, 0.498);
    const needleGeo = new THREE.BoxGeometry(0.018, 0.3, 0.012);
    needleGeo.translate(0, 0.11, 0);
    const needleMesh = new THREE.Mesh(needleGeo, redNeedleMat);
    const capGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.022, 20);
    capGeo.rotateX(Math.PI / 2);
    const capMesh = new THREE.Mesh(capGeo, brassMat);
    this.dialNeedlePivot.add(needleMesh, capMesh);
    scaleGroup.add(this.dialNeedlePivot);

    // Telescoping Weighing Pan
    this.panGroup.position.set(0, 0.72, 0);
    const shaftGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.22, 16);
    for (const sx of [-0.32, 0.32]) {
      const shaft = new THREE.Mesh(shaftGeo, chromeMat);
      shaft.position.set(sx, -0.1, 0);
      this.panGroup.add(shaft);
    }
    const panPlateGeo = new THREE.BoxGeometry(1.06, 0.055, 0.78);
    const panPlate = new THREE.Mesh(panPlateGeo, chromeMat);
    panPlate.castShadow = true;
    panPlate.receiveShadow = true;
    this.panGroup.add(panPlate);

    // Highlight ring shown when dragging a spare weight onto the pan
    const ringGeo = new THREE.RingGeometry(0.36, 0.43, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#0284c7',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const panHighlightRing = new THREE.Mesh(ringGeo, ringMat);
    panHighlightRing.position.set(0, 0.035, 0);
    panHighlightRing.visible = false;
    this.panGroup.add(panHighlightRing);

    this.panWeightsGroup.position.set(0, 0.028, 0);
    this.panGroup.add(this.panWeightsGroup);
    scaleGroup.add(this.panGroup);

    this.disposables.push(
      scaleBaseGeo,
      bezelGeo,
      dialTex,
      dialMat,
      dialGeo,
      markerGeo,
      needleGeo,
      capGeo,
      shaftGeo,
      panPlateGeo,
      ringGeo,
      ringMat
    );

    // --- Side Weight Tray at x = +0.76 ---
    const trayGeo = new THREE.BoxGeometry(0.64, 0.05, 0.66);
    const trayMesh = new THREE.Mesh(trayGeo, frameMat);
    trayMesh.position.set(0.76, 0.145, 0.12);
    trayMesh.receiveShadow = true;
    this.cabinGroup.add(trayMesh);
    this.trayWeightsGroup.position.set(0.76, 0.17, 0.12);
    this.cabinGroup.add(this.trayWeightsGroup);
    this.disposables.push(trayGeo);

    // --- Companion Hanging Spring Dynamometer at x = +0.78 ---
    const springGroup = new THREE.Group();
    springGroup.position.set(0.78, 0, -0.14);
    this.cabinGroup.add(springGroup);

    // Ceiling mount bracket
    const mountGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.14, 16);
    const mountMesh = new THREE.Mesh(mountGeo, chromeMat);
    mountMesh.position.set(0, 2.38, 0);
    springGroup.add(mountMesh);

    // 2K Spring Scale Backplate (1:1 aspect ratio)
    const spW = 0.24;
    const spH = 0.92;
    const spTex = createSpringScaleTexture(spW, spH, maxAniso);
    const spMat = new THREE.MeshStandardMaterial({
      map: spTex,
      roughness: 0.42,
      metalness: 0.05,
    });
    const spPlateGeo = new THREE.BoxGeometry(spW, spH, 0.024);
    const spPlate = new THREE.Mesh(spPlateGeo, spMat);
    spPlate.position.set(0.16, 1.84, -0.05);
    springGroup.add(spPlate);

    // Helical coil spring (unit natural height = springNaturalLen, scaled along Y)
    const coilGeo = buildHelixGeometry(0.055, 9, this.springNaturalLen, 0.011);
    const coilMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.25,
      metalness: 0.85,
    });
    const springCoil = new THREE.Mesh(coilGeo, coilMat);
    springCoil.position.set(0, this.springTopLocalY, 0);
    springGroup.add(springCoil);

    // Horizontal red indicator pointer bar aligned with spring scale
    const ptrGeo = new THREE.BoxGeometry(0.18, 0.016, 0.02);
    const springPointer = new THREE.Mesh(ptrGeo, redNeedleMat);
    springPointer.position.set(0.08, this.springTopLocalY - this.springNaturalLen, 0.01);
    springGroup.add(springPointer);

    // Brass hanging bob (0.5 kg)
    const bobHookGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.09, 10);
    const bobHook = new THREE.Mesh(bobHookGeo, chromeMat);
    bobHook.position.set(0, -0.045, 0);
    const bobCylGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.19, 24);
    const bobCyl = new THREE.Mesh(bobCylGeo, brassMat);
    bobCyl.position.set(0, -0.185, 0);
    bobCyl.castShadow = true;
    this.springBobGroup.add(bobHook, bobCyl);
    springGroup.add(this.springBobGroup);

    this.disposables.push(
      mountGeo,
      spTex,
      spMat,
      spPlateGeo,
      coilGeo,
      coilMat,
      ptrGeo,
      bobHookGeo,
      bobCylGeo
    );

    this.stage.scene.add(this.cabinGroup);
    return { panHighlightRing, springCoil, springPointer };
  }

  /**
   * Rebuilds stackable machined 1 kg weight blocks on the scale pan and spare tray.
   */
  private rebuildWeightBlocks(): void {
    const clearGroup = (g: THREE.Group) => {
      while (g.children.length > 0) {
        const child = g.children[0];
        g.remove(child);
      }
    };
    clearGroup(this.panWeightsGroup);
    clearGroup(this.trayWeightsGroup);
    this.panWeightHitMeshes.length = 0;
    this.trayWeightHitMeshes.length = 0;

    const blockMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.34,
      metalness: 0.68,
    });
    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: '#d4a13e',
      roughness: 0.28,
      metalness: 0.82,
    });
    const labelMat = new THREE.MeshStandardMaterial({
      map: this.weightLabelTex,
      roughness: 0.38,
      metalness: 0.18,
    });

    const fullCount = Math.floor(this.config.massKg);
    const frac = this.config.massKg - fullCount;
    const totalPanBlocks = fullCount + (frac >= 0.25 ? 1 : 0);

    const blockW = 0.4;
    const blockH = 0.145;
    const blockD = 0.42;

    const makeWeightBlock = (heightScale: number, tag: 'pan' | 'tray'): THREE.Group => {
      const h = blockH * heightScale;
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(blockW, h, blockD), blockMat);
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      body.userData.weightTag = tag;

      const cap = new THREE.Mesh(new THREE.BoxGeometry(blockW * 0.92, 0.014, blockD * 0.92), brassTrimMat);
      cap.position.y = h + 0.007;
      cap.userData.weightTag = tag;

      g.add(body, cap);

      if (heightScale >= 0.8) {
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.11), labelMat);
        face.position.set(0, h / 2, blockD / 2 + 0.002);
        face.userData.weightTag = tag;
        g.add(face);
      }

      if (tag === 'pan') {
        this.panWeightHitMeshes.push(body, cap);
      } else {
        this.trayWeightHitMeshes.push(body, cap);
      }
      return g;
    };

    // Place pan blocks in 2 balanced columns (up to 5 high each)
    for (let i = 0; i < totalPanBlocks; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const isLastPartial = i === totalPanBlocks - 1 && frac >= 0.25;
      const hScale = isLastPartial ? Math.max(0.45, frac) : 1;
      const blk = makeWeightBlock(hScale, 'pan');
      const xOffset = totalPanBlocks === 1 ? 0 : col === 0 ? -0.22 : 0.22;
      blk.position.set(xOffset, row * (blockH + 0.016), 0);
      this.panWeightsGroup.add(blk);
    }

    // Place up to 4 spare 1 kg blocks on the right cabin tray
    const spareCount = Math.min(4, Math.max(0, Math.round(MAX_MASS_KG - this.config.massKg)));
    for (let i = 0; i < spareCount; i++) {
      const blk = makeWeightBlock(1, 'tray');
      blk.position.set(0, i * (blockH + 0.016), 0);
      this.trayWeightsGroup.add(blk);
    }
  }

  public updateConfig(nextConfig: OverweightConfig): void {
    const scenarioChanged = nextConfig.scenario !== this.config.scenario;
    const massChanged = Math.abs(nextConfig.massKg - this.config.massKg) > 1e-4;
    this.config = { ...nextConfig };

    if (massChanged) {
      this.rebuildWeightBlocks();
    }
    if (scenarioChanged) {
      this.simTime = 0;
      this.playing = nextConfig.scenario !== 'manual';
    }
    const state = evaluateOverweightState(this.config, this.simTime);
    this.emitTelemetry(state, true);
  }

  public setCameraPreset(presetId: OverweightCameraPresetId): void {
    this.activePreset = presetId;
    if (presetId === 'cabin') {
      // Sync camera target height to current cabin position
      this.prevCabinYForCamera = this.currentCabinY;
    }
    this.cameraRig.goToPreset(presetId);
  }

  public togglePlay(): void {
    const dur = getScenarioDuration(this.config.scenario);
    if (!this.playing && this.simTime >= dur - 0.001) {
      this.simTime = 0;
    }
    this.playing = !this.playing;
    const state = evaluateOverweightState(this.config, this.simTime);
    this.emitTelemetry(state, true);
  }

  public seek(t: number): void {
    const dur = getScenarioDuration(this.config.scenario);
    this.simTime = Math.max(0, Math.min(dur, t));
    this.playing = false;
    const state = evaluateOverweightState(this.config, this.simTime);
    this.emitTelemetry(state, true);
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
    const state = evaluateOverweightState(this.config, this.simTime);
    this.emitTelemetry(state, true);
  }

  public restart(): void {
    this.simTime = 0;
    this.playing = this.config.scenario !== 'manual';
    const state = evaluateOverweightState(this.config, 0);
    this.displayFn = state.Fn;
    this.displayFnVel = 0;
    this.displaySpringT = state.springTensionN;
    this.displaySpringVel = 0;
    this.emitTelemetry(state, true);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInCanvas = true;
    this.pointerDownClient = { x: e.clientX, y: e.clientY };

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    // 1. Check spare tray weight blocks (click or drag to pan)
    const trayHits = this.raycaster.intersectObjects(this.trayWeightHitMeshes, false);
    if (trayHits.length > 0) {
      this.dragMode = 'weight-add';
      this.cameraRig.setEnabled(false);
      this.panHighlightRing.visible = true;
      this.spawnDragGhost(trayHits[0].point);
      return;
    }

    // 2. Check scale pan weight blocks (click or drag off pan)
    const panHits = this.raycaster.intersectObjects(this.panWeightHitMeshes, false);
    if (panHits.length > 0 && this.config.massKg > MIN_MASS_KG) {
      this.dragMode = 'weight-remove';
      this.cameraRig.setEnabled(false);
      this.spawnDragGhost(panHits[0].point);
      return;
    }

    // 3. Check elevator cabin for direct vertical dragging
    const cabinHits = this.raycaster.intersectObjects(this.cabinHitMeshes, false);
    if (cabinHits.length > 0) {
      this.dragMode = 'cabin';
      this.cameraRig.setEnabled(false);
      this.dragPlane.setFromNormalAndCoplanarPoint(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, this.currentCabinY, 0)
      );
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHit)) {
        this.dragCabinOffsetY = this.currentCabinY - this.dragHit.y;
        this.dragTargetCabinY = this.currentCabinY;
        this.dragPrevY = this.currentCabinY;
        this.dragVelY = 0;
        this.dragAccY = 0;
      }
      this.stage.renderer.domElement.style.cursor = 'ns-resize';
    }
  };

  private spawnDragGhost(pos: THREE.Vector3): void {
    this.removeDragGhost();
    const geo = new THREE.BoxGeometry(0.4, 0.145, 0.42);
    const mat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      roughness: 0.3,
      metalness: 0.4,
      transparent: true,
      opacity: 0.72,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    this.stage.scene.add(mesh);
    this.dragGhostMesh = mesh;
  }

  private removeDragGhost(): void {
    if (!this.dragGhostMesh) return;
    this.stage.scene.remove(this.dragGhostMesh);
    this.dragGhostMesh.geometry.dispose();
    (this.dragGhostMesh.material as THREE.Material).dispose();
    this.dragGhostMesh = null;
  }

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (this.dragMode === 'none') {
      // Hover cursor hint
      this.updatePointerNdc(e);
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      const overWeight =
        this.raycaster.intersectObjects(this.trayWeightHitMeshes, false).length > 0 ||
        this.raycaster.intersectObjects(this.panWeightHitMeshes, false).length > 0;
      if (overWeight) {
        this.stage.renderer.domElement.style.cursor = 'pointer';
        return;
      }
      const overCabin = this.raycaster.intersectObjects(this.cabinHitMeshes, false).length > 0;
      this.stage.renderer.domElement.style.cursor = overCabin ? 'grab' : '';
      return;
    }

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    this.dragPlane.setFromNormalAndCoplanarPoint(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, this.currentCabinY, 0)
    );

    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHit)) {
      if (this.dragMode === 'cabin') {
        this.dragTargetCabinY = Math.max(
          CABIN_Y_MIN,
          Math.min(CABIN_Y_MAX, this.dragHit.y + this.dragCabinOffsetY)
        );
      } else if (this.dragGhostMesh) {
        this.dragGhostMesh.position.set(this.dragHit.x, this.dragHit.y, 0.25);
      }
    }
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    const wasDownInCanvas = this.pointerDownInCanvas;
    this.pointerDownInCanvas = false;

    if (this.dragMode === 'none') return;

    const dx = e.clientX - this.pointerDownClient.x;
    const dy = e.clientY - this.pointerDownClient.y;
    const isClick = wasDownInCanvas && Math.hypot(dx, dy) < 8;

    if (this.dragMode === 'weight-add') {
      // Either a quick click on spare weight OR dropped near the left/center scale pan
      const droppedOnPan = this.dragGhostMesh ? this.dragGhostMesh.position.x < 0.35 : false;
      if ((isClick || droppedOnPan) && this.config.massKg < MAX_MASS_KG) {
        const nextMass = Math.min(MAX_MASS_KG, Math.round((this.config.massKg + 1) * 2) / 2);
        this.config.massKg = nextMass;
        this.rebuildWeightBlocks();
        this.callbacks.onMassChange(nextMass);
      }
    } else if (this.dragMode === 'weight-remove') {
      const droppedOffPan = this.dragGhostMesh ? this.dragGhostMesh.position.x > 0.25 : false;
      if ((isClick || droppedOffPan) && this.config.massKg > MIN_MASS_KG) {
        const nextMass = Math.max(MIN_MASS_KG, Math.round((this.config.massKg - 1) * 2) / 2);
        this.config.massKg = nextMass;
        this.rebuildWeightBlocks();
        this.callbacks.onMassChange(nextMass);
      }
    }

    this.panHighlightRing.visible = false;
    this.removeDragGhost();
    this.dragMode = 'none';
    this.dragVelY = 0;
    this.dragAccY = 0;
    this.cameraRig.setEnabled(true);
    this.stage.renderer.domElement.style.cursor = '';
  };

  private readonly handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private applyStateToScene(
    state: ReturnType<typeof evaluateOverweightState>,
    dt: number
  ): void {
    // 1. Cabin vertical position & pulley rotation
    this.currentCabinY = CABIN_Y_MIN + state.normalizedY * (CABIN_Y_MAX - CABIN_Y_MIN);
    this.cabinGroup.position.y = this.currentCabinY;
    this.pulleyWheel.rotation.z = -(this.currentCabinY - CABIN_Y_MIN) / PULLEY_RADIUS;

    // Track cabin smoothly in 'cabin' close-up preset
    if (this.activePreset === 'cabin' && this.dragMode !== 'cabin') {
      const deltaY = this.currentCabinY - this.prevCabinYForCamera;
      if (Math.abs(deltaY) > 1e-5) {
        this.stage.camera.position.y += deltaY;
        this.cameraRig.controls.target.y += deltaY;
      }
    }
    this.prevCabinYForCamera = this.currentCabinY;

    // 2. Hoisting cable (intact vs snapped in free-fall)
    const roofHitchY = this.currentCabinY + CABIN_HEIGHT + 0.08;
    const pulleyBottomY = PULLEY_Y - PULLEY_RADIUS;
    if (state.cableSnapped) {
      this.intactCable.visible = false;
      this.brokenCableTop.visible = true;
      this.brokenCableBottom.visible = true;
      this.brokenCableBottom.position.set(0, roofHitchY, 0);
    } else {
      this.intactCable.visible = true;
      this.brokenCableTop.visible = false;
      this.brokenCableBottom.visible = false;
      const cableLen = Math.max(0.05, pulleyBottomY - roofHitchY);
      this.intactCable.scale.set(1, cableLen, 1);
      this.intactCable.position.set(0, roofHitchY + cableLen / 2, 0);
    }

    // 3. Smooth spring-damper response for dial needle & weighing pan
    if (dt > 0) {
      const k = 190;
      const c = 22;
      const accFn = k * (state.Fn - this.displayFn) - c * this.displayFnVel;
      this.displayFnVel += accFn * dt;
      this.displayFn = Math.max(0, Math.min(DIAL_MAX_N, this.displayFn + this.displayFnVel * dt));

      const accSp = k * (state.springTensionN - this.displaySpringT) - c * this.displaySpringVel;
      this.displaySpringVel += accSp * dt;
      this.displaySpringT = Math.max(
        0,
        Math.min(SPRING_MAX_N, this.displaySpringT + this.displaySpringVel * dt)
      );
    } else {
      this.displayFn = state.Fn;
      this.displaySpringT = state.springTensionN;
    }

    // Dial needle angle: 0 N -> -135 deg, 160 N -> +135 deg (clockwise => negative rotation.z)
    const fnDeg = -135 + (Math.min(this.displayFn, DIAL_MAX_N) / DIAL_MAX_N) * 270;
    this.dialNeedlePivot.rotation.z = -(fnDeg * Math.PI) / 180;

    // True weight mg reference marker on rim
    const mgDeg = -135 + (Math.min(state.mg, DIAL_MAX_N) / DIAL_MAX_N) * 270;
    this.dialMgMarkerPivot.rotation.z = -(mgDeg * Math.PI) / 180;

    // Pan vertical compression
    const compression = (this.displayFn / DIAL_MAX_N) * 0.058;
    this.panGroup.position.y = 0.72 - compression;

    // 4. Companion spring dynamometer stretch
    const stretch = (this.displaySpringT / SPRING_MAX_N) * this.springMaxStretch;
    const totalSpringLen = this.springNaturalLen + stretch;
    this.springCoilMesh.scale.set(1, totalSpringLen / this.springNaturalLen, 1);
    const bobTopY = this.springTopLocalY - totalSpringLen;
    this.springBobGroup.position.set(0, bobTopY, 0);
    this.springPointer.position.y = bobTopY;

    // 5. 3D Force & Motion Arrows
    const showVec = this.config.showVectors;
    const blockWorldCenter = new THREE.Vector3(
      -0.28,
      this.currentCabinY + 0.12 + this.panGroup.position.y + 0.34,
      0.04
    );

    const forceScale = 0.0145; // 100 N -> 1.45 world units
    const mgLen = Math.min(1.65, Math.max(0.28, state.mg * forceScale));
    const fnLen = state.Fn <= 0.05 ? 0 : Math.min(1.85, Math.max(0.22, state.Fn * forceScale));

    if (state.stateLabel === '超重') {
      this.fnArrow.setColor('#e11d48');
    } else if (state.stateLabel === '失重') {
      this.fnArrow.setColor('#2563eb');
    } else {
      this.fnArrow.setColor('#059669');
    }

    const mgOrigin = blockWorldCenter.clone().add(new THREE.Vector3(-0.14, 0, 0.32));
    const fnOrigin = blockWorldCenter.clone().add(new THREE.Vector3(0.14, -0.18, 0.32));

    const showMg = showVec && this.mgArrow.setVertical(mgOrigin, -mgLen, this.tipMg);
    const showFn = showVec && this.fnArrow.setVertical(fnOrigin, fnLen, this.tipFn);

    // Exterior velocity (left) & acceleration (right) arrows beside the cabin
    const cabinMidY = this.currentCabinY + CABIN_HEIGHT * 0.52;
    const vOrigin = new THREE.Vector3(-1.82, cabinMidY, 0.15);
    const aOrigin = new THREE.Vector3(1.88, cabinMidY, 0.15);

    const vLen = Math.max(-1.45, Math.min(1.45, state.vy * 0.16));
    const aLen = Math.max(-1.45, Math.min(1.45, state.ay * 0.18));
    this.aArrow.setColor(state.ay >= 0 ? '#e11d48' : '#2563eb');

    const showV = showVec && this.vArrow.setVertical(vOrigin, vLen, this.tipV);
    const showA = showVec && this.aArrow.setVertical(aOrigin, aLen, this.tipA);

    if (!showVec) {
      this.mgArrow.group.visible = false;
      this.fnArrow.group.visible = false;
      this.vArrow.group.visible = false;
      this.aArrow.group.visible = false;
    }

    // Project 2D DOM badges at 60fps
    this.tipSpring.set(0.78, this.currentCabinY + bobTopY - 0.34, 0.05);

    const hiddenPt = { x: 0, y: 0, visible: false };
    this.callbacks.onLabels({
      mg: showMg
        ? projectWorldToScreen(this.tipMg, this.stage.camera, this.container)
        : hiddenPt,
      fn: showFn
        ? projectWorldToScreen(this.tipFn, this.stage.camera, this.container)
        : hiddenPt,
      v: showV
        ? projectWorldToScreen(this.tipV, this.stage.camera, this.container)
        : hiddenPt,
      a: showA
        ? projectWorldToScreen(this.tipA, this.stage.camera, this.container)
        : hiddenPt,
      springT:
        this.activePreset === 'cabin'
          ? projectWorldToScreen(this.tipSpring, this.stage.camera, this.container)
          : hiddenPt,
    });
  }

  private emitTelemetry(
    state: ReturnType<typeof evaluateOverweightState>,
    force = false
  ): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryEmitMs < 50) return;
    this.lastTelemetryEmitMs = now;
    this.callbacks.onTelemetry({
      ...state,
      playing: this.playing,
      speed: this.speed,
      isDraggingCabin: this.dragMode === 'cabin',
      isDraggingWeight: this.dragMode === 'weight-add' || this.dragMode === 'weight-remove',
    });
  }

  private readonly animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    let state: ReturnType<typeof evaluateOverweightState>;

    if (this.dragMode === 'cabin') {
      // Smoothly move cabin toward pointer and derive real-time vertical acceleration
      const nextY = THREE.MathUtils.lerp(this.currentCabinY, this.dragTargetCabinY, 1 - Math.exp(-18 * dt));
      const rawVel = ((nextY - this.dragPrevY) / dt) * 4.2; // scale world units/s -> m/s feel
      const smoothVel = THREE.MathUtils.lerp(this.dragVelY, rawVel, 1 - Math.exp(-14 * dt));
      const rawAcc = (smoothVel - this.dragVelY) / dt;
      this.dragVelY = smoothVel;
      this.dragAccY = THREE.MathUtils.clamp(
        THREE.MathUtils.lerp(this.dragAccY, rawAcc * 0.55, 1 - Math.exp(-10 * dt)),
        MIN_MANUAL_A,
        MAX_MANUAL_A
      );
      this.dragPrevY = nextY;

      const normY = (nextY - CABIN_Y_MIN) / (CABIN_Y_MAX - CABIN_Y_MIN);
      state = evaluateOverweightState(this.config, this.simTime, {
        ay: this.dragAccY,
        vy: this.dragVelY,
        normalizedY: normY,
        phaseLabel: '手动拖拽轿厢',
      });
    } else {
      const dur = getScenarioDuration(this.config.scenario);
      if (this.playing) {
        this.simTime += dt * this.speed;
        if (this.simTime >= dur) {
          if (this.config.scenario === 'manual') {
            this.simTime = this.simTime % dur;
          } else {
            this.simTime = dur;
            this.playing = false;
          }
        }
      }
      state = evaluateOverweightState(this.config, this.simTime);
    }

    this.applyStateToScene(state, dt);
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitTelemetry(state);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.stage.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);

    this.removeDragGhost();
    this.mgArrow.dispose();
    this.fnArrow.dispose();
    this.vArrow.dispose();
    this.aArrow.dispose();
    this.disposables.forEach((d) => d.dispose());

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}

export { GRAVITY_G, SPRING_BOB_MASS_KG };
