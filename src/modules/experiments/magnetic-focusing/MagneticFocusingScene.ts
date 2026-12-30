import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { buildFocusingTelemetry, RAY_COUNT, solveFocusingBeams } from './physics';
import {
  createCircularFieldTexture,
  createFocusingNameplateTexture,
} from './textures';
import {
  BeamRayTrajectory,
  MAGNETIC_FOCUSING_CAMERA_PRESETS,
  MagneticFocusingConfig,
  MagneticFocusingLabels,
  MagneticFocusingPresetId,
  MagneticFocusingTelemetry,
} from './types';

export interface MagneticFocusingCallbacks {
  onTelemetry: (t: MagneticFocusingTelemetry) => void;
  onLabels: (labels: MagneticFocusingLabels) => void;
  onConfigDrag: (patch: Partial<MagneticFocusingConfig>) => void;
}

const CENTER_Y = 2.65;

function pToW(x: number, y: number, z = 0): THREE.Vector3 {
  return new THREE.Vector3(x, CENTER_Y + y, z);
}

export class MagneticFocusingScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: MagneticFocusingCallbacks;

  private config: MagneticFocusingConfig;
  private rays: BeamRayTrajectory[] = [];
  private playing = true;
  private timeFrac = 0;
  private rafId = 0;
  private lastTs = 0;
  private lastEmit = 0;

  // Dynamic meshes
  private fieldDisc!: THREE.Mesh;
  private fieldRing!: THREE.Mesh;
  private raysGroup = new THREE.Group();
  private rhombusGroup = new THREE.Group();
  private particles: THREE.Mesh[] = [];
  private focusMarker!: THREE.Mesh;
  private orbitCenterMarker!: THREE.Mesh;

  // Interactive draggable radius ring/handle to adjust orbit radius R directly in 3D
  private dragRing!: THREE.Mesh;
  private dragHit!: THREE.Mesh;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragging = false;
  private hover = false;
  private pointerDownInCanvas = false;

  private fieldCenterAnchor = new THREE.Vector3();
  private orbitCenterAnchor = new THREE.Vector3();
  private focusAnchor = new THREE.Vector3();
  private entryAnchor = new THREE.Vector3();

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: MagneticFocusingConfig,
    callbacks: MagneticFocusingCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, { fov: 33, shadowExtent: 9 });
    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      MAGNETIC_FOCUSING_CAMERA_PRESETS,
      'front',
      { minDistance: 3.8, maxDistance: 24, minHorizontalHalfSpan: 5.0 }
    );

    this.buildApparatus();
    this.rebuildBeams();
    this.updateParticles();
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

    // Plinth + nameplate
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.24, 2.2), baseMat);
    plinth.position.set(0, 0.18, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(8.75, 0.08, 2.32), trimMat);
    trim.position.set(0, 0.06, 0);
    scene.add(trim);

    const npW = 2.4;
    const npH = 0.22;
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: createFocusingNameplateTexture(npW, npH, maxAniso),
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    nameplate.position.set(0, 0.18, 1.106);
    scene.add(nameplate);

    // Circular magnetic field disc + machined outer ring
    this.fieldDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1, 72),
      new THREE.MeshBasicMaterial({
        map: createCircularFieldTexture(maxAniso),
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.fieldDisc.position.set(0, CENTER_Y, -0.04);
    scene.add(this.fieldDisc);

    this.fieldRing = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.032, 16, 72),
      new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.3, metalness: 0.5 })
    );
    this.fieldRing.position.set(0, CENTER_Y, 0);
    scene.add(this.fieldRing);

    // Center dot O
    const oDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 20, 16),
      new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.3 })
    );
    oDot.position.set(0, CENTER_Y, 0.03);
    scene.add(oDot);

    // Focus point Q marker & orbit center O' marker
    this.focusMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 24, 18),
      new THREE.MeshStandardMaterial({
        color: '#059669',
        emissive: '#059669',
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    );
    scene.add(this.focusMarker);

    this.orbitCenterMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 24, 18),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#9f1239',
        emissiveIntensity: 0.25,
        roughness: 0.25,
      })
    );
    scene.add(this.orbitCenterMarker);

    // Draggable handle on orbit center O' (drag vertically to change R!)
    this.dragRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.018, 12, 32),
      new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.48 })
    );
    scene.add(this.dragRing);

    this.dragHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    scene.add(this.dragHit);

    // 7 animated golden particles
    const pGeo = new THREE.SphereGeometry(0.082, 20, 16);
    const pMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.3,
    });
    for (let i = 0; i < RAY_COUNT; i++) {
      const m = new THREE.Mesh(pGeo, pMat);
      scene.add(m);
      this.particles.push(m);
    }

    scene.add(this.raysGroup);
    scene.add(this.rhombusGroup);
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const ch = g.children[0];
      g.remove(ch);
      if ((ch as THREE.Mesh).geometry) (ch as THREE.Mesh).geometry.dispose();
      const mat = (ch as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    }
  }

  private rebuildBeams(): void {
    const R0 = this.config.fieldRadiusM;
    this.fieldDisc.scale.set(R0, R0, 1);
    this.fieldRing.scale.set(R0, R0, 1);

    this.rays = solveFocusingBeams(this.config);
    this.clearGroup(this.raysGroup);
    this.clearGroup(this.rhombusGroup);

    const normalMat = new THREE.LineBasicMaterial({
      color: '#2563eb',
      transparent: true,
      opacity: 0.65,
    });
    const highlightMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      emissive: '#be123c',
      emissiveIntensity: 0.2,
      roughness: 0.25,
    });

    for (const ray of this.rays) {
      const rawPts = [
        ...ray.prePoints.slice(0, -1),
        ...ray.inFieldPoints,
        ...ray.postPoints.slice(1),
      ];
      const allPts: THREE.Vector3[] = [];
      for (const p of rawPts) {
        const v = pToW(p.x, p.y, 0.03);
        if (allPts.length === 0 || allPts[allPts.length - 1].distanceTo(v) > 1e-4) {
          allPts.push(v);
        }
      }
      if (allPts.length < 2) continue;

      if (ray.index === this.config.selectedRayIndex) {
        const curve = new THREE.CatmullRomCurve3(allPts);
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 72, 0.026, 8, false),
          highlightMat.clone()
        );
        this.raysGroup.add(tube);
      } else {
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(allPts),
          normalMat.clone()
        );
        this.raysGroup.add(line);
      }
    }
    normalMat.dispose();
    highlightMat.dispose();

    // Selected ray rhombus O - P - O' - Q (proves why R = R0 focuses!)
    const sel = this.rays[this.config.selectedRayIndex] ?? this.rays[0];
    const O = pToW(0, 0, 0.04);
    const P = pToW(sel.entryX, sel.entryY, 0.04);
    const Op = pToW(sel.centerX, sel.centerY, 0.04);
    const Q = pToW(sel.exitX, sel.exitY, 0.04);

    this.orbitCenterMarker.position.copy(Op);
    this.dragRing.position.copy(Op);
    this.dragHit.position.copy(Op);
    this.focusMarker.position.copy(Q);

    if (this.config.showRhombus) {
      const rhGeo = new THREE.BufferGeometry().setFromPoints([O, P, Op, Q, O]);
      const rhLine = new THREE.Line(
        rhGeo,
        new THREE.LineDashedMaterial({
          color: '#0f766e',
          dashSize: 0.12,
          gapSize: 0.08,
          transparent: true,
          opacity: 0.9,
        })
      );
      rhLine.computeLineDistances();
      this.rhombusGroup.add(rhLine);
    }

    this.fieldCenterAnchor.copy(O).add(new THREE.Vector3(0.35, -0.25, 0));
    this.orbitCenterAnchor.copy(Op).add(new THREE.Vector3(-0.62, 0.28, 0));
    this.focusAnchor.copy(Q).add(new THREE.Vector3(0.62, 0.24, 0));
    this.entryAnchor.copy(P).add(new THREE.Vector3(-0.62, -0.24, 0));
  }

  private updateParticles(): void {
    for (let i = 0; i < this.rays.length && i < this.particles.length; i++) {
      const ray = this.rays[i];
      const allPts = [
        ...ray.prePoints.slice(0, -1),
        ...ray.inFieldPoints,
        ...ray.postPoints.slice(1),
      ];
      if (allPts.length < 2) continue;
      const maxIdx = allPts.length - 1;
      const f = Math.max(0, Math.min(0.9999, this.timeFrac));
      const idx = Math.min(maxIdx - 1, Math.floor(f * maxIdx));
      const nextIdx = idx + 1;
      const localT = f * maxIdx - idx;
      const x = allPts[idx].x + (allPts[nextIdx].x - allPts[idx].x) * localT;
      const y = allPts[idx].y + (allPts[nextIdx].y - allPts[idx].y) * localT;
      this.particles[i].position.copy(pToW(x, y, 0.055));
    }

    (this.dragRing.material as THREE.MeshBasicMaterial).opacity = this.dragging
      ? 0.9
      : this.hover
        ? 0.78
        : 0.42;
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
      if (this.raycaster.intersectObject(this.dragHit, false).length > 0) {
        this.dragging = true;
        this.cameraRig.setEnabled(false);
        dom.style.cursor = 'grabbing';
        dom.setPointerCapture(ev.pointerId);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.dragging) {
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, pt)) {
          const sel = this.rays[this.config.selectedRayIndex] ?? this.rays[0];
          const dist = Math.hypot(pt.x - sel.entryX, pt.y - CENTER_Y - sel.entryY);
          const targetR = Math.max(0.8, Math.min(3.5, dist));
          const qm = this.config.species === 'proton' ? 1.0 : 0.5;
          const nextV = Math.max(0.8, Math.min(3.6, Math.round(targetR * qm * this.config.fieldBT * 20) / 20));
          if (Math.abs(nextV - this.config.speedUnit) > 0.01) {
            this.config.speedUnit = nextV;
            this.rebuildBeams();
            this.updateParticles();
            this.callbacks.onConfigDrag({ speedUnit: nextV });
            this.emitTelemetryNow();
          }
        }
        return;
      }
      this.hover = this.raycaster.intersectObject(this.dragHit, false).length > 0;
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

  private emitTelemetryNow(): void {
    this.callbacks.onTelemetry(
      buildFocusingTelemetry(this.config, this.rays, this.playing, this.timeFrac)
    );
  }

  private animate = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    if (this.playing) {
      this.timeFrac = (this.timeFrac + dt * 0.36) % 1;
    }

    this.updateParticles();
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    const { camera } = this.stage;
    this.callbacks.onLabels({
      fieldCenter: projectWorldToScreen(this.fieldCenterAnchor, camera, this.container),
      orbitCenter: projectWorldToScreen(this.orbitCenterAnchor, camera, this.container),
      focusPoint: projectWorldToScreen(this.focusAnchor, camera, this.container),
      entryPoint: projectWorldToScreen(this.entryAnchor, camera, this.container),
    });

    if (ts - this.lastEmit > 60) {
      this.lastEmit = ts;
      this.emitTelemetryNow();
    }
  };

  public updateConfig(next: MagneticFocusingConfig): void {
    this.config = { ...next };
    this.rebuildBeams();
    this.updateParticles();
    this.emitTelemetryNow();
  }

  public setPlaying(p: boolean): void {
    this.playing = p;
    this.emitTelemetryNow();
  }

  public setCameraPreset(presetId: MagneticFocusingPresetId): void {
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
