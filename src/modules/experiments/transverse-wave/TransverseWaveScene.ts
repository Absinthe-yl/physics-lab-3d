import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { computeWaveTelemetry, evaluateWaveAt } from './physics';
import {
  createHorizontalWaveRulerTexture,
  createWaveNameplateTexture,
} from './textures';
import {
  TRANSVERSE_WAVE_CAMERA_PRESETS,
  TransverseWaveConfig,
  TransverseWaveLabels,
  TransverseWavePresetId,
  TransverseWaveTelemetry,
  WAVE_DURATION_S,
  WAVE_LENGTH_DOMAIN_M,
} from './types';

export interface TransverseWaveCallbacks {
  onTelemetry: (t: TransverseWaveTelemetry) => void;
  onLabels: (labels: TransverseWaveLabels) => void;
  onProbeXChange: (xM: number) => void;
}

const WORLD_SPAN_X = 8.8; // 8.0 m -> 8.8 world units (1.1 units/m)
const BASE_Y = 2.05; // Equilibrium height of wave centerline
const AMP_SCALE = 1.45; // 1.0 m amplitude -> 1.45 world units
const BEAD_COUNT = 49;

function xMToWorld(xM: number): number {
  return (xM / WAVE_LENGTH_DOMAIN_M - 0.5) * WORLD_SPAN_X;
}

function worldToXM(worldX: number): number {
  const raw = ((worldX / WORLD_SPAN_X) + 0.5) * WAVE_LENGTH_DOMAIN_M;
  return Math.max(0, Math.min(WAVE_LENGTH_DOMAIN_M, Math.round(raw * 20) / 20));
}

export class TransverseWaveScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: TransverseWaveCallbacks;

  private config: TransverseWaveConfig;
  private timeS = 0;
  private playing = true;
  private speed = 1;
  private rafId = 0;
  private lastTs = 0;
  private lastTelemetryEmit = 0;

  // Dynamic meshes
  private beads: THREE.Mesh[] = [];
  private beadStems: THREE.Mesh[] = [];
  private waveCurveLine!: THREE.Line;
  private waveTubeMesh!: THREE.Mesh;
  private upperEnvLine!: THREE.Line;
  private lowerEnvLine!: THREE.Line;

  // Interactive observation particle P
  private probeGroup = new THREE.Group();
  private probeSphere!: THREE.Mesh;
  private probeRing!: THREE.Mesh;
  private probeTrack!: THREE.Mesh;
  private probeBaseFoot!: THREE.Mesh;
  private probeHitTarget!: THREE.Mesh;

  // Vectors on P
  private vyArrowGroup = new THREE.Group();
  private vyShaft!: THREE.Mesh;
  private vyHead!: THREE.Mesh;
  private ayArrowGroup = new THREE.Group();
  private ayShaft!: THREE.Mesh;
  private ayHead!: THREE.Mesh;

  // Propagation direction indicator
  private dirArrowGroup = new THREE.Group();

  // Dragging state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private draggingProbe = false;
  private pointerDownInCanvas = false;
  private hoverProbe = false;

  // Anchor world positions for 60fps 2D labels
  private probeAnchor = new THREE.Vector3();
  private vyAnchor = new THREE.Vector3();
  private ayAnchor = new THREE.Vector3();
  private dirAnchor = new THREE.Vector3();

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: TransverseWaveConfig,
    callbacks: TransverseWaveCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 32,
      shadowExtent: 9,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      TRANSVERSE_WAVE_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.5,
        maxDistance: 24,
        minHorizontalHalfSpan: 5.5,
      }
    );

    this.buildApparatus();
    this.updateVisuals(0);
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

    // 1. Sleek optical bench base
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

    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.24, 2.3), baseMat);
    basePlinth.position.set(0, 0.18, 0);
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    scene.add(basePlinth);

    const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(10.75, 0.08, 2.42), trimMat);
    baseTrim.position.set(0, 0.06, 0);
    baseTrim.receiveShadow = true;
    scene.add(baseTrim);

    // 4 rubber feet
    const footGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.04, 20);
    const footMat = new THREE.MeshStandardMaterial({ color: '#1e242c', roughness: 0.85 });
    for (const sx of [-4.9, 4.9]) {
      for (const sz of [-0.95, 0.95]) {
        const foot = new THREE.Mesh(footGeo, footMat);
        foot.position.set(sx, 0.02, sz);
        scene.add(foot);
      }
    }

    // Engraved nameplate (strict 1:1 world aspect ratio, title ONLY)
    const npW = 1.95;
    const npH = 0.22;
    const npTex = createWaveNameplateTexture(npW, npH, maxAniso);
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({ map: npTex, roughness: 0.35, metalness: 0.3 })
    );
    nameplate.position.set(0, 0.18, 1.156);
    scene.add(nameplate);

    // Horizontal 4K ruler bar along the front top of the bench (elevated cleanly above plinth)
    const rulerW = 9.5;
    const rulerH = 0.42;
    const rulerTex = createHorizontalWaveRulerTexture(
      rulerW,
      rulerH,
      WAVE_LENGTH_DOMAIN_M,
      WORLD_SPAN_X,
      maxAniso
    );
    const rulerBack = new THREE.Mesh(
      new THREE.BoxGeometry(rulerW + 0.06, 0.05, rulerH + 0.04),
      trimMat
    );
    rulerBack.position.set(0, 0.41, 0.78);
    rulerBack.rotation.x = 0.56;
    scene.add(rulerBack);

    const rulerFace = new THREE.Mesh(
      new THREE.PlaneGeometry(rulerW, rulerH),
      new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.42, metalness: 0.12 })
    );
    rulerFace.position.set(0, 0.432, 0.798);
    rulerFace.rotation.x = -Math.PI / 2 + 0.56;
    scene.add(rulerFace);

    // Left & right end chrome pillars holding the equilibrium axis rod
    const pillarGeo = new THREE.CylinderGeometry(0.06, 0.075, 3.1, 20);
    for (const sx of [-WORLD_SPAN_X / 2 - 0.38, WORLD_SPAN_X / 2 + 0.38]) {
      const pillar = new THREE.Mesh(pillarGeo, chromeMat);
      pillar.position.set(sx, 1.85, 0);
      pillar.castShadow = true;
      scene.add(pillar);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, 0.14, 20),
        trimMat
      );
      collar.position.set(sx, 0.37, 0);
      scene.add(collar);
    }

    // Equilibrium centerline rod (y = BASE_Y)
    const eqRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, WORLD_SPAN_X + 0.76, 16),
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.3,
        metalness: 0.7,
        transparent: true,
        opacity: 0.75,
      })
    );
    eqRod.rotation.z = Math.PI / 2;
    eqRod.position.set(0, BASE_Y, 0);
    scene.add(eqRod);

    // Top structural tie bar
    const topBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, WORLD_SPAN_X + 0.76, 16),
      chromeMat
    );
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(0, 3.38, 0);
    scene.add(topBar);

    // ±A envelope dashed lines
    const envMat = new THREE.LineDashedMaterial({
      color: '#64748b',
      dashSize: 0.16,
      gapSize: 0.12,
      transparent: true,
      opacity: 0.45,
    });
    const makeEnvLine = () => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-WORLD_SPAN_X / 2, BASE_Y, 0),
        new THREE.Vector3(WORLD_SPAN_X / 2, BASE_Y, 0),
      ]);
      const line = new THREE.Line(geo, envMat);
      line.computeLineDistances();
      scene.add(line);
      return line;
    };
    this.upperEnvLine = makeEnvLine();
    this.lowerEnvLine = makeEnvLine();

    // 2. 49 harmonic beads + subtle vertical equilibrium tether stems
    const beadGeo = new THREE.SphereGeometry(0.088, 22, 18);
    const stemGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 8);
    const stemMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.5,
      transparent: true,
      opacity: 0.35,
    });

    for (let i = 0; i < BEAD_COUNT; i++) {
      const frac = i / (BEAD_COUNT - 1);
      const isIntegerMeter = i % 6 === 0;
      const beadMat = new THREE.MeshStandardMaterial({
        color: isIntegerMeter ? '#2563eb' : '#60a5fa',
        roughness: 0.25,
        metalness: 0.2,
      });
      const bead = new THREE.Mesh(beadGeo, beadMat);
      bead.castShadow = true;
      bead.position.set(xMToWorld(frac * WAVE_LENGTH_DOMAIN_M), BASE_Y, 0);
      scene.add(bead);
      this.beads.push(bead);

      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.set(bead.position.x, BASE_Y, 0);
      scene.add(stem);
      this.beadStems.push(stem);
    }

    // Smooth wave spine tube & crisp curve
    const lineGeo = new THREE.BufferGeometry();
    const initialPts: THREE.Vector3[] = [];
    for (let i = 0; i < 120; i++) {
      initialPts.push(new THREE.Vector3(xMToWorld((i / 119) * WAVE_LENGTH_DOMAIN_M), BASE_Y, 0));
    }
    lineGeo.setFromPoints(initialPts);
    this.waveCurveLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: '#1d4ed8', transparent: true, opacity: 0.85 })
    );
    scene.add(this.waveCurveLine);

    const tubeMat = new THREE.MeshStandardMaterial({
      color: '#3b82f6',
      roughness: 0.3,
      metalness: 0.15,
      transparent: true,
      opacity: 0.55,
    });
    this.waveTubeMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(initialPts), 96, 0.024, 10, false),
      tubeMat
    );
    scene.add(this.waveTubeMesh);

    // 3. Interactive Observation Particle P (draggable horizontally along x)
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a94e',
      roughness: 0.28,
      metalness: 0.82,
    });
    this.probeTrack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 2.75, 14),
      brassMat
    );
    this.probeTrack.position.set(0, 1.82, 0);
    this.probeGroup.add(this.probeTrack);

    this.probeBaseFoot = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.12, 0.36),
      trimMat
    );
    this.probeBaseFoot.position.set(0, 0.36, 0);
    this.probeBaseFoot.castShadow = true;
    this.probeGroup.add(this.probeBaseFoot);

    this.probeSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.155, 32, 24),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        roughness: 0.22,
        metalness: 0.28,
        emissive: '#9f1239',
        emissiveIntensity: 0.16,
      })
    );
    this.probeSphere.castShadow = true;
    this.probeGroup.add(this.probeSphere);

    this.probeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.018, 12, 36),
      new THREE.MeshBasicMaterial({
        color: '#e11d48',
        transparent: true,
        opacity: 0.35,
      })
    );
    this.probeGroup.add(this.probeRing);

    // Generous invisible drag collider covering the whole vertical slider of P
    this.probeHitTarget = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 3.0, 0.65),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.probeHitTarget.position.set(0, 1.8, 0);
    this.probeGroup.add(this.probeHitTarget);

    scene.add(this.probeGroup);

    // 4. Velocity (green) & Acceleration (amber) 3D vector arrows on P
    const makeArrow = (color: string) => {
      const group = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.3,
        metalness: 0.15,
        emissive: color,
        emissiveIntensity: 0.15,
      });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1, 14), mat);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.18, 16), mat);
      group.add(shaft, head);
      scene.add(group);
      return { group, shaft, head };
    };

    const vyA = makeArrow('#059669');
    this.vyArrowGroup = vyA.group;
    this.vyShaft = vyA.shaft;
    this.vyHead = vyA.head;

    const ayA = makeArrow('#d97706');
    this.ayArrowGroup = ayA.group;
    this.ayShaft = ayA.shaft;
    this.ayHead = ayA.head;

    // 5. Wave propagation direction arrow above top bar
    const dirMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.3,
      metalness: 0.2,
    });
    const dirShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.0, 14), dirMat);
    dirShaft.rotation.z = -Math.PI / 2;
    const dirHead = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.22, 16), dirMat);
    dirHead.rotation.z = -Math.PI / 2;
    dirHead.position.x = 0.6;
    this.dirArrowGroup.add(dirShaft, dirHead);
    this.dirArrowGroup.position.set(0, 3.68, 0);
    scene.add(this.dirArrowGroup);
  }

  private updateArrow(
    group: THREE.Group,
    shaft: THREE.Mesh,
    head: THREE.Mesh,
    origin: THREE.Vector3,
    signedLen: number,
    visible: boolean
  ): THREE.Vector3 {
    const absLen = Math.abs(signedLen);
    if (!visible || absLen < 0.08) {
      group.visible = false;
      return origin.clone();
    }
    group.visible = true;
    const clamped = Math.min(1.45, Math.max(0.22, absLen));
    const sign = signedLen >= 0 ? 1 : -1;
    const headH = 0.18;
    const shaftLen = Math.max(0.06, clamped - headH);

    group.position.copy(origin);
    shaft.scale.set(1, shaftLen, 1);
    shaft.position.set(0, sign * (shaftLen / 2), 0);
    head.position.set(0, sign * (shaftLen + headH / 2), 0);
    head.rotation.z = sign >= 0 ? 0 : Math.PI;

    return new THREE.Vector3(origin.x, origin.y + sign * (clamped + 0.18), origin.z);
  }

  private updateVisuals(tS: number): void {
    const ampWorld = (this.config.amplitudeCm / 100) * AMP_SCALE;

    // Update ±A envelope lines
    this.upperEnvLine.visible = this.config.showEnvelope;
    this.lowerEnvLine.visible = this.config.showEnvelope;
    this.upperEnvLine.position.y = ampWorld;
    this.lowerEnvLine.position.y = -ampWorld;

    // Update beads & vertical stems
    const tubePts: THREE.Vector3[] = [];
    for (let i = 0; i < BEAD_COUNT; i++) {
      const xM = (i / (BEAD_COUNT - 1)) * WAVE_LENGTH_DOMAIN_M;
      const sample = evaluateWaveAt(xM, tS, this.config);
      const wx = xMToWorld(xM);
      const wy = BASE_Y + sample.yM * AMP_SCALE;

      this.beads[i].position.set(wx, wy, 0);
      tubePts.push(new THREE.Vector3(wx, wy, 0));

      const disp = wy - BASE_Y;
      const stem = this.beadStems[i];
      if (Math.abs(disp) < 0.02) {
        stem.visible = false;
      } else {
        stem.visible = true;
        stem.scale.set(1, Math.abs(disp), 1);
        stem.position.set(wx, BASE_Y + disp / 2, 0);
      }
    }

    // Update smooth wave curve & tube
    const curve = new THREE.CatmullRomCurve3(tubePts);
    const sampled = curve.getPoints(120);
    this.waveCurveLine.geometry.setFromPoints(sampled);
    this.waveTubeMesh.geometry.dispose();
    this.waveTubeMesh.geometry = new THREE.TubeGeometry(curve, 96, 0.024, 10, false);

    // Update interactive particle P
    const pSample = evaluateWaveAt(this.config.probeXM, tS, this.config);
    const px = xMToWorld(this.config.probeXM);
    const py = BASE_Y + pSample.yM * AMP_SCALE;

    this.probeGroup.position.set(px, 0, 0);
    this.probeSphere.position.set(0, py, 0);
    this.probeRing.position.set(0, py, 0);
    const ringMat = this.probeRing.material as THREE.MeshBasicMaterial;
    ringMat.opacity = this.draggingProbe ? 0.85 : this.hoverProbe ? 0.65 : 0.3;

    // Velocity & acceleration arrows on P
    const vyOrigin = new THREE.Vector3(px + 0.14, py, 0.12);
    const ayOrigin = new THREE.Vector3(px - 0.14, py, 0.12);
    const vyLen = pSample.vyMs * 0.42;
    const ayLen = pSample.ayMs2 * 0.14;

    const vyTip = this.updateArrow(
      this.vyArrowGroup,
      this.vyShaft,
      this.vyHead,
      vyOrigin,
      vyLen,
      this.config.showVectors
    );
    const ayTip = this.updateArrow(
      this.ayArrowGroup,
      this.ayShaft,
      this.ayHead,
      ayOrigin,
      ayLen,
      this.config.showVectors
    );

    // Direction arrow orientation
    this.dirArrowGroup.rotation.y = this.config.direction === 1 ? 0 : Math.PI;

    // Store anchors for projected 2D badges
    this.probeAnchor.set(px, py + 0.36, 0.15);
    this.vyAnchor.copy(vyTip);
    this.ayAnchor.copy(ayTip);
    this.dirAnchor.set(0, 4.02, 0);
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
      const hits = this.raycaster.intersectObject(this.probeHitTarget, false);
      if (hits.length > 0) {
        this.draggingProbe = true;
        this.cameraRig.setEnabled(false);
        dom.style.cursor = 'grabbing';
        dom.setPointerCapture(ev.pointerId);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.draggingProbe) {
        const hitPt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
          const nextXM = worldToXM(hitPt.x);
          if (Math.abs(nextXM - this.config.probeXM) > 0.001) {
            this.config.probeXM = nextXM;
            this.updateVisuals(this.timeS);
            this.callbacks.onProbeXChange(nextXM);
            this.emitTelemetryNow();
          }
        }
        return;
      }

      const hits = this.raycaster.intersectObject(this.probeHitTarget, false);
      this.hoverProbe = hits.length > 0;
      dom.style.cursor = this.hoverProbe ? 'grab' : '';
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!this.pointerDownInCanvas) return;
      this.pointerDownInCanvas = false;
      if (this.draggingProbe) {
        this.draggingProbe = false;
        this.cameraRig.setEnabled(true);
        dom.style.cursor = this.hoverProbe ? 'grab' : '';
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
      computeWaveTelemetry(this.timeS, this.playing, this.speed, this.config)
    );
  }

  private animate = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    if (this.playing) {
      this.timeS = (this.timeS + dt * this.speed) % WAVE_DURATION_S;
    }

    this.updateVisuals(this.timeS);
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    // 60fps imperative DOM projection
    const { camera } = this.stage;
    this.callbacks.onLabels({
      probe: projectWorldToScreen(this.probeAnchor, camera, this.container),
      velocity: this.vyArrowGroup.visible
        ? projectWorldToScreen(this.vyAnchor, camera, this.container)
        : { x: 0, y: 0, visible: false },
      acceleration: this.ayArrowGroup.visible
        ? projectWorldToScreen(this.ayAnchor, camera, this.container)
        : { x: 0, y: 0, visible: false },
      directionBadge: projectWorldToScreen(this.dirAnchor, camera, this.container),
    });

    if (ts - this.lastTelemetryEmit > 50) {
      this.lastTelemetryEmit = ts;
      this.emitTelemetryNow();
    }
  };

  public updateConfig(next: TransverseWaveConfig): void {
    this.config = { ...next };
    this.updateVisuals(this.timeS);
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

  public seek(tS: number): void {
    this.timeS = Math.max(0, Math.min(WAVE_DURATION_S, tS));
    this.updateVisuals(this.timeS);
    this.emitTelemetryNow();
  }

  public restart(): void {
    this.timeS = 0;
    this.playing = true;
    this.updateVisuals(0);
    this.emitTelemetryNow();
  }

  public setCameraPreset(presetId: TransverseWavePresetId): void {
    if (presetId === 'probe') {
      const px = xMToWorld(this.config.probeXM);
      // Dynamically center close-up preset on current particle P
      this.cameraRig.controls.target.set(px, BASE_Y, 0);
      this.stage.camera.position.set(px + 0.8, BASE_Y + 0.6, 4.8);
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
