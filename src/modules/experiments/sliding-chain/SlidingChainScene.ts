import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  buildSlidingChainTrajectory,
  computeCriticalFraction,
  SLIDING_CHAIN_CAMERA_PRESETS,
  SlidingChainCameraPresetId,
  SlidingChainConfig,
  SlidingChainTelemetry,
  SlidingChainTrajectory,
  solveSlidingChainFromTrajectory,
} from './physics';
import {
  createBrushedAluminumTexture,
  createNameplateTexture,
  createVerticalRulerTexture,
} from './textures';

export interface SlidingChainLabels {
  com: ProjectedPoint;
  dropBar: ProjectedPoint;
  angle: ProjectedPoint;
  hanging: ProjectedPoint;
}

export interface SlidingChainSceneCallbacks {
  onTelemetry: (t: SlidingChainTelemetry) => void;
  onLabels: (labels: SlidingChainLabels) => void;
  onInitialFractionDrag: (fraction: number) => void;
  onTogglePlay: () => void;
  onPlaybackEnd: () => void;
}

const WORLD_SCALE = 2.0; // world units per meter
const BASE_H = 0.28;
const BASE_D = 1.65;
const BASE_TOP_Y = BASE_H;
const WEDGE_D = 0.86;
const ROLLER_R = 0.085;
const CHAIN_CLEARANCE = 0.032;
const NUM_LINKS = 26;

interface WedgeGeometryMetrics {
  apexX: number;
  apexY: number;
  rollerCX: number;
  rollerCY: number;
  wallHeightM: number;
  inclineLenM: number;
  arcLenW: number;
  angleRad: number;
  leftX: number;
  leftY: number;
}

function createDashedLine(color: string, dashSize = 0.08, gapSize = 0.05): THREE.Line {
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(1, 0, 0),
  ]);
  const mat = new THREE.LineDashedMaterial({
    color,
    dashSize,
    gapSize,
    transparent: true,
    opacity: 0.88,
  });
  const line = new THREE.Line(geo, mat);
  line.computeLineDistances();
  return line;
}

export class SlidingChainScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: SlidingChainSceneCallbacks;
  private anisotropy: number;

  private config: SlidingChainConfig;
  private trajectory: SlidingChainTrajectory;
  private telemetry: SlidingChainTelemetry;
  private currentTime = 0;
  private playing = false;
  private playbackSpeed = 1;

  private metrics!: WedgeGeometryMetrics;

  // Scene groups
  private baseGroup = new THREE.Group();
  private wedgeGroup = new THREE.Group();
  private chainGroup = new THREE.Group();
  private hitGroup = new THREE.Group();
  private comGroup = new THREE.Group();
  private ghostGroup = new THREE.Group();

  // Reusable materials & geometries
  private aluminumTex: THREE.CanvasTexture;
  private wedgeMat: THREE.MeshStandardMaterial;
  private linkMatA: THREE.MeshStandardMaterial;
  private linkMatB: THREE.MeshStandardMaterial;
  private linkGeo: THREE.TorusGeometry;
  private linkMeshes: THREE.Mesh[] = [];
  private hitMeshes: THREE.Mesh[] = [];
  private rulerTex: THREE.CanvasTexture | null = null;
  private nameplateTex: THREE.CanvasTexture;

  // COM & Drop indicator meshes
  private comSphere!: THREE.Mesh;
  private comHalo!: THREE.Mesh;
  private comInitLine!: THREE.Line;
  private comCurrLine!: THREE.Line;
  private dropBarMesh!: THREE.Mesh;
  private dropCapTop!: THREE.Mesh;
  private dropCapBot!: THREE.Mesh;

  // Equivalent segment ghost meshes
  private ghostFromMesh: THREE.Mesh | null = null;
  private ghostToMesh: THREE.Mesh | null = null;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragIntersect = new THREE.Vector3();
  private pointerDownOnCanvas = false;
  private pointerDownClient = { x: 0, y: 0 };
  private dragMode: 'none' | 'chain' | 'candidate-click' = 'none';
  private dragStartArcM = 0;
  private dragStartFraction = 0.5;

  private rafId = 0;
  private lastFrameTime = performance.now();
  private lastTelemetryEmit = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: SlidingChainConfig,
    callbacks: SlidingChainSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.trajectory = buildSlidingChainTrajectory(this.config);
    this.telemetry = solveSlidingChainFromTrajectory(this.config, this.trajectory, 0);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 32,
      shadowExtent: 10,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      SLIDING_CHAIN_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.4,
        maxDistance: 22,
        minHorizontalHalfSpan: 2.8,
      }
    );

    this.aluminumTex = createBrushedAluminumTexture(this.anisotropy);
    this.wedgeMat = new THREE.MeshStandardMaterial({
      color: '#dce3ec',
      map: this.aluminumTex,
      roughness: 0.34,
      metalness: 0.55,
    });
    this.linkMatA = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.28,
      metalness: 0.84,
    });
    this.linkMatB = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.32,
      metalness: 0.78,
    });
    this.linkGeo = new THREE.TorusGeometry(0.036, 0.0115, 10, 20);
    this.linkGeo.scale(1.52, 0.74, 1.0);

    this.nameplateTex = createNameplateTexture(1.68, 0.21, this.anisotropy);

    this.stage.scene.add(
      this.baseGroup,
      this.wedgeGroup,
      this.chainGroup,
      this.hitGroup,
      this.comGroup,
      this.ghostGroup
    );

    this.buildChainLinks();
    this.buildComIndicators();
    this.rebuildApparatus();
    this.applyChainAndComState();
    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.callbacks.onTelemetry(this.telemetry);
    this.lastFrameTime = performance.now();
    this.animate();
  }

  private computeMetrics(): WedgeGeometryMetrics {
    const { lengthM: L, angleDeg } = this.config;
    const angleRad = (angleDeg * Math.PI) / 180;
    const wallHeightM = Math.max(1.25, L + 0.24);
    const inclineLenM = Math.max(1.25, L + 0.24);

    const horizSpanW = inclineLenM * WORLD_SCALE * Math.cos(angleRad);
    // Keep apparatus centered around x = 0 with room on the right for the vertical ruler
    const apexX = horizSpanW * 0.42;
    const apexY = BASE_TOP_Y + wallHeightM * WORLD_SCALE;

    const rollerCX = apexX - ROLLER_R;
    const rollerCY = apexY - (ROLLER_R * (1 + Math.sin(angleRad))) / Math.cos(angleRad);
    const rEff = ROLLER_R + CHAIN_CLEARANCE;
    const arcLenW = rEff * (Math.PI / 2 + angleRad);

    const leftX = apexX - horizSpanW;
    const leftY = apexY - inclineLenM * WORLD_SCALE * Math.sin(angleRad);

    return {
      apexX,
      apexY,
      rollerCX,
      rollerCY,
      wallHeightM,
      inclineLenM,
      arcLenW,
      angleRad,
      leftX,
      leftY,
    };
  }

  /**
   * Evaluates 3D position and unit tangent along the C¹ smooth incline + roller + vertical path.
   * sM = 0 at midpoint of the top roller arc, sM > 0 downward along vertical wall,
   * sM < 0 down-left along incline.
   */
  private sampleChainPath(sM: number): { pos: THREE.Vector3; tangent: THREE.Vector3 } {
    const m = this.metrics;
    const rEff = ROLLER_R + CHAIN_CLEARANCE;
    const sW = sM * WORLD_SCALE;
    const halfArc = m.arcLenW * 0.5;
    const sinT = Math.sin(m.angleRad);
    const cosT = Math.cos(m.angleRad);

    if (sW < -halfArc) {
      const dist = sW + halfArc; // negative
      const tx = m.rollerCX - rEff * sinT + dist * cosT;
      const ty = m.rollerCY + rEff * cosT + dist * sinT;
      return {
        pos: new THREE.Vector3(tx, ty, 0),
        tangent: new THREE.Vector3(cosT, sinT, 0),
      };
    }

    if (sW > halfArc) {
      const dist = sW - halfArc; // positive downward
      const tx = m.rollerCX + rEff;
      const ty = m.rollerCY - dist;
      return {
        pos: new THREE.Vector3(tx, ty, 0),
        tangent: new THREE.Vector3(0, -1, 0),
      };
    }

    // Smooth circular arc over top roller: alpha from (pi/2 + theta) down to 0
    const u = (sW + halfArc) / Math.max(1e-6, m.arcLenW);
    const alpha = (1 - u) * (Math.PI / 2 + m.angleRad);
    return {
      pos: new THREE.Vector3(
        m.rollerCX + rEff * Math.cos(alpha),
        m.rollerCY + rEff * Math.sin(alpha),
        0
      ),
      tangent: new THREE.Vector3(Math.sin(alpha), -Math.cos(alpha), 0),
    };
  }

  private disposeGroupChildren(group: THREE.Group, keepMaterials = false): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose();
        if (!keepMaterials) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((mat) => {
            if (mat !== this.wedgeMat && mat !== this.linkMatA && mat !== this.linkMatB) {
              mat.dispose();
            }
          });
        }
      }
    }
  }

  private buildChainLinks(): void {
    for (let i = 0; i < NUM_LINKS; i++) {
      const mesh = new THREE.Mesh(
        this.linkGeo,
        i % 2 === 0 ? this.linkMatA : this.linkMatB
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.chainGroup.add(mesh);
      this.linkMeshes.push(mesh);
    }
  }

  private buildComIndicators(): void {
    // Glowing amber COM sphere C
    const sphereGeo = new THREE.SphereGeometry(0.088, 28, 28);
    const sphereMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 0.42,
      roughness: 0.22,
      metalness: 0.15,
    });
    this.comSphere = new THREE.Mesh(sphereGeo, sphereMat);
    this.comSphere.castShadow = true;

    const haloGeo = new THREE.RingGeometry(0.115, 0.145, 32);
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    this.comHalo = new THREE.Mesh(haloGeo, haloMat);

    this.comInitLine = createDashedLine('#64748b', 0.075, 0.05);
    this.comCurrLine = createDashedLine('#d97706', 0.075, 0.05);

    const barMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      emissive: '#b45309',
      emissiveIntensity: 0.2,
      roughness: 0.35,
    });
    this.dropBarMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 1, 12),
      barMat
    );
    this.dropCapTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.018, 0.018),
      barMat
    );
    this.dropCapBot = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.018, 0.018),
      barMat
    );

    this.comGroup.add(
      this.comSphere,
      this.comHalo,
      this.comInitLine,
      this.comCurrLine,
      this.dropBarMesh,
      this.dropCapTop,
      this.dropCapBot
    );
  }

  private rebuildApparatus(): void {
    this.metrics = this.computeMetrics();
    const m = this.metrics;

    // 1. Rebuild lab base + dedicated 1:1 nameplate
    this.disposeGroupChildren(this.baseGroup);
    const baseW = Math.max(4.4, m.apexX - m.leftX + 1.9);
    const baseCenterX = (m.leftX + m.apexX + 0.45) * 0.5;

    const baseGeo = new THREE.BoxGeometry(baseW, BASE_H, BASE_D);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#e5e7eb',
      roughness: 0.65,
      metalness: 0.14,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.set(baseCenterX, BASE_H / 2, 0);
    baseMesh.receiveShadow = true;
    baseMesh.castShadow = true;
    this.baseGroup.add(baseMesh);

    // Subtle dark trim rail on base top
    const trimGeo = new THREE.BoxGeometry(baseW - 0.08, 0.02, BASE_D - 0.08);
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.5,
      metalness: 0.2,
    });
    const trimMesh = new THREE.Mesh(trimGeo, trimMat);
    trimMesh.position.set(baseCenterX, BASE_H + 0.01, 0);
    trimMesh.receiveShadow = true;
    this.baseGroup.add(trimMesh);

    // Front anodized nameplate (1:1 aspect ratio, title ONLY)
    const plateW = 1.68;
    const plateH = 0.21;
    const plateD = 0.024;
    const plateGeo = new THREE.BoxGeometry(plateW, plateH, plateD);
    const plateSideMat = new THREE.MeshStandardMaterial({
      color: '#1e2530',
      roughness: 0.42,
      metalness: 0.45,
    });
    const plateFrontMat = new THREE.MeshStandardMaterial({
      map: this.nameplateTex,
      roughness: 0.36,
      metalness: 0.2,
    });
    const plateMesh = new THREE.Mesh(plateGeo, [
      plateSideMat,
      plateSideMat,
      plateSideMat,
      plateSideMat,
      plateFrontMat,
      plateSideMat,
    ]);
    plateMesh.position.set(baseCenterX, BASE_H / 2, BASE_D / 2 + plateD / 2);
    this.baseGroup.add(plateMesh);

    // 2. Rebuild smooth brushed-aluminum wedge + rounded vertex roller + vertical ruler
    this.disposeGroupChildren(this.wedgeGroup);
    if (this.rulerTex) {
      this.rulerTex.dispose();
      this.rulerTex = null;
    }

    const shape = new THREE.Shape();
    shape.moveTo(m.apexX, BASE_TOP_Y);
    shape.lineTo(m.apexX, m.rollerCY);
    shape.absarc(
      m.rollerCX,
      m.rollerCY,
      ROLLER_R,
      0,
      Math.PI / 2 + m.angleRad,
      false
    );
    shape.lineTo(m.leftX, m.leftY);
    shape.lineTo(m.leftX, BASE_TOP_Y);
    shape.closePath();

    const wedgeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: WEDGE_D,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 3,
      curveSegments: 24,
    });
    wedgeGeo.translate(0, 0, -WEDGE_D / 2);
    const wedgeMesh = new THREE.Mesh(wedgeGeo, this.wedgeMat);
    wedgeMesh.castShadow = true;
    wedgeMesh.receiveShadow = true;
    this.wedgeGroup.add(wedgeMesh);

    // Precision brass roller at the top vertex
    const rollerMat = new THREE.MeshStandardMaterial({
      color: '#d4a656',
      roughness: 0.24,
      metalness: 0.82,
    });
    const rollerGeo = new THREE.CylinderGeometry(
      ROLLER_R + 0.008,
      ROLLER_R + 0.008,
      WEDGE_D + 0.06,
      28
    );
    rollerGeo.rotateX(Math.PI / 2);
    const rollerMesh = new THREE.Mesh(rollerGeo, rollerMat);
    rollerMesh.position.set(m.rollerCX, m.rollerCY, 0);
    rollerMesh.castShadow = true;
    this.wedgeGroup.add(rollerMesh);

    // Brass axle hub caps on front & back
    const hubGeo = new THREE.CylinderGeometry(0.036, 0.036, WEDGE_D + 0.12, 18);
    hubGeo.rotateX(Math.PI / 2);
    const hubMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.3,
      metalness: 0.85,
    });
    const hubMesh = new THREE.Mesh(hubGeo, hubMat);
    hubMesh.position.set(m.rollerCX, m.rollerCY, 0);
    this.wedgeGroup.add(hubMesh);

    // Angle θ arc indicator on the front face near bottom-left of incline
    const arcRadius = 0.42;
    const arcPts: THREE.Vector3[] = [];
    const arcSteps = 20;
    for (let i = 0; i <= arcSteps; i++) {
      const a = (i / arcSteps) * m.angleRad;
      arcPts.push(
        new THREE.Vector3(
          m.leftX + Math.cos(a) * arcRadius,
          m.leftY + Math.sin(a) * arcRadius,
          WEDGE_D / 2 + 0.025
        )
      );
    }
    const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
    const arcMat = new THREE.LineBasicMaterial({ color: '#334155' });
    this.wedgeGroup.add(new THREE.Line(arcGeo, arcMat));

    // Horizontal reference dashed line from (leftX, leftY) to right
    const horizLine = createDashedLine('#64748b', 0.06, 0.04);
    horizLine.geometry.setFromPoints([
      new THREE.Vector3(m.leftX, m.leftY, WEDGE_D / 2 + 0.025),
      new THREE.Vector3(m.leftX + 0.72, m.leftY, WEDGE_D / 2 + 0.025),
    ]);
    horizLine.computeLineDistances();
    this.wedgeGroup.add(horizLine);

    // High-DPI 1:1 vertical drop ruler mounted cleanly beside the right vertical wall
    const rulerW = 0.34;
    const rulerH = m.wallHeightM * WORLD_SCALE;
    this.rulerTex = createVerticalRulerTexture(
      rulerW,
      rulerH,
      m.wallHeightM,
      this.anisotropy
    );
    const rulerGeo = new THREE.BoxGeometry(rulerW, rulerH, 0.032);
    const rulerSideMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.45,
      metalness: 0.3,
    });
    const rulerFrontMat = new THREE.MeshStandardMaterial({
      map: this.rulerTex,
      roughness: 0.42,
      metalness: 0.12,
    });
    const rulerMesh = new THREE.Mesh(rulerGeo, [
      rulerSideMat,
      rulerSideMat,
      rulerSideMat,
      rulerSideMat,
      rulerFrontMat,
      rulerSideMat,
    ]);
    rulerMesh.position.set(
      m.apexX + 0.36,
      m.apexY - rulerH / 2,
      -0.06
    );
    rulerMesh.castShadow = true;
    rulerMesh.receiveShadow = true;
    this.wedgeGroup.add(rulerMesh);

    // Small support bracket connecting ruler to base
    const bracketGeo = new THREE.BoxGeometry(0.36, 0.08, 0.14);
    const bracketMesh = new THREE.Mesh(bracketGeo, rulerSideMat);
    bracketMesh.position.set(m.apexX + 0.22, BASE_TOP_Y + 0.04, -0.06);
    this.wedgeGroup.add(bracketMesh);

    // 3. Rebuild invisible generous drag hit-tube along the wedge chain track
    this.disposeGroupChildren(this.hitGroup);
    this.hitMeshes = [];
    const hitPts: THREE.Vector3[] = [];
    const totalSamples = 48;
    const sMin = -m.inclineLenM;
    const sMax = m.wallHeightM - 0.05;
    for (let i = 0; i <= totalSamples; i++) {
      const s = sMin + (i / totalSamples) * (sMax - sMin);
      hitPts.push(this.sampleChainPath(s).pos);
    }
    const hitCurve = new THREE.CatmullRomCurve3(hitPts);
    const hitGeo = new THREE.TubeGeometry(hitCurve, 48, 0.18, 8, false);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.hitGroup.add(hitMesh);
    this.hitMeshes.push(hitMesh);
  }

  private buildGhostTube(sStartM: number, sEndM: number, color: string): THREE.Mesh | null {
    if (sEndM - sStartM < 0.02) return null;
    const pts: THREE.Vector3[] = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const s = sStartM + (i / steps) * (sEndM - sStartM);
      const { pos } = this.sampleChainPath(s);
      pos.z = 0.09; // slight forward offset so ghost is clearly distinguishable
      pts.push(pos);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, steps, 0.046, 12, false);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.42,
      roughness: 0.3,
    });
    return new THREE.Mesh(geo, mat);
  }

  private applyChainAndComState(): void {
    const m = this.metrics;
    const { lengthM: L } = this.config;
    const l = this.telemetry.hangingLengthM;

    // 1. Position all 26 articulated chain links smoothly along [-(L - l), +l]
    const linkSpanWorld = (L * WORLD_SCALE) / NUM_LINKS;
    const baseSpanWorld = (1.0 * WORLD_SCALE) / NUM_LINKS;
    const scaleFactor = Math.max(0.65, Math.min(1.65, linkSpanWorld / baseSpanWorld));
    const qAlign = new THREE.Quaternion();
    const qTwist = new THREE.Quaternion();
    const xAxis = new THREE.Vector3(1, 0, 0);

    for (let i = 0; i < NUM_LINKS; i++) {
      const sM = -(L - l) + ((i + 0.5) / NUM_LINKS) * L;
      const { pos, tangent } = this.sampleChainPath(sM);
      const mesh = this.linkMeshes[i];
      mesh.position.copy(pos);

      const angleZ = Math.atan2(tangent.y, tangent.x);
      qAlign.setFromAxisAngle(new THREE.Vector3(0, 0, 1), angleZ);
      qTwist.setFromAxisAngle(xAxis, i % 2 === 0 ? 0 : Math.PI / 2);
      mesh.quaternion.copy(qAlign).multiply(qTwist);
      mesh.scale.set(scaleFactor, 1, 1);
    }

    // 2. Position glowing amber COM sphere C and horizontal reference lines
    const frontZ = WEDGE_D / 2 + 0.14;
    const comX = m.apexX + this.telemetry.comXM * WORLD_SCALE;
    const comY = m.apexY + this.telemetry.comYM * WORLD_SCALE;
    const initComY = m.apexY + this.telemetry.initialComYM * WORLD_SCALE;

    this.comSphere.position.set(comX, comY, frontZ);
    this.comHalo.position.set(comX, comY, frontZ);

    const lineLeft = m.leftX + 0.1;
    const lineRight = m.apexX + 0.22;

    this.comInitLine.geometry.setFromPoints([
      new THREE.Vector3(lineLeft, initComY, frontZ - 0.04),
      new THREE.Vector3(lineRight, initComY, frontZ - 0.04),
    ]);
    this.comInitLine.computeLineDistances();

    this.comCurrLine.geometry.setFromPoints([
      new THREE.Vector3(lineLeft, comY, frontZ - 0.03),
      new THREE.Vector3(lineRight, comY, frontZ - 0.03),
    ]);
    this.comCurrLine.computeLineDistances();

    const dropW = Math.max(0, initComY - comY);
    const showDrop = dropW > 0.03;
    this.dropBarMesh.visible = showDrop;
    this.dropCapTop.visible = showDrop;
    this.dropCapBot.visible = showDrop;
    if (showDrop) {
      const barX = Math.min(m.apexX - 0.12, comX + 0.24);
      this.dropBarMesh.position.set(barX, (initComY + comY) / 2, frontZ - 0.02);
      this.dropBarMesh.scale.set(1, dropW, 1);
      this.dropCapTop.position.set(barX, initComY, frontZ - 0.02);
      this.dropCapBot.position.set(barX, comY, frontZ - 0.02);
    }

    // 3. Segment-Equivalence Ghost Preview (分段等效法)
    this.disposeGroupChildren(this.ghostGroup);
    this.ghostFromMesh = null;
    this.ghostToMesh = null;

    if (this.config.showEquivalentGhost) {
      const l0 = this.config.initialFraction * L;
      const kc = computeCriticalFraction(this.config.angleDeg);
      const isRight = this.config.initialFraction >= kc;

      if (this.currentTime < 1e-4) {
        // Preview full departure equivalent transfer:
        // Incline segment [-(L - l0), 0] moves to vertical bottom [l0, L]
        if (isRight) {
          this.ghostFromMesh = this.buildGhostTube(-(L - l0), 0, '#0284c7');
          this.ghostToMesh = this.buildGhostTube(l0, L, '#059669');
        } else {
          // Vertical segment [0, l0] moves to bottom of incline [-L, -(L - l0)]
          this.ghostFromMesh = this.buildGhostTube(0, l0, '#0284c7');
          this.ghostToMesh = this.buildGhostTube(-L, -(L - l0), '#059669');
        }
      } else if (isRight && l > l0 + 0.01) {
        // Live moved segment: vacated incline tail [-(L - l0), -(L - l)] -> added vertical bottom [l0, l]
        this.ghostFromMesh = this.buildGhostTube(-(L - l0), -(L - l), '#0284c7');
        this.ghostToMesh = this.buildGhostTube(l0, l, '#059669');
      } else if (!isRight && l < l0 - 0.01) {
        // Live moved segment sliding back down incline
        this.ghostFromMesh = this.buildGhostTube(l, l0, '#0284c7');
        this.ghostToMesh = this.buildGhostTube(-(L - l), -(L - l0), '#059669');
      }

      if (this.ghostFromMesh) this.ghostGroup.add(this.ghostFromMesh);
      if (this.ghostToMesh) this.ghostGroup.add(this.ghostToMesh);
    }
  }

  private emitProjectedLabels(): void {
    const m = this.metrics;
    const frontZ = WEDGE_D / 2 + 0.14;
    const comX = m.apexX + this.telemetry.comXM * WORLD_SCALE;
    const comY = m.apexY + this.telemetry.comYM * WORLD_SCALE;
    const initComY = m.apexY + this.telemetry.initialComYM * WORLD_SCALE;
    const dropW = Math.max(0, initComY - comY);

    const cam = this.stage.camera;

    const comPt = projectWorldToScreen(
      new THREE.Vector3(comX - 0.24, comY + 0.18, frontZ),
      cam,
      this.container
    );

    const barX = Math.min(m.apexX - 0.12, comX + 0.24);
    const dropPt =
      dropW > 0.04
        ? projectWorldToScreen(
            new THREE.Vector3(barX + 0.34, (initComY + comY) / 2, frontZ),
            cam,
            this.container
          )
        : { x: 0, y: 0, visible: false };

    const anglePt = projectWorldToScreen(
      new THREE.Vector3(
        m.leftX + 0.56,
        m.leftY + 0.16,
        WEDGE_D / 2 + 0.06
      ),
      cam,
      this.container
    );

    const hangMidY = m.apexY - (this.telemetry.hangingLengthM * WORLD_SCALE) * 0.5;
    const hangingPt =
      this.telemetry.hangingLengthM > 0.08
        ? projectWorldToScreen(
            new THREE.Vector3(m.apexX + 0.72, hangMidY, 0.06),
            cam,
            this.container
          )
        : { x: 0, y: 0, visible: false };

    this.callbacks.onLabels({
      com: comPt,
      dropBar: dropPt,
      angle: anglePt,
      hanging: hangingPt,
    });
  }

  /** Projects a 3D world point on z=0 to the nearest 1D chain arc coordinate sM (meters) */
  private worldPointToArcM(pt: THREE.Vector3): number {
    const m = this.metrics;
    const cosT = Math.cos(m.angleRad);
    const sinT = Math.sin(m.angleRad);

    // If right of roller center, project onto vertical drop (positive sM)
    if (pt.x >= m.rollerCX) {
      return (m.rollerCY - pt.y) / WORLD_SCALE + (m.arcLenW * 0.5) / WORLD_SCALE;
    }
    // Otherwise project onto incline (negative sM)
    const dx = pt.x - m.rollerCX;
    const dy = pt.y - m.rollerCY;
    const projAlongIncline = dx * cosT + dy * sinT; // negative along down-left
    return projAlongIncline / WORLD_SCALE - (m.arcLenW * 0.5) / WORLD_SCALE;
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.pointerDownClient = { x: e.clientX, y: e.clientY };

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    if (hits.length > 0) {
      this.dragMode = 'chain';
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';

      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
        this.dragStartArcM = this.worldPointToArcM(this.dragIntersect);
      } else {
        this.dragStartArcM = 0;
      }
      this.dragStartFraction = this.config.initialFraction;
      e.stopPropagation();
    } else {
      this.dragMode = 'none';
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    if (this.dragMode === 'chain') {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
        const curArcM = this.worldPointToArcM(this.dragIntersect);
        const deltaM = curArcM - this.dragStartArcM;
        let nextFrac = this.dragStartFraction + deltaM / this.config.lengthM;
        nextFrac = Math.max(0.15, Math.min(0.85, nextFrac));

        // Subtle magnetic snap to critical equilibrium k_c
        const kc = computeCriticalFraction(this.config.angleDeg);
        if (Math.abs(nextFrac - kc) < 0.012) {
          nextFrac = kc;
        }
        nextFrac = Math.round(nextFrac * 1000) / 1000;

        if (Math.abs(nextFrac - this.config.initialFraction) >= 0.001) {
          this.playing = false;
          this.currentTime = 0;
          this.config = { ...this.config, initialFraction: nextFrac };
          this.trajectory = buildSlidingChainTrajectory(this.config);
          this.telemetry = solveSlidingChainFromTrajectory(this.config, this.trajectory, 0);
          this.applyChainAndComState();
          this.callbacks.onInitialFractionDrag(nextFrac);
          this.callbacks.onTelemetry(this.telemetry);
        }
      }
      return;
    }

    // Hover cursor feedback
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    this.stage.renderer.domElement.style.cursor = hits.length > 0 ? 'grab' : 'default';
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    const dx = e.clientX - this.pointerDownClient.x;
    const dy = e.clientY - this.pointerDownClient.y;
    const moved = Math.hypot(dx, dy);

    if (this.dragMode === 'chain') {
      this.dragMode = 'none';
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'grab';
      if (moved < 5) {
        this.callbacks.onTogglePlay();
      }
    }
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  public updateConfig(nextConfig: SlidingChainConfig): void {
    const geometryChanged =
      nextConfig.lengthM !== this.config.lengthM ||
      nextConfig.angleDeg !== this.config.angleDeg;
    const physicsChanged =
      geometryChanged ||
      nextConfig.massKg !== this.config.massKg ||
      nextConfig.initialFraction !== this.config.initialFraction ||
      nextConfig.gravity !== this.config.gravity;

    this.config = { ...nextConfig };

    if (geometryChanged) {
      this.rebuildApparatus();
    }
    if (physicsChanged) {
      this.trajectory = buildSlidingChainTrajectory(this.config);
      this.currentTime = Math.min(this.currentTime, this.trajectory.duration);
      this.telemetry = solveSlidingChainFromTrajectory(
        this.config,
        this.trajectory,
        this.currentTime
      );
      this.callbacks.onTelemetry(this.telemetry);
    }
    this.applyChainAndComState();
  }

  public setPlayback(playing: boolean, speed: number): void {
    this.playing = playing;
    this.playbackSpeed = speed;
    if (playing && this.currentTime >= this.trajectory.duration - 1e-4) {
      this.currentTime = 0;
    }
  }

  public seekTime(t: number): void {
    this.currentTime = Math.max(0, Math.min(this.trajectory.duration, t));
    this.telemetry = solveSlidingChainFromTrajectory(
      this.config,
      this.trajectory,
      this.currentTime
    );
    this.applyChainAndComState();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setCameraPreset(presetId: SlidingChainCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.playing) {
      this.currentTime += dt * this.playbackSpeed;
      if (this.currentTime >= this.trajectory.duration) {
        this.currentTime = this.trajectory.duration;
        this.playing = false;
        this.telemetry = solveSlidingChainFromTrajectory(
          this.config,
          this.trajectory,
          this.currentTime
        );
        this.applyChainAndComState();
        this.callbacks.onTelemetry(this.telemetry);
        this.callbacks.onPlaybackEnd();
      } else {
        this.telemetry = solveSlidingChainFromTrajectory(
          this.config,
          this.trajectory,
          this.currentTime
        );
        this.applyChainAndComState();
        if (now - this.lastTelemetryEmit >= 33) {
          this.lastTelemetryEmit = now;
          this.callbacks.onTelemetry(this.telemetry);
        }
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitProjectedLabels();
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    this.disposeGroupChildren(this.baseGroup);
    this.disposeGroupChildren(this.wedgeGroup);
    this.disposeGroupChildren(this.hitGroup);
    this.disposeGroupChildren(this.comGroup);
    this.disposeGroupChildren(this.ghostGroup);
    this.linkGeo.dispose();
    this.wedgeMat.dispose();
    this.linkMatA.dispose();
    this.linkMatB.dispose();
    this.aluminumTex.dispose();
    this.nameplateTex.dispose();
    this.rulerTex?.dispose();
    this.stage.dispose();
  }
}
