import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import {
  computeHyperbolaBranches,
  computeWaveInterferenceTelemetry,
  evaluateDopplerSourceX,
  evaluateDopplerWavefronts,
  evaluateInterferenceAt,
  evaluateWaterSurfaceY,
  HyperbolaBranch,
} from './physics';
import {
  createApparatusNameplateTexture,
  createPoolFloorTexture,
  createTrackRulerTexture,
} from './textures';
import {
  DOPPLER_TRACK_HALF_X,
  POOL_HALF_X,
  POOL_HALF_Z,
  SIMULATION_DURATION_S,
  WAVE_INTERFERENCE_CAMERA_PRESETS,
  WaveInterferenceConfig,
  WaveInterferenceLabels,
  WaveInterferencePresetId,
  WaveInterferenceTelemetry,
} from './types';

export interface WaveInterferenceCallbacks {
  onTelemetry: (t: WaveInterferenceTelemetry) => void;
  onLabels: (labels: WaveInterferenceLabels) => void;
  onProbeMove: (x: number, z: number) => void;
  onObserverMove: (which: 'A' | 'B', x: number) => void;
}

const WATER_BASE_Y = 0.68;
const WATER_AMP_SCALE = 0.14;
const WATER_SEG_X = 112;
const WATER_SEG_Z = 68;
const WAVEFRONT_POOL_SIZE = 44;
const DOPPLER_PLANE_Y = 0.54;
const OBSERVER_Z = 1.25;

interface NodalLineEntry {
  line: THREE.Line;
  points: Array<{ x: number; z: number }>;
  isDashed: boolean;
}

export class WaveInterferenceScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: WaveInterferenceCallbacks;

  private config: WaveInterferenceConfig;
  private timeS = 0;
  private playing = true;
  private speed = 1;
  private rafId = 0;
  private lastTs = 0;
  private lastTelemetryEmit = 0;

  // Mode root groups
  private interferenceGroup = new THREE.Group();
  private dopplerGroup = new THREE.Group();

  // --- Interference mode objects ---
  private waterGeo!: THREE.PlaneGeometry;
  private waterMesh!: THREE.Mesh;
  private s1Group = new THREE.Group();
  private s2Group = new THREE.Group();
  private s1Tip!: THREE.Mesh;
  private s2Tip!: THREE.Mesh;
  private s1Ring!: THREE.Mesh;
  private s2Ring!: THREE.Mesh;

  private nodalGroup = new THREE.Group();
  private nodalLines: NodalLineEntry[] = [];
  private nodalCacheKey = '';

  private probeGroup = new THREE.Group();
  private probeBuoy!: THREE.Group;
  private probeStatusRing!: THREE.Mesh;
  private probeHitTarget!: THREE.Mesh;
  private r1Line!: THREE.Line;
  private r2Line!: THREE.Line;

  // --- Doppler mode objects ---
  private dopplerCarGroup = new THREE.Group();
  private dopplerPulseOrb!: THREE.Mesh;
  private sonicBarrierArc!: THREE.Mesh;
  private wavefrontRings: THREE.LineLoop[] = [];

  private observerAGroup = new THREE.Group();
  private observerBGroup = new THREE.Group();
  private observerAPulse!: THREE.Mesh;
  private observerBPulse!: THREE.Mesh;
  private observerAHit!: THREE.Mesh;
  private observerBHit!: THREE.Mesh;

  // --- Interaction state ---
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private waterDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_BASE_Y);
  private dopplerDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.65);
  private dragTarget: 'none' | 'probe' | 'observerA' | 'observerB' = 'none';
  private pointerDownInCanvas = false;
  private hoverDraggable = false;

  // --- 3D label anchors ---
  private s1Anchor = new THREE.Vector3();
  private s2Anchor = new THREE.Vector3();
  private probeAnchor = new THREE.Vector3();
  private r1MidAnchor = new THREE.Vector3();
  private r2MidAnchor = new THREE.Vector3();
  private dopplerSourceAnchor = new THREE.Vector3();
  private observerAAnchor = new THREE.Vector3();
  private observerBAnchor = new THREE.Vector3();

  private resizeObserver: ResizeObserver;
  private unbindPointer: () => void = () => {};

  constructor(
    container: HTMLElement,
    initialConfig: WaveInterferenceConfig,
    callbacks: WaveInterferenceCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 32,
      shadowExtent: 10,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      WAVE_INTERFERENCE_CAMERA_PRESETS,
      'oblique',
      {
        minDistance: 4.0,
        maxDistance: 24,
        minHorizontalHalfSpan: 5.8,
      }
    );

    this.buildSharedBase();
    this.buildInterferenceMode();
    this.buildDopplerMode();
    this.syncModeVisibility();
    this.rebuildNodalLinesIfNeeded();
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

  private buildSharedBase(): void {
    const { scene, renderer } = this.stage;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const baseMat = new THREE.MeshStandardMaterial({
      color: '#eae7df',
      roughness: 0.48,
      metalness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#262d38',
      roughness: 0.38,
      metalness: 0.45,
    });
    const footMat = new THREE.MeshStandardMaterial({
      color: '#1b2028',
      roughness: 0.85,
    });

    // Main optical bench base
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.24, 5.9), baseMat);
    basePlinth.position.set(0, 0.16, 0.05);
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    scene.add(basePlinth);

    const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(9.96, 0.08, 6.06), trimMat);
    baseTrim.position.set(0, 0.04, 0.05);
    baseTrim.receiveShadow = true;
    scene.add(baseTrim);

    // 4 rubber feet
    const footGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.04, 20);
    for (const sx of [-4.55, 4.55]) {
      for (const sz of [-2.6, 2.7]) {
        const foot = new THREE.Mesh(footGeo, footMat);
        foot.position.set(sx, 0.02, sz);
        scene.add(foot);
      }
    }

    // Front anodized nameplate (strict 1:1 world aspect ratio, title ONLY)
    const npW = 3.2;
    const npH = 0.24;
    const npTex = createApparatusNameplateTexture(npW, npH, maxAniso);
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({ map: npTex, roughness: 0.32, metalness: 0.3 })
    );
    nameplate.position.set(0, 0.16, 3.008);
    scene.add(nameplate);

    // Front precision graduated x-axis ruler (-4 m to +4 m)
    const rulerW = 8.2;
    const rulerH = 0.34;
    const rulerTex = createTrackRulerTexture(rulerW, rulerH, -4, 4, maxAniso);
    const rulerBack = new THREE.Mesh(
      new THREE.BoxGeometry(rulerW + 0.06, 0.04, rulerH + 0.04),
      trimMat
    );
    rulerBack.position.set(0, 0.31, 2.72);
    rulerBack.rotation.x = 0.24;
    scene.add(rulerBack);

    const rulerFace = new THREE.Mesh(
      new THREE.PlaneGeometry(rulerW, rulerH),
      new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.4, metalness: 0.1 })
    );
    rulerFace.position.set(0, 0.333, 2.728);
    rulerFace.rotation.x = -Math.PI / 2 + 0.24;
    scene.add(rulerFace);

    scene.add(this.interferenceGroup);
    scene.add(this.dopplerGroup);
  }

  private buildInterferenceMode(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const poolW = POOL_HALF_X * 2;
    const poolD = POOL_HALF_Z * 2;

    // Pool floor with subtle underwater grid (y = 0.295, cleanly above plinth top 0.28)
    const floorTex = createPoolFloorTexture(poolW, poolD, maxAniso);
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(poolW, poolD),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.65,
        metalness: 0.08,
      })
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, 0.295, 0);
    floorMesh.receiveShadow = true;
    this.interferenceGroup.add(floorMesh);

    // Translucent acrylic pool walls (placed strictly outside water mesh to avoid z-fighting)
    const wallH = 0.68;
    const wallT = 0.07;
    const wallMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      roughness: 0.12,
      metalness: 0.05,
      transmission: 0.62,
      transparent: true,
      opacity: 0.42,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.35,
      metalness: 0.65,
    });

    // North & South walls
    const nsGeo = new THREE.BoxGeometry(poolW + wallT * 2, wallH, wallT);
    for (const sz of [-(POOL_HALF_Z + wallT / 2 + 0.01), POOL_HALF_Z + wallT / 2 + 0.01]) {
      const wall = new THREE.Mesh(nsGeo, wallMat);
      wall.position.set(0, 0.28 + wallH / 2, sz);
      this.interferenceGroup.add(wall);

      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(poolW + wallT * 2 + 0.04, 0.035, wallT + 0.03),
        frameMat
      );
      topRail.position.set(0, 0.28 + wallH + 0.018, sz);
      this.interferenceGroup.add(topRail);
    }

    // West & East walls
    const ewGeo = new THREE.BoxGeometry(wallT, wallH, poolD);
    for (const sx of [-(POOL_HALF_X + wallT / 2 + 0.01), POOL_HALF_X + wallT / 2 + 0.01]) {
      const wall = new THREE.Mesh(ewGeo, wallMat);
      wall.position.set(sx, 0.28 + wallH / 2, 0);
      this.interferenceGroup.add(wall);

      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(wallT + 0.03, 0.035, poolD + 0.04),
        frameMat
      );
      topRail.position.set(sx, 0.28 + wallH + 0.018, 0);
      this.interferenceGroup.add(topRail);
    }

    // High-density vertex-colored dynamic water surface mesh
    this.waterGeo = new THREE.PlaneGeometry(poolW, poolD, WATER_SEG_X, WATER_SEG_Z);
    this.waterGeo.rotateX(-Math.PI / 2);
    const vCount = this.waterGeo.attributes.position.count;
    const colors = new Float32Array(vCount * 3);
    this.waterGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const waterMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.2,
      metalness: 0.14,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    this.waterMesh = new THREE.Mesh(this.waterGeo, waterMat);
    this.waterMesh.position.set(0, WATER_BASE_Y, 0);
    this.interferenceGroup.add(this.waterMesh);

    // Hyperbolic nodal lines group
    this.interferenceGroup.add(this.nodalGroup);

    // Two coherent wave source vibrators S1 & S2
    const buildSourceUnit = (accentColor: string) => {
      const group = new THREE.Group();
      const metalMat = new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.28,
        metalness: 0.82,
      });
      const darkMat = new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.4,
        metalness: 0.5,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: accentColor,
        roughness: 0.22,
        metalness: 0.2,
        emissive: accentColor,
        emissiveIntensity: 0.28,
      });

      // Overhead gantry arm from back wall
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.45, 16), darkMat);
      mast.position.set(0, 1.0, -POOL_HALF_Z - 0.16);
      group.add(mast);

      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.06, POOL_HALF_Z + 0.24),
        darkMat
      );
      arm.position.set(0, 1.68, -(POOL_HALF_Z + 0.16) / 2);
      group.add(arm);

      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.2, 20), darkMat);
      housing.position.set(0, 1.58, 0);
      group.add(housing);

      // Vibrating vertical needle + glowing dipper sphere
      const tipGroup = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 20), accentMat);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.86, 12), metalMat);
      rod.position.set(0, 0.43, 0);
      tipGroup.add(rod);
      tipGroup.position.set(0, WATER_BASE_Y, 0);
      group.add(tipGroup);

      // Surface excitation halo ring
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.17, 0.018, 10, 32),
        new THREE.MeshBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0.85,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, WATER_BASE_Y + 0.03, 0);
      group.add(ring);

      this.interferenceGroup.add(group);
      return { group, tip: tipGroup, ring };
    };

    const s1 = buildSourceUnit('#0284c7');
    this.s1Group = s1.group;
    this.s1Tip = s1.tip;
    this.s1Ring = s1.ring;

    const s2 = buildSourceUnit('#7c3aed');
    this.s2Group = s2.group;
    this.s2Tip = s2.tip;
    this.s2Ring = s2.ring;

    // Draggable Buoy Probe P
    this.probeBuoy = new THREE.Group();
    const buoyBottom = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 26, 20),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        roughness: 0.22,
        metalness: 0.18,
        emissive: '#9f1239',
        emissiveIntensity: 0.18,
      })
    );
    this.probeBuoy.add(buoyBottom);

    const buoyCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.155, 0.045, 24),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 })
    );
    buoyCollar.position.y = 0.02;
    this.probeBuoy.add(buoyCollar);

    const buoyAntenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.022, 0.42, 12),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28, metalness: 0.5 })
    );
    buoyAntenna.position.y = 0.24;
    this.probeBuoy.add(buoyAntenna);

    const buoyBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 16, 14),
      new THREE.MeshStandardMaterial({
        color: '#fb7185',
        emissive: '#e11d48',
        emissiveIntensity: 0.5,
      })
    );
    buoyBeacon.position.y = 0.47;
    this.probeBuoy.add(buoyBeacon);

    this.probeStatusRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.25, 0.022, 10, 36),
      new THREE.MeshBasicMaterial({
        color: '#10b981',
        transparent: true,
        opacity: 0.85,
      })
    );
    this.probeStatusRing.rotation.x = Math.PI / 2;
    this.probeStatusRing.position.y = 0.03;
    this.probeBuoy.add(this.probeStatusRing);

    this.probeGroup.add(this.probeBuoy);

    // Generous invisible collider for easy dragging
    this.probeHitTarget = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.95, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.probeHitTarget.position.y = 0.35;
    this.probeGroup.add(this.probeHitTarget);
    this.interferenceGroup.add(this.probeGroup);

    // Path distance lines r1 & r2 from S1, S2 to P
    const makePathLine = (color: string) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.92,
      });
      const line = new THREE.Line(geo, mat);
      this.interferenceGroup.add(line);
      return line;
    };
    this.r1Line = makePathLine('#38bdf8');
    this.r2Line = makePathLine('#a78bfa');
  }

  private buildDopplerMode(): void {
    const trackLen = DOPPLER_TRACK_HALF_X * 2 + 0.5;

    // Dark acoustic observation mat on top of plinth (y = 0.295, crisp contrast for wavefronts)
    const matMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(9.2, 4.9),
      new THREE.MeshStandardMaterial({
        color: '#0f1c2e',
        roughness: 0.72,
        metalness: 0.1,
      })
    );
    matMesh.rotation.x = -Math.PI / 2;
    matMesh.position.set(0, 0.295, -0.05);
    matMesh.receiveShadow = true;
    this.dopplerGroup.add(matMesh);

    // Dual aluminum precision track rails along z = 0
    const railMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.25,
      metalness: 0.8,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.45,
      metalness: 0.4,
    });

    const railBed = new THREE.Mesh(new THREE.BoxGeometry(trackLen, 0.08, 0.56), darkMat);
    railBed.position.set(0, 0.34, 0);
    this.dopplerGroup.add(railBed);

    for (const rz of [-0.17, 0.17]) {
      const rail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, trackLen - 0.12, 14),
        railMat
      );
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, 0.41, rz);
      this.dopplerGroup.add(rail);
    }

    // Track end bumpers
    for (const ex of [-trackLen / 2 + 0.05, trackLen / 2 - 0.05]) {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.62), darkMat);
      bumper.position.set(ex, 0.46, 0);
      this.dopplerGroup.add(bumper);
    }

    // Parallel observer guide rail at z = OBSERVER_Z
    const obsRail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, trackLen - 0.4, 14),
      railMat
    );
    obsRail.rotation.z = Math.PI / 2;
    obsRail.position.set(0, 0.34, OBSERVER_Z);
    this.dopplerGroup.add(obsRail);

    // Moving sound-source cart S
    const cartBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.22, 0.44),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        roughness: 0.28,
        metalness: 0.35,
      })
    );
    cartBody.position.set(0, 0.56, 0);
    cartBody.castShadow = true;
    this.dopplerCarGroup.add(cartBody);

    const cartCab = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.14, 0.36),
      new THREE.MeshStandardMaterial({ color: '#e0f2fe', roughness: 0.2, metalness: 0.15 })
    );
    cartCab.position.set(0.1, 0.72, 0);
    this.dopplerCarGroup.add(cartCab);

    // 4 wheels
    const wheelGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.05, 18);
    wheelGeo.rotateX(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6 });
    for (const wx of [-0.2, 0.2]) {
      for (const wz of [-0.2, 0.2]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.45, wz);
        this.dopplerCarGroup.add(w);
      }
    }

    // Top acoustic emitter beacon
    this.dopplerPulseOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 22, 18),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0ea5e9',
        emissiveIntensity: 0.65,
        roughness: 0.15,
      })
    );
    this.dopplerPulseOrb.position.set(-0.08, 0.88, 0);
    this.dopplerCarGroup.add(this.dopplerPulseOrb);

    // Sonic barrier highlight arc (visible when vs ≈ v)
    const arcGeo = new THREE.TorusGeometry(0.46, 0.035, 12, 36, Math.PI);
    this.sonicBarrierArc = new THREE.Mesh(
      arcGeo,
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.9,
      })
    );
    this.sonicBarrierArc.rotation.x = Math.PI / 2;
    this.sonicBarrierArc.rotation.z = -Math.PI / 2;
    this.sonicBarrierArc.position.set(0.36, DOPPLER_PLANE_Y + 0.04, 0);
    this.sonicBarrierArc.visible = false;
    this.dopplerCarGroup.add(this.sonicBarrierArc);

    this.dopplerGroup.add(this.dopplerCarGroup);

    // Pre-allocated pool of 3D concentric circular wavefronts
    const unitPts: THREE.Vector3[] = [];
    const segs = 96;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      unitPts.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
    }
    const baseRingGeo = new THREE.BufferGeometry().setFromPoints(unitPts);

    for (let i = 0; i < WAVEFRONT_POOL_SIZE; i++) {
      const ringMat = new THREE.LineBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.85,
      });
      const ring = new THREE.LineLoop(baseRingGeo, ringMat);
      ring.position.set(0, DOPPLER_PLANE_Y, 0);
      ring.visible = false;
      this.dopplerGroup.add(ring);
      this.wavefrontRings.push(ring);
    }

    // Draggable Observer A (Front, emerald) & Observer B (Rear, amber)
    const buildObserver = (color: string, emissive: string) => {
      const group = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.14, 0.34),
        darkMat
      );
      base.position.y = 0.38;
      group.add(base);

      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.044, 0.44, 16),
        railMat
      );
      post.position.y = 0.65;
      group.add(post);

      const sensorHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.125, 24, 20),
        new THREE.MeshStandardMaterial({
          color,
          emissive,
          emissiveIntensity: 0.25,
          roughness: 0.22,
          metalness: 0.2,
        })
      );
      sensorHead.position.y = 0.92;
      sensorHead.castShadow = true;
      group.add(sensorHead);

      const pulseRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.022, 10, 32),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.35,
        })
      );
      pulseRing.rotation.x = Math.PI / 2;
      pulseRing.position.y = 0.92;
      group.add(pulseRing);

      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.38, 1.0, 14),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.68;
      group.add(hit);

      this.dopplerGroup.add(group);
      return { group, pulseRing, hit };
    };

    const obsA = buildObserver('#10b981', '#059669');
    this.observerAGroup = obsA.group;
    this.observerAPulse = obsA.pulseRing;
    this.observerAHit = obsA.hit;

    const obsB = buildObserver('#f59e0b', '#d97706');
    this.observerBGroup = obsB.group;
    this.observerBPulse = obsB.pulseRing;
    this.observerBHit = obsB.hit;
  }

  private syncModeVisibility(): void {
    const isInter = this.config.mode === 'interference';
    this.interferenceGroup.visible = isInter;
    this.dopplerGroup.visible = !isInter;
  }

  private rebuildNodalLinesIfNeeded(): void {
    const key = `${this.config.wavelengthM.toFixed(3)}_${this.config.sourceSeparationM.toFixed(3)}_${this.config.phaseDiffRad.toFixed(2)}`;
    if (key === this.nodalCacheKey) return;
    this.nodalCacheKey = key;

    // Dispose old lines
    for (const entry of this.nodalLines) {
      entry.line.geometry.dispose();
      (entry.line.material as THREE.Material).dispose();
      this.nodalGroup.remove(entry.line);
    }
    this.nodalLines = [];

    const branches: HyperbolaBranch[] = computeHyperbolaBranches(this.config);
    for (const br of branches) {
      const positions = new Float32Array(br.points.length * 3);
      for (let i = 0; i < br.points.length; i++) {
        positions[i * 3] = br.points[i].x;
        positions[i * 3 + 1] = WATER_BASE_Y + 0.03;
        positions[i * 3 + 2] = br.points[i].z;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const isDashed = br.kind === 'destructive';
      const mat = isDashed
        ? new THREE.LineDashedMaterial({
            color: '#f1f5f9',
            dashSize: 0.16,
            gapSize: 0.13,
            transparent: true,
            opacity: 0.72,
          })
        : new THREE.LineBasicMaterial({
            color: '#fbbf24',
            transparent: true,
            opacity: 0.88,
          });

      const line = new THREE.Line(geo, mat);
      if (isDashed) {
        line.computeLineDistances();
      }
      this.nodalGroup.add(line);
      this.nodalLines.push({ line, points: br.points, isDashed });
    }
  }

  private updateInterferenceVisuals(tS: number): void {
    const halfD = this.config.sourceSeparationM / 2;
    const lambda = this.config.wavelengthM;
    const freq = this.config.waveSpeedMs / lambda;
    const omega = 2 * Math.PI * freq;
    const k = (2 * Math.PI) / lambda;
    const phi = this.config.phaseDiffRad;

    // 1. Update high-density vertex-colored water surface
    const posAttr = this.waterGeo.attributes.position as THREE.BufferAttribute;
    const colAttr = this.waterGeo.attributes.color as THREE.BufferAttribute;
    const count = posAttr.count;
    const maxH = WATER_AMP_SCALE * 1.9;

    for (let i = 0; i < count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = evaluateWaterSurfaceY(x, z, tS, halfD, k, omega, phi, WATER_AMP_SCALE);
      posAttr.setY(i, y);

      // Smooth vivid water colormap: trough deep indigo -> equilibrium ocean cyan -> crest bright sky
      const norm = Math.max(-1, Math.min(1, y / maxH));
      let r: number;
      let g: number;
      let b: number;
      if (norm >= 0) {
        // 0 -> 1: #0284c7 (0.01, 0.52, 0.78) to #e0f2fe (0.88, 0.95, 1.0)
        const u = Math.pow(norm, 0.85);
        r = 0.03 + u * 0.76;
        g = 0.48 + u * 0.46;
        b = 0.78 + u * 0.21;
      } else {
        // 0 -> -1: #0284c7 to #172554 (0.09, 0.145, 0.33)
        const u = Math.pow(-norm, 0.9);
        r = 0.03 + u * 0.04;
        g = 0.48 - u * 0.35;
        b = 0.78 - u * 0.43;
      }
      colAttr.setXYZ(i, r, g, b);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    this.waterGeo.computeVertexNormals();

    // 2. Update coherent sources S1 & S2
    this.s1Group.position.set(-halfD, 0, 0);
    this.s2Group.position.set(halfD, 0, 0);
    const s1Disp = Math.sin(omega * tS) * WATER_AMP_SCALE * 1.15;
    const s2Disp = Math.sin(omega * tS + phi) * WATER_AMP_SCALE * 1.15;
    this.s1Tip.position.y = WATER_BASE_Y + s1Disp;
    this.s2Tip.position.y = WATER_BASE_Y + s2Disp;
    this.s1Ring.position.y = WATER_BASE_Y + s1Disp * 0.6 + 0.03;
    this.s2Ring.position.y = WATER_BASE_Y + s2Disp * 0.6 + 0.03;

    // 3. Update hyperbolic nodal lines draped smoothly over water surface
    this.rebuildNodalLinesIfNeeded();
    this.nodalGroup.visible = this.config.showNodalLines;
    if (this.config.showNodalLines) {
      for (const entry of this.nodalLines) {
        const attr = entry.line.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < entry.points.length; i++) {
          const pt = entry.points[i];
          const surfY = evaluateWaterSurfaceY(
            pt.x,
            pt.z,
            tS,
            halfD,
            k,
            omega,
            phi,
            WATER_AMP_SCALE
          );
          attr.setY(i, WATER_BASE_Y + surfY + 0.032);
        }
        attr.needsUpdate = true;
        if (entry.isDashed) {
          entry.line.computeLineDistances();
        }
      }
    }

    // 4. Update draggable buoy probe P & r1/r2 path lines
    const px = this.config.probeX;
    const pz = this.config.probeZ;
    const probeSurfY = evaluateWaterSurfaceY(
      px,
      pz,
      tS,
      halfD,
      k,
      omega,
      phi,
      WATER_AMP_SCALE
    );
    const probeY = WATER_BASE_Y + probeSurfY;
    this.probeGroup.position.set(px, 0, pz);
    this.probeBuoy.position.y = probeY;

    const pInfo = evaluateInterferenceAt(px, pz, tS, this.config);
    const ringMat = this.probeStatusRing.material as THREE.MeshBasicMaterial;
    if (pInfo.stateKind === 'constructive') {
      ringMat.color.set('#10b981');
    } else if (pInfo.stateKind === 'destructive') {
      ringMat.color.set('#94a3b8');
    } else {
      ringMat.color.set('#fb7185');
    }
    const pulseScale = 1 + 0.14 * Math.abs(Math.sin(omega * tS));
    this.probeStatusRing.scale.set(pulseScale, pulseScale, 1);

    const lineY = WATER_BASE_Y + 0.34;
    const r1Pos = this.r1Line.geometry.attributes.position as THREE.BufferAttribute;
    r1Pos.setXYZ(0, -halfD, lineY, 0);
    r1Pos.setXYZ(1, px, Math.max(lineY, probeY + 0.25), pz);
    r1Pos.needsUpdate = true;

    const r2Pos = this.r2Line.geometry.attributes.position as THREE.BufferAttribute;
    r2Pos.setXYZ(0, halfD, lineY, 0);
    r2Pos.setXYZ(1, px, Math.max(lineY, probeY + 0.25), pz);
    r2Pos.needsUpdate = true;

    // 5. Store separated 3D anchors for 2D badges
    this.s1Anchor.set(-halfD, 1.88, 0);
    this.s2Anchor.set(halfD, 1.88, 0);
    this.probeAnchor.set(px, probeY + 0.92, pz);
    this.r1MidAnchor.set((-halfD + px) / 2 - 0.26, lineY + 0.04, pz / 2 + 0.14);
    this.r2MidAnchor.set((halfD + px) / 2 + 0.34, lineY + 0.04, pz / 2 + 0.14);
  }

  private updateDopplerVisuals(tS: number): void {
    const sourceX = evaluateDopplerSourceX(tS, this.config);
    this.dopplerCarGroup.position.set(sourceX, 0, 0);

    // Emit pulse glow on source orb
    const emitPhase = (tS * this.config.dopplerFreqHz) % 1;
    const orbScale = 1 + 0.28 * Math.exp(-emitPhase * 6);
    this.dopplerPulseOrb.scale.setScalar(orbScale);

    // Sonic barrier arc when vs ≈ v
    const isSonic = this.config.dopplerRatio >= 0.995;
    this.sonicBarrierArc.visible = isSonic;
    if (isSonic) {
      const mat = this.sonicBarrierArc.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.65 + 0.3 * Math.sin(tS * 14);
    }

    // Update concentric circular wavefronts
    const fronts = evaluateDopplerWavefronts(tS, this.config);
    let hitA = 0;
    let hitB = 0;

    for (let i = 0; i < WAVEFRONT_POOL_SIZE; i++) {
      const ring = this.wavefrontRings[i];
      if (i < fronts.length) {
        const f = fronts[i];
        ring.visible = f.radius > 0.05;
        ring.position.set(f.centerX, DOPPLER_PLANE_Y, 0);
        ring.scale.set(f.radius, 1, f.radius);
        const mat = ring.material as THREE.LineBasicMaterial;
        mat.opacity = Math.min(0.92, f.opacity * 1.15);
        mat.color.set(isSonic ? '#fbbf24' : '#38bdf8');

        // Detect wavefront passing Observer A or B for visual reception pulse
        const distA = Math.hypot(this.config.observerAX - f.centerX, OBSERVER_Z);
        const distB = Math.hypot(this.config.observerBX - f.centerX, OBSERVER_Z);
        if (Math.abs(distA - f.radius) < 0.14) hitA = 1;
        if (Math.abs(distB - f.radius) < 0.14) hitB = 1;
      } else {
        ring.visible = false;
      }
    }

    // Position observers A and B
    this.observerAGroup.position.set(this.config.observerAX, 0, OBSERVER_Z);
    this.observerBGroup.position.set(this.config.observerBX, 0, OBSERVER_Z);

    const aMat = this.observerAPulse.material as THREE.MeshBasicMaterial;
    aMat.opacity = hitA > 0 ? 0.95 : 0.3;
    this.observerAPulse.scale.setScalar(hitA > 0 ? 1.45 : 1.0);

    const bMat = this.observerBPulse.material as THREE.MeshBasicMaterial;
    bMat.opacity = hitB > 0 ? 0.95 : 0.3;
    this.observerBPulse.scale.setScalar(hitB > 0 ? 1.45 : 1.0);

    // Label anchors (clearly staggered heights so moving source never collides with observers)
    this.dopplerSourceAnchor.set(sourceX, 1.78, 0);
    this.observerAAnchor.set(this.config.observerAX, 1.18, OBSERVER_Z);
    this.observerBAnchor.set(this.config.observerBX, 1.18, OBSERVER_Z);
  }

  private updateVisuals(tS: number): void {
    if (this.config.mode === 'interference') {
      this.updateInterferenceVisuals(tS);
    } else {
      this.updateDopplerVisuals(tS);
    }
  }

  private bindPointerEvents(): void {
    const dom = this.stage.renderer.domElement;

    const updatePointer = (ev: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickTarget = (): 'none' | 'probe' | 'observerA' | 'observerB' => {
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.config.mode === 'interference') {
        const hits = this.raycaster.intersectObject(this.probeHitTarget, false);
        return hits.length > 0 ? 'probe' : 'none';
      } else {
        const hitsA = this.raycaster.intersectObject(this.observerAHit, false);
        if (hitsA.length > 0) return 'observerA';
        const hitsB = this.raycaster.intersectObject(this.observerBHit, false);
        if (hitsB.length > 0) return 'observerB';
        return 'none';
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      this.pointerDownInCanvas = true;
      updatePointer(ev);
      const hit = pickTarget();
      if (hit !== 'none') {
        this.dragTarget = hit;
        this.cameraRig.setEnabled(false);
        dom.style.cursor = 'grabbing';
        dom.setPointerCapture(ev.pointerId);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      if (this.dragTarget !== 'none') {
        this.raycaster.setFromCamera(this.pointer, this.stage.camera);
        const hitPt = new THREE.Vector3();
        if (this.dragTarget === 'probe') {
          if (this.raycaster.ray.intersectPlane(this.waterDragPlane, hitPt)) {
            const nx = Math.max(-POOL_HALF_X + 0.2, Math.min(POOL_HALF_X - 0.2, hitPt.x));
            const nz = Math.max(-POOL_HALF_Z + 0.2, Math.min(POOL_HALF_Z - 0.2, hitPt.z));
            const rx = Math.round(nx * 20) / 20;
            const rz = Math.round(nz * 20) / 20;
            if (Math.abs(rx - this.config.probeX) > 0.005 || Math.abs(rz - this.config.probeZ) > 0.005) {
              this.config.probeX = rx;
              this.config.probeZ = rz;
              this.updateVisuals(this.timeS);
              this.callbacks.onProbeMove(rx, rz);
              this.emitTelemetryNow();
            }
          }
        } else if (this.dragTarget === 'observerA' || this.dragTarget === 'observerB') {
          if (this.raycaster.ray.intersectPlane(this.dopplerDragPlane, hitPt)) {
            const nx = Math.max(-DOPPLER_TRACK_HALF_X + 0.25, Math.min(DOPPLER_TRACK_HALF_X - 0.25, hitPt.x));
            const rx = Math.round(nx * 20) / 20;
            if (this.dragTarget === 'observerA' && Math.abs(rx - this.config.observerAX) > 0.005) {
              this.config.observerAX = rx;
              this.updateVisuals(this.timeS);
              this.callbacks.onObserverMove('A', rx);
              this.emitTelemetryNow();
            } else if (this.dragTarget === 'observerB' && Math.abs(rx - this.config.observerBX) > 0.005) {
              this.config.observerBX = rx;
              this.updateVisuals(this.timeS);
              this.callbacks.onObserverMove('B', rx);
              this.emitTelemetryNow();
            }
          }
        }
        return;
      }

      const hit = pickTarget();
      this.hoverDraggable = hit !== 'none';
      dom.style.cursor = this.hoverDraggable ? 'grab' : '';
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!this.pointerDownInCanvas) return;
      this.pointerDownInCanvas = false;
      if (this.dragTarget !== 'none') {
        this.dragTarget = 'none';
        this.cameraRig.setEnabled(true);
        dom.style.cursor = this.hoverDraggable ? 'grab' : '';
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

  private emitTelemetryNow(): void {
    this.callbacks.onTelemetry(
      computeWaveInterferenceTelemetry(this.timeS, this.playing, this.speed, this.config)
    );
  }

  private animate = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    if (this.playing) {
      this.timeS = (this.timeS + dt * this.speed) % SIMULATION_DURATION_S;
    }

    this.updateVisuals(this.timeS);
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    const { camera } = this.stage;
    const hidden = { x: 0, y: 0, visible: false };
    const isInter = this.config.mode === 'interference';

    this.callbacks.onLabels({
      s1: isInter ? projectWorldToScreen(this.s1Anchor, camera, this.container) : hidden,
      s2: isInter ? projectWorldToScreen(this.s2Anchor, camera, this.container) : hidden,
      probeP: isInter ? projectWorldToScreen(this.probeAnchor, camera, this.container) : hidden,
      r1Mid: isInter ? projectWorldToScreen(this.r1MidAnchor, camera, this.container) : hidden,
      r2Mid: isInter ? projectWorldToScreen(this.r2MidAnchor, camera, this.container) : hidden,
      dopplerSource: !isInter
        ? projectWorldToScreen(this.dopplerSourceAnchor, camera, this.container)
        : hidden,
      observerA: !isInter
        ? projectWorldToScreen(this.observerAAnchor, camera, this.container)
        : hidden,
      observerB: !isInter
        ? projectWorldToScreen(this.observerBAnchor, camera, this.container)
        : hidden,
    });

    if (ts - this.lastTelemetryEmit > 50) {
      this.lastTelemetryEmit = ts;
      this.emitTelemetryNow();
    }
  };

  public updateConfig(next: WaveInterferenceConfig): void {
    const modeChanged = next.mode !== this.config.mode;
    this.config = { ...next };
    if (modeChanged) {
      this.syncModeVisibility();
      this.timeS = 0;
    }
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
    this.timeS = Math.max(0, Math.min(SIMULATION_DURATION_S, tS));
    this.updateVisuals(this.timeS);
    this.emitTelemetryNow();
  }

  public restart(): void {
    this.timeS = 0;
    this.playing = true;
    this.updateVisuals(0);
    this.emitTelemetryNow();
  }

  public setCameraPreset(presetId: WaveInterferencePresetId): void {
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
