import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { samplePursuitAt, solvePursuit } from './physics';
import {
  createCarBadgeTexture,
  createCarWheelTexture,
  createMilestoneSignTexture,
  createPursuitNameplateTexture,
  createTrackRulerTexture,
  createTrackSurfaceTexture,
} from './textures';
import {
  PURSUIT_CAMERA_PRESETS,
  PursuitCameraPresetId,
  PursuitConfig,
  PursuitSolution,
  PursuitTelemetry,
  TRACK_LENGTH_M,
} from './types';

export interface PursuitLabels {
  carALabel: ProjectedPoint;
  carBLabel: ProjectedPoint;
  gapLabel: ProjectedPoint;
  equalSpeedLabel: ProjectedPoint;
}

export interface KinematicsPursuitSceneCallbacks {
  onTelemetry: (telemetry: PursuitTelemetry) => void;
  onLabels: (labels: PursuitLabels) => void;
  onSolutionChange?: (solution: PursuitSolution) => void;
  onInitialGapDrag?: (nextGap: number) => void;
}

const BASE_LENGTH = 11.0;
const BASE_WIDTH = 2.4;
const BASE_HEIGHT = 0.28;
const TRACK_TOP_Y = 0.30;
const TRACK_SPAN_WORLD = 10.0; // 0 m -> -5.0, 100 m -> +5.0
const TRACK_SURFACE_W = TRACK_SPAN_WORLD / 0.96; // 配合贴图左右各 2% 留白精确对齐 0 m 和 100 m
const LANE_A_Z = 0.24;
const LANE_B_Z = -0.24;
const WHEEL_RADIUS = 0.072;

interface VelocityArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
}

interface CarRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  brakeLightMat: THREE.MeshStandardMaterial;
  hitMeshes: THREE.Object3D[];
  dragHalo?: THREE.Mesh;
}

function meterToWorldX(m: number): number {
  const clamped = Math.max(-4, Math.min(TRACK_LENGTH_M + 4, m));
  return -TRACK_SPAN_WORLD / 2 + (clamped / TRACK_LENGTH_M) * TRACK_SPAN_WORLD;
}

function worldXToMeter(wx: number): number {
  return ((wx + TRACK_SPAN_WORLD / 2) / TRACK_SPAN_WORLD) * TRACK_LENGTH_M;
}

function speedToArrowLength(speed: number): number {
  if (speed < 0.15) return 0;
  return Math.min(1.85, 0.22 + speed * 0.068);
}

export class KinematicsPursuitScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: KinematicsPursuitSceneCallbacks;

  private config: PursuitConfig;
  private solution: PursuitSolution;
  private simTime = 0;
  private playing = true;
  private playbackSpeed = 1;

  private carA!: CarRig;
  private carB!: CarRig;
  private arrowA!: VelocityArrow;
  private arrowB!: VelocityArrow;

  // 动态车距标尺线
  private gapBarGroup = new THREE.Group();
  private gapShaft!: THREE.Mesh;
  private gapShaftMat!: THREE.MeshStandardMaterial;
  private gapCapA!: THREE.Mesh;
  private gapCapB!: THREE.Mesh;

  // 共速点 & 相遇点 3D 静态标记组（随参数重算重建）
  private markersGroup = new THREE.Group();
  private equalMarkerAnchorX: number | null = null;

  // 指针交互与 3D 拖拽红车 B
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.45);
  private dragIntersect = new THREE.Vector3();
  private pointerDownOnCanvas = false;
  private pointerDownPos = { x: 0, y: 0 };
  private draggingCarB = false;
  private dragOffsetX = 0;
  private cleanupPointers: () => void = () => {};

  private rafId = 0;
  private lastFrameMs = 0;
  private lastTelemetryEmitMs = 0;
  private resizeObserver: ResizeObserver;
  private disposed = false;

  // 复用投影向量，零 GC 抖动
  private tmpPosA = new THREE.Vector3();
  private tmpPosB = new THREE.Vector3();
  private tmpPosGap = new THREE.Vector3();
  private tmpPosEq = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialConfig: PursuitConfig,
    callbacks: KinematicsPursuitSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.solution = solvePursuit(this.config);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 32,
      shadowExtent: 11,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      PURSUIT_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.5,
        maxDistance: 28,
        minHorizontalHalfSpan: 5.8,
      }
    );

    this.buildTrackAndRuler();
    this.carA = this.buildCar('A', '#2563eb', '#1d4ed8', LANE_A_Z, false);
    this.carB = this.buildCar('B', '#dc2626', '#b91c1c', LANE_B_Z, true);
    this.arrowA = this.createVelocityArrow('#2563eb');
    this.arrowB = this.createVelocityArrow('#dc2626');
    this.buildGapBar();

    this.stage.scene.add(this.markersGroup);
    this.rebuildCriticalMarkers();
    this.bindPointerEvents();

    this.resizeObserver = new ResizeObserver(() => {
      if (this.disposed) return;
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.callbacks.onSolutionChange?.(this.solution);
    this.applyStateAtTime(0, true);

    this.lastFrameMs = performance.now();
    this.animate(this.lastFrameMs);
  }

  private buildTrackAndRuler(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const group = new THREE.Group();

    // 1. 精密实验台底座
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#e5e7eb',
      roughness: 0.72,
      metalness: 0.08,
    });
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BASE_LENGTH, BASE_HEIGHT, BASE_WIDTH),
      baseMat
    );
    baseMesh.position.set(0, BASE_HEIGHT / 2, 0);
    baseMesh.receiveShadow = true;
    baseMesh.castShadow = true;
    group.add(baseMesh);

    // 深石板灰金属边框
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.42,
      metalness: 0.52,
    });
    for (const zSign of [-1, 1]) {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(BASE_LENGTH + 0.04, 0.042, 0.046),
        trimMat
      );
      trim.position.set(0, BASE_HEIGHT - 0.02, zSign * (BASE_WIDTH / 2 + 0.01));
      group.add(trim);
    }

    // 2. 底座正面 1:1 铭牌（仅写模块标题，无参数/公式）
    const plaqueW = 3.2;
    const plaqueH = 0.21;
    const plaqueTex = createPursuitNameplateTexture(plaqueW, plaqueH, maxAniso);
    const plaqueSideMat = new THREE.MeshStandardMaterial({
      color: '#1e2531',
      roughness: 0.4,
      metalness: 0.5,
    });
    const plaqueFrontMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.34,
      metalness: 0.22,
    });
    const plaqueMesh = new THREE.Mesh(
      new THREE.BoxGeometry(plaqueW, plaqueH, 0.024),
      [
        plaqueSideMat,
        plaqueSideMat,
        plaqueSideMat,
        plaqueSideMat,
        plaqueFrontMat,
        plaqueSideMat,
      ]
    );
    plaqueMesh.position.set(0, BASE_HEIGHT / 2, BASE_WIDTH / 2 + 0.016);
    group.add(plaqueMesh);

    // 3. 双车道跑道表面（与底座顶面错开微距防 z-fighting）
    const trackDepth = 1.18;
    const trackTex = createTrackSurfaceTexture(TRACK_SURFACE_W, trackDepth, maxAniso);
    const trackTopMat = new THREE.MeshStandardMaterial({
      map: trackTex,
      roughness: 0.84,
      metalness: 0.06,
    });
    const trackSideMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.7,
      metalness: 0.15,
    });
    const trackMesh = new THREE.Mesh(
      new THREE.BoxGeometry(TRACK_SURFACE_W, 0.02, trackDepth),
      [
        trackSideMat,
        trackSideMat,
        trackTopMat,
        trackSideMat,
        trackSideMat,
        trackSideMat,
      ]
    );
    trackMesh.position.set(0, BASE_HEIGHT + 0.01, -0.02);
    trackMesh.receiveShadow = true;
    group.add(trackMesh);

    // 4. 前缘 0–100 m 高清刻度尺带（独立条带，严格 1:1 纵横比）
    const rulerDepth = 0.38;
    const rulerTex = createTrackRulerTexture(
      TRACK_SURFACE_W,
      rulerDepth,
      TRACK_LENGTH_M,
      maxAniso
    );
    const rulerTopMat = new THREE.MeshStandardMaterial({
      map: rulerTex,
      roughness: 0.45,
      metalness: 0.12,
    });
    const rulerSideMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.5,
      metalness: 0.2,
    });
    const rulerMesh = new THREE.Mesh(
      new THREE.BoxGeometry(TRACK_SURFACE_W, 0.018, rulerDepth),
      [
        rulerSideMat,
        rulerSideMat,
        rulerTopMat,
        rulerSideMat,
        rulerSideMat,
        rulerSideMat,
      ]
    );
    rulerMesh.position.set(0, BASE_HEIGHT + 0.009, 0.79);
    rulerMesh.receiveShadow = true;
    group.add(rulerMesh);

    // 5. 后缘里程标柱（0, 20, 40, 60, 80, 100 m）
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.38,
      metalness: 0.65,
    });
    const signSideMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.45,
      metalness: 0.3,
    });
    const signW = 0.46;
    const signH = 0.20;
    for (let m = 0; m <= TRACK_LENGTH_M; m += 20) {
      const wx = meterToWorldX(m);
      const postGroup = new THREE.Group();
      postGroup.position.set(wx, BASE_HEIGHT, -0.92);

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.022, 0.52, 12),
        poleMat
      );
      pole.position.y = 0.26;
      pole.castShadow = true;
      postGroup.add(pole);

      const signTex = createMilestoneSignTexture(`${m} m`, signW, signH, maxAniso);
      const signFrontMat = new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.35,
        metalness: 0.1,
      });
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(signW, signH, 0.024),
        [
          signSideMat,
          signSideMat,
          signSideMat,
          signSideMat,
          signFrontMat,
          signFrontMat,
        ]
      );
      signBoard.position.set(0, 0.56, 0);
      signBoard.castShadow = true;
      postGroup.add(signBoard);

      group.add(postGroup);
    }

    this.stage.scene.add(group);
  }

  private buildCar(
    letter: 'A' | 'B',
    bodyHex: string,
    accentHex: string,
    laneZ: number,
    draggable: boolean
  ): CarRig {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const root = new THREE.Group();
    root.position.set(meterToWorldX(0), TRACK_TOP_Y, laneZ);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyHex,
      roughness: 0.26,
      metalness: 0.22,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.32,
      metalness: 0.28,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.12,
      metalness: 0.72,
    });
    const chassisMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.6,
      metalness: 0.4,
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fde047',
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    const brakeLightMat = new THREE.MeshStandardMaterial({
      color: '#7f1d1d',
      emissive: '#ef4444',
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });

    const hitMeshes: THREE.Object3D[] = [];

    // 底盘
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.05, 0.30),
      chassisMat
    );
    chassis.position.set(0, WHEEL_RADIUS + 0.015, 0);
    chassis.castShadow = true;
    root.add(chassis);
    hitMeshes.push(chassis);

    // 主车身
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.12, 0.32),
      bodyMat
    );
    body.position.set(0, WHEEL_RADIUS + 0.095, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);
    hitMeshes.push(body);

    // 流线座舱（略靠后）
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.105, 0.26),
      glassMat
    );
    cabin.position.set(-0.04, WHEEL_RADIUS + 0.20, 0);
    cabin.castShadow = true;
    root.add(cabin);
    hitMeshes.push(cabin);

    // 车顶盖与 1:1 字母牌
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.024, 0.24),
      accentMat
    );
    roof.position.set(-0.04, WHEEL_RADIUS + 0.262, 0);
    root.add(roof);

    const badgeTex = createCarBadgeTexture(letter, accentHex, maxAniso);
    const badgeMat = new THREE.MeshStandardMaterial({
      map: badgeTex,
      roughness: 0.3,
      metalness: 0.1,
    });
    const badge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.18),
      badgeMat
    );
    badge.rotation.x = -Math.PI / 2;
    badge.position.set(-0.04, WHEEL_RADIUS + 0.278, 0);
    root.add(badge);

    // 前大灯 & 后刹车灯
    for (const zSign of [-1, 1]) {
      const headLight = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.04, 0.065),
        headlightMat
      );
      headLight.position.set(0.322, WHEEL_RADIUS + 0.095, zSign * 0.095);
      root.add(headLight);

      const tailLight = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.04, 0.065),
        brakeLightMat
      );
      tailLight.position.set(-0.322, WHEEL_RADIUS + 0.095, zSign * 0.095);
      root.add(tailLight);
    }

    // 4 个可旋转车轮
    const wheelTex = createCarWheelTexture(maxAniso);
    const wheelTreadMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.78,
      metalness: 0.12,
    });
    const wheelSideMat = new THREE.MeshStandardMaterial({
      map: wheelTex,
      roughness: 0.42,
      metalness: 0.35,
    });
    const wheelGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.052, 24);
    const wheels: THREE.Mesh[] = [];
    for (const wx of [-0.19, 0.19]) {
      for (const wz of [-0.165, 0.165]) {
        const wheel = new THREE.Mesh(wheelGeo, [
          wheelTreadMat,
          wheelSideMat,
          wheelSideMat,
        ]);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, WHEEL_RADIUS, wz);
        wheel.castShadow = true;
        root.add(wheel);
        wheels.push(wheel);
      }
    }

    // 红车 B 拖拽提示底圈（微距高于跑道，悬停或拖拽时高亮）
    let dragHalo: THREE.Mesh | undefined;
    if (draggable) {
      const haloGeo = new THREE.RingGeometry(0.38, 0.44, 32);
      const haloMat = new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
      });
      dragHalo = new THREE.Mesh(haloGeo, haloMat);
      dragHalo.rotation.x = -Math.PI / 2;
      dragHalo.position.set(0, 0.008, 0);
      root.add(dragHalo);
    }

    this.stage.scene.add(root);
    return { root, wheels, brakeLightMat, hitMeshes, dragHalo };
  }

  private createVelocityArrow(color: string): VelocityArrow {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.28,
      metalness: 0.18,
    });

    const shaftGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 16);
    shaftGeo.rotateZ(-Math.PI / 2);
    shaftGeo.translate(0.5, 0, 0);
    const shaft = new THREE.Mesh(shaftGeo, mat);
    shaft.castShadow = true;
    group.add(shaft);

    const headGeo = new THREE.ConeGeometry(0.062, 0.16, 18);
    headGeo.rotateZ(-Math.PI / 2);
    const head = new THREE.Mesh(headGeo, mat);
    head.castShadow = true;
    group.add(head);

    this.stage.scene.add(group);
    return { group, shaft, head };
  }

  private updateVelocityArrow(
    arrow: VelocityArrow,
    originX: number,
    laneZ: number,
    speed: number,
    visible: boolean
  ): void {
    const len = speedToArrowLength(speed);
    if (!visible || len <= 0.02) {
      arrow.group.visible = false;
      return;
    }
    arrow.group.visible = true;
    arrow.group.position.set(originX + 0.36, TRACK_TOP_Y + 0.17, laneZ);
    const headLen = 0.16;
    const shaftLen = Math.max(0.08, len - headLen);
    arrow.shaft.scale.set(shaftLen, 1, 1);
    arrow.head.position.set(shaftLen + headLen * 0.5, 0, 0);
  }

  private buildGapBar(): void {
    this.gapShaftMat = new THREE.MeshStandardMaterial({
      color: '#0f766e',
      roughness: 0.32,
      metalness: 0.25,
    });
    const shaftGeo = new THREE.BoxGeometry(1, 0.024, 0.024);
    this.gapShaft = new THREE.Mesh(shaftGeo, this.gapShaftMat);
    this.gapBarGroup.add(this.gapShaft);

    const capGeo = new THREE.BoxGeometry(0.028, 0.09, 0.12);
    this.gapCapA = new THREE.Mesh(capGeo, this.gapShaftMat);
    this.gapCapB = new THREE.Mesh(capGeo, this.gapShaftMat);
    this.gapBarGroup.add(this.gapCapA, this.gapCapB);

    this.gapBarGroup.position.set(0, TRACK_TOP_Y + 0.05, 0.62);
    this.stage.scene.add(this.gapBarGroup);
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    }
  }

  private rebuildCriticalMarkers(): void {
    this.clearGroup(this.markersGroup);
    this.equalMarkerAnchorX = null;

    // 1. 相遇点 3D 地面翠绿标线与两侧小标桩
    const meetMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#059669',
      emissiveIntensity: 0.28,
      roughness: 0.32,
      metalness: 0.18,
    });

    for (const meet of this.solution.meetPoints) {
      if (meet.x < -1 || meet.x > TRACK_LENGTH_M + 1) continue;
      const wx = meterToWorldX(meet.x);
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.048, 0.008, 1.16),
        meetMat
      );
      strip.position.set(wx, TRACK_TOP_Y + 0.005, -0.02);
      this.markersGroup.add(strip);

      // 跑道后侧翠绿小立桩
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.28, 12),
        meetMat
      );
      post.position.set(wx, TRACK_TOP_Y + 0.14, -0.64);
      this.markersGroup.add(post);
    }

    // 2. 共速点 3D 琥珀色标线（标在两车共速时刻的各自位置 + 指示桩）
    const eq = this.solution.equalSpeed;
    if (eq) {
      const avgX = (eq.xA + eq.xB) * 0.5;
      if (avgX >= -1 && avgX <= TRACK_LENGTH_M + 1) {
        const eqMat = new THREE.MeshStandardMaterial({
          color: '#f59e0b',
          emissive: '#d97706',
          emissiveIntensity: 0.25,
          roughness: 0.35,
          metalness: 0.2,
        });

        // 在 A 与 B 各自车道绘制短琥珀色共速刻度条
        if (eq.xA >= -1 && eq.xA <= TRACK_LENGTH_M + 1) {
          const stripA = new THREE.Mesh(
            new THREE.BoxGeometry(0.04, 0.007, 0.44),
            eqMat
          );
          stripA.position.set(meterToWorldX(eq.xA), TRACK_TOP_Y + 0.005, LANE_A_Z);
          this.markersGroup.add(stripA);
        }
        if (eq.xB >= -1 && eq.xB <= TRACK_LENGTH_M + 1) {
          const stripB = new THREE.Mesh(
            new THREE.BoxGeometry(0.04, 0.007, 0.44),
            eqMat
          );
          stripB.position.set(meterToWorldX(eq.xB), TRACK_TOP_Y + 0.005, LANE_B_Z);
          this.markersGroup.add(stripB);
        }

        const anchorWX = meterToWorldX(Math.max(0, Math.min(TRACK_LENGTH_M, avgX)));
        this.equalMarkerAnchorX = anchorWX;
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.02, 0.36, 12),
          eqMat
        );
        post.position.set(anchorWX, TRACK_TOP_Y + 0.18, -0.68);
        this.markersGroup.add(post);
      }
    }

    this.markersGroup.visible = this.config.showVectors;
  }

  private bindPointerEvents(): void {
    const dom = this.stage.renderer.domElement;

    const updateNdc = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    };

    const onPointerDown = (e: PointerEvent) => {
      this.pointerDownOnCanvas = true;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      updateNdc(e);

      const hitsB = this.raycaster.intersectObjects(this.carB.hitMeshes, false);
      if (hitsB.length > 0) {
        this.draggingCarB = true;
        this.playing = false;
        this.simTime = 0;
        this.cameraRig.setEnabled(false);
        dom.style.cursor = 'grabbing';
        if (this.carB.dragHalo) {
          (this.carB.dragHalo.material as THREE.MeshBasicMaterial).opacity = 0.55;
        }
        if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
          this.dragOffsetX = meterToWorldX(this.config.initialGap) - this.dragIntersect.x;
        } else {
          this.dragOffsetX = 0;
        }
        this.applyStateAtTime(0, true);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updateNdc(e);

      if (this.draggingCarB) {
        if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
          const targetWorldX = this.dragIntersect.x + this.dragOffsetX;
          const rawMeter = worldXToMeter(targetWorldX);
          const nextGap = Math.max(4, Math.min(72, Math.round(rawMeter)));
          if (nextGap !== this.config.initialGap) {
            this.config = { ...this.config, initialGap: nextGap };
            this.solution = solvePursuit(this.config);
            this.rebuildCriticalMarkers();
            this.callbacks.onInitialGapDrag?.(nextGap);
            this.callbacks.onSolutionChange?.(this.solution);
            this.applyStateAtTime(0, true);
          }
        }
        return;
      }

      const hitsB = this.raycaster.intersectObjects(this.carB.hitMeshes, false);
      const hitsA = this.raycaster.intersectObjects(this.carA.hitMeshes, false);
      if (this.carB.dragHalo) {
        (this.carB.dragHalo.material as THREE.MeshBasicMaterial).opacity =
          hitsB.length > 0 ? 0.42 : 0.16;
      }
      if (hitsB.length > 0) {
        dom.style.cursor = 'ew-resize';
      } else if (hitsA.length > 0) {
        dom.style.cursor = 'pointer';
      } else {
        dom.style.cursor = 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!this.pointerDownOnCanvas) return;
      this.pointerDownOnCanvas = false;

      if (this.draggingCarB) {
        this.draggingCarB = false;
        this.cameraRig.setEnabled(true);
        dom.style.cursor = 'grab';
        if (this.carB.dragHalo) {
          (this.carB.dragHalo.material as THREE.MeshBasicMaterial).opacity = 0.16;
        }
        this.applyStateAtTime(this.simTime, true);
        return;
      }

      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return;

      updateNdc(e);
      const hitsA = this.raycaster.intersectObjects(this.carA.hitMeshes, false);
      if (hitsA.length > 0) {
        this.togglePlay();
      }
    };

    const onPointerCancel = () => {
      if (this.draggingCarB) {
        this.draggingCarB = false;
        this.cameraRig.setEnabled(true);
        dom.style.cursor = 'grab';
        if (this.carB.dragHalo) {
          (this.carB.dragHalo.material as THREE.MeshBasicMaterial).opacity = 0.16;
        }
      }
      this.pointerDownOnCanvas = false;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);

    this.cleanupPointers = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
    };
  }

  public updateConfig(nextConfig: PursuitConfig, resetTime = false): void {
    const physicsChanged =
      nextConfig.scenario !== this.config.scenario ||
      nextConfig.initialGap !== this.config.initialGap ||
      nextConfig.vA0 !== this.config.vA0 ||
      nextConfig.aA !== this.config.aA ||
      nextConfig.vB0 !== this.config.vB0 ||
      nextConfig.aB !== this.config.aB ||
      nextConfig.delayA !== this.config.delayA;

    this.config = { ...nextConfig };
    this.markersGroup.visible = this.config.showVectors;

    if (physicsChanged) {
      this.solution = solvePursuit(this.config);
      this.rebuildCriticalMarkers();
      this.callbacks.onSolutionChange?.(this.solution);
      if (resetTime) {
        this.simTime = 0;
        this.playing = true;
      } else {
        this.simTime = Math.min(this.simTime, this.solution.duration);
      }
    }

    this.applyStateAtTime(this.simTime, true);
  }

  public togglePlay(): void {
    if (!this.playing && this.simTime >= this.solution.duration - 0.02) {
      this.simTime = 0;
    }
    this.playing = !this.playing;
    this.applyStateAtTime(this.simTime, true);
  }

  public seek(t: number): void {
    this.simTime = Math.max(0, Math.min(this.solution.duration, t));
    this.applyStateAtTime(this.simTime, true);
  }

  public seekAndPause(t: number): void {
    this.playing = false;
    this.simTime = Math.max(0, Math.min(this.solution.duration, t));
    this.applyStateAtTime(this.simTime, true);
  }

  public restart(): void {
    this.simTime = 0;
    this.playing = true;
    this.applyStateAtTime(this.simTime, true);
  }

  public setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = speed;
  }

  public setCameraPreset(presetId: PursuitCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private applyStateAtTime(t: number, forceEmitTelemetry: boolean): void {
    const tel = samplePursuitAt(this.config, this.solution, t, this.playing);

    const xAWorld = meterToWorldX(tel.carA.x);
    const xBWorld = meterToWorldX(tel.carB.x);

    // 1. 更新小车位置、车轮旋转与刹车尾灯亮度
    this.carA.root.position.x = xAWorld;
    this.carB.root.position.x = xBWorld;

    const spinA = -tel.carA.x * 1.4;
    const spinB = -tel.carB.x * 1.4;
    for (const w of this.carA.wheels) w.rotation.y = spinA;
    for (const w of this.carB.wheels) w.rotation.y = spinB;

    const brakingA = tel.carA.a < -0.05 && tel.carA.v > 0.05;
    this.carA.brakeLightMat.emissiveIntensity = brakingA ? 1.5 : 0.2;
    const brakingB = tel.carB.a < -0.05 && tel.carB.v > 0.05;
    this.carB.brakeLightMat.emissiveIntensity = brakingB ? 1.5 : 0.2;

    // 2. 更新速度矢量箭头
    this.updateVelocityArrow(
      this.arrowA,
      xAWorld,
      LANE_A_Z,
      tel.carA.v,
      this.config.showVectors
    );
    this.updateVelocityArrow(
      this.arrowB,
      xBWorld,
      LANE_B_Z,
      tel.carB.v,
      this.config.showVectors
    );

    // 3. 更新实时动态车距标尺线 Δx
    const spanWorld = Math.abs(xBWorld - xAWorld);
    const midWorld = (xAWorld + xBWorld) * 0.5;
    if (Math.abs(tel.gap) < 0.8) {
      this.gapShaftMat.color.set('#10b981'); // 相遇翠绿高亮
    } else if (tel.gap > 0) {
      this.gapShaftMat.color.set('#0f766e'); // B 在前青绿
    } else {
      this.gapShaftMat.color.set('#2563eb'); // A 反超科技蓝
    }

    this.gapBarGroup.visible = true;
    this.gapShaft.position.x = midWorld;
    this.gapShaft.scale.set(Math.max(0.04, spanWorld), 1, 1);
    this.gapCapA.position.x = xAWorld;
    this.gapCapB.position.x = xBWorld;

    // 4. 节流回调 React 遥测数据
    const now = performance.now();
    if (forceEmitTelemetry || now - this.lastTelemetryEmitMs >= 33) {
      this.lastTelemetryEmitMs = now;
      this.callbacks.onTelemetry(tel);
    }

    // 5. 60fps 投影 3D 悬浮标签（错开高度防重叠）
    this.tmpPosA.set(xAWorld, TRACK_TOP_Y + 0.62, LANE_A_Z);
    this.tmpPosB.set(xBWorld, TRACK_TOP_Y + 1.02, LANE_B_Z);
    this.tmpPosGap.set(midWorld, TRACK_TOP_Y + 0.24, 0.86);

    const hiddenPt: ProjectedPoint = { x: 0, y: 0, visible: false };
    let eqLabel = hiddenPt;
    if (this.config.showVectors && this.equalMarkerAnchorX !== null) {
      this.tmpPosEq.set(this.equalMarkerAnchorX, TRACK_TOP_Y + 0.72, -0.72);
      eqLabel = projectWorldToScreen(this.tmpPosEq, this.stage.camera, this.container);
    }

    this.callbacks.onLabels({
      carALabel: projectWorldToScreen(this.tmpPosA, this.stage.camera, this.container),
      carBLabel: projectWorldToScreen(this.tmpPosB, this.stage.camera, this.container),
      gapLabel: projectWorldToScreen(this.tmpPosGap, this.stage.camera, this.container),
      equalSpeedLabel: eqLabel,
    });
  }

  private animate = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing && !this.draggingCarB) {
      this.simTime += dt * this.playbackSpeed;
      if (this.simTime >= this.solution.duration) {
        this.simTime = this.solution.duration;
        this.playing = false;
        this.applyStateAtTime(this.simTime, true);
      } else {
        this.applyStateAtTime(this.simTime, false);
      }
    } else {
      this.applyStateAtTime(this.simTime, false);
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.cleanupPointers();
    this.resizeObserver.disconnect();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
