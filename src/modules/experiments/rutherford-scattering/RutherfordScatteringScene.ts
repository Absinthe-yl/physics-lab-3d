import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { buildRutherfordTelemetry, solveRutherfordPath } from './physics';
import { createRutherfordNameplateTexture } from './textures';
import {
  RUTHERFORD_CAMERA_PRESETS,
  RutherfordConfig,
  RutherfordLabels,
  RutherfordPresetId,
  RutherfordTelemetry,
  RutherfordTrajectory,
} from './types';

export interface RutherfordCallbacks {
  onTelemetry: (t: RutherfordTelemetry) => void;
  onLabels: (labels: RutherfordLabels) => void;
  onImpactDrag: (b: number) => void;
}

const CENTER_Y = 2.45;
const FAN_IMPACTS = [-1.7, -1.25, -0.82, -0.45, -0.18, 0.18, 0.82, 1.25, 1.7];

export class RutherfordScatteringScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: RutherfordCallbacks;

  private config: RutherfordConfig;
  private probeTraj!: RutherfordTrajectory;
  private fanTrajs: RutherfordTrajectory[] = [];
  private rafId = 0;
  private lastTs = 0;
  private phase = 0;

  private pathsGroup = new THREE.Group();
  private nucleusMesh!: THREE.Mesh;
  private puddingMesh!: THREE.Mesh;
  private probeParticle!: THREE.Mesh;
  private fanParticles: THREE.Mesh[] = [];
  private emitterKnob!: THREE.Mesh;
  private emitterRing!: THREE.Mesh;
  private emitterHit!: THREE.Mesh;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragging = false;
  private hover = false;
  private pointerDownInCanvas = false;

  private nucleusAnchor = new THREE.Vector3(0, CENTER_Y - 0.42, 0.15);
  private gunAnchor = new THREE.Vector3();
  private exitAnchor = new THREE.Vector3();

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: RutherfordConfig,
    callbacks: RutherfordCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, { fov: 33, shadowExtent: 9 });
    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      RUTHERFORD_CAMERA_PRESETS,
      'front',
      { minDistance: 3.4, maxDistance: 22, minHorizontalHalfSpan: 4.8 }
    );

    this.buildApparatus();
    this.rebuildPaths();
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
    plinth.position.set(0.1, 0.18, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(8.75, 0.08, 2.32), trimMat);
    trim.position.set(0.1, 0.06, 0);
    scene.add(trim);

    const npW = 2.4;
    const npH = 0.22;
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: createRutherfordNameplateTexture(npW, npH, maxAniso),
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    nameplate.position.set(0.1, 0.18, 1.106);
    scene.add(nameplate);

    // Outer circular fluorescent detector ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.48, 0.045, 16, 72),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.6 })
    );
    ring.position.set(0, CENTER_Y, 0);
    scene.add(ring);

    // Subtle translucent gold-foil plane at x = 0
    const foil = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 4.2, 1.1),
      new THREE.MeshPhysicalMaterial({
        color: '#f59e0b',
        roughness: 0.25,
        metalness: 0.5,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    );
    foil.position.set(0, CENTER_Y, 0);
    scene.add(foil);

    // Central glowing gold nucleus (Rutherford) & diffuse plum-pudding sphere (Thomson contrast)
    this.nucleusMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 32, 24),
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.75,
      })
    );
    this.nucleusMesh.position.set(0, CENTER_Y, 0);
    this.nucleusMesh.castShadow = true;
    scene.add(this.nucleusMesh);

    this.puddingMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.45, 32, 24),
      new THREE.MeshPhysicalMaterial({
        color: '#fb923c',
        roughness: 0.35,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );
    this.puddingMesh.position.set(0, CENTER_Y, 0);
    this.puddingMesh.visible = false;
    scene.add(this.puddingMesh);

    // Draggable left α-source nozzle for probe impact parameter b
    this.emitterKnob = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 24, 18),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#9f1239',
        emissiveIntensity: 0.25,
        roughness: 0.24,
      })
    );
    this.emitterRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.21, 0.018, 12, 28),
      new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.45 })
    );
    this.emitterHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 14, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    scene.add(this.emitterKnob, this.emitterRing, this.emitterHit);

    // Probe α-particle
    this.probeParticle = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 22, 16),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#be123c',
        emissiveIntensity: 0.4,
        roughness: 0.2,
      })
    );
    scene.add(this.probeParticle);

    // Background statistical fan α-particles
    const pGeo = new THREE.SphereGeometry(0.062, 16, 12);
    const pMat = new THREE.MeshStandardMaterial({
      color: '#3b82f6',
      emissive: '#2563eb',
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    for (let i = 0; i < FAN_IMPACTS.length; i++) {
      const m = new THREE.Mesh(pGeo, pMat);
      scene.add(m);
      this.fanParticles.push(m);
    }

    scene.add(this.pathsGroup);
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const ch = g.children[0];
      g.remove(ch);
      if ((ch as THREE.Mesh).geometry) (ch as THREE.Mesh).geometry.dispose();
      const m = (ch as THREE.Mesh).material;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else if (m) m.dispose();
    }
  }

  private rebuildPaths(): void {
    this.clearGroup(this.pathsGroup);
    this.nucleusMesh.visible = this.config.atomModel === 'rutherford';
    this.puddingMesh.visible = this.config.atomModel === 'thomson';

    this.probeTraj = solveRutherfordPath(
      this.config.impactParam,
      this.config.kineticEnergyMev,
      this.config.targetZ,
      this.config.atomModel
    );

    // Position draggable emitter knob at (-3.4, CENTER_Y + b)
    const gunPos = new THREE.Vector3(-3.4, CENTER_Y + this.config.impactParam, 0.04);
    this.emitterKnob.position.copy(gunPos);
    this.emitterRing.position.copy(gunPos);
    this.emitterHit.position.copy(gunPos);

    // Probe thick rose trajectory tube
    const pPts = this.probeTraj.points.map((p) => new THREE.Vector3(p.x, CENTER_Y + p.y, 0.03));
    if (pPts.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(pPts);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 84, 0.028, 8, false),
        new THREE.MeshStandardMaterial({
          color: '#e11d48',
          emissive: '#be123c',
          emissiveIntensity: 0.2,
          roughness: 0.25,
        })
      );
      this.pathsGroup.add(tube);
    }

    // Background statistical fan
    this.fanTrajs = [];
    if (this.config.showBeamFan) {
      const fanMat = new THREE.LineBasicMaterial({
        color: '#3b82f6',
        transparent: true,
        opacity: 0.45,
      });
      for (const b of FAN_IMPACTS) {
        const traj = solveRutherfordPath(
          b,
          this.config.kineticEnergyMev,
          this.config.targetZ,
          this.config.atomModel
        );
        this.fanTrajs.push(traj);
        const fPts = traj.points.map((p) => new THREE.Vector3(p.x, CENTER_Y + p.y, 0));
        this.pathsGroup.add(
          new THREE.Line(new THREE.BufferGeometry().setFromPoints(fPts), fanMat.clone())
        );
      }
      fanMat.dispose();
    }

    this.gunAnchor.copy(gunPos).add(new THREE.Vector3(-0.3, 0.42, 0));
    const endPt = this.probeTraj.points[this.probeTraj.points.length - 1];
    this.exitAnchor.set(endPt.x * 0.88, CENTER_Y + endPt.y * 0.88 + 0.35, 0.05);

    this.callbacks.onTelemetry(buildRutherfordTelemetry(this.config, this.probeTraj));
  }

  private sampleTraj(traj: RutherfordTrajectory, frac: number): THREE.Vector3 {
    const pts = traj.points;
    const f = ((frac % 1) + 1) % 1;
    const idx = Math.min(pts.length - 1, Math.floor(f * (pts.length - 1)));
    const nextIdx = Math.min(pts.length - 1, idx + 1);
    const local = f * (pts.length - 1) - idx;
    const x = pts[idx].x + (pts[nextIdx].x - pts[idx].x) * local;
    const y = pts[idx].y + (pts[nextIdx].y - pts[idx].y) * local;
    return new THREE.Vector3(x, CENTER_Y + y, 0.04);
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
      if (this.raycaster.intersectObject(this.emitterHit, false).length > 0) {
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
          const nextB = Math.max(0.04, Math.min(2.0, Math.round((pt.y - CENTER_Y) * 25) / 25));
          if (Math.abs(nextB - this.config.impactParam) > 0.01) {
            this.config.impactParam = nextB;
            this.rebuildPaths();
            this.callbacks.onImpactDrag(nextB);
          }
        }
        return;
      }
      this.hover = this.raycaster.intersectObject(this.emitterHit, false).length > 0;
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

    this.phase = (this.phase + dt * 0.42) % 1;
    this.probeParticle.position.copy(this.sampleTraj(this.probeTraj, this.phase));

    for (let i = 0; i < this.fanParticles.length; i++) {
      const m = this.fanParticles[i];
      if (!this.config.showBeamFan || i >= this.fanTrajs.length) {
        m.visible = false;
      } else {
        m.visible = true;
        m.position.copy(this.sampleTraj(this.fanTrajs[i], this.phase + i * 0.11));
      }
    }

    (this.emitterRing.material as THREE.MeshBasicMaterial).opacity = this.dragging
      ? 0.9
      : this.hover
        ? 0.78
        : 0.42;

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    const { camera } = this.stage;
    this.callbacks.onLabels({
      nucleus: projectWorldToScreen(this.nucleusAnchor, camera, this.container),
      probeGun: projectWorldToScreen(this.gunAnchor, camera, this.container),
      exitAngle: projectWorldToScreen(this.exitAnchor, camera, this.container),
    });
  };

  public updateConfig(next: RutherfordConfig): void {
    this.config = { ...next };
    this.rebuildPaths();
  }

  public setCameraPreset(presetId: RutherfordPresetId): void {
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
