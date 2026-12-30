import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import {
  buildPrismTelemetry,
  getPrismVertices,
  tracePrismRays,
} from './physics';
import { createPrismNameplateTexture } from './textures';
import {
  PRISM_CAMERA_PRESETS,
  PrismDispersionConfig,
  PrismDispersionLabels,
  PrismDispersionTelemetry,
  PrismPresetId,
} from './types';

export interface PrismDispersionCallbacks {
  onTelemetry: (t: PrismDispersionTelemetry) => void;
  onLabels: (labels: PrismDispersionLabels) => void;
  onIncidenceDrag: (deg: number) => void;
}

const CENTER_Y = 2.15;

export class PrismDispersionScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: PrismDispersionCallbacks;

  private config: PrismDispersionConfig;
  private rafId = 0;
  private lastTs = 0;

  private prismGroup = new THREE.Group();
  private raysGroup = new THREE.Group();
  private emitterGroup = new THREE.Group();
  private emitterRing!: THREE.Mesh;
  private emitterHit!: THREE.Mesh;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragging = false;
  private hover = false;
  private pointerDownInCanvas = false;

  private entryWorld = new THREE.Vector3();
  private emitterAnchor = new THREE.Vector3();
  private entryAnchor = new THREE.Vector3();
  private spectrumAnchor = new THREE.Vector3();

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: PrismDispersionConfig,
    callbacks: PrismDispersionCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, { fov: 32, shadowExtent: 8 });
    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      PRISM_CAMERA_PRESETS,
      'front',
      { minDistance: 3.4, maxDistance: 22, minHorizontalHalfSpan: 4.5 }
    );

    this.buildApparatus();
    this.rebuildOpticalScene();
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

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.24, 2.4), baseMat);
    plinth.position.set(0.3, 0.18, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(8.35, 0.08, 2.52), trimMat);
    trim.position.set(0.3, 0.06, 0);
    scene.add(trim);

    const npW = 2.4;
    const npH = 0.22;
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: createPrismNameplateTexture(npW, npH, maxAniso),
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    nameplate.position.set(0.3, 0.18, 1.206);
    scene.add(nameplate);

    // Rear optical mount pillar (supports prism cleanly from behind without blocking downward TIR beam)
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.95, 24), trimMat);
    ped.position.set(0, 1.24, -0.72);
    ped.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.28), trimMat);
    arm.position.set(0, CENTER_Y, -0.66);
    scene.add(ped, arm);

    // Draggable laser pointer handle
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.78, 20), trimMat);
    body.rotation.z = Math.PI / 2;
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 22, 16),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#9f1239',
        emissiveIntensity: 0.22,
        roughness: 0.24,
      })
    );
    knob.position.x = -0.45;
    this.emitterRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.018, 12, 28),
      new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.45 })
    );
    this.emitterRing.position.x = -0.45;
    this.emitterHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 14, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.emitterHit.position.x = -0.25;
    this.emitterGroup.add(body, knob, this.emitterRing, this.emitterHit);
    scene.add(this.emitterGroup);

    scene.add(this.prismGroup);
    scene.add(this.raysGroup);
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

  private rebuildOpticalScene(): void {
    this.clearGroup(this.prismGroup);
    this.clearGroup(this.raysGroup);

    const verts = getPrismVertices(this.config.mode, this.config.apexDeg);
    const shape = new THREE.Shape();
    shape.moveTo(verts[0].x, verts[0].y);
    shape.lineTo(verts[1].x, verts[1].y);
    shape.lineTo(verts[2].x, verts[2].y);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.15,
      bevelEnabled: false,
    });
    extrudeGeo.translate(0, 0, -0.575);

    const glassMesh = new THREE.Mesh(
      extrudeGeo,
      new THREE.MeshPhysicalMaterial({
        color: '#dbeafe',
        roughness: 0.08,
        metalness: 0.05,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    glassMesh.position.set(0, CENTER_Y, 0);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(extrudeGeo),
      new THREE.LineBasicMaterial({ color: '#3b82f6', transparent: true, opacity: 0.65 })
    );
    edges.position.set(0, CENTER_Y, 0);
    this.prismGroup.add(glassMesh, edges);

    // Trace all spectral rays
    const rays = tracePrismRays(this.config);
    const firstRay = rays[0];
    const startPt = firstRay.points[0];
    const entryPt = firstRay.points[1];
    this.entryWorld.set(entryPt.x, CENTER_Y + entryPt.y, 0);

    // Align draggable laser emitter to incoming white/red ray
    const inAngle = Math.atan2(entryPt.y - startPt.y, entryPt.x - startPt.x);
    this.emitterGroup.position.set(startPt.x, CENTER_Y + startPt.y, 0);
    this.emitterGroup.rotation.z = inAngle;

    // Incident beam (bright white in dispersion mode, crisp red in TIR mode)
    const incCurve = new THREE.LineCurve3(
      new THREE.Vector3(startPt.x, CENTER_Y + startPt.y, 0),
      new THREE.Vector3(entryPt.x, CENTER_Y + entryPt.y, 0)
    );
    const incMesh = new THREE.Mesh(
      new THREE.TubeGeometry(incCurve, 12, 0.036, 10, false),
      new THREE.MeshBasicMaterial({
        color: this.config.mode === 'dispersion' ? '#f8fafc' : '#ef4444',
      })
    );
    this.raysGroup.add(incMesh);

    // Spectral refracted/TIR rays inside & emerging from prism
    for (const ray of rays) {
      if (ray.points.length < 3) continue;
      const segPts = ray.points.slice(1).map((p) => new THREE.Vector3(p.x, CENTER_Y + p.y, 0));
      for (let i = 0; i < segPts.length - 1; i++) {
        const c = new THREE.LineCurve3(segPts[i], segPts[i + 1]);
        const r = this.config.mode === 'dispersion' ? 0.022 : 0.034;
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(c, 10, r, 8, false),
          new THREE.MeshBasicMaterial({ color: ray.color })
        );
        this.raysGroup.add(tube);
      }
    }

    // Optional surface normal at entry point
    if (this.config.showNormals) {
      const e = { x: verts[0].x - verts[2].x, y: verts[0].y - verts[2].y };
      const len = Math.hypot(e.x, e.y) || 1;
      const nx = e.y / len;
      const ny = -e.x / len;
      const normLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(entryPt.x - nx * 0.9, CENTER_Y + entryPt.y - ny * 0.9, 0.03),
          new THREE.Vector3(entryPt.x + nx * 0.9, CENTER_Y + entryPt.y + ny * 0.9, 0.03),
        ]),
        new THREE.LineDashedMaterial({ color: '#64748b', dashSize: 0.09, gapSize: 0.06 })
      );
      normLine.computeLineDistances();
      this.raysGroup.add(normLine);
    }

    // Label anchors
    this.emitterAnchor.set(startPt.x, CENTER_Y + startPt.y + 0.48, 0);
    this.entryAnchor.set(entryPt.x - 0.15, CENTER_Y + entryPt.y + 0.55, 0);
    const lastEnd = rays[Math.floor(rays.length / 2)].points;
    const tip = lastEnd[lastEnd.length - 1];
    if (this.config.mode === 'tir90') {
      this.spectrumAnchor.set(0.85, CENTER_Y - 0.35, 0.1);
    } else if (this.config.mode === 'tir180') {
      this.spectrumAnchor.set(-1.9, CENTER_Y - 0.85, 0.1);
    } else {
      this.spectrumAnchor.set(tip.x * 0.78, CENTER_Y + tip.y * 0.78 + 0.42, 0);
    }

    this.callbacks.onTelemetry(buildPrismTelemetry(this.config, rays));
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
          const verts = getPrismVertices(this.config.mode, this.config.apexDeg);
          const e = { x: verts[0].x - verts[2].x, y: verts[0].y - verts[2].y };
          const l = Math.hypot(e.x, e.y) || 1;
          const outN = { x: e.y / l, y: -e.x / l };
          const toEmitter = { x: pt.x - this.entryWorld.x, y: pt.y - this.entryWorld.y };
          const el = Math.hypot(toEmitter.x, toEmitter.y) || 1;
          const ux = toEmitter.x / el;
          const uy = toEmitter.y / el;
          // Angle between outward normal and ray-to-emitter
          const cross = outN.x * uy - outN.y * ux;
          const dotV = outN.x * ux + outN.y * uy;
          const rawDeg = (Math.atan2(cross, dotV) * 180) / Math.PI;
          const minD = this.config.mode === 'dispersion' ? 22 : -18;
          const maxD = this.config.mode === 'dispersion' ? 74 : 18;
          const nextDeg = Math.max(minD, Math.min(maxD, Math.round(rawDeg)));
          if (nextDeg !== this.config.incidenceDeg) {
            this.config.incidenceDeg = nextDeg;
            this.rebuildOpticalScene();
            this.callbacks.onIncidenceDrag(nextDeg);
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

    (this.emitterRing.material as THREE.MeshBasicMaterial).opacity = this.dragging
      ? 0.9
      : this.hover
        ? 0.78
        : 0.42;

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    const { camera } = this.stage;
    this.callbacks.onLabels({
      emitter: projectWorldToScreen(this.emitterAnchor, camera, this.container),
      entry: projectWorldToScreen(this.entryAnchor, camera, this.container),
      spectrum: projectWorldToScreen(this.spectrumAnchor, camera, this.container),
    });
  };

  public updateConfig(next: PrismDispersionConfig): void {
    this.config = { ...next };
    this.rebuildOpticalScene();
  }

  public setCameraPreset(presetId: PrismPresetId): void {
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
