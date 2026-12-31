import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { solveCyclotron, solveMassSpectrometer } from './physics';
import {
  createBaseNameplateTexture,
  createCyclotronRulerTexture,
  createFluorescentScreenTexture,
  createPlaqueTexture,
} from './textures';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  CombinedTelemetry,
  CYCLOTRON_MAX_R_M,
  CYCLOTRON_MIN_R_M,
  CyclotronMassSpecConfig,
  MASS_SPEC_IONS,
  MASS_SPEC_SCREEN_MAX_CM,
  ProjectedLabels,
} from './types';

export interface SceneCallbacks {
  onTelemetry: (telemetry: CombinedTelemetry) => void;
  onLabels: (labels: ProjectedLabels) => void;
  onConfigChange: (patch: Partial<CyclotronMassSpecConfig>) => void;
}

const CYC_WORLD_PER_M = 10.0; // 0.20 m -> 2.0 world units
const CYC_GAP_HALF = 0.16;
const CYC_BEAM_Y = 1.08;
const CYC_HALF_TURN_SEC = 0.54;

const MS_SLIT_X = -2.35;
const MS_SLIT_Z = -0.92;
const MS_BEAM_Y = 1.15;
const MS_SCREEN_W = 5.0; // 25 cm -> 0.20 world units per cm
const MS_SCREEN_H = 0.92;
const MS_WORLD_PER_CM = MS_SCREEN_W / MASS_SPEC_SCREEN_MAX_CM;
const MS_PULSE_CYCLE_SEC = 3.2;

export class CyclotronMassSpecScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: CyclotronMassSpecConfig;
  private callbacks: SceneCallbacks;

  private rafId = 0;
  private lastTime = 0;
  private lastTelemetryPush = 0;
  private disposed = false;

  // Simulation clocks
  private cycSimTurns = 0;
  private cycPostExtractSec = 0;
  private msPulseTime = 0;

  // Scene groups
  private cyclotronGroup = new THREE.Group();
  private massSpecGroup = new THREE.Group();

  // Cyclotron dynamic objects
  private leftDeePivot = new THREE.Group();
  private rightDeePivot = new THREE.Group();
  private cycGapGlowMat!: THREE.MeshBasicMaterial;
  private cycEArrows: THREE.Group[] = [];
  private cycPreviewLine!: THREE.Line;
  private cycTrailLine!: THREE.Line;
  private cycParticleMesh!: THREE.Mesh;
  private cycParticleHalo!: THREE.Mesh;
  private cycExitChute = new THREE.Group();
  private cycRadiusHandle = new THREE.Group();
  private cycRadiusHandleHit!: THREE.Mesh;
  private cycRadiusHandleRingMat!: THREE.MeshBasicMaterial;

  // Mass spectrometer dynamic objects
  private msIonArcLines: THREE.Line[] = [];
  private msIonParticles: THREE.Mesh[] = [];
  private msIonHalos: THREE.Mesh[] = [];
  private msSpotMeshes: THREE.Mesh[] = [];
  private msSpotHalos: THREE.Mesh[] = [];
  private msStrayGroup = new THREE.Group();
  private msStrayFastParticle!: THREE.Mesh;
  private msStraySlowParticle!: THREE.Mesh;
  private msProbeGroup = new THREE.Group();
  private msProbeHit!: THREE.Mesh;
  private msProbeLineMat!: THREE.MeshBasicMaterial;

  // Pointer interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CYC_BEAM_Y);
  private dragMode: 'none' | 'cyc-radius' | 'ms-probe' = 'none';
  private pointerDownInCanvas = false;
  private pointerDownPos = { x: 0, y: 0 };

  // Cached textures for disposal
  private createdTextures: THREE.Texture[] = [];

  constructor(
    container: HTMLElement,
    initialConfig: CyclotronMassSpecConfig,
    callbacks: SceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 34,
      shadowExtent: 9.5,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      CAMERA_PRESETS,
      'overview',
      {
        minDistance: 4.5,
        maxDistance: 28,
        minHorizontalHalfSpan: 4.8,
      }
    );

    this.buildSharedBase();
    this.buildCyclotronApparatus();
    this.buildMassSpecApparatus();

    this.stage.scene.add(this.cyclotronGroup);
    this.stage.scene.add(this.massSpecGroup);

    this.syncModeVisibility();
    this.rebuildCyclotronGeometry();
    this.rebuildMassSpecGeometry();

    this.bindEvents();
    this.lastTime = performance.now();
    this.emitTelemetry(true);
    this.animate();
  }

  private get maxAnisotropy(): number {
    return Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());
  }

  private buildSharedBase(): void {
    const baseGroup = new THREE.Group();

    // Matte anodized optical bench
    const benchGeo = new THREE.BoxGeometry(8.8, 0.24, 5.6);
    const benchMat = new THREE.MeshStandardMaterial({
      color: '#1e2530',
      roughness: 0.62,
      metalness: 0.35,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(0, 0.12, 0);
    bench.receiveShadow = true;
    bench.castShadow = true;
    baseGroup.add(bench);

    // Subtle brushed aluminum trim frame
    const trimGeo = new THREE.BoxGeometry(8.92, 0.05, 5.72);
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.32,
      metalness: 0.78,
    });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.set(0, 0.035, 0);
    trim.receiveShadow = true;
    baseGroup.add(trim);

    // Base Nameplate (ONLY displays module title, exact 1:1 aspect ratio)
    const npW = 2.8;
    const npH = 0.34;
    const npTex = createBaseNameplateTexture(npW, npH, this.maxAnisotropy);
    this.createdTextures.push(npTex);

    const npMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: npTex,
        roughness: 0.42,
        metalness: 0.25,
      })
    );
    npMesh.position.set(0, 0.15, 2.815);
    npMesh.rotation.x = -0.18;
    baseGroup.add(npMesh);

    this.stage.scene.add(baseGroup);
  }

  private createHollowDeeGeometry(side: 'right' | 'left'): THREE.Group {
    const group = new THREE.Group();
    const outerR = 1.0;
    const innerR = 0.92;
    const wallH = 0.52;

    // Copper PBR material
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#d97745',
      roughness: 0.28,
      metalness: 0.84,
    });
    const copperInnerMat = new THREE.MeshStandardMaterial({
      color: '#b4532a',
      roughness: 0.42,
      metalness: 0.75,
    });

    // Build semicircular floor plate (radius = 1.0)
    const startAngle = side === 'right' ? -Math.PI / 2 : Math.PI / 2;
    const endAngle = side === 'right' ? Math.PI / 2 : (Math.PI * 3) / 2;

    const floorShape = new THREE.Shape();
    floorShape.absarc(0, 0, outerR, startAngle, endAngle, false);
    floorShape.closePath();

    const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
      depth: 0.08,
      bevelEnabled: false,
      curveSegments: 48,
    });
    floorGeo.rotateX(Math.PI / 2); // Lay flat in XZ plane
    const floorMesh = new THREE.Mesh(floorGeo, copperInnerMat);
    floorMesh.position.y = -wallH / 2 + 0.08;
    floorMesh.receiveShadow = true;
    floorMesh.castShadow = true;
    group.add(floorMesh);

    // Build curved outer rim wall (open top for clear spiral visibility)
    const wallShape = new THREE.Shape();
    wallShape.absarc(0, 0, outerR, startAngle, endAngle, false);
    wallShape.absarc(0, 0, innerR, endAngle, startAngle, true);
    wallShape.closePath();

    const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
      depth: wallH,
      bevelEnabled: false,
      curveSegments: 48,
    });
    wallGeo.rotateX(Math.PI / 2);
    const wallMesh = new THREE.Mesh(wallGeo, copperMat);
    wallMesh.position.y = wallH / 2;
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    group.add(wallMesh);

    // Subtle glass-like top cover ring so it reads as a vacuum D-box
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.14,
      roughness: 0.12,
      metalness: 0.05,
      depthWrite: false,
    });
    const lidGeo = new THREE.ShapeGeometry(floorShape, 48);
    lidGeo.rotateX(-Math.PI / 2);
    const lidMesh = new THREE.Mesh(lidGeo, glassMat);
    lidMesh.position.y = wallH / 2 - 0.01;
    group.add(lidMesh);

    return group;
  }

  private createArrowMesh(
    length: number,
    colorHex: string,
    radius = 0.024
  ): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.2,
    });

    const headLen = Math.min(0.18, length * 0.36);
    const shaftLen = Math.max(0.05, length - headLen);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, shaftLen, 12),
      mat
    );
    shaft.position.y = shaftLen / 2;
    g.add(shaft);

    const head = new THREE.Mesh(
      new THREE.ConeGeometry(radius * 2.5, headLen, 14),
      mat
    );
    head.position.y = shaftLen + headLen / 2;
    g.add(head);

    return g;
  }

  private buildCyclotronApparatus(): void {
    // Support pedestals for the two D-boxes
    const pedMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.5,
      metalness: 0.6,
    });
    for (const sx of [-1.05, 1.05]) {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.56, 20), pedMat);
      ped.position.set(sx, 0.52, 0);
      ped.castShadow = true;
      ped.receiveShadow = true;
      this.cyclotronGroup.add(ped);
    }

    // D-box assemblies (unit radius, scaled dynamically by cyclotronRM)
    this.leftDeePivot.position.set(-CYC_GAP_HALF, CYC_BEAM_Y, 0);
    this.leftDeePivot.add(this.createHollowDeeGeometry('left'));
    this.cyclotronGroup.add(this.leftDeePivot);

    this.rightDeePivot.position.set(CYC_GAP_HALF, CYC_BEAM_Y, 0);
    this.rightDeePivot.add(this.createHollowDeeGeometry('right'));
    this.cyclotronGroup.add(this.rightDeePivot);

    // D1 and D2 small plaques on bench
    const plaqueW = 0.52;
    const plaqueH = 0.28;
    const d1Tex = createPlaqueTexture('D₁', '#f59e0b', plaqueW, plaqueH, this.maxAnisotropy);
    const d2Tex = createPlaqueTexture('D₂', '#f59e0b', plaqueW, plaqueH, this.maxAnisotropy);
    this.createdTextures.push(d1Tex, d2Tex);

    const d1Plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({ map: d1Tex, roughness: 0.4 })
    );
    d1Plaque.rotation.x = -Math.PI / 2;
    d1Plaque.position.set(-1.7, 0.255, 2.25);
    this.cyclotronGroup.add(d1Plaque);

    const d2Plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({ map: d2Tex, roughness: 0.4 })
    );
    d2Plaque.rotation.x = -Math.PI / 2;
    d2Plaque.position.set(1.7, 0.255, 2.25);
    this.cyclotronGroup.add(d2Plaque);

    // Central AC electric field glow curtain in the gap
    this.cycGapGlowMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const gapCurtain = new THREE.Mesh(
      new THREE.PlaneGeometry(CYC_GAP_HALF * 1.9, 4.2),
      this.cycGapGlowMat
    );
    gapCurtain.rotation.x = -Math.PI / 2;
    gapCurtain.position.set(0, CYC_BEAM_Y - 0.14, 0);
    this.cyclotronGroup.add(gapCurtain);

    // Alternating E-field arrows across the gap
    for (const zPos of [-1.2, -0.6, 0, 0.6, 1.2]) {
      const arrow = this.createArrowMesh(0.28, '#f59e0b', 0.018);
      arrow.position.set(0, CYC_BEAM_Y + 0.02, zPos);
      arrow.rotation.z = -Math.PI / 2; // Point +X initially
      this.cycEArrows.push(arrow);
      this.cyclotronGroup.add(arrow);
    }

    // Vertical downward magnetic field arrows (B pointing -Y)
    const bPositions: [number, number][] = [
      [-1.3, -1.1],
      [-1.3, 1.1],
      [1.3, -1.1],
      [1.3, 1.1],
      [-2.1, 0],
      [2.1, 0],
    ];
    for (const [bx, bz] of bPositions) {
      const bArrow = this.createArrowMesh(0.85, '#10b981', 0.02);
      bArrow.position.set(bx, CYC_BEAM_Y + 1.15, bz);
      bArrow.rotation.x = Math.PI; // Point straight down (-Y)
      this.cyclotronGroup.add(bArrow);
    }

    // Central Ion Source emitter node
    const sourceNode = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 0.2, 18),
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#38bdf8',
        emissiveIntensity: 0.4,
        roughness: 0.25,
        metalness: 0.6,
      })
    );
    sourceNode.position.set(0, CYC_BEAM_Y - 0.12, 0);
    this.cyclotronGroup.add(sourceNode);

    // Extraction deflector window chute
    const chuteMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.35,
      metalness: 0.8,
    });
    const chuteLeft = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 0.04), chuteMat);
    chuteLeft.position.set(0.28, 0, -0.14);
    const chuteRight = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 0.04), chuteMat);
    chuteRight.position.set(0.28, 0, 0.14);
    this.cycExitChute.add(chuteLeft, chuteRight);
    this.cyclotronGroup.add(this.cycExitChute);

    // Spiral preview line & live traced trail line
    const previewMat = new THREE.LineBasicMaterial({
      color: '#94a3b8',
      transparent: true,
      opacity: 0.35,
    });
    this.cycPreviewLine = new THREE.Line(new THREE.BufferGeometry(), previewMat);
    this.cyclotronGroup.add(this.cycPreviewLine);

    const trailMat = new THREE.LineBasicMaterial({
      color: '#f43f5e',
      transparent: true,
      opacity: 0.95,
    });
    this.cycTrailLine = new THREE.Line(new THREE.BufferGeometry(), trailMat);
    this.cyclotronGroup.add(this.cycTrailLine);

    // Glowing accelerated particle + halo
    this.cycParticleMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 20, 20),
      new THREE.MeshStandardMaterial({
        color: '#f43f5e',
        emissive: '#f43f5e',
        emissiveIntensity: 0.9,
        roughness: 0.15,
      })
    );
    this.cyclotronGroup.add(this.cycParticleMesh);

    this.cycParticleHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.17, 24),
      new THREE.MeshBasicMaterial({
        color: '#fda4af',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    this.cycParticleHalo.rotation.x = -Math.PI / 2;
    this.cyclotronGroup.add(this.cycParticleHalo);

    // Radius ruler strip on bench (exact 1:1 aspect ratio)
    const rulerW = 2.6;
    const rulerH = 0.34;
    const rulerTex = createCyclotronRulerTexture(rulerW, rulerH, 26, this.maxAnisotropy);
    this.createdTextures.push(rulerTex);
    const rulerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(rulerW, rulerH),
      new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.45 })
    );
    rulerMesh.rotation.x = -Math.PI / 2;
    rulerMesh.position.set(CYC_GAP_HALF + rulerW / 2, 0.255, 0);
    this.cyclotronGroup.add(rulerMesh);

    // Interactive 3D Radius Caliper Handle (draggable along +X)
    const handlePost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.055, 0.92, 16),
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        roughness: 0.28,
        metalness: 0.65,
      })
    );
    handlePost.position.y = 0.72;
    handlePost.castShadow = true;
    this.cycRadiusHandle.add(handlePost);

    const handleKnob = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 20, 20),
      new THREE.MeshStandardMaterial({
        color: '#34d399',
        emissive: '#059669',
        emissiveIntensity: 0.35,
        roughness: 0.2,
        metalness: 0.5,
      })
    );
    handleKnob.position.y = CYC_BEAM_Y + 0.32;
    handleKnob.castShadow = true;
    this.cycRadiusHandle.add(handleKnob);

    this.cycRadiusHandleRingMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const handleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.21, 24),
      this.cycRadiusHandleRingMat
    );
    handleRing.rotation.x = -Math.PI / 2;
    handleRing.position.y = CYC_BEAM_Y + 0.32;
    this.cycRadiusHandle.add(handleRing);

    // Generous invisible hit volume for effortless mouse/touch dragging
    this.cycRadiusHandleHit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 1.35, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.cycRadiusHandleHit.position.y = 0.9;
    this.cycRadiusHandle.add(this.cycRadiusHandleHit);

    this.cyclotronGroup.add(this.cycRadiusHandle);
  }

  private buildMassSpecApparatus(): void {
    // 1. Ion Source Box (back-left)
    const sourceHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.68, 0.55),
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.42,
        metalness: 0.68,
      })
    );
    sourceHousing.position.set(MS_SLIT_X, MS_BEAM_Y, -2.42);
    sourceHousing.castShadow = true;
    this.massSpecGroup.add(sourceHousing);

    const emitterGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.06, 16),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    emitterGlow.rotation.x = Math.PI / 2;
    emitterGlow.position.set(MS_SLIT_X, MS_BEAM_Y, -2.14);
    this.massSpecGroup.add(emitterGlow);

    // Support pillars under selector and screen
    const standMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.45,
      metalness: 0.72,
    });
    for (const [px, pz] of [
      [MS_SLIT_X, -2.42],
      [MS_SLIT_X - 0.5, -1.52],
      [MS_SLIT_X + 0.5, -1.52],
      [MS_SLIT_X + 0.15, MS_SLIT_Z - 0.08],
      [MS_SLIT_X + MS_SCREEN_W - 0.15, MS_SLIT_Z - 0.08],
    ]) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.78, 12), standMat);
      stand.position.set(px, 0.62, pz);
      stand.castShadow = true;
      this.massSpecGroup.add(stand);
    }

    // 2. Velocity Selector Parallel Plates (vertical along Z, separated along X)
    // Right plate (+, rose), Left plate (-, blue) -> E points -X, balancing F_B (+X)
    const plateGeo = new THREE.BoxGeometry(0.06, 0.72, 1.05);
    const posPlate = new THREE.Mesh(
      plateGeo,
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        roughness: 0.35,
        metalness: 0.55,
      })
    );
    posPlate.position.set(MS_SLIT_X + 0.48, MS_BEAM_Y, -1.52);
    posPlate.castShadow = true;
    this.massSpecGroup.add(posPlate);

    const negPlate = new THREE.Mesh(
      plateGeo,
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        roughness: 0.35,
        metalness: 0.55,
      })
    );
    negPlate.position.set(MS_SLIT_X - 0.48, MS_BEAM_Y, -1.52);
    negPlate.castShadow = true;
    this.massSpecGroup.add(negPlate);

    // E-field arrows inside selector (pointing -X)
    for (const zOff of [-1.8, -1.52, -1.24]) {
      const eArrow = this.createArrowMesh(0.62, '#f59e0b', 0.014);
      eArrow.position.set(MS_SLIT_X + 0.31, MS_BEAM_Y + 0.22, zOff);
      eArrow.rotation.z = Math.PI / 2; // Point -X
      this.massSpecGroup.add(eArrow);
    }

    // B1 downward magnetic field arrows inside selector
    for (const zOff of [-1.72, -1.32]) {
      const b1Arrow = this.createArrowMesh(0.55, '#10b981', 0.015);
      b1Arrow.position.set(MS_SLIT_X, MS_BEAM_Y + 0.65, zOff);
      b1Arrow.rotation.x = Math.PI;
      this.massSpecGroup.add(b1Arrow);
    }

    // Straight reference beam line through selector
    const straightGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(MS_SLIT_X, MS_BEAM_Y, -2.14),
      new THREE.Vector3(MS_SLIT_X, MS_BEAM_Y, MS_SLIT_Z),
    ]);
    const straightLine = new THREE.Line(
      straightGeo,
      new THREE.LineBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.85 })
    );
    this.massSpecGroup.add(straightLine);

    // Collimator slit S2 baffle wall
    const baffleMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.38,
      metalness: 0.72,
    });
    const leftBaffle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.86, 0.08), baffleMat);
    leftBaffle.position.set(MS_SLIT_X - 0.3, MS_BEAM_Y, MS_SLIT_Z);
    const rightBaffle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.86, 0.08), baffleMat);
    rightBaffle.position.set(MS_SLIT_X + 0.21, MS_BEAM_Y, MS_SLIT_Z);
    this.massSpecGroup.add(leftBaffle, rightBaffle);

    // 3. Fluorescent Detector Screen (facing +Z toward camera, 0 to 25 cm)
    const screenBacking = new THREE.Mesh(
      new THREE.BoxGeometry(MS_SCREEN_W + 0.14, MS_SCREEN_H + 0.12, 0.09),
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.45,
        metalness: 0.6,
      })
    );
    screenBacking.position.set(
      MS_SLIT_X + MS_SCREEN_W / 2,
      MS_BEAM_Y,
      MS_SLIT_Z - 0.06
    );
    screenBacking.castShadow = true;
    this.massSpecGroup.add(screenBacking);

    const screenTex = createFluorescentScreenTexture(
      MS_SCREEN_W,
      MS_SCREEN_H,
      MASS_SPEC_SCREEN_MAX_CM,
      this.maxAnisotropy
    );
    this.createdTextures.push(screenTex);

    const screenFace = new THREE.Mesh(
      new THREE.PlaneGeometry(MS_SCREEN_W, MS_SCREEN_H),
      new THREE.MeshStandardMaterial({
        map: screenTex,
        roughness: 0.32,
        metalness: 0.1,
      })
    );
    screenFace.position.set(
      MS_SLIT_X + MS_SCREEN_W / 2,
      MS_BEAM_Y,
      MS_SLIT_Z - 0.01
    );
    this.massSpecGroup.add(screenFace);

    // 4. Uniform Deflection Magnetic Field B2 Region Indicator
    const chamberPad = new THREE.Mesh(
      new THREE.PlaneGeometry(MS_SCREEN_W + 0.3, 2.75),
      new THREE.MeshStandardMaterial({
        color: '#064e3b',
        transparent: true,
        opacity: 0.12,
        roughness: 0.8,
      })
    );
    chamberPad.rotation.x = -Math.PI / 2;
    chamberPad.position.set(MS_SLIT_X + MS_SCREEN_W / 2 + 0.1, 0.255, MS_SLIT_Z + 1.42);
    this.massSpecGroup.add(chamberPad);

    for (const bx of [-1.2, 0.2, 1.6]) {
      for (const bz of [0.15, 1.25]) {
        const b2Arrow = this.createArrowMesh(0.75, '#10b981', 0.018);
        b2Arrow.position.set(bx, MS_BEAM_Y + 0.95, bz);
        b2Arrow.rotation.x = Math.PI; // Downward (-Y)
        this.massSpecGroup.add(b2Arrow);
      }
    }

    // 5. Three Isotope Trajectories, Particles, and Glowing Phosphor Spots
    for (const ion of MASS_SPEC_IONS) {
      const arcLine = new THREE.Line(
        new THREE.BufferGeometry(),
        new THREE.LineBasicMaterial({
          color: ion.colorHex,
          transparent: true,
          opacity: 0.85,
        })
      );
      this.msIonArcLines.push(arcLine);
      this.massSpecGroup.add(arcLine);

      const particle = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 16, 16),
        new THREE.MeshStandardMaterial({
          color: ion.colorHex,
          emissive: ion.colorHex,
          emissiveIntensity: 0.95,
          roughness: 0.15,
        })
      );
      this.msIonParticles.push(particle);
      this.massSpecGroup.add(particle);

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.09, 0.135, 20),
        new THREE.MeshBasicMaterial({
          color: ion.colorHex,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
        })
      );
      halo.rotation.x = -Math.PI / 2;
      this.msIonHalos.push(halo);
      this.massSpecGroup.add(halo);

      // Phosphor impact spot on the fluorescent screen face
      const spot = new THREE.Mesh(
        new THREE.CircleGeometry(0.068, 20),
        new THREE.MeshBasicMaterial({ color: '#ffffff' })
      );
      this.msSpotMeshes.push(spot);
      this.massSpecGroup.add(spot);

      const spotHalo = new THREE.Mesh(
        new THREE.RingGeometry(0.07, 0.155, 24),
        new THREE.MeshBasicMaterial({
          color: ion.colorHex,
          transparent: true,
          opacity: 0.82,
          side: THREE.DoubleSide,
        })
      );
      this.msSpotHalos.push(spotHalo);
      this.massSpecGroup.add(spotHalo);
    }

    // 6. Stray-speed particles in velocity selector (v > v0 and v < v0)
    const buildStrayCurve = (dirSign: number) => {
      const pts: THREE.Vector3[] = [];
      const steps = 20;
      for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        const z = -2.02 + s * 1.06;
        const x = MS_SLIT_X + dirSign * 0.34 * s * s;
        pts.push(new THREE.Vector3(x, MS_BEAM_Y, z));
      }
      return new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({
          color: '#94a3b8',
          transparent: true,
          opacity: 0.45,
        })
      );
    };
    this.msStrayGroup.add(buildStrayCurve(1), buildStrayCurve(-1));

    const strayMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      emissive: '#94a3b8',
      emissiveIntensity: 0.4,
    });
    this.msStrayFastParticle = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), strayMat);
    this.msStraySlowParticle = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), strayMat);
    this.msStrayGroup.add(this.msStrayFastParticle, this.msStraySlowParticle);
    this.massSpecGroup.add(this.msStrayGroup);

    // 7. Interactive 3D Fluorescent Screen Measurement Probe Cursor
    const probeTab = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.16, 0.16),
      new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        emissive: '#0284c7',
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.55,
      })
    );
    probeTab.position.set(0, MS_BEAM_Y + MS_SCREEN_H / 2 + 0.1, MS_SLIT_Z);
    probeTab.castShadow = true;
    this.msProbeGroup.add(probeTab);

    this.msProbeLineMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.9,
    });
    const probeHairline = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, MS_SCREEN_H + 0.06, 0.02),
      this.msProbeLineMat
    );
    probeHairline.position.set(0, MS_BEAM_Y, MS_SLIT_Z + 0.018);
    this.msProbeGroup.add(probeHairline);

    this.msProbeHit = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, MS_SCREEN_H + 0.4, 0.36),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.msProbeHit.position.set(0, MS_BEAM_Y + 0.05, MS_SLIT_Z + 0.05);
    this.msProbeGroup.add(this.msProbeHit);

    this.massSpecGroup.add(this.msProbeGroup);
  }

  private syncModeVisibility(): void {
    this.cyclotronGroup.visible = this.config.mode === 'cyclotron';
    this.massSpecGroup.visible = this.config.mode === 'mass-spec';
  }

  private getCyclotronPointAtTurn(
    turnProgress: number,
    steps: ReturnType<typeof solveCyclotron>['steps']
  ): THREE.Vector3 {
    if (steps.length === 0) {
      return new THREE.Vector3(0, CYC_BEAM_Y, 0);
    }

    const total = steps.length;
    if (turnProgress >= total) {
      // Tangential extraction beyond last semicircle
      const last = steps[total - 1];
      const exitX = last.side === 'right' ? CYC_GAP_HALF : -CYC_GAP_HALF;
      const exitZ = last.endZM * CYC_WORLD_PER_M;
      const dirX = last.side === 'right' ? -1 : 1;
      const extraDist = (turnProgress - total) * 2.4;
      return new THREE.Vector3(exitX + dirX * extraDist, CYC_BEAM_Y, exitZ);
    }

    const clamped = Math.max(0, turnProgress);
    const idx = Math.min(total - 1, Math.floor(clamped));
    const frac = clamped - idx;
    const step = steps[idx];
    const rW = step.radiusM * CYC_WORLD_PER_M;
    const cZ = step.centerZM * CYC_WORLD_PER_M;

    // First 10% of each half-turn is crossing the electric gap; remaining 90% is semicircle inside D-box
    const gapFrac = 0.1;
    if (frac < gapFrac) {
      const u = frac / gapFrac;
      const startX = step.side === 'right' ? -CYC_GAP_HALF : CYC_GAP_HALF;
      const endX = step.side === 'right' ? CYC_GAP_HALF : -CYC_GAP_HALF;
      const x = THREE.MathUtils.lerp(startX, endX, u);
      const z = step.startZM * CYC_WORLD_PER_M;
      return new THREE.Vector3(x, CYC_BEAM_Y, z);
    }

    const arcFrac = (frac - gapFrac) / (1 - gapFrac);
    const phi = arcFrac * Math.PI;
    if (step.side === 'right') {
      const x = CYC_GAP_HALF + rW * Math.sin(phi);
      const z = cZ + rW * Math.cos(phi);
      return new THREE.Vector3(x, CYC_BEAM_Y, z);
    } else {
      const x = -CYC_GAP_HALF - rW * Math.sin(phi);
      const z = cZ - rW * Math.cos(phi);
      return new THREE.Vector3(x, CYC_BEAM_Y, z);
    }
  }

  private rebuildCyclotronGeometry(): void {
    const rWorld = this.config.cyclotronRM * CYC_WORLD_PER_M;
    this.leftDeePivot.scale.set(rWorld, 1, rWorld);
    this.rightDeePivot.scale.set(rWorld, 1, rWorld);
    this.cycRadiusHandle.position.set(CYC_GAP_HALF + rWorld, 0, 0);

    const tel = solveCyclotron(this.config, this.cycSimTurns);
    const pColor = new THREE.Color(tel.particle.colorHex);
    (this.cycParticleMesh.material as THREE.MeshStandardMaterial).color.copy(pColor);
    (this.cycParticleMesh.material as THREE.MeshStandardMaterial).emissive.copy(pColor);
    (this.cycTrailLine.material as THREE.LineBasicMaterial).color.copy(pColor);

    // Position extraction chute at the exit of the final semicircle
    const lastStep = tel.steps[tel.steps.length - 1];
    if (lastStep) {
      const exitX = lastStep.side === 'right' ? CYC_GAP_HALF : -CYC_GAP_HALF;
      const exitZ = lastStep.endZM * CYC_WORLD_PER_M;
      this.cycExitChute.position.set(exitX, CYC_BEAM_Y, exitZ);
      this.cycExitChute.rotation.y = lastStep.side === 'right' ? Math.PI : 0;
    }

    // Build full faint preview spiral
    const pts: THREE.Vector3[] = [];
    const totalSamples = Math.max(40, tel.steps.length * 28);
    for (let i = 0; i <= totalSamples; i++) {
      const t = (i / totalSamples) * tel.steps.length;
      pts.push(this.getCyclotronPointAtTurn(t, tel.steps));
    }
    this.cycPreviewLine.geometry.dispose();
    this.cycPreviewLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);

    this.updateCyclotronAnimationVisuals(tel);
  }

  private updateCyclotronAnimationVisuals(
    tel: ReturnType<typeof solveCyclotron>
  ): void {
    const pos = this.getCyclotronPointAtTurn(
      this.cycSimTurns + this.cycPostExtractSec * 1.4,
      tel.steps
    );
    this.cycParticleMesh.position.copy(pos);
    this.cycParticleHalo.position.set(pos.x, CYC_BEAM_Y - 0.01, pos.z);

    // Update live traced trail up to current position
    const currentTurn = Math.min(tel.steps.length, this.cycSimTurns);
    const trailSamples = Math.max(2, Math.ceil(currentTurn * 24));
    const trailPts: THREE.Vector3[] = [];
    for (let i = 0; i <= trailSamples; i++) {
      const t = (i / trailSamples) * currentTurn;
      trailPts.push(this.getCyclotronPointAtTurn(t, tel.steps));
    }
    if (this.cycPostExtractSec > 0) {
      trailPts.push(pos.clone());
    }
    this.cycTrailLine.geometry.dispose();
    this.cycTrailLine.geometry = new THREE.BufferGeometry().setFromPoints(trailPts);

    // Flip electric field arrows and glow color in sync with half-turn polarity
    const isRight = tel.electricDir === 1;
    const eColor = isRight ? '#f59e0b' : '#38bdf8';
    this.cycGapGlowMat.color.set(eColor);
    for (const arrow of this.cycEArrows) {
      arrow.rotation.z = isRight ? -Math.PI / 2 : Math.PI / 2;
      arrow.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
          mat.color.set(eColor);
          mat.emissive.set(eColor);
        }
      });
    }
  }

  private rebuildMassSpecGeometry(): void {
    const tel = solveMassSpectrometer(this.config);
    this.msStrayGroup.visible = this.config.showStrayBeams;

    // Position interactive probe cursor
    const probeX = MS_SLIT_X + this.config.probePosCm * MS_WORLD_PER_CM;
    this.msProbeGroup.position.set(probeX, 0, 0);
    this.msProbeLineMat.color.set(tel.matchedIonSymbol ? '#34d399' : '#38bdf8');

    tel.ions.forEach((res, idx) => {
      const rW = res.radiusCm * MS_WORLD_PER_CM;
      const pts: THREE.Vector3[] = [];
      const segments = 56;
      // Clip arc cleanly if diameter exceeds screen width
      const maxAngle = res.inRange ? Math.PI : Math.PI * 0.72;
      for (let i = 0; i <= segments; i++) {
        const theta = (i / segments) * maxAngle;
        const x = MS_SLIT_X + rW * (1 - Math.cos(theta));
        const z = MS_SLIT_Z + rW * Math.sin(theta);
        pts.push(new THREE.Vector3(x, MS_BEAM_Y, z));
      }
      this.msIonArcLines[idx].geometry.dispose();
      this.msIonArcLines[idx].geometry = new THREE.BufferGeometry().setFromPoints(pts);

      // Impact spot on screen face
      const spotX = MS_SLIT_X + res.diameterCm * MS_WORLD_PER_CM;
      this.msSpotMeshes[idx].visible = res.inRange;
      this.msSpotHalos[idx].visible = res.inRange;
      if (res.inRange) {
        this.msSpotMeshes[idx].position.set(spotX, MS_BEAM_Y, MS_SLIT_Z + 0.015);
        this.msSpotHalos[idx].position.set(spotX, MS_BEAM_Y, MS_SLIT_Z + 0.014);
      }
    });

    this.updateMassSpecAnimationVisuals(tel);
  }

  private updateMassSpecAnimationVisuals(
    tel: ReturnType<typeof solveMassSpectrometer>
  ): void {
    const cycleFrac = (this.msPulseTime % MS_PULSE_CYCLE_SEC) / MS_PULSE_CYCLE_SEC;
    const selectorFrac = 0.28; // First 28% of cycle travels through velocity selector

    // Stray-speed particles deflect and stop at collimator baffle
    if (this.config.showStrayBeams) {
      const s = Math.min(1, cycleFrac / selectorFrac);
      const strayVisible = cycleFrac < selectorFrac + 0.08;
      this.msStrayFastParticle.visible = strayVisible;
      this.msStraySlowParticle.visible = strayVisible;
      const z = -2.02 + s * 1.06;
      this.msStrayFastParticle.position.set(MS_SLIT_X + 0.34 * s * s, MS_BEAM_Y, z);
      this.msStraySlowParticle.position.set(MS_SLIT_X - 0.34 * s * s, MS_BEAM_Y, z);
    }

    tel.ions.forEach((res, idx) => {
      const pMesh = this.msIonParticles[idx];
      const halo = this.msIonHalos[idx];

      if (cycleFrac < selectorFrac) {
        const u = cycleFrac / selectorFrac;
        const z = THREE.MathUtils.lerp(-2.14, MS_SLIT_Z, u);
        pMesh.position.set(MS_SLIT_X, MS_BEAM_Y, z);
        halo.position.set(MS_SLIT_X, MS_BEAM_Y - 0.01, z);
        pMesh.visible = true;
        halo.visible = true;
      } else {
        // Semicircular deflection: lighter ions (smaller r) finish faster since same v0!
        // Time proportional to r (i.e. m/q)
        const baseFlight = 0.14 * res.specificChargeRatio;
        const flightProgress = (cycleFrac - selectorFrac) / baseFlight;
        if (flightProgress <= 1.0) {
          const maxAngle = res.inRange ? Math.PI : Math.PI * 0.72;
          const theta = flightProgress * maxAngle;
          const rW = res.radiusCm * MS_WORLD_PER_CM;
          const x = MS_SLIT_X + rW * (1 - Math.cos(theta));
          const z = MS_SLIT_Z + rW * Math.sin(theta);
          pMesh.position.set(x, MS_BEAM_Y, z);
          halo.position.set(x, MS_BEAM_Y - 0.01, z);
          pMesh.visible = true;
          halo.visible = true;
        } else {
          // Pulse hit the screen -> flash spot halo slightly
          pMesh.visible = false;
          halo.visible = false;
        }
      }

      // Subtle breathing glow on phosphor spot
      if (res.inRange) {
        const pulse = 1 + 0.14 * Math.sin(this.msPulseTime * 4 + idx * 1.5);
        this.msSpotHalos[idx].scale.setScalar(pulse);
      }
    });
  }

  public updateConfig(next: CyclotronMassSpecConfig): void {
    const modeChanged = next.mode !== this.config.mode;
    const cycParamsChanged =
      next.particleId !== this.config.particleId ||
      next.cyclotronB !== this.config.cyclotronB ||
      next.cyclotronUKv !== this.config.cyclotronUKv ||
      next.cyclotronRM !== this.config.cyclotronRM;

    this.config = { ...next };

    if (modeChanged) {
      this.syncModeVisibility();
    }
    if (cycParamsChanged) {
      const tel = solveCyclotron(this.config, this.cycSimTurns);
      if (this.cycSimTurns > tel.steps.length) {
        this.cycSimTurns = 0;
        this.cycPostExtractSec = 0;
      }
    }

    this.rebuildCyclotronGeometry();
    this.rebuildMassSpecGeometry();
    this.emitTelemetry(true);
  }

  public launchNewPulse(): void {
    if (this.config.mode === 'cyclotron') {
      this.cycSimTurns = 0;
      this.cycPostExtractSec = 0;
    } else {
      this.msPulseTime = 0;
    }
    this.emitTelemetry(true);
  }

  public setCameraPreset(presetId: CameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private emitTelemetry(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryPush < 60) return;
    this.lastTelemetryPush = now;

    this.callbacks.onTelemetry({
      cyclotron: solveCyclotron(this.config, this.cycSimTurns),
      massSpec: solveMassSpectrometer(this.config),
    });
  }

  private emitProjectedLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const hidden = { x: 0, y: 0, visible: false };

    if (this.config.mode === 'cyclotron') {
      const rW = this.config.cyclotronRM * CYC_WORLD_PER_M;
      const cycTel = solveCyclotron(this.config, this.cycSimTurns);
      const last = cycTel.steps[cycTel.steps.length - 1];
      const exitX = last ? (last.side === 'right' ? CYC_GAP_HALF - 0.65 : -CYC_GAP_HALF + 0.65) : 0;
      const exitZ = last ? last.endZM * CYC_WORLD_PER_M : -rW;

      this.callbacks.onLabels({
        mode: 'cyclotron',
        cycFieldB: projectWorldToScreen(new THREE.Vector3(-1.35, CYC_BEAM_Y + 1.38, -1.1), cam, el),
        cycFieldE: projectWorldToScreen(new THREE.Vector3(0, CYC_BEAM_Y + 0.42, 0.95), cam, el),
        cycRadius: projectWorldToScreen(new THREE.Vector3(CYC_GAP_HALF + rW, CYC_BEAM_Y + 0.72, 0), cam, el),
        cycExit: projectWorldToScreen(new THREE.Vector3(exitX, CYC_BEAM_Y + 0.35, exitZ), cam, el),
        msSelector: hidden,
        msFieldB2: hidden,
        msProbe: hidden,
        msSpot0: hidden,
        msSpot1: hidden,
        msSpot2: hidden,
      });
    } else {
      const msTel = solveMassSpectrometer(this.config);
      const probeX = MS_SLIT_X + this.config.probePosCm * MS_WORLD_PER_CM;
      const spotPt = (idx: number) => {
        const res = msTel.ions[idx];
        if (!res || !res.inRange) return hidden;
        const sx = MS_SLIT_X + res.diameterCm * MS_WORLD_PER_CM;
        return projectWorldToScreen(new THREE.Vector3(sx, MS_BEAM_Y - 0.56, MS_SLIT_Z + 0.16), cam, el);
      };

      this.callbacks.onLabels({
        mode: 'mass-spec',
        cycFieldB: hidden,
        cycFieldE: hidden,
        cycRadius: hidden,
        cycExit: hidden,
        msSelector: projectWorldToScreen(new THREE.Vector3(MS_SLIT_X, MS_BEAM_Y + 0.85, -1.52), cam, el),
        msFieldB2: projectWorldToScreen(new THREE.Vector3(1.4, MS_BEAM_Y + 1.15, 0.85), cam, el),
        msProbe: projectWorldToScreen(new THREE.Vector3(probeX, MS_BEAM_Y + MS_SCREEN_H / 2 + 0.46, MS_SLIT_Z), cam, el),
        msSpot0: spotPt(0),
        msSpot1: spotPt(1),
        msSpot2: spotPt(2),
      });
    }
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.config.isPlaying) {
      if (this.config.mode === 'cyclotron') {
        const tel = solveCyclotron(this.config, this.cycSimTurns);
        if (this.cycSimTurns < tel.steps.length) {
          this.cycSimTurns += (dt * this.config.speedScale) / CYC_HALF_TURN_SEC;
          if (this.cycSimTurns >= tel.steps.length) {
            this.cycSimTurns = tel.steps.length;
          }
        } else {
          this.cycPostExtractSec += dt * this.config.speedScale;
          if (this.cycPostExtractSec > 0.95) {
            this.cycSimTurns = 0;
            this.cycPostExtractSec = 0;
          }
        }
        this.updateCyclotronAnimationVisuals(solveCyclotron(this.config, this.cycSimTurns));
        this.emitTelemetry(false);
      } else {
        this.msPulseTime += dt * this.config.speedScale;
        this.updateMassSpecAnimationVisuals(solveMassSpectrometer(this.config));
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitProjectedLabels();
  };

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInCanvas = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    if (this.config.mode === 'cyclotron') {
      const hits = this.raycaster.intersectObject(this.cycRadiusHandleHit, false);
      if (hits.length > 0) {
        this.dragMode = 'cyc-radius';
        this.dragPlane.set(new THREE.Vector3(0, 1, 0), -CYC_BEAM_Y);
        this.cameraRig.setEnabled(false);
        this.stage.renderer.domElement.style.cursor = 'grabbing';
        this.cycRadiusHandleRingMat.color.set('#fde047');
        e.stopPropagation();
        return;
      }
    } else {
      const hits = this.raycaster.intersectObject(this.msProbeHit, false);
      if (hits.length > 0) {
        this.dragMode = 'ms-probe';
        this.dragPlane.set(new THREE.Vector3(0, 0, 1), -MS_SLIT_Z);
        this.cameraRig.setEnabled(false);
        this.stage.renderer.domElement.style.cursor = 'grabbing';
        e.stopPropagation();
        return;
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    if (this.dragMode === 'cyc-radius') {
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
        const rawRM = (hitPt.x - CYC_GAP_HALF) / CYC_WORLD_PER_M;
        const clampedRM =
          Math.round(
            Math.max(CYCLOTRON_MIN_R_M, Math.min(CYCLOTRON_MAX_R_M, rawRM)) * 200
          ) / 200;
        if (Math.abs(clampedRM - this.config.cyclotronRM) > 0.0005) {
          this.config.cyclotronRM = clampedRM;
          this.rebuildCyclotronGeometry();
          this.callbacks.onConfigChange({ cyclotronRM: clampedRM });
          this.emitTelemetry(true);
        }
      }
      return;
    }

    if (this.dragMode === 'ms-probe') {
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
        const rawCm = (hitPt.x - MS_SLIT_X) / MS_WORLD_PER_CM;
        const clampedCm = Math.round(Math.max(0.5, Math.min(24.5, rawCm)) * 20) / 20;
        if (Math.abs(clampedCm - this.config.probePosCm) > 0.01) {
          this.config.probePosCm = clampedCm;
          this.rebuildMassSpecGeometry();
          this.callbacks.onConfigChange({ probePosCm: clampedCm });
          this.emitTelemetry(true);
        }
      }
      return;
    }

    // Hover cursor feedback
    const target =
      this.config.mode === 'cyclotron' ? this.cycRadiusHandleHit : this.msProbeHit;
    const hovering = this.raycaster.intersectObject(target, false).length > 0;
    this.stage.renderer.domElement.style.cursor = hovering ? 'ew-resize' : 'grab';
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const wasDragging = this.dragMode !== 'none';
    if (wasDragging) {
      this.dragMode = 'none';
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'grab';
      this.cycRadiusHandleRingMat.color.set('#34d399');
    } else if (this.pointerDownInCanvas) {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (Math.hypot(dx, dy) < 6) {
        // Quick click on the 3D apparatus launches a fresh particle pulse
        this.launchNewPulse();
      }
    }
    this.pointerDownInCanvas = false;
  };

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);

    this.createdTextures.forEach((t) => t.dispose());
    this.createdTextures = [];

    this.stage.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m.dispose());
      }
    });

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
