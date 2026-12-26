import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  buildTelemetry,
  getModeDuration,
  sampleHorizontalStrobe,
  sampleVerticalStrobe,
  solveHorizontalAt,
  solveVerticalUpAt,
} from './physics';
import {
  createColumnScaleTexture,
  createCoordinateBoardTexture,
  createNameplateTexture,
} from './textures';
import {
  PROJECTILE_CAMERA_PRESETS,
  ProjectileCameraPresetId,
  ProjectileConfig,
  ProjectileLabels,
  ProjectileTelemetry,
} from './types';

export interface ProjectileSceneCallbacks {
  onTelemetry: (telemetry: ProjectileTelemetry) => void;
  onLabels: (labels: ProjectileLabels) => void;
  onConfigDrag: (patch: Partial<ProjectileConfig>) => void;
}

const SCALE = 0.84; // world units per physical meter
const BOARD_MAX_X_M = 8.5;
const BOARD_MAX_Y_M = 7.5;
const BOARD_W = BOARD_MAX_X_M * SCALE; // 7.14
const BOARD_H = BOARD_MAX_Y_M * SCALE; // 6.30
const GROUND_Y = 0.3;
const ORIGIN_X = -BOARD_W * 0.48;
const BOARD_Z = -0.34;
const VERTICAL_CENTER_X_M = 4.0;
const BALL_RADIUS = 0.145;

const V0_ARROW_SCALE_H = 0.22; // world units per (m/s) for horizontal v0 handle
const V0_ARROW_SCALE_V = 0.16; // world units per (m/s) for vertical v0 handle
const LIVE_VEC_SCALE = 0.15; // world units per (m/s) for live v, vx, vy arrows
const MAX_STROBE_POOL = 26;

const HIDDEN_PT: ProjectedPoint = { x: 0, y: 0, visible: false };

interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dirVec: THREE.Vector3) => void;
}

function createVectorArrow3D(
  color: string,
  shaftRadius = 0.024,
  headRadius = 0.068,
  headLength = 0.2
): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.34,
    metalness: 0.18,
  });

  const shaftGeo = new THREE.CylinderGeometry(shaftRadius, shaftRadius, 1, 16);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(headRadius, headLength, 20);
  headGeo.translate(0, headLength * 0.5, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);

  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  const setVector = (origin: THREE.Vector3, dirVec: THREE.Vector3) => {
    const len = dirVec.length();
    if (len < 0.04) {
      group.visible = false;
      return;
    }
    group.visible = true;
    group.position.copy(origin);
    dir.copy(dirVec).divideScalar(len);
    quat.setFromUnitVectors(up, dir);
    group.quaternion.copy(quat);

    const actualHeadLen = Math.min(headLength, len * 0.45);
    const shaftLen = Math.max(0.01, len - actualHeadLen);
    shaft.scale.set(1, shaftLen, 1);
    head.position.set(0, shaftLen, 0);
    head.scale.set(1, actualHeadLen / headLength, 1);
  };

  return { group, shaft, head, setVector };
}

function createDashedLine(
  color: string,
  dashSize = 0.12,
  gapSize = 0.08,
  opacity = 0.85
): THREE.Line {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(6), 3)
  );
  const mat = new THREE.LineDashedMaterial({
    color,
    dashSize,
    gapSize,
    transparent: true,
    opacity,
  });
  const line = new THREE.Line(geo, mat);
  line.computeLineDistances();
  return line;
}

function updateLineSegment(
  line: THREE.Line,
  a: THREE.Vector3,
  b: THREE.Vector3
): void {
  const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
  attr.setXYZ(0, a.x, a.y, a.z);
  attr.setXYZ(1, b.x, b.y, b.z);
  attr.needsUpdate = true;
  line.geometry.computeBoundingSphere();
  line.computeLineDistances();
}

export class ProjectileScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: ProjectileSceneCallbacks;

  private config: ProjectileConfig;
  private timeS: number;
  private playing = false;
  private playbackSpeed = 0.5;

  private rafId = 0;
  private lastFrameMs = 0;
  private lastTelemetryEmitMs = 0;

  // Mode root groups
  private horizontalGroup = new THREE.Group();
  private verticalGroup = new THREE.Group();

  // Horizontal mode meshes
  private launcherCarriage = new THREE.Group();
  private launcherHighlightRing!: THREE.Mesh;
  private launcherHitbox!: THREE.Mesh;
  private topRailMesh!: THREE.Mesh;
  private hBall!: THREE.Mesh;
  private xProjBall!: THREE.Mesh;
  private yProjBall!: THREE.Mesh;
  private xProjLine!: THREE.Line;
  private yProjLine!: THREE.Line;
  private hFullTrailMesh!: THREE.Mesh;
  private hActiveTrailMesh!: THREE.Mesh;
  private hStrobePool: THREE.Mesh[] = [];
  private hV0Arrow!: VectorArrow3D;
  private hV0TipRing!: THREE.Mesh;
  private hV0Hitbox!: THREE.Mesh;
  private hVecVx!: VectorArrow3D;
  private hVecVy!: VectorArrow3D;
  private hVecV!: VectorArrow3D;
  private backwardExtLine!: THREE.Line;
  private displacementLine!: THREE.Line;
  private xMidMarkerGroup = new THREE.Group();
  private landingMarkerGroup = new THREE.Group();

  // Vertical-up mode meshes
  private vLauncherGroup = new THREE.Group();
  private vBall!: THREE.Mesh;
  private vSymBall!: THREE.Mesh;
  private vSymLine!: THREE.Line;
  private vApexLine!: THREE.Line;
  private vApexMarker!: THREE.Mesh;
  private vGuideLine!: THREE.Line;
  private vStrobePool: THREE.Mesh[] = [];
  private vV0Arrow!: VectorArrow3D;
  private vV0TipRing!: THREE.Mesh;
  private vV0Hitbox!: THREE.Mesh;
  private vVecVy!: VectorArrow3D;
  private vSymVecVy!: VectorArrow3D;

  // Interaction & raycasting
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragHitPoint = new THREE.Vector3();
  private activeDrag: 'none' | 'height' | 'v0-h' | 'v0-v' = 'none';
  private pointerDownInCanvas = false;
  private hoveredHandle: 'none' | 'height' | 'v0' = 'none';

  // Reusable vectors for 60fps label projection
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();

  // Track last built full-parabola signature to avoid unnecessary tube rebuilds
  private lastParabolaKey = '';

  constructor(
    container: HTMLElement,
    initialConfig: ProjectileConfig,
    callbacks: ProjectileSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.timeS = getModeDuration(this.config) * 0.54;

    this.stage = createStudioStage(container, {
      fov: 34,
      shadowExtent: 9.5,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      PROJECTILE_CAMERA_PRESETS,
      'front',
      {
        minDistance: 5.5,
        maxDistance: 28,
        minHorizontalHalfSpan: 4.5,
      }
    );

    this.buildStaticApparatus();
    this.buildHorizontalApparatus();
    this.buildVerticalApparatus();

    this.stage.scene.add(this.horizontalGroup, this.verticalGroup);

    this.syncModeVisibility();
    this.rebuildParabolaTubes();
    this.updateVisuals();

    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.emitTelemetry();
    this.loop(this.lastFrameMs);
  }

  private physToWorldX(xM: number): number {
    return ORIGIN_X + xM * SCALE;
  }

  private physToWorldY(yM: number): number {
    return GROUND_Y + yM * SCALE;
  }

  private worldToPhysY(wy: number): number {
    return (wy - GROUND_Y) / SCALE;
  }

  private buildStaticApparatus(): void {
    const aniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    const darkSlateMat = new THREE.MeshStandardMaterial({
      color: '#252f3f',
      roughness: 0.48,
      metalness: 0.42,
    });
    const alumMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.34,
      metalness: 0.72,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.88,
      metalness: 0.05,
    });

    // Heavy laboratory base
    const baseW = BOARD_W + 1.5;
    const baseD = 1.65;
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, GROUND_Y, baseD),
      darkSlateMat
    );
    baseMesh.position.set(ORIGIN_X + BOARD_W * 0.5 - 0.15, GROUND_Y * 0.5, -0.1);
    baseMesh.receiveShadow = true;
    baseMesh.castShadow = true;
    this.stage.scene.add(baseMesh);

    // Brushed aluminum top deck strip on base
    const deckTrim = new THREE.Mesh(
      new THREE.BoxGeometry(baseW - 0.08, 0.025, baseD - 0.08),
      alumMat
    );
    deckTrim.position.set(baseMesh.position.x, GROUND_Y + 0.004, baseMesh.position.z);
    deckTrim.receiveShadow = true;
    this.stage.scene.add(deckTrim);

    // 4 rubber leveling feet
    const footGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.05, 16);
    const footOffsets: [number, number][] = [
      [-baseW * 0.44, -baseD * 0.4],
      [baseW * 0.44, -baseD * 0.4],
      [-baseW * 0.44, baseD * 0.4],
      [baseW * 0.44, baseD * 0.4],
    ];
    for (const [fx, fz] of footOffsets) {
      const foot = new THREE.Mesh(footGeo, rubberMat);
      foot.position.set(baseMesh.position.x + fx, 0.025, baseMesh.position.z + fz);
      this.stage.scene.add(foot);
    }

    // 1:1 Aspect Ratio Engraved Nameplate on front face of base
    const plateW = 2.6;
    const plateH = 0.22;
    const plateTex = createNameplateTexture(plateW, plateH, aniso);
    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.42,
        metalness: 0.25,
      })
    );
    plateMesh.position.set(
      baseMesh.position.x,
      GROUND_Y * 0.5,
      baseMesh.position.z + baseD * 0.5 + 0.006
    );
    this.stage.scene.add(plateMesh);

    // 4K Coordinate Grid Backboard (1:1 aspect ratio)
    const boardTex = createCoordinateBoardTexture(
      BOARD_W,
      BOARD_H,
      BOARD_MAX_X_M,
      BOARD_MAX_Y_M,
      aniso
    );
    const boardFrontMat = new THREE.MeshStandardMaterial({
      map: boardTex,
      roughness: 0.78,
      metalness: 0.02,
    });
    const boardSideMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.45,
      metalness: 0.55,
    });
    const boardThickness = 0.08;
    const boardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BOARD_W, BOARD_H, boardThickness),
      [
        boardSideMat,
        boardSideMat,
        boardSideMat,
        boardSideMat,
        boardFrontMat,
        boardSideMat,
      ]
    );
    boardMesh.position.set(
      ORIGIN_X + BOARD_W * 0.5,
      GROUND_Y + BOARD_H * 0.5,
      BOARD_Z - boardThickness * 0.5
    );
    boardMesh.receiveShadow = true;
    boardMesh.castShadow = true;
    this.stage.scene.add(boardMesh);

    // Precision Extruded Aluminum Frame around Backboard
    const frameBar = 0.09;
    const frameDepth = 0.14;
    const boardCenterX = ORIGIN_X + BOARD_W * 0.5;
    const boardCenterY = GROUND_Y + BOARD_H * 0.5;
    const frameZ = BOARD_Z - boardThickness * 0.5;

    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(BOARD_W + frameBar * 2, frameBar, frameDepth),
      alumMat
    );
    topRail.position.set(boardCenterX, GROUND_Y + BOARD_H + frameBar * 0.5, frameZ);
    topRail.castShadow = true;

    const leftRail = new THREE.Mesh(
      new THREE.BoxGeometry(frameBar, BOARD_H + frameBar, frameDepth),
      alumMat
    );
    leftRail.position.set(ORIGIN_X - frameBar * 0.5, boardCenterY, frameZ);
    leftRail.castShadow = true;

    const rightRail = new THREE.Mesh(
      new THREE.BoxGeometry(frameBar, BOARD_H + frameBar, frameDepth),
      alumMat
    );
    rightRail.position.set(ORIGIN_X + BOARD_W + frameBar * 0.5, boardCenterY, frameZ);
    rightRail.castShadow = true;

    this.stage.scene.add(topRail, leftRail, rightRail);

    // Rear angled support struts for studio realism in iso/side views
    const strutGeo = new THREE.CylinderGeometry(0.032, 0.032, 2.2, 12);
    for (const sx of [ORIGIN_X + 0.5, ORIGIN_X + BOARD_W - 0.5]) {
      const strut = new THREE.Mesh(strutGeo, darkSlateMat);
      strut.position.set(sx, GROUND_Y + 0.95, BOARD_Z - 0.34);
      strut.rotation.x = 0.32;
      strut.castShadow = true;
      this.stage.scene.add(strut);
    }

    // Impact track strip along y = 0
    const trackMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.65,
      metalness: 0.25,
    });
    const impactTrack = new THREE.Mesh(
      new THREE.BoxGeometry(BOARD_W, 0.022, 0.32),
      trackMat
    );
    impactTrack.position.set(boardCenterX, GROUND_Y + 0.014, 0.0);
    impactTrack.receiveShadow = true;
    this.stage.scene.add(impactTrack);
  }

  private buildHorizontalApparatus(): void {
    const aniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.24,
      metalness: 0.85,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.38,
      metalness: 0.65,
    });
    const crimsonAccentMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.32,
      metalness: 0.35,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.26,
      metalness: 0.78,
    });

    // Vertical steel guide column to the left of x = 0
    const colX = ORIGIN_X - 0.36;
    const colHeight = BOARD_H - 0.2;
    const columnRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, colHeight, 24),
      steelMat
    );
    columnRod.position.set(colX, GROUND_Y + colHeight * 0.5, 0);
    columnRod.castShadow = true;
    this.horizontalGroup.add(columnRod);

    // Calibrated scale strip on column side
    const scaleW = 0.14;
    const scaleH = 5.4 * SCALE;
    const colScaleTex = createColumnScaleTexture(scaleW, scaleH, 5.4, aniso);
    const colScaleMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(scaleW, scaleH),
      new THREE.MeshStandardMaterial({
        map: colScaleTex,
        roughness: 0.45,
        metalness: 0.35,
      })
    );
    colScaleMesh.position.set(colX - 0.12, GROUND_Y + scaleH * 0.5, 0.02);
    this.horizontalGroup.add(colScaleMesh);

    // Column top cap & base collar
    const collarGeo = new THREE.CylinderGeometry(0.11, 0.12, 0.12, 20);
    const baseCollar = new THREE.Mesh(collarGeo, darkMetalMat);
    baseCollar.position.set(colX, GROUND_Y + 0.06, 0);
    const topCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.08, 20),
      darkMetalMat
    );
    topCap.position.set(colX, GROUND_Y + colHeight + 0.04, 0);
    this.horizontalGroup.add(baseCollar, topCap);

    // Draggable Spring Launcher Carriage riding on the vertical column
    this.launcherCarriage = new THREE.Group();
    const carriageBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.32, 0.26),
      darkMetalMat
    );
    carriageBody.position.set(colX, 0, 0);
    carriageBody.castShadow = true;

    // Crimson knurled grip collar (visual cue for vertical dragging)
    const gripCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.14, 24),
      crimsonAccentMat
    );
    gripCollar.position.set(colX, 0, 0);
    gripCollar.castShadow = true;

    // Horizontal launch barrel extending right to x = 0
    const barrelLen = 0.36;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, barrelLen, 24),
      steelMat
    );
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(colX + 0.18, 0, 0);
    barrel.castShadow = true;

    // Brass muzzle ring right before x = 0
    const muzzle = new THREE.Mesh(
      new THREE.TorusGeometry(0.082, 0.018, 12, 24),
      brassMat
    );
    muzzle.rotation.y = Math.PI / 2;
    muzzle.position.set(ORIGIN_X - 0.02, 0, 0);

    // Interactive highlight ring around carriage (glows on hover/drag)
    this.launcherHighlightRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.016, 12, 32),
      new THREE.MeshBasicMaterial({
        color: '#2563eb',
        transparent: true,
        opacity: 0.35,
      })
    );
    this.launcherHighlightRing.position.set(colX, 0, 0.14);

    // Generous invisible hitbox for easy grabbing
    this.launcherHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.62, 0.6),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.launcherHitbox.position.set(colX + 0.14, 0, 0);

    this.launcherCarriage.add(
      carriageBody,
      gripCollar,
      barrel,
      muzzle,
      this.launcherHighlightRing,
      this.launcherHitbox
    );
    this.horizontalGroup.add(this.launcherCarriage);

    // Top horizontal reference rail at y = H
    this.topRailMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, BOARD_W, 12),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        roughness: 0.35,
        metalness: 0.3,
        transparent: true,
        opacity: 0.6,
      })
    );
    this.topRailMesh.rotation.z = Math.PI / 2;
    this.topRailMesh.position.set(ORIGIN_X + BOARD_W * 0.5, 0, -0.08);
    this.horizontalGroup.add(this.topRailMesh);

    // Main crimson/brass projectile sphere
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 32, 24);
    this.hBall = new THREE.Mesh(
      ballGeo,
      new THREE.MeshStandardMaterial({
        color: '#dc2626',
        roughness: 0.22,
        metalness: 0.45,
      })
    );
    this.hBall.castShadow = true;
    this.horizontalGroup.add(this.hBall);

    // X-axis uniform-motion projection sphere (top rail y = H)
    this.xProjBall = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS * 0.72, 24, 18),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        roughness: 0.25,
        metalness: 0.2,
        transparent: true,
        opacity: 0.78,
      })
    );
    this.horizontalGroup.add(this.xProjBall);

    // Y-axis free-fall reference sphere (at x = 0)
    this.yProjBall = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS * 0.72, 24, 18),
      new THREE.MeshStandardMaterial({
        color: '#059669',
        roughness: 0.25,
        metalness: 0.2,
        transparent: true,
        opacity: 0.78,
      })
    );
    this.horizontalGroup.add(this.yProjBall);

    // Dashed projection drop lines
    this.xProjLine = createDashedLine('#0284c7', 0.1, 0.08, 0.6);
    this.yProjLine = createDashedLine('#059669', 0.1, 0.08, 0.6);
    this.horizontalGroup.add(this.xProjLine, this.yProjLine);

    // Full preview parabola tube & active parabola tube
    this.hFullTrailMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.5,
        metalness: 0.1,
        transparent: true,
        opacity: 0.35,
      })
    );
    this.hActiveTrailMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        roughness: 0.3,
        metalness: 0.2,
      })
    );
    this.horizontalGroup.add(this.hFullTrailMesh, this.hActiveTrailMesh);

    // Stroboscopic ghost sphere pool
    const strobeGeo = new THREE.SphereGeometry(BALL_RADIUS * 0.68, 20, 16);
    const strobeMat = new THREE.MeshStandardMaterial({
      color: '#f43f5e',
      roughness: 0.35,
      metalness: 0.15,
      transparent: true,
      opacity: 0.36,
    });
    for (let i = 0; i < MAX_STROBE_POOL; i++) {
      const m = new THREE.Mesh(strobeGeo, strobeMat);
      m.visible = false;
      this.hStrobePool.push(m);
      this.horizontalGroup.add(m);
    }

    // Draggable initial velocity v0 arrow at launch point
    this.hV0Arrow = createVectorArrow3D('#2563eb', 0.028, 0.082, 0.24);
    this.horizontalGroup.add(this.hV0Arrow.group);

    this.hV0TipRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.018, 12, 28),
      new THREE.MeshBasicMaterial({
        color: '#2563eb',
        transparent: true,
        opacity: 0.55,
      })
    );
    this.horizontalGroup.add(this.hV0TipRing);

    this.hV0Hitbox = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.horizontalGroup.add(this.hV0Hitbox);

    // Live velocity decomposition vectors (vx blue, vy emerald, v violet/crimson)
    this.hVecVx = createVectorArrow3D('#2563eb', 0.02, 0.056, 0.16);
    this.hVecVy = createVectorArrow3D('#059669', 0.02, 0.056, 0.16);
    this.hVecV = createVectorArrow3D('#e11d48', 0.026, 0.072, 0.2);
    this.horizontalGroup.add(
      this.hVecVx.group,
      this.hVecVy.group,
      this.hVecV.group
    );

    // Velocity backward extension ray & displacement chord
    this.backwardExtLine = createDashedLine('#d97706', 0.11, 0.07, 0.92);
    this.displacementLine = createDashedLine('#64748b', 0.09, 0.07, 0.55);
    this.horizontalGroup.add(this.backwardExtLine, this.displacementLine);

    // Glowing x/2 midpoint marker on top reference rail
    const midCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 20, 16),
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.55,
        roughness: 0.22,
      })
    );
    const midHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.145, 0.016, 12, 28),
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.8,
      })
    );
    this.xMidMarkerGroup.add(midCore, midHalo);
    this.horizontalGroup.add(this.xMidMarkerGroup);

    // Landing marker pin on floor track
    const pinCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.065, 0.16, 16),
      new THREE.MeshStandardMaterial({
        color: '#dc2626',
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    pinCone.rotation.x = Math.PI;
    pinCone.position.y = 0.09;
    this.landingMarkerGroup.add(pinCone);
    this.horizontalGroup.add(this.landingMarkerGroup);
  }

  private buildVerticalApparatus(): void {
    const cx = this.physToWorldX(VERTICAL_CENTER_X_M);
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.25,
      metalness: 0.82,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.4,
      metalness: 0.62,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.28,
      metalness: 0.78,
    });

    // Vertical upward spring launcher mounted on base at center X
    this.vLauncherGroup.position.set(cx, GROUND_Y, 0);
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.14, 24),
      darkMetalMat
    );
    pedestal.position.y = 0.07;
    pedestal.castShadow = true;

    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.12, 0.22, 24),
      steelMat
    );
    tube.position.y = 0.18;
    tube.castShadow = true;

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.03, 24),
      brassMat
    );
    pad.position.y = 0.29;
    this.vLauncherGroup.add(pedestal, tube, pad);
    this.verticalGroup.add(this.vLauncherGroup);

    // Subtle vertical guide axis line
    this.vGuideLine = createDashedLine('#64748b', 0.12, 0.09, 0.45);
    this.verticalGroup.add(this.vGuideLine);

    // Apex horizontal reference line & emerald apex marker
    this.vApexLine = createDashedLine('#059669', 0.12, 0.08, 0.78);
    this.verticalGroup.add(this.vApexLine);

    this.vApexMarker = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.018, 12, 28),
      new THREE.MeshBasicMaterial({
        color: '#059669',
        transparent: true,
        opacity: 0.85,
      })
    );
    this.verticalGroup.add(this.vApexMarker);

    // Main projectile sphere
    this.vBall = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 32, 24),
      new THREE.MeshStandardMaterial({
        color: '#dc2626',
        roughness: 0.22,
        metalness: 0.45,
      })
    );
    this.vBall.castShadow = true;
    this.verticalGroup.add(this.vBall);

    // Symmetric twin ghost sphere at equal height y(t) showing |v上| = |v下|
    this.vSymBall = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS * 0.84, 24, 18),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        roughness: 0.28,
        metalness: 0.2,
        transparent: true,
        opacity: 0.52,
      })
    );
    this.verticalGroup.add(this.vSymBall);

    this.vSymLine = createDashedLine('#0284c7', 0.09, 0.07, 0.75);
    this.verticalGroup.add(this.vSymLine);

    // Strobe sphere pool for vertical-up mode (rising offset left, falling offset right)
    const strobeGeo = new THREE.SphereGeometry(BALL_RADIUS * 0.62, 20, 16);
    const strobeMat = new THREE.MeshStandardMaterial({
      color: '#f43f5e',
      roughness: 0.35,
      metalness: 0.15,
      transparent: true,
      opacity: 0.36,
    });
    for (let i = 0; i < MAX_STROBE_POOL; i++) {
      const m = new THREE.Mesh(strobeGeo, strobeMat);
      m.visible = false;
      this.vStrobePool.push(m);
      this.verticalGroup.add(m);
    }

    // Draggable upward v0 handle arrow
    this.vV0Arrow = createVectorArrow3D('#2563eb', 0.028, 0.082, 0.24);
    this.verticalGroup.add(this.vV0Arrow.group);

    this.vV0TipRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.018, 12, 28),
      new THREE.MeshBasicMaterial({
        color: '#2563eb',
        transparent: true,
        opacity: 0.55,
      })
    );
    this.verticalGroup.add(this.vV0TipRing);

    this.vV0Hitbox = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.verticalGroup.add(this.vV0Hitbox);

    // Live velocity vector vy on main sphere & opposite-leg vector on symmetric ghost
    this.vVecVy = createVectorArrow3D('#e11d48', 0.026, 0.072, 0.2);
    this.vSymVecVy = createVectorArrow3D('#0284c7', 0.02, 0.056, 0.16);
    this.verticalGroup.add(this.vVecVy.group, this.vSymVecVy.group);
  }

  private syncModeVisibility(): void {
    const isH = this.config.mode === 'horizontal';
    this.horizontalGroup.visible = isH;
    this.verticalGroup.visible = !isH;
  }

  private rebuildParabolaTubes(): void {
    const key = `${this.config.heightM.toFixed(3)}_${this.config.v0Horizontal.toFixed(3)}_${this.config.g.toFixed(2)}`;
    if (key === this.lastParabolaKey) return;
    this.lastParabolaKey = key;

    const tLand = Math.sqrt((2 * this.config.heightM) / this.config.g);
    const pts: THREE.Vector3[] = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * tLand;
      const snap = solveHorizontalAt(this.config, t);
      pts.push(
        new THREE.Vector3(
          this.physToWorldX(snap.xM),
          this.physToWorldY(snap.yM),
          0
        )
      );
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    const fullGeo = new THREE.TubeGeometry(curve, 64, 0.02, 10, false);
    this.hFullTrailMesh.geometry.dispose();
    this.hFullTrailMesh.geometry = fullGeo;
  }

  private rebuildActiveParabolaTube(currentT: number): void {
    if (currentT <= 0.015) {
      this.hActiveTrailMesh.visible = false;
      return;
    }
    this.hActiveTrailMesh.visible = true;
    const pts: THREE.Vector3[] = [];
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * currentT;
      const snap = solveHorizontalAt(this.config, t);
      pts.push(
        new THREE.Vector3(
          this.physToWorldX(snap.xM),
          this.physToWorldY(snap.yM),
          0.005
        )
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 36, 0.028, 10, false);
    this.hActiveTrailMesh.geometry.dispose();
    this.hActiveTrailMesh.geometry = geo;
  }

  private updateVisuals(): void {
    if (this.config.mode === 'horizontal') {
      this.updateHorizontalVisuals();
    } else {
      this.updateVerticalVisuals();
    }
  }

  private updateHorizontalVisuals(): void {
    const snap = solveHorizontalAt(this.config, this.timeS);
    const launchX = this.physToWorldX(0);
    const launchY = this.physToWorldY(this.config.heightM);
    const ballX = this.physToWorldX(snap.xM);
    const ballY = this.physToWorldY(snap.yM);

    // Position launcher carriage & top rail at y = H
    this.launcherCarriage.position.y = launchY;
    this.topRailMesh.position.y = launchY;

    // Main projectile sphere
    this.hBall.position.set(ballX, ballY, 0);

    // Active parabolic trail up to current t
    this.rebuildActiveParabolaTube(snap.t);

    // Draggable initial velocity v0 arrow at launch point
    const v0Len = this.config.v0Horizontal * V0_ARROW_SCALE_H;
    this.tmpA.set(launchX, launchY, 0.06);
    this.tmpB.set(v0Len, 0, 0);
    this.hV0Arrow.setVector(this.tmpA, this.tmpB);
    this.hV0TipRing.position.set(launchX + v0Len, launchY, 0.06);
    this.hV0Hitbox.position.set(launchX + v0Len, launchY, 0.06);

    // Simultaneous X/Y projection spheres (independence & isochronism)
    const showProj = this.config.showProjections;
    this.xProjBall.visible = showProj;
    this.yProjBall.visible = showProj;
    this.xProjLine.visible = showProj && snap.t > 0.01;
    this.yProjLine.visible = showProj && snap.t > 0.01;

    if (showProj) {
      this.xProjBall.position.set(ballX, launchY, -0.06);
      this.yProjBall.position.set(launchX, ballY, -0.06);

      this.tmpA.set(ballX, launchY, -0.04);
      this.tmpB.set(ballX, ballY, -0.04);
      updateLineSegment(this.xProjLine, this.tmpA, this.tmpB);

      this.tmpA.set(launchX, ballY, -0.04);
      this.tmpB.set(ballX, ballY, -0.04);
      updateLineSegment(this.yProjLine, this.tmpA, this.tmpB);
    }

    // Stroboscopic ghost spheres
    if (this.config.showStrobe) {
      const pts = sampleHorizontalStrobe(this.config, snap.t);
      for (let i = 0; i < MAX_STROBE_POOL; i++) {
        const mesh = this.hStrobePool[i];
        if (i < pts.length) {
          mesh.visible = true;
          mesh.position.set(
            this.physToWorldX(pts[i].xM),
            this.physToWorldY(pts[i].yM),
            -0.02
          );
        } else {
          mesh.visible = false;
        }
      }
    } else {
      for (const m of this.hStrobePool) m.visible = false;
    }

    // Live velocity vector decomposition (v, vx, vy)
    const showVec = this.config.showVectors && snap.t > 0.008;
    if (showVec) {
      const origin = this.tmpA.set(ballX, ballY, 0.05);
      this.hVecVx.setVector(origin, this.tmpB.set(snap.vx * LIVE_VEC_SCALE, 0, 0));
      this.hVecVy.setVector(origin, this.tmpB.set(0, snap.vy * LIVE_VEC_SCALE, 0));
      this.hVecV.setVector(
        origin,
        this.tmpB.set(snap.vx * LIVE_VEC_SCALE, snap.vy * LIVE_VEC_SCALE, 0)
      );
    } else {
      this.hVecVx.group.visible = false;
      this.hVecVy.group.visible = false;
      this.hVecV.group.visible = false;
    }

    // Backward velocity extension ray landing right on (x/2, H)
    const showExt = this.config.showBackwardExt && snap.t > 0.025;
    this.backwardExtLine.visible = showExt;
    this.displacementLine.visible = showExt;
    this.xMidMarkerGroup.visible = showExt;

    if (showExt) {
      const midWorldX = this.physToWorldX(snap.xMidM);
      this.tmpA.set(ballX, ballY, 0.03);
      this.tmpB.set(midWorldX, launchY, 0.03);
      updateLineSegment(this.backwardExtLine, this.tmpA, this.tmpB);

      this.tmpA.set(launchX, launchY, 0.01);
      this.tmpB.set(ballX, ballY, 0.01);
      updateLineSegment(this.displacementLine, this.tmpA, this.tmpB);

      this.xMidMarkerGroup.position.set(midWorldX, launchY, 0.05);
    }

    // Landing marker pin at X = v0 * sqrt(2H/g)
    this.landingMarkerGroup.position.set(
      this.physToWorldX(snap.rangeM),
      GROUND_Y + 0.02,
      0
    );
  }

  private updateVerticalVisuals(): void {
    const snap = solveVerticalUpAt(this.config, this.timeS);
    const cx = this.physToWorldX(VERTICAL_CENTER_X_M);
    const launchY = this.physToWorldY(0) + BALL_RADIUS;
    const ballY = this.physToWorldY(snap.yM) + BALL_RADIUS;
    const apexY = this.physToWorldY(snap.hMaxM) + BALL_RADIUS;

    // Guide axis line from launcher up past apex
    this.tmpA.set(cx, launchY, -0.05);
    this.tmpB.set(cx, Math.min(GROUND_Y + BOARD_H - 0.1, apexY + 0.35), -0.05);
    updateLineSegment(this.vGuideLine, this.tmpA, this.tmpB);

    // Horizontal apex line & ring
    this.tmpA.set(cx - 1.25, apexY, -0.03);
    this.tmpB.set(cx + 1.25, apexY, -0.03);
    updateLineSegment(this.vApexLine, this.tmpA, this.tmpB);
    this.vApexMarker.position.set(cx, apexY, 0.03);

    // Main sphere
    this.vBall.position.set(cx, ballY, 0);

    // Draggable upward v0 handle arrow (offset slightly left so it doesn't clutter main ball)
    const v0HandleX = cx - 0.72;
    const v0Len = this.config.v0Vertical * V0_ARROW_SCALE_V;
    this.tmpA.set(v0HandleX, launchY, 0.05);
    this.tmpB.set(0, v0Len, 0);
    this.vV0Arrow.setVector(this.tmpA, this.tmpB);
    this.vV0TipRing.position.set(v0HandleX, launchY + v0Len, 0.05);
    this.vV0Hitbox.position.set(v0HandleX, launchY + v0Len, 0.05);

    // Live velocity vector vy on main ball
    if (this.config.showVectors && Math.abs(snap.vy) > 0.15) {
      this.tmpA.set(cx, ballY, 0.06);
      this.tmpB.set(0, snap.vy * LIVE_VEC_SCALE, 0);
      this.vVecVy.setVector(this.tmpA, this.tmpB);
    } else {
      this.vVecVy.group.visible = false;
    }

    // Symmetry twin ghost at equal height y(t) showing |v上| = |v下|
    const showSym = snap.yM > 0.12 && snap.phase !== 'apex';
    this.vSymBall.visible = showSym;
    this.vSymLine.visible = showSym;
    if (showSym) {
      const symX = cx + 1.1;
      this.vSymBall.position.set(symX, ballY, 0);
      this.tmpA.set(cx, ballY, -0.02);
      this.tmpB.set(symX, ballY, -0.02);
      updateLineSegment(this.vSymLine, this.tmpA, this.tmpB);

      if (this.config.showVectors && Math.abs(snap.symmetricVy) > 0.15) {
        this.tmpA.set(symX, ballY, 0.06);
        this.tmpB.set(0, snap.symmetricVy * LIVE_VEC_SCALE, 0);
        this.vSymVecVy.setVector(this.tmpA, this.tmpB);
      } else {
        this.vSymVecVy.group.visible = false;
      }
    } else {
      this.vSymVecVy.group.visible = false;
    }

    // Stroboscopic ghost spheres (rising offset -0.28, falling offset +0.28 for instant symmetry check)
    if (this.config.showStrobe) {
      const pts = sampleVerticalStrobe(this.config, snap.t);
      for (let i = 0; i < MAX_STROBE_POOL; i++) {
        const mesh = this.vStrobePool[i];
        if (i < pts.length) {
          const p = pts[i];
          const offsetX = p.vy >= 0 ? -0.28 : 0.28;
          mesh.visible = true;
          mesh.position.set(
            cx + offsetX,
            this.physToWorldY(p.yM) + BALL_RADIUS,
            -0.02
          );
        } else {
          mesh.visible = false;
        }
      }
    } else {
      for (const m of this.vStrobePool) m.visible = false;
    }
  }

  private projectLabels(): void {
    const cam = this.stage.camera;
    const dom = this.container;

    if (this.config.mode === 'horizontal') {
      const snap = solveHorizontalAt(this.config, this.timeS);
      const launchX = this.physToWorldX(0);
      const launchY = this.physToWorldY(this.config.heightM);
      const ballX = this.physToWorldX(snap.xM);
      const ballY = this.physToWorldY(snap.yM);
      const v0Len = this.config.v0Horizontal * V0_ARROW_SCALE_H;

      const labels: ProjectileLabels = {
        hLauncher: projectWorldToScreen(
          this.tmpA.set(launchX - 0.78, launchY + 0.05, 0.1),
          cam,
          dom
        ),
        v0Tip: projectWorldToScreen(
          this.tmpA.set(launchX + v0Len, launchY - 0.36, 0.1),
          cam,
          dom
        ),
        ballV: projectWorldToScreen(
          this.tmpA.set(ballX + 0.36, ballY + 0.3, 0.1),
          cam,
          dom
        ),
        xMid:
          this.config.showBackwardExt && snap.t > 0.03
            ? projectWorldToScreen(
                this.tmpA.set(this.physToWorldX(snap.xMidM), launchY + 0.42, 0.1),
                cam,
                dom
              )
            : HIDDEN_PT,
        landingX: projectWorldToScreen(
          this.tmpA.set(this.physToWorldX(snap.rangeM), GROUND_Y + 0.32, 0.12),
          cam,
          dom
        ),
        vUpTip: HIDDEN_PT,
        vUpBall: HIDDEN_PT,
        vUpApex: HIDDEN_PT,
        vUpSym: HIDDEN_PT,
      };
      this.callbacks.onLabels(labels);
    } else {
      const snap = solveVerticalUpAt(this.config, this.timeS);
      const cx = this.physToWorldX(VERTICAL_CENTER_X_M);
      const launchY = this.physToWorldY(0) + BALL_RADIUS;
      const ballY = this.physToWorldY(snap.yM) + BALL_RADIUS;
      const apexY = this.physToWorldY(snap.hMaxM) + BALL_RADIUS;
      const v0Len = this.config.v0Vertical * V0_ARROW_SCALE_V;
      const showSym = snap.yM > 0.12 && snap.phase !== 'apex';

      const labels: ProjectileLabels = {
        hLauncher: HIDDEN_PT,
        v0Tip: HIDDEN_PT,
        ballV: HIDDEN_PT,
        xMid: HIDDEN_PT,
        landingX: HIDDEN_PT,
        vUpTip: projectWorldToScreen(
          this.tmpA.set(cx - 0.72, launchY + v0Len + 0.34, 0.1),
          cam,
          dom
        ),
        vUpBall: projectWorldToScreen(
          this.tmpA.set(cx - 0.52, ballY + 0.22, 0.1),
          cam,
          dom
        ),
        vUpApex: projectWorldToScreen(
          this.tmpA.set(cx + 0.85, apexY + 0.24, 0.1),
          cam,
          dom
        ),
        vUpSym: showSym
          ? projectWorldToScreen(
              this.tmpA.set(cx + 1.55, ballY + 0.24, 0.1),
              cam,
              dom
            )
          : HIDDEN_PT,
      };
      this.callbacks.onLabels(labels);
    }
  }

  private emitTelemetry(): void {
    this.callbacks.onTelemetry(
      buildTelemetry(this.config, this.timeS, this.playing)
    );
  }

  private loop = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing) {
      const dur = getModeDuration(this.config);
      this.timeS += dt * this.playbackSpeed;
      if (this.timeS >= dur) {
        this.timeS = dur;
        this.playing = false;
        this.emitTelemetry();
      }
      this.updateVisuals();
      if (nowMs - this.lastTelemetryEmitMs >= 33) {
        this.lastTelemetryEmitMs = nowMs;
        this.emitTelemetry();
      }
    }

    // Subtle hover/drag ring feedback
    const ringMatH = this.launcherHighlightRing.material as THREE.MeshBasicMaterial;
    ringMatH.opacity =
      this.activeDrag === 'height'
        ? 0.92
        : this.hoveredHandle === 'height'
          ? 0.72
          : 0.32;

    const ringMatV0H = this.hV0TipRing.material as THREE.MeshBasicMaterial;
    ringMatV0H.opacity =
      this.activeDrag === 'v0-h'
        ? 0.95
        : this.hoveredHandle === 'v0'
          ? 0.82
          : 0.45;

    const ringMatV0V = this.vV0TipRing.material as THREE.MeshBasicMaterial;
    ringMatV0V.opacity =
      this.activeDrag === 'v0-v'
        ? 0.95
        : this.hoveredHandle === 'v0'
          ? 0.82
          : 0.45;

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.projectLabels();
  };

  // --- Pointer & Resize Events (Direct 3D Interaction) ---

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInCanvas = true;
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    if (this.config.mode === 'horizontal') {
      if (this.raycaster.intersectObject(this.hV0Hitbox, false).length > 0) {
        this.activeDrag = 'v0-h';
      } else if (
        this.raycaster.intersectObject(this.launcherHitbox, false).length > 0
      ) {
        this.activeDrag = 'height';
      }
    } else {
      if (this.raycaster.intersectObject(this.vV0Hitbox, false).length > 0) {
        this.activeDrag = 'v0-v';
      }
    }

    if (this.activeDrag !== 'none') {
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    if (this.activeDrag !== 'none') {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHitPoint)) {
        if (this.activeDrag === 'height') {
          const rawH = this.worldToPhysY(this.dragHitPoint.y);
          const clampedH = Math.round(Math.max(1.0, Math.min(5.0, rawH)) * 20) / 20;
          if (Math.abs(clampedH - this.config.heightM) > 1e-4) {
            this.config.heightM = clampedH;
            const dur = getModeDuration(this.config);
            this.timeS = Math.min(this.timeS, dur);
            this.rebuildParabolaTubes();
            this.updateVisuals();
            this.emitTelemetry();
            this.callbacks.onConfigDrag({ heightM: clampedH });
          }
        } else if (this.activeDrag === 'v0-h') {
          const launchX = this.physToWorldX(0);
          const dx = this.dragHitPoint.x - launchX;
          const rawV0 = dx / V0_ARROW_SCALE_H;
          const clampedV0 = Math.round(Math.max(1.0, Math.min(8.0, rawV0)) * 10) / 10;
          if (Math.abs(clampedV0 - this.config.v0Horizontal) > 1e-4) {
            this.config.v0Horizontal = clampedV0;
            this.rebuildParabolaTubes();
            this.updateVisuals();
            this.emitTelemetry();
            this.callbacks.onConfigDrag({ v0Horizontal: clampedV0 });
          }
        } else if (this.activeDrag === 'v0-v') {
          const launchY = this.physToWorldY(0) + BALL_RADIUS;
          const dy = this.dragHitPoint.y - launchY;
          const rawV0 = dy / V0_ARROW_SCALE_V;
          const clampedV0 = Math.round(Math.max(2.0, Math.min(12.0, rawV0)) * 10) / 10;
          if (Math.abs(clampedV0 - this.config.v0Vertical) > 1e-4) {
            this.config.v0Vertical = clampedV0;
            const dur = getModeDuration(this.config);
            this.timeS = Math.min(this.timeS, dur);
            this.updateVisuals();
            this.emitTelemetry();
            this.callbacks.onConfigDrag({ v0Vertical: clampedV0 });
          }
        }
      }
      return;
    }

    // Hover detection for grab cursor
    let nextHover: 'none' | 'height' | 'v0' = 'none';
    if (this.config.mode === 'horizontal') {
      if (this.raycaster.intersectObject(this.hV0Hitbox, false).length > 0) {
        nextHover = 'v0';
      } else if (
        this.raycaster.intersectObject(this.launcherHitbox, false).length > 0
      ) {
        nextHover = 'height';
      }
    } else if (this.raycaster.intersectObject(this.vV0Hitbox, false).length > 0) {
      nextHover = 'v0';
    }

    if (nextHover !== this.hoveredHandle) {
      this.hoveredHandle = nextHover;
      this.stage.renderer.domElement.style.cursor =
        nextHover !== 'none' ? 'grab' : 'default';
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownInCanvas) return;
    this.pointerDownInCanvas = false;

    if (this.activeDrag !== 'none') {
      this.activeDrag = 'none';
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor =
        this.hoveredHandle !== 'none' ? 'grab' : 'default';
      if (this.stage.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.stage.renderer.domElement.releasePointerCapture(e.pointerId);
      }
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

  // --- Public Control API ---

  public updateConfig(next: ProjectileConfig): void {
    const modeChanged = next.mode !== this.config.mode;
    this.config = { ...next };

    if (modeChanged) {
      this.playing = false;
      const dur = getModeDuration(this.config);
      this.timeS = next.mode === 'horizontal' ? dur * 0.54 : dur * 0.34;
      this.syncModeVisibility();
    } else {
      const dur = getModeDuration(this.config);
      this.timeS = Math.min(this.timeS, dur);
    }

    this.rebuildParabolaTubes();
    this.updateVisuals();
    this.emitTelemetry();
  }

  public togglePlay(): void {
    const dur = getModeDuration(this.config);
    if (!this.playing && this.timeS >= dur - 1e-4) {
      this.timeS = 0;
    }
    this.playing = !this.playing;
    this.updateVisuals();
    this.emitTelemetry();
  }

  public seekTime(t: number): void {
    const dur = getModeDuration(this.config);
    this.playing = false;
    this.timeS = Math.max(0, Math.min(t, dur));
    this.updateVisuals();
    this.emitTelemetry();
  }

  public restartPlayback(): void {
    this.timeS = 0;
    this.playing = true;
    this.updateVisuals();
    this.emitTelemetry();
  }

  public setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = speed;
  }

  public setCameraPreset(presetId: ProjectileCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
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
