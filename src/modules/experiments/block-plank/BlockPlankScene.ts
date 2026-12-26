import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  computeAvailableSlideM,
  computeMaxPlankTravelM,
  evaluateDynamicsAtForce,
  solveBlockPlankAtTime,
} from './physics';
import {
  createBlockFaceTexture,
  createFrictionPadTexture,
  createNameplateTexture,
  createPlankFrontTexture,
  createTrackFrontTexture,
} from './textures';
import {
  BLOCK_LENGTH_M,
  BLOCK_PLANK_CAMERA_PRESETS,
  BlockPlankCameraPresetId,
  BlockPlankConfig,
  BlockPlankTelemetry,
  FORCE_MAX_N,
  FORCE_MIN_N,
  PLANK_START_LEFT_M,
  TRACK_LENGTH_M,
} from './types';

export interface BlockPlankLabels {
  blockA: ProjectedPoint;
  plankB: ProjectedPoint;
  forceF: ProjectedPoint;
  fAB: ProjectedPoint;
  fBA: ProjectedPoint;
}

export interface BlockPlankSceneCallbacks {
  onTelemetry: (t: BlockPlankTelemetry) => void;
  onLabels: (labels: BlockPlankLabels) => void;
  onForceDrag: (forceN: number) => void;
  onForceSweepUpdate?: (forceN: number, isAtCritical: boolean) => void;
  onForceSweepEnd?: () => void;
  onTogglePlay: () => void;
  onPlaybackEnd: () => void;
}

const WORLD_SCALE = 1.6;
const PLINTH_H = 0.28;
const TRACK_WORLD_W = 10.4;
const TRACK_WORLD_H = 0.36;
const TRACK_WORLD_D = 1.65;
const TRACK_TOP_Y = PLINTH_H + TRACK_WORLD_H;

const PLANK_H = 0.18;
const PLANK_D = 0.92;
const PAD_H = 0.016;

const BLOCK_W = BLOCK_LENGTH_M * WORLD_SCALE;
const BLOCK_H = 0.46;
const BLOCK_D = 0.62;

interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  head2?: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

function createVectorArrow(color: string): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.32,
    metalness: 0.18,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.028, 0.028, 1, 16);
  shaftGeo.rotateZ(-Math.PI / 2); // along +X
  shaftGeo.translate(0.5, 0, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.072, 0.19, 18);
  headGeo.rotateZ(-Math.PI / 2); // pointing +X
  headGeo.translate(0.095, 0, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);
  return { group, shaft, head, mat };
}

/**
 * Double-arrowhead kinematic vector (>>) for 3D acceleration arrows (a_A, a_B),
 * immediately distinguishable from single-headed force arrows (F, f).
 */
function createAccelArrow(color: string, emissive: string): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: 0.18,
    roughness: 0.28,
    metalness: 0.2,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.024, 0.024, 1, 16);
  shaftGeo.rotateZ(-Math.PI / 2);
  shaftGeo.translate(0.5, 0, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.064, 0.16, 18);
  headGeo.rotateZ(-Math.PI / 2);
  headGeo.translate(0.08, 0, 0);
  const head = new THREE.Mesh(headGeo, mat);
  const head2 = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head, head2);
  return { group, shaft, head, head2, mat };
}

function updateVectorArrow(
  arrow: VectorArrow3D,
  origin: THREE.Vector3,
  dirSign: 1 | -1,
  length: number,
  visible: boolean
): void {
  arrow.group.visible = visible && length > 0.04;
  if (!arrow.group.visible) return;
  arrow.group.position.copy(origin);
  arrow.group.rotation.y = dirSign === 1 ? 0 : Math.PI;
  if (arrow.head2) {
    const shaftLen = Math.max(0.08, length - 0.26);
    arrow.shaft.scale.set(shaftLen, 1, 1);
    arrow.head.position.set(shaftLen, 0, 0);
    arrow.head2.position.set(shaftLen + 0.11, 0, 0);
  } else {
    const shaftLen = Math.max(0.06, length - 0.19);
    arrow.shaft.scale.set(shaftLen, 1, 1);
    arrow.head.position.set(shaftLen, 0, 0);
  }
}

function createSpringHelixGeometry(): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const turns = 7;
  const samples = 112;
  const r = 0.048;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const angle = u * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(u, Math.cos(angle) * r, Math.sin(angle) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 112, 0.011, 8, false);
}

export class BlockPlankScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: BlockPlankSceneCallbacks;
  private anisotropy: number;

  private config: BlockPlankConfig;
  private telemetry: BlockPlankTelemetry;
  private currentTime = 0;
  private playing = false;
  private playbackSpeed = 1;

  // Dynamic apparatus groups & meshes
  private groundStripMat!: THREE.MeshStandardMaterial;
  private plankGroup = new THREE.Group();
  private plankBodyMesh: THREE.Mesh | null = null;
  private plankFrontTex: THREE.CanvasTexture | null = null;
  private plankPadMesh: THREE.Mesh | null = null;
  private plankPadTex!: THREE.CanvasTexture;
  private plankEndLeft!: THREE.Mesh;
  private plankEndRight!: THREE.Mesh;
  private pullEyelet!: THREE.Mesh;
  private heatTrailMesh!: THREE.Mesh;
  private heatTrailMat!: THREE.MeshStandardMaterial;

  private blockGroup = new THREE.Group();
  private blockBodyMesh!: THREE.Mesh;

  private pullRigGroup = new THREE.Group();
  private springMesh!: THREE.Mesh;
  private pullHandleGroup = new THREE.Group();
  private pullHandleHitMesh!: THREE.Mesh;
  private handleRingMat!: THREE.MeshStandardMaterial;

  // 3D Force Vectors & Acceleration Vectors
  private arrowF = createVectorArrow('#0f172a');
  private arrowFAB = createVectorArrow('#be123c');
  private arrowFBA = createVectorArrow('#d97706');
  private arrowFGround = createVectorArrow('#475569');
  private arrowAA = createAccelArrow('#e11d48', '#be123c');
  private arrowAB = createAccelArrow('#2563eb', '#1d4ed8');

  // Force Sweep Demo state (6 s smooth 0 -> F2 [pulse] -> 8.0 N)
  private sweepActive = false;
  private sweepElapsed = 0;
  private sweepAtCritical = false;
  private sweepXA = 0;
  private sweepXB = 0;
  private sweepVA = 0;
  private sweepVB = 0;
  private lastSweepForceEmit = -1;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragIntersect = new THREE.Vector3();
  private pointerDownOnCanvas = false;
  private pointerDownClient = { x: 0, y: 0 };
  private dragMode: 'none' | 'force' | 'candidate-click' = 'none';
  private dragStartForceN = 0;
  private dragStartWorldX = 0;

  private rafId = 0;
  private lastFrameTime = performance.now();
  private lastTelemetryEmit = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: BlockPlankConfig,
    callbacks: BlockPlankSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.telemetry = solveBlockPlankAtTime(this.config, 0);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 32,
      shadowExtent: 12,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      BLOCK_PLANK_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.2,
        maxDistance: 26,
        minHorizontalHalfSpan: 5.5,
      }
    );

    this.buildTrackBase();
    this.buildPlankAndBlock();
    this.buildPullRig();
    this.buildForceArrows();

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

  private meterToWorldX(xM: number): number {
    return (xM - TRACK_LENGTH_M / 2) * WORLD_SCALE;
  }

  private buildTrackBase(): void {
    const frontTex = createTrackFrontTexture(
      TRACK_WORLD_W,
      TRACK_WORLD_H,
      TRACK_LENGTH_M,
      WORLD_SCALE,
      this.anisotropy
    );

    const sideMat = new THREE.MeshStandardMaterial({
      color: '#e5e0d5',
      roughness: 0.72,
      metalness: 0.08,
    });
    const topMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.65,
      metalness: 0.14,
    });
    const frontMat = new THREE.MeshStandardMaterial({
      map: frontTex,
      roughness: 0.62,
      metalness: 0.06,
    });

    // Lower stepped anodized base plinth (y = 0 .. PLINTH_H)
    const plinthW = TRACK_WORLD_W + 0.16;
    const plinthD = TRACK_WORLD_D + 0.12;
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.56,
      metalness: 0.28,
    });
    const plinthMesh = new THREE.Mesh(
      new THREE.BoxGeometry(plinthW, PLINTH_H, plinthD),
      plinthMat
    );
    plinthMesh.position.set(0, PLINTH_H / 2, 0);
    plinthMesh.receiveShadow = true;
    plinthMesh.castShadow = true;
    this.stage.scene.add(plinthMesh);

    const baseGeo = new THREE.BoxGeometry(TRACK_WORLD_W, TRACK_WORLD_H, TRACK_WORLD_D);
    const baseMesh = new THREE.Mesh(baseGeo, [
      sideMat,
      sideMat,
      topMat,
      sideMat,
      frontMat,
      sideMat,
    ]);
    baseMesh.position.set(0, PLINTH_H + TRACK_WORLD_H / 2, 0);
    baseMesh.receiveShadow = true;
    baseMesh.castShadow = true;
    this.stage.scene.add(baseMesh);

    // Subtle ground friction surface strip along the 0-6 m track
    this.groundStripMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.45,
      metalness: 0.25,
    });
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(TRACK_LENGTH_M * WORLD_SCALE + 0.16, 0.012, 1.08),
      this.groundStripMat
    );
    strip.position.set(0, TRACK_TOP_Y + 0.006, 0);
    strip.receiveShadow = true;
    this.stage.scene.add(strip);

    // Subtle end stoppers at 0 m and 6 m
    const stopMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.4,
      metalness: 0.45,
    });
    const stopGeo = new THREE.BoxGeometry(0.08, 0.12, 1.12);
    const leftStop = new THREE.Mesh(stopGeo, stopMat);
    leftStop.position.set(this.meterToWorldX(0) - 0.08, TRACK_TOP_Y + 0.06, 0);
    leftStop.castShadow = true;
    const rightStop = new THREE.Mesh(stopGeo, stopMat);
    rightStop.position.set(this.meterToWorldX(TRACK_LENGTH_M) + 0.08, TRACK_TOP_Y + 0.06, 0);
    rightStop.castShadow = true;
    this.stage.scene.add(leftStop, rightStop);

    // Dedicated 1:1 aspect ratio 3D nameplate plaque on lower plinth (NEVER covers 3 m ruler mark)
    const plaqueW = 1.92;
    const plaqueH = 0.21;
    const plaqueTex = createNameplateTexture(plaqueW, plaqueH, this.anisotropy);
    const plaqueFrameMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.35,
      metalness: 0.5,
    });
    const plaqueFrontMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.38,
      metalness: 0.25,
    });
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(plaqueW, plaqueH, 0.032),
      [
        plaqueFrameMat,
        plaqueFrameMat,
        plaqueFrameMat,
        plaqueFrameMat,
        plaqueFrontMat,
        plaqueFrameMat,
      ]
    );
    plaque.position.set(0, PLINTH_H * 0.5, plinthD / 2 + 0.016);
    plaque.castShadow = true;
    this.stage.scene.add(plaque);
  }

  private buildPlankAndBlock(): void {
    this.plankPadTex = createFrictionPadTexture(this.anisotropy);

    // End bumpers & right brass pull eyelet for plank B
    const capMat = new THREE.MeshStandardMaterial({
      color: '#1e3a8a',
      roughness: 0.35,
      metalness: 0.42,
    });
    const capGeo = new THREE.BoxGeometry(0.04, PLANK_H + 0.01, PLANK_D + 0.01);
    this.plankEndLeft = new THREE.Mesh(capGeo, capMat);
    this.plankEndRight = new THREE.Mesh(capGeo, capMat);
    this.plankEndLeft.castShadow = true;
    this.plankEndRight.castShadow = true;
    this.plankGroup.add(this.plankEndLeft, this.plankEndRight);

    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.28,
      metalness: 0.72,
    });
    this.pullEyelet = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 12, 24), brassMat);
    this.pullEyelet.rotation.x = Math.PI / 2;
    this.pullEyelet.castShadow = true;
    this.plankGroup.add(this.pullEyelet);

    // Relative-slide thermal highlight strip on plank B top
    this.heatTrailMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 0.35,
      roughness: 0.45,
      transparent: true,
      opacity: 0.75,
    });
    this.heatTrailMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.008, BLOCK_D * 0.72),
      this.heatTrailMat
    );
    this.heatTrailMesh.position.set(0, PLANK_H / 2 + PAD_H + 0.004, 0);
    this.heatTrailMesh.visible = false;
    this.plankGroup.add(this.heatTrailMesh);

    this.rebuildPlankGeometry(this.config.plankLengthM);
    this.stage.scene.add(this.plankGroup);

    // Upper block A (crimson machined block with 1:1 front texture)
    const blockFrontTex = createBlockFaceTexture(BLOCK_W, BLOCK_H, this.anisotropy);
    const blockSideMat = new THREE.MeshStandardMaterial({
      color: '#be123c',
      roughness: 0.36,
      metalness: 0.22,
    });
    const blockTopMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      roughness: 0.32,
      metalness: 0.18,
    });
    const blockFrontMat = new THREE.MeshStandardMaterial({
      map: blockFrontTex,
      roughness: 0.34,
      metalness: 0.18,
    });

    this.blockBodyMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BLOCK_W, BLOCK_H, BLOCK_D),
      [
        blockSideMat,
        blockSideMat,
        blockTopMat,
        blockSideMat,
        blockFrontMat,
        blockFrontMat,
      ]
    );
    this.blockBodyMesh.castShadow = true;
    this.blockBodyMesh.receiveShadow = true;
    this.blockGroup.add(this.blockBodyMesh);

    // Subtle chamfered top weight cap on block A
    const capTop = new THREE.Mesh(
      new THREE.BoxGeometry(BLOCK_W * 0.86, 0.028, BLOCK_D * 0.82),
      new THREE.MeshStandardMaterial({
        color: '#fda4af',
        roughness: 0.28,
        metalness: 0.35,
      })
    );
    capTop.position.set(0, BLOCK_H / 2 + 0.014, 0);
    this.blockGroup.add(capTop);

    this.stage.scene.add(this.blockGroup);
  }

  private rebuildPlankGeometry(plankLengthM: number): void {
    if (this.plankBodyMesh) {
      this.plankGroup.remove(this.plankBodyMesh);
      this.plankBodyMesh.geometry.dispose();
    }
    if (this.plankFrontTex) {
      this.plankFrontTex.dispose();
    }
    if (this.plankPadMesh) {
      this.plankGroup.remove(this.plankPadMesh);
      this.plankPadMesh.geometry.dispose();
    }

    const plankW = plankLengthM * WORLD_SCALE;
    this.plankFrontTex = createPlankFrontTexture(
      plankW,
      PLANK_H,
      plankLengthM,
      this.anisotropy
    );

    const sideMat = new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      roughness: 0.38,
      metalness: 0.24,
    });
    const frontMat = new THREE.MeshStandardMaterial({
      map: this.plankFrontTex,
      roughness: 0.36,
      metalness: 0.2,
    });

    this.plankBodyMesh = new THREE.Mesh(
      new THREE.BoxGeometry(plankW, PLANK_H, PLANK_D),
      [sideMat, sideMat, sideMat, sideMat, frontMat, frontMat]
    );
    this.plankBodyMesh.castShadow = true;
    this.plankBodyMesh.receiveShadow = true;
    this.plankGroup.add(this.plankBodyMesh);

    const padMat = new THREE.MeshStandardMaterial({
      map: this.plankPadTex,
      roughness: 0.84,
      metalness: 0.05,
    });
    this.plankPadMesh = new THREE.Mesh(
      new THREE.BoxGeometry(plankW - 0.08, PAD_H, PLANK_D - 0.08),
      padMat
    );
    this.plankPadMesh.position.set(0, PLANK_H / 2 + PAD_H / 2, 0);
    this.plankPadMesh.receiveShadow = true;
    this.plankGroup.add(this.plankPadMesh);

    this.plankEndLeft.position.set(-plankW / 2 - 0.015, 0, 0);
    this.plankEndRight.position.set(plankW / 2 + 0.015, 0, 0);
    this.pullEyelet.position.set(plankW / 2 + 0.075, 0, 0);
  }

  private buildPullRig(): void {
    // Dynamic coil spring (unit length 1 along +X, scaled by force)
    const springMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.26,
      metalness: 0.78,
    });
    this.springMesh = new THREE.Mesh(createSpringHelixGeometry(), springMat);
    this.springMesh.castShadow = true;
    this.pullRigGroup.add(this.springMesh);

    // Interactive pull handle knob at right end of spring
    const gripMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.32,
      metalness: 0.38,
    });
    const gripCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.22, 20), gripMat);
    gripCyl.rotation.z = Math.PI / 2;
    gripCyl.castShadow = true;

    this.handleRingMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.22,
      roughness: 0.3,
      metalness: 0.4,
    });
    const accentBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.072, 0.012, 12, 24),
      this.handleRingMat
    );
    accentBand.rotation.y = Math.PI / 2;

    // Larger invisible hit sphere for effortless mouse/touch grabbing
    this.pullHandleHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );

    this.pullHandleGroup.add(gripCyl, accentBand, this.pullHandleHitMesh);
    this.pullRigGroup.add(this.pullHandleGroup);
    this.stage.scene.add(this.pullRigGroup);
  }

  private buildForceArrows(): void {
    this.stage.scene.add(
      this.arrowF.group,
      this.arrowFAB.group,
      this.arrowFBA.group,
      this.arrowFGround.group,
      this.arrowAA.group,
      this.arrowAB.group
    );
  }

  private applyGeometryState(): void {
    const t = this.telemetry;
    const plankW = this.config.plankLengthM * WORLD_SCALE;
    const plankY = TRACK_TOP_Y + 0.012 + PLANK_H / 2;
    const blockY = plankY + PLANK_H / 2 + PAD_H + BLOCK_H / 2;

    // Ground strip visual roughness/tone responds to μ₂
    const mu2Norm = Math.min(1, this.config.mu2 / 0.25);
    this.groundStripMat.color.setRGB(
      THREE.MathUtils.lerp(0.8, 0.44, mu2Norm),
      THREE.MathUtils.lerp(0.84, 0.48, mu2Norm),
      THREE.MathUtils.lerp(0.89, 0.54, mu2Norm)
    );
    this.groundStripMat.roughness = THREE.MathUtils.lerp(0.32, 0.9, mu2Norm);

    const xB0M = PLANK_START_LEFT_M + this.config.plankLengthM / 2;
    const xBM = xB0M + t.xBDisp;
    const plankWorldX = this.meterToWorldX(xBM);
    this.plankGroup.position.set(plankWorldX, plankY, 0);

    const xA0M = PLANK_START_LEFT_M + this.config.plankLengthM - 0.34 - BLOCK_LENGTH_M / 2;
    const xAM = xA0M + t.xADisp;
    const blockWorldX = this.meterToWorldX(xAM);
    this.blockGroup.position.set(blockWorldX, blockY, 0);

    // Relative-slide thermal highlight strip on plank B
    if (t.xRel > 0.008) {
      const slideW = t.xRel * WORLD_SCALE;
      const startLocalX = (xA0M - xB0M) * WORLD_SCALE;
      const currLocalX = startLocalX - slideW;
      this.heatTrailMesh.visible = true;
      this.heatTrailMesh.scale.set(slideW, 1, 1);
      this.heatTrailMesh.position.set((startLocalX + currLocalX) / 2, PLANK_H / 2 + PAD_H + 0.004, 0);
      this.heatTrailMat.opacity = Math.min(0.85, 0.35 + t.xRel * 0.45);
    } else {
      this.heatTrailMesh.visible = false;
    }

    // Compact spring-dynamometer & interactive pull handle (never clips 6 m stopper)
    const eyeletWorldX = plankWorldX + plankW / 2 + 0.11;
    const springLen = 0.24 + (this.config.forceN / FORCE_MAX_N) * 0.56;
    this.pullRigGroup.position.set(eyeletWorldX, plankY, 0);
    this.springMesh.scale.set(springLen, 1, 1);
    this.pullHandleGroup.position.set(springLen + 0.11, 0, 0);

    // 3D Force Vectors (clamped so F arrow never clips right stopper or exits viewport)
    const showF = this.config.showForces;
    const forceScale = 0.14; // world units per Newton
    const arrowFStartX = eyeletWorldX + springLen + 0.24;
    const maxArrowFLen = Math.max(0.28, 5.28 - arrowFStartX);
    const arrowFLen = Math.min(this.config.forceN * forceScale, maxArrowFLen);

    updateVectorArrow(
      this.arrowF,
      new THREE.Vector3(arrowFStartX, plankY + 0.06, 0),
      1,
      arrowFLen,
      showF && this.config.forceN > 0.05
    );

    const contactY = plankY + PLANK_H / 2 + PAD_H;
    updateVectorArrow(
      this.arrowFAB,
      new THREE.Vector3(blockWorldX, contactY + 0.12, BLOCK_D / 2 + 0.06),
      1,
      t.fAB * forceScale,
      showF && t.fAB > 0.05
    );

    updateVectorArrow(
      this.arrowFBA,
      new THREE.Vector3(blockWorldX, contactY - 0.08, PLANK_D / 2 + 0.06),
      -1,
      t.fAB * forceScale,
      showF && t.fAB > 0.05
    );

    updateVectorArrow(
      this.arrowFGround,
      new THREE.Vector3(plankWorldX, TRACK_TOP_Y + 0.04, PLANK_D / 2 + 0.06),
      -1,
      t.fGround * forceScale,
      showF && t.fGround > 0.05
    );

    // 3D Acceleration Vectors (double-chevron arrows for immediate a_A vs a_B comparison)
    const accelScale = 0.2;
    const aaLen = Math.min(2.0, t.aA * accelScale);
    const abLen = Math.min(2.4, t.aB * accelScale);

    // Subtle emissive pulse on a_A when at the F₂ critical inflection point
    const critPulse = this.sweepAtCritical
      ? 0.48 + 0.32 * Math.sin(performance.now() * 0.014)
      : 0.18;
    this.arrowAA.mat.emissiveIntensity = critPulse;

    updateVectorArrow(
      this.arrowAA,
      new THREE.Vector3(blockWorldX - aaLen * 0.35, blockY + BLOCK_H / 2 + 0.24, 0),
      1,
      aaLen,
      t.aA > 0.02
    );

    updateVectorArrow(
      this.arrowAB,
      new THREE.Vector3(
        plankWorldX - plankW * 0.34,
        plankY + PLANK_H / 2 + 0.22,
        PLANK_D / 2 + 0.08
      ),
      1,
      abLen,
      t.aB > 0.02
    );
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const t = this.telemetry;
    const plankW = this.config.plankLengthM * WORLD_SCALE;
    const plankX = this.plankGroup.position.x;
    const plankY = this.plankGroup.position.y;
    const blockX = this.blockGroup.position.x;
    const blockY = this.blockGroup.position.y;
    const contactY = plankY + PLANK_H / 2 + PAD_H;

    const springLen = 0.24 + (this.config.forceN / FORCE_MAX_N) * 0.56;
    const arrowFStartX = plankX + plankW / 2 + 0.11 + springLen + 0.24;
    const maxArrowFLen = Math.max(0.28, 5.28 - arrowFStartX);
    const arrowFLen = Math.min(this.config.forceN * 0.14, maxArrowFLen);
    const forceLabelX = Math.min(5.05, arrowFStartX + arrowFLen * 0.65);

    const showFriction = this.config.showForces && t.fAB > 0.05;
    const fABLen = t.fAB * 0.14;

    const labels: BlockPlankLabels = {
      // High above block A & its a_A vector arrow (zero overlap with A)
      blockA: projectWorldToScreen(
        new THREE.Vector3(blockX, blockY + BLOCK_H / 2 + 0.56, 0),
        cam,
        el
      ),
      // Cleanly below the lower plinth (zero overlap with 1 m / 3 m ruler marks or center plaque)
      plankB: projectWorldToScreen(
        new THREE.Vector3(plankX - plankW * 0.22, -0.14, TRACK_WORLD_D / 2 + 0.18),
        cam,
        el
      ),
      forceF: projectWorldToScreen(
        new THREE.Vector3(forceLabelX, plankY + 0.38, 0),
        cam,
        el
      ),
      // Offset cleanly to the RIGHT of block A
      fAB: showFriction
        ? projectWorldToScreen(
            new THREE.Vector3(
              blockX + BLOCK_W / 2 + Math.max(0.32, fABLen * 0.55),
              contactY + 0.28,
              BLOCK_D / 2 + 0.08
            ),
            cam,
            el
          )
        : { x: 0, y: 0, visible: false },
      // Offset cleanly to the LEFT of block A, well above the ruler
      fBA: showFriction
        ? projectWorldToScreen(
            new THREE.Vector3(
              blockX - BLOCK_W / 2 - Math.max(0.36, fABLen * 0.55),
              contactY + 0.08,
              PLANK_D / 2 + 0.08
            ),
            cam,
            el
          )
        : { x: 0, y: 0, visible: false },
    };

    this.callbacks.onLabels(labels);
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

      // 1. Check pull handle hit first -> direct force dragging
      const handleHits = this.raycaster.intersectObject(this.pullHandleGroup, true);
      if (handleHits.length > 0) {
        if (this.sweepActive) {
          this.stopForceSweep(true);
        }
        this.dragMode = 'force';
        this.dragStartForceN = this.config.forceN;
        this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect);
        this.dragStartWorldX = this.dragIntersect.x;
        this.cameraRig.setEnabled(false);
        this.handleRingMat.emissiveIntensity = 0.65;
        canvas.style.cursor = 'grabbing';
        return;
      }

      // 2. Check plank B or block A -> click to play/pause (or horizontal drag on plank adjusts F)
      const bodyHits = this.raycaster.intersectObjects([this.plankGroup, this.blockGroup], true);
      if (bodyHits.length > 0) {
        this.dragMode = 'candidate-click';
        this.dragStartForceN = this.config.forceN;
        this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect);
        this.dragStartWorldX = this.dragIntersect.x;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      this.updatePointerNDC(e);
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

      if (this.dragMode === 'force') {
        if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
          const dx = this.dragIntersect.x - this.dragStartWorldX;
          const nextF = Math.max(
            FORCE_MIN_N,
            Math.min(FORCE_MAX_N, Math.round((this.dragStartForceN + dx * 3.8) * 10) / 10)
          );
          if (Math.abs(nextF - this.config.forceN) >= 0.05) {
            this.config = { ...this.config, forceN: nextF };
            this.telemetry = solveBlockPlankAtTime(this.config, this.currentTime);
            this.applyGeometryState();
            this.callbacks.onForceDrag(nextF);
            this.callbacks.onTelemetry(this.telemetry);
          }
        }
        return;
      }

      if (this.dragMode === 'candidate-click') {
        const dist = Math.hypot(
          e.clientX - this.pointerDownClient.x,
          e.clientY - this.pointerDownClient.y
        );
        if (dist > 8) {
          // Promote to OrbitControls rather than accidental click
          this.dragMode = 'none';
        }
        return;
      }

      // Hover cursor feedback
      const handleHits = this.raycaster.intersectObject(this.pullHandleGroup, true);
      if (handleHits.length > 0) {
        canvas.style.cursor = 'grab';
        this.handleRingMat.emissiveIntensity = 0.48;
      } else {
        this.handleRingMat.emissiveIntensity = 0.22;
        const bodyHits = this.raycaster.intersectObjects([this.plankGroup, this.blockGroup], true);
        canvas.style.cursor = bodyHits.length > 0 ? 'pointer' : 'default';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasDownOnCanvas = this.pointerDownOnCanvas;
      const mode = this.dragMode;
      this.pointerDownOnCanvas = false;
      this.dragMode = 'none';
      this.cameraRig.setEnabled(true);
      this.handleRingMat.emissiveIntensity = 0.22;
      canvas.style.cursor = 'default';

      if (!wasDownOnCanvas) return;

      if (mode === 'candidate-click') {
        const dist = Math.hypot(
          e.clientX - this.pointerDownClient.x,
          e.clientY - this.pointerDownClient.y
        );
        if (dist <= 6) {
          this.callbacks.onTogglePlay();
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

  private unbindEvents: () => void = () => {};

  public updateConfig(next: BlockPlankConfig): void {
    const lengthChanged = Math.abs(next.plankLengthM - this.config.plankLengthM) > 1e-4;
    // Ignore no-op force echo during an active force sweep
    if (
      this.sweepActive &&
      !lengthChanged &&
      next.blockMassKg === this.config.blockMassKg &&
      next.plankMassKg === this.config.plankMassKg &&
      next.mu1 === this.config.mu1 &&
      next.mu2 === this.config.mu2 &&
      next.gravity === this.config.gravity &&
      next.showForces === this.config.showForces
    ) {
      return;
    }
    this.config = { ...next };
    if (lengthChanged) {
      this.rebuildPlankGeometry(next.plankLengthM);
    }
    if (!this.sweepActive) {
      const nextTelem = solveBlockPlankAtTime(this.config, this.currentTime);
      if (this.currentTime > nextTelem.duration) {
        this.currentTime = nextTelem.duration;
      }
      this.telemetry = solveBlockPlankAtTime(this.config, this.currentTime);
    }
    this.applyGeometryState();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setPlayback(playing: boolean, speed: number): void {
    if (playing && this.sweepActive) {
      this.stopForceSweep(true);
    }
    this.playing = playing;
    this.playbackSpeed = speed;
    if (playing && this.currentTime >= this.telemetry.duration - 1e-4) {
      this.currentTime = 0;
      this.telemetry = solveBlockPlankAtTime(this.config, 0);
      this.applyGeometryState();
      this.callbacks.onTelemetry(this.telemetry);
    }
  }

  public startForceSweep(): void {
    this.playing = false;
    this.currentTime = 0;
    this.sweepActive = true;
    this.sweepElapsed = 0;
    this.sweepAtCritical = false;
    this.sweepXA = 0;
    this.sweepXB = 0;
    this.sweepVA = 0;
    this.sweepVB = 0;
    this.lastSweepForceEmit = -1;
    this.config = { ...this.config, forceN: 0 };
    this.telemetry = solveBlockPlankAtTime(this.config, 0);
    this.applyGeometryState();
    this.callbacks.onForceSweepUpdate?.(0, false);
    this.callbacks.onTelemetry(this.telemetry);
  }

  public stopForceSweep(notify = false): void {
    if (!this.sweepActive) return;
    this.sweepActive = false;
    this.sweepAtCritical = false;
    this.applyGeometryState();
    if (notify) {
      this.callbacks.onForceSweepEnd?.();
    }
  }

  public seekTime(t: number): void {
    if (this.sweepActive) {
      this.stopForceSweep(true);
    }
    this.currentTime = Math.max(0, t);
    this.telemetry = solveBlockPlankAtTime(this.config, this.currentTime);
    this.currentTime = this.telemetry.time;
    this.applyGeometryState();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setCameraPreset(presetId: BlockPlankCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.sweepActive) {
      const SWEEP_DURATION = 6.0;
      this.sweepElapsed = Math.min(SWEEP_DURATION, this.sweepElapsed + dt);
      const u = this.sweepElapsed / SWEEP_DURATION;

      const baseDyn = evaluateDynamicsAtForce(this.config, 0);
      const f2 = Math.min(FORCE_MAX_N - 0.5, Math.max(1.0, baseDyn.f2N));
      const fEnd = Math.min(FORCE_MAX_N, Math.max(8.0, f2 + 3.0));

      let nextF = 0;
      let atCritical = false;
      if (u <= 0.42) {
        nextF = (u / 0.42) * f2;
      } else if (u <= 0.56) {
        nextF = f2;
        atCritical = true;
      } else {
        nextF = f2 + ((u - 0.56) / 0.44) * (fEnd - f2);
      }

      const roundedF = Math.round(nextF * 10) / 10;
      this.sweepAtCritical = atCritical;
      this.config = { ...this.config, forceN: roundedF };

      const dyn = evaluateDynamicsAtForce(this.config, nextF);
      const lAvail = computeAvailableSlideM(this.config.plankLengthM);
      const maxTravel = computeMaxPlankTravelM(this.config.plankLengthM);
      const dtSim = dt * 0.28;

      if (this.sweepXB < maxTravel) {
        if (dyn.regime === 'together' || dyn.regime === 'static') {
          this.sweepVA += dyn.aA * dtSim;
          this.sweepVB = this.sweepVA;
          this.sweepXA += this.sweepVA * dtSim;
          this.sweepXB = this.sweepXA;
        } else {
          this.sweepVA += dyn.aA * dtSim;
          this.sweepVB += dyn.aB * dtSim;
          this.sweepXA += this.sweepVA * dtSim;
          this.sweepXB += this.sweepVB * dtSim;
        }
        if (this.sweepXB > maxTravel) {
          const excess = this.sweepXB - maxTravel;
          this.sweepXB = maxTravel;
          this.sweepXA = Math.max(0, this.sweepXA - excess);
        }
        if (this.sweepXB - this.sweepXA > lAvail * 0.92) {
          this.sweepXA = this.sweepXB - lAvail * 0.92;
        }
      }

      const xRel = Math.max(0, this.sweepXB - this.sweepXA);
      const heatQ = this.config.mu1 * this.config.blockMassKg * this.config.gravity * xRel;

      this.telemetry = {
        ...dyn,
        time: this.sweepElapsed,
        duration: SWEEP_DURATION,
        xADisp: this.sweepXA,
        xBDisp: this.sweepXB,
        vA: this.sweepVA,
        vB: this.sweepVB,
        xRel,
        lAvail,
        heatQ,
        slippedOff: xRel >= lAvail - 1e-3,
      };

      this.applyGeometryState();
      if (now - this.lastTelemetryEmit >= 33 || roundedF !== this.lastSweepForceEmit || u >= 1) {
        this.lastTelemetryEmit = now;
        this.lastSweepForceEmit = roundedF;
        this.callbacks.onForceSweepUpdate?.(roundedF, atCritical);
        this.callbacks.onTelemetry(this.telemetry);
      }

      if (u >= 1) {
        this.sweepActive = false;
        this.sweepAtCritical = false;
        this.applyGeometryState();
        this.callbacks.onForceSweepEnd?.();
      }
    } else if (this.playing) {
      this.currentTime += dt * this.playbackSpeed;
      const nextTelem = solveBlockPlankAtTime(this.config, this.currentTime);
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
    this.plankFrontTex?.dispose();
    this.plankPadTex?.dispose();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
