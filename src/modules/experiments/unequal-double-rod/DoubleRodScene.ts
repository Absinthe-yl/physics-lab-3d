import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ProjectedPoint } from '../../../core/types';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { evaluateDoubleRod, getSimulationDuration } from './physics';
import {
  createDeckTexture,
  createNameplateTexture,
  createRodTagTexture,
} from './textures';
import {
  DOUBLE_ROD_CAMERA_PRESETS,
  DoubleRodCameraPresetId,
  DoubleRodConfig,
  DoubleRodSnapshot,
} from './types';

const DECK_WIDTH = 15.2;
const DECK_DEPTH = 5.4;
const DECK_TOP_Y = 0.54;
const RAIL_Y = DECK_TOP_Y + 0.16;
const ROD_Y = RAIL_Y + 0.12;
const STEP_X = -0.2;
const LEFT_RAIL_START_X = -7.0;
const RIGHT_RAIL_END_X = 7.0;
const ROD1_START_X = -5.35;
const ROD2_START_X = 0.72;
const MAX_LEFT_TRAVEL = 4.45;
const MAX_RIGHT_TRAVEL = 5.65;
const METER_TO_Z = 3.1; // 1.0 m rail width = 3.1 units
const CURRENT_BEAD_COUNT = 26;

export interface DoubleRodLabelAnchors {
  rod1: ProjectedPoint;
  rod2: ProjectedPoint;
  v1: ProjectedPoint;
  v2: ProjectedPoint;
  fa1: ProjectedPoint;
  fa2: ProjectedPoint;
  extF: ProjectedPoint;
  width1: ProjectedPoint;
  width2: ProjectedPoint;
}

export interface DoubleRodSceneCallbacks {
  onSnapshot: (snapshot: DoubleRodSnapshot) => void;
  onLabels: (anchors: DoubleRodLabelAnchors) => void;
  onScrubTime: (t: number) => void;
  onPlaybackEnded: () => void;
}

interface VectorArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
}

export class DoubleRodScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private cameraRig: CameraRig;

  private config: DoubleRodConfig;
  private callbacks: DoubleRodSceneCallbacks;

  private time = 0;
  private playing = false;
  private speed = 1;
  private worldPerMeter = 0.75;
  private currentPhase = 0;

  // Dynamic rail meshes
  private leftRailTop!: THREE.Mesh;
  private leftRailBot!: THREE.Mesh;
  private rightRailTop!: THREE.Mesh;
  private rightRailBot!: THREE.Mesh;
  private stepBridgeTop!: THREE.Mesh;
  private stepBridgeBot!: THREE.Mesh;
  private leftEndCapTop!: THREE.Mesh;
  private leftEndCapBot!: THREE.Mesh;
  private rightEndCapTop!: THREE.Mesh;
  private rightEndCapBot!: THREE.Mesh;

  // Rod 1 & Rod 2 assemblies
  private rod1Group!: THREE.Group;
  private rod1Shaft!: THREE.Mesh;
  private rod1CapTop!: THREE.Mesh;
  private rod1CapBot!: THREE.Mesh;
  private rod1ShoeTop!: THREE.Mesh;
  private rod1ShoeBot!: THREE.Mesh;
  private rod1Hit!: THREE.Mesh;

  private rod2Group!: THREE.Group;
  private rod2Shaft!: THREE.Mesh;
  private rod2CapTop!: THREE.Mesh;
  private rod2CapBot!: THREE.Mesh;
  private rod2ShoeTop!: THREE.Mesh;
  private rod2ShoeBot!: THREE.Mesh;
  private rod2Hit!: THREE.Mesh;

  // Magnetic field arrows & animated current beads
  private fieldGroup!: THREE.Group;
  private currentBeads: THREE.Mesh[] = [];
  private currentBeadMat!: THREE.MeshStandardMaterial;

  // 3D Force & Velocity Vectors
  private vectorsGroup!: THREE.Group;
  private vecV1!: VectorArrow;
  private vecV2!: VectorArrow;
  private vecFA1!: VectorArrow;
  private vecFA2!: VectorArrow;
  private vecExtF!: VectorArrow;

  // Label anchors
  private anchorRod1 = new THREE.Vector3();
  private anchorRod2 = new THREE.Vector3();
  private anchorV1 = new THREE.Vector3();
  private anchorV2 = new THREE.Vector3();
  private anchorFA1 = new THREE.Vector3();
  private anchorFA2 = new THREE.Vector3();
  private anchorExtF = new THREE.Vector3();
  private anchorWidth1 = new THREE.Vector3();
  private anchorWidth2 = new THREE.Vector3();

  // Direct 3D dragging on rods to scrub time
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ROD_Y);
  private draggingRod: 1 | 2 | null = null;

  private rafId = 0;
  private lastNow = 0;
  private lastEmitNow = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: DoubleRodConfig,
    callbacks: DoubleRodSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, { shadowExtent: 12 });
    this.renderer = this.stage.renderer;
    this.scene = this.stage.scene;
    this.camera = this.stage.camera;

    this.cameraRig = new CameraRig(
      this.camera,
      this.renderer.domElement,
      DOUBLE_ROD_CAMERA_PRESETS,
      'iso',
      { minDistance: 4.5, maxDistance: 38, minHorizontalHalfSpan: 8.6 }
    );

    this.buildBaseAndRails();
    this.buildRods();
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
    const footGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.16, 24);
    for (const [fx, fz] of [
      [-6.8, -2.15],
      [6.8, -2.15],
      [-6.8, 2.15],
      [6.8, 2.15],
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

    // Calibrated 4K top deck
    const deckTex = createDeckTexture(maxAniso);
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

    // Engraved metallic front nameplate (exact 4:1 ratio matching 1024x256 texture)
    const plateTex = createNameplateTexture('不等长双杆', maxAniso);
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
    const nameplate = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.54, 0.14), [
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

    // Brushed chrome rail bars
    const railMat = new THREE.MeshStandardMaterial({
      color: '#d8e0ea',
      metalness: 0.88,
      roughness: 0.18,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c99f40',
      metalness: 0.82,
      roughness: 0.24,
    });

    const leftLen = STEP_X - LEFT_RAIL_START_X;
    const rightLen = RIGHT_RAIL_END_X - STEP_X;
    const leftGeo = new THREE.CylinderGeometry(0.065, 0.065, leftLen, 20);
    const rightGeo = new THREE.CylinderGeometry(0.065, 0.065, rightLen, 20);
    leftGeo.rotateZ(Math.PI / 2);
    rightGeo.rotateZ(Math.PI / 2);

    this.leftRailTop = new THREE.Mesh(leftGeo, railMat);
    this.leftRailBot = new THREE.Mesh(leftGeo, railMat);
    this.rightRailTop = new THREE.Mesh(rightGeo, railMat);
    this.rightRailBot = new THREE.Mesh(rightGeo, railMat);

    const leftMidX = (LEFT_RAIL_START_X + STEP_X) / 2;
    const rightMidX = (STEP_X + RIGHT_RAIL_END_X) / 2;
    this.leftRailTop.position.set(leftMidX, RAIL_Y, 0);
    this.leftRailBot.position.set(leftMidX, RAIL_Y, 0);
    this.rightRailTop.position.set(rightMidX, RAIL_Y, 0);
    this.rightRailBot.position.set(rightMidX, RAIL_Y, 0);

    for (const r of [
      this.leftRailTop,
      this.leftRailBot,
      this.rightRailTop,
      this.rightRailBot,
    ]) {
      r.castShadow = true;
      r.receiveShadow = true;
      baseGroup.add(r);
    }

    // Stepped transition brass busbars (unit length along Z, scaled dynamically)
    const bridgeGeo = new THREE.BoxGeometry(0.14, 0.14, 1);
    this.stepBridgeTop = new THREE.Mesh(bridgeGeo, brassMat);
    this.stepBridgeBot = new THREE.Mesh(bridgeGeo, brassMat);
    this.stepBridgeTop.castShadow = true;
    this.stepBridgeBot.castShadow = true;
    baseGroup.add(this.stepBridgeTop, this.stepBridgeBot);

    // End mounting posts
    const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.24, 18);
    this.leftEndCapTop = new THREE.Mesh(postGeo, brassMat);
    this.leftEndCapBot = new THREE.Mesh(postGeo, brassMat);
    this.rightEndCapTop = new THREE.Mesh(postGeo, brassMat);
    this.rightEndCapBot = new THREE.Mesh(postGeo, brassMat);
    baseGroup.add(
      this.leftEndCapTop,
      this.leftEndCapBot,
      this.rightEndCapTop,
      this.rightEndCapBot
    );
  }

  private buildRods(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const copperMat = new THREE.MeshStandardMaterial({
      color: '#d48b5c',
      metalness: 0.78,
      roughness: 0.24,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: '#d4af37',
      metalness: 0.85,
      roughness: 0.22,
    });

    const createRod = (label: string, accent: string) => {
      const group = new THREE.Group();
      const accentMat = new THREE.MeshStandardMaterial({
        color: accent,
        metalness: 0.34,
        roughness: 0.3,
      });

      // Cylindrical conductor body (unit length along Z, scaled dynamically)
      const shaftGeo = new THREE.CylinderGeometry(0.095, 0.095, 1, 24);
      shaftGeo.rotateX(Math.PI / 2);
      const shaft = new THREE.Mesh(shaftGeo, copperMat);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      group.add(shaft);

      // Insulated anodized end caps
      const capGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.24, 24);
      capGeo.rotateX(Math.PI / 2);
      const capTop = new THREE.Mesh(capGeo, accentMat);
      const capBot = new THREE.Mesh(capGeo, accentMat);
      capTop.castShadow = true;
      capBot.castShadow = true;
      group.add(capTop, capBot);

      // Sliding brass rail contact shoes
      const shoeGeo = new RoundedBoxGeometry(0.28, 0.16, 0.22, 2, 0.03);
      const shoeTop = new THREE.Mesh(shoeGeo, shoeMat);
      const shoeBot = new THREE.Mesh(shoeGeo, shoeMat);
      shoeTop.position.y = -0.06;
      shoeBot.position.y = -0.06;
      group.add(shoeTop, shoeBot);

      // Center engraved label collar
      const tagTex = createRodTagTexture(label, accent, maxAniso);
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.04, 0.56),
        [
          accentMat,
          accentMat,
          new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.35 }),
          accentMat,
          accentMat,
          accentMat,
        ]
      );
      plaque.position.y = 0.105;
      group.add(plaque);

      // Invisible hit target for direct dragging
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.65, 1),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      group.add(hit);

      group.position.y = ROD_Y;
      this.scene.add(group);
      return { group, shaft, capTop, capBot, shoeTop, shoeBot, hit };
    };

    const r1 = createRod('ab', '#be123c');
    this.rod1Group = r1.group;
    this.rod1Shaft = r1.shaft;
    this.rod1CapTop = r1.capTop;
    this.rod1CapBot = r1.capBot;
    this.rod1ShoeTop = r1.shoeTop;
    this.rod1ShoeBot = r1.shoeBot;
    this.rod1Hit = r1.hit;

    const r2 = createRod('cd', '#2563eb');
    this.rod2Group = r2.group;
    this.rod2Shaft = r2.shaft;
    this.rod2CapTop = r2.capTop;
    this.rod2CapBot = r2.capBot;
    this.rod2ShoeTop = r2.shoeTop;
    this.rod2ShoeBot = r2.shoeBot;
    this.rod2Hit = r2.hit;
  }

  private buildFieldArrows(): void {
    this.fieldGroup = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: '#0284c7',
      transparent: true,
      opacity: 0.32,
    });
    const shaftGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.35, 10);
    const coneGeo = new THREE.ConeGeometry(0.075, 0.22, 12);
    coneGeo.rotateZ(Math.PI);

    const xs = [-5.4, -2.7, 0.0, 2.7, 5.4];
    const zs = [-1.45, 0.0, 1.45];
    for (const x of xs) {
      for (const z of zs) {
        const g = new THREE.Group();
        const shaft = new THREE.Mesh(shaftGeo, mat);
        shaft.position.y = 2.05;
        const head = new THREE.Mesh(coneGeo, mat);
        head.position.y = 1.28;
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
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.2,
      transparent: true,
      opacity: 0.9,
    });
    const geo = new THREE.SphereGeometry(0.085, 14, 14);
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
    this.vecV1 = this.createArrow('#e11d48');
    this.vecV2 = this.createArrow('#2563eb');
    this.vecFA1 = this.createArrow('#d97706');
    this.vecFA2 = this.createArrow('#d97706');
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
    const totalLen = Math.min(1.95, 0.42 + absMag * scalePerUnit);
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
    const halfZ1 = (this.config.L1 * METER_TO_Z) / 2;
    const halfZ2 = (this.config.L2 * METER_TO_Z) / 2;

    // Position parallel rails
    this.leftRailTop.position.z = -halfZ1;
    this.leftRailBot.position.z = halfZ1;
    this.rightRailTop.position.z = -halfZ2;
    this.rightRailBot.position.z = halfZ2;

    // Stepped transition bridges connecting left & right rails cleanly
    const bridgeLen = Math.max(0.14, Math.abs(halfZ1 - halfZ2) + 0.14);
    const bridgeMidZ = (halfZ1 + halfZ2) / 2;
    this.stepBridgeTop.scale.set(1, 1, bridgeLen);
    this.stepBridgeTop.position.set(STEP_X, RAIL_Y, -bridgeMidZ);
    this.stepBridgeBot.scale.set(1, 1, bridgeLen);
    this.stepBridgeBot.position.set(STEP_X, RAIL_Y, bridgeMidZ);

    // End mounting posts
    this.leftEndCapTop.position.set(LEFT_RAIL_START_X, DECK_TOP_Y + 0.12, -halfZ1);
    this.leftEndCapBot.position.set(LEFT_RAIL_START_X, DECK_TOP_Y + 0.12, halfZ1);
    this.rightEndCapTop.position.set(RIGHT_RAIL_END_X, DECK_TOP_Y + 0.12, -halfZ2);
    this.rightEndCapBot.position.set(RIGHT_RAIL_END_X, DECK_TOP_Y + 0.12, halfZ2);

    // Rod 1 dynamic length
    const span1 = halfZ1 * 2;
    this.rod1Shaft.scale.set(1, 1, span1 + 0.56);
    this.rod1CapTop.position.z = -(halfZ1 + 0.34);
    this.rod1CapBot.position.z = halfZ1 + 0.34;
    this.rod1ShoeTop.position.z = -halfZ1;
    this.rod1ShoeBot.position.z = halfZ1;
    this.rod1Hit.scale.set(1, 1, span1 + 0.9);

    // Rod 2 dynamic length
    const span2 = halfZ2 * 2;
    this.rod2Shaft.scale.set(1, 1, span2 + 0.56);
    this.rod2CapTop.position.z = -(halfZ2 + 0.34);
    this.rod2CapBot.position.z = halfZ2 + 0.34;
    this.rod2ShoeTop.position.z = -halfZ2;
    this.rod2ShoeBot.position.z = halfZ2;
    this.rod2Hit.scale.set(1, 1, span2 + 0.9);

    // Compute common physical displacement scale so both rods stay inside their zones
    const duration = getSimulationDuration(this.config);
    const endSnap = evaluateDoubleRod(this.config, duration);
    const s1 = endSnap.x1 > 0.05 ? MAX_LEFT_TRAVEL / endSnap.x1 : 1.0;
    const s2 = endSnap.x2 > 0.05 ? MAX_RIGHT_TRAVEL / endSnap.x2 : 1.0;
    this.worldPerMeter = Math.min(0.95, s1, s2);

    this.fieldGroup.visible = this.config.showField;
    this.vectorsGroup.visible = this.config.showVectors;
  }

  private updateCurrentBeads(x1World: number, x2World: number, currentA: number, dt: number): void {
    const absI = Math.abs(currentA);
    if (absI < 0.03) {
      for (const b of this.currentBeads) b.visible = false;
      return;
    }

    const halfZ1 = (this.config.L1 * METER_TO_Z) / 2;
    const halfZ2 = (this.config.L2 * METER_TO_Z) / 2;

    // Closed clockwise loop vertices viewed from above (+y):
    // Rod 1 (+z -> -z) -> Top left rail -> Top step -> Top right rail -> Rod 2 (-z -> +z) -> Bot right rail -> Bot step -> Bot left rail
    const pts: THREE.Vector3[] = [
      new THREE.Vector3(x1World, ROD_Y + 0.02, halfZ1),
      new THREE.Vector3(x1World, ROD_Y + 0.02, -halfZ1),
      new THREE.Vector3(STEP_X, RAIL_Y + 0.06, -halfZ1),
      new THREE.Vector3(STEP_X, RAIL_Y + 0.06, -halfZ2),
      new THREE.Vector3(x2World, RAIL_Y + 0.06, -halfZ2),
      new THREE.Vector3(x2World, ROD_Y + 0.02, halfZ2),
      new THREE.Vector3(STEP_X, RAIL_Y + 0.06, halfZ2),
      new THREE.Vector3(STEP_X, RAIL_Y + 0.06, halfZ1),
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

    // Advance phase proportionally to signed current
    const flowRate = THREE.MathUtils.clamp(currentA * 0.24, -1.6, 1.6);
    this.currentPhase = (this.currentPhase + flowRate * dt + 10) % 1;

    const alpha = THREE.MathUtils.clamp(absI / 0.85, 0.18, 0.96);
    this.currentBeadMat.opacity = alpha;
    const beadScale = THREE.MathUtils.clamp(0.65 + absI * 0.12, 0.65, 1.15);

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

  private applyStateAtTime(t: number, forceEmit = false): DoubleRodSnapshot {
    const snap = evaluateDoubleRod(this.config, t);
    const x1World = ROD1_START_X + snap.x1 * this.worldPerMeter;
    const x2World = ROD2_START_X + snap.x2 * this.worldPerMeter;

    this.rod1Group.position.x = x1World;
    this.rod2Group.position.x = x2World;

    const halfZ1 = (this.config.L1 * METER_TO_Z) / 2;
    const halfZ2 = (this.config.L2 * METER_TO_Z) / 2;

    this.anchorRod1.set(x1World, ROD_Y + 0.56, -halfZ1 - 0.36);
    this.anchorRod2.set(x2World, ROD_Y + 0.56, -halfZ2 - 0.36);
    this.anchorWidth1.set(LEFT_RAIL_START_X + 0.45, DECK_TOP_Y + 0.18, 0);
    this.anchorWidth2.set(RIGHT_RAIL_END_X - 0.45, DECK_TOP_Y + 0.18, 0);

    // Update 3D vectors
    const showVec = this.config.showVectors;
    this.vectorsGroup.visible = showVec;

    let showV1 = false;
    let showV2 = false;
    let showFA1 = false;
    let showFA2 = false;
    let showExtF = false;

    if (showVec) {
      showV1 = this.positionArrow(
        this.vecV1,
        new THREE.Vector3(x1World, ROD_Y + 0.38, -0.35),
        snap.v1,
        0.34,
        this.anchorV1,
        0.16
      );
      showV2 = this.positionArrow(
        this.vecV2,
        new THREE.Vector3(x2World, ROD_Y + 0.42, -0.42),
        snap.v2,
        0.3,
        this.anchorV2,
        0.24
      );
      showFA1 = this.positionArrow(
        this.vecFA1,
        new THREE.Vector3(x1World, ROD_Y + 0.18, 0.56),
        snap.ampere1N,
        0.38,
        this.anchorFA1,
        0.04
      );
      showFA2 = this.positionArrow(
        this.vecFA2,
        new THREE.Vector3(x2World, ROD_Y + 0.18, 0.44),
        snap.ampere2N,
        0.38,
        this.anchorFA2,
        0.04
      );
      showExtF = this.positionArrow(
        this.vecExtF,
        new THREE.Vector3(x2World, ROD_Y + 0.24, 0.58),
        snap.extForce2N,
        0.38,
        this.anchorExtF,
        -0.14
      );
    }

    const hiddenPt: ProjectedPoint = { x: 0, y: 0, visible: false };
    this.callbacks.onLabels({
      rod1: projectWorldToScreen(this.anchorRod1, this.camera, this.container),
      rod2: projectWorldToScreen(this.anchorRod2, this.camera, this.container),
      v1: showV1 ? projectWorldToScreen(this.anchorV1, this.camera, this.container) : hiddenPt,
      v2: showV2 ? projectWorldToScreen(this.anchorV2, this.camera, this.container) : hiddenPt,
      fa1: showFA1 ? projectWorldToScreen(this.anchorFA1, this.camera, this.container) : hiddenPt,
      fa2: showFA2 ? projectWorldToScreen(this.anchorFA2, this.camera, this.container) : hiddenPt,
      extF: showExtF ? projectWorldToScreen(this.anchorExtF, this.camera, this.container) : hiddenPt,
      width1: projectWorldToScreen(this.anchorWidth1, this.camera, this.container),
      width2: projectWorldToScreen(this.anchorWidth2, this.camera, this.container),
    });

    if (forceEmit) {
      this.callbacks.onSnapshot(snap);
    }
    return snap;
  }

  public updateConfig(next: DoubleRodConfig): void {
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

  public setCameraPreset(presetId: DoubleRodCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private updatePointer(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private findTimeForRodX(rod: 1 | 2, worldX: number): number {
    const duration = getSimulationDuration(this.config);
    const startX = rod === 1 ? ROD1_START_X : ROD2_START_X;
    const targetMeters = Math.max(0, (worldX - startX) / Math.max(this.worldPerMeter, 0.01));

    // Binary search monotonic x(t) for exact scrub time
    let lo = 0;
    let hi = duration;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) * 0.5;
      const snap = evaluateDoubleRod(this.config, mid);
      const val = rod === 1 ? snap.x1 : snap.x2;
      if (val < targetMeters) lo = mid;
      else hi = mid;
    }
    return Number(((lo + hi) * 0.5).toFixed(3));
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects([this.rod1Hit, this.rod2Hit], false);
    if (hits.length > 0) {
      this.draggingRod = hits[0].object === this.rod1Hit ? 1 : 2;
      this.cameraRig.setEnabled(false);
      this.renderer.domElement.style.cursor = 'ew-resize';
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    if (this.draggingRod) {
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
        const nextT = this.findTimeForRodX(this.draggingRod, hitPt.x);
        this.time = nextT;
        this.callbacks.onScrubTime(nextT);
        this.applyStateAtTime(this.time, true);
      }
      return;
    }

    const hits = this.raycaster.intersectObjects([this.rod1Hit, this.rod2Hit], false);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'ew-resize' : 'default';
  };

  private handlePointerUp = (): void => {
    if (this.draggingRod) {
      this.draggingRod = null;
      this.cameraRig.setEnabled(true);
      this.renderer.domElement.style.cursor = 'default';
    }
  };

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const rawDt = Math.min(0.05, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;

    if (this.playing && !this.draggingRod) {
      const duration = getSimulationDuration(this.config);
      this.time += rawDt * this.speed;
      if (this.time >= duration) {
        this.time = duration;
        this.playing = false;
        this.callbacks.onPlaybackEnded();
      }
    }

    this.cameraRig.update(rawDt);

    const snap = this.applyStateAtTime(this.time, false);
    const x1World = ROD1_START_X + snap.x1 * this.worldPerMeter;
    const x2World = ROD2_START_X + snap.x2 * this.worldPerMeter;
    this.updateCurrentBeads(x1World, x2World, snap.currentA, rawDt);

    this.renderer.render(this.scene, this.camera);

    if (now - this.lastEmitNow > 45) {
      this.lastEmitNow = now;
      this.callbacks.onSnapshot(snap);
    }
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
