import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { sampleOverflowState } from './solver';
import {
  createBaseNameplateTexture,
  createBeakerScaleTexture,
  createCylinderRulerTexture,
} from './textures';
import {
  H0_CM,
  H_CYL_CM,
  OVERFLOW_CAMERA_PRESETS,
  OverflowCameraPresetId,
  OverflowSimState,
  TOTAL_DURATION_S,
} from './types';

// World-space layout constants
const BASE_H = 0.54;
const GAS_BOTTOM_Y = 0.72;
const WORLD_PER_CM = 0.028; // 220 cm = 6.16 world units
const CYL_H_WORLD = H_CYL_CM * WORLD_PER_CM; // 6.16
const GAS_TOP_Y = GAS_BOTTOM_Y + CYL_H_WORLD; // 6.88
const R_INNER = 0.84;
const R_OUTER = 0.94;
const PISTON_H = 0.095;
const PISTON_R = R_INNER - 0.02;

// Catch beaker under K1 spout
const BEAKER_X = 2.32;
const BEAKER_BASE_Y = BASE_H + 0.08;
const BEAKER_R_INNER = 0.58;
const BEAKER_R_OUTER = 0.64;
const BEAKER_H = 1.62;
const SPOUT_TIP_Y = GAS_TOP_Y - 0.34;

// Gas molecule counts
const PARTICLES_A_COUNT = 26;
const PARTICLES_B_COUNT = 52;
const PARTICLE_R = 0.044;

export interface OverflowLabelAnchors {
  k1Badge: ProjectedPoint;
  k2Badge: ProjectedPoint;
  chamberABadge: ProjectedPoint;
  liquidBadge: ProjectedPoint;
  chamberBBadge: ProjectedPoint;
  beakerBadge: ProjectedPoint;
}

export interface OverflowSceneCallbacks {
  onStateChange: (state: OverflowSimState) => void;
  onLabels: (labels: OverflowLabelAnchors) => void;
  onClickValveK1: () => void;
  onClickValveK2: () => void;
  onClickCylinder: () => void;
}

interface GasParticle {
  x: number;
  y: number; // normalized [0, 1] within chamber height
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

function cmToWorldY(cm: number): number {
  return GAS_BOTTOM_Y + cm * WORLD_PER_CM;
}

/** Smooth temperature color: 300 K (sky-teal) -> 480 K (warm amber) -> 661.5 K (glowing coral) */
function computeGasBColor(tempK: number, target: THREE.Color): THREE.Color {
  const u = Math.max(0, Math.min(1, (tempK - 300) / 365));
  if (u < 0.5) {
    const k = u / 0.5;
    target.setRGB(
      0.16 + k * 0.78,
      0.66 - k * 0.08,
      0.86 - k * 0.68
    );
  } else {
    const k = (u - 0.5) / 0.5;
    target.setRGB(
      0.94 + k * 0.03,
      0.58 - k * 0.30,
      0.18 + k * 0.04
    );
  }
  return target;
}

export class OverflowCylinderScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: OverflowSceneCallbacks;

  private currentTime = 0;
  private playing = false;
  private speed = 1.0;
  private simState: OverflowSimState = sampleOverflowState(0);

  // Dynamic apparatus meshes
  private pistonGroup = new THREE.Group();
  private liquidMesh!: THREE.Mesh;
  private liquidMeniscus!: THREE.Mesh;
  private gasAMesh!: THREE.Mesh;
  private gasAMat!: THREE.MeshPhysicalMaterial;
  private gasBMesh!: THREE.Mesh;
  private gasBMat!: THREE.MeshPhysicalMaterial;

  // Ruler pointers
  private pointerPiston = new THREE.Group();
  private pointerLiquid = new THREE.Group();

  // Valves K1 & K2
  private k1HandleGroup = new THREE.Group();
  private k1RingMat!: THREE.MeshStandardMaterial;
  private k1AngleCurrent = 0;
  private k2HandleGroup = new THREE.Group();
  private k2RingMat!: THREE.MeshStandardMaterial;
  private k2AngleCurrent = Math.PI / 2;

  // Catch beaker & pouring stream
  private beakerLiquidMesh!: THREE.Mesh;
  private streamMesh!: THREE.Mesh;
  private streamSplashMesh!: THREE.Mesh;
  private streamMat!: THREE.MeshPhysicalMaterial;

  // Bottom heater coil
  private heaterCoilMat!: THREE.MeshStandardMaterial;
  private heaterPlateMat!: THREE.MeshStandardMaterial;

  // Gas molecules
  private particlesAMesh!: THREE.InstancedMesh;
  private particlesBMesh!: THREE.InstancedMesh;
  private particlesBMat!: THREE.MeshStandardMaterial;
  private particlesA: GasParticle[] = [];
  private particlesB: GasParticle[] = [];

  // Interactive hit targets
  private k1HitMesh!: THREE.Mesh;
  private k2HitMesh!: THREE.Mesh;
  private cylHitMesh!: THREE.Mesh;

  // Pointer & click state (with pointerDownOnCanvas guard)
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownOnCanvas = false;
  private pointerDownX = 0;
  private pointerDownY = 0;

  // Reusable math objects
  private readonly tmpColor = new THREE.Color();
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpPos = new THREE.Vector3();
  private readonly posK1 = new THREE.Vector3();
  private readonly posK2 = new THREE.Vector3();
  private readonly posA = new THREE.Vector3();
  private readonly posLiq = new THREE.Vector3();
  private readonly posB = new THREE.Vector3();
  private readonly posBeaker = new THREE.Vector3();
  private readonly hiddenPoint: ProjectedPoint = { x: 0, y: 0, visible: false };

  private animFrameId = 0;
  private lastFrameTime = performance.now();
  private elapsedVisual = 0;
  private lastEmitTime = -1;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: OverflowSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fogNear: 42,
      fogFar: 130,
      fov: 35,
      shadowExtent: 11,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      OVERFLOW_CAMERA_PRESETS,
      'overview',
      {
        minDistance: 4.5,
        maxDistance: 28,
        maxPolarAngle: Math.PI * 0.495,
        minHorizontalHalfSpan: 4.2,
      }
    );

    this.buildBaseAndNameplate();
    this.buildHeaterAssembly();
    this.buildGlassCylinder();
    this.buildRulerAndPointers();
    this.buildPistonAndLiquid();
    this.buildValvesAndSpout();
    this.buildCatchBeaker();
    this.buildGasParticles();

    this.applySimState(this.simState, true);
    this.bindEvents();
    this.loop();
  }

  private buildBaseAndNameplate(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const baseGroup = new THREE.Group();

    // Main satin alabaster plinth supporting cylinder, ruler, and catch beaker
    const plinthW = 7.0;
    const plinthD = 3.2;
    const plinth = new THREE.Mesh(
      new RoundedBoxGeometry(plinthW, BASE_H, plinthD, 4, 0.08),
      new THREE.MeshStandardMaterial({
        color: '#e8e4db',
        roughness: 0.48,
        metalness: 0.06,
      })
    );
    plinth.position.set(0.45, BASE_H / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    baseGroup.add(plinth);

    // Subtle brushed aluminum trim strip around top rim
    const trim = new THREE.Mesh(
      new RoundedBoxGeometry(plinthW - 0.16, 0.04, plinthD - 0.16, 2, 0.015),
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.32,
        metalness: 0.55,
      })
    );
    trim.position.set(0.45, BASE_H + 0.01, 0);
    trim.receiveShadow = true;
    baseGroup.add(trim);

    // 1:1 aspect ratio front nameplate plaque (official paper title + question number ONLY)
    const plaqueW = 5.6;
    const plaqueH = 0.34;
    const plaqueTex = createBaseNameplateTexture(plaqueW, plaqueH, maxAniso);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.38,
        metalness: 0.22,
      })
    );
    plaque.position.set(0.45, BASE_H * 0.5, plinthD / 2 + 0.008);
    baseGroup.add(plaque);

    this.stage.scene.add(baseGroup);
  }

  private buildHeaterAssembly(): void {
    const group = new THREE.Group();

    // Machined aluminum cylinder base pedestal collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(R_OUTER + 0.16, R_OUTER + 0.24, 0.18, 48),
      new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.35,
        metalness: 0.65,
      })
    );
    collar.position.set(0, BASE_H + 0.09, 0);
    collar.castShadow = true;
    collar.receiveShadow = true;
    group.add(collar);

    // Thermal conducting bottom plate inside cylinder
    this.heaterPlateMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      emissive: '#ea580c',
      emissiveIntensity: 0,
      roughness: 0.38,
      metalness: 0.6,
    });
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(R_INNER, R_INNER, 0.04, 48),
      this.heaterPlateMat
    );
    plate.position.set(0, GAS_BOTTOM_Y - 0.02, 0);
    group.add(plate);

    // Glowing spiral/ring heating element visible around base collar
    this.heaterCoilMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      emissive: '#f97316',
      emissiveIntensity: 0,
      roughness: 0.28,
      metalness: 0.5,
    });
    const coilRing = new THREE.Mesh(
      new THREE.TorusGeometry(R_OUTER + 0.12, 0.042, 16, 48),
      this.heaterCoilMat
    );
    coilRing.rotation.x = Math.PI / 2;
    coilRing.position.set(0, BASE_H + 0.11, 0);
    group.add(coilRing);

    this.stage.scene.add(group);
  }

  private buildGlassCylinder(): void {
    const group = new THREE.Group();

    // Translucent borosilicate glass wall (open-ended cylinder)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#eef6ff',
      transparent: true,
      opacity: 0.24,
      roughness: 0.06,
      metalness: 0.05,
      reflectivity: 0.9,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const glassWall = new THREE.Mesh(
      new THREE.CylinderGeometry(R_OUTER, R_OUTER, CYL_H_WORLD, 56, 1, true),
      glassMat
    );
    glassWall.position.set(0, GAS_BOTTOM_Y + CYL_H_WORLD / 2, 0);
    group.add(glassWall);

    // Inner glass wall subtle specular hint
    const innerGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(R_INNER, R_INNER, CYL_H_WORLD, 48, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.1,
        roughness: 0.08,
        depthWrite: false,
        side: THREE.BackSide,
      })
    );
    innerGlass.position.set(0, GAS_BOTTOM_Y + CYL_H_WORLD / 2, 0);
    group.add(innerGlass);

    // Top sealed flange cap
    const topFlange = new THREE.Mesh(
      new THREE.CylinderGeometry(R_OUTER + 0.1, R_OUTER + 0.1, 0.12, 48),
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.28,
        metalness: 0.72,
      })
    );
    topFlange.position.set(0, GAS_TOP_Y + 0.06, 0);
    topFlange.castShadow = true;
    group.add(topFlange);

    // Thin vertical steel tie rods (back-left and back-right) for lab realism without blocking front view
    const rodMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.25,
      metalness: 0.8,
    });
    for (const [rx, rz] of [
      [-R_OUTER - 0.11, -0.58],
      [R_OUTER + 0.11, -0.58],
    ]) {
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, CYL_H_WORLD + 0.24, 16),
        rodMat
      );
      rod.position.set(rx, GAS_BOTTOM_Y + CYL_H_WORLD / 2, rz);
      rod.castShadow = true;
      group.add(rod);
    }

    // Invisible click target on cylinder body (toggles play/pause)
    this.cylHitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(R_OUTER + 0.04, R_OUTER + 0.04, CYL_H_WORLD, 20),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.cylHitMesh.position.set(0, GAS_BOTTOM_Y + CYL_H_WORLD / 2, 0);
    group.add(this.cylHitMesh);

    this.stage.scene.add(group);
  }

  private buildRulerAndPointers(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const rulerW = 0.56;
    // Matches 2.5% top + 2.5% bottom margin in createCylinderRulerTexture
    const rulerH = CYL_H_WORLD / 0.95;
    const rulerTex = createCylinderRulerTexture(rulerW, rulerH, maxAniso);

    const rulerGroup = new THREE.Group();
    const rulerBody = new THREE.Mesh(
      new THREE.BoxGeometry(rulerW, rulerH, 0.06),
      [
        new THREE.MeshStandardMaterial({ color: '#d6d1c4', roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: '#d6d1c4', roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: '#d6d1c4', roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: '#d6d1c4', roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.42, metalness: 0.08 }),
        new THREE.MeshStandardMaterial({ color: '#d6d1c4', roughness: 0.5 }),
      ]
    );
    rulerBody.position.set(-1.52, GAS_BOTTOM_Y + CYL_H_WORLD / 2, 0.04);
    rulerBody.castShadow = true;
    rulerGroup.add(rulerBody);

    // Ruler foot bracket
    const foot = new THREE.Mesh(
      new RoundedBoxGeometry(0.68, 0.14, 0.28, 3, 0.03),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.4, metalness: 0.55 })
    );
    foot.position.set(-1.52, BASE_H + 0.07, 0.04);
    rulerGroup.add(foot);

    // Piston level pointer (teal needle)
    const ptrPistonMat = new THREE.MeshStandardMaterial({
      color: '#0f766e',
      roughness: 0.3,
      metalness: 0.35,
    });
    const ptrPistonMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.22, 12),
      ptrPistonMat
    );
    ptrPistonMesh.rotation.z = -Math.PI / 2;
    ptrPistonMesh.position.set(-1.14, 0, 0.08);
    this.pointerPiston.add(ptrPistonMesh);
    rulerGroup.add(this.pointerPiston);

    // Liquid top surface pointer (amber needle)
    const ptrLiqMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.3,
      metalness: 0.35,
    });
    const ptrLiqMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.22, 12),
      ptrLiqMat
    );
    ptrLiqMesh.rotation.z = -Math.PI / 2;
    ptrLiqMesh.position.set(-1.14, 0, 0.08);
    this.pointerLiquid.add(ptrLiqMesh);
    rulerGroup.add(this.pointerLiquid);

    this.stage.scene.add(rulerGroup);
  }

  private buildPistonAndLiquid(): void {
    // Thin adiabatic light piston
    const pistonBody = new THREE.Mesh(
      new THREE.CylinderGeometry(PISTON_R, PISTON_R, PISTON_H, 48),
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.34,
        metalness: 0.55,
      })
    );
    pistonBody.castShadow = true;
    this.pistonGroup.add(pistonBody);

    // Dual silicone seal rings
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.72,
      metalness: 0.05,
    });
    for (const dy of [-0.025, 0.025]) {
      const oRing = new THREE.Mesh(
        new THREE.TorusGeometry(PISTON_R + 0.008, 0.016, 12, 48),
        ringMat
      );
      oRing.rotation.x = Math.PI / 2;
      oRing.position.y = dy;
      this.pistonGroup.add(oRing);
    }
    this.stage.scene.add(this.pistonGroup);

    // Shimmering heavy metallic-amber liquid column (unit height, scaled in Y)
    const liquidGeo = new THREE.CylinderGeometry(R_INNER - 0.018, R_INNER - 0.018, 1, 48);
    liquidGeo.translate(0, 0.5, 0); // bottom at y = 0
    const liquidMat = new THREE.MeshPhysicalMaterial({
      color: '#d97706',
      emissive: '#92400e',
      emissiveIntensity: 0.12,
      roughness: 0.14,
      metalness: 0.62,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
    });
    this.liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
    this.liquidMesh.castShadow = true;
    this.stage.scene.add(this.liquidMesh);

    // Subtle top liquid meniscus highlight ring
    this.liquidMeniscus = new THREE.Mesh(
      new THREE.TorusGeometry(R_INNER - 0.035, 0.016, 10, 48),
      new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        roughness: 0.15,
        metalness: 0.8,
      })
    );
    this.liquidMeniscus.rotation.x = Math.PI / 2;
    this.stage.scene.add(this.liquidMeniscus);

    // Gas A volumetric tint cylinder (unit height, bottom at y = 0)
    const gasGeo = new THREE.CylinderGeometry(R_INNER - 0.03, R_INNER - 0.03, 1, 36);
    gasGeo.translate(0, 0.5, 0);

    this.gasAMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.11,
      roughness: 0.5,
      depthWrite: false,
    });
    this.gasAMesh = new THREE.Mesh(gasGeo, this.gasAMat);
    this.stage.scene.add(this.gasAMesh);

    // Gas B volumetric tint cylinder
    this.gasBMat = new THREE.MeshPhysicalMaterial({
      color: '#2dd4bf',
      transparent: true,
      opacity: 0.16,
      roughness: 0.5,
      depthWrite: false,
    });
    this.gasBMesh = new THREE.Mesh(gasGeo.clone(), this.gasBMat);
    this.stage.scene.add(this.gasBMesh);
  }

  private buildValvesAndSpout(): void {
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c89b3c',
      roughness: 0.28,
      metalness: 0.82,
    });
    const darkBrassMat = new THREE.MeshStandardMaterial({
      color: '#9a7122',
      roughness: 0.35,
      metalness: 0.78,
    });

    // --- Upper-right Valve K1 + Spout ---
    const k1Y = GAS_TOP_Y - 0.06;
    const k1Group = new THREE.Group();

    // Horizontal outlet tube from cylinder wall to curved spout
    const k1Pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 1.18, 20),
      brassMat
    );
    k1Pipe.rotation.z = Math.PI / 2;
    k1Pipe.position.set(R_OUTER + 0.57, k1Y, 0);
    k1Pipe.castShadow = true;
    k1Group.add(k1Pipe);

    // Curved 90° downward spout elbow ending at x = BEAKER_X
    const elbowCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(R_OUTER + 1.14, k1Y, 0),
      new THREE.Vector3(BEAKER_X, k1Y, 0),
      new THREE.Vector3(BEAKER_X, SPOUT_TIP_Y, 0)
    );
    const spoutMesh = new THREE.Mesh(
      new THREE.TubeGeometry(elbowCurve, 18, 0.062, 16, false),
      brassMat
    );
    spoutMesh.castShadow = true;
    k1Group.add(spoutMesh);

    // Valve K1 housing at x = 1.48
    const k1X = 1.48;
    const k1Body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.22, 24),
      darkBrassMat
    );
    k1Body.position.set(k1X, k1Y, 0);
    k1Group.add(k1Body);

    // Status collar ring on K1
    this.k1RingMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#059669',
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const k1Ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.115, 0.022, 12, 28),
      this.k1RingMat
    );
    k1Ring.rotation.x = Math.PI / 2;
    k1Ring.position.set(k1X, k1Y + 0.11, 0);
    k1Group.add(k1Ring);

    // Rotatable T-handle for K1
    this.k1HandleGroup.position.set(k1X, k1Y + 0.18, 0);
    const k1Stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.14, 14),
      darkBrassMat
    );
    k1Stem.position.y = -0.04;
    const k1Bar = new THREE.Mesh(
      new RoundedBoxGeometry(0.42, 0.06, 0.07, 3, 0.02),
      new THREE.MeshStandardMaterial({
        color: '#dc2626',
        roughness: 0.32,
        metalness: 0.18,
      })
    );
    k1Bar.position.y = 0.04;
    this.k1HandleGroup.add(k1Stem, k1Bar);
    k1Group.add(this.k1HandleGroup);

    // Invisible click hit sphere for K1
    this.k1HitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.k1HitMesh.position.set(k1X, k1Y + 0.08, 0);
    k1Group.add(this.k1HitMesh);

    this.stage.scene.add(k1Group);

    // --- Lower-right Valve K2 ---
    const k2Y = GAS_BOTTOM_Y + 0.18;
    const k2X = 1.42;
    const k2Group = new THREE.Group();

    const k2Pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.88, 20),
      brassMat
    );
    k2Pipe.rotation.z = Math.PI / 2;
    k2Pipe.position.set(R_OUTER + 0.42, k2Y, 0);
    k2Pipe.castShadow = true;
    k2Group.add(k2Pipe);

    const k2Body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.22, 24),
      darkBrassMat
    );
    k2Body.position.set(k2X, k2Y, 0);
    k2Group.add(k2Body);

    this.k2RingMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      emissive: '#059669',
      emissiveIntensity: 0,
      roughness: 0.35,
    });
    const k2Ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.115, 0.022, 12, 28),
      this.k2RingMat
    );
    k2Ring.rotation.x = Math.PI / 2;
    k2Ring.position.set(k2X, k2Y + 0.11, 0);
    k2Group.add(k2Ring);

    this.k2HandleGroup.position.set(k2X, k2Y + 0.18, 0);
    const k2Stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.14, 14),
      darkBrassMat
    );
    k2Stem.position.y = -0.04;
    const k2Bar = new THREE.Mesh(
      new RoundedBoxGeometry(0.42, 0.06, 0.07, 3, 0.02),
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        roughness: 0.32,
        metalness: 0.18,
      })
    );
    k2Bar.position.y = 0.04;
    this.k2HandleGroup.add(k2Stem, k2Bar);
    k2Group.add(this.k2HandleGroup);

    this.k2HitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.k2HitMesh.position.set(k2X, k2Y + 0.08, 0);
    k2Group.add(this.k2HitMesh);

    this.stage.scene.add(k2Group);
  }

  private buildCatchBeaker(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const group = new THREE.Group();

    // Aluminum coaster pad
    const coaster = new THREE.Mesh(
      new THREE.CylinderGeometry(BEAKER_R_OUTER + 0.1, BEAKER_R_OUTER + 0.14, 0.08, 36),
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.36,
        metalness: 0.58,
      })
    );
    coaster.position.set(BEAKER_X, BASE_H + 0.04, 0);
    coaster.receiveShadow = true;
    group.add(coaster);

    // Translucent glass catch beaker wall
    const beakerGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(BEAKER_R_OUTER, BEAKER_R_OUTER, BEAKER_H, 40, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: '#eef6ff',
        transparent: true,
        opacity: 0.28,
        roughness: 0.07,
        clearcoat: 1.0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    beakerGlass.position.set(BEAKER_X, BEAKER_BASE_Y + BEAKER_H / 2, 0);
    group.add(beakerGlass);

    // Beaker rim torus
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(BEAKER_R_OUTER, 0.022, 10, 40),
      new THREE.MeshPhysicalMaterial({
        color: '#e2e8f0',
        transparent: true,
        opacity: 0.65,
        roughness: 0.1,
      })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(BEAKER_X, BEAKER_BASE_Y + BEAKER_H, 0);
    group.add(rim);

    // Graduated beaker scale overlay (1:1 cylindrical texture)
    const scaleTex = createBeakerScaleTexture(BEAKER_R_OUTER + 0.005, BEAKER_H, maxAniso);
    const scaleOverlay = new THREE.Mesh(
      new THREE.CylinderGeometry(
        BEAKER_R_OUTER + 0.005,
        BEAKER_R_OUTER + 0.005,
        BEAKER_H,
        40,
        1,
        true
      ),
      new THREE.MeshBasicMaterial({
        map: scaleTex,
        transparent: true,
        depthWrite: false,
      })
    );
    scaleOverlay.position.set(BEAKER_X, BEAKER_BASE_Y + BEAKER_H / 2, 0);
    group.add(scaleOverlay);

    // Collected overflow liquid inside beaker (unit height, bottom at y = 0)
    const liqGeo = new THREE.CylinderGeometry(BEAKER_R_INNER, BEAKER_R_INNER, 1, 36);
    liqGeo.translate(0, 0.5, 0);
    this.beakerLiquidMesh = new THREE.Mesh(
      liqGeo,
      new THREE.MeshPhysicalMaterial({
        color: '#d97706',
        emissive: '#92400e',
        emissiveIntensity: 0.12,
        roughness: 0.15,
        metalness: 0.62,
        clearcoat: 0.95,
      })
    );
    this.beakerLiquidMesh.position.set(BEAKER_X, BEAKER_BASE_Y + 0.02, 0);
    this.beakerLiquidMesh.visible = false;
    group.add(this.beakerLiquidMesh);

    // Pouring liquid stream from K1 spout down into catch beaker
    const streamGeo = new THREE.CylinderGeometry(0.042, 0.032, 1, 16);
    streamGeo.translate(0, -0.5, 0); // top at y = 0, grows downward
    this.streamMat = new THREE.MeshPhysicalMaterial({
      color: '#f59e0b',
      emissive: '#b45309',
      emissiveIntensity: 0.22,
      roughness: 0.12,
      metalness: 0.55,
      clearcoat: 1.0,
    });
    this.streamMesh = new THREE.Mesh(streamGeo, this.streamMat);
    this.streamMesh.position.set(BEAKER_X, SPOUT_TIP_Y, 0);
    this.streamMesh.visible = false;
    group.add(this.streamMesh);

    // Ripple ring where stream enters beaker liquid
    this.streamSplashMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.018, 10, 24),
      new THREE.MeshStandardMaterial({
        color: '#fcd34d',
        emissive: '#d97706',
        emissiveIntensity: 0.35,
        roughness: 0.2,
      })
    );
    this.streamSplashMesh.rotation.x = Math.PI / 2;
    this.streamSplashMesh.visible = false;
    group.add(this.streamSplashMesh);

    this.stage.scene.add(group);
  }

  private buildGasParticles(): void {
    const sphereGeo = new THREE.SphereGeometry(PARTICLE_R, 12, 10);

    // Deterministic seeded PRNG for consistent initial particle distribution
    let seed = 202414;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const makeParticles = (count: number): GasParticle[] => {
      const list: GasParticle[] = [];
      for (let i = 0; i < count; i++) {
        const r = Math.sqrt(rand()) * (R_INNER - 0.14);
        const theta = rand() * Math.PI * 2;
        const vTheta = rand() * Math.PI * 2;
        const vPhi = (rand() - 0.5) * Math.PI;
        const spd = 0.7 + rand() * 0.6;
        list.push({
          x: r * Math.cos(theta),
          y: 0.08 + rand() * 0.84,
          z: r * Math.sin(theta),
          vx: spd * Math.cos(vPhi) * Math.cos(vTheta),
          vy: spd * Math.sin(vPhi) * 0.45,
          vz: spd * Math.cos(vPhi) * Math.sin(vTheta),
        });
      }
      return list;
    };

    this.particlesA = makeParticles(PARTICLES_A_COUNT);
    this.particlesB = makeParticles(PARTICLES_B_COUNT);

    const matA = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.28,
      metalness: 0.15,
    });
    this.particlesAMesh = new THREE.InstancedMesh(sphereGeo, matA, PARTICLES_A_COUNT);
    this.stage.scene.add(this.particlesAMesh);

    this.particlesBMat = new THREE.MeshStandardMaterial({
      color: '#0d9488',
      emissive: '#ea580c',
      emissiveIntensity: 0,
      roughness: 0.25,
      metalness: 0.15,
    });
    this.particlesBMesh = new THREE.InstancedMesh(sphereGeo, this.particlesBMat, PARTICLES_B_COUNT);
    this.stage.scene.add(this.particlesBMesh);
  }

  private applySimState(state: OverflowSimState, immediate = false): void {
    const pistonTopY = cmToWorldY(state.hB);
    const pistonBottomY = pistonTopY - PISTON_H;
    const liquidTopY = cmToWorldY(state.hB + state.x);

    // Piston position
    this.pistonGroup.position.set(0, pistonTopY - PISTON_H / 2, 0);

    // Ruler pointers
    this.pointerPiston.position.y = pistonTopY;
    this.pointerLiquid.position.y = liquidTopY;
    this.pointerLiquid.visible = state.x > 0.2;

    // Liquid column
    const liqWorldH = state.x * WORLD_PER_CM;
    if (liqWorldH > 0.008) {
      this.liquidMesh.visible = true;
      this.liquidMesh.position.set(0, pistonTopY, 0);
      this.liquidMesh.scale.set(1, liqWorldH, 1);
      this.liquidMeniscus.visible = true;
      this.liquidMeniscus.position.set(0, liquidTopY - 0.01, 0);
    } else {
      this.liquidMesh.visible = false;
      this.liquidMeniscus.visible = false;
    }

    // Gas A volumetric tint
    const gasAWorldH = Math.max(0, GAS_TOP_Y - liquidTopY);
    if (gasAWorldH > 0.03) {
      this.gasAMesh.visible = true;
      this.gasAMesh.position.set(0, liquidTopY, 0);
      this.gasAMesh.scale.set(1, gasAWorldH, 1);
    } else {
      this.gasAMesh.visible = false;
    }

    // Gas B volumetric tint & thermal color
    const gasBWorldH = Math.max(0.05, pistonBottomY - GAS_BOTTOM_Y);
    this.gasBMesh.position.set(0, GAS_BOTTOM_Y, 0);
    this.gasBMesh.scale.set(1, gasBWorldH, 1);

    computeGasBColor(state.tB, this.tmpColor);
    this.gasBMat.color.copy(this.tmpColor);
    this.gasBMat.opacity = 0.14 + 0.14 * state.heaterPower;

    this.particlesBMat.color.copy(this.tmpColor);
    this.particlesBMat.emissiveIntensity = 0.45 * Math.max(0, (state.tB - 340) / 320);

    // Bottom heater coil glow
    this.heaterCoilMat.emissiveIntensity = state.heaterPower * 2.2;
    this.heaterPlateMat.emissiveIntensity = state.heaterPower * 0.85;

    // Valve handle rotation targets (0 = open parallel, PI/2 = closed perpendicular)
    const targetK1 = state.k1Open ? 0 : Math.PI / 2;
    const targetK2 = state.k2Open ? 0 : Math.PI / 2;
    if (immediate) {
      this.k1AngleCurrent = targetK1;
      this.k2AngleCurrent = targetK2;
    } else {
      this.k1AngleCurrent += (targetK1 - this.k1AngleCurrent) * 0.22;
      this.k2AngleCurrent += (targetK2 - this.k2AngleCurrent) * 0.22;
    }
    this.k1HandleGroup.rotation.y = this.k1AngleCurrent;
    this.k2HandleGroup.rotation.y = this.k2AngleCurrent;

    this.k1RingMat.color.set(state.k1Open ? '#10b981' : '#64748b');
    this.k1RingMat.emissiveIntensity = state.k1Open ? 0.4 : 0;
    this.k2RingMat.color.set(state.k2Open ? '#10b981' : '#64748b');
    this.k2RingMat.emissiveIntensity = state.k2Open ? 0.4 : 0;

    // Catch beaker collected liquid level (max 74% of beaker height when drained = 20 cm)
    const beakerLiqH = (state.drained / H0_CM) * (BEAKER_H * 0.74);
    if (beakerLiqH > 0.01) {
      this.beakerLiquidMesh.visible = true;
      this.beakerLiquidMesh.scale.set(1, beakerLiqH, 1);
    } else {
      this.beakerLiquidMesh.visible = false;
    }

    // Pouring stream from K1 spout
    if (state.overflowRate > 0.01) {
      const surfaceY = BEAKER_BASE_Y + 0.02 + beakerLiqH;
      const streamLen = Math.max(0.1, SPOUT_TIP_Y - surfaceY);
      const thickness = 0.75 + 0.55 * state.overflowRate;
      this.streamMesh.visible = true;
      this.streamMesh.scale.set(thickness, streamLen, thickness);

      this.streamSplashMesh.visible = true;
      const pulse = 1 + 0.22 * Math.sin(this.elapsedVisual * 14);
      this.streamSplashMesh.position.set(BEAKER_X, surfaceY + 0.01, 0);
      this.streamSplashMesh.scale.set(pulse, pulse, 1);
    } else {
      this.streamMesh.visible = false;
      this.streamSplashMesh.visible = false;
    }
  }

  private stepParticles(dt: number): void {
    const state = this.simState;
    const pistonTopY = cmToWorldY(state.hB);
    const pistonBottomY = pistonTopY - PISTON_H;
    const liquidTopY = cmToWorldY(state.hB + state.x);
    const maxR = R_INNER - 0.11;

    // Chamber A particles
    const hAWorld = Math.max(0, GAS_TOP_Y - liquidTopY - 0.12);
    const showA = state.hA > 3;
    const speedA = 0.85;
    for (let i = 0; i < this.particlesA.length; i++) {
      const p = this.particlesA[i];
      if (!showA) {
        this.tmpScale.set(0, 0, 0);
        this.tmpMatrix.compose(this.tmpPos.set(0, -10, 0), this.tmpQuat, this.tmpScale);
        this.particlesAMesh.setMatrixAt(i, this.tmpMatrix);
        continue;
      }
      p.x += p.vx * speedA * dt;
      p.z += p.vz * speedA * dt;
      p.y += p.vy * speedA * dt;
      if (p.y < 0.05) {
        p.y = 0.05;
        p.vy = Math.abs(p.vy);
      } else if (p.y > 0.95) {
        p.y = 0.95;
        p.vy = -Math.abs(p.vy);
      }
      const rSq = p.x * p.x + p.z * p.z;
      if (rSq > maxR * maxR) {
        const r = Math.sqrt(rSq);
        const nx = p.x / r;
        const nz = p.z / r;
        p.x = nx * maxR;
        p.z = nz * maxR;
        const dot = p.vx * nx + p.vz * nz;
        p.vx -= 2 * dot * nx;
        p.vz -= 2 * dot * nz;
      }
      const wy = liquidTopY + 0.06 + p.y * hAWorld;
      this.tmpScale.set(1, 1, 1);
      this.tmpMatrix.compose(this.tmpPos.set(p.x, wy, p.z), this.tmpQuat, this.tmpScale);
      this.particlesAMesh.setMatrixAt(i, this.tmpMatrix);
    }
    this.particlesAMesh.instanceMatrix.needsUpdate = true;

    // Chamber B particles — speed scales physically with sqrt(TB / 300)
    const hBWorld = Math.max(0.2, pistonBottomY - GAS_BOTTOM_Y - 0.14);
    const speedB = 0.9 * Math.sqrt(state.tB / 300);
    for (let i = 0; i < this.particlesB.length; i++) {
      const p = this.particlesB[i];
      p.x += p.vx * speedB * dt;
      p.z += p.vz * speedB * dt;
      p.y += p.vy * speedB * dt * 0.65;
      if (p.y < 0.04) {
        p.y = 0.04;
        p.vy = Math.abs(p.vy);
      } else if (p.y > 0.96) {
        p.y = 0.96;
        p.vy = -Math.abs(p.vy);
      }
      const rSq = p.x * p.x + p.z * p.z;
      if (rSq > maxR * maxR) {
        const r = Math.sqrt(rSq);
        const nx = p.x / r;
        const nz = p.z / r;
        p.x = nx * maxR;
        p.z = nz * maxR;
        const dot = p.vx * nx + p.vz * nz;
        p.vx -= 2 * dot * nx;
        p.vz -= 2 * dot * nz;
      }
      const wy = GAS_BOTTOM_Y + 0.07 + p.y * hBWorld;
      this.tmpScale.set(1, 1, 1);
      this.tmpMatrix.compose(this.tmpPos.set(p.x, wy, p.z), this.tmpQuat, this.tmpScale);
      this.particlesBMesh.setMatrixAt(i, this.tmpMatrix);
    }
    this.particlesBMesh.instanceMatrix.needsUpdate = true;
  }

  private emitLabels(): void {
    const { camera } = this.stage;
    const state = this.simState;
    const pistonTopY = cmToWorldY(state.hB);
    const liquidTopY = cmToWorldY(state.hB + state.x);

    this.posK1.set(1.52, GAS_TOP_Y + 0.42, 0.1);
    this.posK2.set(1.48, GAS_BOTTOM_Y + 0.62, 0.1);
    this.posA.set(0, (liquidTopY + GAS_TOP_Y) * 0.5, R_OUTER + 0.12);
    this.posLiq.set(0, (pistonTopY + liquidTopY) * 0.5, R_OUTER + 0.16);
    this.posB.set(0, (GAS_BOTTOM_Y + pistonTopY) * 0.5, R_OUTER + 0.12);
    this.posBeaker.set(BEAKER_X, BEAKER_BASE_Y + BEAKER_H + 0.34, 0.1);

    this.callbacks.onLabels({
      k1Badge: projectWorldToScreen(this.posK1, camera, this.container),
      k2Badge: projectWorldToScreen(this.posK2, camera, this.container),
      chamberABadge:
        state.hA > 12
          ? projectWorldToScreen(this.posA, camera, this.container)
          : this.hiddenPoint,
      liquidBadge:
        state.x > 0.6
          ? projectWorldToScreen(this.posLiq, camera, this.container)
          : this.hiddenPoint,
      chamberBBadge: projectWorldToScreen(this.posB, camera, this.container),
      beakerBadge:
        state.drained > 0.3 || state.phase === 'overflow'
          ? projectWorldToScreen(this.posBeaker, camera, this.container)
          : this.hiddenPoint,
    });
  }

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;

    const updatePointer = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.target !== dom) return;
      this.pointerDownOnCanvas = true;
      this.pointerDownX = e.clientX;
      this.pointerDownY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      const hits = this.raycaster.intersectObjects([
        this.k1HitMesh,
        this.k2HitMesh,
        this.cylHitMesh,
      ]);
      dom.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!this.pointerDownOnCanvas) return;
      this.pointerDownOnCanvas = false;

      const dist = Math.hypot(
        e.clientX - this.pointerDownX,
        e.clientY - this.pointerDownY
      );
      if (dist > 6) return; // Ignore camera orbit drags

      updatePointer(e);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      const hits = this.raycaster.intersectObjects([
        this.k1HitMesh,
        this.k2HitMesh,
        this.cylHitMesh,
      ]);
      if (hits.length === 0) return;

      const first = hits[0].object;
      if (first === this.k1HitMesh) {
        this.callbacks.onClickValveK1();
      } else if (first === this.k2HitMesh) {
        this.callbacks.onClickValveK2();
      } else if (first === this.cylHitMesh) {
        this.callbacks.onClickCylinder();
      }
    };

    const onResize = () => {
      this.stage.resize();
      this.cameraRig.handleResize();
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', onResize);

    this.cleanupEvents = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
    };
  }

  private cleanupEvents: () => void = () => {};

  private loop = (): void => {
    if (this.disposed) return;
    this.animFrameId = requestAnimationFrame(this.loop);

    const now = performance.now();
    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;
    this.elapsedVisual += dt;

    if (this.playing) {
      this.currentTime = Math.min(TOTAL_DURATION_S, this.currentTime + dt * this.speed);
      this.simState = sampleOverflowState(this.currentTime);
      if (this.currentTime >= TOTAL_DURATION_S) {
        this.playing = false;
      }
      if (Math.abs(this.currentTime - this.lastEmitTime) > 0.015 || !this.playing) {
        this.lastEmitTime = this.currentTime;
        this.callbacks.onStateChange(this.simState);
      }
    }

    this.applySimState(this.simState, false);
    this.stepParticles(dt);
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  public setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public seek(t: number): void {
    this.currentTime = Math.max(0, Math.min(TOTAL_DURATION_S, t));
    this.simState = sampleOverflowState(this.currentTime);
    this.lastEmitTime = this.currentTime;
    this.applySimState(this.simState, false);
    this.callbacks.onStateChange(this.simState);
  }

  public setCameraPreset(presetId: OverflowCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    this.cleanupEvents();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
