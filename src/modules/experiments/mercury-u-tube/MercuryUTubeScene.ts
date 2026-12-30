import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { solveMercuryUTube } from './physics';
import {
  createUTubeNameplateTexture,
  createUTubeScaleTexture,
} from './textures';
import {
  MERCURY_UTUBE_CAMERA_PRESETS,
  MercuryUTubeConfig,
  MercuryUTubeLabels,
  MercuryUTubePresetId,
  MercuryUTubeTelemetry,
  TUBE_ARM_HEIGHT_CM,
} from './types';

export interface MercuryUTubeCallbacks {
  onTelemetry: (t: MercuryUTubeTelemetry) => void;
  onLabels: (labels: MercuryUTubeLabels) => void;
  onTiltDrag: (tiltDeg: number) => void;
}

const CM_TO_W = 0.076;
const ARM_HALF_X = 0.62;
const PIVOT_Y = 1.24;
const TUBE_OUTER_R = 0.145;
const TUBE_INNER_R = 0.112;

export class MercuryUTubeScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: MercuryUTubeCallbacks;

  private config: MercuryUTubeConfig;
  private telemetry: MercuryUTubeTelemetry;
  private rafId = 0;
  private lastTs = 0;

  private tiltGroup = new THREE.Group();
  private leftHgMesh!: THREE.Mesh;
  private rightHgMesh!: THREE.Mesh;
  private gasAFillMesh!: THREE.Mesh;
  private gasBFillMesh!: THREE.Mesh;
  private rightSealedCap!: THREE.Mesh;
  private refLevelLine!: THREE.Line;
  private deltaHLine!: THREE.Line;

  // World-space vertical plumb-line showing true vertical height Δh cosθ
  private verticalPlumbLine!: THREE.Line;
  // Acceleration direction arrow (visible in accel mode)
  private accelArrowGroup = new THREE.Group();
  private accelShaft!: THREE.Mesh;
  private accelHead!: THREE.Mesh;

  // Draggable tilt handle (visible in tilt mode)
  private tiltHandleGroup = new THREE.Group();
  private tiltHandleRing!: THREE.Mesh;
  private tiltHit!: THREE.Mesh;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragging = false;
  private hover = false;
  private pointerDownInCanvas = false;

  private gasAAnchor = new THREE.Vector3();
  private rightTopAnchor = new THREE.Vector3();
  private deltaHAnchor = new THREE.Vector3();
  private actionHintAnchor = new THREE.Vector3();

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: MercuryUTubeConfig,
    callbacks: MercuryUTubeCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.telemetry = solveMercuryUTube(this.config);

    this.stage = createStudioStage(container, { fov: 32, shadowExtent: 8 });
    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      MERCURY_UTUBE_CAMERA_PRESETS,
      'front',
      { minDistance: 3.4, maxDistance: 20, minHorizontalHalfSpan: 4.2 }
    );

    this.buildApparatus();
    this.syncVisuals();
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

    const baseMat = new THREE.MeshStandardMaterial({ color: '#eae7df', roughness: 0.48, metalness: 0.08 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#2b323d', roughness: 0.4, metalness: 0.45 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a94e', roughness: 0.28, metalness: 0.8 });
    const hgMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.08, metalness: 0.96 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#f0f9ff',
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });

    // Plinth + nameplate
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.24, 2.2), baseMat);
    plinth.position.set(0, 0.18, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(6.95, 0.08, 2.32), trimMat);
    trim.position.set(0, 0.06, 0);
    scene.add(trim);

    const npW = 2.4;
    const npH = 0.22;
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: createUTubeNameplateTexture(npW, npH, maxAniso),
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    nameplate.position.set(0, 0.18, 1.106);
    scene.add(nameplate);

    // Elevated central pivot stand
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.96, 20), trimMat);
    stand.position.set(0, 0.76, -0.18);
    scene.add(stand);

    this.tiltGroup.position.set(0, PIVOT_Y, 0);
    scene.add(this.tiltGroup);

    const armH = TUBE_ARM_HEIGHT_CM * CM_TO_W;

    // Backing scale board
    const boardW = 2.05;
    const boardH = armH + 0.36;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(boardW, boardH, 0.06),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 })
    );
    board.position.set(0, armH / 2 + 0.1, -0.22);
    board.castShadow = true;
    this.tiltGroup.add(board);

    const scaleFace = new THREE.Mesh(
      new THREE.PlaneGeometry(boardW * 0.94, armH + 0.22),
      new THREE.MeshStandardMaterial({
        map: createUTubeScaleTexture(boardW * 0.94, armH + 0.22, TUBE_ARM_HEIGHT_CM, maxAniso),
        roughness: 0.4,
      })
    );
    scaleFace.position.set(0, armH / 2 + 0.1, -0.188);
    this.tiltGroup.add(scaleFace);

    // Glass U-tube arms & U-bend
    const leftGlass = new THREE.Mesh(new THREE.CylinderGeometry(TUBE_OUTER_R, TUBE_OUTER_R, armH, 28, 1, true), glassMat);
    leftGlass.position.set(-ARM_HALF_X, armH / 2, 0);
    const rightGlass = new THREE.Mesh(new THREE.CylinderGeometry(TUBE_OUTER_R, TUBE_OUTER_R, armH, 28, 1, true), glassMat);
    rightGlass.position.set(ARM_HALF_X, armH / 2, 0);
    const uBendGlass = new THREE.Mesh(new THREE.TorusGeometry(ARM_HALF_X, TUBE_OUTER_R, 18, 36, Math.PI), glassMat);
    uBendGlass.rotation.z = Math.PI;
    this.tiltGroup.add(leftGlass, rightGlass, uBendGlass);

    // Left sealed brass cap (always sealed)
    const leftCap = new THREE.Mesh(new THREE.CylinderGeometry(TUBE_OUTER_R + 0.02, TUBE_OUTER_R + 0.02, 0.12, 24), brassMat);
    leftCap.position.set(-ARM_HALF_X, armH + 0.06, 0);
    this.tiltGroup.add(leftCap);

    // Right sealed brass cap (visible ONLY in dual-gas mode!)
    this.rightSealedCap = new THREE.Mesh(new THREE.CylinderGeometry(TUBE_OUTER_R + 0.02, TUBE_OUTER_R + 0.02, 0.12, 24), brassMat);
    this.rightSealedCap.position.set(ARM_HALF_X, armH + 0.06, 0);
    this.tiltGroup.add(this.rightSealedCap);

    // Mercury U-bend + left & right columns
    const uBendHg = new THREE.Mesh(new THREE.TorusGeometry(ARM_HALF_X, TUBE_INNER_R, 16, 36, Math.PI), hgMat);
    uBendHg.rotation.z = Math.PI;
    this.tiltGroup.add(uBendHg);

    this.leftHgMesh = new THREE.Mesh(new THREE.CylinderGeometry(TUBE_INNER_R, TUBE_INNER_R, 1, 24), hgMat);
    this.rightHgMesh = new THREE.Mesh(new THREE.CylinderGeometry(TUBE_INNER_R, TUBE_INNER_R, 1, 24), hgMat);
    this.tiltGroup.add(this.leftHgMesh, this.rightHgMesh);

    // Left trapped gas A (amber-orange) & right trapped gas B (sky-blue, dual-gas mode)
    this.gasAFillMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(TUBE_INNER_R * 0.96, TUBE_INNER_R * 0.96, 1, 20),
      new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.32 })
    );
    this.gasBFillMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(TUBE_INNER_R * 0.96, TUBE_INNER_R * 0.96, 1, 20),
      new THREE.MeshBasicMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.32 })
    );
    this.tiltGroup.add(this.gasAFillMesh, this.gasBFillMesh);

    // Initial reference level dashed line (shows how far left meniscus rose/fell!)
    this.refLevelLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({ color: '#64748b', dashSize: 0.07, gapSize: 0.05 })
    );
    this.tiltGroup.add(this.refLevelLine);

    // Along-tube Δh comparison line
    this.deltaHLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({ color: '#e11d48', dashSize: 0.08, gapSize: 0.06 })
    );
    this.tiltGroup.add(this.deltaHLine);

    // World-space TRUE vertical plumb-line (highlights Δh cosθ in tilt mode!)
    this.verticalPlumbLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: '#e11d48' })
    );
    scene.add(this.verticalPlumbLine);

    // Vertical acceleration arrow (accel mode)
    const aMat = new THREE.MeshStandardMaterial({ color: '#2563eb', emissive: '#1d4ed8', emissiveIntensity: 0.2, roughness: 0.3 });
    this.accelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 14), aMat);
    this.accelHead = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 16), aMat);
    this.accelArrowGroup.add(this.accelShaft, this.accelHead);
    scene.add(this.accelArrowGroup);

    // Draggable tilt handle on top-right of board (visible in tilt mode)
    const handlePos = new THREE.Vector3(boardW * 0.5 + 0.16, armH + 0.12, 0);
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 24, 18),
      new THREE.MeshStandardMaterial({ color: '#e11d48', emissive: '#9f1239', emissiveIntensity: 0.22, roughness: 0.24 })
    );
    knob.position.copy(handlePos);
    this.tiltHandleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.016, 12, 28),
      new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.48 })
    );
    this.tiltHandleRing.position.copy(handlePos);
    this.tiltHit = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), new THREE.MeshBasicMaterial({ visible: false }));
    this.tiltHit.position.copy(handlePos);
    this.tiltHandleGroup.add(knob, this.tiltHandleRing, this.tiltHit);
    this.tiltGroup.add(this.tiltHandleGroup);
  }

  private syncVisuals(): void {
    this.telemetry = solveMercuryUTube(this.config);
    const isTilt = this.config.mode === 'tilt';
    const isDual = this.config.mode === 'dual-gas';
    const isAccel = this.config.mode === 'accel';

    const tiltDeg = isTilt ? this.config.tiltDeg : 0;
    this.tiltGroup.rotation.z = -(tiltDeg * Math.PI) / 180;
    this.tiltHandleGroup.visible = isTilt;
    this.rightSealedCap.visible = isDual;
    this.gasBFillMesh.visible = isDual;

    const armH = TUBE_ARM_HEIGHT_CM * CM_TO_W;
    const hL = this.telemetry.leftHgHeightCm * CM_TO_W;
    const hR = this.telemetry.rightHgHeightCm * CM_TO_W;
    const hRef = this.telemetry.refLeftHgCm * CM_TO_W;
    const gA = this.telemetry.gasALengthCm * CM_TO_W;
    const gB = this.telemetry.gasBLengthCm * CM_TO_W;

    this.leftHgMesh.scale.set(1, hL, 1);
    this.leftHgMesh.position.set(-ARM_HALF_X, hL / 2, 0);
    this.rightHgMesh.scale.set(1, hR, 1);
    this.rightHgMesh.position.set(ARM_HALF_X, hR / 2, 0);

    this.gasAFillMesh.scale.set(1, gA, 1);
    this.gasAFillMesh.position.set(-ARM_HALF_X, armH - gA / 2, 0);
    this.gasBFillMesh.scale.set(1, gB, 1);
    this.gasBFillMesh.position.set(ARM_HALF_X, armH - gB / 2, 0);

    // Reference initial left level line
    this.refLevelLine.geometry.dispose();
    this.refLevelLine.geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-ARM_HALF_X - 0.32, hRef, 0.16),
      new THREE.Vector3(-ARM_HALF_X + 0.32, hRef, 0.16),
    ]);
    this.refLevelLine.computeLineDistances();

    // Along-tube Δh comparison line
    this.deltaHLine.geometry.dispose();
    this.deltaHLine.geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-ARM_HALF_X, hL, 0.16),
      new THREE.Vector3(ARM_HALF_X, hL, 0.16),
      new THREE.Vector3(ARM_HALF_X, hR, 0.16),
    ]);
    this.deltaHLine.computeLineDistances();

    // World-space vertical plumb height indicator (visible in tilt mode when tilt > 0)
    this.tiltGroup.updateMatrixWorld(true);
    const pLeftW = new THREE.Vector3(-ARM_HALF_X, hL, 0.18).applyMatrix4(this.tiltGroup.matrixWorld);
    const pRightW = new THREE.Vector3(ARM_HALF_X, hR, 0.18).applyMatrix4(this.tiltGroup.matrixWorld);

    this.verticalPlumbLine.visible = isTilt && tiltDeg > 2;
    if (this.verticalPlumbLine.visible) {
      const plumbX = Math.max(pLeftW.x, pRightW.x) + 0.45;
      this.verticalPlumbLine.geometry.dispose();
      this.verticalPlumbLine.geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(pLeftW.x, pLeftW.y, 0.18),
        new THREE.Vector3(plumbX, pLeftW.y, 0.18),
        new THREE.Vector3(plumbX, pRightW.y, 0.18),
        new THREE.Vector3(pRightW.x, pRightW.y, 0.18),
      ]);
    }

    // Acceleration arrow (visible in accel mode when |a| > 0.2)
    const a = this.config.accelMs2;
    this.accelArrowGroup.visible = isAccel && Math.abs(a) > 0.2;
    if (this.accelArrowGroup.visible) {
      const sign = a >= 0 ? 1 : -1;
      const len = 0.55 + (Math.abs(a) / 10) * 0.85;
      const shaftLen = Math.max(0.2, len - 0.24);
      this.accelArrowGroup.position.set(1.85, 2.55, 0);
      this.accelShaft.scale.set(1, shaftLen, 1);
      this.accelShaft.position.y = sign * (shaftLen / 2);
      this.accelHead.position.y = sign * (shaftLen + 0.12);
      this.accelHead.rotation.z = sign >= 0 ? 0 : Math.PI;
    }

    // Update world-space label anchors
    this.gasAAnchor.set(-ARM_HALF_X - 0.95, armH - gA * 0.45, 0.15).applyMatrix4(this.tiltGroup.matrixWorld);
    this.rightTopAnchor.set(ARM_HALF_X + 0.85, armH - (isDual ? gB * 0.45 : 0.2), 0.15).applyMatrix4(this.tiltGroup.matrixWorld);
    this.deltaHAnchor.set(
      isTilt ? Math.max(pLeftW.x, pRightW.x) + 0.95 : ARM_HALF_X + 0.92,
      (pLeftW.y + pRightW.y) * 0.5,
      0.18
    );

    if (isTilt) {
      this.actionHintAnchor.copy(this.tiltHit.position).add(new THREE.Vector3(0.42, 0.28, 0)).applyMatrix4(this.tiltGroup.matrixWorld);
    } else if (isAccel) {
      this.actionHintAnchor.set(1.85, 3.85, 0);
    } else {
      this.actionHintAnchor.set(0, PIVOT_Y + armH + 0.55, 0);
    }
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
      if (this.config.mode !== 'tilt') return;
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.raycaster.intersectObject(this.tiltHit, false).length > 0) {
        this.dragging = true;
        this.cameraRig.setEnabled(false);
        dom.style.cursor = 'grabbing';
        dom.setPointerCapture(ev.pointerId);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (this.config.mode !== 'tilt') return;
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.dragging) {
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, pt)) {
          const dx = pt.x;
          const dy = Math.max(0.2, pt.y - PIVOT_Y);
          const rawAngle = (Math.atan2(dx, dy) * 180) / Math.PI - 16;
          const nextTilt = Math.max(0, Math.min(65, Math.round(rawAngle)));
          if (nextTilt !== this.config.tiltDeg) {
            this.config.tiltDeg = nextTilt;
            this.syncVisuals();
            this.callbacks.onTiltDrag(nextTilt);
            this.callbacks.onTelemetry(this.telemetry);
          }
        }
        return;
      }
      this.hover = this.raycaster.intersectObject(this.tiltHit, false).length > 0;
      dom.style.cursor = this.hover ? 'grab' : '';
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!this.pointerDownInCanvas) return;
      this.pointerDownInCanvas = false;
      if (this.dragging) {
        this.dragging = false;
        this.cameraRig.setEnabled(true);
        dom.style.cursor = this.hover ? 'grab' : '';
        if (dom.hasPointerCapture(ev.pointerId)) dom.releasePointerCapture(ev.pointerId);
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

  private animate = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    (this.tiltHandleRing.material as THREE.MeshBasicMaterial).opacity = this.dragging
      ? 0.9
      : this.hover
        ? 0.78
        : 0.42;

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    const { camera } = this.stage;
    this.callbacks.onLabels({
      gasA: projectWorldToScreen(this.gasAAnchor, camera, this.container),
      rightTop: projectWorldToScreen(this.rightTopAnchor, camera, this.container),
      deltaH: projectWorldToScreen(this.deltaHAnchor, camera, this.container),
      actionHint: projectWorldToScreen(this.actionHintAnchor, camera, this.container),
    });
  };

  public updateConfig(next: MercuryUTubeConfig): void {
    this.config = { ...next };
    this.syncVisuals();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setCameraPreset(presetId: MercuryUTubePresetId): void {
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
