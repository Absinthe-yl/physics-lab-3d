import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  computeSeparationMetrics,
  evaluateSpringPhysics,
  getPhaseLabel,
} from './physics';
import {
  createBaseNameplateTexture,
  createBlockFaceTexture,
  createVerticalRulerTexture,
} from './textures';
import {
  SPRING_CAMERA_PRESETS,
  SpringCameraPresetId,
  SpringLabels,
  SpringPhysicsState,
  SpringSeparationConfig,
  SpringTelemetry,
} from './types';

const WORLD_PER_METER = 4.2;
const Y_SPRING_BASE = 0.56;
const L0_WORLD = 3.2;
const Y_NATURAL = Y_SPRING_BASE + L0_WORLD; // 3.76
const BLOCK_B_H = 0.46;
const BLOCK_A_H = 0.42;
const CONTACT_GAP = 0.003; // prevents z-fighting when A rests on B

const RULER_MIN_CM = -68;
const RULER_MAX_CM = 42;

const HIDDEN_PT: ProjectedPoint = { x: 0, y: 0, visible: false };

function physToWorldY(yPhys: number): number {
  return Y_NATURAL + yPhys * WORLD_PER_METER;
}

function worldToPhysY(yWorld: number): number {
  return (yWorld - Y_NATURAL) / WORLD_PER_METER;
}

/** Reusable 3D vector arrow with crisp cylindrical shaft and conical tip. */
class VectorArrow3D {
  public readonly group = new THREE.Group();
  private readonly shaft: THREE.Mesh;
  private readonly head: THREE.Mesh;
  public readonly tipWorld = new THREE.Vector3();

  constructor(colorHex: string) {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.32,
      metalness: 0.14,
      emissive: colorHex,
      emissiveIntensity: 0.12,
    });
    this.shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 1, 14),
      mat
    );
    this.shaft.position.y = 0.5;
    this.head = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.22, 16), mat);
    this.group.add(this.shaft, this.head);
    this.group.visible = false;
  }

  public setVertical(
    originX: number,
    originY: number,
    originZ: number,
    signedLength: number
  ): boolean {
    const absLen = Math.abs(signedLength);
    if (absLen < 0.08) {
      this.group.visible = false;
      return false;
    }
    const clampedLen = Math.min(absLen, 2.35);
    const headLen = Math.min(0.22, clampedLen * 0.42);
    const shaftLen = Math.max(0.02, clampedLen - headLen);
    const dir = signedLength >= 0 ? 1 : -1;

    this.group.visible = true;
    this.group.position.set(originX, originY, originZ);
    this.group.rotation.z = dir >= 0 ? 0 : Math.PI;

    this.shaft.scale.set(1, shaftLen, 1);
    this.shaft.position.y = shaftLen * 0.5;
    this.head.scale.set(1, headLen / 0.22, 1);
    this.head.position.y = shaftLen + headLen * 0.5;

    this.tipWorld.set(originX, originY + dir * (clampedLen + 0.18), originZ);
    return true;
  }

  public dispose(): void {
    this.shaft.geometry.dispose();
    this.head.geometry.dispose();
    (this.shaft.material as THREE.Material).dispose();
  }
}

export interface SpringSceneCallbacks {
  onTelemetry: (telemetry: SpringTelemetry) => void;
  onLabels: (labels: SpringLabels) => void;
  onDragParamChange: (patch: Partial<SpringSeparationConfig>) => void;
}

export function buildInitialSpringTelemetry(
  config: SpringSeparationConfig
): SpringTelemetry {
  const state = evaluateSpringPhysics(config, 0);
  return {
    ...state,
    playing: true,
    speed: 0.25,
    isDragging: false,
    isFreezeHighlighting: false,
    phaseLabel: getPhaseLabel(config, state),
  };
}

export class SpringSeparationScene {
  private readonly container: HTMLElement;
  private readonly stage: StudioStage;
  private readonly cameraRig: CameraRig;
  private readonly callbacks: SpringSceneCallbacks;

  private config: SpringSeparationConfig;
  private simTime = 0;
  private playing = true;
  private speed = 0.25;
  private sepFreezeRemaining = 0;
  private hasFrozenThisCycle = false;
  private rafId = 0;
  private lastFrameMs = 0;
  private lastTelemetryMs = 0;
  private pulsePhase = 0;

  // Dynamic helical spring geometry
  private readonly springCoils = 11.5;
  private readonly springPathSegs = 192;
  private readonly springRadialSegs = 10;
  private readonly springHelixR = 0.34;
  private readonly springWireR = 0.042;
  private springGeometry!: THREE.BufferGeometry;
  private springMesh!: THREE.Mesh;

  // Blocks & dynamic face plates
  private blockBGroup!: THREE.Group;
  private blockBMesh!: THREE.Mesh;
  private blockBPlate!: THREE.Mesh;
  private blockBTexture: THREE.CanvasTexture | null = null;

  private blockAGroup!: THREE.Group;
  private blockAMesh!: THREE.Mesh;
  private blockAPlate!: THREE.Mesh;
  private blockATexture: THREE.CanvasTexture | null = null;
  private pullRingMesh!: THREE.Mesh;

  // 3D Reference markers & critical separation ring
  private natLineGroup!: THREE.Group;
  private eqLineGroup!: THREE.Group;
  private initTickMesh!: THREE.Mesh;
  private sepRingMesh!: THREE.Mesh;
  private sepRingMat!: THREE.MeshStandardMaterial;

  // 3D Vectors (clean key forces matching mini-chart palette)
  private arrowSpring!: VectorArrow3D;
  private arrowNormal!: VectorArrow3D;
  private arrowPull!: VectorArrow3D;
  private arrowRestoring!: VectorArrow3D;

  // Direct 3D drag state
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly dragPlane = new THREE.Plane();
  private readonly dragHit = new THREE.Vector3();
  private pointerDownInsideCanvas = false;
  private isDragging = false;
  private dragOffsetY = 0;

  private readonly resizeObserver: ResizeObserver;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: SpringSeparationConfig,
    callbacks: SpringSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 34,
      shadowExtent: 9,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      SPRING_CAMERA_PRESETS,
      'front',
      {
        minDistance: 5.5,
        maxDistance: 26,
        minPolarAngle: 0.18,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 2.8,
      }
    );

    this.buildApparatus();
    this.refreshBlockTextures();
    this.applyStateToScene(evaluateSpringPhysics(this.config, 0), 0);

    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.lastFrameMs = performance.now();
    this.emitTelemetry(evaluateSpringPhysics(this.config, 0));
    this.loop(this.lastFrameMs);
  }

  private buildApparatus(): void {
    const { scene, renderer } = this.stage;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // 1. Heavy Dark-Anodized Base Plate
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#1e2532',
      roughness: 0.42,
      metalness: 0.58,
    });
    const baseW = 4.6;
    const baseH = 0.42;
    const baseD = 2.6;
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, baseH, baseD),
      baseMat
    );
    baseMesh.position.set(0, baseH / 2, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    scene.add(baseMesh);

    // Front engraved nameplate (strict 1:1 world aspect ratio, title ONLY)
    const plateW = 3.5;
    const plateH = 0.31;
    const plateTex = createBaseNameplateTexture(plateW, plateH, maxAniso);
    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.36,
        metalness: 0.25,
      })
    );
    plateMesh.position.set(0, baseH / 2, baseD / 2 + 0.008);
    scene.add(plateMesh);

    // Spring mounting pedestal on top of base
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.26,
      metalness: 0.82,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.35,
      metalness: 0.72,
    });

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.62, 0.14, 36),
      darkSteelMat
    );
    pedestal.position.set(0, baseH + 0.07, 0);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    // 2. Twin Brushed-Steel Vertical Frame Columns + Top Crossbeam
    const colH = 5.65;
    const colX = 1.72;
    for (const sx of [-1, 1]) {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, colH, 24),
        steelMat
      );
      col.position.set(sx * colX, baseH + colH / 2, -0.18);
      col.castShadow = true;
      scene.add(col);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.18, 0.14, 24),
        darkSteelMat
      );
      collar.position.set(sx * colX, baseH + 0.07, -0.18);
      scene.add(collar);
    }

    const crossbeam = new THREE.Mesh(
      new THREE.BoxGeometry(colX * 2 + 0.44, 0.18, 0.32),
      darkSteelMat
    );
    crossbeam.position.set(0, baseH + colH + 0.09, -0.18);
    crossbeam.castShadow = true;
    scene.add(crossbeam);

    // 3. 4K Vertical Precision Ruler (left side inside frame)
    const rulerMinY = physToWorldY(RULER_MIN_CM / 100);
    const rulerMaxY = physToWorldY(RULER_MAX_CM / 100);
    const rulerH = rulerMaxY - rulerMinY;
    const rulerW = 0.56;
    const rulerCenterY = (rulerMinY + rulerMaxY) / 2;

    const rulerBack = new THREE.Mesh(
      new THREE.BoxGeometry(rulerW, rulerH, 0.06),
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.45,
        metalness: 0.4,
      })
    );
    rulerBack.position.set(-1.26, rulerCenterY, -0.18);
    rulerBack.castShadow = true;
    scene.add(rulerBack);

    const rulerTex = createVerticalRulerTexture(
      rulerW,
      rulerH,
      RULER_MIN_CM,
      RULER_MAX_CM,
      maxAniso
    );
    const rulerFace = new THREE.Mesh(
      new THREE.PlaneGeometry(rulerW, rulerH),
      new THREE.MeshStandardMaterial({
        map: rulerTex,
        roughness: 0.52,
        metalness: 0.06,
      })
    );
    rulerFace.position.set(-1.26, rulerCenterY, -0.18 + 0.03 + 0.004);
    scene.add(rulerFace);

    // 4. Real 3D Helical Metal Spring Mesh
    this.springGeometry = this.allocateSpringGeometry();
    const springMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.22,
      metalness: 0.88,
    });
    this.springMesh = new THREE.Mesh(this.springGeometry, springMat);
    this.springMesh.castShadow = true;
    this.springMesh.receiveShadow = true;
    scene.add(this.springMesh);

    // 5. Block B (Lower / Oscillator single block)
    this.blockBGroup = new THREE.Group();
    const blockBMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.34,
      metalness: 0.18,
    });
    this.blockBMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, BLOCK_B_H, 0.86),
      blockBMat
    );
    this.blockBMesh.position.y = BLOCK_B_H / 2;
    this.blockBMesh.castShadow = true;
    this.blockBMesh.receiveShadow = true;
    this.blockBGroup.add(this.blockBMesh);

    // Spring-to-Block B flange under bottom face
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.04, 28),
      darkSteelMat
    );
    flange.position.y = -0.02;
    this.blockBGroup.add(flange);

    this.blockBPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(1.04, 0.34),
      new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.08 })
    );
    this.blockBPlate.position.set(0, BLOCK_B_H / 2, 0.43 + 0.006);
    this.blockBGroup.add(this.blockBPlate);
    scene.add(this.blockBGroup);

    // 6. Block A (Upper block in separation mode)
    this.blockAGroup = new THREE.Group();
    const blockAMat = new THREE.MeshStandardMaterial({
      color: '#ea580c',
      roughness: 0.34,
      metalness: 0.16,
    });
    this.blockAMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, BLOCK_A_H, 0.76),
      blockAMat
    );
    this.blockAMesh.position.y = BLOCK_A_H / 2;
    this.blockAMesh.castShadow = true;
    this.blockAMesh.receiveShadow = true;
    this.blockAGroup.add(this.blockAMesh);

    this.blockAPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.88, 0.30),
      new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.08 })
    );
    this.blockAPlate.position.set(0, BLOCK_A_H / 2, 0.38 + 0.006);
    this.blockAGroup.add(this.blockAPlate);

    // Top metallic pull ring for pull-up mode
    this.pullRingMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.024, 12, 24),
      steelMat
    );
    this.pullRingMesh.position.set(0, BLOCK_A_H + 0.08, 0);
    this.blockAGroup.add(this.pullRingMesh);
    scene.add(this.blockAGroup);

    // 7. Reference Lines (Natural length, Equilibrium, Initial tick)
    this.natLineGroup = this.createRefBar('#059669', 2.28);
    this.natLineGroup.position.set(0.12, Y_NATURAL, -0.15);
    scene.add(this.natLineGroup);

    this.eqLineGroup = this.createRefBar('#2563eb', 2.28);
    this.eqLineGroup.position.set(0.12, Y_NATURAL, -0.15);
    scene.add(this.eqLineGroup);

    const tickGeo = new THREE.ConeGeometry(0.065, 0.14, 12);
    tickGeo.rotateZ(-Math.PI / 2);
    this.initTickMesh = new THREE.Mesh(
      tickGeo,
      new THREE.MeshStandardMaterial({
        color: '#d97706',
        roughness: 0.35,
        metalness: 0.2,
      })
    );
    this.initTickMesh.position.set(-0.92, Y_NATURAL, -0.11);
    scene.add(this.initTickMesh);

    // 8. Critical Separation Highlight Ring (glowing torus at separation contact height)
    this.sepRingMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.3,
      transparent: true,
      opacity: 0.88,
    });
    this.sepRingMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.026, 14, 48),
      this.sepRingMat
    );
    this.sepRingMesh.rotation.x = Math.PI / 2;
    this.sepRingMesh.visible = false;
    scene.add(this.sepRingMesh);

    // 9. 3D Force Arrows (colors aligned with live mini-chart)
    this.arrowSpring = new VectorArrow3D('#059669');
    this.arrowNormal = new VectorArrow3D('#be123c');
    this.arrowPull = new VectorArrow3D('#2563eb');
    this.arrowRestoring = new VectorArrow3D('#be123c');

    scene.add(
      this.arrowSpring.group,
      this.arrowNormal.group,
      this.arrowPull.group,
      this.arrowRestoring.group
    );
  }

  private createRefBar(colorHex: string, width: number): THREE.Group {
    const group = new THREE.Group();
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.018, 0.018),
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.2,
        transparent: true,
        opacity: 0.72,
      })
    );
    group.add(bar);
    return group;
  }

  private allocateSpringGeometry(): THREE.BufferGeometry {
    const rings = this.springPathSegs + 1;
    const radial = this.springRadialSegs + 1;
    const vertCount = rings * radial;
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const indices: number[] = [];

    for (let i = 0; i < this.springPathSegs; i++) {
      for (let j = 0; j < this.springRadialSegs; j++) {
        const a = i * radial + j;
        const b = (i + 1) * radial + j;
        const c = (i + 1) * radial + (j + 1);
        const d = i * radial + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setIndex(indices);
    return geo;
  }

  private updateSpringMesh(bottomY: number, topY: number): void {
    const safeTop = Math.max(bottomY + 0.36, topY);
    const span = safeTop - bottomY;
    const posAttr = this.springGeometry.getAttribute(
      'position'
    ) as THREE.BufferAttribute;
    const normAttr = this.springGeometry.getAttribute(
      'normal'
    ) as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const normArr = normAttr.array as Float32Array;

    const R = this.springHelixR;
    const r = this.springWireR;
    const totalAngle = this.springCoils * Math.PI * 2;
    const radialCount = this.springRadialSegs + 1;

    const tan = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const binormal = new THREE.Vector3();

    for (let i = 0; i <= this.springPathSegs; i++) {
      const u = i / this.springPathSegs;
      const theta = u * totalAngle;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Smooth flat end-turns for first/last 4% so spring seats cleanly
      const smoothU =
        u < 0.04
          ? 0.02 * (u / 0.04) * (u / 0.04)
          : u > 0.96
            ? 1 - 0.02 * ((1 - u) / 0.04) * ((1 - u) / 0.04)
            : 0.02 + ((u - 0.04) / 0.92) * 0.96;

      const cx = R * cosT;
      const cy = bottomY + smoothU * span;
      const cz = R * sinT;

      // Tangent along helix
      tan.set(-R * sinT * totalAngle, span, R * cosT * totalAngle).normalize();
      // Outward radial normal
      normal.set(cosT, 0, sinT);
      // Orthogonalize normal to tangent
      binormal.crossVectors(tan, normal).normalize();
      normal.crossVectors(binormal, tan).normalize();

      for (let j = 0; j <= this.springRadialSegs; j++) {
        const phi = (j / this.springRadialSegs) * Math.PI * 2;
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);

        const nx = normal.x * cosP + binormal.x * sinP;
        const ny = normal.y * cosP + binormal.y * sinP;
        const nz = normal.z * cosP + binormal.z * sinP;

        const idx = (i * radialCount + j) * 3;
        posArr[idx] = cx + r * nx;
        posArr[idx + 1] = cy + r * ny;
        posArr[idx + 2] = cz + r * nz;
        normArr[idx] = nx;
        normArr[idx + 1] = ny;
        normArr[idx + 2] = nz;
      }
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    this.springGeometry.computeBoundingSphere();
  }

  private refreshBlockTextures(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    if (this.blockBTexture) {
      this.blockBTexture.dispose();
    }
    const isOsc = this.config.mode === 'oscillator';
    this.blockBTexture = createBlockFaceTexture(
      isOsc ? '振子' : 'B',
      `${(isOsc ? this.config.oscMass : this.config.massB).toFixed(1)} kg`,
      isOsc ? '#4f46e5' : '#2563eb',
      isOsc ? '#3730a3' : '#1d4ed8',
      1.04,
      0.34,
      maxAniso
    );
    const bMat = this.blockBPlate.material as THREE.MeshStandardMaterial;
    bMat.map = this.blockBTexture;
    bMat.needsUpdate = true;

    if (this.blockATexture) {
      this.blockATexture.dispose();
    }
    this.blockATexture = createBlockFaceTexture(
      'A',
      `${this.config.massA.toFixed(1)} kg`,
      '#ea580c',
      '#c2410c',
      0.88,
      0.30,
      maxAniso
    );
    const aMat = this.blockAPlate.material as THREE.MeshStandardMaterial;
    aMat.map = this.blockATexture;
    aMat.needsUpdate = true;
  }

  private applyStateToScene(state: SpringPhysicsState, dt: number): void {
    const isOsc = this.config.mode === 'oscillator';
    const isPullUp =
      !isOsc && this.config.separationSubMode === 'pull-up';

    const yBWorld = physToWorldY(state.yB);
    const yAWorld = physToWorldY(state.yA) + BLOCK_B_H + CONTACT_GAP;

    this.updateSpringMesh(Y_SPRING_BASE, yBWorld - 0.04);
    this.blockBGroup.position.set(0, yBWorld, 0);

    this.blockAGroup.visible = !isOsc;
    this.pullRingMesh.visible = isPullUp;
    if (!isOsc) {
      this.blockAGroup.position.set(0, yAWorld, 0);
    }

    // Reference lines
    const yEqWorld = physToWorldY(state.yEq);
    const yInitWorld = physToWorldY(state.yInit);
    this.natLineGroup.position.y = Y_NATURAL;
    this.eqLineGroup.position.y = yEqWorld;

    const showInitTick = Math.abs(state.yInit - state.yEq) > 0.015;
    this.initTickMesh.visible = showInitTick;
    if (showInitTick) {
      this.initTickMesh.position.y = yInitWorld;
    }

    // Critical Separation Highlight Ring (golden pulse at A-B contact seam)
    const isCriticalGlow =
      !isOsc &&
      state.ySep !== null &&
      (state.atSeparationInstant || this.sepFreezeRemaining > 0);
    if (!isOsc && state.ySep !== null) {
      this.sepRingMesh.visible = true;
      const ringY = physToWorldY(state.ySep) + BLOCK_B_H;
      this.sepRingMesh.position.set(0, ringY, 0);

      if (isCriticalGlow) {
        this.pulsePhase += dt * 11;
        const s = 1.06 + 0.08 * Math.sin(this.pulsePhase);
        this.sepRingMesh.scale.set(s, s, 1);
        this.sepRingMat.color.set('#fbbf24');
        this.sepRingMat.emissive.set('#f59e0b');
        this.sepRingMat.emissiveIntensity = 0.95 + 0.3 * Math.sin(this.pulsePhase);
        this.sepRingMat.opacity = 0.98;
      } else {
        this.sepRingMesh.scale.set(1, 1, 1);
        this.sepRingMat.color.set('#f59e0b');
        this.sepRingMat.emissive.set('#f59e0b');
        this.sepRingMat.emissiveIntensity = 0.28;
        this.sepRingMat.opacity = 0.62;
      }
    } else {
      this.sepRingMesh.visible = false;
    }

    // 3D Force Arrows (clean key forces only, zero visual clutter)
    const forceScale = 0.042; // world units per Newton

    let showSpring = false;
    let showPull = false;
    let showRestoring = false;

    if (!isOsc) {
      showSpring = this.arrowSpring.setVertical(
        -0.46,
        yBWorld + BLOCK_B_H * 0.5,
        0.26,
        state.springForceN * forceScale
      );
      this.arrowNormal.setVertical(
        0.52,
        yAWorld,
        0.26,
        state.normalForceN * forceScale
      );
      showPull = isPullUp
        ? this.arrowPull.setVertical(
            0,
            yAWorld + BLOCK_A_H + 0.14,
            0,
            state.pullForceN * forceScale
          )
        : this.arrowPull.setVertical(0, 0, 0, 0);
      this.arrowRestoring.setVertical(0, 0, 0, 0);
    } else {
      this.arrowNormal.setVertical(0, 0, 0, 0);
      this.arrowPull.setVertical(0, 0, 0, 0);
      showSpring = this.arrowSpring.setVertical(
        -0.42,
        yBWorld + BLOCK_B_H * 0.5,
        0.26,
        state.springForceN * forceScale
      );
      showRestoring = this.arrowRestoring.setVertical(
        0.56,
        yBWorld + BLOCK_B_H * 0.5,
        0.22,
        state.restoringForceN * forceScale
      );
    }

    // Project 3D label anchors:
    // - Reference height markers strictly LEFT of ruler (x = -2.25)
    // - Key force pills strictly RIGHT at well-separated heights (x = 1.28)
    const cam = this.stage.camera;
    const el = this.container;

    const proj = (v: THREE.Vector3, active: boolean): ProjectedPoint =>
      active ? projectWorldToScreen(v, cam, el) : HIDDEN_PT;

    const natAnchor = new THREE.Vector3(-2.25, Y_NATURAL, -0.15);
    const eqAnchor = new THREE.Vector3(-2.25, yEqWorld, -0.15);
    const showSepMark =
      !isOsc &&
      state.ySep !== null &&
      Math.abs(state.ySep) > 0.015 &&
      Math.abs(state.ySep - state.yEq) > 0.025;
    const sepAnchor = new THREE.Vector3(
      -2.25,
      state.ySep !== null ? physToWorldY(state.ySep) : Y_NATURAL,
      -0.15
    );

    const pullAnchor = new THREE.Vector3(1.28, yAWorld + BLOCK_A_H + 0.34, 0.15);
    const normalAnchor = new THREE.Vector3(1.28, yBWorld + BLOCK_B_H, 0.15);
    const springAnchor = new THREE.Vector3(
      1.28,
      (Y_SPRING_BASE + yBWorld) * 0.5,
      0.15
    );
    const restoringAnchor = new THREE.Vector3(
      1.28,
      yBWorld + BLOCK_B_H * 0.72,
      0.15
    );

    this.callbacks.onLabels({
      fSpring: proj(springAnchor, showSpring),
      fNormal: proj(normalAnchor, !isOsc),
      fPull: proj(pullAnchor, showPull),
      fRestoring: proj(restoringAnchor, showRestoring),
      sepMark: proj(sepAnchor, showSepMark),
      eqMark: proj(eqAnchor, Math.abs(yEqWorld - Y_NATURAL) > 0.25),
      natMark: proj(natAnchor, true),
    });
  }

  // --- Direct 3D Mouse Drag on Blocks ---
  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private getDraggableMeshes(): THREE.Object3D[] {
    return this.config.mode === 'oscillator'
      ? [this.blockBMesh, this.blockBPlate]
      : [this.blockAMesh, this.blockAPlate, this.blockBMesh, this.blockBPlate];
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInsideCanvas = true;
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hits = this.raycaster.intersectObjects(this.getDraggableMeshes(), false);
    if (hits.length === 0) return;

    this.isDragging = true;
    this.playing = false;
    this.cameraRig.setEnabled(false);

    // Build vertical drag plane facing the camera through the spring axis
    const camDir = new THREE.Vector3();
    this.stage.camera.getWorldDirection(camDir);
    camDir.y = 0;
    if (camDir.lengthSq() < 1e-4) camDir.set(0, 0, -1);
    camDir.normalize();
    this.dragPlane.setFromNormalAndCoplanarPoint(camDir, new THREE.Vector3(0, 0, 0));

    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHit)) {
      this.dragOffsetY = this.blockBGroup.position.y - this.dragHit.y;
    } else {
      this.dragOffsetY = 0;
    }

    this.stage.renderer.domElement.style.cursor = 'grabbing';
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    if (!this.isDragging) {
      const hits = this.raycaster.intersectObjects(this.getDraggableMeshes(), false);
      this.stage.renderer.domElement.style.cursor =
        hits.length > 0 ? 'grab' : 'default';
      return;
    }

    if (!this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHit)) return;
    const targetWorldY = this.dragHit.y + this.dragOffsetY;
    const yPhys = worldToPhysY(targetWorldY);

    if (this.config.mode === 'oscillator') {
      const yEq = -(this.config.oscMass * 10) / this.config.stiffnessK;
      const minX = Math.max(-0.38, -0.64 - yEq);
      const maxX = Math.min(0.38, 0.36 - yEq);
      const newAmp = Math.max(minX, Math.min(maxX, yPhys - yEq));
      const rounded = Math.round(newAmp * 100) / 100;
      this.config = { ...this.config, oscAmplitudeM: rounded };
      this.simTime = 0;
      this.callbacks.onDragParamChange({ oscAmplitudeM: rounded });
    } else if (this.config.separationSubMode === 'compress-release') {
      const xEq =
        ((this.config.massA + this.config.massB) * 10) / this.config.stiffnessK;
      const newComp = Math.max(xEq + 0.04, Math.min(0.64, -yPhys));
      const rounded = Math.round(newComp * 100) / 100;
      this.config = { ...this.config, initialCompressionM: rounded };
      this.simTime = 0;
      this.callbacks.onDragParamChange({ initialCompressionM: rounded });
    } else {
      // Pull-up mode: dragging upward scrubs directly along the pull-up trajectory
      const metrics = computeSeparationMetrics(this.config);
      const s = Math.max(0, yPhys - metrics.yEq);
      const tFromS = Math.sqrt((2 * s) / Math.max(this.config.pullAccel, 0.1));
      this.simTime = Math.max(0, Math.min(metrics.duration, tFromS));
    }

    const state = evaluateSpringPhysics(this.config, this.simTime);
    this.applyStateToScene(state, 0);
    this.emitTelemetry(state);
  };

  private handlePointerUp = (): void => {
    if (!this.pointerDownInsideCanvas) return;
    this.pointerDownInsideCanvas = false;

    if (!this.isDragging) return;
    this.isDragging = false;
    this.cameraRig.setEnabled(true);
    this.stage.renderer.domElement.style.cursor = 'grab';

    // Immediately release and run real dynamics from dragged state
    if (
      this.config.mode === 'oscillator' ||
      this.config.separationSubMode === 'compress-release'
    ) {
      this.simTime = 0;
      this.hasFrozenThisCycle = false;
    }
    this.sepFreezeRemaining = 0;
    this.playing = true;
    const state = evaluateSpringPhysics(this.config, this.simTime);
    if (state.tSep !== null && this.simTime < state.tSep - 1e-4) {
      this.hasFrozenThisCycle = false;
    }
    this.emitTelemetry(state);
  };

  // --- Public Control API ---
  public updateConfig(next: SpringSeparationConfig): void {
    const modeChanged =
      next.mode !== this.config.mode ||
      next.separationSubMode !== this.config.separationSubMode;
    const massChanged =
      next.massA !== this.config.massA ||
      next.massB !== this.config.massB ||
      next.oscMass !== this.config.oscMass ||
      modeChanged;

    this.config = { ...next };
    if (massChanged) {
      this.refreshBlockTextures();
    }
    if (modeChanged) {
      this.simTime = 0;
      this.playing = true;
      this.sepFreezeRemaining = 0;
      this.hasFrozenThisCycle = false;
    } else {
      const stateCheck = evaluateSpringPhysics(this.config, this.simTime);
      if (this.simTime > stateCheck.duration) {
        this.simTime = 0;
        this.sepFreezeRemaining = 0;
        this.hasFrozenThisCycle = false;
      }
    }
    const state = evaluateSpringPhysics(this.config, this.simTime);
    this.applyStateToScene(state, 0);
    this.emitTelemetry(state);
  }

  public setCameraPreset(presetId: SpringCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public togglePlay(): void {
    const state = evaluateSpringPhysics(this.config, this.simTime);
    if (!this.playing && this.simTime >= state.duration - 0.01) {
      this.simTime = 0;
      this.hasFrozenThisCycle = false;
    }
    this.sepFreezeRemaining = 0;
    this.playing = !this.playing;
    this.emitTelemetry(evaluateSpringPhysics(this.config, this.simTime));
  }

  public seek(t: number): void {
    const state = evaluateSpringPhysics(this.config, t);
    this.simTime = state.t;
    this.sepFreezeRemaining = 0;
    if (state.tSep !== null && this.simTime < state.tSep - 1e-4) {
      this.hasFrozenThisCycle = false;
    }
    this.applyStateToScene(state, 0);
    this.emitTelemetry(state);
  }

  public jumpToSeparation(): void {
    const metrics = computeSeparationMetrics(this.config);
    if (metrics.tSep === null) return;
    this.playing = false;
    this.sepFreezeRemaining = 0;
    this.hasFrozenThisCycle = true;
    this.simTime = metrics.tSep;
    const state = evaluateSpringPhysics(this.config, this.simTime);
    this.applyStateToScene(state, 0);
    this.emitTelemetry(state);
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
    this.emitTelemetry(evaluateSpringPhysics(this.config, this.simTime));
  }

  public restart(): void {
    this.simTime = 0;
    this.playing = true;
    this.sepFreezeRemaining = 0;
    this.hasFrozenThisCycle = false;
    const state = evaluateSpringPhysics(this.config, 0);
    this.applyStateToScene(state, 0);
    this.emitTelemetry(state);
  }

  private emitTelemetry(state: SpringPhysicsState): void {
    this.callbacks.onTelemetry({
      ...state,
      playing: this.playing,
      speed: this.speed,
      isDragging: this.isDragging,
      isFreezeHighlighting: this.sepFreezeRemaining > 0,
      phaseLabel: getPhaseLabel(this.config, state),
    });
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing && !this.isDragging) {
      if (this.sepFreezeRemaining > 0) {
        this.sepFreezeRemaining = Math.max(0, this.sepFreezeRemaining - dt);
      } else {
        const prevT = this.simTime;
        const probe = evaluateSpringPhysics(this.config, this.simTime);
        const nextT = this.simTime + dt * this.speed;

        if (
          this.config.mode === 'separation' &&
          probe.tSep !== null &&
          !this.hasFrozenThisCycle &&
          prevT < probe.tSep &&
          nextT >= probe.tSep
        ) {
          this.simTime = probe.tSep;
          this.sepFreezeRemaining = 1.0;
          this.hasFrozenThisCycle = true;
        } else {
          this.simTime = nextT;
          if (this.simTime >= probe.duration) {
            if (this.config.mode === 'oscillator') {
              this.simTime = this.simTime % probe.duration;
            } else {
              this.simTime = 0;
              this.hasFrozenThisCycle = false;
            }
          }
        }
      }
    }

    const state = evaluateSpringPhysics(this.config, this.simTime);
    this.cameraRig.update(dt);
    this.applyStateToScene(state, dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    if (nowMs - this.lastTelemetryMs >= 33) {
      this.lastTelemetryMs = nowMs;
      this.emitTelemetry(state);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);

    this.blockATexture?.dispose();
    this.blockBTexture?.dispose();
    this.springGeometry.dispose();
    this.arrowSpring.dispose();
    this.arrowNormal.dispose();
    this.arrowPull.dispose();
    this.arrowRestoring.dispose();

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
