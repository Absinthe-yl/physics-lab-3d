import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { evaluateNuclearReaction } from './physics';
import { createNuclearNameplateTexture } from './textures';
import {
  NUCLEAR_CAMERA_PRESETS,
  NuclearPresetId,
  NuclearReactionConfig,
  NuclearReactionLabels,
  NuclearReactionTelemetry,
} from './types';

export interface NuclearCallbacks {
  onTelemetry: (t: NuclearReactionTelemetry) => void;
  onLabels: (labels: NuclearReactionLabels) => void;
  onControlRodDrag: (depth: number) => void;
}

const CORE_Y = 2.15;

export class NuclearReactionScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: NuclearCallbacks;

  private config: NuclearReactionConfig;
  private rafId = 0;
  private lastTs = 0;
  private animT = 0;

  // Fission assembly
  private fissionGroup = new THREE.Group();
  private controlRodGroup = new THREE.Group();
  private rodHit!: THREE.Mesh;
  private rodRing!: THREE.Mesh;
  private uNuclei: THREE.Mesh[] = [];
  private neutrons: THREE.Mesh[] = [];
  private fragmentBa!: THREE.Mesh;
  private fragmentKr!: THREE.Mesh;
  private fissionFlash!: THREE.Mesh;

  // Fusion assembly
  private fusionGroup = new THREE.Group();
  private deuteriumMesh!: THREE.Mesh;
  private tritiumMesh!: THREE.Mesh;
  private heliumMesh!: THREE.Mesh;
  private fusionNeutronMesh!: THREE.Mesh;
  private fusionFlash!: THREE.Mesh;

  // Dragging control rods in 3D
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragging = false;
  private hover = false;
  private pointerDownInCanvas = false;

  private rodAnchor = new THREE.Vector3();
  private coreAnchor = new THREE.Vector3(0, CORE_Y - 1.38, 0.4);

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: NuclearReactionConfig,
    callbacks: NuclearCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, { fov: 32, shadowExtent: 8 });
    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      NUCLEAR_CAMERA_PRESETS,
      'front',
      { minDistance: 3.4, maxDistance: 20, minHorizontalHalfSpan: 4.2 }
    );

    this.buildApparatus();
    this.syncModeVisibility();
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
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.24, 2.5), baseMat);
    plinth.position.set(0, 0.18, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(7.75, 0.08, 2.62), trimMat);
    trim.position.set(0, 0.06, 0);
    scene.add(trim);

    const npW = 2.5;
    const npH = 0.22;
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: createNuclearNameplateTexture(npW, npH, maxAniso),
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    nameplate.position.set(0, 0.18, 1.256);
    scene.add(nameplate);

    // Translucent containment vessel
    const vessel = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.15, 2.85, 40, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: '#dbeafe',
        roughness: 0.1,
        metalness: 0.05,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      })
    );
    vessel.position.set(0, CORE_Y, 0);
    scene.add(vessel);

    const vesselRimBot = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.045, 14, 48), trimMat);
    vesselRimBot.rotation.x = Math.PI / 2;
    vesselRimBot.position.set(0, CORE_Y - 1.42, 0);
    const vesselRimTop = vesselRimBot.clone();
    vesselRimTop.position.set(0, CORE_Y + 1.42, 0);
    scene.add(vesselRimBot, vesselRimTop);

    // --- 1. FISSION ASSEMBLY ---
    const uMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      emissive: '#1d4ed8',
      emissiveIntensity: 0.2,
      roughness: 0.26,
      metalness: 0.45,
    });
    const uPositions = [
      [-1.15, 0.65], [-1.15, -0.55],
      [0.0, 0.8], [0.0, 0.0], [0.0, -0.8],
      [1.15, 0.65], [1.15, -0.55],
    ];
    for (const [ux, uy] of uPositions) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 18), uMat.clone());
      m.position.set(ux, CORE_Y + uy, 0);
      m.castShadow = true;
      this.fissionGroup.add(m);
      this.uNuclei.push(m);
    }

    // 14 animated thermal neutrons flying inside core
    const nGeo = new THREE.SphereGeometry(0.068, 16, 12);
    const nMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 0.5,
      roughness: 0.2,
    });
    for (let i = 0; i < 14; i++) {
      const nm = new THREE.Mesh(nGeo, nMat);
      this.fissionGroup.add(nm);
      this.neutrons.push(nm);
    }

    // Distinct Fission Fragments: Ba-141 (teal) & Kr-92 (rose-orange)
    this.fragmentBa = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 22, 16),
      new THREE.MeshStandardMaterial({
        color: '#0d9488',
        emissive: '#0f766e',
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    );
    this.fragmentKr = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 22, 16),
      new THREE.MeshStandardMaterial({
        color: '#ea580c',
        emissive: '#c2410c',
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    );
    this.fragmentBa.visible = false;
    this.fragmentKr.visible = false;
    this.fissionGroup.add(this.fragmentBa, this.fragmentKr);

    // Central energy glow pulse
    this.fissionFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 24, 18),
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.22 })
    );
    this.fissionFlash.position.set(0, CORE_Y, 0);
    this.fissionGroup.add(this.fissionFlash);

    // Draggable Cadmium Control Rods Assembly (3 vertical dark absorber rods)
    const rodMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.7 });
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.22), trimMat);
    crossBar.position.set(0, 1.35, 0);
    this.controlRodGroup.add(crossBar);

    for (const rx of [-0.58, 0.58]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.5, 18), rodMat);
      rod.position.set(rx, 0.1, 0);
      rod.castShadow = true;
      this.controlRodGroup.add(rod);
    }

    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 24, 18),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#9f1239',
        emissiveIntensity: 0.22,
        roughness: 0.24,
      })
    );
    knob.position.set(0, 1.56, 0);
    this.rodRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.21, 0.018, 12, 28),
      new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.45 })
    );
    this.rodRing.position.set(0, 1.56, 0);
    this.rodHit = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.9, 0.6),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.rodHit.position.set(0, 1.45, 0);
    this.controlRodGroup.add(knob, this.rodRing, this.rodHit);
    this.fissionGroup.add(this.controlRodGroup);
    scene.add(this.fissionGroup);

    // --- 2. FUSION ASSEMBLY (D + T -> He + n) ---
    this.deuteriumMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 24, 18),
      new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#1d4ed8', emissiveIntensity: 0.25, roughness: 0.22 })
    );
    this.tritiumMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 24, 18),
      new THREE.MeshStandardMaterial({ color: '#8b5cf6', emissive: '#6d28d9', emissiveIntensity: 0.25, roughness: 0.22 })
    );
    this.heliumMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 26, 20),
      new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#059669', emissiveIntensity: 0.35, roughness: 0.2 })
    );
    this.fusionNeutronMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 18, 14),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.5, roughness: 0.2 })
    );
    this.fusionFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 24, 18),
      new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.0 })
    );
    this.fusionFlash.position.set(0, CORE_Y, 0);
    this.fusionGroup.add(
      this.deuteriumMesh,
      this.tritiumMesh,
      this.heliumMesh,
      this.fusionNeutronMesh,
      this.fusionFlash
    );
    scene.add(this.fusionGroup);
  }

  private syncModeVisibility(): void {
    const isFission = this.config.mode === 'fission';
    this.fissionGroup.visible = isFission;
    this.fusionGroup.visible = !isFission;

    // Position control rod group by depth (0 = high y = 3.55, 1 = deep y = 2.05)
    const rodY = 3.55 - this.config.controlRodDepth * 1.45;
    this.controlRodGroup.position.set(0, rodY, 0);
    this.rodAnchor.set(0, rodY + 1.85, 0);

    this.callbacks.onTelemetry(evaluateNuclearReaction(this.config));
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
      if (this.config.mode !== 'fission') return;
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.raycaster.intersectObject(this.rodHit, false).length > 0) {
        this.dragging = true;
        this.cameraRig.setEnabled(false);
        dom.style.cursor = 'grabbing';
        dom.setPointerCapture(ev.pointerId);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (this.config.mode !== 'fission') return;
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.dragging) {
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, pt)) {
          const rodY = pt.y - 1.56;
          const rawDepth = (3.55 - rodY) / 1.45;
          const nextDepth = Math.max(0, Math.min(1, Math.round(rawDepth * 20) / 20));
          if (Math.abs(nextDepth - this.config.controlRodDepth) > 0.01) {
            this.config.controlRodDepth = nextDepth;
            this.syncModeVisibility();
            this.callbacks.onControlRodDrag(nextDepth);
          }
        }
        return;
      }
      this.hover = this.raycaster.intersectObject(this.rodHit, false).length > 0;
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

    const tel = evaluateNuclearReaction(this.config);
    const rate = this.config.mode === 'fission' ? 0.5 + tel.kEff * 0.9 : 0.9;
    this.animT += dt * rate;

    if (this.config.mode === 'fission') {
      // Authentic 2-stage fission animation: thermal neutron hits central U-235 -> splits into Ba-141 + Kr-92 + 3 secondary neutrons!
      const cycSpeed = 0.38 + Math.min(0.65, tel.kEff * 0.28);
      const cyc = (this.animT * cycSpeed) % 1;
      const centerU = this.uNuclei[3]; // center nucleus at (0, CORE_Y, 0)
      const splitActive = tel.kEff >= 0.45;

      if (!splitActive || cyc < 0.32) {
        // Phase 0: incident thermal neutron flies horizontally from left into central U-235
        if (centerU) centerU.visible = true;
        this.fragmentBa.visible = false;
        this.fragmentKr.visible = false;
        const p = Math.min(1, cyc / 0.32);
        this.neutrons.forEach((m, i) => {
          if (i === 0) {
            m.visible = true;
            m.position.set(-1.65 + p * 1.65, CORE_Y, 0);
          } else {
            m.visible = false;
          }
        });
        (this.fissionFlash.material as THREE.MeshBasicMaterial).opacity = 0.03;
      } else {
        // Phase 1: U-235 splits into Ba-141 (up-left) + Kr-92 (down-right) + radiating secondary neutrons
        if (centerU) centerU.visible = false;
        const f = (cyc - 0.32) / 0.68;
        this.fragmentBa.visible = true;
        this.fragmentKr.visible = true;
        this.fragmentBa.position.set(-0.92 * f, CORE_Y + 0.68 * f, 0.14 * f);
        this.fragmentKr.position.set(1.08 * f, CORE_Y - 0.62 * f, -0.14 * f);

        const activeCount = Math.min(this.neutrons.length, Math.max(3, Math.round(tel.kEff * 5.5)));
        const dirs = [
          [1.45, 0.78, 0.2],
          [1.55, 0.05, -0.25],
          [1.2, -0.92, 0.15],
          [-1.3, 0.85, -0.2],
          [-1.25, -0.82, 0.25],
          [0.45, 1.15, 0.3],
          [-0.45, -1.1, -0.3],
        ];
        for (let i = 0; i < this.neutrons.length; i++) {
          const m = this.neutrons[i];
          m.visible = i < activeCount;
          if (!m.visible) continue;
          const [dx, dy, dz] = dirs[i % dirs.length];
          const waveDelay = i < 3 ? 0 : 0.28;
          const nf = Math.max(0, Math.min(1, (f - waveDelay) / (1 - waveDelay)));
          m.visible = nf > 0.01;
          m.position.set(dx * nf, CORE_Y + dy * nf, dz * nf);
        }

        (this.fissionFlash.material as THREE.MeshBasicMaterial).opacity = Math.max(
          0,
          0.68 * (1 - f * 2.4)
        );
        this.fissionFlash.scale.setScalar(0.7 + f * 1.45);
      }

      (this.rodRing.material as THREE.MeshBasicMaterial).opacity = this.dragging
        ? 0.9
        : this.hover
          ? 0.78
          : 0.42;
    } else {
      // Fusion cycle (0..1): approach -> collide/bounce or fuse!
      const cyc = (this.animT * 0.45) % 1;
      if (!tel.fusionIgnited) {
        // Too cold: Coulomb barrier repels D & T apart before contact
        const dist = 0.42 + Math.abs(cyc - 0.5) * 2.8;
        this.deuteriumMesh.visible = true;
        this.tritiumMesh.visible = true;
        this.heliumMesh.visible = false;
        this.fusionNeutronMesh.visible = false;
        this.deuteriumMesh.position.set(-dist, CORE_Y, 0);
        this.tritiumMesh.position.set(dist, CORE_Y, 0);
        (this.fusionFlash.material as THREE.MeshBasicMaterial).opacity = 0;
      } else if (cyc < 0.45) {
        // High-speed approach
        const dist = (0.45 - cyc) / 0.45 * 1.75;
        this.deuteriumMesh.visible = true;
        this.tritiumMesh.visible = true;
        this.heliumMesh.visible = false;
        this.fusionNeutronMesh.visible = false;
        this.deuteriumMesh.position.set(-dist, CORE_Y, 0);
        this.tritiumMesh.position.set(dist, CORE_Y, 0);
        (this.fusionFlash.material as THREE.MeshBasicMaterial).opacity = 0;
      } else {
        // Fused! Emit Helium-4 left-up & high-speed neutron right-down + bright flash
        const f = (cyc - 0.45) / 0.55;
        this.deuteriumMesh.visible = false;
        this.tritiumMesh.visible = false;
        this.heliumMesh.visible = true;
        this.fusionNeutronMesh.visible = true;
        this.heliumMesh.position.set(-f * 0.85, CORE_Y + f * 0.42, 0);
        this.fusionNeutronMesh.position.set(f * 1.85, CORE_Y - f * 0.72, 0);
        (this.fusionFlash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.75 * (1 - f * 2.2));
        this.fusionFlash.scale.setScalar(0.8 + f * 1.4);
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    const { camera } = this.stage;
    this.callbacks.onLabels({
      controlRod:
        this.config.mode === 'fission'
          ? projectWorldToScreen(this.rodAnchor, camera, this.container)
          : { x: 0, y: 0, visible: false },
      coreBadge: projectWorldToScreen(this.coreAnchor, camera, this.container),
    });
  };

  public updateConfig(next: NuclearReactionConfig): void {
    this.config = { ...next };
    this.syncModeVisibility();
  }

  public setCameraPreset(presetId: NuclearPresetId): void {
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
