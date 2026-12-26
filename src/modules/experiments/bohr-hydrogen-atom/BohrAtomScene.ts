import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  ALL_LEVELS,
  computeTransition,
  evaluateExcitation,
  findNearestOrbitLevel,
  LEVEL_TABLE,
  VISUAL_ORBIT_RADII,
} from './physics';
import { createBaseNameplateTexture, createPedestalDeckTexture } from './textures';
import {
  BOHR_CAMERA_PRESETS,
  BohrCameraPresetId,
  BohrSimState,
  EnergyLevelN,
  ExcitationMode,
  ExcitationResult,
  TransitionInfo,
} from './types';

const ORBIT_Y = 1.68;
const DECK_RADIUS = 4.78;
const TRAIL_SEGMENTS = 44;

export interface BohrLabelAnchors {
  nucleusTag: ProjectedPoint;
  electronTag: ProjectedPoint;
  photonTag: ProjectedPoint;
}

export interface BohrSceneCallbacks {
  onStateChange: (state: BohrSimState) => void;
  onLabels: (anchors: BohrLabelAnchors) => void;
}

type ActiveAnimKind =
  | 'emission'
  | 'absorption'
  | 'ionization'
  | 'photon-reject'
  | 'electron-excite'
  | 'electron-ionize'
  | 'electron-elastic';

interface ActiveTransitionAnim {
  kind: ActiveAnimKind;
  t: number;
  duration: number;
  fromN: EnergyLevelN;
  toN: EnergyLevelN | 'inf';
  fromRadius: number;
  toRadius: number;
  dirAngle: number;
  scatterAngle: number;
  scatterSpeed: number;
  colorHex: string;
  isIR: boolean;
  isUV: boolean;
  label: string;
  impactTriggered: boolean;
}

export class BohrAtomScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: BohrSceneCallbacks;
  private anisotropy: number;

  private rootGroup = new THREE.Group();
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private texs: THREE.Texture[] = [];

  // Nucleus
  private nucleusAura!: THREE.Mesh;
  private nucleusRing!: THREE.Mesh;

  // Orbits
  private orbitRingMeshes = new Map<EnergyLevelN, THREE.Mesh>();
  private orbitRingMats = new Map<EnergyLevelN, THREE.MeshStandardMaterial>();
  private orbitHitMeshes: THREE.Mesh[] = [];

  // Electron & ribbon trail
  private electronGroup = new THREE.Group();
  private electronHitMesh!: THREE.Mesh;
  private trailMesh!: THREE.Mesh;
  private trailPosAttr!: THREE.BufferAttribute;
  private trailColorAttr!: THREE.BufferAttribute;

  // Photon wave-packet
  private photonGroup = new THREE.Group();
  private photonWaveMat!: THREE.MeshStandardMaterial;
  private photonHeadMat!: THREE.MeshStandardMaterial;

  // Projectile electron (for electron collision excitation)
  private projectileGroup = new THREE.Group();

  // Absorption / emission / collision flash ring
  private flashRing!: THREE.Mesh;
  private flashMat!: THREE.MeshBasicMaterial;
  private flashAge = 99;
  private flashPos = new THREE.Vector3();

  // Physics & animation state
  private currentN: EnergyLevelN = 1;
  private ionized = false;
  private playing = true;
  private orbitAngle = Math.PI * 0.25;
  private currentVisualRadius = VISUAL_ORBIT_RADII[1];
  private escapedRadius = VISUAL_ORBIT_RADII[6];

  private hoveredN: EnergyLevelN | null = null;
  private draggingElectron = false;
  private dragTargetN: EnergyLevelN | null = null;
  private dragAngle = 0;

  private lastTransition: TransitionInfo | null = null;
  private lastExcitation: ExcitationResult | null = null;
  private activeAnim: ActiveTransitionAnim | null = null;

  // Interaction
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ORBIT_Y);
  private pointerDownPos = { x: 0, y: 0 };
  private pointerDownOnCanvas = false;

  // Loop
  private rafId = 0;
  private lastFrameTs = 0;
  private elapsed = 0;
  private disposed = false;

  // Scratch vectors
  private tmpVec1 = new THREE.Vector3();
  private tmpVec2 = new THREE.Vector3();
  private tmpVec3 = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: BohrSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 33,
      shadowExtent: 12,
      gridSize: 84,
      gridDivisions: 84,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      BOHR_CAMERA_PRESETS,
      'overview',
      {
        minDistance: 4.5,
        maxDistance: 28,
        minPolarAngle: 0.08,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 5.8,
      }
    );

    this.stage.scene.add(this.rootGroup);

    this.buildPedestalAndNameplate();
    this.buildNucleusAndOrbits();
    this.buildElectronAndTrail();
    this.buildPhotonAndProjectile();
    this.bindEvents();

    this.updateOrbitRingHighlights();
    this.emitState();

    this.lastFrameTs = performance.now();
    this.animate(this.lastFrameTs);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.texs.push(t);
    return t;
  }

  private buildPedestalAndNameplate(): void {
    const brushedMetal = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d8dde6',
        roughness: 0.32,
        metalness: 0.64,
      })
    );
    const darkAnodized = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#232c3b',
        roughness: 0.46,
        metalness: 0.42,
      })
    );

    // Lower dark laboratory plinth
    const lowerBase = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(5.12, 5.24, 0.22, 80)),
      darkAnodized
    );
    lowerBase.position.y = 0.11;
    lowerBase.receiveShadow = true;
    lowerBase.castShadow = true;
    this.rootGroup.add(lowerBase);

    // Brushed aluminum upper bezel
    const upperBezel = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(4.92, 5.06, 0.22, 80)),
      brushedMetal
    );
    upperBezel.position.y = 0.33;
    upperBezel.receiveShadow = true;
    upperBezel.castShadow = true;
    this.rootGroup.add(upperBezel);

    // 2K Dark satin calibration deck (1:1 circular disk)
    const deckTex = this.trackTex(createPedestalDeckTexture(DECK_RADIUS, this.anisotropy));
    const deckMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: deckTex,
        roughness: 0.56,
        metalness: 0.16,
      })
    );
    const deckDisk = new THREE.Mesh(
      this.trackGeo(new THREE.CircleGeometry(DECK_RADIUS, 96)),
      deckMat
    );
    deckDisk.rotation.x = -Math.PI / 2;
    deckDisk.position.y = 0.445;
    deckDisk.receiveShadow = true;
    this.rootGroup.add(deckDisk);

    // Central emitter hub & sleek optical quartz column supporting the proton
    const emitterHub = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.42, 0.58, 0.14, 48)),
      brushedMetal
    );
    emitterHub.position.y = 0.51;
    emitterHub.castShadow = true;
    this.rootGroup.add(emitterHub);

    const emitterRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.44, 0.018, 12, 48)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#f43f5e',
          emissive: '#e11d48',
          emissiveIntensity: 0.65,
          roughness: 0.25,
          metalness: 0.3,
        })
      )
    );
    emitterRing.rotation.x = Math.PI / 2;
    emitterRing.position.y = 0.58;
    this.rootGroup.add(emitterRing);

    const quartzColumn = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.045, 0.075, 0.92, 24)),
      this.trackMat(
        new THREE.MeshPhysicalMaterial({
          color: '#e2e8f0',
          roughness: 0.1,
          metalness: 0.05,
          transmission: 0.65,
          transparent: true,
          opacity: 0.68,
        })
      )
    );
    quartzColumn.position.y = 1.04;
    this.rootGroup.add(quartzColumn);

    // Front angled base nameplate (strict 1:1 aspect ratio, ONLY title text)
    const plateW = 2.68;
    const plateH = 0.44;
    const plateGroup = new THREE.Group();
    plateGroup.position.set(0, 0.24, 5.18);
    plateGroup.rotation.x = -0.34;

    const plateBacking = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(plateW + 0.08, plateH + 0.08, 0.08)),
      darkAnodized
    );
    plateBacking.castShadow = true;
    plateGroup.add(plateBacking);

    const plateTex = this.trackTex(
      createBaseNameplateTexture(plateW, plateH, this.anisotropy)
    );
    const plateFace = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(plateW, plateH)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: plateTex,
          roughness: 0.36,
          metalness: 0.28,
        })
      )
    );
    plateFace.position.z = 0.043;
    plateGroup.add(plateFace);

    this.rootGroup.add(plateGroup);
  }

  private buildNucleusAndOrbits(): void {
    // Glowing crimson proton nucleus (+e)
    const nucleusMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#be123c',
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.18,
      })
    );
    const nucleusSphere = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.24, 36, 36)),
      nucleusMat
    );
    nucleusSphere.position.set(0, ORBIT_Y, 0);
    nucleusSphere.castShadow = true;
    this.rootGroup.add(nucleusSphere);

    this.nucleusAura = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.35, 32, 32)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: '#fb7185',
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        })
      )
    );
    this.nucleusAura.position.set(0, ORBIT_Y, 0);
    this.rootGroup.add(this.nucleusAura);

    this.nucleusRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.38, 0.011, 10, 64)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: '#fda4af',
          transparent: true,
          opacity: 0.55,
        })
      )
    );
    this.nucleusRing.rotation.x = Math.PI / 2;
    this.nucleusRing.position.set(0, ORBIT_Y, 0);
    this.rootGroup.add(this.nucleusRing);

    // 6 concentric quantized 3D orbit rings (n = 1..6)
    const hitMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );

    for (const n of ALL_LEVELS) {
      const r = VISUAL_ORBIT_RADII[n];
      const ringMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#64748b',
          emissive: '#38bdf8',
          emissiveIntensity: 0.14,
          roughness: 0.28,
          metalness: 0.35,
          transparent: true,
          opacity: 0.45,
        })
      );
      const ringMesh = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(r, 0.022, 16, 128)),
        ringMat
      );
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = ORBIT_Y;
      this.rootGroup.add(ringMesh);
      this.orbitRingMeshes.set(n, ringMesh);
      this.orbitRingMats.set(n, ringMat);

      // Wider invisible torus for effortless 3D ring clicking
      const hitMesh = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(r, 0.19, 8, 64)),
        hitMat
      );
      hitMesh.rotation.x = Math.PI / 2;
      hitMesh.position.y = ORBIT_Y;
      hitMesh.userData = { levelN: n };
      this.rootGroup.add(hitMesh);
      this.orbitHitMeshes.push(hitMesh);
    }
  }

  private buildElectronAndTrail(): void {
    // Glowing electric-blue electron sphere
    const electronSphere = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.145, 32, 32)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#2563eb',
          emissive: '#38bdf8',
          emissiveIntensity: 1.05,
          roughness: 0.18,
          metalness: 0.22,
        })
      )
    );
    electronSphere.castShadow = true;
    this.electronGroup.add(electronSphere);

    const electronHalo = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.24, 24, 24)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: '#60a5fa',
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        })
      )
    );
    this.electronGroup.add(electronHalo);

    // Generous invisible grab sphere for direct 3D dragging
    this.electronHitMesh = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.42, 16, 16)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      )
    );
    this.electronGroup.add(this.electronHitMesh);

    this.electronGroup.position.set(
      this.currentVisualRadius * Math.cos(this.orbitAngle),
      ORBIT_Y,
      this.currentVisualRadius * Math.sin(this.orbitAngle)
    );
    this.rootGroup.add(this.electronGroup);

    // Tapered glowing orbital ribbon trail (reliable thickness across all GPUs)
    const vertexCount = (TRAIL_SEGMENTS + 1) * 2;
    const positions = new Float32Array(vertexCount * 3);
    const colors = new Float32Array(vertexCount * 3);
    const indices: number[] = [];

    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    const trailGeo = this.trackGeo(new THREE.BufferGeometry());
    this.trailPosAttr = new THREE.BufferAttribute(positions, 3);
    this.trailColorAttr = new THREE.BufferAttribute(colors, 3);
    trailGeo.setAttribute('position', this.trailPosAttr);
    trailGeo.setAttribute('color', this.trailColorAttr);
    trailGeo.setIndex(indices);

    const trailMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    this.trailMesh = new THREE.Mesh(trailGeo, trailMat);
    this.trailMesh.frustumCulled = false;
    this.rootGroup.add(this.trailMesh);
  }

  private buildPhotonAndProjectile(): void {
    // 3D Sinusoidal wavy photon wave-packet (5.5 wave cycles with Gaussian envelope)
    const pts: THREE.Vector3[] = [];
    const samples = 96;
    const length = 2.05;
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const x = (u - 0.5) * length;
      const env = Math.exp(-Math.pow((u - 0.5) / 0.34, 2));
      const y = 0.16 * env * Math.sin(u * Math.PI * 2 * 5.5);
      pts.push(new THREE.Vector3(x, y, 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const waveGeo = this.trackGeo(new THREE.TubeGeometry(curve, 96, 0.032, 10, false));

    this.photonWaveMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#ef4444',
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.1,
        transparent: true,
        opacity: 1,
      })
    );
    const waveMesh = new THREE.Mesh(waveGeo, this.photonWaveMat);
    this.photonGroup.add(waveMesh);

    // Directional cone head at leading tip (+X)
    const headGeo = this.trackGeo(new THREE.ConeGeometry(0.088, 0.25, 16));
    headGeo.rotateZ(-Math.PI / 2);
    this.photonHeadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#ef4444',
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.1,
        transparent: true,
        opacity: 1,
      })
    );
    const headMesh = new THREE.Mesh(headGeo, this.photonHeadMat);
    headMesh.position.x = length * 0.5 + 0.1;
    this.photonGroup.add(headMesh);

    this.photonGroup.visible = false;
    this.rootGroup.add(this.photonGroup);

    // Projectile electron (amber-gold) for collision excitation mode
    const projSphere = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.135, 28, 28)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#f59e0b',
          emissive: '#fbbf24',
          emissiveIntensity: 0.95,
          roughness: 0.2,
          metalness: 0.2,
        })
      )
    );
    const projTailGeo = this.trackGeo(new THREE.ConeGeometry(0.075, 0.72, 14));
    projTailGeo.rotateZ(Math.PI / 2);
    const projTail = new THREE.Mesh(
      projTailGeo,
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: '#fcd34d',
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        })
      )
    );
    projTail.position.x = -0.42;
    this.projectileGroup.add(projSphere, projTail);
    this.projectileGroup.visible = false;
    this.rootGroup.add(this.projectileGroup);

    // Expanding quantum flash ring
    this.flashMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.flashRing = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.14, 0.24, 40)),
      this.flashMat
    );
    this.flashRing.rotation.x = -Math.PI / 2;
    this.flashRing.visible = false;
    this.rootGroup.add(this.flashRing);
  }

  private triggerFlash(pos: THREE.Vector3, colorHex: string): void {
    this.flashPos.copy(pos);
    this.flashAge = 0;
    this.flashMat.color.set(colorHex);
    this.flashMat.opacity = 0.9;
    this.flashRing.position.copy(pos);
    this.flashRing.scale.setScalar(1);
    this.flashRing.visible = true;
  }

  private updateOrbitRingHighlights(): void {
    for (const n of ALL_LEVELS) {
      const mat = this.orbitRingMats.get(n);
      const mesh = this.orbitRingMeshes.get(n);
      if (!mat || !mesh) continue;

      const isActive = !this.ionized && n === this.currentN;
      const isDragTarget = this.draggingElectron && n === this.dragTargetN;
      const isHovered = !this.draggingElectron && n === this.hoveredN;

      if (isDragTarget) {
        mat.color.set('#0284c7');
        mat.emissive.set('#38bdf8');
        mat.emissiveIntensity = 1.0;
        mat.opacity = 0.96;
        mesh.scale.set(1, 1, 1.45);
      } else if (isActive) {
        mat.color.set('#2563eb');
        mat.emissive.set('#38bdf8');
        mat.emissiveIntensity = 0.88;
        mat.opacity = 0.96;
        mesh.scale.set(1, 1, 1.35);
      } else if (isHovered) {
        mat.color.set('#0ea5e9');
        mat.emissive.set('#38bdf8');
        mat.emissiveIntensity = 0.55;
        mat.opacity = 0.82;
        mesh.scale.set(1, 1, 1.2);
      } else {
        mat.color.set('#64748b');
        mat.emissive.set('#38bdf8');
        mat.emissiveIntensity = 0.12;
        mat.opacity = 0.42;
        mesh.scale.set(1, 1, 1);
      }
    }
  }

  private updateTrailGeometry(): void {
    if (this.ionized && !this.activeAnim) {
      this.trailMesh.visible = false;
      return;
    }
    this.trailMesh.visible = true;

    const r = this.currentVisualRadius;
    const arcSpan = Math.PI * 0.58;
    const headColor = new THREE.Color('#38bdf8');
    const tailColor = new THREE.Color('#1d4ed8');

    for (let i = 0; i <= TRAIL_SEGMENTS; i++) {
      const frac = i / TRAIL_SEGMENTS; // 0 = electron head, 1 = fading tail
      const ang = this.orbitAngle - frac * arcSpan;
      const halfW = (1 - frac) * 0.055 + 0.004;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);

      const rInner = Math.max(0.2, r - halfW);
      const rOuter = r + halfW;

      const idx = i * 2;
      this.trailPosAttr.setXYZ(idx, rInner * cos, ORBIT_Y, rInner * sin);
      this.trailPosAttr.setXYZ(idx + 1, rOuter * cos, ORBIT_Y, rOuter * sin);

      const brightness = Math.pow(1 - frac, 1.4);
      const cR = THREE.MathUtils.lerp(tailColor.r, headColor.r, 1 - frac) * brightness;
      const cG = THREE.MathUtils.lerp(tailColor.g, headColor.g, 1 - frac) * brightness;
      const cB = THREE.MathUtils.lerp(tailColor.b, headColor.b, 1 - frac) * brightness;

      this.trailColorAttr.setXYZ(idx, cR, cG, cB);
      this.trailColorAttr.setXYZ(idx + 1, cR, cG, cB);
    }

    this.trailPosAttr.needsUpdate = true;
    this.trailColorAttr.needsUpdate = true;
  }

  // ===================== Public API =====================

  public jumpToLevel(targetN: EnergyLevelN | 'inf'): void {
    // If currently ionized and clicking a bound level, recapture smoothly
    if (this.ionized) {
      if (targetN === 'inf') return;
      this.ionized = false;
      this.currentN = targetN;
      this.currentVisualRadius = VISUAL_ORBIT_RADII[targetN];
      this.activeAnim = null;
      this.photonGroup.visible = false;
      this.projectileGroup.visible = false;
      this.updateOrbitRingHighlights();
      this.emitState();
      return;
    }

    if (targetN === this.currentN) return;

    const fromN = this.currentN;
    const tr = computeTransition(fromN, targetN);
    this.lastTransition = tr;
    this.lastExcitation = null;

    const dirAngle = this.orbitAngle;

    if (targetN === 'inf') {
      this.activeAnim = {
        kind: 'ionization',
        t: 0,
        duration: 1.55,
        fromN,
        toN: 'inf',
        fromRadius: this.currentVisualRadius,
        toRadius: 6.8,
        dirAngle,
        scatterAngle: dirAngle + 0.4,
        scatterSpeed: 1,
        colorHex: tr.colorHex,
        isIR: tr.isIR,
        isUV: tr.isUV,
        label: `吸收光子 ${tr.deltaE.toFixed(2)} eV 电离`,
        impactTriggered: false,
      };
    } else if (targetN < fromN) {
      // Downward jump -> Emit photon wave-packet immediately
      this.currentN = targetN;
      this.activeAnim = {
        kind: 'emission',
        t: 0,
        duration: 1.45,
        fromN,
        toN: targetN,
        fromRadius: this.currentVisualRadius,
        toRadius: VISUAL_ORBIT_RADII[targetN],
        dirAngle,
        scatterAngle: dirAngle,
        scatterSpeed: 1,
        colorHex: tr.colorHex,
        isIR: tr.isIR,
        isUV: tr.isUV,
        label: `辐射 hν = ${tr.deltaE.toFixed(2)} eV  ${Math.round(tr.wavelengthNm)} nm ${tr.lineName}`,
        impactTriggered: false,
      };
      this.triggerFlash(this.electronGroup.position, tr.colorHex);
    } else {
      // Upward jump -> Incoming photon flies in, gets absorbed, expands orbit
      this.activeAnim = {
        kind: 'absorption',
        t: 0,
        duration: 1.35,
        fromN,
        toN: targetN,
        fromRadius: this.currentVisualRadius,
        toRadius: VISUAL_ORBIT_RADII[targetN],
        dirAngle,
        scatterAngle: dirAngle,
        scatterSpeed: 1,
        colorHex: tr.colorHex,
        isIR: tr.isIR,
        isUV: tr.isUV,
        label: `吸收 hν = ${tr.deltaE.toFixed(2)} eV  ${Math.round(tr.wavelengthNm)} nm`,
        impactTriggered: false,
      };
    }

    this.updateOrbitRingHighlights();
    this.emitState();
  }

  public fireExcitation(mode: ExcitationMode, inputEv: number): ExcitationResult {
    // Recapture to ground state if currently ionized before firing a new test
    if (this.ionized) {
      this.ionized = false;
      this.currentN = 1;
      this.currentVisualRadius = VISUAL_ORBIT_RADII[1];
    }

    const res = evaluateExcitation(mode, this.currentN, inputEv);
    this.lastExcitation = res;
    if (res.transition) {
      this.lastTransition = res.transition;
    }

    const dirAngle = this.orbitAngle;

    if (mode === 'photon') {
      if (res.outcome === 'absorbed' && res.targetN !== 'inf' && res.transition) {
        this.activeAnim = {
          kind: 'absorption',
          t: 0,
          duration: 1.35,
          fromN: this.currentN,
          toN: res.targetN,
          fromRadius: this.currentVisualRadius,
          toRadius: VISUAL_ORBIT_RADII[res.targetN],
          dirAngle,
          scatterAngle: dirAngle,
          scatterSpeed: 1,
          colorHex: res.transition.colorHex,
          isIR: res.transition.isIR,
          isUV: res.transition.isUV,
          label: `吸收光子 ${res.deltaE.toFixed(2)} eV → n=${res.targetN}`,
          impactTriggered: false,
        };
      } else if (res.outcome === 'ionized') {
        this.activeAnim = {
          kind: 'ionization',
          t: 0,
          duration: 1.55,
          fromN: this.currentN,
          toN: 'inf',
          fromRadius: this.currentVisualRadius,
          toRadius: 6.8,
          dirAngle,
          scatterAngle: dirAngle,
          scatterSpeed: 1,
          colorHex: '#7c3aed',
          isIR: false,
          isUV: true,
          label: `光子电离 Ek = ${res.remainingEk.toFixed(2)} eV`,
          impactTriggered: false,
        };
      } else {
        // Photon passes straight through (rejected!)
        this.activeAnim = {
          kind: 'photon-reject',
          t: 0,
          duration: 1.5,
          fromN: this.currentN,
          toN: this.currentN,
          fromRadius: this.currentVisualRadius,
          toRadius: this.currentVisualRadius,
          dirAngle: 0,
          scatterAngle: 0,
          scatterSpeed: 1,
          colorHex: '#64748b',
          isIR: false,
          isUV: false,
          label: `光子 ${inputEv.toFixed(2)} eV 穿透 未吸收`,
          impactTriggered: false,
        };
      }
    } else {
      // Electron collision mode
      const scatterSpeed = Math.max(0.45, Math.min(1.5, Math.sqrt(res.remainingEk / 4.0) + 0.45));
      if (res.outcome === 'excited' && res.targetN !== 'inf') {
        this.activeAnim = {
          kind: 'electron-excite',
          t: 0,
          duration: 1.55,
          fromN: this.currentN,
          toN: res.targetN,
          fromRadius: this.currentVisualRadius,
          toRadius: VISUAL_ORBIT_RADII[res.targetN],
          dirAngle,
          scatterAngle: dirAngle + Math.PI * 0.38,
          scatterSpeed,
          colorHex: '#f59e0b',
          isIR: false,
          isUV: false,
          label: `碰撞激发 → n=${res.targetN}  Ek剩=${res.remainingEk.toFixed(2)} eV`,
          impactTriggered: false,
        };
      } else if (res.outcome === 'ionized') {
        this.activeAnim = {
          kind: 'electron-ionize',
          t: 0,
          duration: 1.65,
          fromN: this.currentN,
          toN: 'inf',
          fromRadius: this.currentVisualRadius,
          toRadius: 6.8,
          dirAngle,
          scatterAngle: dirAngle + Math.PI * 0.42,
          scatterSpeed,
          colorHex: '#f59e0b',
          isIR: false,
          isUV: false,
          label: `碰撞电离  Ek剩=${res.remainingEk.toFixed(2)} eV`,
          impactTriggered: false,
        };
      } else {
        this.activeAnim = {
          kind: 'electron-elastic',
          t: 0,
          duration: 1.45,
          fromN: this.currentN,
          toN: this.currentN,
          fromRadius: this.currentVisualRadius,
          toRadius: this.currentVisualRadius,
          dirAngle,
          scatterAngle: dirAngle + Math.PI * 0.55,
          scatterSpeed: 1.15,
          colorHex: '#f59e0b',
          isIR: false,
          isUV: false,
          label: `弹性碰撞 未激发  Ek剩=${inputEv.toFixed(2)} eV`,
          impactTriggered: false,
        };
      }
    }

    this.updateOrbitRingHighlights();
    this.emitState();
    return res;
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  public setCameraPreset(presetId: BohrCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public reset(): void {
    this.currentN = 1;
    this.ionized = false;
    this.currentVisualRadius = VISUAL_ORBIT_RADII[1];
    this.activeAnim = null;
    this.lastTransition = null;
    this.lastExcitation = null;
    this.photonGroup.visible = false;
    this.projectileGroup.visible = false;
    this.flashRing.visible = false;
    this.playing = true;
    this.updateOrbitRingHighlights();
    this.cameraRig.goToPreset('overview');
    this.emitState();
  }

  private emitState(): void {
    this.callbacks.onStateChange({
      currentN: this.currentN,
      ionized: this.ionized,
      hoveredN: this.hoveredN,
      draggingElectron: this.draggingElectron,
      dragTargetN: this.dragTargetN,
      lastTransition: this.lastTransition,
      lastExcitation: this.lastExcitation,
      photonInFlight: this.activeAnim !== null,
      photonLabel: this.activeAnim?.label ?? '',
      photonColor: this.activeAnim?.colorHex ?? '#2563eb',
    });
  }

  // ===================== Pointer Events (3D Click & Drag) =====================

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    const dom = this.stage.renderer.domElement;
    if (e.target !== dom) return;

    this.pointerDownOnCanvas = true;
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    // Check if user grabbed the electron sphere directly
    if (!this.ionized && !this.activeAnim) {
      const electronHits = this.raycaster.intersectObject(this.electronHitMesh, false);
      if (electronHits.length > 0) {
        this.draggingElectron = true;
        this.dragTargetN = this.currentN;
        this.dragAngle = this.orbitAngle;
        this.cameraRig.setEnabled(false);
        dom.style.cursor = 'grabbing';
        this.updateOrbitRingHighlights();
        this.emitState();
        return;
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const dom = this.stage.renderer.domElement;
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    if (this.draggingElectron) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpVec1)) {
        const rawR = Math.hypot(this.tmpVec1.x, this.tmpVec1.z);
        const clampedR = THREE.MathUtils.clamp(rawR, 0.58, 4.55);
        this.dragAngle = Math.atan2(this.tmpVec1.z, this.tmpVec1.x);
        this.orbitAngle = this.dragAngle;
        this.currentVisualRadius = clampedR;
        const nearest = findNearestOrbitLevel(clampedR);
        if (nearest !== this.dragTargetN) {
          this.dragTargetN = nearest;
          this.updateOrbitRingHighlights();
          this.emitState();
        }
      }
      return;
    }

    // Hover feedback over electron or any orbit ring
    if (!this.ionized) {
      const eHits = this.raycaster.intersectObject(this.electronHitMesh, false);
      if (eHits.length > 0) {
        dom.style.cursor = 'grab';
        if (this.hoveredN !== null) {
          this.hoveredN = null;
          this.updateOrbitRingHighlights();
        }
        return;
      }
    }

    const ringHits = this.raycaster.intersectObjects(this.orbitHitMeshes, false);
    const nextHover =
      ringHits.length > 0
        ? ((ringHits[0].object.userData.levelN as EnergyLevelN) ?? null)
        : null;

    dom.style.cursor = nextHover !== null ? 'pointer' : 'default';
    if (nextHover !== this.hoveredN) {
      this.hoveredN = nextHover;
      this.updateOrbitRingHighlights();
      this.emitState();
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const dom = this.stage.renderer.domElement;

    if (this.draggingElectron) {
      const target = this.dragTargetN;
      this.draggingElectron = false;
      this.dragTargetN = null;
      this.cameraRig.setEnabled(true);
      dom.style.cursor = 'default';

      if (target !== null && target !== this.currentN) {
        this.jumpToLevel(target);
      } else {
        this.currentVisualRadius = VISUAL_ORBIT_RADII[this.currentN];
        this.updateOrbitRingHighlights();
        this.emitState();
      }
      this.pointerDownOnCanvas = false;
      return;
    }

    if (this.pointerDownOnCanvas) {
      const dist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (dist < 8) {
        this.updatePointerNDC(e);
        this.raycaster.setFromCamera(this.pointer, this.stage.camera);
        const ringHits = this.raycaster.intersectObjects(this.orbitHitMeshes, false);
        if (ringHits.length > 0) {
          const clickedN = ringHits[0].object.userData.levelN as EnergyLevelN;
          this.jumpToLevel(clickedN);
        }
      }
    }

    this.pointerDownOnCanvas = false;
  };

  private onResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  // ===================== Frame Update =====================

  private updateActiveAnimation(dt: number): void {
    const anim = this.activeAnim;
    if (!anim) {
      this.photonGroup.visible = false;
      this.projectileGroup.visible = false;
      return;
    }

    anim.t += dt;
    const t = anim.t;
    const dur = anim.duration;

    // Color & wave styling for photon
    this.photonWaveMat.color.set(anim.colorHex);
    this.photonWaveMat.emissive.set(anim.colorHex);
    this.photonHeadMat.color.set(anim.colorHex);
    this.photonHeadMat.emissive.set(anim.colorHex);

    const pulseOpacity = anim.isIR
      ? 0.55 + 0.4 * Math.abs(Math.sin(t * 22))
      : anim.isUV
        ? 0.72 + 0.25 * Math.sin(t * 18)
        : 0.96;

    if (anim.kind === 'emission') {
      // Smoothly shrink electron orbit from fromRadius -> toRadius
      const jumpFrac = THREE.MathUtils.clamp(t / 0.42, 0, 1);
      const ease = 1 - Math.pow(1 - jumpFrac, 3);
      this.currentVisualRadius = THREE.MathUtils.lerp(anim.fromRadius, anim.toRadius, ease);

      // Photon flies radially outward from jump position
      const flyFrac = THREE.MathUtils.clamp(t / dur, 0, 1);
      const rPhoton = THREE.MathUtils.lerp(anim.fromRadius + 0.3, 6.8, flyFrac);
      const cos = Math.cos(anim.dirAngle);
      const sin = Math.sin(anim.dirAngle);
      this.photonGroup.position.set(rPhoton * cos, ORBIT_Y + 0.06, rPhoton * sin);
      this.photonGroup.rotation.set(0, -anim.dirAngle, 0);
      this.photonGroup.visible = true;
      this.projectileGroup.visible = false;

      const fade = flyFrac > 0.78 ? 1 - (flyFrac - 0.78) / 0.22 : 1;
      this.photonWaveMat.opacity = pulseOpacity * fade;
      this.photonHeadMat.opacity = fade;
    } else if (anim.kind === 'absorption' || anim.kind === 'ionization') {
      const impactTime = 0.55;
      const cos = Math.cos(this.orbitAngle);
      const sin = Math.sin(this.orbitAngle);

      if (t < impactTime) {
        // Incoming photon flies radially inward toward the electron
        const inFrac = t / impactTime;
        const rPhoton = THREE.MathUtils.lerp(6.5, anim.fromRadius + 0.35, inFrac);
        this.photonGroup.position.set(rPhoton * cos, ORBIT_Y + 0.06, rPhoton * sin);
        // Point inward (+PI)
        this.photonGroup.rotation.set(0, -(this.orbitAngle + Math.PI), 0);
        this.photonGroup.visible = true;
        this.photonWaveMat.opacity = pulseOpacity;
        this.photonHeadMat.opacity = 1;
      } else {
        this.photonGroup.visible = false;
        if (!anim.impactTriggered) {
          anim.impactTriggered = true;
          this.triggerFlash(this.electronGroup.position, anim.colorHex);
          if (anim.kind === 'ionization') {
            this.ionized = true;
          } else if (anim.toN !== 'inf') {
            this.currentN = anim.toN;
          }
          this.updateOrbitRingHighlights();
          this.emitState();
        }

        const postFrac = THREE.MathUtils.clamp((t - impactTime) / (dur - impactTime), 0, 1);
        const ease = 1 - Math.pow(1 - postFrac, 3);
        this.currentVisualRadius = THREE.MathUtils.lerp(anim.fromRadius, anim.toRadius, ease);
        if (anim.kind === 'ionization') {
          this.escapedRadius = this.currentVisualRadius;
        }
      }
      this.projectileGroup.visible = false;
    } else if (anim.kind === 'photon-reject') {
      // Photon flies straight across the atom and exits untouched
      const flyFrac = THREE.MathUtils.clamp(t / dur, 0, 1);
      const x = THREE.MathUtils.lerp(-6.4, 6.4, flyFrac);
      this.photonGroup.position.set(x, ORBIT_Y + 0.24, 0.35);
      this.photonGroup.rotation.set(0, 0, 0);
      this.photonGroup.visible = true;
      this.projectileGroup.visible = false;

      const fade =
        flyFrac < 0.12 ? flyFrac / 0.12 : flyFrac > 0.85 ? (1 - flyFrac) / 0.15 : 1;
      this.photonWaveMat.opacity = 0.82 * fade;
      this.photonHeadMat.opacity = 0.88 * fade;
    } else {
      // Electron collision modes: electron-excite | electron-ionize | electron-elastic
      this.photonGroup.visible = false;
      const impactTime = 0.52;
      const impactX = anim.fromRadius * Math.cos(this.orbitAngle);
      const impactZ = anim.fromRadius * Math.sin(this.orbitAngle);

      if (t < impactTime) {
        const inFrac = t / impactTime;
        const startX = impactX + Math.cos(anim.dirAngle) * 5.6;
        const startZ = impactZ + Math.sin(anim.dirAngle) * 5.6;
        const px = THREE.MathUtils.lerp(startX, impactX, inFrac);
        const pz = THREE.MathUtils.lerp(startZ, impactZ, inFrac);
        this.projectileGroup.position.set(px, ORBIT_Y, pz);
        this.projectileGroup.rotation.set(
          0,
          -Math.atan2(impactZ - startZ, impactX - startX),
          0
        );
        this.projectileGroup.visible = true;
      } else {
        if (!anim.impactTriggered) {
          anim.impactTriggered = true;
          this.triggerFlash(this.electronGroup.position, '#f59e0b');
          if (anim.kind === 'electron-ionize') {
            this.ionized = true;
          } else if (anim.kind === 'electron-excite' && anim.toN !== 'inf') {
            this.currentN = anim.toN;
          }
          this.updateOrbitRingHighlights();
          this.emitState();
        }

        const postT = t - impactTime;
        const postFrac = THREE.MathUtils.clamp(postT / (dur - impactTime), 0, 1);
        const ease = 1 - Math.pow(1 - postFrac, 3);

        if (anim.kind !== 'electron-elastic') {
          this.currentVisualRadius = THREE.MathUtils.lerp(anim.fromRadius, anim.toRadius, ease);
          if (anim.kind === 'electron-ionize') {
            this.escapedRadius = this.currentVisualRadius;
          }
        }

        // Deflected projectile electron flies away
        const travel = postT * 5.2 * anim.scatterSpeed;
        const dx = Math.cos(anim.scatterAngle);
        const dz = Math.sin(anim.scatterAngle);
        this.projectileGroup.position.set(
          impactX + dx * travel,
          ORBIT_Y,
          impactZ + dz * travel
        );
        this.projectileGroup.rotation.set(0, -anim.scatterAngle, 0);
        this.projectileGroup.visible = postFrac < 0.96;
      }
    }

    if (t >= dur) {
      if (anim.toN !== 'inf') {
        this.currentVisualRadius = VISUAL_ORBIT_RADII[anim.toN];
      }
      this.activeAnim = null;
      this.photonGroup.visible = false;
      this.projectileGroup.visible = false;
      this.emitState();
    }
  }

  private animate = (ts: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTs) / 1000));
    this.lastFrameTs = ts;
    this.elapsed += dt;

    // Gentle nucleus breathing glow
    const pulse = 1 + 0.06 * Math.sin(this.elapsed * 3.2);
    this.nucleusAura.scale.setScalar(pulse);
    this.nucleusRing.rotation.z = this.elapsed * 0.65;

    // Advance orbital angle (angular speed decreases monotonically with n)
    if (this.playing && !this.draggingElectron) {
      const omega = this.ionized ? 0.55 : LEVEL_TABLE[this.currentN].angularSpeed;
      this.orbitAngle += omega * dt;
    }

    // Update active jump / excitation animation
    this.updateActiveAnimation(dt);

    // Position electron
    const displayR = this.ionized ? this.escapedRadius : this.currentVisualRadius;
    this.electronGroup.position.set(
      displayR * Math.cos(this.orbitAngle),
      ORBIT_Y,
      displayR * Math.sin(this.orbitAngle)
    );
    this.electronGroup.visible = !this.ionized || this.activeAnim !== null;

    // Update orbital ribbon trail
    this.updateTrailGeometry();

    // Update expanding flash ring
    if (this.flashAge < 0.48) {
      this.flashAge += dt;
      const f = this.flashAge / 0.48;
      this.flashRing.position.copy(this.flashPos);
      this.flashRing.scale.setScalar(1 + f * 3.4);
      this.flashMat.opacity = Math.max(0, (1 - f) * 0.85);
      this.flashRing.visible = true;
    } else {
      this.flashRing.visible = false;
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    // Project 3D label anchors
    this.tmpVec1.set(0, ORBIT_Y + 0.52, 0);
    this.tmpVec2.copy(this.electronGroup.position).add(new THREE.Vector3(0, 0.42, 0));

    let photonTag: ProjectedPoint = { x: 0, y: 0, visible: false };
    if (this.activeAnim) {
      const sourceObj = this.photonGroup.visible
        ? this.photonGroup.position
        : this.projectileGroup.visible
          ? this.projectileGroup.position
          : this.electronGroup.position;
      this.tmpVec3.copy(sourceObj).add(new THREE.Vector3(0, 0.46, 0));
      photonTag = projectWorldToScreen(this.tmpVec3, this.stage.camera, this.container);
    }

    const electronTag = this.electronGroup.visible
      ? projectWorldToScreen(this.tmpVec2, this.stage.camera, this.container)
      : { x: 0, y: 0, visible: false };

    this.callbacks.onLabels({
      nucleusTag: projectWorldToScreen(this.tmpVec1, this.stage.camera, this.container),
      electronTag,
      photonTag,
    });
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.texs.forEach((t) => t.dispose());

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
