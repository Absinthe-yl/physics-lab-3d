import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { solveTurntableBowl } from './physics';
import {
  createBlockFaceTexture,
  createNameplateTexture,
  createTurntableTopTexture,
} from './textures';
import {
  OMEGA_MAX,
  OMEGA_MIN,
  TURNTABLE_CAMERA_PRESETS,
  TurntableBowlConfig,
  TurntableBowlTelemetry,
  TurntableCameraPresetId,
} from './types';

export interface TurntableBowlLabels {
  blockJia: ProjectedPoint;
  blockYi: ProjectedPoint;
  axisTop: ProjectedPoint;
  bowlCenter: ProjectedPoint;
}

export interface TurntableBowlSceneCallbacks {
  onTelemetry: (t: TurntableBowlTelemetry) => void;
  onLabels: (labels: TurntableBowlLabels) => void;
  onDragOmega: (omega: number) => void;
  onClickBlock: (block: 'jia' | 'yi') => void;
}

const WORLD_SCALE = 2.0; // 1 m -> 2.0 world units
const DISK_RADIUS_M = 1.92;
const DISK_RADIUS_W = DISK_RADIUS_M * WORLD_SCALE; // 3.84
const DECK_Y = 0.48;
const BLOCK_W = 0.24;
const BLOCK_H = 0.14;
const BLOCK_D = 0.24;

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
    roughness: 0.28,
    metalness: 0.15,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 14);
  shaftGeo.rotateZ(-Math.PI / 2); // aligned along +X
  shaftGeo.translate(0.5, 0, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.048, 0.135, 16);
  headGeo.rotateZ(-Math.PI / 2);
  headGeo.translate(0.0675, 0, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);
  return { group, shaft, head, mat };
}

function updateVectorArrowXY(
  arrow: VectorArrow3D,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  length: number,
  visible: boolean
): void {
  const mag = Math.hypot(dx, dy);
  arrow.group.visible = visible && length > 0.06 && mag > 1e-5;
  if (!arrow.group.visible) return;
  arrow.group.position.set(ox, oy, oz);
  arrow.group.rotation.set(0, 0, Math.atan2(dy, dx));
  const shaftLen = Math.max(0.03, length - 0.135);
  arrow.shaft.scale.set(shaftLen, 1, 1);
  arrow.head.position.set(shaftLen, 0, 0);
}

function forceToArrowLen(forceN: number): number {
  if (forceN <= 0.08) return 0;
  return THREE.MathUtils.clamp(0.18 + forceN * 0.095, 0.22, 1.28);
}

function buildArcPointsXY(
  radius: number,
  startAngle: number,
  endAngle: number,
  segments: number
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / segments;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
  }
  return pts;
}

function buildCircleRingXZ(radius: number, y: number, segments = 96): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius));
  }
  return pts;
}

export class TurntableBowlScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: TurntableBowlSceneCallbacks;

  private config: TurntableBowlConfig;
  private telemetry: TurntableBowlTelemetry;

  private playing = true;
  private phi = 0.28; // turntable rotation angle (rad)
  private slipPhase = 0;
  private rafId = 0;
  private lastFrameMs = 0;
  private activePreset: TurntableCameraPresetId = 'overview';
  private coRotateLocked = false;

  // Dynamic 3D groups & meshes
  private turntableGroup = new THREE.Group();
  private bowlGroup = new THREE.Group();
  private omegaIndicatorGroup = new THREE.Group();
  private trajRingJia!: THREE.Line;
  private trajRingYi!: THREE.Line;

  // Bowl geometry elements
  private cradleMesh!: THREE.Mesh;
  private bowlGlassMesh!: THREE.Mesh;
  private bowlRimMesh!: THREE.Mesh;
  private meridianArcLine!: THREE.Line;
  private radialLineJia!: THREE.Line;
  private radialLineYi!: THREE.Line;
  private angleArcLine!: THREE.Line;
  private bowlCenterDot!: THREE.Mesh;

  // Blocks & status halos
  private blockJiaGroup = new THREE.Group();
  private blockYiGroup = new THREE.Group();
  private blockJiaHit!: THREE.Mesh;
  private blockYiHit!: THREE.Mesh;
  private rimDragHit!: THREE.Mesh;
  private haloJia!: THREE.Mesh;
  private haloYi!: THREE.Mesh;

  // 3D Force vector arrows (inside bowlGroup)
  private mgArrowJia!: VectorArrow3D;
  private nArrowJia!: VectorArrow3D;
  private fArrowJia!: VectorArrow3D;
  private mgArrowYi!: VectorArrow3D;
  private nArrowYi!: VectorArrow3D;
  private fArrowYi!: VectorArrow3D;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private pointerDownInCanvas = false;
  private draggingRim = false;
  private pointerDownClient = { x: 0, y: 0 };
  private dragStartX = 0;
  private dragStartOmega = 0;
  private draggedBeyondClick = false;

  // Reusable projection vectors
  private _vJia = new THREE.Vector3();
  private _vYi = new THREE.Vector3();
  private _vAxis = new THREE.Vector3();
  private _vCenter = new THREE.Vector3();
  private _camPos = new THREE.Vector3();
  private _camTarget = new THREE.Vector3();

  private disposableTextures: THREE.Texture[] = [];

  constructor(
    container: HTMLElement,
    initialConfig: TurntableBowlConfig,
    callbacks: TurntableBowlSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.telemetry = solveTurntableBowl(this.config);

    this.stage = createStudioStage(container, {
      fov: 34,
      shadowExtent: 6.5,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      TURNTABLE_CAMERA_PRESETS,
      'overview',
      {
        minDistance: 3.2,
        maxDistance: 22,
        minPolarAngle: 0.08,
        maxPolarAngle: Math.PI * 0.485,
        minHorizontalHalfSpan: 4.35,
      }
    );

    // Unlock co-rotate if user manually drags camera
    this.cameraRig.controls.addEventListener('start', () => {
      if (this.coRotateLocked) {
        this.coRotateLocked = false;
      }
    });

    this.buildStationaryBase();
    this.buildTurntableAndBowl();
    this.syncGeometryAndForces();
    this.bindEvents();

    this.lastFrameMs = performance.now();
    this.animate(this.lastFrameMs);
  }

  private buildStationaryBase(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    // Heavy anodized dark pedestal
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: '#252c38',
      roughness: 0.42,
      metalness: 0.55,
    });
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(DISK_RADIUS_W * 0.72, DISK_RADIUS_W * 0.82, 0.34, 64),
      pedestalMat
    );
    pedestal.position.y = 0.17;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    this.stage.scene.add(pedestal);

    // Machined brushed bearing collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(DISK_RADIUS_W * 0.42, DISK_RADIUS_W * 0.48, 0.12, 48),
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.28,
        metalness: 0.78,
      })
    );
    collar.position.y = 0.38;
    collar.castShadow = true;
    this.stage.scene.add(collar);

    // Stationary angled front nameplate housing (strictly title only, 1:1 aspect ratio)
    const plateW = 2.4;
    const plateH = 0.34;
    const plateTex = createNameplateTexture(plateW, plateH, maxAniso);
    this.disposableTextures.push(plateTex);

    const housingGroup = new THREE.Group();
    housingGroup.position.set(0, 0.17, DISK_RADIUS_W * 0.84 + 0.18);
    housingGroup.rotation.x = -0.34;

    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(plateW + 0.08, plateH + 0.06, 0.08),
      new THREE.MeshStandardMaterial({
        color: '#1e2530',
        roughness: 0.45,
        metalness: 0.5,
      })
    );
    backing.castShadow = true;

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.35,
        metalness: 0.18,
      })
    );
    face.position.z = 0.042;
    housingGroup.add(backing, face);
    this.stage.scene.add(housingGroup);
  }

  private buildTurntableAndBowl(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    // Main rotating turntable group
    this.stage.scene.add(this.turntableGroup);

    // Aluminum disk body
    const diskThick = 0.12;
    const diskBody = new THREE.Mesh(
      new THREE.CylinderGeometry(DISK_RADIUS_W, DISK_RADIUS_W * 1.01, diskThick, 72),
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.34,
        metalness: 0.65,
      })
    );
    diskBody.position.y = DECK_Y - diskThick / 2;
    diskBody.castShadow = true;
    diskBody.receiveShadow = true;
    this.turntableGroup.add(diskBody);

    // High-res 2K top dial cap
    const topTex = createTurntableTopTexture(DISK_RADIUS_M, maxAniso);
    this.disposableTextures.push(topTex);
    const topCap = new THREE.Mesh(
      new THREE.CircleGeometry(DISK_RADIUS_W - 0.02, 96),
      new THREE.MeshStandardMaterial({
        map: topTex,
        roughness: 0.5,
        metalness: 0.12,
      })
    );
    topCap.rotation.x = -Math.PI / 2;
    topCap.position.y = DECK_Y + 0.002;
    topCap.receiveShadow = true;
    this.turntableGroup.add(topCap);

    // Knurled metallic outer rim ring
    const rimMesh = new THREE.Mesh(
      new THREE.TorusGeometry(DISK_RADIUS_W, 0.062, 16, 96),
      new THREE.MeshStandardMaterial({
        color: '#475569',
        roughness: 0.32,
        metalness: 0.72,
      })
    );
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = DECK_Y - 0.03;
    rimMesh.castShadow = true;
    this.turntableGroup.add(rimMesh);

    // Invisible generous rim drag hit target
    this.rimDragHit = new THREE.Mesh(
      new THREE.TorusGeometry(DISK_RADIUS_W, 0.34, 12, 48),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.rimDragHit.rotation.x = Math.PI / 2;
    this.rimDragHit.position.y = DECK_Y;
    this.turntableGroup.add(this.rimDragHit);

    // Vertical rotation axis OO' steel shaft
    const shaftH = 2.15;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.042, shaftH, 24),
      new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.22,
        metalness: 0.85,
      })
    );
    shaft.position.y = DECK_Y + shaftH / 2;
    shaft.castShadow = true;
    this.turntableGroup.add(shaft);

    // Axis top finial cap
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 24, 16),
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.3,
        metalness: 0.7,
      })
    );
    cap.position.y = DECK_Y + shaftH;
    this.turntableGroup.add(cap);

    // Angular speed ω curved arrow around axis top (in stationary scene so arrow stays crisp)
    const arcPts: THREE.Vector3[] = [];
    const arcR = 0.28;
    const arcY = DECK_Y + shaftH - 0.22;
    for (let i = 0; i <= 28; i++) {
      const a = 0.35 + (i / 28) * Math.PI * 1.35;
      arcPts.push(new THREE.Vector3(Math.cos(a) * arcR, arcY, -Math.sin(a) * arcR));
    }
    const arcCurve = new THREE.CatmullRomCurve3(arcPts);
    const omegaMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.3,
      metalness: 0.15,
    });
    const omegaTube = new THREE.Mesh(
      new THREE.TubeGeometry(arcCurve, 28, 0.016, 10, false),
      omegaMat
    );
    const endPt = arcPts[arcPts.length - 1];
    const prevPt = arcPts[arcPts.length - 2];
    const tangent = endPt.clone().sub(prevPt).normalize();
    const omegaCone = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.11, 14), omegaMat);
    omegaCone.position.copy(endPt);
    omegaCone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    this.omegaIndicatorGroup.add(omegaTube, omegaCone);
    this.stage.scene.add(this.omegaIndicatorGroup);

    // Concentric horizontal trajectory rings for r甲 and r乙
    this.trajRingJia = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({
        color: '#e11d48',
        transparent: true,
        opacity: 0.58,
      })
    );
    this.trajRingYi = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({
        color: '#2563eb',
        transparent: true,
        opacity: 0.58,
      })
    );
    this.turntableGroup.add(this.trajRingJia, this.trajRingYi);

    // --- Eccentric Hemispherical Bowl Group ---
    this.turntableGroup.add(this.bowlGroup);

    const Rw = this.config.bowlRadiusM * WORLD_SCALE;

    // Machined dark-metal support cradle under bowl bottom
    this.cradleMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(Rw * 0.44, Rw * 0.52, 0.12, 48),
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.38,
        metalness: 0.65,
      })
    );
    this.cradleMesh.position.y = -Rw - 0.02;
    this.cradleMesh.castShadow = true;
    this.bowlGroup.add(this.cradleMesh);

    // Translucent crystal-clear hemispherical glass shell (lower hemisphere)
    const bowlGeo = new THREE.SphereGeometry(
      Rw,
      64,
      32,
      0,
      Math.PI * 2,
      Math.PI / 2,
      Math.PI / 2
    );
    this.bowlGlassMesh = new THREE.Mesh(
      bowlGeo,
      new THREE.MeshPhysicalMaterial({
        color: '#dbeafe',
        roughness: 0.06,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.bowlGroup.add(this.bowlGlassMesh);

    // Crisp rim torus at bowl equator (y = 0 in bowlGroup = O₁ level)
    this.bowlRimMesh = new THREE.Mesh(
      new THREE.TorusGeometry(Rw, 0.022, 16, 72),
      new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.25,
        metalness: 0.72,
      })
    );
    this.bowlRimMesh.rotation.x = Math.PI / 2;
    this.bowlGroup.add(this.bowlRimMesh);

    // Cross-section meridian arc in radial vertical plane (XY, z = 0)
    const meridianGeo = new THREE.BufferGeometry().setFromPoints(
      buildArcPointsXY(Rw + 0.004, Math.PI, Math.PI * 2, 64)
    );
    this.meridianArcLine = new THREE.Line(
      meridianGeo,
      new THREE.LineBasicMaterial({
        color: '#334155',
        transparent: true,
        opacity: 0.72,
      })
    );
    this.bowlGroup.add(this.meridianArcLine);

    // Bowl center O₁ marker
    this.bowlCenterDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 18, 14),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.3,
        metalness: 0.5,
      })
    );
    this.bowlGroup.add(this.bowlCenterDot);

    // Radial guide lines O₁-甲, O₁-乙, and angle θ arc
    const guideMat = new THREE.LineDashedMaterial({
      color: '#475569',
      dashSize: 0.06,
      gapSize: 0.04,
      transparent: true,
      opacity: 0.78,
    });
    this.radialLineJia = new THREE.Line(new THREE.BufferGeometry(), guideMat);
    this.radialLineYi = new THREE.Line(new THREE.BufferGeometry(), guideMat);
    this.angleArcLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({
        color: '#0f172a',
        transparent: true,
        opacity: 0.75,
      })
    );
    this.bowlGroup.add(this.radialLineJia, this.radialLineYi, this.angleArcLine);

    // --- Blocks 甲 (Crimson) & 乙 (Cobalt) ---
    this.buildBlockMesh('甲', '#e11d48', this.blockJiaGroup, maxAniso, (hit, halo) => {
      this.blockJiaHit = hit;
      this.haloJia = halo;
    });
    this.buildBlockMesh('乙', '#2563eb', this.blockYiGroup, maxAniso, (hit, halo) => {
      this.blockYiHit = hit;
      this.haloYi = halo;
    });
    this.bowlGroup.add(this.blockJiaGroup, this.blockYiGroup);

    // --- 3D Force Vector Arrows ---
    this.mgArrowJia = createVectorArrow('#334155');
    this.nArrowJia = createVectorArrow('#059669');
    this.fArrowJia = createVectorArrow('#e11d48');

    this.mgArrowYi = createVectorArrow('#334155');
    this.nArrowYi = createVectorArrow('#059669');
    this.fArrowYi = createVectorArrow('#2563eb');

    this.bowlGroup.add(
      this.mgArrowJia.group,
      this.nArrowJia.group,
      this.fArrowJia.group,
      this.mgArrowYi.group,
      this.nArrowYi.group,
      this.fArrowYi.group
    );
  }

  private buildBlockMesh(
    label: '甲' | '乙',
    colorHex: string,
    targetGroup: THREE.Group,
    maxAniso: number,
    assignRefs: (hit: THREE.Mesh, halo: THREE.Mesh) => void
  ): void {
    const faceTex = createBlockFaceTexture(label, colorHex, maxAniso);
    this.disposableTextures.push(faceTex);

    const sideMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.34,
      metalness: 0.16,
    });
    const labelMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.32,
      metalness: 0.12,
    });

    // BoxGeometry material order: +x, -x, +y (top), -y, +z (front), -z
    const box = new THREE.Mesh(new THREE.BoxGeometry(BLOCK_W, BLOCK_H, BLOCK_D), [
      sideMat,
      sideMat,
      labelMat,
      sideMat,
      labelMat,
      sideMat,
    ]);
    box.castShadow = true;
    box.receiveShadow = true;
    targetGroup.add(box);

    // Status halo ring (amber when slipping, emerald when f = 0)
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(BLOCK_W * 0.85, 0.016, 12, 36),
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.9,
      })
    );
    halo.rotation.x = Math.PI / 2;
    halo.visible = false;
    targetGroup.add(halo);

    // Generous click hit sphere
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    targetGroup.add(hit);

    assignRefs(hit, halo);
  }

  private syncGeometryAndForces(): void {
    this.telemetry = solveTurntableBowl(this.config);

    const Rw = this.config.bowlRadiusM * WORLD_SCALE;
    const dW = this.telemetry.eccentricDistanceM * WORLD_SCALE;
    const bowlCenterY = DECK_Y + 0.06 + Rw;
    const alpha = (this.telemetry.alphaDeg * Math.PI) / 180;
    const sinA = Math.sin(alpha);
    const cosA = Math.cos(alpha);

    this.bowlGroup.position.set(dW, bowlCenterY, 0);

    // Block positions resting flush on inner surface of hemisphere
    const seatR = Rw - BLOCK_H * 0.5;
    const jiaX = -seatR * sinA;
    const jiaY = -seatR * cosA;
    const yiX = seatR * sinA;
    const yiY = -seatR * cosA;

    this.blockJiaGroup.position.set(jiaX, jiaY, 0);
    this.blockJiaGroup.rotation.set(0, 0, -alpha);

    this.blockYiGroup.position.set(yiX, yiY, 0);
    this.blockYiGroup.rotation.set(0, 0, alpha);

    // Radial guide lines O₁-甲 and O₁-乙 + angle θ arc
    this.radialLineJia.geometry.dispose();
    this.radialLineJia.geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(jiaX, jiaY, 0),
    ]);
    this.radialLineJia.computeLineDistances();

    this.radialLineYi.geometry.dispose();
    this.radialLineYi.geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(yiX, yiY, 0),
    ]);
    this.radialLineYi.computeLineDistances();

    const arcR = Rw * 0.34;
    this.angleArcLine.geometry.dispose();
    this.angleArcLine.geometry = new THREE.BufferGeometry().setFromPoints(
      buildArcPointsXY(arcR, -Math.PI / 2 - alpha, -Math.PI / 2 + alpha, 28)
    );

    // Horizontal circular trajectory rings around OO' at block height
    const blockWorldY = bowlCenterY + jiaY;
    const rJiaW = this.telemetry.blockJia.radiusM * WORLD_SCALE;
    const rYiW = this.telemetry.blockYi.radiusM * WORLD_SCALE;

    this.trajRingJia.geometry.dispose();
    this.trajRingJia.geometry = new THREE.BufferGeometry().setFromPoints(
      buildCircleRingXZ(rJiaW, blockWorldY, 96)
    );
    this.trajRingYi.geometry.dispose();
    this.trajRingYi.geometry = new THREE.BufferGeometry().setFromPoints(
      buildCircleRingXZ(rYiW, blockWorldY, 96)
    );

    // Status halos
    const { blockJia, blockYi, atCriticalZeroYi } = this.telemetry;
    this.haloJia.visible = blockJia.slipping;
    if (blockJia.slipping) {
      (this.haloJia.material as THREE.MeshBasicMaterial).color.set('#f59e0b');
    }

    if (blockYi.slipping) {
      this.haloYi.visible = true;
      (this.haloYi.material as THREE.MeshBasicMaterial).color.set('#f59e0b');
    } else if (atCriticalZeroYi) {
      this.haloYi.visible = true;
      (this.haloYi.material as THREE.MeshBasicMaterial).color.set('#10b981');
    } else {
      this.haloYi.visible = false;
    }

    // Omega indicator arrow visibility
    this.omegaIndicatorGroup.visible = this.config.omega > 0.05;

    // Update 3D Force Vector Arrows (in bowlGroup local XY plane)
    const showV = this.config.showVectors;
    const mg = this.config.massKg * 10;
    const mgLen = forceToArrowLen(mg);

    // Inner block 甲 vectors
    updateVectorArrowXY(this.mgArrowJia, jiaX, jiaY, 0.02, 0, -1, mgLen, showV);
    updateVectorArrowXY(
      this.nArrowJia,
      jiaX,
      jiaY,
      0.02,
      sinA,
      cosA,
      forceToArrowLen(blockJia.normalN),
      showV && !blockJia.liftedOff
    );
    updateVectorArrowXY(
      this.fArrowJia,
      jiaX,
      jiaY,
      0.04,
      -cosA,
      sinA,
      forceToArrowLen(blockJia.frictionMagN),
      showV && !blockJia.liftedOff
    );

    // Outer block 乙 vectors
    updateVectorArrowXY(this.mgArrowYi, yiX, yiY, 0.02, 0, -1, mgLen, showV);
    updateVectorArrowXY(
      this.nArrowYi,
      yiX,
      yiY,
      0.02,
      -sinA,
      cosA,
      forceToArrowLen(blockYi.normalN),
      showV
    );

    // f乙 flips direction across ω₀!
    const fYiSign = blockYi.frictionSignedN >= 0 ? 1 : -1;
    // +fYi points down-inward (-cos α, -sin α); -fYi points up-outward (+cos α, +sin α)
    const fYiDx = -cosA * fYiSign;
    const fYiDy = -sinA * fYiSign;
    const showFYi = showV && blockYi.frictionMagN > 0.03 * mg;
    this.fArrowYi.mat.color.set(fYiSign > 0 ? '#2563eb' : '#d97706');
    updateVectorArrowXY(
      this.fArrowYi,
      yiX,
      yiY,
      0.04,
      fYiDx,
      fYiDy,
      forceToArrowLen(blockYi.frictionMagN),
      showFYi
    );

    this.callbacks.onTelemetry(this.telemetry);
  }

  private updateCoRotatingCamera(): void {
    const Rw = this.config.bowlRadiusM * WORLD_SCALE;
    const dW = this.telemetry.eccentricDistanceM * WORLD_SCALE;
    const bowlCenterY = DECK_Y + 0.06 + Rw;

    // Local (dW, bowlCenterY, 0) rotated around Y by phi -> (dW cos phi, bowlCenterY, -dW sin phi)
    const cosP = Math.cos(this.phi);
    const sinP = Math.sin(this.phi);

    // Frame bowl center slightly shifted toward OO' so student sees both blocks and radial context
    const focusR = dW - Rw * 0.06;
    this._camTarget.set(focusR * cosP, bowlCenterY - Rw * 0.28, -focusR * sinP);

    // Adapt viewing distance for narrow/portrait screens
    const aspect = Math.max(this.stage.camera.aspect, 0.45);
    const baseDist = aspect < 0.9 ? 5.6 / aspect : 4.45;

    // Camera stands along local +Z direction of turntableGroup: (sin phi, 0, cos phi)
    this._camPos.set(
      this._camTarget.x + sinP * baseDist,
      this._camTarget.y + 0.55,
      this._camTarget.z + cosP * baseDist
    );

    this.stage.camera.position.lerp(this._camPos, 0.22);
    this.cameraRig.controls.target.lerp(this._camTarget, 0.22);
  }

  private emitProjectedLabels(): void {
    const Rw = this.config.bowlRadiusM * WORLD_SCALE;
    this.turntableGroup.updateMatrixWorld(true);

    this._vJia.set(0, 0.26, 0).applyMatrix4(this.blockJiaGroup.matrixWorld);
    this._vYi.set(0, 0.26, 0).applyMatrix4(this.blockYiGroup.matrixWorld);
    this._vAxis.set(0, DECK_Y + 2.34, 0);
    this._vCenter.set(0, 0.16, 0).applyMatrix4(this.bowlGroup.matrixWorld);

    // Offset slightly upward if bowl is tall
    void Rw;

    this.callbacks.onLabels({
      blockJia: projectWorldToScreen(this._vJia, this.stage.camera, this.container),
      blockYi: projectWorldToScreen(this._vYi, this.stage.camera, this.container),
      axisTop: projectWorldToScreen(this._vAxis, this.stage.camera, this.container),
      bowlCenter: projectWorldToScreen(this._vCenter, this.stage.camera, this.container),
    });
  }

  private animate = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing && this.config.omega > 0) {
      // Visual angular rate slightly scaled so high ω remains crisp & readable
      this.phi = (this.phi + this.config.omega * 0.52 * dt) % (Math.PI * 2);
      this.turntableGroup.rotation.y = this.phi;
    }

    // Subtle visual vibration/pulse on slipping blocks
    if (this.telemetry.blockJia.slipping || this.telemetry.blockYi.slipping) {
      this.slipPhase += dt * 14;
      const pulse = 1 + 0.08 * Math.sin(this.slipPhase);
      if (this.telemetry.blockJia.slipping) {
        this.haloJia.scale.setScalar(pulse);
      }
      if (this.telemetry.blockYi.slipping) {
        this.haloYi.scale.setScalar(pulse);
      }
    }

    if (this.activePreset === 'corotate' && this.coRotateLocked) {
      this.updateCoRotatingCamera();
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitProjectedLabels();
  };

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInCanvas = true;
    this.pointerDownClient = { x: e.clientX, y: e.clientY };
    this.draggedBeyondClick = false;
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    // Priority 1: Check block click (don't start rim drag)
    const blockHits = this.raycaster.intersectObjects(
      [this.blockJiaHit, this.blockYiHit],
      false
    );
    if (blockHits.length > 0) {
      return;
    }

    // Priority 2: Check turntable rim drag to spin / adjust ω
    const rimHits = this.raycaster.intersectObject(this.rimDragHit, false);
    if (rimHits.length > 0) {
      this.draggingRim = true;
      this.dragStartX = e.clientX;
      this.dragStartOmega = this.config.omega;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'ew-resize';
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (
      this.pointerDownInCanvas &&
      Math.hypot(
        e.clientX - this.pointerDownClient.x,
        e.clientY - this.pointerDownClient.y
      ) > 6
    ) {
      this.draggedBeyondClick = true;
    }

    if (this.draggingRim) {
      const dx = e.clientX - this.dragStartX;
      const nextOmega = THREE.MathUtils.clamp(
        Number((this.dragStartOmega + dx * 0.012).toFixed(2)),
        OMEGA_MIN,
        OMEGA_MAX
      );
      if (Math.abs(nextOmega - this.config.omega) >= 0.01) {
        this.config.omega = nextOmega;
        this.syncGeometryAndForces();
        this.callbacks.onDragOmega(nextOmega);
      }
      return;
    }

    // Hover cursor feedback
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    const hitBlocks = this.raycaster.intersectObjects(
      [this.blockJiaHit, this.blockYiHit],
      false
    );
    if (hitBlocks.length > 0) {
      this.stage.renderer.domElement.style.cursor = 'pointer';
      return;
    }
    const hitRim = this.raycaster.intersectObject(this.rimDragHit, false);
    this.stage.renderer.domElement.style.cursor = hitRim.length > 0 ? 'ew-resize' : 'grab';
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const wasDownInCanvas = this.pointerDownInCanvas;
    const wasDraggingRim = this.draggingRim;
    this.pointerDownInCanvas = false;
    this.draggingRim = false;

    if (wasDraggingRim) {
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'grab';
      return;
    }

    if (!wasDownInCanvas || this.draggedBeyondClick) return;

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    const hits = this.raycaster.intersectObjects(
      [this.blockJiaHit, this.blockYiHit],
      false
    );
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      this.callbacks.onClickBlock(hitObj === this.blockJiaHit ? 'jia' : 'yi');
    }
  };

  private handleResize = (): void => {
    this.stage.resize();
    if (!this.coRotateLocked) {
      this.cameraRig.handleResize();
    }
  };

  private bindEvents(): void {
    const el = this.stage.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
  }

  public updateConfig(next: TurntableBowlConfig): void {
    this.config = { ...next };
    this.syncGeometryAndForces();
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  public setCameraPreset(presetId: TurntableCameraPresetId): void {
    this.activePreset = presetId;
    if (presetId === 'corotate') {
      this.coRotateLocked = true;
      return;
    }
    this.coRotateLocked = false;
    this.cameraRig.goToPreset(presetId);
  }

  public resetRotation(): void {
    this.phi = 0.28;
    this.turntableGroup.rotation.y = this.phi;
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    const el = this.stage.renderer.domElement;
    el.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);
    this.disposableTextures.forEach((t) => t.dispose());
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
