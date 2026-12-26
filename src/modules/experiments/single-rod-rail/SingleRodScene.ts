import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ProjectedPoint } from '../../../core/types';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { evaluateSingleRod, getSimulationDuration } from './physics';
import {
  createBadgeTexture,
  createDeckTexture,
  createNameplateTexture,
} from './textures';
import {
  SINGLE_ROD_CAMERA_PRESETS,
  SingleRodCameraPresetId,
  SingleRodConfig,
  SingleRodSnapshot,
} from './types';

const DECK_WIDTH = 14.4;
const DECK_DEPTH = 4.8;
const DECK_TOP_Y = 0.54;
const RAIL_Y = DECK_TOP_Y + 0.16;
const ROD_Y = RAIL_Y + 0.12;
const LEFT_ELEMENT_X = -5.45;
const RAIL_START_X = LEFT_ELEMENT_X;
const RAIL_END_X = 6.45;
const ROD_START_X = -3.4;
const MAX_ROD_TRAVEL = 9.15;
const METER_TO_Z = 2.8; // 1.0 m rail width = 2.8 world units
const CURRENT_BEAD_COUNT = 26;

export interface SingleRodLabelAnchors {
  rod: ProjectedPoint;
  element: ProjectedPoint;
  vel: ProjectedPoint;
  ampere: ProjectedPoint;
  extForce: ProjectedPoint;
  capPlus: ProjectedPoint;
  capMinus: ProjectedPoint;
}

export interface SingleRodSceneCallbacks {
  onSnapshot: (snapshot: SingleRodSnapshot) => void;
  onLabels: (anchors: SingleRodLabelAnchors) => void;
  onScrubTime: (t: number) => void;
  onTogglePlay: () => void;
  onPlaybackEnded: () => void;
}

interface VectorArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
}

export class SingleRodScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private cameraRig: CameraRig;

  private config: SingleRodConfig;
  private callbacks: SingleRodSceneCallbacks;

  private time = 0;
  private playing = false;
  private speed = 1;
  private worldPerMeter = 0.85;
  private currentPhase = 0;

  // Dynamic rail meshes
  private railTop!: THREE.Mesh;
  private railBot!: THREE.Mesh;
  private leftPostTop!: THREE.Mesh;
  private leftPostBot!: THREE.Mesh;
  private rightPostTop!: THREE.Mesh;
  private rightPostBot!: THREE.Mesh;
  private leftLeadTop!: THREE.Mesh;
  private leftLeadBot!: THREE.Mesh;

  // Left-end swappable circuit elements
  private resistorGroup!: THREE.Group;
  private resistorCoilMat!: THREE.MeshStandardMaterial;
  private capacitorGroup!: THREE.Group;
  private capPlusGlowMat!: THREE.MeshStandardMaterial;
  private capMinusGlowMat!: THREE.MeshStandardMaterial;
  private capDielectricMat!: THREE.MeshPhysicalMaterial;
  private switchGroup!: THREE.Group;
  private switchBladePivot!: THREE.Group;

  // Copper conducting rod assembly
  private rodGroup!: THREE.Group;
  private rodShaft!: THREE.Mesh;
  private rodCapTop!: THREE.Mesh;
  private rodCapBot!: THREE.Mesh;
  private rodShoeTop!: THREE.Mesh;
  private rodShoeBot!: THREE.Mesh;
  private rodHit!: THREE.Mesh;

  // Magnetic field arrows & animated current beads
  private fieldGroup!: THREE.Group;
  private currentBeads: THREE.Mesh[] = [];
  private currentBeadMat!: THREE.MeshStandardMaterial;

  // 3D Force & Velocity Vectors
  private vectorsGroup!: THREE.Group;
  private vecVel!: VectorArrow;
  private vecAmpere!: VectorArrow;
  private vecExtF!: VectorArrow;

  // Label anchors
  private anchorRod = new THREE.Vector3();
  private anchorElement = new THREE.Vector3();
  private anchorVel = new THREE.Vector3();
  private anchorAmpere = new THREE.Vector3();
  private anchorExtF = new THREE.Vector3();
  private anchorCapPlus = new THREE.Vector3();
  private anchorCapMinus = new THREE.Vector3();

  // Direct 3D interaction (click rod to play/pause, drag rod to scrub time)
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ROD_Y);
  private pointerDownOnCanvas = false;
  private pointerDownHitRod = false;
  private draggingRod = false;
  private downClientX = 0;
  private downClientY = 0;

  private rafId = 0;
  private lastNow = 0;
  private lastEmitNow = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: SingleRodConfig,
    callbacks: SingleRodSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, { shadowExtent: 11 });
    this.renderer = this.stage.renderer;
    this.scene = this.stage.scene;
    this.camera = this.stage.camera;

    this.cameraRig = new CameraRig(
      this.camera,
      this.renderer.domElement,
      SINGLE_ROD_CAMERA_PRESETS,
      'iso',
      { minDistance: 4.2, maxDistance: 36, minHorizontalHalfSpan: 8.2 }
    );

    this.buildBaseAndRails();
    this.buildLeftElements();
    this.buildRod();
    this.buildFieldArrows();
    this.buildCurrentBeads();
    this.buildVectorArrows();

    this.syncGeometryToConfig();
    this.applyStateAtTime(0, true);

    this.renderer.domElement.style.touchAction = 'none';
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);

    this.lastNow = performance.now();
    this.animate(this.lastNow);
  }

  private buildBaseAndRails(): void {
    const baseGroup = new THREE.Group();
    this.scene.add(baseGroup);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // 4 rubber isolation feet
    const footMat = new THREE.MeshStandardMaterial({
      color: '#1e242c',
      roughness: 0.85,
      metalness: 0.05,
    });
    const footGeo = new THREE.CylinderGeometry(0.3, 0.34, 0.16, 24);
    for (const [fx, fz] of [
      [-6.4, -1.9],
      [6.4, -1.9],
      [-6.4, 1.9],
      [6.4, 1.9],
    ]) {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.08, fz);
      foot.castShadow = true;
      foot.receiveShadow = true;
      baseGroup.add(foot);
    }

    // Dark anodized chassis frame
    const chassis = new THREE.Mesh(
      new RoundedBoxGeometry(DECK_WIDTH + 0.24, 0.2, DECK_DEPTH + 0.24, 4, 0.08),
      new THREE.MeshStandardMaterial({
        color: '#2b323d',
        roughness: 0.5,
        metalness: 0.38,
      })
    );
    chassis.position.set(0, 0.24, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    baseGroup.add(chassis);

    // Calibrated 4K top deck (1:1 aspect ratio with DECK_WIDTH / DECK_DEPTH)
    const deckTex = createDeckTexture(DECK_WIDTH, DECK_DEPTH, maxAniso);
    const deckSideMat = new THREE.MeshStandardMaterial({
      color: '#dfe4ec',
      roughness: 0.48,
      metalness: 0.06,
    });
    const deckTopMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.52,
      metalness: 0.03,
    });
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(DECK_WIDTH, 0.24, DECK_DEPTH),
      [deckSideMat, deckSideMat, deckTopMat, deckSideMat, deckSideMat, deckSideMat]
    );
    deck.position.set(0, 0.42, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    baseGroup.add(deck);

    // Engraved metallic front nameplate (exact 1:1 aspect ratio 3.2 x 0.50, title only)
    const plateW = 3.2;
    const plateH = 0.5;
    const plateTex = createNameplateTexture('单棒电磁导轨实验台', plateW, plateH, maxAniso);
    const plateSideMat = new THREE.MeshStandardMaterial({
      color: '#262d37',
      roughness: 0.42,
      metalness: 0.5,
    });
    const plateFaceMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.35,
      metalness: 0.45,
    });
    const nameplate = new THREE.Mesh(new THREE.BoxGeometry(plateW, plateH, 0.14), [
      plateSideMat,
      plateSideMat,
      plateSideMat,
      plateSideMat,
      plateFaceMat,
      plateSideMat,
    ]);
    nameplate.position.set(0, 0.34, DECK_DEPTH / 2 + 0.12);
    nameplate.castShadow = true;
    baseGroup.add(nameplate);

    // Polished brushed chrome rails
    const railMat = new THREE.MeshStandardMaterial({
      color: '#dce3ec',
      metalness: 0.88,
      roughness: 0.18,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c99f40',
      metalness: 0.82,
      roughness: 0.24,
    });

    const railLen = RAIL_END_X - RAIL_START_X;
    const railGeo = new THREE.CylinderGeometry(0.065, 0.065, railLen, 20);
    railGeo.rotateZ(Math.PI / 2);

    this.railTop = new THREE.Mesh(railGeo, railMat);
    this.railBot = new THREE.Mesh(railGeo, railMat);
    const railMidX = (RAIL_START_X + RAIL_END_X) / 2;
    this.railTop.position.set(railMidX, RAIL_Y, 0);
    this.railBot.position.set(railMidX, RAIL_Y, 0);
    this.railTop.castShadow = true;
    this.railBot.castShadow = true;
    this.railTop.receiveShadow = true;
    this.railBot.receiveShadow = true;
    baseGroup.add(this.railTop, this.railBot);

    // End mounting posts
    const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.24, 18);
    this.leftPostTop = new THREE.Mesh(postGeo, brassMat);
    this.leftPostBot = new THREE.Mesh(postGeo, brassMat);
    this.rightPostTop = new THREE.Mesh(postGeo, brassMat);
    this.rightPostBot = new THREE.Mesh(postGeo, brassMat);
    for (const p of [
      this.leftPostTop,
      this.leftPostBot,
      this.rightPostTop,
      this.rightPostBot,
    ]) {
      p.castShadow = true;
      baseGroup.add(p);
    }

    // Left vertical copper busbar leads connecting rails to center circuit element
    const leadGeo = new THREE.CylinderGeometry(0.048, 0.048, 1, 16);
    leadGeo.rotateX(Math.PI / 2);
    this.leftLeadTop = new THREE.Mesh(leadGeo, brassMat);
    this.leftLeadBot = new THREE.Mesh(leadGeo, brassMat);
    this.leftLeadTop.castShadow = true;
    this.leftLeadBot.castShadow = true;
    baseGroup.add(this.leftLeadTop, this.leftLeadBot);
  }

  private buildLeftElements(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const brassMat = new THREE.MeshStandardMaterial({
      color: '#cfa446',
      metalness: 0.84,
      roughness: 0.22,
    });
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: '#e8e2d5',
      roughness: 0.55,
      metalness: 0.04,
    });

    // ---------------------------------------------------------
    // 1. 3D Resistor Coil Assembly (R)
    // ---------------------------------------------------------
    this.resistorGroup = new THREE.Group();
    this.resistorGroup.position.set(LEFT_ELEMENT_X, RAIL_Y + 0.12, 0);

    // Insulating stand pedestal
    const rStand = new THREE.Mesh(
      new RoundedBoxGeometry(0.68, 0.22, 1.48, 3, 0.04),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.25 })
    );
    rStand.position.y = -0.17;
    rStand.castShadow = true;
    this.resistorGroup.add(rStand);

    // Ceramic core cylinder along Z
    const coreGeo = new THREE.CylinderGeometry(0.18, 0.18, 1.24, 28);
    coreGeo.rotateX(Math.PI / 2);
    const core = new THREE.Mesh(coreGeo, ceramicMat);
    core.castShadow = true;
    this.resistorGroup.add(core);

    // Brass end collars
    const collarGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 24);
    collarGeo.rotateX(Math.PI / 2);
    const collarTop = new THREE.Mesh(collarGeo, brassMat);
    collarTop.position.z = -0.62;
    const collarBot = new THREE.Mesh(collarGeo, brassMat);
    collarBot.position.z = 0.62;
    this.resistorGroup.add(collarTop, collarBot);

    // Helical nichrome wire coil around ceramic core
    const helixPts: THREE.Vector3[] = [];
    const turns = 9;
    const totalSamples = 180;
    const coilLen = 1.06;
    const coilRad = 0.21;
    for (let i = 0; i <= totalSamples; i++) {
      const u = i / totalSamples;
      const angle = u * turns * Math.PI * 2;
      const z = -coilLen / 2 + u * coilLen;
      helixPts.push(new THREE.Vector3(Math.cos(angle) * coilRad, Math.sin(angle) * coilRad, z));
    }
    const helixCurve = new THREE.CatmullRomCurve3(helixPts);
    const coilGeo = new THREE.TubeGeometry(helixCurve, 220, 0.026, 10, false);
    this.resistorCoilMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      emissive: '#f97316',
      emissiveIntensity: 0.05,
      metalness: 0.72,
      roughness: 0.28,
    });
    const coilMesh = new THREE.Mesh(coilGeo, this.resistorCoilMat);
    coilMesh.castShadow = true;
    this.resistorGroup.add(coilMesh);

    // Top 'R' badge (exact 1:1 ratio 0.44 x 0.30)
    const rBadgeTex = createBadgeTexture('R', '#b45309', 0.44, 0.3, maxAniso);
    const rBadgeSide = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.4 });
    const rBadge = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.3), [
      rBadgeSide,
      rBadgeSide,
      new THREE.MeshStandardMaterial({ map: rBadgeTex, roughness: 0.32 }),
      rBadgeSide,
      rBadgeSide,
      rBadgeSide,
    ]);
    rBadge.position.set(0, 0.28, 0);
    this.resistorGroup.add(rBadge);

    this.scene.add(this.resistorGroup);

    // ---------------------------------------------------------
    // 2. 3D Parallel-Plate Capacitor Assembly (C)
    // ---------------------------------------------------------
    this.capacitorGroup = new THREE.Group();
    this.capacitorGroup.position.set(LEFT_ELEMENT_X, RAIL_Y + 0.14, 0);

    // Insulating sapphire-slate base
    const cBase = new THREE.Mesh(
      new RoundedBoxGeometry(1.05, 0.22, 1.38, 3, 0.04),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.52, metalness: 0.25 })
    );
    cBase.position.y = -0.19;
    cBase.castShadow = true;
    this.capacitorGroup.add(cBase);

    // Polished aluminum parallel plates (separated along Z: -z is + plate, +z is - plate)
    const plateMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.86,
      roughness: 0.2,
    });
    const plateGeo = new RoundedBoxGeometry(0.92, 0.86, 0.09, 3, 0.02);

    const platePlus = new THREE.Mesh(plateGeo, plateMat);
    platePlus.position.set(0, 0.28, -0.3);
    platePlus.castShadow = true;
    this.capacitorGroup.add(platePlus);

    const plateMinus = new THREE.Mesh(plateGeo, plateMat);
    plateMinus.position.set(0, 0.28, 0.3);
    plateMinus.castShadow = true;
    this.capacitorGroup.add(plateMinus);

    // Live glowing charge edge strips on + (-z) and - (+z) plates
    this.capPlusGlowMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      emissive: '#f43f5e',
      emissiveIntensity: 0.1,
      roughness: 0.25,
      metalness: 0.2,
    });
    this.capMinusGlowMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      emissive: '#38bdf8',
      emissiveIntensity: 0.1,
      roughness: 0.25,
      metalness: 0.2,
    });

    const stripGeo = new RoundedBoxGeometry(0.86, 0.78, 0.032, 2, 0.01);
    const plusStrip = new THREE.Mesh(stripGeo, this.capPlusGlowMat);
    plusStrip.position.set(0, 0.28, -0.245);
    const minusStrip = new THREE.Mesh(stripGeo, this.capMinusGlowMat);
    minusStrip.position.set(0, 0.28, 0.245);
    this.capacitorGroup.add(plusStrip, minusStrip);

    // Translucent dielectric slab between plates
    this.capDielectricMat = new THREE.MeshPhysicalMaterial({
      color: '#7dd3fc',
      emissive: '#0284c7',
      emissiveIntensity: 0.04,
      transparent: true,
      opacity: 0.28,
      roughness: 0.12,
      metalness: 0.05,
    });
    const dielectric = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.78, 0.42),
      this.capDielectricMat
    );
    dielectric.position.set(0, 0.28, 0);
    this.capacitorGroup.add(dielectric);

    // Brass terminal lugs connecting plates to rail leads
    const lugGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.26, 16);
    lugGeo.rotateX(Math.PI / 2);
    const lugPlus = new THREE.Mesh(lugGeo, brassMat);
    lugPlus.position.set(0, -0.02, -0.46);
    const lugMinus = new THREE.Mesh(lugGeo, brassMat);
    lugMinus.position.set(0, -0.02, 0.46);
    this.capacitorGroup.add(lugPlus, lugMinus);

    // Front 'C' badge mounted cleanly on pedestal front (exact 1:1 ratio 0.44 x 0.30)
    const cBadgeTex = createBadgeTexture('C', '#0369a1', 0.44, 0.3, maxAniso);
    const cBadgeSide = new THREE.MeshStandardMaterial({ color: '#075985', roughness: 0.4 });
    const cBadge = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.3), [
      cBadgeSide,
      cBadgeSide,
      new THREE.MeshStandardMaterial({ map: cBadgeTex, roughness: 0.32 }),
      cBadgeSide,
      cBadgeSide,
      cBadgeSide,
    ]);
    cBadge.position.set(0, 0.74, 0);
    this.capacitorGroup.add(cBadge);

    // ---------------------------------------------------------
    // 3. Knife Switch (S) for Capacitor Discharge Mode
    // ---------------------------------------------------------
    this.switchGroup = new THREE.Group();
    const swBase = new THREE.Mesh(
      new RoundedBoxGeometry(0.74, 0.12, 0.34, 2, 0.02),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 })
    );
    swBase.position.y = -0.08;
    this.switchGroup.add(swBase);

    const jawGeo = new THREE.BoxGeometry(0.1, 0.18, 0.1);
    const jawLeft = new THREE.Mesh(jawGeo, brassMat);
    jawLeft.position.set(-0.24, 0.04, 0);
    const jawRight = new THREE.Mesh(jawGeo, brassMat);
    jawRight.position.set(0.24, 0.04, 0);
    this.switchGroup.add(jawLeft, jawRight);

    this.switchBladePivot = new THREE.Group();
    this.switchBladePivot.position.set(-0.24, 0.06, 0);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.04, 0.06),
      brassMat
    );
    blade.position.x = 0.27;
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.18, 16),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 })
    );
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0.56, 0.02, 0);
    this.switchBladePivot.add(blade, handle);
    this.switchGroup.add(this.switchBladePivot);
    this.scene.add(this.switchGroup);

    this.scene.add(this.capacitorGroup);
  }

  private buildRod(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const copperMat = new THREE.MeshStandardMaterial({
      color: '#d48b5c',
      metalness: 0.8,
      roughness: 0.22,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: '#d4af37',
      metalness: 0.86,
      roughness: 0.2,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#be123c',
      metalness: 0.34,
      roughness: 0.3,
    });

    this.rodGroup = new THREE.Group();

    const shaftGeo = new THREE.CylinderGeometry(0.095, 0.095, 1, 24);
    shaftGeo.rotateX(Math.PI / 2);
    this.rodShaft = new THREE.Mesh(shaftGeo, copperMat);
    this.rodShaft.castShadow = true;
    this.rodShaft.receiveShadow = true;
    this.rodGroup.add(this.rodShaft);

    const capGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.24, 24);
    capGeo.rotateX(Math.PI / 2);
    this.rodCapTop = new THREE.Mesh(capGeo, accentMat);
    this.rodCapBot = new THREE.Mesh(capGeo, accentMat);
    this.rodCapTop.castShadow = true;
    this.rodCapBot.castShadow = true;
    this.rodGroup.add(this.rodCapTop, this.rodCapBot);

    const shoeGeo = new RoundedBoxGeometry(0.28, 0.16, 0.22, 2, 0.03);
    this.rodShoeTop = new THREE.Mesh(shoeGeo, shoeMat);
    this.rodShoeBot = new THREE.Mesh(shoeGeo, shoeMat);
    this.rodShoeTop.position.y = -0.06;
    this.rodShoeBot.position.y = -0.06;
    this.rodGroup.add(this.rodShoeTop, this.rodShoeBot);

    // Top 'ab' engraved collar badge (exact 1:1 aspect ratio 0.48 x 0.32)
    const tagTex = createBadgeTexture('ab', '#be123c', 0.48, 0.32, maxAniso);
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.32), [
      accentMat,
      accentMat,
      new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.32 }),
      accentMat,
      accentMat,
      accentMat,
    ]);
    plaque.position.y = 0.105;
    this.rodGroup.add(plaque);

    // Invisible hit box for direct clicking & dragging
    this.rodHit = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.72, 1),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.rodGroup.add(this.rodHit);

    this.rodGroup.position.y = ROD_Y;
    this.scene.add(this.rodGroup);
  }

  private buildFieldArrows(): void {
    this.fieldGroup = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: '#0284c7',
      transparent: true,
      opacity: 0.3,
    });
    const shaftGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.32, 10);
    const coneGeo = new THREE.ConeGeometry(0.074, 0.22, 12);
    coneGeo.rotateZ(Math.PI);

    const xs = [-3.0, -0.7, 1.6, 3.9, 5.8];
    const zs = [-1.2, 0.0, 1.2];
    for (const x of xs) {
      for (const z of zs) {
        const g = new THREE.Group();
        const shaft = new THREE.Mesh(shaftGeo, mat);
        shaft.position.y = 2.02;
        const head = new THREE.Mesh(coneGeo, mat);
        head.position.y = 1.26;
        g.add(shaft, head);
        g.position.set(x, 0, z);
        this.fieldGroup.add(g);
      }
    }
    this.scene.add(this.fieldGroup);
  }

  private buildCurrentBeads(): void {
    this.currentBeadMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 0.9,
      roughness: 0.22,
      metalness: 0.2,
      transparent: true,
      opacity: 0.9,
    });
    const geo = new THREE.SphereGeometry(0.082, 14, 14);
    for (let i = 0; i < CURRENT_BEAD_COUNT; i++) {
      const m = new THREE.Mesh(geo, this.currentBeadMat);
      this.scene.add(m);
      this.currentBeads.push(m);
    }
  }

  private createArrow(color: string): VectorArrow {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color });
    const shaftGeo = new THREE.CylinderGeometry(0.036, 0.036, 1, 12);
    shaftGeo.rotateZ(-Math.PI / 2);
    const headGeo = new THREE.ConeGeometry(0.11, 0.28, 14);
    headGeo.rotateZ(-Math.PI / 2);

    const shaft = new THREE.Mesh(shaftGeo, mat);
    const head = new THREE.Mesh(headGeo, mat);
    group.add(shaft, head);
    this.vectorsGroup.add(group);
    return { group, shaft, head };
  }

  private buildVectorArrows(): void {
    this.vectorsGroup = new THREE.Group();
    this.scene.add(this.vectorsGroup);
    this.vecVel = this.createArrow('#e11d48');
    this.vecAmpere = this.createArrow('#d97706');
    this.vecExtF = this.createArrow('#059669');
  }

  private positionArrow(
    arrow: VectorArrow,
    origin: THREE.Vector3,
    signedMag: number,
    scalePerUnit: number,
    anchorOut: THREE.Vector3,
    labelYOffset: number
  ): boolean {
    const absMag = Math.abs(signedMag);
    if (absMag < 0.04) {
      arrow.group.visible = false;
      return false;
    }
    arrow.group.visible = true;
    const dir = signedMag >= 0 ? 1 : -1;
    const totalLen = Math.min(2.15, 0.44 + absMag * scalePerUnit);
    const shaftLen = Math.max(0.18, totalLen - 0.28);

    arrow.group.position.copy(origin);
    arrow.shaft.scale.set(shaftLen, 1, 1);
    arrow.shaft.position.x = dir * (shaftLen / 2);
    arrow.head.position.x = dir * (shaftLen + 0.14);
    arrow.head.rotation.y = dir >= 0 ? 0 : Math.PI;

    anchorOut.set(
      origin.x + dir * (totalLen + 0.32),
      origin.y + labelYOffset,
      origin.z
    );
    return true;
  }

  private syncGeometryToConfig(): void {
    const halfZ = (this.config.railWidth * METER_TO_Z) / 2;

    this.railTop.position.z = -halfZ;
    this.railBot.position.z = halfZ;

    this.leftPostTop.position.set(RAIL_START_X, DECK_TOP_Y + 0.12, -halfZ);
    this.leftPostBot.position.set(RAIL_START_X, DECK_TOP_Y + 0.12, halfZ);
    this.rightPostTop.position.set(RAIL_END_X, DECK_TOP_Y + 0.12, -halfZ);
    this.rightPostBot.position.set(RAIL_END_X, DECK_TOP_Y + 0.12, halfZ);

    // Connect rails to left element terminals
    const isRes = this.config.mode === 'resistor';
    const elemHalfZ = isRes ? 0.62 : 0.44;
    const leadLen = Math.max(0.12, halfZ - elemHalfZ);
    const leadMidZ = (halfZ + elemHalfZ) * 0.5;
    this.leftLeadTop.scale.set(1, 1, leadLen);
    this.leftLeadTop.position.set(LEFT_ELEMENT_X, RAIL_Y, -leadMidZ);
    this.leftLeadBot.scale.set(1, 1, leadLen);
    this.leftLeadBot.position.set(LEFT_ELEMENT_X, RAIL_Y, leadMidZ);

    // Swap left element visibility
    this.resistorGroup.visible = isRes;
    this.capacitorGroup.visible = !isRes;
    this.switchGroup.visible = this.config.mode === 'capacitor-discharge';
    this.switchGroup.position.set(-4.45, RAIL_Y + 0.04, -halfZ);

    // Rod span
    const span = halfZ * 2;
    this.rodShaft.scale.set(1, 1, span + 0.56);
    this.rodCapTop.position.z = -(halfZ + 0.34);
    this.rodCapBot.position.z = halfZ + 0.34;
    this.rodShoeTop.position.z = -halfZ;
    this.rodShoeBot.position.z = halfZ;
    this.rodHit.scale.set(1, 1, span + 0.9);

    // Map physical displacement neatly onto available track length
    const duration = getSimulationDuration(this.config);
    const endSnap = evaluateSingleRod(this.config, duration);
    const maxPhysX = Math.max(1.5, endSnap.x);
    this.worldPerMeter = Math.min(1.2, MAX_ROD_TRAVEL / maxPhysX);

    this.fieldGroup.visible = this.config.showField;
    this.vectorsGroup.visible = this.config.showVectors;
  }

  private updateCurrentBeads(rodX: number, currentA: number, dt: number): void {
    const absI = Math.abs(currentA);
    if (absI < 0.03) {
      for (const b of this.currentBeads) b.visible = false;
      return;
    }

    const halfZ = (this.config.railWidth * METER_TO_Z) / 2;

    // Positive currentA = counter-clockwise viewed from above (+y):
    // Rod (+z -> -z) -> Top rail (-z, right -> left) -> Left element (-z -> +z) -> Bot rail (+z, left -> right)
    const pts: THREE.Vector3[] = [
      new THREE.Vector3(rodX, ROD_Y + 0.02, halfZ),
      new THREE.Vector3(rodX, ROD_Y + 0.02, -halfZ),
      new THREE.Vector3(LEFT_ELEMENT_X, RAIL_Y + 0.06, -halfZ),
      new THREE.Vector3(LEFT_ELEMENT_X, RAIL_Y + 0.06, halfZ),
    ];

    const segLens: number[] = [];
    let perimeter = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const len = a.distanceTo(b);
      segLens.push(len);
      perimeter += len;
    }
    if (perimeter < 0.01) return;

    const flowRate = THREE.MathUtils.clamp(currentA * 0.2, -1.6, 1.6);
    this.currentPhase = (this.currentPhase + flowRate * dt + 10) % 1;

    const alpha = THREE.MathUtils.clamp(absI / 0.8, 0.2, 0.96);
    this.currentBeadMat.opacity = alpha;
    const beadScale = THREE.MathUtils.clamp(0.66 + Math.min(absI, 6) * 0.08, 0.66, 1.12);

    for (let i = 0; i < this.currentBeads.length; i++) {
      const bead = this.currentBeads[i];
      bead.visible = true;
      bead.scale.setScalar(beadScale);

      const u = (this.currentPhase + i / this.currentBeads.length) % 1;
      let targetDist = u * perimeter;

      for (let s = 0; s < segLens.length; s++) {
        if (targetDist <= segLens[s] || s === segLens.length - 1) {
          const frac = segLens[s] > 1e-5 ? targetDist / segLens[s] : 0;
          const a = pts[s];
          const b = pts[(s + 1) % pts.length];
          bead.position.lerpVectors(a, b, frac);
          break;
        }
        targetDist -= segLens[s];
      }
    }
  }

  private applyStateAtTime(t: number, forceEmit = false): SingleRodSnapshot {
    const snap = evaluateSingleRod(this.config, t);
    const rodX = ROD_START_X + snap.x * this.worldPerMeter;
    this.rodGroup.position.x = rodX;

    const halfZ = (this.config.railWidth * METER_TO_Z) / 2;

    // Live resistor thermal glow & capacitor live charge glow
    if (this.config.mode === 'resistor') {
      const powerW = snap.currentA * snap.currentA * this.config.resistance;
      this.resistorCoilMat.emissiveIntensity = THREE.MathUtils.clamp(
        0.04 + powerW * 0.12,
        0.04,
        1.15
      );
    } else {
      const refV =
        this.config.mode === 'capacitor-discharge'
          ? Math.max(1, this.config.sourceVoltage)
          : Math.max(2, this.config.magneticB * this.config.railWidth * snap.vSteady);
      const chargeRatio = THREE.MathUtils.clamp(snap.capVoltageV / refV, 0, 1.2);
      this.capPlusGlowMat.emissiveIntensity = 0.08 + chargeRatio * 1.15;
      this.capMinusGlowMat.emissiveIntensity = 0.08 + chargeRatio * 1.15;
      this.capDielectricMat.opacity = 0.16 + chargeRatio * 0.28;
      this.capDielectricMat.emissiveIntensity = 0.02 + chargeRatio * 0.25;

      if (this.config.mode === 'capacitor-discharge') {
        // Knife switch closes immediately when t > 0 or playing
        const closed = this.playing || t > 0.002;
        this.switchBladePivot.rotation.z = closed ? 0 : 0.62;
      }
    }

    this.anchorRod.set(rodX, ROD_Y + 0.56, -halfZ - 0.36);
    this.anchorElement.set(
      LEFT_ELEMENT_X,
      this.config.mode === 'resistor' ? RAIL_Y + 0.92 : RAIL_Y + 1.34,
      0
    );
    this.anchorCapPlus.set(LEFT_ELEMENT_X, RAIL_Y + 0.78, -0.58);
    this.anchorCapMinus.set(LEFT_ELEMENT_X, RAIL_Y + 0.78, 0.58);

    // Update 3D vectors
    const showVec = this.config.showVectors;
    this.vectorsGroup.visible = showVec;

    let showVel = false;
    let showAmpere = false;
    let showExtF = false;

    if (showVec) {
      showVel = this.positionArrow(
        this.vecVel,
        new THREE.Vector3(rodX, ROD_Y + 0.44, -0.35),
        snap.v,
        0.34,
        this.anchorVel,
        0.18
      );
      showAmpere = this.positionArrow(
        this.vecAmpere,
        new THREE.Vector3(rodX, ROD_Y + 0.18, 0.45),
        snap.ampereN,
        0.36,
        this.anchorAmpere,
        0.04
      );
      showExtF = this.positionArrow(
        this.vecExtF,
        new THREE.Vector3(rodX, ROD_Y + 0.22, -0.45),
        snap.extForceN,
        0.36,
        this.anchorExtF,
        -0.16
      );
    }

    const hiddenPt: ProjectedPoint = { x: 0, y: 0, visible: false };
    const showCapPlates = this.config.mode !== 'resistor' && snap.capVoltageV > 0.08;

    this.callbacks.onLabels({
      rod: projectWorldToScreen(this.anchorRod, this.camera, this.container),
      element: projectWorldToScreen(this.anchorElement, this.camera, this.container),
      vel: showVel ? projectWorldToScreen(this.anchorVel, this.camera, this.container) : hiddenPt,
      ampere: showAmpere
        ? projectWorldToScreen(this.anchorAmpere, this.camera, this.container)
        : hiddenPt,
      extForce: showExtF
        ? projectWorldToScreen(this.anchorExtF, this.camera, this.container)
        : hiddenPt,
      capPlus: showCapPlates
        ? projectWorldToScreen(this.anchorCapPlus, this.camera, this.container)
        : hiddenPt,
      capMinus: showCapPlates
        ? projectWorldToScreen(this.anchorCapMinus, this.camera, this.container)
        : hiddenPt,
    });

    if (forceEmit) {
      this.callbacks.onSnapshot(snap);
    }
    return snap;
  }

  public updateConfig(next: SingleRodConfig): void {
    this.config = { ...next };
    this.syncGeometryToConfig();
    const duration = getSimulationDuration(this.config);
    if (this.time > duration) this.time = duration;
    this.applyStateAtTime(this.time, true);
  }

  public setPlayback(playing: boolean, speed: number): void {
    this.playing = playing;
    this.speed = speed;
  }

  public seekTime(t: number): void {
    const duration = getSimulationDuration(this.config);
    this.time = Math.max(0, Math.min(t, duration));
    this.applyStateAtTime(this.time, true);
  }

  public setCameraPreset(presetId: SingleRodCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private updatePointer(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private findTimeForRodX(worldX: number): number {
    const duration = getSimulationDuration(this.config);
    const targetMeters = Math.max(
      0,
      (worldX - ROD_START_X) / Math.max(this.worldPerMeter, 0.01)
    );

    // Binary search monotonic x(t)
    let lo = 0;
    let hi = duration;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) * 0.5;
      const snap = evaluateSingleRod(this.config, mid);
      if (snap.x < targetMeters) lo = mid;
      else hi = mid;
    }
    return Number(((lo + hi) * 0.5).toFixed(3));
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.downClientX = e.clientX;
    this.downClientY = e.clientY;
    this.draggingRod = false;

    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.rodHit, false);
    this.pointerDownHitRod = hits.length > 0;

    if (this.pointerDownHitRod) {
      this.cameraRig.setEnabled(false);
      this.renderer.domElement.style.cursor = 'grabbing';
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    if (this.pointerDownOnCanvas && this.pointerDownHitRod) {
      const dx = e.clientX - this.downClientX;
      const dy = e.clientY - this.downClientY;
      if (!this.draggingRod && Math.hypot(dx, dy) > 5) {
        this.draggingRod = true;
        this.renderer.domElement.style.cursor = 'ew-resize';
      }
      if (this.draggingRod) {
        const hitPt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
          const nextT = this.findTimeForRodX(hitPt.x);
          this.time = nextT;
          this.playing = false;
          this.applyStateAtTime(nextT, true);
          this.callbacks.onScrubTime(nextT);
        }
      }
      return;
    }

    const hits = this.raycaster.intersectObject(this.rodHit, false);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private handlePointerUp = (): void => {
    const wasCanvasClickOnRod =
      this.pointerDownOnCanvas && this.pointerDownHitRod && !this.draggingRod;

    if (this.pointerDownHitRod) {
      this.cameraRig.setEnabled(true);
      this.renderer.domElement.style.cursor = 'grab';
    }

    this.pointerDownOnCanvas = false;
    this.pointerDownHitRod = false;
    this.draggingRod = false;

    if (wasCanvasClickOnRod) {
      this.callbacks.onTogglePlay();
    }
  };

  private handleResize = (): void => {
    this.stage.resize();
  };

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;

    const duration = getSimulationDuration(this.config);

    if (this.playing) {
      this.time += dt * this.speed;
      if (this.time >= duration) {
        this.time = duration;
        this.playing = false;
        this.applyStateAtTime(this.time, true);
        this.callbacks.onPlaybackEnded();
      }
    }

    this.cameraRig.update(dt);

    const shouldEmit = now - this.lastEmitNow >= 40;
    const snap = this.applyStateAtTime(this.time, shouldEmit);
    if (shouldEmit) this.lastEmitNow = now;

    const rodX = ROD_START_X + snap.x * this.worldPerMeter;
    this.updateCurrentBeads(rodX, snap.currentA, dt * (this.playing ? Math.max(0.45, this.speed) : 0.35));

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
