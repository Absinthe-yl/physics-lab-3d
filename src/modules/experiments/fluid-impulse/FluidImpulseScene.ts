import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  FOUNTAIN_CAMERA_PRESETS,
  FOUNTAIN_LIMITS,
  FluidCameraPresetId,
  FluidImpulseConfig,
  FluidImpulseTelemetry,
  GRAVITY,
  WIND_CAMERA_PRESETS,
  WIND_LIMITS,
  computeJetSpeedAtHeight,
  solveFluidImpulse,
  stepFountainTrayODE,
} from './physics';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

const BASE_TOP_Y = 0.34;
const NOZZLE_TIP_Y = 0.96;
const WORLD_PER_METER = 0.50; // 13 m ruler -> 6.50 world units
const POWER_METER_MAX_KW = 120;
const WIND_RAIL_HALF_SPAN = 2.0;

export interface FluidImpulseLabels {
  fImpact: ProjectedPoint;
  gravity: ProjectedPoint;
  trayHeight: ProjectedPoint;
  eqHeight: ProjectedPoint;
  nozzleSpeed: ProjectedPoint;
  windSpeed: ProjectedPoint;
  sweptRadius: ProjectedPoint;
  powerMeter: ProjectedPoint;
}

export interface FluidImpulseSceneCallbacks {
  onTelemetry: (telemetry: FluidImpulseTelemetry) => void;
  onLabels: (labels: FluidImpulseLabels) => void;
  onConfigChange: (patch: Partial<FluidImpulseConfig>) => void;
}

interface SplashParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  size: number;
}

interface JetDroplet {
  phase: number; // 0..1
  radialOffset: number;
  angle: number;
  size: number;
}

interface WindParticle {
  x: number;
  y: number;
  z: number;
  speedMul: number;
  length: number;
}

function hiddenPoint(): ProjectedPoint {
  return { x: -9999, y: -9999, visible: false };
}

/**
 * 1:1 aspect ratio anodized nameplate texture.
 * Displays ONLY the model title (no formulas or parameters).
 */
function createNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy: number
): THREE.CanvasTexture {
  const width = 1400;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f2631';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.38)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.45)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('流体冲击与动量定理', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio vertical height graduation ruler (0 m to maxHeightM).
 */
function createHeightRulerTexture(
  worldW: number,
  worldH: number,
  maxHeightM: number,
  anisotropy: number
): THREE.CanvasTexture {
  const height = 3600;
  const width = Math.max(160, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.6, '#f1f5f9');
  grad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const padTop = 90;
  const padBottom = 40;
  const usableH = height - padTop - padBottom;
  const pxPerM = usableH / maxHeightM;

  ctx.fillStyle = '#334155';
  ctx.font = `700 ${Math.round(width * 0.19)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('h (m)', width * 0.56, 48);

  const totalSteps = Math.round(maxHeightM * 4); // every 0.25 m
  for (let i = 0; i <= totalSteps; i++) {
    const hM = i * 0.25;
    const y = height - padBottom - hM * pxPerM;
    const isMajor = i % 4 === 0;
    const isHalf = i % 2 === 0;

    const tickLen = isMajor ? width * 0.34 : isHalf ? width * 0.24 : width * 0.14;
    ctx.strokeStyle = isMajor ? '#0f172a' : 'rgba(51, 65, 85, 0.6)';
    ctx.lineWidth = isMajor ? 5 : isHalf ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(8 + tickLen, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.23)}px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(hM)}`, 16 + tickLen, y);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio cylindrical rim texture for the circular tray (u = 0.5 faces +Z).
 */
function createTrayRimTexture(
  radiusWorld: number,
  heightWorld: number,
  massKg: number,
  anisotropy: number
): THREE.CanvasTexture {
  const circumference = 2 * Math.PI * radiusWorld;
  const width = 2048;
  const height = Math.max(64, Math.round((width * heightWorld) / circumference));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#334155');
  grad.addColorStop(0.5, '#1e293b');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(248, 250, 252, 0.22)';
  ctx.fillRect(0, 0, width, 6);
  ctx.fillRect(0, height - 6, width, 6);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.56)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`托板 M = ${massKg.toFixed(1)} kg`, width * 0.5, height * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio power meter column scale texture (0 to 120 kW).
 */
function createPowerScaleTexture(
  worldW: number,
  worldH: number,
  maxKW: number,
  anisotropy: number
): THREE.CanvasTexture {
  const height = 2400;
  const width = Math.max(180, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const padTop = 100;
  const padBottom = 46;
  const usableH = height - padTop - padBottom;

  ctx.fillStyle = '#0f766e';
  ctx.font = `700 ${Math.round(width * 0.17)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P (kW)', width * 0.55, 50);

  const steps = 12; // every 10 kW
  for (let i = 0; i <= steps; i++) {
    const val = (i / steps) * maxKW;
    const y = height - padBottom - (i / steps) * usableH;
    const isMajor = i % 2 === 0;
    const tickLen = isMajor ? width * 0.3 : width * 0.18;

    ctx.strokeStyle = isMajor ? '#0f172a' : 'rgba(51, 65, 85, 0.5)';
    ctx.lineWidth = isMajor ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(8 + tickLen, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.21)}px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(val)}`, 16 + tickLen, y);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio horizontal wind speed rail texture (3 to 18 m/s).
 */
function createWindRailTexture(
  worldW: number,
  worldH: number,
  anisotropy: number
): THREE.CanvasTexture {
  const width = 2200;
  const height = Math.max(88, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const padX = width * 0.065;
  const spanX = width - padX * 2;
  const vMin = WIND_LIMITS.vMin;
  const vMax = WIND_LIMITS.vMax;

  for (let v = vMin; v <= vMax; v += 1) {
    const t = (v - vMin) / (vMax - vMin);
    const x = padX + t * spanX;
    const isMajor = v % 3 === 0;
    const tickH = isMajor ? height * 0.34 : height * 0.2;

    ctx.strokeStyle = isMajor ? '#0f172a' : 'rgba(71, 85, 105, 0.55)';
    ctx.lineWidth = isMajor ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, 6 + tickH);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.4)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${v} m/s`, x, height - 10);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Helper: creates a clean 3D force arrow group (shaft + cone head) pointing along +Y from origin.
 */
function createForceArrow(colorHex: string): {
  group: THREE.Group;
  setVector: (origin: THREE.Vector3, dirY: 1 | -1, length: number) => void;
} {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.32,
    metalness: 0.12,
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1, 16), mat);
  shaft.position.y = 0.5;
  group.add(shaft);

  const head = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.26, 20), mat);
  head.position.y = 1.13;
  group.add(head);

  const setVector = (origin: THREE.Vector3, dirY: 1 | -1, length: number) => {
    const clamped = Math.max(0, length);
    if (clamped < 0.08) {
      group.visible = false;
      return;
    }
    group.visible = true;
    group.position.copy(origin);
    group.rotation.z = dirY === 1 ? 0 : Math.PI;
    const shaftLen = Math.max(0.05, clamped - 0.24);
    shaft.scale.set(1, shaftLen, 1);
    shaft.position.y = shaftLen * 0.5;
    head.position.y = shaftLen + 0.12;
  };

  return { group, setVector };
}

export class FluidImpulseScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private maxAnisotropy: number;
  private callbacks: FluidImpulseSceneCallbacks;

  private config: FluidImpulseConfig;
  private trayHeightM: number;
  private trayVelMs = 0;
  private elapsedTime = 0;
  private lastTelemetryPush = 0;

  // Groups
  private fountainGroup = new THREE.Group();
  private windGroup = new THREE.Group();

  // Fountain meshes
  private waterColumnMesh!: THREE.Mesh;
  private waterColumnBaseGeo!: THREE.CylinderGeometry;
  private waterColumnBasePos!: Float32Array;
  private jetDropletsMesh!: THREE.InstancedMesh;
  private jetDroplets: JetDroplet[] = [];
  private splashMesh!: THREE.InstancedMesh;
  private splashParticles: SplashParticle[] = [];
  private trayGroup = new THREE.Group();
  private trayRimMesh!: THREE.Mesh;
  private trayRimMat!: THREE.MeshStandardMaterial;
  private trayHitMesh!: THREE.Mesh;
  private trayHoverRing!: THREE.Mesh;
  private impactGlowRing!: THREE.Mesh;
  private eqMarkerLine!: THREE.Mesh;
  private fImpactArrow!: ReturnType<typeof createForceArrow>;
  private gravityArrow!: ReturnType<typeof createForceArrow>;
  private lastRenderedMassKg = -1;

  // Wind turbine meshes
  private turbineAssembly = new THREE.Group();
  private rotorGroup = new THREE.Group();
  private bladeMeshes: THREE.Group[] = [];
  private sweptRingMesh!: THREE.Mesh;
  private hubHitMesh!: THREE.Mesh;
  private windParticlesMesh!: THREE.InstancedMesh;
  private windParticles: WindParticle[] = [];
  private powerColumnFill!: THREE.Mesh;
  private powerColumnMat!: THREE.MeshStandardMaterial;
  private powerCapGlow!: THREE.Mesh;
  private windHandleGroup = new THREE.Group();
  private windHandleHitMesh!: THREE.Mesh;
  private windHandleRing!: THREE.Mesh;
  private rotorAngle = 0;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private dragPlane = new THREE.Plane();
  private dragIntersect = new THREE.Vector3();
  private pointerDownOnCanvas = false;
  private dragTarget: 'none' | 'tray' | 'wind-handle' | 'wind-hub' = 'none';
  private dragOffsetY = 0;
  private dragStartX = 0;
  private dragStartWindSpeed = 10;

  // Reusable helpers
  private dummy = new THREE.Object3D();
  private tempVec = new THREE.Vector3();
  private animId = 0;
  private lastFrameTime = performance.now();
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: FluidImpulseConfig,
    callbacks: FluidImpulseSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    const initialSolved = solveFluidImpulse(this.config);
    this.trayHeightM = initialSolved.fountain.hEqM;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 12,
    });
    this.maxAnisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    const initialPresets =
      this.config.mode === 'fountain' ? FOUNTAIN_CAMERA_PRESETS : WIND_CAMERA_PRESETS;
    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      initialPresets,
      'front',
      {
        minDistance: 4.5,
        maxDistance: 32,
        minHorizontalHalfSpan: 4.2,
      }
    );

    this.buildSharedBase();
    this.buildFountainApparatus();
    this.buildWindTurbineApparatus();
    this.applyModeVisibility();
    this.syncFountainVisuals(0);
    this.syncWindVisuals(0);

    this.bindEvents();
    this.emitState(true);
    this.lastFrameTime = performance.now();
    this.animate();
  }

  private buildSharedBase(): void {
    // Sleek laboratory platform base
    const baseW = 9.2;
    const baseD = 4.6;
    const baseH = BASE_TOP_Y;

    const baseGeo = new THREE.BoxGeometry(baseW, baseH, baseD);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#e8e4dc',
      roughness: 0.72,
      metalness: 0.06,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = baseH / 2;
    baseMesh.receiveShadow = true;
    baseMesh.castShadow = true;
    this.stage.scene.add(baseMesh);

    // Subtle brushed chamfer trim
    const trimMesh = new THREE.Mesh(
      new THREE.BoxGeometry(baseW + 0.06, 0.045, baseD + 0.06),
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.4,
        metalness: 0.35,
      })
    );
    trimMesh.position.y = baseH - 0.02;
    trimMesh.receiveShadow = true;
    this.stage.scene.add(trimMesh);

    // Dedicated 1:1 aspect ratio front nameplate plaque (ONLY title!)
    const plaqueW = 2.6;
    const plaqueH = 0.28;
    const plaqueTex = createNameplateTexture(plaqueW, plaqueH, this.maxAnisotropy);
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(plaqueW, plaqueH, 0.04),
      [
        new THREE.MeshStandardMaterial({ color: '#1f2631', roughness: 0.4, metalness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: '#1f2631', roughness: 0.4, metalness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: '#1f2631', roughness: 0.4, metalness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: '#1f2631', roughness: 0.4, metalness: 0.5 }),
        new THREE.MeshStandardMaterial({
          map: plaqueTex,
          roughness: 0.36,
          metalness: 0.22,
        }),
        new THREE.MeshStandardMaterial({ color: '#1f2631', roughness: 0.4, metalness: 0.5 }),
      ]
    );
    plaque.position.set(0, baseH / 2, baseD / 2 + 0.015);
    this.stage.scene.add(plaque);
  }

  private buildFountainApparatus(): void {
    this.stage.scene.add(this.fountainGroup);

    // Circular stainless catch basin on top of base
    const basinOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.85, 0.24, 48, 1, true),
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.32,
        metalness: 0.72,
        side: THREE.DoubleSide,
      })
    );
    basinOuter.position.y = BASE_TOP_Y + 0.12;
    basinOuter.castShadow = true;
    basinOuter.receiveShadow = true;
    this.fountainGroup.add(basinOuter);

    const basinRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.04, 16, 48),
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.25,
        metalness: 0.85,
      })
    );
    basinRim.rotation.x = Math.PI / 2;
    basinRim.position.y = BASE_TOP_Y + 0.24;
    this.fountainGroup.add(basinRim);

    // Translucent water pool surface inside basin
    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(1.72, 1.72, 0.06, 48),
      new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        roughness: 0.12,
        metalness: 0.02,
        transmission: 0.58,
        thickness: 0.4,
        transparent: true,
        opacity: 0.78,
      })
    );
    pool.position.y = BASE_TOP_Y + 0.13;
    pool.receiveShadow = true;
    this.fountainGroup.add(pool);

    // Brass / steel vertical nozzle assembly
    const nozzleBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.38, 0.32, 32),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.78 })
    );
    nozzleBase.position.y = BASE_TOP_Y + 0.16;
    nozzleBase.castShadow = true;
    this.fountainGroup.add(nozzleBase);

    const nozzleCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.22, 0.34, 32),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.28, metalness: 0.82 })
    );
    nozzleCone.position.y = BASE_TOP_Y + 0.46;
    nozzleCone.castShadow = true;
    this.fountainGroup.add(nozzleCone);

    // Vertical graduated ruler stand (x = -2.35)
    const rulerH = FOUNTAIN_LIMITS.maxRulerHeightM * WORLD_PER_METER; // 6.50
    const rulerW = 0.58;
    const rulerTex = createHeightRulerTexture(
      rulerW,
      rulerH,
      FOUNTAIN_LIMITS.maxRulerHeightM,
      this.maxAnisotropy
    );

    const rulerStand = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.12, 0.62),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.6 })
    );
    rulerStand.position.set(-2.35, BASE_TOP_Y + 0.06, 0);
    rulerStand.castShadow = true;
    this.fountainGroup.add(rulerStand);

    const rulerBoard = new THREE.Mesh(
      new THREE.BoxGeometry(rulerW, rulerH, 0.07),
      [
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4, metalness: 0.3 }),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4, metalness: 0.3 }),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4, metalness: 0.3 }),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4, metalness: 0.3 }),
        new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.45, metalness: 0.05 }),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4, metalness: 0.3 }),
      ]
    );
    // Align 0 m tick with NOZZLE_TIP_Y
    rulerBoard.position.set(-2.35, NOZZLE_TIP_Y + rulerH / 2 - 0.07, 0);
    rulerBoard.castShadow = true;
    this.fountainGroup.add(rulerBoard);

    // Equilibrium height indicator bar on the ruler
    this.eqMarkerLine = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.026, 0.026),
      new THREE.MeshStandardMaterial({
        color: '#059669',
        emissive: '#059669',
        emissiveIntensity: 0.35,
        roughness: 0.3,
      })
    );
    this.eqMarkerLine.position.set(-1.12, NOZZLE_TIP_Y, 0.06);
    this.fountainGroup.add(this.eqMarkerLine);

    // Tapered translucent water column (updated dynamically each frame)
    this.waterColumnBaseGeo = new THREE.CylinderGeometry(1, 1, 1, 28, 22, true);
    this.waterColumnBasePos = new Float32Array(
      this.waterColumnBaseGeo.attributes.position.array
    );
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.14,
      roughness: 0.08,
      metalness: 0.02,
      transmission: 0.55,
      thickness: 0.6,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    this.waterColumnMesh = new THREE.Mesh(this.waterColumnBaseGeo, waterMat);
    this.fountainGroup.add(this.waterColumnMesh);

    // Animated rising droplets inside/along jet
    const dropletCount = 48;
    this.jetDropletsMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.036, 10, 10),
      new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 0.3,
        roughness: 0.12,
        transparent: true,
        opacity: 0.85,
      }),
      dropletCount
    );
    for (let i = 0; i < dropletCount; i++) {
      this.jetDroplets.push({
        phase: i / dropletCount,
        radialOffset: (Math.random() - 0.5) * 0.75,
        angle: Math.random() * Math.PI * 2,
        size: 0.7 + Math.random() * 0.65,
      });
    }
    this.fountainGroup.add(this.jetDropletsMesh);

    // Radial splash / vertical rebound particles
    const splashCount = 120;
    this.splashMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.035, 8, 8),
      new THREE.MeshStandardMaterial({
        color: '#7dd3fc',
        emissive: '#0284c7',
        emissiveIntensity: 0.22,
        roughness: 0.15,
        transparent: true,
        opacity: 0.82,
      }),
      splashCount
    );
    for (let i = 0; i < splashCount; i++) {
      this.splashParticles.push({
        pos: new THREE.Vector3(0, NOZZLE_TIP_Y, 0),
        vel: new THREE.Vector3(),
        age: Math.random() * 0.6,
        life: 0.35 + Math.random() * 0.45,
        size: 0.6 + Math.random() * 0.75,
      });
    }
    this.fountainGroup.add(this.splashMesh);

    // Horizontal circular tray (directly draggable vertically!)
    const trayR = 0.88;
    const trayH = 0.14;
    this.trayRimMat = new THREE.MeshStandardMaterial({
      map: createTrayRimTexture(trayR, trayH, this.config.trayMassKg, this.maxAnisotropy),
      roughness: 0.38,
      metalness: 0.35,
    });
    this.lastRenderedMassKg = this.config.trayMassKg;

    const topMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.28,
      metalness: 0.68,
    });
    const bottomMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.35,
      metalness: 0.62,
    });
    this.trayRimMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(trayR, trayR, trayH, 48),
      [this.trayRimMat, topMat, bottomMat]
    );
    this.trayRimMesh.position.y = trayH / 2;
    this.trayRimMesh.castShadow = true;
    this.trayRimMesh.receiveShadow = true;
    this.trayGroup.add(this.trayRimMesh);

    // Subtle concentric grip ring on top of tray
    const topCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.08, 32),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.32, metalness: 0.75 })
    );
    topCap.position.y = trayH + 0.04;
    topCap.castShadow = true;
    this.trayGroup.add(topCap);

    // Drag hover highlight ring
    this.trayHoverRing = new THREE.Mesh(
      new THREE.TorusGeometry(trayR + 0.07, 0.022, 12, 48),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#0284c7',
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.trayHoverRing.rotation.x = Math.PI / 2;
    this.trayHoverRing.position.y = trayH / 2;
    this.trayGroup.add(this.trayHoverRing);

    // Water impact shimmer ring under tray
    this.impactGlowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.12, 0.44, 32),
      new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    this.impactGlowRing.rotation.x = Math.PI / 2;
    this.impactGlowRing.position.y = -0.01;
    this.trayGroup.add(this.impactGlowRing);

    // Generous invisible raycast hit volume for effortless grabbing
    this.trayHitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(trayR + 0.25, trayR + 0.25, 0.55, 24),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.trayHitMesh.position.y = trayH / 2;
    this.trayGroup.add(this.trayHitMesh);

    this.fountainGroup.add(this.trayGroup);

    // Force vectors
    this.fImpactArrow = createForceArrow('#0284c7');
    this.gravityArrow = createForceArrow('#e11d48');
    this.fountainGroup.add(this.fImpactArrow.group);
    this.fountainGroup.add(this.gravityArrow.group);
  }

  private buildWindTurbineApparatus(): void {
    this.stage.scene.add(this.windGroup);

    // Turbine mounted at x = -0.75, slightly angled toward viewer for crisp 3/4 view
    this.turbineAssembly.position.set(-0.75, BASE_TOP_Y, -0.15);
    this.turbineAssembly.rotation.y = 0.42; // 24 deg toward camera so blades & streamlines both read clearly
    this.windGroup.add(this.turbineAssembly);

    // Tower foundation flange
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.46, 0.16, 32),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.4, metalness: 0.7 })
    );
    flange.position.y = 0.08;
    flange.castShadow = true;
    this.turbineAssembly.add(flange);

    // Tapered white satin tower
    const towerH = 3.65;
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.24, towerH, 32),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.32, metalness: 0.18 })
    );
    tower.position.y = 0.16 + towerH / 2;
    tower.castShadow = true;
    tower.receiveShadow = true;
    this.turbineAssembly.add(tower);

    // Streamlined nacelle at top of tower
    const hubY = 0.16 + towerH;
    const nacelle = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.21, 0.72, 12, 24),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.28, metalness: 0.25 })
    );
    nacelle.rotation.z = Math.PI / 2;
    nacelle.position.set(0.16, hubY, 0);
    nacelle.castShadow = true;
    this.turbineAssembly.add(nacelle);

    // Tail fin on nacelle
    const tailFin = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.28, 0.04),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.35, metalness: 0.2 })
    );
    tailFin.position.set(0.62, hubY + 0.16, 0);
    tailFin.castShadow = true;
    this.turbineAssembly.add(tailFin);

    // Rotor group positioned at front (-X) of nacelle
    this.rotorGroup.position.set(-0.32, hubY, 0);
    this.turbineAssembly.add(this.rotorGroup);

    // Nose cone hub
    const noseCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.42, 28),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.25, metalness: 0.32 })
    );
    noseCone.rotation.z = Math.PI / 2;
    noseCone.position.x = -0.18;
    noseCone.castShadow = true;
    this.rotorGroup.add(noseCone);

    // Invisible hit sphere on rotor hub so user can also drag the hub horizontally to adjust wind speed
    this.hubHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.rotorGroup.add(this.hubHitMesh);

    // 3 sculpted airfoil blades (scaled dynamically by bladeRadius R)
    const bladeMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.24,
      metalness: 0.12,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      roughness: 0.32,
      metalness: 0.15,
    });

    for (let i = 0; i < 3; i++) {
      const bladeHolder = new THREE.Group();
      bladeHolder.rotation.x = (i * Math.PI * 2) / 3;

      const bladePivot = new THREE.Group();
      // Tapered airfoil body (unit length 1.0 along +Y, scaled later)
      const mainBody = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.86, 0.16), bladeMat);
      mainBody.position.y = 0.46;
      mainBody.rotation.y = 0.22; // aerodynamic pitch twist
      mainBody.castShadow = true;
      bladePivot.add(mainBody);

      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.14, 0.095), tipMat);
      tip.position.y = 0.93;
      tip.rotation.y = 0.22;
      tip.castShadow = true;
      bladePivot.add(tip);

      bladeHolder.add(bladePivot);
      this.rotorGroup.add(bladeHolder);
      this.bladeMeshes.push(bladePivot);
    }

    // Swept area visual ring (S = π R²)
    this.sweptRingMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.016, 12, 64),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#0284c7',
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.45,
      })
    );
    this.sweptRingMesh.rotation.y = Math.PI / 2;
    this.sweptRingMesh.position.set(-0.32, hubY, 0);
    this.turbineAssembly.add(this.sweptRingMesh);

    // Animated 3D wind streamlines / airflow streaks
    const windCount = 96;
    this.windParticlesMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.014, 0.014, 1, 6),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.55,
      }),
      windCount
    );
    for (let i = 0; i < windCount; i++) {
      this.windParticles.push({
        x: -5.2 + Math.random() * 10.0,
        y: 1.4 + Math.random() * 4.6,
        z: -2.0 + Math.random() * 3.6,
        speedMul: 0.8 + Math.random() * 0.45,
        length: 0.45 + Math.random() * 0.65,
      });
    }
    this.windGroup.add(this.windParticlesMesh);

    // Glowing Power Meter Column on the right (x = 3.15)
    const meterGroup = new THREE.Group();
    meterGroup.position.set(3.15, BASE_TOP_Y, 0.0);
    this.windGroup.add(meterGroup);

    const meterPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.54, 0.22, 32),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.7 })
    );
    meterPedestal.position.y = 0.11;
    meterPedestal.castShadow = true;
    meterGroup.add(meterPedestal);

    const colHeight = 4.2;
    // Outer translucent glass tube
    const glassTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, colHeight, 32, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: '#f8fafc',
        roughness: 0.08,
        metalness: 0.05,
        transmission: 0.72,
        thickness: 0.15,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    glassTube.position.y = 0.22 + colHeight / 2;
    meterGroup.add(glassTube);

    const topCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.12, 32),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.75 })
    );
    topCap.position.y = 0.22 + colHeight + 0.06;
    meterGroup.add(topCap);

    // Inner glowing power bar
    this.powerColumnMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.1,
    });
    this.powerColumnFill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 1, 28),
      this.powerColumnMat
    );
    this.powerColumnFill.position.y = 0.22;
    meterGroup.add(this.powerColumnFill);

    this.powerCapGlow = new THREE.Mesh(
      new THREE.TorusGeometry(0.25, 0.024, 10, 32),
      new THREE.MeshBasicMaterial({ color: '#6ee7b7' })
    );
    this.powerCapGlow.rotation.x = Math.PI / 2;
    meterGroup.add(this.powerCapGlow);

    // 1:1 aspect ratio kW scale plaque right next to the tube
    const scaleW = 0.58;
    const scaleTex = createPowerScaleTexture(
      scaleW,
      colHeight,
      POWER_METER_MAX_KW,
      this.maxAnisotropy
    );
    const scaleBoard = new THREE.Mesh(
      new THREE.BoxGeometry(scaleW, colHeight, 0.05),
      [
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ map: scaleTex, roughness: 0.45 }),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 }),
      ]
    );
    scaleBoard.position.set(0.64, 0.22 + colHeight / 2, 0);
    scaleBoard.castShadow = true;
    meterGroup.add(scaleBoard);

    // Interactive 3D Wind Speed Slider Rail on front of base (z = 1.48)
    const railW = WIND_RAIL_HALF_SPAN * 2 + 0.56;
    const railH = 0.26;
    const railTex = createWindRailTexture(railW, railH, this.maxAnisotropy);
    const railMesh = new THREE.Mesh(
      new THREE.BoxGeometry(railW, railH, 0.16),
      [
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ map: railTex, roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 }),
      ]
    );
    railMesh.position.set(-0.75, BASE_TOP_Y + railH / 2, 1.48);
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    this.windGroup.add(railMesh);

    // Draggable wind-vane handle gliding along the rail
    this.windHandleGroup.position.set(-0.75, BASE_TOP_Y + railH, 1.48);
    const handleCarriage = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.16, 0.26),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.28, metalness: 0.35 })
    );
    handleCarriage.position.y = 0.08;
    handleCarriage.castShadow = true;
    this.windHandleGroup.add(handleCarriage);

    const vanePost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.36, 16),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.3, metalness: 0.8 })
    );
    vanePost.position.y = 0.32;
    this.windHandleGroup.add(vanePost);

    // Sleek wind arrow vane on top of handle
    const vaneArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.28, 16),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.25, metalness: 0.3 })
    );
    vaneArrow.rotation.z = -Math.PI / 2;
    vaneArrow.position.set(0.08, 0.5, 0);
    vaneArrow.castShadow = true;
    this.windHandleGroup.add(vaneArrow);

    this.windHandleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.018, 10, 32),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#0284c7',
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0,
      })
    );
    this.windHandleRing.rotation.x = Math.PI / 2;
    this.windHandleRing.position.y = 0.08;
    this.windHandleGroup.add(this.windHandleRing);

    this.windHandleHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.78, 0.65),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.windHandleHitMesh.position.y = 0.32;
    this.windHandleGroup.add(this.windHandleHitMesh);

    this.windGroup.add(this.windHandleGroup);
  }

  private applyModeVisibility(): void {
    const isFountain = this.config.mode === 'fountain';
    this.fountainGroup.visible = isFountain;
    this.windGroup.visible = !isFountain;
  }

  private rebuildCameraPresetsForMode(): void {
    const presets =
      this.config.mode === 'fountain' ? FOUNTAIN_CAMERA_PRESETS : WIND_CAMERA_PRESETS;
    this.cameraRig.dispose();
    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      presets,
      'front',
      {
        minDistance: 4.5,
        maxDistance: 32,
        minHorizontalHalfSpan: 4.2,
      }
    );
  }

  public updateConfig(next: FluidImpulseConfig): void {
    const modeChanged = next.mode !== this.config.mode;
    const massChanged = Math.abs(next.trayMassKg - this.lastRenderedMassKg) > 0.01;
    this.config = { ...next };

    if (massChanged) {
      const oldMap = this.trayRimMat.map;
      this.trayRimMat.map = createTrayRimTexture(
        0.88,
        0.14,
        this.config.trayMassKg,
        this.maxAnisotropy
      );
      this.trayRimMat.needsUpdate = true;
      oldMap?.dispose();
      this.lastRenderedMassKg = this.config.trayMassKg;
    }

    if (modeChanged) {
      this.applyModeVisibility();
      this.rebuildCameraPresetsForMode();
    }

    this.emitState(true);
  }

  public setCameraPreset(presetId: FluidCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public resetToEquilibrium(): void {
    const solved = solveFluidImpulse(this.config);
    this.trayHeightM = solved.fountain.hEqM;
    this.trayVelMs = 0;
    this.emitState(true);
  }

  private heightToWorldY(hM: number): number {
    return NOZZLE_TIP_Y + hM * WORLD_PER_METER;
  }

  private worldYToHeight(worldY: number): number {
    return (worldY - NOZZLE_TIP_Y) / WORLD_PER_METER;
  }

  private syncFountainVisuals(dt: number): void {
    const tel = solveFluidImpulse(this.config, this.trayHeightM, this.trayVelMs).fountain;
    const trayWorldY = this.heightToWorldY(tel.trayHeightM);
    this.trayGroup.position.y = trayWorldY;

    // Equilibrium marker bar
    this.eqMarkerLine.visible = tel.canLift && this.config.showVectors;
    this.eqMarkerLine.position.y = this.heightToWorldY(tel.hEqM);

    // Water jet top height (clipped by tray bottom if tray is below h_max)
    const jetTopH = Math.min(tel.trayHeightM, tel.hMaxM);
    const jetWorldH = Math.max(0.01, jetTopH * WORLD_PER_METER);
    const baseRadius = 0.055 + Math.sqrt(this.config.areaCm2) * 0.028;

    // Update tapered water column geometry (continuity S₁ v₁ = S v₀ -> r₁ = r₀ √(v₀/v₁))
    const posAttr = this.waterColumnBaseGeo.attributes.position as THREE.BufferAttribute;
    const baseArr = this.waterColumnBasePos;
    const arr = posAttr.array as Float32Array;
    const phase = this.elapsedTime * (this.config.v0 * 1.4);

    for (let i = 0; i < posAttr.count; i++) {
      const ix = i * 3;
      const bx = baseArr[ix];
      const by = baseArr[ix + 1]; // -0.5 .. +0.5
      const bz = baseArr[ix + 2];
      const u = by + 0.5; // 0 (nozzle) .. 1 (top)
      const hLocal = u * jetTopH;
      const vLocal = Math.max(1.2, computeJetSpeedAtHeight(this.config.v0, hLocal));
      const rScale = Math.min(2.15, Math.sqrt(this.config.v0 / vLocal));
      const ripple = 1 + 0.045 * Math.sin(u * 18 - phase);
      const r = baseRadius * rScale * ripple;

      arr[ix] = bx * r;
      arr[ix + 1] = NOZZLE_TIP_Y + u * jetWorldH;
      arr[ix + 2] = bz * r;
    }
    posAttr.needsUpdate = true;
    this.waterColumnBaseGeo.computeVertexNormals();
    this.waterColumnMesh.visible = jetTopH > 0.03;

    // Rising water droplets inside jet
    const jetSpeedNorm = this.config.v0 / Math.max(1.2, jetTopH + 0.8);
    for (let i = 0; i < this.jetDroplets.length; i++) {
      const d = this.jetDroplets[i];
      d.phase = (d.phase + dt * Math.min(2.8, jetSpeedNorm * 0.45)) % 1;
      if (jetTopH <= 0.05) {
        this.dummy.scale.setScalar(0.0001);
      } else {
        const hLocal = d.phase * jetTopH;
        const vLocal = Math.max(1.2, computeJetSpeedAtHeight(this.config.v0, hLocal));
        const rLocal = baseRadius * Math.min(2.1, Math.sqrt(this.config.v0 / vLocal));
        const rad = rLocal * (0.45 + 0.55 * Math.abs(d.radialOffset));
        this.dummy.position.set(
          Math.cos(d.angle) * rad,
          NOZZLE_TIP_Y + hLocal * WORLD_PER_METER,
          Math.sin(d.angle) * rad
        );
        this.dummy.scale.set(d.size, d.size * 1.45, d.size);
      }
      this.dummy.updateMatrix();
      this.jetDropletsMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.jetDropletsMesh.instanceMatrix.needsUpdate = true;

    // Impact glow ring under tray
    const isHitting = tel.v1Ms > 0.2 && tel.trayHeightM > 0.04;
    this.impactGlowRing.visible = isHitting;
    if (isHitting) {
      const pulse = 1 + 0.1 * Math.sin(this.elapsedTime * 18);
      this.impactGlowRing.scale.setScalar(pulse);
    }

    // Radial splash (k = 1) vs vertical downward rebound (k = 2) particles
    const isRebound = this.config.collisionMode === 'rebound';
    for (let i = 0; i < this.splashParticles.length; i++) {
      const p = this.splashParticles[i];
      p.age += dt;
      if (p.age >= p.life || !isHitting || p.pos.y < BASE_TOP_Y + 0.15) {
        p.age = 0;
        p.life = 0.42 + Math.random() * 0.45;
        const ang = Math.random() * Math.PI * 2;
        const spawnR = 0.08 + Math.random() * 0.14;
        p.pos.set(Math.cos(ang) * spawnR, trayWorldY - 0.02, Math.sin(ang) * spawnR);

        if (isRebound) {
          // Vertical downward rebound at ~ -v₁
          const downSpeed = (1.6 + tel.v1Ms * 0.36) * (0.85 + Math.random() * 0.3);
          const spread = 0.42 + Math.random() * 0.38;
          p.vel.set(Math.cos(ang) * spread, -downSpeed, Math.sin(ang) * spread);
        } else {
          // Horizontal radial splash (v_y' = 0)
          const radialSpeed = (1.15 + tel.v1Ms * 0.24) * (0.75 + Math.random() * 0.45);
          p.vel.set(Math.cos(ang) * radialSpeed, -0.08, Math.sin(ang) * radialSpeed);
        }
      } else {
        p.vel.y -= GRAVITY * WORLD_PER_METER * dt;
        p.pos.addScaledVector(p.vel, dt);
      }

      if (!isHitting) {
        this.dummy.scale.setScalar(0.0001);
      } else {
        const fade = Math.max(0.15, 1 - p.age / p.life);
        this.dummy.position.copy(p.pos);
        this.dummy.scale.setScalar(p.size * fade);
      }
      this.dummy.updateMatrix();
      this.splashMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.splashMesh.instanceMatrix.needsUpdate = true;

    // Force vectors on tray
    if (this.config.showVectors) {
      const fScale = 0.036;
      const fImpLen = Math.min(2.6, tel.impactForceN * fScale);
      const gLen = Math.min(2.6, tel.weightN * fScale);
      this.fImpactArrow.setVector(
        new THREE.Vector3(-0.22, trayWorldY + 0.16, 0),
        1,
        fImpLen
      );
      this.gravityArrow.setVector(
        new THREE.Vector3(0.22, trayWorldY - 0.02, 0),
        -1,
        gLen
      );
    } else {
      this.fImpactArrow.group.visible = false;
      this.gravityArrow.group.visible = false;
    }
  }

  private syncWindVisuals(dt: number): void {
    const tel = solveFluidImpulse(this.config).wind;

    // Scale blades & swept area ring smoothly with bladeRadius R (2..10 m -> 0.82..2.25 world units)
    const worldR = 0.6 + (this.config.bladeRadius / WIND_LIMITS.radiusMaxM) * 1.65;
    for (const blade of this.bladeMeshes) {
      blade.scale.set(1, worldR, 0.85 + (this.config.bladeRadius / 10) * 0.4);
    }
    this.sweptRingMesh.scale.setScalar(worldR);
    this.sweptRingMesh.visible = this.config.showVectors;

    // Realistic angular velocity (tip-speed ratio ~ 4.2, capped for crisp visibility)
    const omega = (this.config.windSpeed / Math.max(2.2, this.config.bladeRadius)) * 2.1;
    this.rotorAngle -= omega * dt;
    this.rotorGroup.rotation.x = this.rotorAngle;

    // Wind handle position along front rail
    const vNorm =
      (this.config.windSpeed - WIND_LIMITS.vMin) /
      (WIND_LIMITS.vMax - WIND_LIMITS.vMin);
    this.windHandleGroup.position.x = -0.75 + (vNorm * 2 - 1) * WIND_RAIL_HALF_SPAN;

    // Animated wind streamlines moving along +X
    const flowSpeed = 1.4 + this.config.windSpeed * 0.55;
    for (let i = 0; i < this.windParticles.length; i++) {
      const wp = this.windParticles[i];
      wp.x += flowSpeed * wp.speedMul * dt;
      if (wp.x > 4.6) {
        wp.x = -5.4 - Math.random() * 1.2;
        wp.y = 1.3 + Math.random() * 4.7;
        wp.z = -2.0 + Math.random() * 3.6;
      }
      this.dummy.position.set(wp.x, wp.y, wp.z);
      this.dummy.rotation.set(0, 0, Math.PI / 2);
      const streakLen = wp.length * (0.65 + (this.config.windSpeed / WIND_LIMITS.vMax) * 1.15);
      this.dummy.scale.set(1, streakLen, 1);
      this.dummy.updateMatrix();
      this.windParticlesMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.windParticlesMesh.instanceMatrix.needsUpdate = true;

    // Glowing Power Meter Column (rises cubically with v³!)
    const colMaxH = 4.02;
    const powerFrac = Math.min(1, Math.max(0.015, tel.electricPowerKW / POWER_METER_MAX_KW));
    const fillH = powerFrac * colMaxH;
    this.powerColumnFill.scale.set(1, fillH, 1);
    this.powerColumnFill.position.y = 0.22 + fillH / 2;
    this.powerCapGlow.position.y = 0.22 + fillH;

    // Smooth semantic color shift from cool cyan -> vibrant emerald -> warm amber at high output
    const color = new THREE.Color();
    if (powerFrac < 0.45) {
      color.lerpColors(new THREE.Color('#0ea5e9'), new THREE.Color('#10b981'), powerFrac / 0.45);
    } else {
      color.lerpColors(
        new THREE.Color('#10b981'),
        new THREE.Color('#f59e0b'),
        (powerFrac - 0.45) / 0.55
      );
    }
    this.powerColumnMat.color.copy(color);
    this.powerColumnMat.emissive.copy(color);
    this.powerColumnMat.emissiveIntensity = 0.45 + powerFrac * 0.75;
  }

  private projectLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const isFountain = this.config.mode === 'fountain';

    if (isFountain) {
      const tel = solveFluidImpulse(this.config, this.trayHeightM, this.trayVelMs).fountain;
      const trayY = this.heightToWorldY(tel.trayHeightM);
      const showVec = this.config.showVectors;
      const fScale = 0.036;
      const fImpLen = Math.min(2.6, tel.impactForceN * fScale);
      const gLen = Math.min(2.6, tel.weightN * fScale);

      this.callbacks.onLabels({
        fImpact:
          showVec && fImpLen > 0.1
            ? projectWorldToScreen(
                this.tempVec.set(-0.62, trayY + 0.16 + fImpLen + 0.15, 0),
                cam,
                el
              )
            : hiddenPoint(),
        gravity: showVec
          ? projectWorldToScreen(
              this.tempVec.set(0.62, Math.max(BASE_TOP_Y + 0.2, trayY - gLen - 0.18), 0),
              cam,
              el
            )
          : hiddenPoint(),
        trayHeight: projectWorldToScreen(this.tempVec.set(1.26, trayY + 0.08, 0), cam, el),
        eqHeight:
          showVec && tel.canLift && Math.abs(tel.trayHeightM - tel.hEqM) > 0.28
            ? projectWorldToScreen(
                this.tempVec.set(-1.35, this.heightToWorldY(tel.hEqM) + 0.16, 0.1),
                cam,
                el
              )
            : hiddenPoint(),
        nozzleSpeed: showVec
          ? projectWorldToScreen(this.tempVec.set(0.75, NOZZLE_TIP_Y - 0.1, 0), cam, el)
          : hiddenPoint(),
        windSpeed: hiddenPoint(),
        sweptRadius: hiddenPoint(),
        powerMeter: hiddenPoint(),
      });
    } else {
      const worldR = 0.6 + (this.config.bladeRadius / WIND_LIMITS.radiusMaxM) * 1.65;
      const tel = solveFluidImpulse(this.config).wind;
      const colMaxH = 4.02;
      const powerFrac = Math.min(1, Math.max(0.015, tel.electricPowerKW / POWER_METER_MAX_KW));
      const fillTopY = BASE_TOP_Y + 0.22 + powerFrac * colMaxH;

      this.callbacks.onLabels({
        fImpact: hiddenPoint(),
        gravity: hiddenPoint(),
        trayHeight: hiddenPoint(),
        eqHeight: hiddenPoint(),
        nozzleSpeed: hiddenPoint(),
        windSpeed: projectWorldToScreen(
          this.tempVec.set(
            this.windHandleGroup.position.x,
            BASE_TOP_Y + 1.02,
            1.48
          ),
          cam,
          el
        ),
        sweptRadius: this.config.showVectors
          ? projectWorldToScreen(
              this.tempVec.set(-1.05, BASE_TOP_Y + 3.81 + worldR * 0.82, 0.35),
              cam,
              el
            )
          : hiddenPoint(),
        powerMeter: projectWorldToScreen(
          this.tempVec.set(3.15, Math.min(BASE_TOP_Y + 4.75, fillTopY + 0.35), 0.2),
          cam,
          el
        ),
      });
    }
  }

  private emitState(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryPush < 50) return;
    this.lastTelemetryPush = now;
    const tel = solveFluidImpulse(this.config, this.trayHeightM, this.trayVelMs);
    this.callbacks.onTelemetry(tel);
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    if (this.config.mode === 'fountain') {
      const hits = this.raycaster.intersectObjects([this.trayHitMesh, this.trayRimMesh], false);
      if (hits.length > 0) {
        this.dragTarget = 'tray';
        this.cameraRig.setEnabled(false);
        this.stage.renderer.domElement.style.cursor = 'grabbing';

        // Vertical drag plane facing camera through x = 0, z = 0
        const camDir = new THREE.Vector3();
        this.stage.camera.getWorldDirection(camDir);
        camDir.y = 0;
        if (camDir.lengthSq() < 1e-4) camDir.set(0, 0, -1);
        camDir.normalize();
        this.dragPlane.setFromNormalAndCoplanarPoint(camDir, new THREE.Vector3(0, 0, 0));

        if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
          this.dragOffsetY = this.trayGroup.position.y - this.dragIntersect.y;
        } else {
          this.dragOffsetY = 0;
        }
        (this.trayHoverRing.material as THREE.MeshStandardMaterial).opacity = 0.85;
      }
    } else {
      const handleHits = this.raycaster.intersectObject(this.windHandleHitMesh, false);
      const hubHits = this.raycaster.intersectObject(this.hubHitMesh, false);
      if (handleHits.length > 0) {
        this.dragTarget = 'wind-handle';
        this.cameraRig.setEnabled(false);
        this.stage.renderer.domElement.style.cursor = 'grabbing';
        this.dragPlane.setFromNormalAndCoplanarPoint(
          new THREE.Vector3(0, 0, 1),
          new THREE.Vector3(0, 0, 1.48)
        );
        (this.windHandleRing.material as THREE.MeshStandardMaterial).opacity = 0.85;
      } else if (hubHits.length > 0) {
        this.dragTarget = 'wind-hub';
        this.cameraRig.setEnabled(false);
        this.stage.renderer.domElement.style.cursor = 'grabbing';
        this.dragStartX = e.clientX;
        this.dragStartWindSpeed = this.config.windSpeed;
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    if (this.dragTarget === 'tray') {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
        const targetWorldY = this.dragIntersect.y + this.dragOffsetY;
        const hM = Math.max(
          0,
          Math.min(FOUNTAIN_LIMITS.maxRulerHeightM - 0.3, this.worldYToHeight(targetWorldY))
        );
        this.trayHeightM = hM;
        this.trayVelMs = 0;
        this.emitState(true);
      }
      return;
    }

    if (this.dragTarget === 'wind-handle') {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
        const localX = this.dragIntersect.x - -0.75;
        const frac = THREE.MathUtils.clamp(
          (localX + WIND_RAIL_HALF_SPAN) / (WIND_RAIL_HALF_SPAN * 2),
          0,
          1
        );
        const rawV = WIND_LIMITS.vMin + frac * (WIND_LIMITS.vMax - WIND_LIMITS.vMin);
        const snappedV = Math.round(rawV * 2) / 2;
        if (Math.abs(snappedV - this.config.windSpeed) >= 0.05) {
          this.config.windSpeed = snappedV;
          this.callbacks.onConfigChange({ windSpeed: snappedV });
          this.emitState(true);
        }
      }
      return;
    }

    if (this.dragTarget === 'wind-hub') {
      const dx = e.clientX - this.dragStartX;
      const rawV = THREE.MathUtils.clamp(
        this.dragStartWindSpeed + dx * 0.045,
        WIND_LIMITS.vMin,
        WIND_LIMITS.vMax
      );
      const snappedV = Math.round(rawV * 2) / 2;
      if (Math.abs(snappedV - this.config.windSpeed) >= 0.05) {
        this.config.windSpeed = snappedV;
        this.callbacks.onConfigChange({ windSpeed: snappedV });
        this.emitState(true);
      }
      return;
    }

    // Hover feedback when not dragging
    if (this.config.mode === 'fountain') {
      const hits = this.raycaster.intersectObjects([this.trayHitMesh, this.trayRimMesh], false);
      const hovering = hits.length > 0;
      this.stage.renderer.domElement.style.cursor = hovering ? 'grab' : 'default';
      (this.trayHoverRing.material as THREE.MeshStandardMaterial).opacity = hovering ? 0.55 : 0;
    } else {
      const hits = this.raycaster.intersectObjects(
        [this.windHandleHitMesh, this.hubHitMesh],
        false
      );
      const hovering = hits.length > 0;
      this.stage.renderer.domElement.style.cursor = hovering ? 'grab' : 'default';
      (this.windHandleRing.material as THREE.MeshStandardMaterial).opacity = hovering ? 0.55 : 0;
    }
  };

  private onPointerUp = (): void => {
    if (!this.pointerDownOnCanvas && this.dragTarget === 'none') return;
    this.pointerDownOnCanvas = false;
    if (this.dragTarget !== 'none') {
      this.dragTarget = 'none';
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'default';
      (this.trayHoverRing.material as THREE.MeshStandardMaterial).opacity = 0;
      (this.windHandleRing.material as THREE.MeshStandardMaterial).opacity = 0;
    }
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

  private animate = (): void => {
    if (this.disposed) return;
    this.animId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.elapsedTime += dt;

    if (this.config.mode === 'fountain') {
      if (this.dragTarget !== 'tray') {
        const next = stepFountainTrayODE(this.trayHeightM, this.trayVelMs, dt, this.config);
        this.trayHeightM = next.h;
        this.trayVelMs = next.v;
      }
      this.syncFountainVisuals(dt);
      this.emitState(false);
    } else {
      this.syncWindVisuals(dt);
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.projectLabels();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
