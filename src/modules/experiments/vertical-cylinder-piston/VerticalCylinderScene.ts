import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  clampHeight,
  computeEquilibriumHeight,
  evaluateCylinderState,
  getEffectiveSpringK,
  getEffectiveTemperature,
  stepPistonDynamics,
} from './physics';
import {
  createBrassWeightSideTexture,
  createCylinderNameplateTexture,
  createHeightRulerTexture,
} from './textures';
import {
  CYLINDER_CAMERA_PRESETS,
  CYLINDER_INTERNAL_H,
  CylinderCameraPresetId,
  CylinderConfig,
  CylinderTelemetry,
  EXTRA_MASS_MAX,
  H_MAX,
  H_MIN,
  T_INITIAL,
} from './types';

// World-space layout constants (1 m = 12.0 world units)
const WORLD_PER_M = 12.0;
const BASE_H = 0.56;
const GAS_BOTTOM_Y = BASE_H + 0.14; // y = 0.70 (h = 0 cm)
const CYL_H_WORLD = CYLINDER_INTERNAL_H * WORLD_PER_M; // 5.04 units (42 cm)
const R_INNER = 1.06;
const R_OUTER = 1.18;
const PISTON_H = 0.34;
const PISTON_R = R_INNER - 0.025;
const WEIGHT_R = 0.64;
const WEIGHT_H = 0.24;

// Helical spring mesh resolution (pre-allocated for 60fps zero-GC updates)
const SPRING_TURNS = 10;
const SPRING_PATH_SEGMENTS = 180;
const SPRING_RADIAL_SEGMENTS = 8;
const SPRING_HELIX_R = 0.52;
const SPRING_WIRE_R = 0.044;

// Ideal gas particle swarm
const PARTICLE_COUNT = 64;
const PARTICLE_R = 0.052;

export interface CylinderLabels {
  gasBadge: ProjectedPoint;
  pistonBadge: ProjectedPoint;
  fGasLabel: ProjectedPoint;
  fAtmLabel: ProjectedPoint;
  fGravLabel: ProjectedPoint;
  fSpringLabel: ProjectedPoint;
}

export interface CylinderSceneCallbacks {
  onTelemetry: (telemetry: CylinderTelemetry) => void;
  onLabels: (labels: CylinderLabels) => void;
}

interface SculptedArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
}

interface GasParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

function hToWorldY(hMeters: number): number {
  return GAS_BOTTOM_Y + hMeters * WORLD_PER_M;
}

function worldYToH(worldY: number): number {
  return (worldY - GAS_BOTTOM_Y) / WORLD_PER_M;
}

/** Smooth monotonic arrow length for forces in range [1, 350] N */
function mapForceLength(newtons: number): number {
  const mag = Math.abs(newtons);
  if (mag < 0.8) return 0;
  return 0.42 + 1.38 * Math.tanh(mag / 165);
}

/** Temperature color interpolation: 200 K (cool blue) -> 300 K (teal) -> 600 K (warm coral) */
function computeTemperatureColor(tempK: number, target: THREE.Color): THREE.Color {
  const t = Math.max(0, Math.min(1, (tempK - 200) / 400));
  if (t < 0.25) {
    // 200 K -> 300 K: ice blue to clear sky-teal
    const k = t / 0.25;
    target.setRGB(
      0.18 + k * 0.06,
      0.52 + k * 0.14,
      0.96 - k * 0.12
    );
  } else if (t < 0.625) {
    // 300 K -> 450 K: sky-teal to warm amber
    const k = (t - 0.25) / 0.375;
    target.setRGB(
      0.24 + k * 0.72,
      0.66 - k * 0.10,
      0.84 - k * 0.66
    );
  } else {
    // 450 K -> 600 K: warm amber to glowing coral-red
    const k = (t - 0.625) / 0.375;
    target.setRGB(
      0.96 - k * 0.04,
      0.56 - k * 0.28,
      0.18 + k * 0.04
    );
  }
  return target;
}

function createSculptedArrow(colorHex: number): SculptedArrow {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.16,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.042, 0.042, 1, 16);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);
  shaft.castShadow = true;

  const headGeo = new THREE.ConeGeometry(0.115, 0.28, 18);
  headGeo.translate(0, 0.14, 0);
  const head = new THREE.Mesh(headGeo, mat);
  head.castShadow = true;

  group.add(shaft, head);
  group.visible = false;

  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const norm = new THREE.Vector3();

  return {
    group,
    shaft,
    head,
    mat,
    setVector(origin, dir, length) {
      if (length < 0.08) {
        group.visible = false;
        return;
      }
      group.visible = true;
      group.position.copy(origin);
      norm.copy(dir).normalize();
      quat.setFromUnitVectors(up, norm);
      group.quaternion.copy(quat);

      const headLen = Math.min(0.28, length * 0.42);
      const shaftLen = Math.max(0.02, length - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.28, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

export class VerticalCylinderScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: CylinderConfig;
  private callbacks: CylinderSceneCallbacks;

  // Dynamic piston state
  private currentH: number;
  private velocity = 0;
  private isRebounding = false;

  // 3D apparatus references
  private pistonAssembly = new THREE.Group();
  private pistonBodyMat!: THREE.MeshStandardMaterial;
  private pistonRimMat!: THREE.MeshStandardMaterial;
  private rulerPointerGroup = new THREE.Group();
  private hitTargetMesh!: THREE.Mesh;

  // Brass weights (up to 6 stacked on top of piston)
  private weightMeshes: THREE.Mesh[] = [];

  // Gas column volumetric tint & ideal gas particles
  private gasVolumeMesh!: THREE.Mesh;
  private gasVolumeMat!: THREE.MeshPhysicalMaterial;
  private particleMesh!: THREE.InstancedMesh;
  private particleMat!: THREE.MeshStandardMaterial;
  private particles: GasParticle[] = [];

  // Bottom thermal heater / cooler plate
  private heaterRingMat!: THREE.MeshStandardMaterial;
  private heaterCoreMat!: THREE.MeshStandardMaterial;

  // Dynamic 3D helical spring inside cylinder
  private springMesh!: THREE.Mesh;
  private springGeo!: THREE.BufferGeometry;
  private springPositions!: Float32Array;
  private lastSpringHeight = -1;

  // 3D Sculpted Force Arrows
  private arrowGas!: SculptedArrow;
  private arrowAtm!: SculptedArrow;
  private arrowGrav!: SculptedArrow;
  private arrowSpring!: SculptedArrow;

  // Pointer & dragging state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane();
  private pointerDownOnCanvas = false;
  private isDragging = false;
  private isHovered = false;
  private dragOffsetY = 0;

  // Reusable math objects (zero per-frame allocations)
  private readonly tmpHit = new THREE.Vector3();
  private readonly tmpOrigin = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpPosGas = new THREE.Vector3();
  private readonly tmpPosPiston = new THREE.Vector3();
  private readonly tmpPosFGas = new THREE.Vector3();
  private readonly tmpPosFAtm = new THREE.Vector3();
  private readonly tmpPosFGrav = new THREE.Vector3();
  private readonly tmpPosFSpring = new THREE.Vector3();
  private readonly hiddenPoint: ProjectedPoint = { x: 0, y: 0, visible: false };

  private fGasLabelVisible = false;
  private fAtmLabelVisible = false;
  private fGravLabelVisible = false;
  private fSpringLabelVisible = false;

  private rafId = 0;
  private lastTs = 0;
  private lastUiSyncTs = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: CylinderConfig,
    callbacks: CylinderSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.currentH = computeEquilibriumHeight(
      initialConfig.mode,
      initialConfig.extraMass,
      getEffectiveTemperature(initialConfig),
      getEffectiveSpringK(initialConfig)
    );

    this.stage = createStudioStage(container, {
      fov: 32,
      shadowExtent: 9.5,
      gridSize: 72,
      gridDivisions: 72,
    });

    const anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      CYLINDER_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.5,
        maxDistance: 22,
        minHorizontalHalfSpan: 4.2,
      }
    );

    this.buildBaseAndHeater(anisotropy);
    this.buildGlassCylinderAndRuler(anisotropy);
    this.buildSpring();
    this.buildGasAndParticles();
    this.buildPistonAndWeights(anisotropy);
    this.buildForceArrows();

    this.bindEvents();
    this.syncVisuals(true);

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  private buildBaseAndHeater(anisotropy: number): void {
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.38,
      metalness: 0.42,
    });
    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.36,
      metalness: 0.52,
    });
    const rubberFootMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.82,
      metalness: 0.08,
    });

    // Main brushed aluminum laboratory plinth
    const baseW = 5.4;
    const baseD = 3.5;
    const baseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(baseW, BASE_H, baseD, 4, 0.06),
      baseMat
    );
    baseMesh.position.set(0, BASE_H / 2 + 0.04, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.stage.scene.add(baseMesh);

    // Four machined rubber feet
    const footGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.06, 20);
    const fx = baseW / 2 - 0.45;
    const fz = baseD / 2 - 0.4;
    for (const [x, z] of [
      [-fx, -fz],
      [fx, -fz],
      [-fx, fz],
      [fx, fz],
    ]) {
      const foot = new THREE.Mesh(footGeo, rubberFootMat);
      foot.position.set(x, 0.03, z);
      foot.receiveShadow = true;
      this.stage.scene.add(foot);
    }

    // Dedicated 1:1 aspect ratio nameplate on front of base (ONLY title, no parameters)
    const plateW = 3.1;
    const plateH = 0.34;
    const plateTex = createCylinderNameplateTexture(plateW, plateH, anisotropy);
    const plateMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.42,
      metalness: 0.25,
    });
    const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(plateW, plateH), plateMat);
    plateMesh.position.set(0, BASE_H / 2 + 0.04, baseD / 2 + 0.008);
    this.stage.scene.add(plateMesh);

    // Lower cylinder mounting flange collar
    const lowerFlange = new THREE.Mesh(
      new THREE.CylinderGeometry(R_OUTER + 0.22, R_OUTER + 0.28, 0.16, 48),
      darkAnodizedMat
    );
    lowerFlange.position.set(0, BASE_H + 0.08, 0);
    lowerFlange.castShadow = true;
    lowerFlange.receiveShadow = true;
    this.stage.scene.add(lowerFlange);

    // Thermal conduction plate & glowing heater ring at cylinder floor (y = GAS_BOTTOM_Y)
    this.heaterCoreMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      emissive: '#000000',
      emissiveIntensity: 0,
      roughness: 0.35,
      metalness: 0.65,
    });
    const floorPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(R_INNER - 0.01, R_INNER - 0.01, 0.06, 44),
      this.heaterCoreMat
    );
    floorPlate.position.set(0, GAS_BOTTOM_Y - 0.03, 0);
    floorPlate.receiveShadow = true;
    this.stage.scene.add(floorPlate);

    this.heaterRingMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      emissive: '#000000',
      emissiveIntensity: 0,
      roughness: 0.28,
      metalness: 0.45,
    });
    const heaterRing = new THREE.Mesh(
      new THREE.TorusGeometry(R_INNER * 0.72, 0.042, 14, 48),
      this.heaterRingMat
    );
    heaterRing.rotation.x = Math.PI / 2;
    heaterRing.position.set(0, GAS_BOTTOM_Y + 0.015, 0);
    this.stage.scene.add(heaterRing);

    const innerHeaterRing = new THREE.Mesh(
      new THREE.TorusGeometry(R_INNER * 0.38, 0.036, 14, 36),
      this.heaterRingMat
    );
    innerHeaterRing.rotation.x = Math.PI / 2;
    innerHeaterRing.position.set(0, GAS_BOTTOM_Y + 0.015, 0);
    this.stage.scene.add(innerHeaterRing);
  }

  private buildGlassCylinderAndRuler(anisotropy: number): void {
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.2,
      metalness: 0.86,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.35,
      metalness: 0.58,
    });
    const stopperMat = new THREE.MeshStandardMaterial({
      color: '#be123c',
      roughness: 0.35,
      metalness: 0.4,
    });

    // Translucent borosilicate glass cylinder (outer + inner wall illusion via PhysicalMaterial)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#e8f4fc',
      transparent: true,
      opacity: 0.24,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const glassWall = new THREE.Mesh(
      new THREE.CylinderGeometry(R_OUTER, R_OUTER, CYL_H_WORLD, 56, 1, true),
      glassMat
    );
    glassWall.position.set(0, GAS_BOTTOM_Y + CYL_H_WORLD / 2, 0);
    glassWall.renderOrder = 4;
    this.stage.scene.add(glassWall);

    // Subtle glass rim bevel at top
    const topGlassLip = new THREE.Mesh(
      new THREE.TorusGeometry(R_OUTER - 0.04, 0.055, 16, 56),
      chromeMat
    );
    topGlassLip.rotation.x = Math.PI / 2;
    topGlassLip.position.set(0, GAS_BOTTOM_Y + CYL_H_WORLD, 0);
    this.stage.scene.add(topGlassLip);

    // Two sleek vertical tie-rods framing the cylinder symmetrically (back-left & back-right)
    const rodGeo = new THREE.CylinderGeometry(0.045, 0.045, CYL_H_WORLD + 0.16, 14);
    for (const angle of [Math.PI * 0.78, Math.PI * 0.22]) {
      const rx = Math.cos(angle) * (R_OUTER + 0.14);
      const rz = -Math.sin(angle) * (R_OUTER + 0.14);
      const rod = new THREE.Mesh(rodGeo, chromeMat);
      rod.position.set(rx, GAS_BOTTOM_Y + CYL_H_WORLD / 2, rz);
      rod.castShadow = true;
      this.stage.scene.add(rod);

      const topNut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.1, 6),
        darkTrimMat
      );
      topNut.position.set(rx, GAS_BOTTOM_Y + CYL_H_WORLD + 0.08, rz);
      this.stage.scene.add(topNut);
    }

    // Internal lower (6 cm) and upper (38 cm) safety stopper rings
    const stopperGeo = new THREE.TorusGeometry(R_INNER - 0.015, 0.026, 12, 48);
    const lowerStopper = new THREE.Mesh(stopperGeo, stopperMat);
    lowerStopper.rotation.x = Math.PI / 2;
    lowerStopper.position.set(0, hToWorldY(H_MIN), 0);
    this.stage.scene.add(lowerStopper);

    const upperStopper = new THREE.Mesh(stopperGeo, stopperMat);
    upperStopper.rotation.x = Math.PI / 2;
    upperStopper.position.set(0, hToWorldY(H_MAX) + PISTON_H, 0);
    this.stage.scene.add(upperStopper);

    // Precision side vertical height ruler (0 to 40 cm) with strict 1:1 CanvasTexture aspect ratio
    // Usable scale 0..40 cm occupies 93% of ruler plate height (3.5% top/bottom margin)
    const rulerUsableH = 0.40 * WORLD_PER_M; // 4.80 units
    const rulerWorldH = rulerUsableH / 0.93;
    const rulerWorldW = 0.64;
    const rulerCenterY = GAS_BOTTOM_Y + rulerUsableH / 2;
    const rulerX = -R_OUTER - 0.56;

    // Backing anodized plate for the ruler
    const rulerBack = new THREE.Mesh(
      new RoundedBoxGeometry(rulerWorldW + 0.08, rulerWorldH + 0.08, 0.1, 3, 0.02),
      darkTrimMat
    );
    rulerBack.position.set(rulerX, rulerCenterY, -0.055);
    rulerBack.castShadow = true;
    this.stage.scene.add(rulerBack);

    const rulerTex = createHeightRulerTexture(rulerWorldW, rulerWorldH, anisotropy);
    const rulerFaceMat = new THREE.MeshStandardMaterial({
      map: rulerTex,
      roughness: 0.34,
      metalness: 0.08,
    });
    const rulerFace = new THREE.Mesh(
      new THREE.PlaneGeometry(rulerWorldW, rulerWorldH),
      rulerFaceMat
    );
    rulerFace.position.set(rulerX, rulerCenterY, 0.002);
    this.stage.scene.add(rulerFace);

    // Horizontal support brackets anchoring ruler to base & top
    const postMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.065, BASE_H * 0.6, 16),
      darkTrimMat
    );
    postMesh.position.set(rulerX, BASE_H + 0.16, -0.055);
    this.stage.scene.add(postMesh);

    // Live sliding red-tipped indicator needle aligned to piston bottom (gas height h)
    const pointerMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      roughness: 0.25,
      metalness: 0.22,
    });
    const needleCone = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 16), pointerMat);
    needleCone.rotation.z = Math.PI / 2;
    needleCone.position.set(rulerX + rulerWorldW / 2 + 0.12, 0, 0.05);
    const needleBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.032, 0.032),
      pointerMat
    );
    needleBar.position.set(rulerX + rulerWorldW / 2 + 0.26, 0, 0.05);
    this.rulerPointerGroup.add(needleCone, needleBar);
    this.stage.scene.add(this.rulerPointerGroup);
  }

  private buildSpring(): void {
    const rings = SPRING_PATH_SEGMENTS + 1;
    const rads = SPRING_RADIAL_SEGMENTS + 1;
    const vertCount = rings * rads;
    this.springPositions = new Float32Array(vertCount * 3);

    const indices: number[] = [];
    for (let i = 0; i < SPRING_PATH_SEGMENTS; i++) {
      for (let j = 0; j < SPRING_RADIAL_SEGMENTS; j++) {
        const a = i * rads + j;
        const b = (i + 1) * rads + j;
        const c = (i + 1) * rads + (j + 1);
        const d = i * rads + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    this.springGeo = new THREE.BufferGeometry();
    this.springGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.springPositions, 3)
    );
    this.springGeo.setIndex(indices);

    const springMat = new THREE.MeshStandardMaterial({
      color: '#6366f1',
      roughness: 0.26,
      metalness: 0.72,
    });
    this.springMesh = new THREE.Mesh(this.springGeo, springMat);
    this.springMesh.castShadow = true;
    this.springMesh.visible = false;
    this.stage.scene.add(this.springMesh);
  }

  private updateSpringGeometry(heightWorld: number): void {
    if (Math.abs(heightWorld - this.lastSpringHeight) < 0.001) return;
    this.lastSpringHeight = heightWorld;

    const yStart = GAS_BOTTOM_Y + 0.03;
    const ySpan = Math.max(0.35, heightWorld - 0.06);
    const rads = SPRING_RADIAL_SEGMENTS + 1;
    const totalAngle = SPRING_TURNS * Math.PI * 2;

    const pCurr = this.tmpVecA;
    const tangent = this.tmpVecB;
    const normal = this.tmpVecC;

    for (let i = 0; i <= SPRING_PATH_SEGMENTS; i++) {
      const u = i / SPRING_PATH_SEGMENTS;
      const theta = u * totalAngle;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Taper ends slightly inward for clean seating at floor and piston bottom
      const endEase = Math.min(1, u * 16, (1 - u) * 16);
      const r = SPRING_HELIX_R * (0.86 + 0.14 * endEase);

      pCurr.set(r * cosT, yStart + u * ySpan, r * sinT);

      // Analytical tangent along helix
      tangent.set(-r * totalAngle * sinT, ySpan, r * totalAngle * cosT).normalize();
      // Outward radial vector as primary normal
      normal.set(cosT, 0, sinT);
      // Gram-Schmidt orthogonalize normal against tangent
      const dot = normal.dot(tangent);
      normal.addScaledVector(tangent, -dot).normalize();
      // Binormal = tangent x normal
      const bx = tangent.y * normal.z - tangent.z * normal.y;
      const by = tangent.z * normal.x - tangent.x * normal.z;
      const bz = tangent.x * normal.y - tangent.y * normal.x;

      for (let j = 0; j <= SPRING_RADIAL_SEGMENTS; j++) {
        const phi = (j / SPRING_RADIAL_SEGMENTS) * Math.PI * 2;
        const cp = Math.cos(phi) * SPRING_WIRE_R;
        const sp = Math.sin(phi) * SPRING_WIRE_R;

        const idx = (i * rads + j) * 3;
        this.springPositions[idx] = pCurr.x + normal.x * cp + bx * sp;
        this.springPositions[idx + 1] = pCurr.y + normal.y * cp + by * sp;
        this.springPositions[idx + 2] = pCurr.z + normal.z * cp + bz * sp;
      }
    }

    const posAttr = this.springGeo.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    this.springGeo.computeVertexNormals();
  }

  private buildGasAndParticles(): void {
    // Subtle volumetric gas glow column inside cylinder
    this.gasVolumeMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.14,
      roughness: 0.5,
      metalness: 0.0,
      depthWrite: false,
    });
    const volGeo = new THREE.CylinderGeometry(R_INNER - 0.03, R_INNER - 0.03, 1, 40);
    volGeo.translate(0, 0.5, 0);
    this.gasVolumeMesh = new THREE.Mesh(volGeo, this.gasVolumeMat);
    this.gasVolumeMesh.position.set(0, GAS_BOTTOM_Y, 0);
    this.gasVolumeMesh.renderOrder = 2;
    this.stage.scene.add(this.gasVolumeMesh);

    // 64 bouncing ideal gas molecules (InstancedMesh)
    const sphereGeo = new THREE.SphereGeometry(PARTICLE_R, 12, 10);
    this.particleMat = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      emissive: '#0284c7',
      emissiveIntensity: 0.25,
      roughness: 0.22,
      metalness: 0.15,
    });
    this.particleMesh = new THREE.InstancedMesh(sphereGeo, this.particleMat, PARTICLE_COUNT);
    this.particleMesh.renderOrder = 3;
    this.stage.scene.add(this.particleMesh);

    // Deterministic pseudo-random seeding for crisp initial distribution
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const maxR = R_INNER - 0.14;
    const initHWorld = this.currentH * WORLD_PER_M;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const r = Math.sqrt(rand()) * maxR;
      const theta = rand() * Math.PI * 2;
      const y = GAS_BOTTOM_Y + 0.12 + rand() * Math.max(0.2, initHWorld - 0.24);

      const speed = 1.65 + rand() * 1.1;
      const phi = rand() * Math.PI * 2;
      const cosElev = rand() * 2 - 1;
      const sinElev = Math.sqrt(Math.max(0, 1 - cosElev * cosElev));

      this.particles.push({
        x: r * Math.cos(theta),
        y,
        z: r * Math.sin(theta),
        vx: speed * sinElev * Math.cos(phi),
        vy: speed * cosElev,
        vz: speed * sinElev * Math.sin(phi),
      });
    }
  }

  private buildPistonAndWeights(anisotropy: number): void {
    this.pistonBodyMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.26,
      metalness: 0.78,
    });
    this.pistonRimMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.84,
    });
    const sealMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.75,
      metalness: 0.1,
    });

    // Main cylindrical metallic piston body (bottom sits at local y = 0)
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(PISTON_R, PISTON_R, PISTON_H, 48),
      this.pistonBodyMat
    );
    body.position.y = PISTON_H / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    this.pistonAssembly.add(body);

    // Dual black nitrile rubber O-ring seals around piston skirt
    const sealGeo = new THREE.TorusGeometry(PISTON_R + 0.004, 0.022, 12, 48);
    for (const sy of [0.08, PISTON_H - 0.08]) {
      const seal = new THREE.Mesh(sealGeo, sealMat);
      seal.rotation.x = Math.PI / 2;
      seal.position.y = sy;
      this.pistonAssembly.add(seal);
    }

    // Raised machined centering tray rim on top of piston
    const trayRim = new THREE.Mesh(
      new THREE.TorusGeometry(WEIGHT_R + 0.07, 0.032, 12, 40),
      this.pistonRimMat
    );
    trayRim.rotation.x = Math.PI / 2;
    trayRim.position.y = PISTON_H + 0.015;
    this.pistonAssembly.add(trayRim);

    // 6 stackable 1 kg brass weights (each with 1:1 cylindrical side engraving "1 kg")
    const weightSideTex = createBrassWeightSideTexture(WEIGHT_R, WEIGHT_H, '1 kg', anisotropy);
    const weightSideMat = new THREE.MeshStandardMaterial({
      map: weightSideTex,
      roughness: 0.3,
      metalness: 0.68,
    });
    const weightCapMat = new THREE.MeshStandardMaterial({
      color: '#d4a644',
      roughness: 0.28,
      metalness: 0.76,
    });
    const weightGeo = new THREE.CylinderGeometry(WEIGHT_R, WEIGHT_R, WEIGHT_H, 40);

    for (let i = 0; i < EXTRA_MASS_MAX; i++) {
      const wMesh = new THREE.Mesh(weightGeo, [weightSideMat, weightCapMat, weightCapMat]);
      wMesh.position.y = PISTON_H + WEIGHT_H / 2 + i * (WEIGHT_H + 0.008);
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      wMesh.visible = false;
      this.pistonAssembly.add(wMesh);
      this.weightMeshes.push(wMesh);
    }

    // Generous invisible raycast target covering piston & weight stack for effortless vertical drag
    const hitGeo = new THREE.CylinderGeometry(PISTON_R + 0.12, PISTON_R + 0.12, PISTON_H + 1.5, 20);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitTargetMesh = new THREE.Mesh(hitGeo, hitMat);
    this.hitTargetMesh.position.y = PISTON_H / 2 + 0.55;
    this.pistonAssembly.add(this.hitTargetMesh);

    this.stage.scene.add(this.pistonAssembly);
  }

  private buildForceArrows(): void {
    // Upward gas pressure force pS (emerald)
    this.arrowGas = createSculptedArrow(0x059669);
    // Downward atmospheric force p0S (sky-blue)
    this.arrowAtm = createSculptedArrow(0x0284c7);
    // Downward gravity (m + Δm)g (amber)
    this.arrowGrav = createSculptedArrow(0xd97706);
    // Spring force F弹 (indigo-violet)
    this.arrowSpring = createSculptedArrow(0x6366f1);

    this.stage.scene.add(
      this.arrowGas.group,
      this.arrowAtm.group,
      this.arrowGrav.group,
      this.arrowSpring.group
    );
  }

  private stepParticles(dt: number, pistonBottomY: number, tempK: number): void {
    const safeDt = Math.min(dt, 0.04);
    const speedScale = Math.sqrt(tempK / T_INITIAL);
    const maxR = R_INNER - PARTICLE_R - 0.05;
    const minY = GAS_BOTTOM_Y + PARTICLE_R + 0.03;
    const maxY = Math.max(minY + 0.08, pistonBottomY - PARTICLE_R - 0.03);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      p.x += p.vx * speedScale * safeDt;
      p.y += p.vy * speedScale * safeDt;
      p.z += p.vz * speedScale * safeDt;

      // Vertical chamber bounds
      if (p.y < minY) {
        p.y = minY;
        p.vy = Math.abs(p.vy);
      } else if (p.y > maxY) {
        p.y = maxY;
        p.vy = -Math.abs(p.vy);
      }

      // Cylindrical radial wall bounce
      const rSq = p.x * p.x + p.z * p.z;
      if (rSq > maxR * maxR) {
        const r = Math.sqrt(rSq);
        const nx = p.x / r;
        const nz = p.z / r;
        p.x = nx * maxR;
        p.z = nz * maxR;
        const dot = p.vx * nx + p.vz * nz;
        if (dot > 0) {
          p.vx -= 2 * dot * nx;
          p.vz -= 2 * dot * nz;
        }
      }

      this.tmpMatrix.makeTranslation(p.x, p.y, p.z);
      this.particleMesh.setMatrixAt(i, this.tmpMatrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  private syncVisuals(emitTelemetry: boolean): void {
    const telemetry = evaluateCylinderState(
      this.config,
      this.currentH,
      this.isDragging,
      this.isRebounding
    );

    const pistonBottomY = hToWorldY(this.currentH);
    const gasHeightWorld = Math.max(0.1, pistonBottomY - GAS_BOTTOM_Y);

    // Position piston assembly & ruler pointer
    this.pistonAssembly.position.set(0, pistonBottomY, 0);
    this.rulerPointerGroup.position.set(0, pistonBottomY, 0);

    // Subtle highlight on piston during hover/drag
    if (this.isDragging) {
      this.pistonBodyMat.emissive.set('#0284c7');
      this.pistonBodyMat.emissiveIntensity = 0.28;
    } else if (this.isHovered) {
      this.pistonBodyMat.emissive.set('#38bdf8');
      this.pistonBodyMat.emissiveIntensity = 0.14;
    } else {
      this.pistonBodyMat.emissive.set('#000000');
      this.pistonBodyMat.emissiveIntensity = 0;
    }

    // Show stacked brass weights matching extraMass (0..6 kg)
    const weightCount = Math.max(0, Math.min(EXTRA_MASS_MAX, Math.round(this.config.extraMass)));
    for (let i = 0; i < this.weightMeshes.length; i++) {
      this.weightMeshes[i].visible = i < weightCount;
    }

    // Update gas column tint & particle thermal color
    this.gasVolumeMesh.scale.set(1, gasHeightWorld, 1);
    computeTemperatureColor(telemetry.temperatureK, this.tmpColor);
    this.gasVolumeMat.color.copy(this.tmpColor);
    // Opacity gently increases with gas density/pressure
    const pressureFactor = Math.min(1, telemetry.pressureKpa / 260);
    this.gasVolumeMat.opacity = 0.09 + 0.14 * pressureFactor;
    this.particleMat.color.copy(this.tmpColor);
    this.particleMat.emissive.copy(this.tmpColor);
    this.particleMat.emissiveIntensity = 0.22;

    // Heater / cooler coil glow at cylinder bottom
    const deltaT = telemetry.temperatureK - T_INITIAL;
    if (deltaT > 5) {
      const heat = Math.min(1, deltaT / 260);
      this.heaterRingMat.color.set('#f97316');
      this.heaterRingMat.emissive.set('#ea580c');
      this.heaterRingMat.emissiveIntensity = 0.35 + heat * 1.45;
      this.heaterCoreMat.emissive.set('#c2410c');
      this.heaterCoreMat.emissiveIntensity = heat * 0.4;
    } else if (deltaT < -5) {
      const cool = Math.min(1, -deltaT / 100);
      this.heaterRingMat.color.set('#38bdf8');
      this.heaterRingMat.emissive.set('#0284c7');
      this.heaterRingMat.emissiveIntensity = 0.3 + cool * 1.05;
      this.heaterCoreMat.emissive.set('#0369a1');
      this.heaterCoreMat.emissiveIntensity = cool * 0.35;
    } else {
      this.heaterRingMat.color.set('#64748b');
      this.heaterRingMat.emissive.set('#000000');
      this.heaterRingMat.emissiveIntensity = 0;
      this.heaterCoreMat.emissive.set('#000000');
      this.heaterCoreMat.emissiveIntensity = 0;
    }

    // Helical spring visibility & deformation
    const showSpring = this.config.mode === 'spring';
    this.springMesh.visible = showSpring;
    if (showSpring) {
      this.updateSpringGeometry(gasHeightWorld);
    }

    // 3D Force Vector Arrows around piston (cleanly separated horizontally to prevent overlap)
    const showForces = this.config.showForces;
    const pistonTopY = pistonBottomY + PISTON_H + weightCount * (WEIGHT_H + 0.008);
    const pistonMidY = pistonBottomY + PISTON_H * 0.5;

    if (showForces) {
      // 1. Upward gas force pS (right side of cylinder exterior)
      const lenGas = mapForceLength(telemetry.fGasUp);
      this.tmpOrigin.set(R_OUTER + 0.42, pistonMidY - 0.15, 0);
      this.tmpDir.set(0, 1, 0);
      this.arrowGas.setVector(this.tmpOrigin, this.tmpDir, lenGas);
      this.fGasLabelVisible = lenGas >= 0.08;
      this.tmpPosFGas.set(R_OUTER + 0.42, pistonMidY - 0.15 + lenGas + 0.24, 0);

      // 2. Downward atmospheric pressure force p0S (top-left of piston)
      const lenAtm = mapForceLength(telemetry.fAtmDown);
      this.tmpOrigin.set(-0.62, pistonTopY + lenAtm + 0.28, 0.22);
      this.tmpDir.set(0, -1, 0);
      this.arrowAtm.setVector(this.tmpOrigin, this.tmpDir, lenAtm);
      this.fAtmLabelVisible = lenAtm >= 0.08;
      this.tmpPosFAtm.set(-0.62, pistonTopY + lenAtm + 0.5, 0.22);

      // 3. Downward gravity (m + Δm)g (top-right of piston)
      const lenGrav = mapForceLength(telemetry.fGravityDown);
      this.tmpOrigin.set(0.62, pistonTopY + lenGrav + 0.28, 0.22);
      this.tmpDir.set(0, -1, 0);
      this.arrowGrav.setVector(this.tmpOrigin, this.tmpDir, lenGrav);
      this.fGravLabelVisible = lenGrav >= 0.08;
      this.tmpPosFGrav.set(0.62, pistonTopY + lenGrav + 0.5, 0.22);

      // 4. Spring force F弹 (only in spring mode when |F弹| >= 1 N)
      const lenSpring = showSpring ? mapForceLength(telemetry.fSpringDown) : 0;
      if (lenSpring >= 0.08) {
        const pullsDown = telemetry.fSpringDown > 0;
        const xSpring = R_OUTER + 0.96;
        if (pullsDown) {
          this.tmpOrigin.set(xSpring, pistonMidY + 0.1, 0);
          this.tmpDir.set(0, -1, 0);
          this.tmpPosFSpring.set(xSpring, pistonMidY + 0.1 - lenSpring - 0.24, 0);
        } else {
          this.tmpOrigin.set(xSpring, pistonMidY - 0.1, 0);
          this.tmpDir.set(0, 1, 0);
          this.tmpPosFSpring.set(xSpring, pistonMidY - 0.1 + lenSpring + 0.24, 0);
        }
        this.arrowSpring.setVector(this.tmpOrigin, this.tmpDir, lenSpring);
        this.fSpringLabelVisible = true;
      } else {
        this.arrowSpring.setVisible(false);
        this.fSpringLabelVisible = false;
      }
    } else {
      this.arrowGas.setVisible(false);
      this.arrowAtm.setVisible(false);
      this.arrowGrav.setVisible(false);
      this.arrowSpring.setVisible(false);
      this.fGasLabelVisible = false;
      this.fAtmLabelVisible = false;
      this.fGravLabelVisible = false;
      this.fSpringLabelVisible = false;
    }

    // Label anchor positions
    this.tmpPosGas.set(0, GAS_BOTTOM_Y + gasHeightWorld * 0.45, R_OUTER + 0.06);
    this.tmpPosPiston.set(-R_OUTER - 0.92, pistonBottomY, 0.12);

    if (emitTelemetry) {
      this.callbacks.onTelemetry(telemetry);
    }
  }

  private projectLabels(): void {
    const cam = this.stage.camera;
    this.callbacks.onLabels({
      gasBadge: projectWorldToScreen(this.tmpPosGas, cam, this.container),
      pistonBadge: projectWorldToScreen(this.tmpPosPiston, cam, this.container),
      fGasLabel: this.fGasLabelVisible
        ? projectWorldToScreen(this.tmpPosFGas, cam, this.container)
        : this.hiddenPoint,
      fAtmLabel: this.fAtmLabelVisible
        ? projectWorldToScreen(this.tmpPosFAtm, cam, this.container)
        : this.hiddenPoint,
      fGravLabel: this.fGravLabelVisible
        ? projectWorldToScreen(this.tmpPosFGrav, cam, this.container)
        : this.hiddenPoint,
      fSpringLabel: this.fSpringLabelVisible
        ? projectWorldToScreen(this.tmpPosFSpring, cam, this.container)
        : this.hiddenPoint,
    });
  }

  private animate = (ts: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    // Advance damped spring-gas piston rebound dynamics when not being manually dragged
    let stateMoved = false;
    if (!this.isDragging && this.isRebounding) {
      const next = stepPistonDynamics(this.currentH, this.velocity, this.config, dt);
      this.currentH = next.h;
      this.velocity = next.v;
      if (next.settled) {
        this.isRebounding = false;
      }
      stateMoved = true;
    }

    // Animate ideal gas particles continuously at 60fps
    const tempK = getEffectiveTemperature(this.config);
    this.stepParticles(dt, hToWorldY(this.currentH), tempK);

    // Sync visuals & throttle React telemetry updates during smooth motion
    if (stateMoved) {
      const shouldEmit = ts - this.lastUiSyncTs > 32 || !this.isRebounding;
      if (shouldEmit) this.lastUiSyncTs = ts;
      this.syncVisuals(shouldEmit);
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.projectLabels();
  };

  // --- Pointer Events for Direct 3D Piston Dragging ---

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTestPiston(): boolean {
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.hitTargetMesh, false);
    return hits.length > 0;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.updatePointerNdc(e);

    if (this.hitTestPiston()) {
      this.isDragging = true;
      this.isRebounding = false;
      this.velocity = 0;
      this.cameraRig.controls.enabled = false;

      // Vertical drag plane passing through cylinder axis (0, y, 0), facing camera horizontally
      const camDir = new THREE.Vector3();
      this.stage.camera.getWorldDirection(camDir);
      camDir.y = 0;
      if (camDir.lengthSq() < 1e-4) camDir.set(0, 0, -1);
      camDir.normalize();
      this.dragPlane.setFromNormalAndCoplanarPoint(camDir, new THREE.Vector3(0, 0, 0));

      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpHit)) {
        this.dragOffsetY = hToWorldY(this.currentH) - this.tmpHit.y;
      } else {
        this.dragOffsetY = 0;
      }

      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.syncVisuals(true);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);

    if (this.isDragging && this.pointerDownOnCanvas) {
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpHit)) {
        const targetWorldY = this.tmpHit.y + this.dragOffsetY;
        const nextH = clampHeight(worldYToH(targetWorldY));
        if (Math.abs(nextH - this.currentH) > 1e-5) {
          this.currentH = nextH;
          this.syncVisuals(true);
        }
      }
      return;
    }

    const hovered = this.hitTestPiston();
    if (hovered !== this.isHovered) {
      this.isHovered = hovered;
      this.stage.renderer.domElement.style.cursor = hovered ? 'grab' : '';
      this.syncVisuals(false);
    }
  };

  private onPointerUp = (): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (this.isDragging) {
      this.isDragging = false;
      this.isRebounding = true;
      this.velocity = 0;
      this.cameraRig.controls.enabled = true;
      this.stage.renderer.domElement.style.cursor = this.isHovered ? 'grab' : '';
      this.syncVisuals(true);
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
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  // --- Public API ---

  public updateConfig(nextConfig: CylinderConfig): void {
    const prev = this.config;
    this.config = { ...nextConfig };

    const physicsChanged =
      prev.mode !== nextConfig.mode ||
      prev.extraMass !== nextConfig.extraMass ||
      prev.temperature !== nextConfig.temperature ||
      prev.springK !== nextConfig.springK;

    if (physicsChanged && !this.isDragging) {
      this.isRebounding = true;
    }

    this.syncVisuals(true);
  }

  public resetImmediate(nextConfig: CylinderConfig): void {
    this.config = { ...nextConfig };
    this.isDragging = false;
    this.isRebounding = false;
    this.velocity = 0;
    this.currentH = computeEquilibriumHeight(
      nextConfig.mode,
      nextConfig.extraMass,
      getEffectiveTemperature(nextConfig),
      getEffectiveSpringK(nextConfig)
    );
    this.syncVisuals(true);
  }

  public setCameraPreset(presetId: CylinderCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
