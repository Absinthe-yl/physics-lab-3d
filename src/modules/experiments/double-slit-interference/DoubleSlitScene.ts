import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { evaluateDoubleSlit, wavelengthToRgb } from './physics';
import {
  createDoubleSlitNameplateTexture,
  renderInterferenceFringes,
} from './textures';
import {
  DOUBLE_SLIT_CAMERA_PRESETS,
  DoubleSlitConfig,
  DoubleSlitLabels,
  DoubleSlitPresetId,
  DoubleSlitTelemetry,
} from './types';

export interface DoubleSlitCallbacks {
  onTelemetry: (t: DoubleSlitTelemetry) => void;
  onLabels: (labels: DoubleSlitLabels) => void;
  onScreenDistDrag: (distM: number) => void;
}

const SLIT_X = -1.6;
const BEAM_Y = 2.05;

function distMToWorldX(distM: number): number {
  return SLIT_X + distM * 3.8; // 0.6 m -> +0.68, 1.4 m -> +3.72
}

export class DoubleSlitScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: DoubleSlitCallbacks;

  private config: DoubleSlitConfig;
  private rafId = 0;
  private lastTs = 0;

  private screenGroup = new THREE.Group();
  private screenCanvas!: HTMLCanvasElement;
  private screenTexture!: THREE.CanvasTexture;
  private screenHit!: THREE.Mesh;
  private screenRing!: THREE.Mesh;
  private laserBeamMesh!: THREE.Mesh;
  private coneMesh!: THREE.Mesh;
  private distanceLine!: THREE.Line;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragging = false;
  private hover = false;
  private pointerDownInCanvas = false;

  private slitAnchor = new THREE.Vector3(SLIT_X, BEAM_Y + 1.05, 0);
  private screenAnchor = new THREE.Vector3();
  private distAnchor = new THREE.Vector3();

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: DoubleSlitConfig,
    callbacks: DoubleSlitCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, { fov: 32, shadowExtent: 9 });
    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      DOUBLE_SLIT_CAMERA_PRESETS,
      'oblique',
      { minDistance: 2.0, maxDistance: 22, minHorizontalHalfSpan: 5.0 }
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
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.85 });

    // Optical bench plinth + nameplate
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.24, 2.2), baseMat);
    plinth.position.set(0.2, 0.18, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(9.75, 0.08, 2.32), trimMat);
    trim.position.set(0.2, 0.06, 0);
    scene.add(trim);

    const npW = 2.4;
    const npH = 0.22;
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: createDoubleSlitNameplateTexture(npW, npH, maxAniso),
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    nameplate.position.set(0.2, 0.18, 1.106);
    scene.add(nameplate);

    // Dual chrome optical guide rails
    for (const sz of [-0.42, 0.42]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 8.8, 16), chromeMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0.2, 0.36, sz);
      scene.add(rail);
    }

    // Laser emitter housing on left
    const laserPost = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 1.6, 18), trimMat);
    laserPost.position.set(-3.6, 1.15, 0);
    const laserBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.05, 24), trimMat);
    laserBody.rotation.z = Math.PI / 2;
    laserBody.position.set(-3.6, BEAM_Y, 0);
    laserBody.castShadow = true;
    scene.add(laserPost, laserBody);

    // Double-slit aperture holder
    const slitPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 1.35, 18), trimMat);
    slitPost.position.set(SLIT_X, 1.0, 0);
    const slitPlate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 1.2), trimMat);
    slitPlate.position.set(SLIT_X, BEAM_Y, 0);
    slitPlate.castShadow = true;
    scene.add(slitPost, slitPlate);

    // Two glowing narrow slits on the plate
    const slitMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    for (const sz of [-0.07, 0.07]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.022), slitMat);
      s.position.set(SLIT_X, BEAM_Y, sz);
      scene.add(s);
    }

    // Incident laser beam (laser -> slit)
    this.laserBeamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 1.5, 14),
      new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.72 })
    );
    this.laserBeamMesh.rotation.z = Math.PI / 2;
    this.laserBeamMesh.position.set(-2.35, BEAM_Y, 0);
    scene.add(this.laserBeamMesh);

    // Expanding interference beam fan (slit -> screen)
    this.coneMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.92, 1, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.coneMesh.rotation.z = Math.PI / 2;
    scene.add(this.coneMesh);

    // Movable Observation Screen (draggable horizontally along optical bench!)
    const scrW = 2.1;
    const scrH = 1.55;
    this.screenCanvas = document.createElement('canvas');
    this.screenCanvas.width = 1024;
    this.screenCanvas.height = Math.round((1024 * scrH) / scrW);
    this.screenTexture = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTexture.colorSpace = THREE.SRGBColorSpace;
    this.screenTexture.anisotropy = maxAniso;

    const scrCarriage = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 1.15), trimMat);
    scrCarriage.position.set(0, 0.42, 0);
    const scrPost = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.95, 18), trimMat);
    scrPost.position.set(0, 0.92, 0);
    const scrFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, scrH + 0.14, scrW + 0.14), trimMat);
    scrFrame.position.set(0.06, BEAM_Y, 0);
    scrFrame.castShadow = true;

    const scrFace = new THREE.Mesh(
      new THREE.PlaneGeometry(scrW, scrH),
      new THREE.MeshBasicMaterial({ map: this.screenTexture, side: THREE.DoubleSide })
    );
    scrFace.rotation.y = -Math.PI / 2;
    scrFace.position.set(-0.005, BEAM_Y, 0);

    // Top rose drag knob on screen frame
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 22, 16),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#9f1239',
        emissiveIntensity: 0.22,
        roughness: 0.24,
      })
    );
    knob.position.set(0.06, BEAM_Y + scrH / 2 + 0.22, 0);
    this.screenRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.016, 12, 28),
      new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.45 })
    );
    this.screenRing.position.copy(knob.position);

    this.screenHit = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, scrH + 0.65, scrW + 0.3),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.screenHit.position.set(0.05, BEAM_Y + 0.1, 0);

    this.screenGroup.add(scrCarriage, scrPost, scrFrame, scrFace, knob, this.screenRing, this.screenHit);
    scene.add(this.screenGroup);

    // Distance L dashed indicator line
    this.distanceLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({ color: '#2563eb', dashSize: 0.12, gapSize: 0.08 })
    );
    scene.add(this.distanceLine);
  }

  private syncVisuals(): void {
    const sx = distMToWorldX(this.config.screenDistM);
    this.screenGroup.position.set(sx, 0, 0);

    // Update interference fringe canvas
    renderInterferenceFringes(this.screenCanvas, this.config);
    this.screenTexture.needsUpdate = true;

    // Update beam color & expanding cone span
    const [r, g, b] =
      this.config.lightPreset === 'white'
        ? [248, 250, 252]
        : wavelengthToRgb(this.config.wavelengthNm);
    const beamColor = new THREE.Color(`rgb(${r},${g},${b})`);
    (this.laserBeamMesh.material as THREE.MeshBasicMaterial).color.copy(beamColor);
    (this.coneMesh.material as THREE.MeshBasicMaterial).color.copy(beamColor);

    const span = sx - SLIT_X;
    this.coneMesh.scale.set(1, span, 1);
    this.coneMesh.position.set(SLIT_X + span / 2, BEAM_Y, 0);

    this.distanceLine.geometry.dispose();
    this.distanceLine.geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(SLIT_X, 0.72, 0.58),
      new THREE.Vector3(sx, 0.72, 0.58),
    ]);
    this.distanceLine.computeLineDistances();

    this.screenAnchor.set(sx, BEAM_Y + 1.25, 0);
    this.distAnchor.set((SLIT_X + sx) / 2, 0.96, 0.58);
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
      if (this.raycaster.intersectObject(this.screenHit, false).length > 0) {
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
          const rawDist = (pt.x - SLIT_X) / 3.8;
          const nextDist = Math.max(0.6, Math.min(1.4, Math.round(rawDist * 20) / 20));
          if (Math.abs(nextDist - this.config.screenDistM) > 0.01) {
            this.config.screenDistM = nextDist;
            this.syncVisuals();
            this.callbacks.onScreenDistDrag(nextDist);
            this.callbacks.onTelemetry(evaluateDoubleSlit(this.config));
          }
        }
        return;
      }
      this.hover = this.raycaster.intersectObject(this.screenHit, false).length > 0;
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

    (this.screenRing.material as THREE.MeshBasicMaterial).opacity = this.dragging
      ? 0.9
      : this.hover
        ? 0.78
        : 0.42;

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    const { camera } = this.stage;
    this.callbacks.onLabels({
      slit: projectWorldToScreen(this.slitAnchor, camera, this.container),
      screen: projectWorldToScreen(this.screenAnchor, camera, this.container),
      distance: projectWorldToScreen(this.distAnchor, camera, this.container),
    });
  };

  public updateConfig(next: DoubleSlitConfig): void {
    this.config = { ...next };
    this.syncVisuals();
    this.callbacks.onTelemetry(evaluateDoubleSlit(this.config));
  }

  public setCameraPreset(presetId: DoubleSlitPresetId): void {
    if (presetId === 'screen') {
      const sx = distMToWorldX(this.config.screenDistM);
      // Place camera strictly between double slit (x = -1.6) and screen so nothing blocks central fringe
      this.cameraRig.controls.target.set(sx, BEAM_Y, 0);
      this.stage.camera.position.set(Math.max(-1.15, sx - 3.3), BEAM_Y, 0.001);
      this.cameraRig.controls.update();
      return;
    }
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.unbindPointer();
    this.resizeObserver.disconnect();
    this.screenTexture.dispose();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
