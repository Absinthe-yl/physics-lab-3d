import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { evaluateGasCycle } from './physics';
import {
  createGasCycleNameplateTexture,
  createPressureGaugeTexture,
} from './textures';
import {
  CYCLE_DURATION,
  GAS_CYCLE_CAMERA_PRESETS,
  GasCyclePresetId,
  IdealGasCycleConfig,
  IdealGasCycleLabels,
  IdealGasCycleTelemetry,
} from './types';

export interface IdealGasCycleCallbacks {
  onTelemetry: (t: IdealGasCycleTelemetry) => void;
  onLabels: (labels: IdealGasCycleLabels) => void;
  onVolumeDrag?: (vL: number) => void;
}

const CYL_X = -0.55;
const CYL_BASE_Y = 0.68;
const CYL_R = 0.86;
const CYL_MAX_H = 3.1;
const L_TO_H = 0.92; // 1.0 L -> 0.92 world units

interface MoleculeState {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
}

export class IdealGasCycleScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: IdealGasCycleCallbacks;

  private config: IdealGasCycleConfig;
  private progress = 0.4;
  private playing = true;
  private speed = 0.5;
  private rafId = 0;
  private lastTs = 0;
  private lastEmit = 0;

  private pistonGroup = new THREE.Group();
  private pistonHit!: THREE.Mesh;
  private pistonRing!: THREE.Mesh;
  private gasTintMesh!: THREE.Mesh;
  private thermalPadMat!: THREE.MeshStandardMaterial;
  private gaugeNeedle!: THREE.Group;
  private needleAngle = 0;
  private molecules: MoleculeState[] = [];

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragging = false;
  private hover = false;
  private pointerDownInCanvas = false;

  private pistonAnchor = new THREE.Vector3();
  private chamberAnchor = new THREE.Vector3();
  private thermalAnchor = new THREE.Vector3(CYL_X, 0.52, 0.85);

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: IdealGasCycleConfig,
    callbacks: IdealGasCycleCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, { fov: 32, shadowExtent: 8 });
    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      GAS_CYCLE_CAMERA_PRESETS,
      'front',
      { minDistance: 3.4, maxDistance: 20, minHorizontalHalfSpan: 4.2 }
    );

    this.buildApparatus();
    this.syncVisuals(0);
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
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.85 });

    // Plinth + nameplate
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.24, 2.5), baseMat);
    plinth.position.set(0.3, 0.18, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.08, 2.62), trimMat);
    trim.position.set(0.3, 0.06, 0);
    scene.add(trim);

    const npW = 2.5;
    const npH = 0.22;
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: createGasCycleNameplateTexture(npW, npH, maxAniso),
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    nameplate.position.set(0.3, 0.18, 1.256);
    scene.add(nameplate);

    // Thermal heater/cooler pad under cylinder
    this.thermalPadMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    const thermalPad = new THREE.Mesh(
      new THREE.CylinderGeometry(CYL_R + 0.12, CYL_R + 0.16, 0.36, 36),
      this.thermalPadMat
    );
    thermalPad.position.set(CYL_X, 0.48, 0);
    thermalPad.castShadow = true;
    scene.add(thermalPad);

    // Transparent glass cylinder wall
    const glassWall = new THREE.Mesh(
      new THREE.CylinderGeometry(CYL_R, CYL_R, CYL_MAX_H, 40, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: '#f0f9ff',
        roughness: 0.08,
        metalness: 0.05,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    glassWall.position.set(CYL_X, CYL_BASE_Y + CYL_MAX_H / 2, 0);
    scene.add(glassWall);

    const topCollar = new THREE.Mesh(new THREE.TorusGeometry(CYL_R, 0.04, 14, 40), chromeMat);
    topCollar.rotation.x = Math.PI / 2;
    topCollar.position.set(CYL_X, CYL_BASE_Y + CYL_MAX_H, 0);
    scene.add(topCollar);

    // Translucent gas volume fill
    this.gasTintMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(CYL_R - 0.04, CYL_R - 0.04, 1, 32),
      new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.2 })
    );
    scene.add(this.gasTintMesh);

    // Movable machined piston + draggable rose knob
    const pistonHead = new THREE.Mesh(
      new THREE.CylinderGeometry(CYL_R - 0.025, CYL_R - 0.025, 0.18, 36),
      chromeMat
    );
    pistonHead.castShadow = true;
    const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 18), chromeMat);
    pistonRod.position.y = 0.36;
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 24, 18),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#9f1239',
        emissiveIntensity: 0.2,
        roughness: 0.24,
      })
    );
    knob.position.y = 0.65;
    this.pistonRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.018, 12, 28),
      new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.42 })
    );
    this.pistonRing.position.y = 0.65;
    this.pistonHit = new THREE.Mesh(
      new THREE.CylinderGeometry(CYL_R, CYL_R, 0.9, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.pistonHit.position.y = 0.32;
    this.pistonGroup.add(pistonHead, pistonRod, knob, this.pistonRing, this.pistonHit);
    scene.add(this.pistonGroup);

    // 22 microscopic gas molecules bouncing inside chamber
    const molGeo = new THREE.SphereGeometry(0.048, 12, 10);
    for (let i = 0; i < 22; i++) {
      const m = new THREE.Mesh(
        molGeo,
        new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.25 })
      );
      const ang = (i / 22) * Math.PI * 2;
      const rad = ((i * 0.37) % 0.72) * (CYL_R - 0.12);
      const pos = new THREE.Vector3(
        CYL_X + Math.cos(ang) * rad,
        CYL_BASE_Y + 0.15 + ((i * 0.29) % 0.7),
        Math.sin(ang) * rad
      );
      const vel = new THREE.Vector3(
        Math.cos(i * 1.7) * 0.75,
        Math.sin(i * 2.3) * 0.75,
        Math.cos(i * 3.1) * 0.75
      );
      m.position.copy(pos);
      scene.add(m);
      this.molecules.push({ mesh: m, pos, vel });
    }

    // Precision 2K Pressure Gauge connected to bottom of cylinder
    const gx = 1.95;
    const gy = 1.95;
    const gStand = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 1.0, 20), trimMat);
    gStand.position.set(gx, 0.8, 0);
    const gCase = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.22, 48), trimMat);
    gCase.rotation.x = Math.PI / 2;
    gCase.position.set(gx, gy, 0);
    gCase.castShadow = true;
    const gFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 48),
      new THREE.MeshStandardMaterial({ map: createPressureGaugeTexture(maxAniso), roughness: 0.35 })
    );
    gFace.position.set(gx, gy, 0.115);
    scene.add(gStand, gCase, gFace);

    this.gaugeNeedle = new THREE.Group();
    this.gaugeNeedle.position.set(gx, gy, 0.135);
    const nBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.6, 0.014),
      new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.3 })
    );
    nBar.position.y = 0.22;
    this.gaugeNeedle.add(nBar);
    scene.add(this.gaugeNeedle);

    // Copper pressure conduit pipe from cylinder base to pressure gauge
    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(CYL_X + CYL_R, CYL_BASE_Y + 0.18, 0),
      new THREE.Vector3(gx, CYL_BASE_Y + 0.18, 0),
      new THREE.Vector3(gx, gy - 0.82, 0),
    ]);
    const pipe = new THREE.Mesh(
      new THREE.TubeGeometry(pipeCurve, 28, 0.04, 12, false),
      new THREE.MeshStandardMaterial({ color: '#d4844e', roughness: 0.28, metalness: 0.8 })
    );
    scene.add(pipe);
  }

  private syncVisuals(dt: number): void {
    const state = evaluateGasCycle(this.progress, this.config);
    const gasH = state.vL * L_TO_H;
    const pistonY = CYL_BASE_Y + gasH + 0.09;

    this.pistonGroup.position.set(CYL_X, pistonY, 0);
    this.gasTintMesh.scale.set(1, gasH, 1);
    this.gasTintMesh.position.set(CYL_X, CYL_BASE_Y + gasH / 2, 0);

    // Thermal color mapping by temperature T (300 K cool blue -> 1800 K warm orange-red)
    const tNorm = Math.max(0, Math.min(1, (state.tempK - 300) / 1400));
    const gasColor = new THREE.Color().setHSL(0.58 - tNorm * 0.56, 0.85, 0.55);
    (this.gasTintMesh.material as THREE.MeshBasicMaterial).color.copy(gasColor);

    // Thermal pad glows warm red when Q > 0, ice blue when Q < 0
    const absorbing = state.heatSign.includes('吸热');
    this.thermalPadMat.color.set(absorbing ? '#ef4444' : '#38bdf8');
    this.thermalPadMat.emissive.set(absorbing ? '#b91c1c' : '#0284c7');

    // Update bouncing gas molecules
    const speedMult = 0.7 + tNorm * 2.1;
    const minY = CYL_BASE_Y + 0.08;
    const maxY = CYL_BASE_Y + gasH - 0.08;
    const maxR = CYL_R - 0.1;

    for (const mol of this.molecules) {
      mol.mesh.visible = this.config.showMolecules;
      if (!this.config.showMolecules) continue;
      (mol.mesh.material as THREE.MeshStandardMaterial).color.copy(gasColor);
      mol.pos.addScaledVector(mol.vel, dt * speedMult);

      if (mol.pos.y < minY) {
        mol.pos.y = minY;
        mol.vel.y = Math.abs(mol.vel.y);
      } else if (mol.pos.y > maxY) {
        mol.pos.y = maxY;
        mol.vel.y = -Math.abs(mol.vel.y);
      }
      const dx = mol.pos.x - CYL_X;
      const dz = mol.pos.z;
      const r = Math.hypot(dx, dz);
      if (r > maxR) {
        const nx = dx / r;
        const nz = dz / r;
        mol.pos.x = CYL_X + nx * maxR;
        mol.pos.z = nz * maxR;
        const dot = mol.vel.x * nx + mol.vel.z * nz;
        if (dot > 0) {
          mol.vel.x -= 2 * dot * nx;
          mol.vel.z -= 2 * dot * nz;
        }
      }
      mol.mesh.position.copy(mol.pos);
    }

    // Smooth pressure gauge needle (0..4 atm -> +120°..-120°)
    const targetRad = ((120 - (Math.min(4, state.pAtm) / 4) * 240) * Math.PI) / 180;
    this.needleAngle += (targetRad - this.needleAngle) * Math.min(1, dt * 10 || 1);
    this.gaugeNeedle.rotation.z = this.needleAngle;

    (this.pistonRing.material as THREE.MeshBasicMaterial).opacity = this.dragging
      ? 0.9
      : this.hover
        ? 0.78
        : 0.4;

    this.pistonAnchor.set(CYL_X, pistonY + 0.92, 0);
    this.chamberAnchor.set(CYL_X - 1.25, CYL_BASE_Y + gasH * 0.5, 0.2);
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
      if (this.raycaster.intersectObject(this.pistonHit, false).length > 0) {
        this.dragging = true;
        this.playing = false;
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
          const vRaw = (pt.y - CYL_BASE_Y - 0.09) / L_TO_H;
          if (this.config.processMode === 'isothermal' || this.config.processMode === 'isobaric') {
            const nextV = Math.max(0.9, Math.min(2.8, Math.round(vRaw * 20) / 20));
            this.config.singleVolumeL = nextV;
            this.syncVisuals(0);
            this.callbacks.onVolumeDrag?.(nextV);
            this.emitTelemetryNow();
          } else if (this.config.processMode === 'cycle') {
            const frac = Math.max(0, Math.min(1, (vRaw - 1.0) / Math.max(0.2, this.config.vMaxL - 1.0)));
            this.progress = this.progress >= 2.5 ? 4 - frac : 1 + frac;
            this.syncVisuals(0);
            this.emitTelemetryNow();
          }
        }
        return;
      }
      this.hover = this.raycaster.intersectObject(this.pistonHit, false).length > 0;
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
    const state = evaluateGasCycle(this.progress, this.config);
    this.callbacks.onTelemetry({
      ...state,
      playing: this.playing,
      speed: this.speed,
    });
  }

  private animate = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    if (this.playing && !this.dragging) {
      this.progress = (this.progress + dt * this.speed * 0.7) % CYCLE_DURATION;
    }

    this.syncVisuals(dt);
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    const { camera } = this.stage;
    this.callbacks.onLabels({
      piston: projectWorldToScreen(this.pistonAnchor, camera, this.container),
      chamber: projectWorldToScreen(this.chamberAnchor, camera, this.container),
      thermalBase: projectWorldToScreen(this.thermalAnchor, camera, this.container),
    });

    if (ts - this.lastEmit > 55) {
      this.lastEmit = ts;
      this.emitTelemetryNow();
    }
  };

  public updateConfig(next: IdealGasCycleConfig): void {
    this.config = { ...next };
    this.syncVisuals(0);
    this.emitTelemetryNow();
  }

  public setPlaying(p: boolean): void {
    this.playing = p;
    this.emitTelemetryNow();
  }

  public setSpeed(s: number): void {
    this.speed = s;
    this.emitTelemetryNow();
  }

  public seek(t: number): void {
    this.progress = Math.max(0, Math.min(CYCLE_DURATION, t));
    this.syncVisuals(0);
    this.emitTelemetryNow();
  }

  public restart(): void {
    this.progress = 0;
    this.playing = true;
    this.syncVisuals(0);
    this.emitTelemetryNow();
  }

  public setCameraPreset(presetId: GasCyclePresetId): void {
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
