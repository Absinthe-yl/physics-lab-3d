import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import {
  buildMagneticTelemetry,
  computeHitZoneRange,
  evaluateParticleAtTime,
  FIELD_Y_MAX,
  FIELD_Y_MIN,
  solveMagneticTrajectory,
} from './physics';
import {
  createMagneticFieldBackdropTexture,
  createMagneticNameplateTexture,
} from './textures';
import {
  HitZoneRange,
  MAGNETIC_CIRCLE_CAMERA_PRESETS,
  MagneticCirclePresetId,
  MagneticDynamicCircleConfig,
  MagneticDynamicCircleLabels,
  MagneticDynamicCircleTelemetry,
  MagneticTrajectoryResult,
} from './types';

export interface MagneticDynamicCircleCallbacks {
  onTelemetry: (t: MagneticDynamicCircleTelemetry) => void;
  onLabels: (labels: MagneticDynamicCircleLabels) => void;
  onConfigDrag: (patch: Partial<MagneticDynamicCircleConfig>) => void;
}

const ORIGIN_X = -1.3;
const ORIGIN_Y = 3.0;
const SCALE = 1.0;

function physToWorld(x: number, y: number, z = 0): THREE.Vector3 {
  return new THREE.Vector3(ORIGIN_X + x * SCALE, ORIGIN_Y + y * SCALE, z);
}

export class MagneticDynamicCircleScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: MagneticDynamicCircleCallbacks;

  private config: MagneticDynamicCircleConfig;
  private trajectory: MagneticTrajectoryResult;
  private hitZone: HitZoneRange;
  private timeUs = 0;
  private sweepPhase = 0;
  private playing = true;
  private speed = 1;
  private rafId = 0;
  private lastTs = 0;
  private lastTelemetryEmit = 0;
  private lastFieldWidth = -1;

  // Field chamber & fluorescent screens
  private fieldPlane!: THREE.Mesh;
  private fieldBoxFrame!: THREE.LineSegments;
  private rightScreenBody!: THREE.Mesh;
  private leftHitGlow!: THREE.Mesh;
  private rightHitGlow!: THREE.Mesh;

  // Emitter & draggable handle
  private emitterGroup = new THREE.Group();
  private emitterBarrel!: THREE.Mesh;
  private dragHandleSphere!: THREE.Mesh;
  private dragHandleRing!: THREE.Mesh;
  private dragHitTarget!: THREE.Mesh;

  // Active trajectory, full reference circle, critical tangent circle
  private activeArcMesh!: THREE.Mesh;
  private fullCircleLine!: THREE.Line;
  private criticalCircleLine!: THREE.Line;
  private criticalPointMesh!: THREE.Mesh;
  private particleMesh!: THREE.Mesh;
  private centerDotMesh!: THREE.Mesh;
  private radiusLine!: THREE.Line;
  private exitMarkerMesh!: THREE.Mesh;

  // Center locus group
  private centerLocusGroup = new THREE.Group();

  // Drag state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragging = false;
  private hoverHandle = false;
  private pointerDownInCanvas = false;

  // 2D label anchors
  private emitterAnchor = new THREE.Vector3();
  private centerAnchor = new THREE.Vector3();
  private exitAnchor = new THREE.Vector3();
  private criticalAnchor = new THREE.Vector3();
  private hasCriticalPoint = false;

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: MagneticDynamicCircleConfig,
    callbacks: MagneticDynamicCircleCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.trajectory = solveMagneticTrajectory(this.config);
    this.hitZone = computeHitZoneRange(this.config);

    this.stage = createStudioStage(container, {
      fov: 33,
      shadowExtent: 9,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      MAGNETIC_CIRCLE_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.0,
        maxDistance: 24,
        minHorizontalHalfSpan: 5.0,
      }
    );

    this.buildApparatus();
    this.rebuildStaticAndLocus();
    this.rebuildActiveCircle();
    this.updateParticleVisual();
    this.bindPointerEvents();

    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.lastTs = performance.now();
    this.animate(this.lastTs);
  }

  private buildApparatus(): void {
    const { scene, renderer } = this.stage;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const baseMat = new THREE.MeshStandardMaterial({
      color: '#eae7df',
      roughness: 0.48,
      metalness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#2b323d',
      roughness: 0.4,
      metalness: 0.45,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#d8e0ea',
      roughness: 0.22,
      metalness: 0.85,
    });

    // Base plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.24, 2.2), baseMat);
    plinth.position.set(0.3, 0.18, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(8.95, 0.08, 2.32), trimMat);
    trim.position.set(0.3, 0.06, 0);
    scene.add(trim);

    // Nameplate (strict 1:1 aspect ratio, title ONLY)
    const npW = 2.4;
    const npH = 0.22;
    const npTex = createMagneticNameplateTexture(npW, npH, maxAniso);
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({ map: npTex, roughness: 0.35, metalness: 0.3 })
    );
    nameplate.position.set(0.3, 0.18, 1.106);
    scene.add(nameplate);

    const fieldH = FIELD_Y_MAX - FIELD_Y_MIN;

    // Left vertical slit & fluorescent screen (x = 0)
    const leftScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, fieldH + 0.2, 0.44),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.38, metalness: 0.45 })
    );
    leftScreen.position.set(ORIGIN_X - 0.04, ORIGIN_Y, 0);
    leftScreen.castShadow = true;
    scene.add(leftScreen);

    const leftRail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, fieldH + 0.45, 18),
      chromeMat
    );
    leftRail.position.set(ORIGIN_X - 0.14, ORIGIN_Y, 0);
    scene.add(leftRail);

    // Right fluorescent target screen (x = d)
    this.rightScreenBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, fieldH + 0.2, 0.44),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.38, metalness: 0.45 })
    );
    this.rightScreenBody.castShadow = true;
    scene.add(this.rightScreenBody);

    // Glowing fluorescent hit-zone strips on left & right screens
    const makeGlowStrip = (color: string) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 1, 0.48),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.65,
          roughness: 0.25,
          transparent: true,
          opacity: 0.9,
        })
      );
      scene.add(m);
      return m;
    };
    this.leftHitGlow = makeGlowStrip('#10b981');
    this.rightHitGlow = makeGlowStrip('#0ea5e9');

    // Magnetic field translucent backdrop plane + wireframe box
    this.fieldPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    scene.add(this.fieldPlane);

    this.fieldBoxFrame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 0.56)),
      new THREE.LineBasicMaterial({ color: '#3b82f6', transparent: true, opacity: 0.42 })
    );
    scene.add(this.fieldBoxFrame);

    // Emitter carriage & draggable aiming/speed/position handle
    const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.34), trimMat);
    carriage.castShadow = true;
    this.emitterGroup.add(carriage);

    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a94e',
      roughness: 0.25,
      metalness: 0.82,
    });
    this.emitterBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.052, 0.62, 18),
      brassMat
    );
    this.emitterBarrel.rotation.z = -Math.PI / 2;
    this.emitterBarrel.position.x = 0.31;
    this.emitterGroup.add(this.emitterBarrel);

    this.dragHandleSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 26, 20),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        roughness: 0.24,
        metalness: 0.25,
        emissive: '#9f1239',
        emissiveIntensity: 0.22,
      })
    );
    this.dragHandleSphere.castShadow = true;
    this.emitterGroup.add(this.dragHandleSphere);

    this.dragHandleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.21, 0.018, 12, 32),
      new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.45 })
    );
    this.emitterGroup.add(this.dragHandleRing);

    this.dragHitTarget = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 16, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.emitterGroup.add(this.dragHitTarget);
    scene.add(this.emitterGroup);

    // Active real trajectory arc inside the field
    this.activeArcMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        roughness: 0.24,
        metalness: 0.2,
        emissive: '#1d4ed8',
        emissiveIntensity: 0.22,
      })
    );
    scene.add(this.activeArcMesh);

    // Full 360° dashed reference circle (makes "旋转圆 / 放缩圆 / 平移圆" visually obvious!)
    this.fullCircleLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({
        color: '#3b82f6',
        dashSize: 0.14,
        gapSize: 0.1,
        transparent: true,
        opacity: 0.45,
      })
    );
    scene.add(this.fullCircleLine);

    // Critical right-boundary tangent circle (rose dashed)
    this.criticalCircleLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({
        color: '#e11d48',
        dashSize: 0.13,
        gapSize: 0.09,
        transparent: true,
        opacity: 0.58,
      })
    );
    scene.add(this.criticalCircleLine);

    this.criticalPointMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 20, 16),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#be123c',
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    );
    scene.add(this.criticalPointMesh);

    // Moving golden particle
    this.particleMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 28, 22),
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        roughness: 0.2,
        metalness: 0.35,
        emissive: '#d97706',
        emissiveIntensity: 0.35,
      })
    );
    this.particleMesh.castShadow = true;
    scene.add(this.particleMesh);

    // Circle center O' marker + dashed radius line
    this.centerDotMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 20, 16),
      new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.3, metalness: 0.2 })
    );
    scene.add(this.centerDotMesh);

    this.radiusLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineDashedMaterial({
        color: '#0f766e',
        dashSize: 0.12,
        gapSize: 0.08,
        transparent: true,
        opacity: 0.78,
      })
    );
    scene.add(this.radiusLine);

    // Exit landing spot marker on screen
    this.exitMarkerMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 20, 16),
      new THREE.MeshStandardMaterial({
        color: '#059669',
        emissive: '#059669',
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    );
    scene.add(this.exitMarkerMesh);

    scene.add(this.centerLocusGroup);
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
      const mat = (child as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    }
  }

  private buildCirclePoints(cx: number, cy: number, R: number, z: number): THREE.Vector3[] {
    const pts: THREE.Vector3[] = [];
    const segs = 96;
    for (let i = 0; i <= segs; i++) {
      const phi = (i / segs) * Math.PI * 2;
      pts.push(physToWorld(cx + R * Math.cos(phi), cy + R * Math.sin(phi), z));
    }
    return pts;
  }

  /**
   * Rebuilds field backdrop, hit-zone glow strips, center locus O', and critical tangent circle.
   */
  private rebuildStaticAndLocus(): void {
    const fieldH = FIELD_Y_MAX - FIELD_Y_MIN;
    const d = this.config.stripWidthM;

    if (Math.abs(d - this.lastFieldWidth) > 0.001) {
      this.lastFieldWidth = d;
      const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
      const oldMap = (this.fieldPlane.material as THREE.MeshBasicMaterial).map;
      if (oldMap) oldMap.dispose();
      (this.fieldPlane.material as THREE.MeshBasicMaterial).map =
        createMagneticFieldBackdropTexture(d, fieldH, maxAniso);
      (this.fieldPlane.material as THREE.MeshBasicMaterial).needsUpdate = true;

      this.fieldPlane.scale.set(d * SCALE, fieldH * SCALE, 1);
      this.fieldPlane.position.set(ORIGIN_X + (d * SCALE) / 2, ORIGIN_Y, -0.06);

      this.fieldBoxFrame.scale.set(d * SCALE, fieldH * SCALE, 1);
      this.fieldBoxFrame.position.set(ORIGIN_X + (d * SCALE) / 2, ORIGIN_Y, 0);

      this.rightScreenBody.position.set(ORIGIN_X + d * SCALE + 0.045, ORIGIN_Y, 0);
    }

    // Compute glowing fluorescent hit-zone bands on left & right screens
    this.hitZone = computeHitZoneRange(this.config);

    if (
      this.hitZone.leftMinY !== null &&
      this.hitZone.leftMaxY !== null &&
      this.hitZone.leftMaxY - this.hitZone.leftMinY > 0.05
    ) {
      const h = this.hitZone.leftMaxY - this.hitZone.leftMinY;
      const mid = (this.hitZone.leftMinY + this.hitZone.leftMaxY) / 2;
      this.leftHitGlow.visible = true;
      this.leftHitGlow.scale.set(1, h * SCALE, 1);
      this.leftHitGlow.position.set(ORIGIN_X + 0.01, ORIGIN_Y + mid * SCALE, 0);
    } else {
      this.leftHitGlow.visible = false;
    }

    if (
      this.hitZone.rightMinY !== null &&
      this.hitZone.rightMaxY !== null &&
      this.hitZone.rightMaxY - this.hitZone.rightMinY > 0.05
    ) {
      const h = this.hitZone.rightMaxY - this.hitZone.rightMinY;
      const mid = (this.hitZone.rightMinY + this.hitZone.rightMaxY) / 2;
      this.rightHitGlow.visible = true;
      this.rightHitGlow.scale.set(1, h * SCALE, 1);
      this.rightHitGlow.position.set(ORIGIN_X + d * SCALE - 0.01, ORIGIN_Y + mid * SCALE, 0);
    } else {
      this.rightHitGlow.visible = false;
    }

    // Critical right-boundary tangent circle (rotate or scale mode)
    this.hasCriticalPoint = false;
    const R = this.config.speedUnit / this.config.fieldBT;
    if (this.config.showCriticalCircle && this.config.mode === 'rotate') {
      const sinCrit = 1 - d / R;
      if (sinCrit >= -0.95 && sinCrit <= 0.95) {
        const aCrit = Math.asin(sinCrit);
        const cx = -R * Math.sin(aCrit);
        const cy = this.config.entryYM + R * Math.cos(aCrit);
        if (cy >= FIELD_Y_MIN && cy <= FIELD_Y_MAX) {
          this.criticalCircleLine.visible = true;
          this.criticalCircleLine.geometry.dispose();
          this.criticalCircleLine.geometry = new THREE.BufferGeometry().setFromPoints(
            this.buildCirclePoints(cx, cy, R, 0.015)
          );
          this.criticalCircleLine.computeLineDistances();

          const critPos = physToWorld(d, cy, 0.05);
          this.criticalPointMesh.visible = true;
          this.criticalPointMesh.position.copy(critPos);
          this.criticalAnchor.copy(critPos).add(new THREE.Vector3(0.68, 0, 0));
          this.hasCriticalPoint = true;
        }
      }
    } else if (this.config.showCriticalCircle && this.config.mode === 'scale') {
      const alphaRad = (this.config.angleDeg * Math.PI) / 180;
      const rCrit = d / Math.max(0.2, 1 - Math.sin(alphaRad));
      const cx = -rCrit * Math.sin(alphaRad);
      const cy = this.config.entryYM + rCrit * Math.cos(alphaRad);
      if (rCrit <= 4.2 && cy >= FIELD_Y_MIN && cy <= FIELD_Y_MAX) {
        this.criticalCircleLine.visible = true;
        this.criticalCircleLine.geometry.dispose();
        this.criticalCircleLine.geometry = new THREE.BufferGeometry().setFromPoints(
          this.buildCirclePoints(cx, cy, rCrit, 0.015)
        );
        this.criticalCircleLine.computeLineDistances();

        const critPos = physToWorld(d, cy, 0.05);
        this.criticalPointMesh.visible = true;
        this.criticalPointMesh.position.copy(critPos);
        this.criticalAnchor.copy(critPos).add(new THREE.Vector3(0.68, 0, 0));
        this.hasCriticalPoint = true;
      }
    }

    if (!this.hasCriticalPoint) {
      this.criticalCircleLine.visible = false;
      this.criticalPointMesh.visible = false;
    }

    // Center locus O' curve
    this.clearGroup(this.centerLocusGroup);
    if (this.config.showCenterLocus) {
      const locusPts: THREE.Vector3[] = [];
      if (this.config.mode === 'rotate') {
        for (let deg = -65; deg <= 65; deg += 4) {
          const rad = (deg * Math.PI) / 180;
          locusPts.push(
            physToWorld(-R * Math.sin(rad), this.config.entryYM + R * Math.cos(rad), 0.02)
          );
        }
      } else if (this.config.mode === 'scale') {
        const rad = (this.config.angleDeg * Math.PI) / 180;
        for (let r = 0.6; r <= 3.8; r += 0.2) {
          locusPts.push(
            physToWorld(-r * Math.sin(rad), this.config.entryYM + r * Math.cos(rad), 0.02)
          );
        }
      } else {
        const rad = (this.config.angleDeg * Math.PI) / 180;
        for (let y0 = -1.5; y0 <= 0.9; y0 += 0.15) {
          locusPts.push(physToWorld(-R * Math.sin(rad), y0 + R * Math.cos(rad), 0.02));
        }
      }
      if (locusPts.length >= 2) {
        const locusLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(locusPts),
          new THREE.LineDashedMaterial({
            color: '#0f766e',
            dashSize: 0.14,
            gapSize: 0.09,
            transparent: true,
            opacity: 0.85,
          })
        );
        locusLine.computeLineDistances();
        this.centerLocusGroup.add(locusLine);
      }
    }
  }

  /**
   * Rebuilds ONLY the active dynamic circle & emitter (fast 60fps during auto-sweep or drag).
   */
  private rebuildActiveCircle(): void {
    this.trajectory = solveMagneticTrajectory(this.config);

    // Emitter carriage & aiming barrel
    const alphaRad = (this.config.angleDeg * Math.PI) / 180;
    const handleDist =
      this.config.mode === 'scale'
        ? 0.52 + ((this.config.speedUnit - 0.8) / (4.2 - 0.8)) * 0.88
        : 0.74;
    this.emitterGroup.position.copy(physToWorld(0, this.config.entryYM, 0.04));
    this.emitterBarrel.rotation.z = alphaRad - Math.PI / 2;
    this.emitterBarrel.position.set(
      Math.cos(alphaRad) * 0.31,
      Math.sin(alphaRad) * 0.31,
      0
    );
    const hx = Math.cos(alphaRad) * handleDist;
    const hy = Math.sin(alphaRad) * handleDist;
    this.dragHandleSphere.position.set(hx, hy, 0);
    this.dragHandleRing.position.set(hx, hy, 0);
    this.dragHitTarget.position.set(hx, hy, 0);

    // Active real trajectory arc inside magnetic field
    const pts = this.trajectory.arcPoints.map((p) => physToWorld(p.x, p.y, 0.045));
    this.activeArcMesh.geometry.dispose();
    if (pts.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(pts);
      this.activeArcMesh.geometry = new THREE.TubeGeometry(curve, 56, 0.036, 10, false);
    }
    const arcMat = this.activeArcMesh.material as THREE.MeshStandardMaterial;
    arcMat.color.set(this.trajectory.isTangentCritical ? '#e11d48' : '#2563eb');
    arcMat.emissive.set(this.trajectory.isTangentCritical ? '#be123c' : '#1d4ed8');

    // Full 360° dashed reference circle
    this.fullCircleLine.visible = this.config.showFullCircle;
    if (this.config.showFullCircle) {
      this.fullCircleLine.geometry.dispose();
      this.fullCircleLine.geometry = new THREE.BufferGeometry().setFromPoints(
        this.buildCirclePoints(
          this.trajectory.centerX,
          this.trajectory.centerY,
          this.trajectory.radiusM,
          0.025
        )
      );
      this.fullCircleLine.computeLineDistances();
    }

    // Center O' & exit marker
    const centerPos = physToWorld(this.trajectory.centerX, this.trajectory.centerY, 0.05);
    const exitPos = physToWorld(this.trajectory.exitX, this.trajectory.exitY, 0.05);
    this.centerDotMesh.position.copy(centerPos);
    this.exitMarkerMesh.position.copy(exitPos);

    // Anchors
    this.emitterAnchor
      .copy(physToWorld(0, this.config.entryYM, 0.15))
      .add(new THREE.Vector3(-0.78, -0.25, 0));
    this.centerAnchor.copy(centerPos).add(new THREE.Vector3(0, 0.28, 0));
    const exitOffset =
      this.trajectory.exitBoundary === 'left'
        ? new THREE.Vector3(-0.82, 0.2, 0)
        : this.trajectory.exitBoundary === 'top'
          ? new THREE.Vector3(0.75, 0.25, 0)
          : new THREE.Vector3(0.78, 0.22, 0);
    this.exitAnchor.copy(exitPos).add(exitOffset);
  }

  private updateParticleVisual(): void {
    const pos = evaluateParticleAtTime(this.trajectory, this.timeUs);
    const pWorld = physToWorld(pos.x, pos.y, 0.065);
    this.particleMesh.position.copy(pWorld);

    const cWorld = physToWorld(this.trajectory.centerX, this.trajectory.centerY, 0.05);
    this.radiusLine.geometry.setFromPoints([cWorld, pWorld]);
    this.radiusLine.computeLineDistances();

    (this.dragHandleRing.material as THREE.MeshBasicMaterial).opacity = this.dragging
      ? 0.9
      : this.hoverHandle
        ? 0.75
        : 0.4;
  }

  private bindPointerEvents(): void {
    const dom = this.stage.renderer.domElement;

    const updatePointer = (ev: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      this.pointerDownInCanvas = true;
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.raycaster.intersectObject(this.dragHitTarget, false).length > 0) {
        this.dragging = true;
        this.cameraRig.setEnabled(false);
        // Pause auto-sweep when the user grabs the 3D emitter directly
        if (this.config.autoSweep) {
          this.config.autoSweep = false;
          this.callbacks.onConfigDrag({ autoSweep: false });
        }
        dom.style.cursor = 'grabbing';
        dom.setPointerCapture(ev.pointerId);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.dragging) {
        const hitPt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
          const physX = (hitPt.x - ORIGIN_X) / SCALE;
          const physY = (hitPt.y - ORIGIN_Y) / SCALE;

          if (this.config.mode === 'rotate') {
            const dx = Math.max(0.12, physX);
            const dy = physY - this.config.entryYM;
            const deg = Math.max(-65, Math.min(65, Math.round((Math.atan2(dy, dx) * 180) / Math.PI)));
            if (deg !== this.config.angleDeg) {
              this.config.angleDeg = deg;
              this.rebuildActiveCircle();
              this.timeUs = Math.min(this.timeUs, this.trajectory.flightTimeUs);
              this.updateParticleVisual();
              this.callbacks.onConfigDrag({ angleDeg: deg });
              this.emitTelemetryNow();
            }
          } else if (this.config.mode === 'scale') {
            const dist = Math.hypot(physX, physY - this.config.entryYM);
            const norm = Math.max(0, Math.min(1, (dist - 0.52) / 0.88));
            const nextV = Math.round((0.8 + norm * (4.2 - 0.8)) * 20) / 20;
            if (Math.abs(nextV - this.config.speedUnit) > 0.01) {
              this.config.speedUnit = nextV;
              this.rebuildActiveCircle();
              this.timeUs = Math.min(this.timeUs, this.trajectory.flightTimeUs);
              this.updateParticleVisual();
              this.callbacks.onConfigDrag({ speedUnit: nextV });
              this.emitTelemetryNow();
            }
          } else {
            const nextY = Math.max(-1.5, Math.min(0.9, Math.round(physY * 20) / 20));
            if (Math.abs(nextY - this.config.entryYM) > 0.01) {
              this.config.entryYM = nextY;
              this.rebuildActiveCircle();
              this.timeUs = Math.min(this.timeUs, this.trajectory.flightTimeUs);
              this.updateParticleVisual();
              this.callbacks.onConfigDrag({ entryYM: nextY });
              this.emitTelemetryNow();
            }
          }
        }
        return;
      }

      this.hoverHandle = this.raycaster.intersectObject(this.dragHitTarget, false).length > 0;
      dom.style.cursor = this.hoverHandle ? 'grab' : '';
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!this.pointerDownInCanvas) return;
      this.pointerDownInCanvas = false;
      if (this.dragging) {
        this.dragging = false;
        this.cameraRig.setEnabled(true);
        dom.style.cursor = this.hoverHandle ? 'grab' : '';
        if (dom.hasPointerCapture(ev.pointerId)) {
          dom.releasePointerCapture(ev.pointerId);
        }
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    this.unbindPointer = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }

  private unbindPointer: () => void = () => {};

  private emitTelemetryNow(): void {
    this.callbacks.onTelemetry(
      buildMagneticTelemetry(
        this.config,
        this.trajectory,
        this.hitZone,
        this.timeUs,
        this.playing,
        this.speed
      )
    );
  }

  private animate = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    // Gentle continuous auto-sweep so the circle visibly rotates / scales / translates
    if (this.config.autoSweep && !this.dragging) {
      this.sweepPhase += dt * 0.65 * this.speed;
      const wave = Math.sin(this.sweepPhase);
      if (this.config.mode === 'rotate') {
        this.config.angleDeg = wave * 56;
      } else if (this.config.mode === 'scale') {
        this.config.speedUnit = 2.3 + wave * 1.45;
      } else {
        this.config.entryYM = -0.3 + wave * 1.05;
      }
      this.rebuildActiveCircle();
    }

    if (this.playing) {
      const dur = Math.max(0.5, this.trajectory.flightTimeUs);
      this.timeUs = (this.timeUs + dt * 15 * this.speed) % dur;
    }

    this.updateParticleVisual();
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    const { camera } = this.stage;
    this.callbacks.onLabels({
      emitter: projectWorldToScreen(this.emitterAnchor, camera, this.container),
      center: projectWorldToScreen(this.centerAnchor, camera, this.container),
      exit: projectWorldToScreen(this.exitAnchor, camera, this.container),
      critical: this.hasCriticalPoint
        ? projectWorldToScreen(this.criticalAnchor, camera, this.container)
        : { x: 0, y: 0, visible: false },
    });

    if (ts - this.lastTelemetryEmit > 55) {
      this.lastTelemetryEmit = ts;
      this.emitTelemetryNow();
    }
  };

  public updateConfig(next: MagneticDynamicCircleConfig): void {
    const modeChanged = next.mode !== this.config.mode;
    this.config = { ...next };
    if (modeChanged) {
      this.sweepPhase = 0;
    }
    this.rebuildStaticAndLocus();
    this.rebuildActiveCircle();
    this.timeUs = Math.min(this.timeUs, Math.max(0.1, this.trajectory.flightTimeUs));
    this.updateParticleVisual();
    this.emitTelemetryNow();
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
    this.emitTelemetryNow();
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
    this.emitTelemetryNow();
  }

  public seek(tUs: number): void {
    this.timeUs = Math.max(0, Math.min(this.trajectory.flightTimeUs, tUs));
    this.updateParticleVisual();
    this.emitTelemetryNow();
  }

  public restart(): void {
    this.timeUs = 0;
    this.playing = true;
    this.updateParticleVisual();
    this.emitTelemetryNow();
  }

  public setCameraPreset(presetId: MagneticCirclePresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.unbindPointer();
    this.resizeObserver.disconnect();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
