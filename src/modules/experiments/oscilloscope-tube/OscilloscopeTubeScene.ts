import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import {
  buildOscilloscopeTelemetry,
  computeOscilloscopeBeam,
  GUN_X,
  SCREEN_RADIUS,
  SCREEN_X,
  TUBE_CENTER_Y,
  X_PLATE_END,
  X_PLATE_START,
  Y_PLATE_END,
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

  // Dynamic visuals
  private beamMesh!: THREE.Mesh;
  private extensionLine!: THREE.Line;
  private spotMesh!: THREE.Mesh;
  private spotRing!: THREE.Mesh;
  private screenHitPlane!: THREE.Mesh;
  private acTraceLine!: THREE.Line;

  // Pointer drag on phosphor screen (DC mode)
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragging = false;
  private hover = false;
  private pointerDownInCanvas = false;

  private gunAnchor = new THREE.Vector3(GUN_X, TUBE_CENTER_Y + 0.65, 0);
  private yPlateAnchor = new THREE.Vector3((Y_PLATE_START + Y_PLATE_END) / 2, TUBE_CENTER_Y + 0.82, 0);
  private xPlateAnchor = new THREE.Vector3((X_PLATE_START + X_PLATE_END) / 2, TUBE_CENTER_Y + 0.82, 0);
  private spotAnchor = new THREE.Vector3(SCREEN_X, TUBE_CENTER_Y, 0);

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
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.24, 2.5), baseMat);
    plinth.position.set(0, 0.18, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(9.15, 0.08, 2.62), trimMat);
    trim.position.set(0, 0.06, 0);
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
    nameplate.position.set(0, 0.18, 1.256);
    scene.add(nameplate);

    // Support pillars for CRT neck & screen (cleanly meeting bezel bottom without clipping)
    const neckPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.15, 20), trimMat);
    neckPillar.position.set(-2.9, 0.85, 0);
    const screenPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.52, 20), trimMat);
    screenPillar.position.set(SCREEN_X, 0.52, 0);
    scene.add(neckPillar, screenPillar);

    // Electron gun assembly
    const gunBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.9, 28), trimMat);
    gunBody.rotation.z = Math.PI / 2;
    gunBody.position.set(GUN_X - 0.35, TUBE_CENTER_Y, 0);
    gunBody.castShadow = true;
    const anodeRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.04, 14, 32), chromeMat);
    anodeRing.rotation.y = Math.PI / 2;
    anodeRing.position.set(GUN_X + 0.15, TUBE_CENTER_Y, 0);
    scene.add(gunBody, anodeRing);

    // Y-deflection plates (horizontal top & bottom => deflect vertically in Y)
    const yLen = Y_PLATE_END - Y_PLATE_START;
    const yMid = (Y_PLATE_START + Y_PLATE_END) / 2;
    for (const sy of [0.46, -0.46]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(yLen, 0.06, 0.68), yPlateMat);
      p.position.set(yMid, TUBE_CENTER_Y + sy, 0);
      p.castShadow = true;
      scene.add(p);
    }

    // X-deflection plates (vertical front & back => deflect horizontally in Z)
    const xLen = X_PLATE_END - X_PLATE_START;
    const xMid = (X_PLATE_START + X_PLATE_END) / 2;
    for (const sz of [0.46, -0.46]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(xLen, 0.68, 0.06), xPlateMat);
      p.position.set(xMid, TUBE_CENTER_Y, sz);
      p.castShadow = true;
      scene.add(p);
    }

    // Translucent glass CRT envelope (neck + flared cone)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const neckGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 4.4, 32, 1, true), glassMat);
    neckGlass.rotation.z = Math.PI / 2;
    neckGlass.position.set(-1.1, TUBE_CENTER_Y, 0);
    const flareGlass = new THREE.Mesh(new THREE.CylinderGeometry(SCREEN_RADIUS + 0.04, 0.76, 2.15, 36, 1, true), glassMat);
    flareGlass.rotation.z = Math.PI / 2;
    flareGlass.position.set(2.15, TUBE_CENTER_Y, 0);
    scene.add(neckGlass, flareGlass);

    // Hollow machined bezel ring so phosphor screen & grid are 100% visible from +X front view!
    const screenBezel = new THREE.Mesh(
      new THREE.TorusGeometry(SCREEN_RADIUS + 0.04, 0.065, 16, 48),
      trimMat
    );
    screenBezel.rotation.y = Math.PI / 2;
    screenBezel.position.set(SCREEN_X, TUBE_CENTER_Y, 0);
    scene.add(screenBezel);

    const screenFace = new THREE.Mesh(
      new THREE.CircleGeometry(SCREEN_RADIUS, 48),
      new THREE.MeshBasicMaterial({
        map: createPhosphorScreenTexture(maxAniso),
        side: THREE.DoubleSide,
      })
    );
    screenFace.rotation.y = Math.PI / 2;
    screenFace.position.set(SCREEN_X, TUBE_CENTER_Y, 0);
    scene.add(screenFace);

    // Invisible screen hit disc for dragging spot in DC mode
    this.screenHitPlane = new THREE.Mesh(
      new THREE.CircleGeometry(SCREEN_RADIUS, 32),
      new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })
    );
    this.screenHitPlane.rotation.y = Math.PI / 2;
    this.screenHitPlane.position.set(SCREEN_X, TUBE_CENTER_Y, 0);
    scene.add(this.screenHitPlane);

    // Glowing electron beam tube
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

    // Backward velocity extension line (proves intersection at Y-plate midpoint!)
    this.extensionLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({
        color: '#f59e0b',
        dashSize: 0.12,
        gapSize: 0.08,
        transparent: true,
        opacity: 0.85,
      })
    );
    scene.add(this.extensionLine);

    // Phosphor glowing hit spot + drag ring
    this.spotMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 22, 16),
      new THREE.MeshStandardMaterial({
        color: '#6ee7b7',
        emissive: '#10b981',
        emissiveIntensity: 0.9,
        roughness: 0.15,
      })
    );
    scene.add(this.spotMesh);

    this.spotRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.016, 12, 28),
      new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.5 })
    );
    this.spotRing.rotation.y = Math.PI / 2;
    scene.add(this.spotRing);

    // AC scanned waveform glow trace on phosphor screen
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
      // Sawtooth X sweep from -100 V to +100 V; sine Y signal
      ux = -100 + this.sweepPhase * 200;
      uy = this.config.acAmpV * Math.sin(this.sweepPhase * this.config.acCycles * Math.PI * 2);
    }

    const beam = computeOscilloscopeBeam(this.config.accelVoltageV, uy, ux);

    // Update 3D beam tube
    const pts = beam.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    this.beamMesh.geometry.dispose();
    const curve = new THREE.CatmullRomCurve3(pts);
    this.beamMesh.geometry = new THREE.TubeGeometry(curve, 56, 0.024, 8, false);

    // Update glowing spot on screen (protrudes slightly on both sides of screenFace)
    const spotPos = new THREE.Vector3(SCREEN_X, TUBE_CENTER_Y + beam.screenY, beam.screenZ);
    this.spotMesh.position.copy(spotPos);
    this.spotRing.position.set(SCREEN_X + 0.025, TUBE_CENTER_Y + beam.screenY, beam.screenZ);
    this.spotRing.visible = this.config.mode === 'dc';
    (this.spotRing.material as THREE.MeshBasicMaterial).opacity = this.dragging
      ? 0.9
      : this.hover
        ? 0.78
        : 0.45;

    // Backward extension line from screen spot back to Y-plate midpoint (elevated slightly in +z so clearly visible)
    this.extensionLine.visible = this.config.mode === 'dc' && this.config.showExtension;
    if (this.extensionLine.visible) {
      const extPts = [
        new THREE.Vector3(beam.yMidpointX, TUBE_CENTER_Y, 0.06),
        new THREE.Vector3(SCREEN_X, TUBE_CENTER_Y + beam.screenY, 0.06),
      ];
      this.extensionLine.geometry.dispose();
      this.extensionLine.geometry = new THREE.BufferGeometry().setFromPoints(extPts);
      this.extensionLine.computeLineDistances();
    }

    // AC persistent sine wave on BOTH sides of phosphor screen (x = SCREEN_X + 0.025 for +X front view)
    this.acTraceLine.visible = this.config.mode === 'ac';
    if (this.config.mode === 'ac') {
      const tracePts: THREE.Vector3[] = [];
      const steps = 120;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const tx = -100 + f * 200;
        const ty = this.config.acAmpV * Math.sin(f * this.config.acCycles * Math.PI * 2);
        const sol = computeOscilloscopeBeam(this.config.accelVoltageV, ty, tx);
        tracePts.push(new THREE.Vector3(SCREEN_X + 0.022, TUBE_CENTER_Y + sol.screenY, sol.screenZ));
      }
      this.acTraceLine.geometry.dispose();
      this.acTraceLine.geometry = new THREE.BufferGeometry().setFromPoints(tracePts);
    }

    this.spotAnchor.copy(spotPos).add(new THREE.Vector3(0.25, 0.32, 0));

    return;
  }

  private bindPointerEvents(): void {
    const dom = this.stage.renderer.domElement;

    const updatePointer = (ev: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const applyScreenHit = (hitPt: THREE.Vector3) => {
      const dy = hitPt.y - TUBE_CENTER_Y;
      const dz = hitPt.z;
      // Invert beam gain approximately for intuitive direct screen-spot dragging
      const ly = Y_PLATE_END - Y_PLATE_START;
      const lx = X_PLATE_END - X_PLATE_START;
      const yGain = 1.48 * (0.5 * ly * ly + ly * (SCREEN_X - Y_PLATE_END)) / this.config.accelVoltageV;
      const xGain = 1.48 * (0.5 * lx * lx + lx * (SCREEN_X - X_PLATE_END)) / this.config.accelVoltageV;
      const nextUy = Math.max(-120, Math.min(120, Math.round(dy / yGain)));
      const nextUx = Math.max(-120, Math.min(120, Math.round(dz / xGain)));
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
        this.config.mode === 'ac' ? -100 + this.sweepPhase * 200 : this.config.dcUxV;
      const beam = computeOscilloscopeBeam(this.config.accelVoltageV, uy, ux);
      this.callbacks.onTelemetry(buildOscilloscopeTelemetry(this.config, uy, ux, beam));
    }
  };

  public updateConfig(next: OscilloscopeConfig): void {
    this.config = { ...next };
    this.updateBeamAndTrace(0);
  }

  public setCameraPreset(presetId: OscilloscopePresetId): void {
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
