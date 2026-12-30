import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import {
  buildOscilloscopeTelemetry,
  CM_TO_W,
  computeOscilloscopeBeam,
  GUN_X,
  SCREEN_RADIUS,
  TUBE_CENTER_Y,
  Y_PLATE_START,
} from './physics';
import {
  createOscilloscopeNameplateTexture,
  createPhosphorScreenTexture,
} from './textures';
import {
  OSCILLOSCOPE_CAMERA_PRESETS,
  OscilloscopeConfig,
  OscilloscopeLabels,
  OscilloscopePresetId,
  OscilloscopeTelemetry,
} from './types';

export interface OscilloscopeCallbacks {
  onTelemetry: (t: OscilloscopeTelemetry) => void;
  onLabels: (labels: OscilloscopeLabels) => void;
  onSpotDrag: (dcUyV: number, dcUxV: number) => void;
}

export class OscilloscopeTubeScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: OscilloscopeCallbacks;

  private config: OscilloscopeConfig;
  private rafId = 0;
  private lastTs = 0;
  private lastEmit = 0;
  private sweepPhase = 0;
  private currentScreenX = 3.2;

  // Dynamic plate & screen assemblies (resize/move live with L, d, D!)
  private yTopPlate!: THREE.Mesh;
  private yBotPlate!: THREE.Mesh;
  private xFrontPlate!: THREE.Mesh;
  private xBackPlate!: THREE.Mesh;
  private screenGroup = new THREE.Group();
  private screenHitPlane!: THREE.Mesh;

  private beamMesh!: THREE.Mesh;
  private extensionLine!: THREE.Line;
  private hitSparkMesh!: THREE.Mesh;
  private spotMesh!: THREE.Mesh;
  private spotRing!: THREE.Mesh;
  private acTraceLine!: THREE.Line;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragging = false;
  private hover = false;
  private pointerDownInCanvas = false;

  private gunAnchor = new THREE.Vector3(GUN_X, TUBE_CENTER_Y + 0.65, 0);
  private yPlateAnchor = new THREE.Vector3();
  private xPlateAnchor = new THREE.Vector3();
  private spotAnchor = new THREE.Vector3();

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: OscilloscopeConfig,
    callbacks: OscilloscopeCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, { fov: 32, shadowExtent: 9 });
    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      OSCILLOSCOPE_CAMERA_PRESETS,
      'oblique',
      { minDistance: 3.6, maxDistance: 24, minHorizontalHalfSpan: 5.2 }
    );

    this.buildApparatus();
    this.updateBeamAndTrace(0);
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
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.24, metalness: 0.82 });
    const yPlateMat = new THREE.MeshStandardMaterial({ color: '#d4844e', roughness: 0.28, metalness: 0.78 });
    const xPlateMat = new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.28, metalness: 0.72 });

    // Plinth + nameplate
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.24, 2.5), baseMat);
    plinth.position.set(0.1, 0.18, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(9.75, 0.08, 2.62), trimMat);
    trim.position.set(0.1, 0.06, 0);
    scene.add(trim);

    const npW = 2.2;
    const npH = 0.22;
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: createOscilloscopeNameplateTexture(npW, npH, maxAniso),
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    nameplate.position.set(0.1, 0.18, 1.256);
    scene.add(nameplate);

    // Electron gun
    const neckPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.15, 20), trimMat);
    neckPillar.position.set(-2.9, 0.85, 0);
    const gunBody = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.88, 28), trimMat);
    gunBody.rotation.z = Math.PI / 2;
    gunBody.position.set(GUN_X - 0.35, TUBE_CENTER_Y, 0);
    gunBody.castShadow = true;
    const anodeRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.038, 14, 32), chromeMat);
    anodeRing.rotation.y = Math.PI / 2;
    anodeRing.position.set(GUN_X + 0.15, TUBE_CENTER_Y, 0);
    scene.add(neckPillar, gunBody, anodeRing);

    // Dynamic Y-deflection plates (unit length box scaled by L and spaced by d)
    this.yTopPlate = new THREE.Mesh(new THREE.BoxGeometry(1, 0.055, 0.68), yPlateMat);
    this.yBotPlate = new THREE.Mesh(new THREE.BoxGeometry(1, 0.055, 0.68), yPlateMat);
    this.yTopPlate.castShadow = true;
    this.yBotPlate.castShadow = true;
    scene.add(this.yTopPlate, this.yBotPlate);

    // Dynamic X-deflection plates
    this.xFrontPlate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.68, 0.055), xPlateMat);
    this.xBackPlate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.68, 0.055), xPlateMat);
    scene.add(this.xFrontPlate, this.xBackPlate);

    // Movable Phosphor Screen Assembly (slides with D!)
    const screenPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.52, 20), trimMat);
    screenPillar.position.set(0, 0.52, 0);
    const screenBezel = new THREE.Mesh(
      new THREE.TorusGeometry(SCREEN_RADIUS + 0.04, 0.065, 16, 48),
      trimMat
    );
    screenBezel.rotation.y = Math.PI / 2;
    screenBezel.position.set(0, TUBE_CENTER_Y, 0);
    const screenFace = new THREE.Mesh(
      new THREE.CircleGeometry(SCREEN_RADIUS, 48),
      new THREE.MeshBasicMaterial({
        map: createPhosphorScreenTexture(maxAniso),
        side: THREE.DoubleSide,
      })
    );
    screenFace.rotation.y = Math.PI / 2;
    screenFace.position.set(0, TUBE_CENTER_Y, 0);

    this.screenHitPlane = new THREE.Mesh(
      new THREE.CircleGeometry(SCREEN_RADIUS, 32),
      new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })
    );
    this.screenHitPlane.rotation.y = Math.PI / 2;
    this.screenHitPlane.position.set(0, TUBE_CENTER_Y, 0);

    this.screenGroup.add(screenPillar, screenBezel, screenFace, this.screenHitPlane);
    scene.add(this.screenGroup);

    // Glowing beam + backward extension + plate-hit spark + spot + AC trace
    this.beamMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({
        color: '#34d399',
        emissive: '#10b981',
        emissiveIntensity: 0.75,
        roughness: 0.2,
      })
    );
    scene.add(this.beamMesh);

    this.extensionLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({
        color: '#f59e0b',
        dashSize: 0.12,
        gapSize: 0.08,
        transparent: true,
        opacity: 0.9,
      })
    );
    scene.add(this.extensionLine);

    this.hitSparkMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 20, 16),
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#dc2626',
        emissiveIntensity: 0.9,
      })
    );
    scene.add(this.hitSparkMesh);

    this.spotMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 22, 16),
      new THREE.MeshStandardMaterial({
        color: '#6ee7b7',
        emissive: '#10b981',
        emissiveIntensity: 0.9,
      })
    );
    scene.add(this.spotMesh);

    this.spotRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.016, 12, 28),
      new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.5 })
    );
    this.spotRing.rotation.y = Math.PI / 2;
    scene.add(this.spotRing);

    this.acTraceLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: '#34d399' })
    );
    scene.add(this.acTraceLine);
  }

  private updateBeamAndTrace(dt: number): void {
    let uy = this.config.dcUyV;
    let ux = this.config.dcUxV;

    if (this.config.mode === 'ac') {
      this.sweepPhase = (this.sweepPhase + dt * 0.55) % 1;
      ux = this.config.xSweepEnabled ? -120 + this.sweepPhase * 240 : 0;
      uy = this.config.acAmpV * Math.sin(this.sweepPhase * this.config.acCycles * Math.PI * 2);
    }

    const beam = computeOscilloscopeBeam(this.config, uy, ux);
    this.currentScreenX = beam.screenX;

    // Sync physical plate & screen geometry to L, d, D!
    const lW = this.config.plateLengthCm * CM_TO_W;
    const dHalfW = (this.config.plateSpacingCm * CM_TO_W) / 2;
    const yMidX = (Y_PLATE_START + beam.yPlateEnd) / 2;
    this.yTopPlate.scale.set(lW, 1, 1);
    this.yBotPlate.scale.set(lW, 1, 1);
    this.yTopPlate.position.set(yMidX, TUBE_CENTER_Y + dHalfW + 0.03, 0);
    this.yBotPlate.position.set(yMidX, TUBE_CENTER_Y - dHalfW - 0.03, 0);

    const xMidX = (beam.xPlateStart + beam.xPlateEnd) / 2;
    this.xFrontPlate.position.set(xMidX, TUBE_CENTER_Y, 0.44);
    this.xBackPlate.position.set(xMidX, TUBE_CENTER_Y, -0.44);
    this.screenGroup.position.set(beam.screenX, 0, 0);

    // Update 3D beam tube
    const pts = beam.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    this.beamMesh.geometry.dispose();
    const curve = new THREE.CatmullRomCurve3(pts);
    this.beamMesh.geometry = new THREE.TubeGeometry(curve, 56, 0.024, 8, false);
    const beamMat = this.beamMesh.material as THREE.MeshStandardMaterial;
    beamMat.color.set(beam.hitYPlate ? '#f87171' : '#34d399');
    beamMat.emissive.set(beam.hitYPlate ? '#dc2626' : '#10b981');

    // Plate hit spark vs phosphor screen spot
    this.hitSparkMesh.visible = beam.hitYPlate;
    this.spotMesh.visible = !beam.hitYPlate;
    this.spotRing.visible = !beam.hitYPlate && this.config.mode === 'dc';

    if (beam.hitYPlate && beam.hitXWorld !== null) {
      const hitY = TUBE_CENTER_Y + (uy >= 0 ? dHalfW : -dHalfW);
      this.hitSparkMesh.position.set(beam.hitXWorld, hitY, 0);
      this.spotAnchor.set(beam.hitXWorld, hitY + 0.35, 0.1);
    } else {
      const spotPos = new THREE.Vector3(beam.screenX, TUBE_CENTER_Y + beam.screenY, beam.screenZ);
      this.spotMesh.position.copy(spotPos);
      this.spotRing.position.set(beam.screenX + 0.025, TUBE_CENTER_Y + beam.screenY, beam.screenZ);
      this.spotAnchor.copy(spotPos).add(new THREE.Vector3(0.25, 0.32, 0));
    }

    // Backward velocity extension line (proves intersection at Y-plate midpoint!)
    this.extensionLine.visible = !beam.hitYPlate && this.config.mode === 'dc' && this.config.showExtension;
    if (this.extensionLine.visible) {
      this.extensionLine.geometry.dispose();
      this.extensionLine.geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(beam.yMidpointX, TUBE_CENTER_Y, 0.06),
        new THREE.Vector3(beam.screenX, TUBE_CENTER_Y + beam.screenY, 0.06),
      ]);
      this.extensionLine.computeLineDistances();
    }

    // AC waveform trace on phosphor screen (vertical line when X sweep OFF, sine wave when ON!)
    this.acTraceLine.visible = this.config.mode === 'ac';
    if (this.config.mode === 'ac') {
      const tracePts: THREE.Vector3[] = [];
      const steps = 120;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const tx = this.config.xSweepEnabled ? -120 + f * 240 : 0;
        const ty = this.config.acAmpV * Math.sin(f * this.config.acCycles * Math.PI * 2);
        const sol = computeOscilloscopeBeam(this.config, ty, tx);
        if (!sol.hitYPlate) {
          tracePts.push(new THREE.Vector3(beam.screenX + 0.022, TUBE_CENTER_Y + sol.screenY, sol.screenZ));
        }
      }
      this.acTraceLine.geometry.dispose();
      if (tracePts.length >= 2) {
        this.acTraceLine.geometry = new THREE.BufferGeometry().setFromPoints(tracePts);
      }
    }

    this.yPlateAnchor.set(yMidX, TUBE_CENTER_Y + dHalfW + 0.45, 0);
    this.xPlateAnchor.set(xMidX, TUBE_CENTER_Y + 0.72, 0);
  }

  private bindPointerEvents(): void {
    const dom = this.stage.renderer.domElement;

    const updatePointer = (ev: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const applyScreenHit = (hitPt: THREE.Vector3) => {
      const dyCm = (hitPt.y - TUBE_CENTER_Y) / CM_TO_W;
      const dzCm = hitPt.z / CM_TO_W;
      const L = this.config.plateLengthCm;
      const d = this.config.plateSpacingCm;
      const D = this.config.screenDistCm;
      const U1 = this.config.accelVoltageV;
      const yGain = (L / (2 * d * U1)) * (L / 2 + D);
      const nextUy = Math.max(-180, Math.min(180, Math.round(dyCm / Math.max(1e-4, yGain))));
      const nextUx = Math.max(-180, Math.min(180, Math.round((dzCm * U1) / 36)));
      if (nextUy !== this.config.dcUyV || nextUx !== this.config.dcUxV) {
        this.config.dcUyV = nextUy;
        this.config.dcUxV = nextUx;
        this.updateBeamAndTrace(0);
        this.callbacks.onSpotDrag(nextUy, nextUx);
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      this.pointerDownInCanvas = true;
      if (this.config.mode !== 'dc') return;
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      const hits = this.raycaster.intersectObject(this.screenHitPlane, false);
      if (hits.length > 0) {
        this.dragging = true;
        this.cameraRig.setEnabled(false);
        dom.style.cursor = 'grabbing';
        dom.setPointerCapture(ev.pointerId);
        applyScreenHit(hits[0].point);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (this.config.mode !== 'dc') return;
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      const hits = this.raycaster.intersectObject(this.screenHitPlane, false);
      if (this.dragging && hits.length > 0) {
        applyScreenHit(hits[0].point);
        return;
      }
      this.hover = hits.length > 0;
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

    this.updateBeamAndTrace(dt);
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    const { camera } = this.stage;
    this.callbacks.onLabels({
      gun: projectWorldToScreen(this.gunAnchor, camera, this.container),
      yPlates: projectWorldToScreen(this.yPlateAnchor, camera, this.container),
      xPlates: projectWorldToScreen(this.xPlateAnchor, camera, this.container),
      screenSpot: projectWorldToScreen(this.spotAnchor, camera, this.container),
    });

    if (ts - this.lastEmit > 60) {
      this.lastEmit = ts;
      const uy =
        this.config.mode === 'ac'
          ? this.config.acAmpV * Math.sin(this.sweepPhase * this.config.acCycles * Math.PI * 2)
          : this.config.dcUyV;
      const ux =
        this.config.mode === 'ac'
          ? this.config.xSweepEnabled
            ? -120 + this.sweepPhase * 240
            : 0
          : this.config.dcUxV;
      const beam = computeOscilloscopeBeam(this.config, uy, ux);
      this.callbacks.onTelemetry(buildOscilloscopeTelemetry(this.config, uy, ux, beam));
    }
  };

  public updateConfig(next: OscilloscopeConfig): void {
    this.config = { ...next };
    this.updateBeamAndTrace(0);
  }

  public setCameraPreset(presetId: OscilloscopePresetId): void {
    if (presetId === 'screen') {
      this.cameraRig.controls.target.set(this.currentScreenX, TUBE_CENTER_Y, 0);
      this.stage.camera.position.set(this.currentScreenX + 4.4, TUBE_CENTER_Y, 0.001);
      this.cameraRig.controls.update();
      return;
    }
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
