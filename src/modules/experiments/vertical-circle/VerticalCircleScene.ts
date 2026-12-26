import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  buildTelemetry,
  sampleSimulationAtTime,
  simulateVerticalCircle,
} from './physics';
import { createAngleDialTexture, createNameplateTexture } from './textures';
import {
  GRAVITY_G,
  SPEED_MAX_MS,
  SPEED_MIN_MS,
  VERTICAL_CIRCLE_CAMERA_PRESETS,
  VerticalCircleCameraPresetId,
  VerticalCircleConfig,
  VerticalCircleSimulation,
  VerticalCircleTelemetry,
} from './types';

export interface VerticalCircleLabels {
  velocity: ProjectedPoint;
  tension: ProjectedPoint;
  gravity: ProjectedPoint;
  detachPoint: ProjectedPoint;
}

export interface VerticalCircleSceneCallbacks {
  onTelemetry: (t: VerticalCircleTelemetry) => void;
  onLabels: (labels: VerticalCircleLabels) => void;
  onDragAngle: (angleDeg: number) => void;
  onDragSpeed: (v0: number) => void;
  onTogglePlay: () => void;
  onPlaybackEnd: () => void;
}

const WORLD_SCALE = 1.15;
const PIVOT_Y = 2.48;
const PLINTH_H = 0.32;
const PLINTH_W = 4.6;
const PLINTH_D = 1.9;
const MAX_TRAIL_POINTS = 900;
const SLACK_SEGMENTS = 24;

interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

function createVectorArrow(color: string): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.3,
    metalness: 0.18,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 14);
  shaftGeo.rotateZ(-Math.PI / 2); // along +X
  shaftGeo.translate(0.5, 0, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.058, 0.16, 16);
  headGeo.rotateZ(-Math.PI / 2);
  headGeo.translate(0.08, 0, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);
  return { group, shaft, head, mat };
}

function updateVectorArrow2D(
  arrow: VectorArrow3D,
  originX: number,
  originY: number,
  originZ: number,
  dx: number,
  dy: number,
  length: number,
  visible: boolean
): void {
  const mag = Math.hypot(dx, dy);
  arrow.group.visible = visible && length > 0.06 && mag > 1e-5;
  if (!arrow.group.visible) return;
  arrow.group.position.set(originX, originY, originZ);
  arrow.group.rotation.z = Math.atan2(dy, dx);
  const shaftLen = Math.max(0.04, length - 0.16);
  arrow.shaft.scale.set(shaftLen, 1, 1);
  arrow.head.position.set(shaftLen, 0, 0);
}

export class VerticalCircleScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: VerticalCircleSceneCallbacks;

  private config: VerticalCircleConfig;
  private sim: VerticalCircleSimulation;
  private currentTime = 0;
  private playing = false;
  private playbackSpeed = 1;
  private rafId = 0;
  private lastFrameMs = 0;

  // Dynamic apparatus elements
  private dialMesh!: THREE.Mesh;
  private refCircleLine!: THREE.LineLoop;
  private trackGroup = new THREE.Group();
  private trackBuiltRadius = -1;

  // Constraint connectors
  private stringTautMesh!: THREE.Mesh;
  private stringSlackLine!: THREE.Line;
  private stringSlackPosAttr!: THREE.BufferAttribute;
  private rodGroup = new THREE.Group();
  private rodShaft!: THREE.Mesh;

  // Ball & interactive hit targets
  private ballGroup = new THREE.Group();
  private ballMesh!: THREE.Mesh;
  private ballHitMesh!: THREE.Mesh;
  private speedHandleGroup = new THREE.Group();
  private speedHandleHitMesh!: THREE.Mesh;

  // Vector arrows
  private velArrow!: VectorArrow3D;
  private tensionArrow!: VectorArrow3D;
  private gravityArrow!: VectorArrow3D;
  private electricArrow!: VectorArrow3D;

  // Equivalent field visuals
  private fieldGroup = new THREE.Group();
  private eqAxisLine!: THREE.Line;

  // Trajectory trails & detach marker
  private circleTrailLine!: THREE.Line;
  private circleTrailPosAttr!: THREE.BufferAttribute;
  private detachTrailLine!: THREE.Line;
  private detachTrailPosAttr!: THREE.BufferAttribute;
  private detachMarker!: THREE.Mesh;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragMode: 'none' | 'ball' | 'speed' = 'none';
  private pointerDownInCanvas = false;
  private pointerDownClient = { x: 0, y: 0 };
  private draggedBeyondClick = false;
  private lastTelemetryEmitMs = 0;

  // Reusable projection vectors
  private _vVel = new THREE.Vector3();
  private _vTen = new THREE.Vector3();
  private _vGrav = new THREE.Vector3();
  private _vDetach = new THREE.Vector3();
  private _vHit = new THREE.Vector3();

  private disposableTextures: THREE.Texture[] = [];

  constructor(
    container: HTMLElement,
    initialConfig: VerticalCircleConfig,
    callbacks: VerticalCircleSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.sim = simulateVerticalCircle(this.config);

    this.stage = createStudioStage(container, {
      fov: 34,
      shadowExtent: 7.5,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      VERTICAL_CIRCLE_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.5,
        maxDistance: 24,
        minHorizontalHalfSpan: 2.8,
      }
    );

    this.buildStaticApparatus();
    this.buildDynamicElements();
    this.rebuildTrackGeometry();
    this.rebuildTrailBuffers();
    this.syncVisuals(true);

    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  private worldRadius(): number {
    return this.config.radiusM * WORLD_SCALE;
  }

  private toWorldXY(xM: number, yM: number): { wx: number; wy: number } {
    return {
      wx: xM * WORLD_SCALE,
      wy: PIVOT_Y + yM * WORLD_SCALE,
    };
  }

  private buildStaticApparatus(): void {
    const { scene, renderer } = this.stage;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#2c3442',
      roughness: 0.42,
      metalness: 0.32,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.28,
      metalness: 0.78,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.34,
      metalness: 0.72,
    });

    // Heavy precision base plinth
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(PLINTH_W, PLINTH_H, PLINTH_D),
      plinthMat
    );
    plinth.position.set(0, PLINTH_H / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    // Subtle rubber leveling feet
    const footGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.04, 18);
    const footMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
    [
      [-PLINTH_W / 2 + 0.3, -PLINTH_D / 2 + 0.25],
      [PLINTH_W / 2 - 0.3, -PLINTH_D / 2 + 0.25],
      [-PLINTH_W / 2 + 0.3, PLINTH_D / 2 - 0.25],
      [PLINTH_W / 2 - 0.3, PLINTH_D / 2 - 0.25],
    ].forEach(([fx, fz]) => {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.02, fz);
      scene.add(foot);
    });

    // Dedicated 1:1 aspect ratio nameplate on front face of plinth
    const plateW = 2.4;
    const plateH = 0.22;
    const plateTex = createNameplateTexture(plateW, plateH, maxAniso);
    this.disposableTextures.push(plateTex);
    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.36,
        metalness: 0.2,
      })
    );
    plateMesh.position.set(0, PLINTH_H / 2, PLINTH_D / 2 + 0.006);
    scene.add(plateMesh);

    // Rear twin brushed-aluminum support stanchions (A-frame back stand)
    const stanchionH = PIVOT_Y - PLINTH_H + 0.22;
    const stanchionGeo = new THREE.BoxGeometry(0.14, stanchionH, 0.16);
    [-0.78, 0.78].forEach((sx) => {
      const col = new THREE.Mesh(stanchionGeo, aluminumMat);
      col.position.set(sx, PLINTH_H + stanchionH / 2, -0.64);
      col.castShadow = true;
      col.receiveShadow = true;
      scene.add(col);

      // Gusset foot flange
      const flange = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.08, 0.36),
        darkSteelMat
      );
      flange.position.set(sx, PLINTH_H + 0.04, -0.64);
      flange.castShadow = true;
      scene.add(flange);
    });

    // Horizontal cross-bridge housing at pivot height
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(1.82, 0.22, 0.24),
      darkSteelMat
    );
    bridge.position.set(0, PIVOT_Y, -0.64);
    bridge.castShadow = true;
    scene.add(bridge);

    // Cantilevered horizontal steel pivot axle (z = -0.66 to +0.12)
    const axleGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.78, 24);
    axleGeo.rotateX(Math.PI / 2);
    const axle = new THREE.Mesh(axleGeo, aluminumMat);
    axle.position.set(0, PIVOT_Y, -0.27);
    axle.castShadow = true;
    scene.add(axle);

    // Precision front bearing hub at (0, PIVOT_Y, 0)
    const hubGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.1, 28);
    hubGeo.rotateX(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, darkSteelMat);
    hub.position.set(0, PIVOT_Y, 0);
    hub.castShadow = true;
    scene.add(hub);

    const capGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.13, 20);
    capGeo.rotateX(Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, aluminumMat);
    cap.position.set(0, PIVOT_Y, 0.01);
    scene.add(cap);

    // 2K 1:1 circular angle dial disc behind pivot
    const dialTex = createAngleDialTexture(maxAniso);
    this.disposableTextures.push(dialTex);
    this.dialMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1, 96),
      new THREE.MeshStandardMaterial({
        map: dialTex,
        roughness: 0.62,
        metalness: 0.06,
      })
    );
    this.dialMesh.position.set(0, PIVOT_Y, -0.26);
    this.dialMesh.receiveShadow = true;
    scene.add(this.dialMesh);

    // Thin metallic backing rim behind the dial
    const rimMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1.015, 96),
      darkSteelMat
    );
    rimMesh.position.set(0, 0, -0.012);
    this.dialMesh.add(rimMesh);

    // Equivalent electric field visual arrows (background plane)
    this.buildElectricFieldVisuals();
    scene.add(this.fieldGroup);
  }

  private buildElectricFieldVisuals(): void {
    const amberMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.4,
      metalness: 0.1,
      transparent: true,
      opacity: 0.48,
    });

    const rows = [-1.25, -0.62, 0, 0.62, 1.25];
    rows.forEach((dy) => {
      const arrowG = new THREE.Group();
      const shaftGeo = new THREE.CylinderGeometry(0.014, 0.014, 3.4, 10);
      shaftGeo.rotateZ(-Math.PI / 2);
      const shaft = new THREE.Mesh(shaftGeo, amberMat);
      const headGeo = new THREE.ConeGeometry(0.055, 0.16, 12);
      headGeo.rotateZ(-Math.PI / 2);
      const head = new THREE.Mesh(headGeo, amberMat);
      head.position.set(1.78, 0, 0);
      arrowG.add(shaft, head);
      arrowG.position.set(0, PIVOT_Y + dy, -0.34);
      this.fieldGroup.add(arrowG);
    });

    // Dashed equivalent gravity axis line through pivot
    const eqGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -2.1, 0),
      new THREE.Vector3(0, 2.1, 0),
    ]);
    const eqMat = new THREE.LineDashedMaterial({
      color: '#d97706',
      dashSize: 0.1,
      gapSize: 0.07,
      transparent: true,
      opacity: 0.8,
    });
    this.eqAxisLine = new THREE.Line(eqGeo, eqMat);
    this.eqAxisLine.computeLineDistances();
    this.eqAxisLine.position.set(0, PIVOT_Y, -0.18);
    this.fieldGroup.add(this.eqAxisLine);
  }

  private buildDynamicElements(): void {
    const { scene } = this.stage;

    // Subtle reference circle outline
    const refPts: THREE.Vector3[] = [];
    const segs = 128;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      refPts.push(new THREE.Vector3(Math.sin(a), -Math.cos(a), 0));
    }
    const refGeo = new THREE.BufferGeometry().setFromPoints(refPts);
    this.refCircleLine = new THREE.LineLoop(
      refGeo,
      new THREE.LineBasicMaterial({
        color: '#94a3b8',
        transparent: true,
        opacity: 0.42,
      })
    );
    this.refCircleLine.position.set(0, PIVOT_Y, -0.02);
    scene.add(this.refCircleLine);

    // Track group (for 'track' mode)
    scene.add(this.trackGroup);

    // Taut string mesh (unit length cylinder along +Y from 0 to 1)
    const strGeo = new THREE.CylinderGeometry(0.014, 0.014, 1, 12);
    strGeo.translate(0, 0.5, 0);
    this.stringTautMesh = new THREE.Mesh(
      strGeo,
      new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.72,
        metalness: 0.08,
      })
    );
    this.stringTautMesh.castShadow = true;
    scene.add(this.stringTautMesh);

    // Slack sagging string curve when detached
    const slackArr = new Float32Array((SLACK_SEGMENTS + 1) * 3);
    this.stringSlackPosAttr = new THREE.BufferAttribute(slackArr, 3);
    const slackGeo = new THREE.BufferGeometry();
    slackGeo.setAttribute('position', this.stringSlackPosAttr);
    this.stringSlackLine = new THREE.Line(
      slackGeo,
      new THREE.LineDashedMaterial({
        color: '#94a3b8',
        dashSize: 0.06,
        gapSize: 0.04,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.stringSlackLine.visible = false;
    scene.add(this.stringSlackLine);

    // Rigid steel rod (for 'rod' mode)
    const rodGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 18);
    rodGeo.translate(0, 0.5, 0);
    this.rodShaft = new THREE.Mesh(
      rodGeo,
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.24,
        metalness: 0.84,
      })
    );
    this.rodShaft.castShadow = true;
    this.rodGroup.add(this.rodShaft);
    scene.add(this.rodGroup);

    // Ball assembly
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 32, 24),
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        roughness: 0.22,
        metalness: 0.45,
      })
    );
    this.ballMesh.castShadow = true;
    this.ballMesh.receiveShadow = true;

    // Equatorial metallic ring on ball for studio detail
    const eqRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.136, 0.012, 12, 36),
      new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.25,
        metalness: 0.82,
      })
    );
    this.ballMesh.add(eqRing);

    // Generous invisible hit sphere for direct 3D ball dragging
    this.ballHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 14, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.ballGroup.add(this.ballMesh, this.ballHitMesh);
    scene.add(this.ballGroup);

    // Draggable velocity tip handle (shown at t = 0)
    const gripMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 20, 16),
      new THREE.MeshStandardMaterial({
        color: '#1d4ed8',
        emissive: '#3b82f6',
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.3,
      })
    );
    const gripHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.012, 10, 28),
      new THREE.MeshBasicMaterial({
        color: '#60a5fa',
        transparent: true,
        opacity: 0.72,
      })
    );
    this.speedHandleHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.speedHandleGroup.add(gripMesh, gripHalo, this.speedHandleHitMesh);
    scene.add(this.speedHandleGroup);

    // 3D Vector Arrows
    this.velArrow = createVectorArrow('#2563eb');
    this.tensionArrow = createVectorArrow('#e11d48');
    this.gravityArrow = createVectorArrow('#475569');
    this.electricArrow = createVectorArrow('#d97706');
    scene.add(
      this.velArrow.group,
      this.tensionArrow.group,
      this.gravityArrow.group,
      this.electricArrow.group
    );

    // Glowing trajectory trails (circular arc + parabolic detachment arc)
    const circArr = new Float32Array(MAX_TRAIL_POINTS * 3);
    this.circleTrailPosAttr = new THREE.BufferAttribute(circArr, 3);
    const circGeo = new THREE.BufferGeometry();
    circGeo.setAttribute('position', this.circleTrailPosAttr);
    circGeo.setDrawRange(0, 0);
    this.circleTrailLine = new THREE.Line(
      circGeo,
      new THREE.LineBasicMaterial({
        color: '#3b82f6',
        transparent: true,
        opacity: 0.82,
      })
    );
    scene.add(this.circleTrailLine);

    const detArr = new Float32Array(MAX_TRAIL_POINTS * 3);
    this.detachTrailPosAttr = new THREE.BufferAttribute(detArr, 3);
    const detGeo = new THREE.BufferGeometry();
    detGeo.setAttribute('position', this.detachTrailPosAttr);
    detGeo.setDrawRange(0, 0);
    this.detachTrailLine = new THREE.Line(
      detGeo,
      new THREE.LineBasicMaterial({
        color: '#f97316',
        transparent: true,
        opacity: 0.92,
      })
    );
    scene.add(this.detachTrailLine);

    // Detachment point marker ring
    this.detachMarker = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.022, 12, 28),
      new THREE.MeshStandardMaterial({
        color: '#f97316',
        emissive: '#ea580c',
        emissiveIntensity: 0.35,
        roughness: 0.3,
      })
    );
    this.detachMarker.visible = false;
    scene.add(this.detachMarker);
  }

  private rebuildTrackGeometry(): void {
    const rw = this.worldRadius();
    if (Math.abs(this.trackBuiltRadius - rw) < 1e-4) return;
    this.trackBuiltRadius = rw;

    // Dispose previous children
    while (this.trackGroup.children.length > 0) {
      const child = this.trackGroup.children.pop()!;
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    }

    const gap = 0.165;
    const outerR = rw + gap;
    const innerR = Math.max(0.2, rw - gap);

    const railMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.84,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      roughness: 0.12,
      metalness: 0.05,
      transmission: 0.55,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    });

    // Twin front & rear rail rings for outer and inner tracks
    [-0.075, 0.075].forEach((dz) => {
      const outerRail = new THREE.Mesh(
        new THREE.TorusGeometry(outerR, 0.02, 14, 96),
        railMat
      );
      outerRail.position.set(0, PIVOT_Y, dz);
      outerRail.castShadow = true;
      this.trackGroup.add(outerRail);

      const innerRail = new THREE.Mesh(
        new THREE.TorusGeometry(innerR, 0.02, 14, 96),
        railMat
      );
      innerRail.position.set(0, PIVOT_Y, dz);
      innerRail.castShadow = true;
      this.trackGroup.add(innerRail);
    });

    // Translucent annular glass back-plate between inner and outer rails
    const glassBack = new THREE.Mesh(
      new THREE.RingGeometry(innerR, outerR, 96),
      glassMat
    );
    glassBack.position.set(0, PIVOT_Y, -0.09);
    this.trackGroup.add(glassBack);

    // 4 mounting brackets linking inner rail to rear cross-bridge
    const bracketMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.35,
      metalness: 0.7,
    });
    [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75].forEach((a) => {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.22, 12),
        bracketMat
      );
      post.rotation.x = Math.PI / 2;
      post.position.set(
        Math.sin(a) * innerR,
        PIVOT_Y - Math.cos(a) * innerR,
        -0.18
      );
      this.trackGroup.add(post);
    });
  }

  private rebuildTrailBuffers(): void {
    const samples = this.sim.samples;
    const total = samples.length;
    const stride = Math.max(1, Math.floor(total / MAX_TRAIL_POINTS));

    let cIdx = 0;
    let dIdx = 0;
    const cArr = this.circleTrailPosAttr.array as Float32Array;
    const dArr = this.detachTrailPosAttr.array as Float32Array;

    for (let i = 0; i < total; i += stride) {
      const s = samples[i];
      const { wx, wy } = this.toWorldXY(s.x, s.y);
      if (s.detached) {
        if (dIdx < MAX_TRAIL_POINTS) {
          dArr[dIdx * 3] = wx;
          dArr[dIdx * 3 + 1] = wy;
          dArr[dIdx * 3 + 2] = 0.015;
          dIdx++;
        }
      } else {
        if (cIdx < MAX_TRAIL_POINTS) {
          cArr[cIdx * 3] = wx;
          cArr[cIdx * 3 + 1] = wy;
          cArr[cIdx * 3 + 2] = 0.01;
          cIdx++;
        }
      }
    }

    this.circleTrailPosAttr.needsUpdate = true;
    this.detachTrailPosAttr.needsUpdate = true;
  }

  private updateTrailDrawRanges(time: number): void {
    const samples = this.sim.samples;
    const total = samples.length;
    const stride = Math.max(1, Math.floor(total / MAX_TRAIL_POINTS));

    let cCount = 0;
    let dCount = 0;
    for (let i = 0; i < total; i += stride) {
      const s = samples[i];
      if (s.time > time) break;
      if (s.detached) {
        if (dCount < MAX_TRAIL_POINTS) dCount++;
      } else {
        if (cCount < MAX_TRAIL_POINTS) cCount++;
      }
    }

    this.circleTrailLine.geometry.setDrawRange(0, cCount);
    this.detachTrailLine.geometry.setDrawRange(0, dCount);
  }

  private syncVisuals(emitTelemetryNow: boolean): void {
    const rw = this.worldRadius();
    const sample = sampleSimulationAtTime(this.sim, this.currentTime);
    const { wx, wy } = this.toWorldXY(sample.x, sample.y);

    // Scale angle dial & reference circle to match current radius R
    const dialScale = rw + 0.28;
    this.dialMesh.scale.set(dialScale, dialScale, 1);
    this.refCircleLine.scale.set(rw, rw, 1);
    this.refCircleLine.visible = this.config.mode !== 'track';

    // Track visibility
    this.trackGroup.visible = this.config.mode === 'track';

    // Equivalent electric field overlay
    const hasField = this.config.fieldRatio > 0.005;
    this.fieldGroup.visible = hasField;
    if (hasField) {
      this.eqAxisLine.rotation.z = this.sim.eqAngleRad;
    }

    // Ball position & subtle mass scaling
    const ballScale = 0.85 + ((this.config.massKg - 0.2) / 1.8) * 0.35;
    this.ballMesh.scale.setScalar(ballScale);
    this.ballGroup.position.set(wx, wy, 0);

    // Connector visuals (string / rod / track)
    const dx = wx;
    const dy = wy - PIVOT_Y;
    const dist = Math.hypot(dx, dy);

    if (this.config.mode === 'string') {
      this.rodGroup.visible = false;
      if (sample.onCircle) {
        this.stringTautMesh.visible = true;
        this.stringSlackLine.visible = false;
        this.stringTautMesh.position.set(0, PIVOT_Y, 0);
        this.stringTautMesh.scale.set(1, dist, 1);
        this.stringTautMesh.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
      } else {
        this.stringTautMesh.visible = false;
        this.stringSlackLine.visible = true;
        // Sagging quadratic Bezier curve between pivot and detached ball
        const slackSag = Math.max(0.12, (rw - dist) * 0.85 + 0.14);
        const midX = wx * 0.5;
        const midY = (PIVOT_Y + wy) * 0.5 - slackSag;
        const arr = this.stringSlackPosAttr.array as Float32Array;
        for (let i = 0; i <= SLACK_SEGMENTS; i++) {
          const u = i / SLACK_SEGMENTS;
          const inv = 1 - u;
          arr[i * 3] = inv * inv * 0 + 2 * inv * u * midX + u * u * wx;
          arr[i * 3 + 1] = inv * inv * PIVOT_Y + 2 * inv * u * midY + u * u * wy;
          arr[i * 3 + 2] = 0;
        }
        this.stringSlackPosAttr.needsUpdate = true;
        this.stringSlackLine.computeLineDistances();
      }
    } else if (this.config.mode === 'rod') {
      this.stringTautMesh.visible = false;
      this.stringSlackLine.visible = false;
      this.rodGroup.visible = true;
      this.rodGroup.position.set(0, PIVOT_Y, 0);
      this.rodShaft.scale.set(1, dist, 1);
      this.rodGroup.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
    } else {
      // 'track' mode
      this.stringTautMesh.visible = false;
      this.stringSlackLine.visible = false;
      this.rodGroup.visible = false;
    }

    // Vector arrows on ball
    const showVec = this.config.showVectors;
    const velLen = Math.min(1.65, Math.max(0.28, sample.speed * 0.14));
    updateVectorArrow2D(
      this.velArrow,
      wx,
      wy,
      0.06,
      sample.vx,
      sample.vy,
      velLen,
      showVec && sample.speed > 0.05
    );

    // Interactive velocity tip handle at t ~ 0 when paused
    const showSpeedHandle = !this.playing && this.currentTime < 0.015;
    this.speedHandleGroup.visible = showSpeedHandle;
    if (showSpeedHandle) {
      const vMag = Math.max(1e-5, Math.hypot(sample.vx, sample.vy));
      const handleDist = Math.max(0.42, velLen + 0.08);
      this.speedHandleGroup.position.set(
        wx + (sample.vx / vMag) * handleDist,
        wy + (sample.vy / vMag) * handleDist,
        0.08
      );
    }

    // Radial tension/support arrow
    const tensionAbs = Math.abs(sample.tensionN);
    const isOutwardSupport = sample.tensionN < 0;
    this.tensionArrow.mat.color.set(isOutwardSupport ? '#059669' : '#e11d48');
    // Inward direction from ball to pivot is (-dx, -dy); outward is (+dx, +dy)
    const tDirX = isOutwardSupport ? dx : -dx;
    const tDirY = isOutwardSupport ? dy : -dy;
    const tensionLen = Math.min(1.5, 0.24 + Math.sqrt(tensionAbs) * 0.22);
    updateVectorArrow2D(
      this.tensionArrow,
      wx,
      wy,
      0.06,
      tDirX,
      tDirY,
      tensionLen,
      showVec && sample.onCircle && tensionAbs > 0.08
    );

    // Gravity arrow mg (straight down)
    const mg = this.config.massKg * GRAVITY_G;
    const gravLen = Math.min(1.15, 0.34 + mg * 0.045);
    updateVectorArrow2D(this.gravityArrow, wx, wy, 0.05, 0, -1, gravLen, showVec);

    // Electric force arrow qE (horizontal rightward)
    const qE = mg * this.config.fieldRatio;
    const elecLen = Math.min(1.1, 0.26 + qE * 0.045);
    updateVectorArrow2D(
      this.electricArrow,
      wx,
      wy,
      0.05,
      1,
      0,
      elecLen,
      showVec && hasField
    );

    // Trajectory trail draw range & detach marker
    this.updateTrailDrawRanges(this.currentTime);
    const showDetachMarker =
      this.sim.hasDetached &&
      this.sim.detachTime !== null &&
      this.sim.detachX !== null &&
      this.sim.detachY !== null &&
      this.currentTime >= this.sim.detachTime;
    this.detachMarker.visible = showDetachMarker;
    if (showDetachMarker && this.sim.detachX !== null && this.sim.detachY !== null) {
      const dm = this.toWorldXY(this.sim.detachX, this.sim.detachY);
      this.detachMarker.position.set(dm.wx, dm.wy, 0.03);
    }

    // Emit 2D projected label positions every frame (60fps imperative DOM update)
    const { camera } = this.stage;
    const hiddenPt: ProjectedPoint = { x: 0, y: 0, visible: false };

    let velPt = hiddenPt;
    if (this.velArrow.group.visible) {
      const vm = Math.max(1e-5, Math.hypot(sample.vx, sample.vy));
      this._vVel.set(
        wx + (sample.vx / vm) * (velLen + 0.24),
        wy + (sample.vy / vm) * (velLen + 0.24),
        0.1
      );
      velPt = projectWorldToScreen(this._vVel, camera, this.container);
    }

    let tenPt = hiddenPt;
    if (this.tensionArrow.group.visible) {
      const tm = Math.max(1e-5, Math.hypot(tDirX, tDirY));
      this._vTen.set(
        wx + (tDirX / tm) * (tensionLen + 0.24),
        wy + (tDirY / tm) * (tensionLen + 0.24),
        0.1
      );
      tenPt = projectWorldToScreen(this._vTen, camera, this.container);
    } else if (showVec && sample.detached) {
      this._vTen.set(wx, wy + 0.34, 0.1);
      tenPt = projectWorldToScreen(this._vTen, camera, this.container);
    }

    let gravPt = hiddenPt;
    if (this.gravityArrow.group.visible) {
      this._vGrav.set(wx + 0.18, wy - gravLen - 0.16, 0.1);
      gravPt = projectWorldToScreen(this._vGrav, camera, this.container);
    }

    let detachPt = hiddenPt;
    if (showDetachMarker && this.sim.detachX !== null && this.sim.detachY !== null) {
      const dm = this.toWorldXY(this.sim.detachX, this.sim.detachY);
      this._vDetach.set(dm.wx, dm.wy + 0.28, 0.12);
      detachPt = projectWorldToScreen(this._vDetach, camera, this.container);
    }

    this.callbacks.onLabels({
      velocity: velPt,
      tension: tenPt,
      gravity: gravPt,
      detachPoint: detachPt,
    });

    const now = performance.now();
    if (emitTelemetryNow || now - this.lastTelemetryEmitMs > 32) {
      this.lastTelemetryEmitMs = now;
      this.callbacks.onTelemetry(buildTelemetry(this.sim, sample));
    }
  }

  public updateConfig(next: VerticalCircleConfig): void {
    const simChanged =
      next.mode !== this.config.mode ||
      next.radiusM !== this.config.radiusM ||
      next.massKg !== this.config.massKg ||
      next.v0 !== this.config.v0 ||
      next.releaseAngleDeg !== this.config.releaseAngleDeg ||
      next.fieldRatio !== this.config.fieldRatio;

    this.config = { ...next };

    if (simChanged) {
      this.sim = simulateVerticalCircle(this.config);
      this.rebuildTrackGeometry();
      this.rebuildTrailBuffers();
      if (this.currentTime > this.sim.duration) {
        this.currentTime = 0;
      }
    }
    this.syncVisuals(true);
  }

  public setPlayback(playing: boolean, speed: number): void {
    this.playing = playing;
    this.playbackSpeed = speed;
    if (playing && this.currentTime >= this.sim.duration - 0.005) {
      this.currentTime = 0;
    }
    this.syncVisuals(true);
  }

  public seekTime(t: number): void {
    this.currentTime = Math.max(0, Math.min(this.sim.duration, t));
    this.syncVisuals(true);
  }

  public setCameraPreset(presetId: VerticalCircleCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInCanvas = true;
    this.draggedBeyondClick = false;
    this.pointerDownClient = { x: e.clientX, y: e.clientY };

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    // Priority 1: velocity tip drag handle (when visible)
    if (this.speedHandleGroup.visible) {
      const hitSpeed = this.raycaster.intersectObject(this.speedHandleHitMesh, false);
      if (hitSpeed.length > 0) {
        this.dragMode = 'speed';
        this.cameraRig.setEnabled(false);
        this.stage.renderer.domElement.style.cursor = 'grabbing';
        this.stage.renderer.domElement.setPointerCapture(e.pointerId);
        return;
      }
    }

    // Priority 2: direct 3D ball grab along the circle
    const hitBall = this.raycaster.intersectObject(this.ballHitMesh, false);
    if (hitBall.length > 0) {
      this.dragMode = 'ball';
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    if (this.dragMode === 'none') {
      const targets: THREE.Object3D[] = [this.ballHitMesh];
      if (this.speedHandleGroup.visible) targets.push(this.speedHandleHitMesh);
      const hits = this.raycaster.intersectObjects(targets, false);
      this.stage.renderer.domElement.style.cursor = hits.length > 0 ? 'grab' : '';
      return;
    }

    const moveDist = Math.hypot(
      e.clientX - this.pointerDownClient.x,
      e.clientY - this.pointerDownClient.y
    );
    if (moveDist > 5) {
      this.draggedBeyondClick = true;
    }

    if (!this.raycaster.ray.intersectPlane(this.dragPlane, this._vHit)) return;

    if (this.dragMode === 'ball' && this.draggedBeyondClick) {
      const dx = this._vHit.x;
      const dy = this._vHit.y - PIVOT_Y;
      let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
      // Snap gently to cardinal angles (0, ±90, 180) within 3 deg
      for (const snap of [-180, -90, 0, 90, 180]) {
        if (Math.abs(deg - snap) < 3) {
          deg = snap === -180 ? 180 : snap;
          break;
        }
      }
      deg = Math.round(deg);
      this.playing = false;
      this.currentTime = 0;
      this.callbacks.onDragAngle(deg);
    } else if (this.dragMode === 'speed') {
      // Project pointer displacement from ball onto initial tangent direction
      const theta = (this.config.releaseAngleDeg * Math.PI) / 180;
      const rw = this.worldRadius();
      const bx = rw * Math.sin(theta);
      const by = PIVOT_Y - rw * Math.cos(theta);
      const tx = Math.cos(theta);
      const ty = Math.sin(theta);
      const proj = (this._vHit.x - bx) * tx + (this._vHit.y - by) * ty;
      const rawV0 = (proj - 0.08) / 0.14;
      const clampedV0 =
        Math.round(
          Math.max(SPEED_MIN_MS, Math.min(SPEED_MAX_MS, rawV0)) * 10
        ) / 10;
      this.playing = false;
      this.currentTime = 0;
      this.callbacks.onDragSpeed(clampedV0);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const wasBallTap =
      this.pointerDownInCanvas &&
      this.dragMode === 'ball' &&
      !this.draggedBeyondClick;

    if (this.dragMode !== 'none') {
      this.dragMode = 'none';
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = '';
      if (this.stage.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.stage.renderer.domElement.releasePointerCapture(e.pointerId);
      }
    }

    this.pointerDownInCanvas = false;

    if (wasBallTap) {
      this.callbacks.onTogglePlay();
    }
  };

  private onResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
    this.syncVisuals(false);
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  private loop = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing) {
      this.currentTime += dt * this.playbackSpeed;
      if (this.currentTime >= this.sim.duration) {
        this.currentTime = this.sim.duration;
        this.playing = false;
        this.callbacks.onPlaybackEnd();
        this.syncVisuals(true);
      } else {
        this.syncVisuals(false);
      }
    } else {
      this.syncVisuals(false);
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.disposableTextures.forEach((tex) => tex.dispose());
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
