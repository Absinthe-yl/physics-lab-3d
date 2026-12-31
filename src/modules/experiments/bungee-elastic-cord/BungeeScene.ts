import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  computeCriticalMetrics,
  depthToDescendingTime,
  solveBungeeAtTime,
} from './physics';
import {
  createBungeeNameplateTexture,
  createDepthRulerTexture,
} from './textures';
import {
  BUNGEE_CAMERA_PRESETS,
  BungeeCameraPresetId,
  BungeeConfig,
  BungeeTelemetry,
} from './types';

const PIVOT_Y = 4.62;
const COLUMN_X = -1.24;
const COLUMN_Z = -0.18;
const RULER_W = 0.34;
const RULER_D = 0.18;
const RULER_TOP_MARGIN = 0.22;
const RULER_USABLE_DROP = 3.98; // world units for [0, maxDepthM]
const RULER_H = RULER_TOP_MARGIN + RULER_USABLE_DROP + 0.12;
const DEFAULT_RULER_MAX_M = 3.5;
const BOB_RADIUS = 0.135;

const CORD_SEGMENTS = 32;
const CORD_RADIAL = 8;

export interface BungeeLabels {
  origin: ProjectedPoint;
  taut: ProjectedPoint;
  eq: ProjectedPoint;
  bottom: ProjectedPoint;
  mg: ProjectedPoint;
  fElastic: ProjectedPoint;
}

export interface BungeeSceneCallbacks {
  onTelemetry: (telemetry: BungeeTelemetry) => void;
  onLabels: (labels: BungeeLabels) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}

interface SculptedArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
}

function createSculptedArrow(colorHex: number): SculptedArrow {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.18,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 16);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.07, 0.19, 18);
  headGeo.translate(0, 0.095, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);
  group.visible = false;

  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const norm = new THREE.Vector3();

  return {
    group,
    shaft,
    head,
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

      const headLen = Math.min(0.19, length * 0.42);
      const shaftLen = Math.max(0.02, length - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.19, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

interface CriticalBand {
  group: THREE.Group;
  barMat: THREE.MeshStandardMaterial;
  tipMat: THREE.MeshStandardMaterial;
}

function createCriticalBand(colorHex: number): CriticalBand {
  const group = new THREE.Group();
  const barMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.45,
    roughness: 0.3,
    metalness: 0.1,
  });
  // Horizontal translucent glowing guide bar from ruler right edge across drop axis
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.016, 0.016), barMat);
  bar.position.set(-0.24, 0, -0.08);
  group.add(bar);

  // Subtle horizontal ring around drop axis
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.008, 10, 32),
    barMat
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0, 0);
  group.add(ring);

  // Small crisp pointer arrow hugging the ruler column
  const tipMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.2,
  });
  const tipGeo = new THREE.ConeGeometry(0.042, 0.095, 12);
  tipGeo.rotateZ(-Math.PI / 2);
  const tip = new THREE.Mesh(tipGeo, tipMat);
  tip.position.set(COLUMN_X + RULER_W / 2 + 0.055, 0, COLUMN_Z + RULER_D / 2 + 0.02);
  group.add(tip);

  return { group, barMat, tipMat };
}

/**
 * Creates a reusable BufferGeometry for a smooth 3D tubular cord updated in-place each frame.
 */
function createDynamicCordGeometry(): THREE.BufferGeometry {
  const ringCount = CORD_SEGMENTS + 1;
  const vertCount = ringCount * (CORD_RADIAL + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  for (let i = 0; i < CORD_SEGMENTS; i++) {
    for (let j = 0; j < CORD_RADIAL; j++) {
      const a = i * (CORD_RADIAL + 1) + j;
      const b = (i + 1) * (CORD_RADIAL + 1) + j;
      const c = (i + 1) * (CORD_RADIAL + 1) + (j + 1);
      const d = i * (CORD_RADIAL + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

export class BungeeScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: BungeeConfig;
  private callbacks: BungeeSceneCallbacks;
  private anisotropy: number;

  // Dynamic ruler scale & texture
  private rulerMaxM = DEFAULT_RULER_MAX_M;
  private worldScale = RULER_USABLE_DROP / DEFAULT_RULER_MAX_M;
  private rulerFrontMat!: THREE.MeshStandardMaterial;
  private rulerTexture!: THREE.CanvasTexture;

  // Dynamic 3D cord
  private cordGeo!: THREE.BufferGeometry;
  private cordMat!: THREE.MeshStandardMaterial;
  private cordMesh!: THREE.Mesh;

  // Crimson sphere & interactive hitbox
  private bobGroup = new THREE.Group();
  private bobMat!: THREE.MeshStandardMaterial;
  private bobHaloMesh!: THREE.Mesh;
  private bobHitbox!: THREE.Mesh;

  // Ruler live depth cursor
  private rulerCursorGroup = new THREE.Group();

  // Critical marker bands
  private tautBand!: CriticalBand;
  private eqBand!: CriticalBand;
  private bottomBand!: CriticalBand;

  // Force vectors
  private arrowMg!: SculptedArrow;
  private arrowFElastic!: SculptedArrow;

  // Playback & drag state
  private time = 0;
  private playing = true;
  private speed = 0.5;
  private isDragging = false;
  private hoveredBob = false;
  private pointerDownOnCanvas = false;

  // Raycaster & drag plane
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  // Reusable math temporaries (zero per-frame allocation)
  private readonly tmpHit = new THREE.Vector3();
  private readonly tmpOrigin = new THREE.Vector3();
  private readonly downDir = new THREE.Vector3(0, -1, 0);
  private readonly upDir = new THREE.Vector3(0, 1, 0);
  private readonly cordPoints: THREE.Vector3[] = Array.from(
    { length: CORD_SEGMENTS + 1 },
    () => new THREE.Vector3()
  );
  private readonly tmpTangent = new THREE.Vector3();
  private readonly tmpNormal = new THREE.Vector3();
  private readonly tmpBinormal = new THREE.Vector3();
  private readonly zAxis = new THREE.Vector3(0, 0, 1);
  private readonly xAxis = new THREE.Vector3(1, 0, 0);

  // Label projection anchor points
  private readonly originLabelPos = new THREE.Vector3(0.24, PIVOT_Y + 0.06, 0);
  private readonly tautLabelPos = new THREE.Vector3();
  private readonly eqLabelPos = new THREE.Vector3();
  private readonly bottomLabelPos = new THREE.Vector3();
  private readonly mgLabelPos = new THREE.Vector3();
  private readonly fElasticLabelPos = new THREE.Vector3();

  private rafId = 0;
  private lastTs = 0;
  private lastTelemetryEmitTs = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: BungeeConfig,
    callbacks: BungeeSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 33,
      shadowExtent: 10,
      gridSize: 72,
      gridDivisions: 72,
    });

    this.anisotropy = Math.min(
      16,
      this.stage.renderer.capabilities.getMaxAnisotropy()
    );

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      BUNGEE_CAMERA_PRESETS,
      'front',
      {
        minDistance: 2.8,
        maxDistance: 20,
        minHorizontalHalfSpan: 2.2,
      }
    );

    this.buildStandAndRuler();
    this.buildCriticalBands();
    this.buildCordAndBob();
    this.buildForceVectors();

    this.syncRulerScale();
    this.bindEvents();
    this.syncVisuals();
    this.emitTelemetry(true);

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  private buildStandAndRuler(): void {
    const baseW = 3.35;
    const baseH = 0.24;
    const baseD = 1.65;
    const baseCenterX = -0.35;
    const baseCenterZ = -0.1;

    // Dark rubber plinth
    const plinth = new THREE.Mesh(
      new RoundedBoxGeometry(baseW + 0.1, 0.06, baseD + 0.1, 3, 0.025),
      new THREE.MeshStandardMaterial({
        color: '#1e2430',
        roughness: 0.65,
        metalness: 0.25,
      })
    );
    plinth.position.set(baseCenterX, 0.03, baseCenterZ);
    plinth.receiveShadow = true;
    this.stage.scene.add(plinth);

    // Heavy anodized iron stand base
    const ironMat = new THREE.MeshStandardMaterial({
      color: '#2d3748',
      roughness: 0.42,
      metalness: 0.62,
    });
    const baseBody = new THREE.Mesh(
      new RoundedBoxGeometry(baseW, baseH, baseD, 4, 0.04),
      ironMat
    );
    baseBody.position.set(baseCenterX, 0.06 + baseH / 2, baseCenterZ);
    baseBody.castShadow = true;
    baseBody.receiveShadow = true;
    this.stage.scene.add(baseBody);

    // Engraved 3D dark anodized nameplate (strict 1:1 aspect ratio, title ONLY)
    const plateW = 1.96;
    const plateH = 0.22;
    const plateTex = createBungeeNameplateTexture(
      plateW,
      plateH,
      this.anisotropy
    );
    const plateSideMat = new THREE.MeshStandardMaterial({
      color: '#1b222d',
      roughness: 0.45,
      metalness: 0.35,
    });
    const plateFrontMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.38,
      metalness: 0.22,
    });
    const nameplate = new THREE.Mesh(
      new THREE.BoxGeometry(plateW, plateH, 0.04),
      [
        plateSideMat,
        plateSideMat,
        plateSideMat,
        plateSideMat,
        plateFrontMat,
        plateSideMat,
      ]
    );
    nameplate.position.set(
      baseCenterX,
      0.06 + baseH / 2,
      baseCenterZ + baseD / 2 + 0.02
    );
    this.stage.scene.add(nameplate);

    // Column mounting flange
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.32, 0.1, 24),
      new THREE.MeshStandardMaterial({
        color: '#475569',
        roughness: 0.32,
        metalness: 0.72,
      })
    );
    flange.position.set(COLUMN_X, 0.35, COLUMN_Z);
    flange.castShadow = true;
    this.stage.scene.add(flange);

    // Vertical graduated ruler column (0.0 m to 3.5 m, strict 1:1 aspect ratio)
    this.rulerTexture = createDepthRulerTexture(
      RULER_W,
      RULER_H,
      this.rulerMaxM,
      this.worldScale,
      RULER_TOP_MARGIN,
      this.anisotropy
    );
    const colSideMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.38,
      metalness: 0.65,
    });
    this.rulerFrontMat = new THREE.MeshStandardMaterial({
      map: this.rulerTexture,
      roughness: 0.42,
      metalness: 0.14,
    });
    const rulerColumn = new THREE.Mesh(
      new THREE.BoxGeometry(RULER_W, RULER_H, RULER_D),
      [
        colSideMat,
        colSideMat,
        colSideMat,
        colSideMat,
        this.rulerFrontMat,
        colSideMat,
      ]
    );
    const rulerTopY = PIVOT_Y + RULER_TOP_MARGIN;
    rulerColumn.position.set(COLUMN_X, rulerTopY - RULER_H / 2, COLUMN_Z);
    rulerColumn.castShadow = true;
    rulerColumn.receiveShadow = true;
    this.stage.scene.add(rulerColumn);

    // Sliding vernier cursor tracking current depth x on the ruler
    const cursorBody = new THREE.Mesh(
      new RoundedBoxGeometry(RULER_W + 0.08, 0.062, RULER_D + 0.06, 2, 0.015),
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.36,
        metalness: 0.6,
      })
    );
    const cursorNeedle = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.016, 0.02),
      new THREE.MeshStandardMaterial({
        color: '#dc2626',
        roughness: 0.3,
        metalness: 0.2,
      })
    );
    cursorNeedle.position.set(RULER_W / 2 + 0.05, 0, RULER_D / 2 + 0.02);
    this.rulerCursorGroup.add(cursorBody, cursorNeedle);
    this.rulerCursorGroup.position.set(COLUMN_X, PIVOT_Y, COLUMN_Z);
    this.stage.scene.add(this.rulerCursorGroup);

    // Top cantilevered cross-arm to suspension clamp O
    const armMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.34,
      metalness: 0.72,
    });
    const armLen = Math.abs(COLUMN_X) + 0.34;
    const crossArm = new THREE.Mesh(
      new RoundedBoxGeometry(armLen, 0.14, 0.2, 3, 0.03),
      armMat
    );
    crossArm.position.set(COLUMN_X + armLen / 2 - 0.17, PIVOT_Y + 0.16, COLUMN_Z);
    crossArm.castShadow = true;
    this.stage.scene.add(crossArm);

    // Forward neck bringing clamp out to z = 0
    const neck = new THREE.Mesh(
      new RoundedBoxGeometry(0.22, 0.14, Math.abs(COLUMN_Z) + 0.16, 3, 0.025),
      armMat
    );
    neck.position.set(0, PIVOT_Y + 0.16, COLUMN_Z / 2);
    neck.castShadow = true;
    this.stage.scene.add(neck);

    // Machined brass clamp chuck at O
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a64a',
      roughness: 0.24,
      metalness: 0.82,
    });
    const chuckCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.095, 0.14, 24),
      brassMat
    );
    chuckCollar.position.set(0, PIVOT_Y + 0.05, 0);
    chuckCollar.castShadow = true;
    this.stage.scene.add(chuckCollar);

    const chuckTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.026, 0.07, 20),
      brassMat
    );
    chuckTip.position.set(0, PIVOT_Y - 0.015, 0);
    this.stage.scene.add(chuckTip);

    const thumbScrew = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.18, 20),
      brassMat
    );
    thumbScrew.rotation.z = Math.PI / 2;
    thumbScrew.position.set(0.14, PIVOT_Y + 0.08, 0);
    this.stage.scene.add(thumbScrew);

    // Subtle vertical plumb guide line along drop axis
    const plumbGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, PIVOT_Y, -0.08),
      new THREE.Vector3(0, PIVOT_Y - RULER_USABLE_DROP, -0.08),
    ]);
    const plumbMat = new THREE.LineDashedMaterial({
      color: '#94a3b8',
      dashSize: 0.07,
      gapSize: 0.06,
      transparent: true,
      opacity: 0.52,
    });
    const plumbLine = new THREE.Line(plumbGeo, plumbMat);
    plumbLine.computeLineDistances();
    this.stage.scene.add(plumbLine);
  }

  private buildCriticalBands(): void {
    this.tautBand = createCriticalBand(0xd97706); // Amber: l₀
    this.eqBand = createCriticalBand(0x059669); // Emerald: x平衡 (a = 0, v最大)
    this.bottomBand = createCriticalBand(0xe11d48); // Rose: x最底 (v = 0, a > g)
    this.stage.scene.add(
      this.tautBand.group,
      this.eqBand.group,
      this.bottomBand.group
    );
  }

  private buildCordAndBob(): void {
    this.cordGeo = createDynamicCordGeometry();
    this.cordMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      emissive: '#ea580c',
      emissiveIntensity: 0,
      roughness: 0.42,
      metalness: 0.12,
    });
    this.cordMesh = new THREE.Mesh(this.cordGeo, this.cordMat);
    this.cordMesh.castShadow = true;
    this.stage.scene.add(this.cordMesh);

    // Crimson glossy falling sphere
    this.bobMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      emissive: '#7f1d1d',
      emissiveIntensity: 0.08,
      roughness: 0.22,
      metalness: 0.14,
    });
    const bobMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BOB_RADIUS, 36, 36),
      this.bobMat
    );
    bobMesh.castShadow = true;
    bobMesh.receiveShadow = true;
    this.bobGroup.add(bobMesh);

    // Brass top eyelet connecting to elastic cord
    const eyelet = new THREE.Mesh(
      new THREE.TorusGeometry(0.028, 0.009, 12, 20),
      new THREE.MeshStandardMaterial({
        color: '#d4a64a',
        roughness: 0.24,
        metalness: 0.84,
      })
    );
    eyelet.position.set(0, BOB_RADIUS + 0.015, 0);
    this.bobGroup.add(eyelet);

    // Golden interactive highlight halo (visible on hover/drag)
    this.bobHaloMesh = new THREE.Mesh(
      new THREE.TorusGeometry(BOB_RADIUS + 0.048, 0.012, 12, 36),
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.88,
      })
    );
    this.bobHaloMesh.visible = false;
    this.bobGroup.add(this.bobHaloMesh);

    // Generous invisible hitbox for effortless 3D vertical dragging
    this.bobHitbox = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.bobGroup.add(this.bobHitbox);

    this.stage.scene.add(this.bobGroup);
  }

  private buildForceVectors(): void {
    this.arrowMg = createSculptedArrow(0x1e293b); // Charcoal mg
    this.arrowFElastic = createSculptedArrow(0xea580c); // Vibrant amber-red F弹
    this.stage.scene.add(this.arrowMg.group, this.arrowFElastic.group);
  }

  private syncRulerScale(): void {
    const metrics = computeCriticalMetrics(this.config);
    const neededMax =
      metrics.xBottom <= DEFAULT_RULER_MAX_M - 0.08
        ? DEFAULT_RULER_MAX_M
        : Math.ceil((metrics.xBottom + 0.18) * 2) / 2;

    if (Math.abs(neededMax - this.rulerMaxM) > 1e-4) {
      this.rulerMaxM = neededMax;
      this.worldScale = RULER_USABLE_DROP / this.rulerMaxM;
      const oldTex = this.rulerTexture;
      this.rulerTexture = createDepthRulerTexture(
        RULER_W,
        RULER_H,
        this.rulerMaxM,
        this.worldScale,
        RULER_TOP_MARGIN,
        this.anisotropy
      );
      this.rulerFrontMat.map = this.rulerTexture;
      this.rulerFrontMat.needsUpdate = true;
      oldTex.dispose();
    }
  }

  private depthToWorldY(xM: number): number {
    return PIVOT_Y - xM * this.worldScale;
  }

  private updateCordMesh(
    bobTopY: number,
    depthM: number,
    l0M: number,
    tensionRatio: number
  ): void {
    const topY = PIVOT_Y - 0.03;
    const span = Math.max(0.02, topY - bobTopY);
    const isTaut = depthM >= l0M - 1e-4;

    // Slack bulge amplitude vanishes smoothly as x approaches l₀
    const slackFrac = isTaut
      ? 0
      : Math.max(0, 1 - depthM / Math.max(0.05, l0M));
    const maxBulge = slackFrac > 0 ? Math.min(0.46, l0M * this.worldScale * 0.32 * Math.sqrt(slackFrac)) : 0;

    for (let i = 0; i <= CORD_SEGMENTS; i++) {
      const s = i / CORD_SEGMENTS;
      const y = topY - s * span;
      if (isTaut) {
        this.cordPoints[i].set(0, y, 0);
      } else {
        // Natural hanging slack loop arching smoothly outward to +X and slightly +Z
        const env = Math.sin(Math.PI * s);
        const sagDrop = -0.18 * maxBulge * Math.sin(Math.PI * s);
        const bulgeX = maxBulge * env;
        const bulgeZ = maxBulge * 0.22 * Math.sin(2 * Math.PI * s) * env;
        this.cordPoints[i].set(bulgeX, y + sagDrop, bulgeZ);
      }
    }

    // Cord radius thins slightly under tension (Poisson effect)
    const baseRadius = 0.019;
    const radius = isTaut
      ? Math.max(0.011, baseRadius / Math.sqrt(1 + Math.max(0, (depthM - l0M) / l0M) * 0.7))
      : baseRadius;

    const posAttr = this.cordGeo.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = this.cordGeo.getAttribute('normal') as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const normArr = normAttr.array as Float32Array;

    let ptr = 0;
    for (let i = 0; i <= CORD_SEGMENTS; i++) {
      const p = this.cordPoints[i];
      if (i === 0) {
        this.tmpTangent.subVectors(this.cordPoints[1], p).normalize();
      } else if (i === CORD_SEGMENTS) {
        this.tmpTangent.subVectors(p, this.cordPoints[i - 1]).normalize();
      } else {
        this.tmpTangent
          .subVectors(this.cordPoints[i + 1], this.cordPoints[i - 1])
          .normalize();
      }

      const ref =
        Math.abs(this.tmpTangent.z) < 0.9 ? this.zAxis : this.xAxis;
      this.tmpNormal.crossVectors(this.tmpTangent, ref).normalize();
      this.tmpBinormal.crossVectors(this.tmpTangent, this.tmpNormal).normalize();

      for (let j = 0; j <= CORD_RADIAL; j++) {
        const theta = (j / CORD_RADIAL) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const nx = this.tmpNormal.x * cosT + this.tmpBinormal.x * sinT;
        const ny = this.tmpNormal.y * cosT + this.tmpBinormal.y * sinT;
        const nz = this.tmpNormal.z * cosT + this.tmpBinormal.z * sinT;

        posArr[ptr] = p.x + nx * radius;
        posArr[ptr + 1] = p.y + ny * radius;
        posArr[ptr + 2] = p.z + nz * radius;

        normArr[ptr] = nx;
        normArr[ptr + 1] = ny;
        normArr[ptr + 2] = nz;
        ptr += 3;
      }
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    this.cordGeo.computeBoundingSphere();

    // Color & emissive glow shift when taut under tension
    if (!isTaut) {
      this.cordMat.color.setHex(0x94a3b8);
      this.cordMat.emissive.setHex(0x000000);
      this.cordMat.emissiveIntensity = 0;
    } else {
      const tNorm = Math.min(1, tensionRatio);
      // Warm amber (#f59e0b) -> fiery crimson (#e11d48)
      this.cordMat.color.setRGB(
        0.96 - 0.08 * tNorm,
        0.62 - 0.48 * tNorm,
        0.06 + 0.22 * tNorm
      );
      this.cordMat.emissive.setHex(tNorm > 0.55 ? 0xe11d48 : 0xea580c);
      this.cordMat.emissiveIntensity = 0.25 + 0.95 * tNorm;
    }
  }

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.bobHitbox, false);
    if (hits.length > 0) {
      this.isDragging = true;
      this.playing = false;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.callbacks.onDragStart?.();
      this.syncVisuals();
      this.emitTelemetry(true);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    if (this.isDragging) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpHit)) {
        const metrics = computeCriticalMetrics(this.config);
        const rawDepthM = (PIVOT_Y - this.tmpHit.y) / this.worldScale;
        const clampedX = Math.max(0, Math.min(metrics.xBottom, rawDepthM));
        this.time = depthToDescendingTime(this.config, clampedX);
        this.syncVisuals();
        this.emitTelemetry(true);
      }
      return;
    }

    const hits = this.raycaster.intersectObject(this.bobHitbox, false);
    const over = hits.length > 0;
    if (over !== this.hoveredBob) {
      this.hoveredBob = over;
      this.stage.renderer.domElement.style.cursor = over ? 'grab' : 'default';
      this.bobHaloMesh.visible = over;
    }
  };

  private onPointerUp = (): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (this.isDragging) {
      this.isDragging = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = this.hoveredBob
        ? 'grab'
        : 'default';
      this.callbacks.onDragEnd?.();
      this.syncVisuals();
      this.emitTelemetry(true);
    }
  };

  private onResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  public updateConfig(next: BungeeConfig): void {
    const prevTelemetry = solveBungeeAtTime(this.config, this.time);
    const prevX = prevTelemetry.x;
    this.config = { ...next };
    this.syncRulerScale();

    const nextMetrics = computeCriticalMetrics(this.config);
    if (!this.playing) {
      // Preserve depth nicely when paused and tweaking parameters
      const clampedX = Math.max(0, Math.min(nextMetrics.xBottom, prevX));
      this.time = depthToDescendingTime(this.config, clampedX);
    } else if (this.time > nextMetrics.duration) {
      this.time = this.time % nextMetrics.duration;
    }

    this.syncVisuals();
    this.emitTelemetry(true);
  }

  public setPlayback(playing: boolean, speed: number): void {
    this.playing = playing;
    this.speed = speed;
  }

  public seekTime(t: number): void {
    const metrics = computeCriticalMetrics(this.config);
    this.time = Math.max(0, Math.min(metrics.duration, t));
    this.syncVisuals();
    this.emitTelemetry(true);
  }

  public seekDepth(xM: number): void {
    this.playing = false;
    this.time = depthToDescendingTime(this.config, xM);
    this.syncVisuals();
    this.emitTelemetry(true);
  }

  public setCameraPreset(presetId: BungeeCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private syncVisuals(): void {
    const tel = solveBungeeAtTime(this.config, this.time, this.isDragging);
    const { metrics } = tel;

    const bobY = this.depthToWorldY(tel.x);
    this.bobGroup.position.set(0, bobY, 0);

    // Subtle drag/hover halo & sphere highlight
    this.bobHaloMesh.visible = this.isDragging || this.hoveredBob;
    this.bobMat.emissiveIntensity = this.isDragging ? 0.34 : 0.08;

    // Ruler live vernier cursor
    this.rulerCursorGroup.position.set(COLUMN_X, bobY, COLUMN_Z);

    // Critical marker bands
    const tautY = this.depthToWorldY(metrics.l0);
    const eqY = this.depthToWorldY(metrics.xEq);
    const bottomY = this.depthToWorldY(metrics.xBottom);

    this.tautBand.group.position.set(0, tautY, 0);
    this.eqBand.group.position.set(0, eqY, 0);
    this.bottomBand.group.position.set(0, bottomY, 0);

    const pulseBand = (band: CriticalBand, active: boolean) => {
      band.barMat.opacity = active ? 0.92 : 0.38;
      band.barMat.emissiveIntensity = active ? 1.15 : 0.22;
      band.tipMat.emissiveIntensity = active ? 1.1 : 0.28;
    };
    pulseBand(this.tautBand, tel.nearCritical === 'taut');
    pulseBand(this.eqBand, tel.nearCritical === 'eq');
    pulseBand(this.bottomBand, tel.nearCritical === 'bottom');

    // Dynamic 3D elastic cord
    const tensionRatio = tel.mg > 0 ? tel.fElastic / (2.4 * tel.mg) : 0;
    this.updateCordMesh(
      bobY + BOB_RADIUS + 0.02,
      tel.x,
      metrics.l0,
      tensionRatio
    );

    // Live 3D sculpted force vectors (mg downward, F弹 upward)
    let showMgLabel = false;
    let showFLabel = false;
    if (this.config.showForces) {
      const unitLen = 0.56; // world length for 1*mg
      const mgLen = unitLen;
      const fRatio = tel.mg > 0 ? tel.fElastic / tel.mg : 0;
      const fLen = Math.min(1.65, fRatio * unitLen);

      this.tmpOrigin.set(0, bobY, 0.16);
      this.arrowMg.setVector(this.tmpOrigin, this.downDir, mgLen);
      this.mgLabelPos.set(0.28, bobY - mgLen * 0.62, 0.18);
      showMgLabel = true;

      if (tel.fElastic > 0.08) {
        this.arrowFElastic.setVector(this.tmpOrigin, this.upDir, fLen);
        this.fElasticLabelPos.set(0.32, bobY + Math.max(0.26, fLen * 0.62), 0.18);
        showFLabel = true;
      } else {
        this.arrowFElastic.setVisible(false);
      }
    } else {
      this.arrowMg.setVisible(false);
      this.arrowFElastic.setVisible(false);
    }

    // Update 3D-projected DOM pill anchors
    this.tautLabelPos.set(0.68, tautY, 0);
    this.eqLabelPos.set(0.68, eqY, 0);
    this.bottomLabelPos.set(0.68, bottomY, 0);

    const cam = this.stage.camera;

    const hiddenPoint: ProjectedPoint = { x: 0, y: 0, visible: false };
    this.callbacks.onLabels({
      origin: projectWorldToScreen(this.originLabelPos, cam, this.container),
      taut: projectWorldToScreen(this.tautLabelPos, cam, this.container),
      eq: projectWorldToScreen(this.eqLabelPos, cam, this.container),
      bottom: projectWorldToScreen(this.bottomLabelPos, cam, this.container),
      mg: showMgLabel
        ? projectWorldToScreen(this.mgLabelPos, cam, this.container)
        : hiddenPoint,
      fElastic: showFLabel
        ? projectWorldToScreen(this.fElasticLabelPos, cam, this.container)
        : hiddenPoint,
    });
  }

  private emitTelemetry(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryEmitTs < 30) return;
    this.lastTelemetryEmitTs = now;
    const tel = solveBungeeAtTime(this.config, this.time, this.isDragging);
    this.callbacks.onTelemetry(tel);
  }

  private animate = (ts: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    if (this.playing && !this.isDragging) {
      const metrics = computeCriticalMetrics(this.config);
      this.time += dt * this.speed;
      if (this.time >= metrics.duration) {
        this.time = this.time % metrics.duration;
      }
      this.emitTelemetry(false);
    }

    this.cameraRig.update(dt);
    this.syncVisuals();
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.rulerTexture.dispose();
    this.cordGeo.dispose();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
