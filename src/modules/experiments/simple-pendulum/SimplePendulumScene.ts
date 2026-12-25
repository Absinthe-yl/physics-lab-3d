import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  buildInitialTelemetry,
  clampReleaseAngle,
  computeEffectiveLength,
  computeMeasuredG,
  computePendulumForces,
  computeTheoreticalPeriod,
  FIXED_PHYSICS_DT,
  stepPendulumRK4,
} from './physics';
import {
  createPendulumNameplateTexture,
  createProtractorTexture,
  createVerticalRulerTexture,
} from './textures';
import {
  MAX_RELEASE_ANGLE_DEG,
  RULER_MAX_LENGTH_M,
  SIMPLE_PENDULUM_CAMERA_PRESETS,
  SimplePendulumCameraPresetId,
  SimplePendulumConfig,
  SimplePendulumTelemetry,
} from './types';

const SCALE = 3.4; // 1 physical meter = 3.4 world units
const PIVOT_Y = 4.42;
const BOB_VISUAL_RADIUS = 0.115;
const COLUMN_X = -1.24;
const COLUMN_Z = -0.18;
const RULER_TOP_MARGIN = 0.22;

export interface SimplePendulumLabels {
  pivot: ProjectedPoint;
  angle: ProjectedPoint;
  photogate: ProjectedPoint;
  mg: ProjectedPoint;
  tension: ProjectedPoint;
  restoring: ProjectedPoint;
}

export interface SimplePendulumCallbacks {
  onTelemetry: (telemetry: SimplePendulumTelemetry) => void;
  onLabels: (labels: SimplePendulumLabels) => void;
  onReleaseAngleChange: (angleDeg: number) => void;
}

interface SculptedArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
}

function createSculptedArrow(colorHex: number): SculptedArrow {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.3,
    metalness: 0.18,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.024, 0.024, 1, 16);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.068, 0.19, 18);
  headGeo.translate(0, 0.095, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);
  group.visible = false;

  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const norm = new THREE.Vector3();

  return {
    group,
    shaft,
    head,
    setVector(origin, dir, length) {
      if (length < 0.08) {
        group.visible = false;
        return;
      }
      group.visible = true;
      group.position.copy(origin);
      norm.copy(dir).normalize();
      quat.setFromUnitVectors(up, norm);
      group.quaternion.copy(quat);

      const headLen = Math.min(0.19, length * 0.42);
      const shaftLen = Math.max(0.02, length - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.19, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

export class SimplePendulumScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: SimplePendulumConfig;
  private callbacks: SimplePendulumCallbacks;

  // Dynamic pendulum meshes
  private wireMesh!: THREE.Mesh;
  private bobGroup = new THREE.Group();
  private bobMat!: THREE.MeshStandardMaterial;
  private bobHaloMesh!: THREE.Mesh;
  private bobHitbox!: THREE.Mesh;

  // Ruler cursor & adjustable optical photogate
  private rulerCursorGroup = new THREE.Group();
  private photogateHeadGroup = new THREE.Group();
  private photogateStemMesh!: THREE.Mesh;
  private photogateLedMat!: THREE.MeshStandardMaterial;
  private photogateBeamMat!: THREE.MeshBasicMaterial;

  // Force vectors
  private arrowMg!: SculptedArrow;
  private arrowT!: SculptedArrow;
  private arrowF!: SculptedArrow;

  // Simulation state
  private theta = 0;
  private omega = 0;
  private isSwinging = true;
  private isDragging = false;
  private hoveredBob = false;
  private physicsAccumulator = 0;

  // Photogate stopwatch state
  private isMeasuring = false;
  private timingStarted = false;
  private triggerSign = 0;
  private cycleCount = 0;
  private completedElapsedS = 0;
  private liveStopwatchS = 0;
  private measuredPeriodS: number | null = null;
  private measuredG: number | null = null;
  private photogateFlash = 0;

  // Pointer & drag state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private pointerDownOnCanvas = false;

  // Reusable math temporaries
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly pivotPos = new THREE.Vector3(0, PIVOT_Y, 0);
  private readonly bobPos = new THREE.Vector3();
  private readonly wireEndPos = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpHit = new THREE.Vector3();
  private readonly mgLabelPos = new THREE.Vector3();
  private readonly tLabelPos = new THREE.Vector3();
  private readonly fLabelPos = new THREE.Vector3();
  private readonly angleLabelPos = new THREE.Vector3();
  private readonly photogateLabelPos = new THREE.Vector3();

  private rafId = 0;
  private lastTs = 0;
  private lastTelemetryEmitTs = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: SimplePendulumConfig,
    callbacks: SimplePendulumCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.theta = (this.config.releaseAngleDeg * Math.PI) / 180;
    this.omega = 0;

    this.stage = createStudioStage(container, {
      fov: 33,
      shadowExtent: 9,
      gridSize: 72,
      gridDivisions: 72,
    });

    const anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      SIMPLE_PENDULUM_CAMERA_PRESETS,
      'front',
      {
        minDistance: 2.8,
        maxDistance: 20,
        minHorizontalHalfSpan: 2.2,
      }
    );

    this.buildStandAndRuler(anisotropy);
    this.buildProtractor(anisotropy);
    this.buildPendulumAssembly();
    this.buildPhotogate();
    this.buildForceVectors();

    this.bindEvents();
    this.syncVisuals();
    this.emitTelemetry(true);

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  private buildStandAndRuler(anisotropy: number): void {
    const baseW = 3.35;
    const baseH = 0.24;
    const baseD = 1.65;
    const baseCenterX = -0.35;
    const baseCenterZ = -0.1;

    // Dark rubber foot plinth
    const plinth = new THREE.Mesh(
      new RoundedBoxGeometry(baseW + 0.1, 0.06, baseD + 0.1, 3, 0.025),
      new THREE.MeshStandardMaterial({ color: '#1e2430', roughness: 0.65, metalness: 0.25 })
    );
    plinth.position.set(baseCenterX, 0.03, baseCenterZ);
    plinth.receiveShadow = true;
    this.stage.scene.add(plinth);

    // Heavy machined anodized iron stand base
    const ironMat = new THREE.MeshStandardMaterial({
      color: '#2d3748',
      roughness: 0.42,
      metalness: 0.62,
    });
    const baseBody = new THREE.Mesh(
      new RoundedBoxGeometry(baseW, baseH, baseD, 4, 0.04),
      ironMat
    );
    baseBody.position.set(baseCenterX, 0.06 + baseH / 2, baseCenterZ);
    baseBody.castShadow = true;
    baseBody.receiveShadow = true;
    this.stage.scene.add(baseBody);

    // Engraved 3D dark anodized nameplate with STRICT 1:1 aspect ratio ("单摆实验仪" ONLY)
    const plateW = 1.32;
    const plateH = 0.22;
    const plateTex = createPendulumNameplateTexture(plateW, plateH, anisotropy);
    const plateSideMat = new THREE.MeshStandardMaterial({
      color: '#1b222d',
      roughness: 0.45,
      metalness: 0.35,
    });
    const plateFrontMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.38,
      metalness: 0.22,
    });
    const nameplate = new THREE.Mesh(
      new THREE.BoxGeometry(plateW, plateH, 0.04),
      [plateSideMat, plateSideMat, plateSideMat, plateSideMat, plateFrontMat, plateSideMat]
    );
    nameplate.position.set(baseCenterX, 0.06 + baseH / 2, baseCenterZ + baseD / 2 + 0.02);
    this.stage.scene.add(nameplate);

    // Machined column mounting flange
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.32, 0.1, 24),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.32, metalness: 0.72 })
    );
    flange.position.set(COLUMN_X, 0.35, COLUMN_Z);
    flange.castShadow = true;
    this.stage.scene.add(flange);

    // Tall vertical graduated ruler column (0.00 m to 1.20 m, strict 1:1 texture)
    const rulerW = 0.34;
    const rulerH = RULER_TOP_MARGIN + RULER_MAX_LENGTH_M * SCALE + 0.08; // 4.38
    const rulerD = 0.18;
    const rulerTex = createVerticalRulerTexture(
      rulerW,
      rulerH,
      RULER_MAX_LENGTH_M,
      SCALE,
      RULER_TOP_MARGIN,
      anisotropy
    );
    const colSideMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.38,
      metalness: 0.65,
    });
    const rulerFrontMat = new THREE.MeshStandardMaterial({
      map: rulerTex,
      roughness: 0.42,
      metalness: 0.14,
    });
    const rulerColumn = new THREE.Mesh(
      new THREE.BoxGeometry(rulerW, rulerH, rulerD),
      [colSideMat, colSideMat, colSideMat, colSideMat, rulerFrontMat, colSideMat]
    );
    const rulerTopY = PIVOT_Y + RULER_TOP_MARGIN;
    rulerColumn.position.set(COLUMN_X, rulerTopY - rulerH / 2, COLUMN_Z);
    rulerColumn.castShadow = true;
    rulerColumn.receiveShadow = true;
    this.stage.scene.add(rulerColumn);

    // Sliding vernier length cursor on the ruler column
    const cursorBody = new THREE.Mesh(
      new RoundedBoxGeometry(rulerW + 0.08, 0.07, rulerD + 0.06, 2, 0.015),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.36, metalness: 0.6 })
    );
    const cursorNeedle = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.016, 0.02),
      new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.3, metalness: 0.2 })
    );
    cursorNeedle.position.set(rulerW / 2 + 0.05, 0, rulerD / 2 + 0.02);
    this.rulerCursorGroup.add(cursorBody, cursorNeedle);
    this.rulerCursorGroup.position.set(COLUMN_X, PIVOT_Y - 0.72 * SCALE, COLUMN_Z);
    this.stage.scene.add(this.rulerCursorGroup);

    // Top cantilevered cross-arm extending from column to suspension point O
    const armMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.34,
      metalness: 0.72,
    });
    const armLen = Math.abs(COLUMN_X) + 0.32;
    const crossArm = new THREE.Mesh(
      new RoundedBoxGeometry(armLen, 0.14, 0.2, 3, 0.03),
      armMat
    );
    crossArm.position.set(COLUMN_X + armLen / 2 - 0.16, PIVOT_Y + 0.16, COLUMN_Z);
    crossArm.castShadow = true;
    this.stage.scene.add(crossArm);

    // Forward clamp neck bringing suspension chuck out to z = 0
    const neck = new THREE.Mesh(
      new RoundedBoxGeometry(0.22, 0.14, Math.abs(COLUMN_Z) + 0.16, 3, 0.025),
      armMat
    );
    neck.position.set(0, PIVOT_Y + 0.16, COLUMN_Z / 2);
    neck.castShadow = true;
    this.stage.scene.add(neck);

    // Machined brass clamp chuck at suspension point O
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a64a',
      roughness: 0.24,
      metalness: 0.82,
    });
    const chuckCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.095, 0.14, 24),
      brassMat
    );
    chuckCollar.position.set(0, PIVOT_Y + 0.05, 0);
    chuckCollar.castShadow = true;
    this.stage.scene.add(chuckCollar);

    const chuckTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.025, 0.07, 20),
      brassMat
    );
    chuckTip.position.set(0, PIVOT_Y - 0.015, 0);
    this.stage.scene.add(chuckTip);

    // Knurled brass thumbscrew on the side of the clamp
    const thumbScrew = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.18, 20),
      brassMat
    );
    thumbScrew.rotation.z = Math.PI / 2;
    thumbScrew.position.set(0.14, PIVOT_Y + 0.08, 0);
    this.stage.scene.add(thumbScrew);
  }

  private buildProtractor(anisotropy: number): void {
    const worldW = 2.0;
    const worldH = 1.9;
    const arcRadius = 1.56;
    const pivotFromTop = 0.12;

    const tex = createProtractorTexture(worldW, worldH, arcRadius, pivotFromTop, anisotropy);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldH), mat);
    plane.position.set(0, PIVOT_Y - (worldH / 2 - pivotFromTop), -0.055);
    this.stage.scene.add(plane);

    // Subtle vertical plumb reference line from O downward
    const plumbGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, PIVOT_Y, -0.04),
      new THREE.Vector3(0, PIVOT_Y - 1.72, -0.04),
    ]);
    const plumbMat = new THREE.LineDashedMaterial({
      color: '#94a3b8',
      dashSize: 0.06,
      gapSize: 0.05,
      transparent: true,
      opacity: 0.72,
    });
    const plumbLine = new THREE.Line(plumbGeo, plumbMat);
    plumbLine.computeLineDistances();
    this.stage.scene.add(plumbLine);
  }

  private buildPendulumAssembly(): void {
    // Taut 3D cylindrical pendulum wire (never 1px line)
    const wireGeo = new THREE.CylinderGeometry(0.01, 0.01, 1, 12);
    const wireMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.35,
      metalness: 0.78,
    });
    this.wireMesh = new THREE.Mesh(wireGeo, wireMat);
    this.wireMesh.castShadow = true;
    this.stage.scene.add(this.wireMesh);

    // Polished chrome-steel pendulum bob (R = 2.0 cm physical)
    this.bobMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.1,
      metalness: 0.94,
    });
    const bobMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BOB_VISUAL_RADIUS, 36, 36),
      this.bobMat
    );
    bobMesh.castShadow = true;
    bobMesh.receiveShadow = true;
    this.bobGroup.add(bobMesh);

    // Tiny brass screw-in suspension eyelet at the top of the bob
    const eyelet = new THREE.Mesh(
      new THREE.TorusGeometry(0.026, 0.008, 12, 20),
      new THREE.MeshStandardMaterial({ color: '#d4a64a', roughness: 0.25, metalness: 0.85 })
    );
    eyelet.position.set(0, BOB_VISUAL_RADIUS + 0.014, 0);
    this.bobGroup.add(eyelet);

    // Subtle golden interactive highlight halo (visible on hover/drag)
    this.bobHaloMesh = new THREE.Mesh(
      new THREE.TorusGeometry(BOB_VISUAL_RADIUS + 0.045, 0.011, 12, 36),
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.85,
      })
    );
    this.bobHaloMesh.visible = false;
    this.bobGroup.add(this.bobHaloMesh);

    // Generous invisible hitbox for effortless 3D grabbing
    this.bobHitbox = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.bobGroup.add(this.bobHitbox);

    this.stage.scene.add(this.bobGroup);
  }

  private buildPhotogate(): void {
    // Telescoping support stem behind the lowest equilibrium point
    const stemMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.3,
      metalness: 0.8,
    });
    const stemGeo = new THREE.CylinderGeometry(0.028, 0.032, 1, 16);
    stemGeo.translate(0, 0.5, 0);
    this.photogateStemMesh = new THREE.Mesh(stemGeo, stemMat);
    this.photogateStemMesh.position.set(0, 0.3, -0.34);
    this.photogateStemMesh.castShadow = true;
    this.stage.scene.add(this.photogateStemMesh);

    // U-shaped optical photogate straddling z = -0.22 .. +0.22 at lowest point
    const gateMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.38,
      metalness: 0.52,
    });

    // Rear bridge connecting to stem
    const bridge = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.14, 0.14, 2, 0.02), gateMat);
    bridge.position.set(0, 0, -0.3);
    this.photogateHeadGroup.add(bridge);

    // Lower U-bar underneath the bob's swing path (y = -0.22 relative to bob center)
    const lowerBar = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.07, 0.52, 2, 0.015), gateMat);
    lowerBar.position.set(0, -0.21, -0.04);
    this.photogateHeadGroup.add(lowerBar);

    // Rear and front optical sensor towers
    const rearArm = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.26, 0.08, 2, 0.015), gateMat);
    rearArm.position.set(0, -0.09, -0.23);
    const frontArm = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.26, 0.08, 2, 0.015), gateMat);
    frontArm.position.set(0, -0.09, 0.21);
    this.photogateHeadGroup.add(rearArm, frontArm);

    // Ruby optical beam across the U-gate
    this.photogateBeamMat = new THREE.MeshBasicMaterial({
      color: '#f43f5e',
      transparent: true,
      opacity: 0.45,
    });
    const beamGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.4, 8);
    beamGeo.rotateX(Math.PI / 2);
    const beam = new THREE.Mesh(beamGeo, this.photogateBeamMat);
    beam.position.set(0, 0, -0.01);
    this.photogateHeadGroup.add(beam);

    // Optical trigger LED on top of front sensor arm
    this.photogateLedMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 0.15,
      roughness: 0.2,
      metalness: 0.1,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 16), this.photogateLedMat);
    led.position.set(0, 0.055, 0.21);
    this.photogateHeadGroup.add(led);

    this.stage.scene.add(this.photogateHeadGroup);
  }

  private buildForceVectors(): void {
    this.arrowMg = createSculptedArrow(0x1e293b); // Charcoal mg
    this.arrowT = createSculptedArrow(0x2563eb); // Cobalt T
    this.arrowF = createSculptedArrow(0xbe123c); // Crimson F回
    this.stage.scene.add(this.arrowMg.group, this.arrowT.group, this.arrowF.group);
  }

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.bobHitbox, false);
    if (hits.length > 0) {
      this.isDragging = true;
      this.isSwinging = false;
      this.omega = 0;
      this.resetMeasurementInternal(false);
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.syncVisuals();
      this.emitTelemetry(true);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    if (this.isDragging) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpHit)) {
        const dx = this.tmpHit.x;
        const dy = Math.max(0.15, PIVOT_Y - this.tmpHit.y);
        const rawAngleRad = Math.atan2(dx, dy);
        const maxRad = (MAX_RELEASE_ANGLE_DEG * Math.PI) / 180;
        this.theta = Math.max(-maxRad, Math.min(maxRad, rawAngleRad));
        this.omega = 0;
        this.syncVisuals();
        this.emitTelemetry(true);
      }
      return;
    }

    const hits = this.raycaster.intersectObject(this.bobHitbox, false);
    const over = hits.length > 0;
    if (over !== this.hoveredBob) {
      this.hoveredBob = over;
      this.stage.renderer.domElement.style.cursor = over ? 'grab' : 'default';
      this.bobHaloMesh.visible = over;
    }
  };

  private onPointerUp = (): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (this.isDragging) {
      this.isDragging = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = this.hoveredBob ? 'grab' : 'default';

      const absDeg = Math.abs((this.theta * 180) / Math.PI);
      const clampedDeg = clampReleaseAngle(absDeg < 1.5 ? this.config.releaseAngleDeg : absDeg);
      const sign = this.theta < 0 ? -1 : 1;
      this.theta = sign * ((clampedDeg * Math.PI) / 180);
      this.omega = 0;
      this.isSwinging = true;
      this.config.releaseAngleDeg = Math.round(clampedDeg * 10) / 10;

      this.callbacks.onReleaseAngleChange(this.config.releaseAngleDeg);
      this.syncVisuals();
      this.emitTelemetry(true);
    }
  };

  private onResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  public updateConfig(next: SimplePendulumConfig): void {
    const lengthChanged = Math.abs(next.stringLengthM - this.config.stringLengthM) > 1e-5;
    const gravityChanged = Math.abs(next.gravity - this.config.gravity) > 1e-5;
    const angleChanged =
      !this.isDragging && Math.abs(next.releaseAngleDeg - this.config.releaseAngleDeg) > 0.05;

    this.config = { ...next };

    if (lengthChanged || gravityChanged) {
      this.resetMeasurementInternal(this.isMeasuring);
    }
    if (angleChanged) {
      this.theta = (this.config.releaseAngleDeg * Math.PI) / 180;
      this.omega = 0;
      this.isSwinging = true;
      this.resetMeasurementInternal(this.isMeasuring);
    }

    this.syncVisuals();
    this.emitTelemetry(true);
  }

  public releaseFromAngle(angleDeg?: number): void {
    const deg = clampReleaseAngle(angleDeg ?? this.config.releaseAngleDeg);
    this.config.releaseAngleDeg = deg;
    this.theta = (deg * Math.PI) / 180;
    this.omega = 0;
    this.isSwinging = true;
    this.resetMeasurementInternal(this.isMeasuring);
    this.syncVisuals();
    this.emitTelemetry(true);
  }

  public toggleMeasurement(): void {
    if (this.isMeasuring) {
      this.isMeasuring = false;
      this.emitTelemetry(true);
      return;
    }
    if (!this.isSwinging || (Math.abs(this.theta) < 0.01 && Math.abs(this.omega) < 0.01)) {
      this.theta = (this.config.releaseAngleDeg * Math.PI) / 180;
      this.omega = 0;
      this.isSwinging = true;
    }
    this.resetMeasurementInternal(true);
    this.emitTelemetry(true);
  }

  private resetMeasurementInternal(keepMeasuring: boolean): void {
    this.isMeasuring = keepMeasuring;
    this.timingStarted = false;
    this.triggerSign = 0;
    this.cycleCount = 0;
    this.completedElapsedS = 0;
    this.liveStopwatchS = 0;
    this.measuredPeriodS = null;
    this.measuredG = null;
  }

  public setCameraPreset(presetId: SimplePendulumCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private stepPhysics(frameDt: number): void {
    if (this.isDragging || !this.isSwinging) return;

    const L = computeEffectiveLength(this.config.stringLengthM, this.config.bobRadiusM);
    this.physicsAccumulator = Math.min(0.1, this.physicsAccumulator + frameDt);

    while (this.physicsAccumulator >= FIXED_PHYSICS_DT) {
      const prevTheta = this.theta;
      const next = stepPendulumRK4(
        { theta: this.theta, omega: this.omega },
        L,
        this.config.gravity,
        FIXED_PHYSICS_DT
      );
      this.theta = next.theta;
      this.omega = next.omega;
      this.physicsAccumulator -= FIXED_PHYSICS_DT;

      if (this.isMeasuring && this.timingStarted) {
        this.liveStopwatchS += FIXED_PHYSICS_DT;
      }

      // Detect lowest-point crossing (θ = 0)
      const crossedPos = prevTheta <= 0 && this.theta > 0;
      const crossedNeg = prevTheta >= 0 && this.theta < 0;
      if (crossedPos || crossedNeg) {
        const denom = Math.abs(this.theta - prevTheta);
        const alpha = denom > 1e-12 ? Math.abs(prevTheta) / denom : 0.5;
        const dirSign = crossedPos ? 1 : -1;

        this.photogateFlash = 1.0;

        if (this.isMeasuring) {
          if (!this.timingStarted) {
            this.timingStarted = true;
            this.triggerSign = dirSign;
            this.liveStopwatchS = (1 - alpha) * FIXED_PHYSICS_DT;
          } else if (dirSign === this.triggerSign) {
            // Exact sub-step period boundary!
            const exactElapsed = this.liveStopwatchS - (1 - alpha) * FIXED_PHYSICS_DT;
            this.cycleCount += 1;
            this.completedElapsedS = exactElapsed;
            this.measuredPeriodS = exactElapsed / this.cycleCount;
            this.measuredG = computeMeasuredG(L, this.measuredPeriodS);
          }
        }
      }
    }
  }

  private syncVisuals(): void {
    const L = computeEffectiveLength(this.config.stringLengthM, this.config.bobRadiusM);
    const lenWorld = L * SCALE;

    // Bob center position
    const bx = Math.sin(this.theta) * lenWorld;
    const by = PIVOT_Y - Math.cos(this.theta) * lenWorld;
    this.bobPos.set(bx, by, 0);
    this.bobGroup.position.copy(this.bobPos);
    this.bobGroup.rotation.z = this.theta;

    // Highlight halo while dragging or hovering
    this.bobHaloMesh.visible = this.isDragging || this.hoveredBob;
    this.bobMat.emissive.setHex(this.isDragging ? 0x332200 : 0x000000);
    this.bobMat.emissiveIntensity = this.isDragging ? 0.35 : 0;

    // Taut pendulum wire from O to bob top eyelet
    this.tmpDir.subVectors(this.bobPos, this.pivotPos);
    const fullDist = this.tmpDir.length();
    const wireLen = Math.max(0.05, fullDist - BOB_VISUAL_RADIUS - 0.015);
    this.tmpDir.normalize();
    this.wireEndPos.copy(this.pivotPos).addScaledVector(this.tmpDir, wireLen);

    this.wireMesh.position.copy(this.pivotPos).addScaledVector(this.tmpDir, wireLen * 0.5);
    this.wireMesh.scale.set(1, wireLen, 1);
    this.wireMesh.quaternion.setFromUnitVectors(this.upVec, this.tmpDir);

    // Ruler vernier cursor & photogate track L_eff height smoothly
    const lowestY = PIVOT_Y - lenWorld;
    this.rulerCursorGroup.position.set(COLUMN_X, lowestY, COLUMN_Z);
    this.photogateHeadGroup.position.set(0, lowestY, 0);
    const stemHeight = Math.max(0.1, lowestY - 0.3);
    this.photogateStemMesh.scale.set(1, stemHeight, 1);

    // Photogate optical LED & beam pulse
    this.photogateLedMat.emissiveIntensity = 0.15 + this.photogateFlash * 2.4;
    this.photogateBeamMat.opacity = 0.35 + this.photogateFlash * 0.6;

    // 3D Sculpted Force Vectors (mg, T, F回)
    if (this.config.showForces) {
      const forces = computePendulumForces(
        this.theta,
        this.omega,
        L,
        this.config.bobMassKg,
        this.config.gravity
      );
      const origin = this.tmpVec.set(bx, by, 0.14);
      const baseLen = 1.05;

      // Gravity mg (straight down)
      this.tmpDir.set(0, -1, 0);
      this.arrowMg.setVector(origin, this.tmpDir, baseLen);
      this.mgLabelPos.copy(origin).addScaledVector(this.tmpDir, baseLen + 0.18);

      // String tension T (toward O)
      const tLen = baseLen * (forces.tensionN / Math.max(1e-6, forces.mgN));
      this.tmpDir.set(-Math.sin(this.theta), Math.cos(this.theta), 0);
      this.arrowT.setVector(origin, this.tmpDir, tLen);
      this.tLabelPos.copy(origin).addScaledVector(this.tmpDir, tLen + 0.18);

      // Tangential restoring force F回 = -mg sinθ e_θ
      const absSin = Math.abs(Math.sin(this.theta));
      if (absSin > 0.015) {
        const sign = this.theta >= 0 ? -1 : 1;
        this.tmpDir.set(sign * Math.cos(this.theta), sign * Math.sin(this.theta), 0);
        const fLen = Math.min(0.92, Math.max(0.24, baseLen * absSin * 2.5));
        this.arrowF.setVector(origin, this.tmpDir, fLen);
        this.fLabelPos.copy(origin).addScaledVector(this.tmpDir, fLen + 0.2);
      } else {
        this.arrowF.setVisible(false);
      }
    } else {
      this.arrowMg.setVisible(false);
      this.arrowT.setVisible(false);
      this.arrowF.setVisible(false);
    }

    // Label anchors
    this.angleLabelPos.set(
      Math.sin(this.theta * 0.5) * 1.12,
      PIVOT_Y - Math.cos(this.theta * 0.5) * 1.12,
      0.08
    );
    this.photogateLabelPos.set(0.58, lowestY - 0.18, 0.16);
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const dom = this.container;
    const hidden: ProjectedPoint = { x: 0, y: 0, visible: false };
    const showF = this.config.showForces;
    const showRestoring = showF && Math.abs(Math.sin(this.theta)) > 0.015;

    this.callbacks.onLabels({
      pivot: projectWorldToScreen(
        this.tmpVec.set(0.32, PIVOT_Y + 0.16, 0.08),
        cam,
        dom
      ),
      angle:
        Math.abs(this.theta) > 0.025
          ? projectWorldToScreen(this.angleLabelPos, cam, dom)
          : hidden,
      photogate: projectWorldToScreen(this.photogateLabelPos, cam, dom),
      mg: showF ? projectWorldToScreen(this.mgLabelPos, cam, dom) : hidden,
      tension: showF ? projectWorldToScreen(this.tLabelPos, cam, dom) : hidden,
      restoring: showRestoring ? projectWorldToScreen(this.fLabelPos, cam, dom) : hidden,
    });
  }

  private emitTelemetry(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryEmitTs < 50) return; // ~20 Hz UI updates
    this.lastTelemetryEmitTs = now;

    const L = computeEffectiveLength(this.config.stringLengthM, this.config.bobRadiusM);
    const forces = computePendulumForces(
      this.theta,
      this.omega,
      L,
      this.config.bobMassKg,
      this.config.gravity
    );

    const telemetry: SimplePendulumTelemetry = {
      thetaRad: this.theta,
      thetaDeg: (this.theta * 180) / Math.PI,
      omegaRadS: this.omega,
      effectiveLengthM: L,
      isSwinging: this.isSwinging,
      isDragging: this.isDragging,
      isMeasuring: this.isMeasuring,
      cycleCount: this.cycleCount,
      completedElapsedS: this.completedElapsedS,
      liveStopwatchS: this.liveStopwatchS,
      measuredPeriodS: this.measuredPeriodS,
      theoreticalPeriodS: computeTheoreticalPeriod(L, this.config.gravity),
      measuredG: this.measuredG,
      mgN: forces.mgN,
      tensionN: forces.tensionN,
      restoringN: forces.restoringN,
      photogateFlash: this.photogateFlash,
    };
    this.callbacks.onTelemetry(telemetry);
  }

  private animate = (ts: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    this.photogateFlash = Math.max(0, this.photogateFlash - dt * 3.8);
    this.stepPhysics(dt);
    this.cameraRig.update(dt);
    this.syncVisuals();

    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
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

export { buildInitialTelemetry };
