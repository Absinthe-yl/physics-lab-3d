import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  buildEquivalentFieldTelemetry,
  sampleEquivalentFieldAtTime,
  simulateEquivalentField,
} from './physics';
import {
  createNameplateTexture,
  createPlatePolarityTexture,
  createProtractorDialTexture,
} from './textures';
import {
  EQUIVALENT_FIELD_CAMERA_PRESETS,
  EquivalentFieldCameraPresetId,
  EquivalentFieldConfig,
  EquivalentFieldSimulation,
  EquivalentFieldTelemetry,
} from './types';

export interface EquivalentFieldLabels {
  eqLowest: ProjectedPoint;
  eqHighest: ProjectedPoint;
  fieldE: ProjectedPoint;
  vecMg: ProjectedPoint;
  vecQE: ProjectedPoint;
  vecTension: ProjectedPoint;
  vecMgEff: ProjectedPoint;
  detachPoint: ProjectedPoint;
}

export interface EquivalentFieldSceneCallbacks {
  onTelemetry: (t: EquivalentFieldTelemetry) => void;
  onLabels: (labels: EquivalentFieldLabels) => void;
  onDragAngle: (angleDeg: number) => void;
  onDragRelease: (angleDeg: number) => void;
  onTogglePlay: () => void;
  onPlaybackEnd: () => void;
}

const WORLD_SCALE = 1.12;
const PIVOT_Y = 2.48;
const PLINTH_W = 5.6;
const PLINTH_H = 0.32;
const PLINTH_D = 1.95;
const PLATE_X = 2.38;
const PLATE_W = 0.09;
const PLATE_H = 3.45;
const PLATE_D = 1.28;
const MAX_TRAIL_POINTS = 950;
const SLACK_SEGMENTS = 24;
const ARC_SEGMENTS = 32;

const HIDDEN_POINT: ProjectedPoint = { x: -9999, y: -9999, visible: false };

interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

function createVectorArrow(color: string, radius = 0.022): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.3,
    metalness: 0.18,
  });

  const shaftGeo = new THREE.CylinderGeometry(radius, radius, 1, 14);
  shaftGeo.rotateZ(-Math.PI / 2);
  shaftGeo.translate(0.5, 0, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(radius * 2.6, 0.16, 16);
  headGeo.rotateZ(-Math.PI / 2);
  headGeo.translate(0.08, 0, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);
  return { group, shaft, head, mat };
}

function updateVectorArrow2D(
  arrow: VectorArrow3D,
  originX: number,
  originY: number,
  originZ: number,
  dx: number,
  dy: number,
  length: number,
  visible: boolean
): void {
  const mag = Math.hypot(dx, dy);
  arrow.group.visible = visible && length > 0.06 && mag > 1e-5;
  if (!arrow.group.visible) return;
  arrow.group.position.set(originX, originY, originZ);
  arrow.group.rotation.z = Math.atan2(dy, dx);
  const shaftLen = Math.max(0.04, length - 0.16);
  arrow.shaft.scale.set(shaftLen, 1, 1);
  arrow.head.position.set(shaftLen, 0, 0);
}

export class EquivalentGravityFieldScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: EquivalentFieldSceneCallbacks;

  private config: EquivalentFieldConfig;
  private sim: EquivalentFieldSimulation;
  private currentTime = 0;
  private playing = false;
  private playbackSpeed = 1;
  private rafId = 0;
  private lastFrameMs = 0;

  // Electrode polarity badges & electric field lines
  private leftBadgeMat!: THREE.MeshStandardMaterial;
  private rightBadgeMat!: THREE.MeshStandardMaterial;
  private texPlus!: THREE.CanvasTexture;
  private texMinus!: THREE.CanvasTexture;
  private texNeutral!: THREE.CanvasTexture;
  private fieldLinesGroup = new THREE.Group();
  private fieldLineMat!: THREE.MeshStandardMaterial;
  private fieldArrowGroups: THREE.Group[] = [];

  // Central dial, reference orbit, equivalent axis & markers
  private dialMesh!: THREE.Mesh;
  private refCircleLine!: THREE.Line;
  private eqAxisLine!: THREE.Line;
  private tiltArcLine!: THREE.Line;
  private tiltArcPosAttr!: THREE.BufferAttribute;
  private eqLowestMarker!: THREE.Group;
  private eqHighestMarker!: THREE.Group;

  // String & charged ball
  private stringTautMesh!: THREE.Mesh;
  private stringSlackLine!: THREE.Line;
  private stringSlackPosAttr!: THREE.BufferAttribute;
  private ballGroup = new THREE.Group();
  private ballMesh!: THREE.Mesh;
  private ballHitMesh!: THREE.Mesh;

  // 3D Force Vector Arrows
  private mgArrow!: VectorArrow3D;
  private qeArrow!: VectorArrow3D;
  private tensionArrow!: VectorArrow3D;
  private mgEffArrow!: VectorArrow3D;

  // Trajectory trails & detachment marker
  private circleTrailLine!: THREE.Line;
  private circleTrailPosAttr!: THREE.BufferAttribute;
  private detachTrailLine!: THREE.Line;
  private detachTrailPosAttr!: THREE.BufferAttribute;
  private detachMarker!: THREE.Mesh;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private draggingBall = false;
  private draggedAngleDeg = 0;
  private pointerDownInCanvas = false;
  private pointerDownClient = { x: 0, y: 0 };
  private draggedBeyondClick = false;
  private lastTelemetryEmitMs = 0;

  // Reusable projection vectors
  private _vEqLow = new THREE.Vector3();
  private _vEqHigh = new THREE.Vector3();
  private _vFieldE = new THREE.Vector3();
  private _vMg = new THREE.Vector3();
  private _vQE = new THREE.Vector3();
  private _vTen = new THREE.Vector3();
  private _vMgEff = new THREE.Vector3();
  private _vDetach = new THREE.Vector3();
  private _vHit = new THREE.Vector3();

  private disposableTextures: THREE.Texture[] = [];

  constructor(
    container: HTMLElement,
    initialConfig: EquivalentFieldConfig,
    callbacks: EquivalentFieldSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.sim = simulateEquivalentField(this.config);

    this.stage = createStudioStage(container, {
      fov: 34,
      shadowExtent: 8.5,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      EQUIVALENT_FIELD_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.8,
        maxDistance: 24,
        minHorizontalHalfSpan: 3.1,
      }
    );

    this.buildStaticApparatus();
    this.buildElectricFieldVisuals();
    this.buildDynamicElements();
    this.rebuildTrailBuffers();
    this.syncVisuals(true);

    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  private worldRadius(): number {
    return this.config.lengthM * WORLD_SCALE;
  }

  private toWorldXY(xM: number, yM: number): { wx: number; wy: number } {
    return {
      wx: xM * WORLD_SCALE,
      wy: PIVOT_Y + yM * WORLD_SCALE,
    };
  }

  private buildStaticApparatus(): void {
    const { scene, renderer } = this.stage;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#2c3442',
      roughness: 0.42,
      metalness: 0.32,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.26,
      metalness: 0.78,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.34,
      metalness: 0.72,
    });
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.22,
      metalness: 0.05,
    });
    const plateMetalMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.28,
      metalness: 0.82,
    });

    // Precision laboratory base plinth
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(PLINTH_W, PLINTH_H, PLINTH_D),
      plinthMat
    );
    plinth.position.set(0, PLINTH_H / 2, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    // Rubber leveling feet
    const footGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.04, 18);
    const footMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.85,
    });
    [
      [-PLINTH_W / 2 + 0.32, -PLINTH_D / 2 + 0.26],
      [PLINTH_W / 2 - 0.32, -PLINTH_D / 2 + 0.26],
      [-PLINTH_W / 2 + 0.32, PLINTH_D / 2 - 0.26],
      [PLINTH_W / 2 - 0.32, PLINTH_D / 2 - 0.26],
    ].forEach(([fx, fz]) => {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.02, fz);
      scene.add(foot);
    });

    // 1:1 aspect ratio anodized front nameplate ("等效重力场" only)
    const plateNameW = 2.2;
    const plateNameH = 0.22;
    const nameplateTex = createNameplateTexture(plateNameW, plateNameH, maxAniso);
    this.disposableTextures.push(nameplateTex);
    const nameplateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(plateNameW, plateNameH),
      new THREE.MeshStandardMaterial({
        map: nameplateTex,
        roughness: 0.36,
        metalness: 0.2,
      })
    );
    nameplateMesh.position.set(0, PLINTH_H / 2, PLINTH_D / 2 + 0.006);
    scene.add(nameplateMesh);

    // Electrode polarity textures (1:1 square)
    const badgeSize = 0.3;
    this.texPlus = createPlatePolarityTexture('+', badgeSize, badgeSize, maxAniso);
    this.texMinus = createPlatePolarityTexture('-', badgeSize, badgeSize, maxAniso);
    this.texNeutral = createPlatePolarityTexture('0', badgeSize, badgeSize, maxAniso);
    this.disposableTextures.push(this.texPlus, this.texMinus, this.texNeutral);

    this.leftBadgeMat = new THREE.MeshStandardMaterial({
      map: this.texPlus,
      roughness: 0.32,
      metalness: 0.12,
    });
    this.rightBadgeMat = new THREE.MeshStandardMaterial({
      map: this.texMinus,
      roughness: 0.32,
      metalness: 0.12,
    });

    // Left and right symmetric vertical parallel metal electrode plates
    const plateCenterY = PLINTH_H + 0.42 + PLATE_H / 2;
    [-1, 1].forEach((side) => {
      const px = side * PLATE_X;

      // Vertical metal plate
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(PLATE_W, PLATE_H, PLATE_D),
        plateMetalMat
      );
      plate.position.set(px, plateCenterY, 0);
      plate.castShadow = true;
      plate.receiveShadow = true;
      scene.add(plate);

      // Top & bottom chamfered dark trim bars
      const trimGeo = new THREE.BoxGeometry(PLATE_W + 0.03, 0.06, PLATE_D + 0.04);
      const topTrim = new THREE.Mesh(trimGeo, darkSteelMat);
      topTrim.position.set(px, plateCenterY + PLATE_H / 2 + 0.03, 0);
      const botTrim = new THREE.Mesh(trimGeo, darkSteelMat);
      botTrim.position.set(px, plateCenterY - PLATE_H / 2 - 0.03, 0);
      scene.add(topTrim, botTrim);

      // Twin ceramic insulating pillars mounting the plate to the plinth
      const pillarH = 0.42;
      [-0.38, 0.38].forEach((pz) => {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.075, pillarH, 20),
          ceramicMat
        );
        pillar.position.set(px, PLINTH_H + pillarH / 2, pz);
        pillar.castShadow = true;
        scene.add(pillar);

        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.095, 0.095, 0.05, 20),
          darkSteelMat
        );
        collar.position.set(px, PLINTH_H + 0.025, pz);
        scene.add(collar);
      });

      // Front polarity badge near top of electrode plate
      const badgeHolder = new THREE.Mesh(
        new THREE.BoxGeometry(badgeSize + 0.04, badgeSize + 0.04, 0.04),
        darkSteelMat
      );
      badgeHolder.position.set(px, plateCenterY + PLATE_H / 2 - 0.28, PLATE_D / 2 + 0.01);
      scene.add(badgeHolder);

      const badge = new THREE.Mesh(
        new THREE.PlaneGeometry(badgeSize, badgeSize),
        side < 0 ? this.leftBadgeMat : this.rightBadgeMat
      );
      badge.position.set(px, plateCenterY + PLATE_H / 2 - 0.28, PLATE_D / 2 + 0.034);
      scene.add(badge);
    });

    // Rear central insulated stand & cantilevered pivot O
    const colH = PIVOT_Y - PLINTH_H + 0.22;
    const rearCol = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, colH, 0.18),
      aluminumMat
    );
    rearCol.position.set(0, PLINTH_H + colH / 2, -0.68);
    rearCol.castShadow = true;
    rearCol.receiveShadow = true;
    scene.add(rearCol);

    const colFoot = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.08, 0.42),
      darkSteelMat
    );
    colFoot.position.set(0, PLINTH_H + 0.04, -0.68);
    scene.add(colFoot);

    // Insulated ceramic sleeve + horizontal pivot axle reaching z = 0
    const axleGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.72, 24);
    axleGeo.rotateX(Math.PI / 2);
    const axle = new THREE.Mesh(axleGeo, ceramicMat);
    axle.position.set(0, PIVOT_Y, -0.32);
    axle.castShadow = true;
    scene.add(axle);

    const hubGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.1, 28);
    hubGeo.rotateX(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, darkSteelMat);
    hub.position.set(0, PIVOT_Y, 0);
    hub.castShadow = true;
    scene.add(hub);

    const capGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.13, 20);
    capGeo.rotateX(Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, aluminumMat);
    cap.position.set(0, PIVOT_Y, 0.01);
    scene.add(cap);

    // 2K 1:1 circular protractor dial behind pivot O
    const dialTex = createProtractorDialTexture(maxAniso);
    this.disposableTextures.push(dialTex);
    this.dialMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1, 96),
      new THREE.MeshStandardMaterial({
        map: dialTex,
        roughness: 0.64,
        metalness: 0.05,
      })
    );
    this.dialMesh.position.set(0, PIVOT_Y, -0.3);
    this.dialMesh.receiveShadow = true;
    scene.add(this.dialMesh);

    const dialRim = new THREE.Mesh(
      new THREE.CircleGeometry(1.016, 96),
      darkSteelMat
    );
    dialRim.position.set(0, 0, -0.012);
    this.dialMesh.add(dialRim);
  }

  private buildElectricFieldVisuals(): void {
    const { scene } = this.stage;

    this.fieldLineMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.36,
      metalness: 0.12,
      transparent: true,
      opacity: 0.52,
    });

    const span = PLATE_X * 2 - 0.38;
    const rows = [-1.35, -0.81, -0.27, 0.27, 0.81, 1.35];
    rows.forEach((dy) => {
      const arrowG = new THREE.Group();
      const shaftGeo = new THREE.CylinderGeometry(0.013, 0.013, span - 0.22, 10);
      shaftGeo.rotateZ(-Math.PI / 2);
      const shaft = new THREE.Mesh(shaftGeo, this.fieldLineMat);
      shaft.position.set(-0.08, 0, 0);

      // Two arrowheads along the uniform field line for unmistakable direction
      const headGeo = new THREE.ConeGeometry(0.052, 0.16, 12);
      headGeo.rotateZ(-Math.PI / 2);
      const headRight = new THREE.Mesh(headGeo, this.fieldLineMat);
      headRight.position.set(span / 2 - 0.14, 0, 0);
      const headMid = new THREE.Mesh(headGeo, this.fieldLineMat);
      headMid.position.set(-span * 0.18, 0, 0);

      arrowG.add(shaft, headRight, headMid);
      arrowG.position.set(0, PIVOT_Y + dy, -0.22);
      this.fieldArrowGroups.push(arrowG);
      this.fieldLinesGroup.add(arrowG);
    });

    scene.add(this.fieldLinesGroup);
  }

  private buildDynamicElements(): void {
    const { scene } = this.stage;

    // Dashed circular reference orbit around pivot O
    const refPts: THREE.Vector3[] = [];
    const segs = 128;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      refPts.push(new THREE.Vector3(Math.sin(a), -Math.cos(a), 0));
    }
    const refGeo = new THREE.BufferGeometry().setFromPoints(refPts);
    this.refCircleLine = new THREE.Line(
      refGeo,
      new THREE.LineDashedMaterial({
        color: '#64748b',
        dashSize: 0.08,
        gapSize: 0.06,
        transparent: true,
        opacity: 0.52,
      })
    );
    this.refCircleLine.computeLineDistances();
    this.refCircleLine.position.set(0, PIVOT_Y, -0.02);
    scene.add(this.refCircleLine);

    // Inclined equivalent vertical axis line through pivot O
    const eqAxisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1.24, 0),
      new THREE.Vector3(0, 1.24, 0),
    ]);
    this.eqAxisLine = new THREE.Line(
      eqAxisGeo,
      new THREE.LineDashedMaterial({
        color: '#7c3aed',
        dashSize: 0.09,
        gapSize: 0.06,
        transparent: true,
        opacity: 0.86,
      })
    );
    this.eqAxisLine.computeLineDistances();
    this.eqAxisLine.position.set(0, PIVOT_Y, -0.03);
    scene.add(this.eqAxisLine);

    // Tilt angle theta arc between true vertical downward and equivalent vertical
    const arcArr = new Float32Array((ARC_SEGMENTS + 1) * 3);
    this.tiltArcPosAttr = new THREE.BufferAttribute(arcArr, 3);
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', this.tiltArcPosAttr);
    this.tiltArcLine = new THREE.Line(
      arcGeo,
      new THREE.LineBasicMaterial({
        color: '#7c3aed',
        transparent: true,
        opacity: 0.85,
      })
    );
    scene.add(this.tiltArcLine);

    // Equivalent Lowest Point Marker (emerald)
    this.eqLowestMarker = new THREE.Group();
    const lowRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.018, 12, 28),
      new THREE.MeshStandardMaterial({
        color: '#059669',
        emissive: '#10b981',
        emissiveIntensity: 0.35,
        roughness: 0.28,
      })
    );
    const lowDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.034, 16, 14),
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        roughness: 0.25,
      })
    );
    this.eqLowestMarker.add(lowRing, lowDot);
    scene.add(this.eqLowestMarker);

    // Equivalent Highest Point Marker (rose)
    this.eqHighestMarker = new THREE.Group();
    const highRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.018, 12, 28),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#f43f5e',
        emissiveIntensity: 0.35,
        roughness: 0.28,
      })
    );
    const highDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.034, 16, 14),
      new THREE.MeshStandardMaterial({
        color: '#f43f5e',
        roughness: 0.25,
      })
    );
    this.eqHighestMarker.add(highRing, highDot);
    scene.add(this.eqHighestMarker);

    // Taut insulating light string
    const strGeo = new THREE.CylinderGeometry(0.013, 0.013, 1, 12);
    strGeo.translate(0, 0.5, 0);
    this.stringTautMesh = new THREE.Mesh(
      strGeo,
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        roughness: 0.65,
        metalness: 0.05,
      })
    );
    this.stringTautMesh.castShadow = true;
    scene.add(this.stringTautMesh);

    // Slack sagging string curve when detached
    const slackArr = new Float32Array((SLACK_SEGMENTS + 1) * 3);
    this.stringSlackPosAttr = new THREE.BufferAttribute(slackArr, 3);
    const slackGeo = new THREE.BufferGeometry();
    slackGeo.setAttribute('position', this.stringSlackPosAttr);
    this.stringSlackLine = new THREE.Line(
      slackGeo,
      new THREE.LineDashedMaterial({
        color: '#94a3b8',
        dashSize: 0.06,
        gapSize: 0.04,
        transparent: true,
        opacity: 0.88,
      })
    );
    this.stringSlackLine.visible = false;
    scene.add(this.stringSlackLine);

    // Charged metallic sphere
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 32, 24),
      new THREE.MeshStandardMaterial({
        color: '#d97706',
        roughness: 0.2,
        metalness: 0.62,
      })
    );
    this.ballMesh.castShadow = true;
    this.ballMesh.receiveShadow = true;

    const eqBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.137, 0.011, 12, 36),
      new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        roughness: 0.25,
        metalness: 0.8,
      })
    );
    this.ballMesh.add(eqBand);

    // Generous invisible hit sphere for direct 3D drag
    this.ballHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.ballGroup.add(this.ballMesh, this.ballHitMesh);
    scene.add(this.ballGroup);

    // 3D Force Vector Arrows
    this.mgArrow = createVectorArrow('#475569');
    this.qeArrow = createVectorArrow('#d97706');
    this.tensionArrow = createVectorArrow('#e11d48');
    this.mgEffArrow = createVectorArrow('#7c3aed', 0.024);
    scene.add(
      this.mgArrow.group,
      this.qeArrow.group,
      this.tensionArrow.group,
      this.mgEffArrow.group
    );

    // Trajectory trails (circular arc + detached projectile arc)
    const circArr = new Float32Array(MAX_TRAIL_POINTS * 3);
    this.circleTrailPosAttr = new THREE.BufferAttribute(circArr, 3);
    const circGeo = new THREE.BufferGeometry();
    circGeo.setAttribute('position', this.circleTrailPosAttr);
    circGeo.setDrawRange(0, 0);
    this.circleTrailLine = new THREE.Line(
      circGeo,
      new THREE.LineBasicMaterial({
        color: '#2563eb',
        transparent: true,
        opacity: 0.78,
      })
    );
    scene.add(this.circleTrailLine);

    const detArr = new Float32Array(MAX_TRAIL_POINTS * 3);
    this.detachTrailPosAttr = new THREE.BufferAttribute(detArr, 3);
    const detGeo = new THREE.BufferGeometry();
    detGeo.setAttribute('position', this.detachTrailPosAttr);
    detGeo.setDrawRange(0, 0);
    this.detachTrailLine = new THREE.Line(
      detGeo,
      new THREE.LineBasicMaterial({
        color: '#f97316',
        transparent: true,
        opacity: 0.94,
      })
    );
    scene.add(this.detachTrailLine);

    // Detachment point marker
    this.detachMarker = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.022, 12, 28),
      new THREE.MeshStandardMaterial({
        color: '#f97316',
        emissive: '#ea580c',
        emissiveIntensity: 0.35,
        roughness: 0.3,
      })
    );
    this.detachMarker.visible = false;
    scene.add(this.detachMarker);
  }

  private rebuildTrailBuffers(): void {
    const samples = this.sim.samples;
    const total = samples.length;
    const stride = Math.max(1, Math.floor(total / MAX_TRAIL_POINTS));

    let cIdx = 0;
    let dIdx = 0;
    const cArr = this.circleTrailPosAttr.array as Float32Array;
    const dArr = this.detachTrailPosAttr.array as Float32Array;

    for (let i = 0; i < total; i += stride) {
      const s = samples[i];
      const { wx, wy } = this.toWorldXY(s.x, s.y);
      if (s.detached) {
        if (dIdx < MAX_TRAIL_POINTS) {
          dArr[dIdx * 3] = wx;
          dArr[dIdx * 3 + 1] = wy;
          dArr[dIdx * 3 + 2] = 0.016;
          dIdx++;
        }
      } else {
        if (cIdx < MAX_TRAIL_POINTS) {
          cArr[cIdx * 3] = wx;
          cArr[cIdx * 3 + 1] = wy;
          cArr[cIdx * 3 + 2] = 0.01;
          cIdx++;
        }
      }
    }

    this.circleTrailPosAttr.needsUpdate = true;
    this.detachTrailPosAttr.needsUpdate = true;
  }

  private updateTrailDrawRanges(time: number): void {
    if (this.draggingBall) {
      this.circleTrailLine.geometry.setDrawRange(0, 0);
      this.detachTrailLine.geometry.setDrawRange(0, 0);
      return;
    }

    const samples = this.sim.samples;
    const total = samples.length;
    const stride = Math.max(1, Math.floor(total / MAX_TRAIL_POINTS));

    let cCount = 0;
    let dCount = 0;
    for (let i = 0; i < total; i += stride) {
      const s = samples[i];
      if (s.time > time) break;
      if (s.detached) {
        if (dCount < MAX_TRAIL_POINTS) dCount++;
      } else {
        if (cCount < MAX_TRAIL_POINTS) cCount++;
      }
    }

    this.circleTrailLine.geometry.setDrawRange(0, cCount);
    this.detachTrailLine.geometry.setDrawRange(0, dCount);
  }

  private updatePlateAndFieldVisuals(): void {
    const E = this.config.fieldKVm;
    const absE = Math.abs(E);

    // Update polarity badges
    if (absE < 0.5) {
      this.leftBadgeMat.map = this.texNeutral;
      this.rightBadgeMat.map = this.texNeutral;
      this.fieldLinesGroup.visible = false;
    } else if (E > 0) {
      this.leftBadgeMat.map = this.texPlus;
      this.rightBadgeMat.map = this.texMinus;
      this.fieldLinesGroup.visible = true;
      this.fieldArrowGroups.forEach((g) => {
        g.rotation.z = 0;
      });
    } else {
      this.leftBadgeMat.map = this.texMinus;
      this.rightBadgeMat.map = this.texPlus;
      this.fieldLinesGroup.visible = true;
      this.fieldArrowGroups.forEach((g) => {
        g.rotation.z = Math.PI;
      });
    }
    this.leftBadgeMat.needsUpdate = true;
    this.rightBadgeMat.needsUpdate = true;

    // Opacity scales smoothly with field magnitude
    const norm = Math.min(1, absE / 120);
    this.fieldLineMat.opacity = 0.2 + norm * 0.52;
  }

  private updateTiltArc(rw: number): void {
    const eqRad = this.sim.eqAngleRad;
    if (Math.abs(eqRad) < 0.015) {
      this.tiltArcLine.visible = false;
      return;
    }
    this.tiltArcLine.visible = true;
    const arcR = Math.min(0.68, rw * 0.48);
    const arr = this.tiltArcPosAttr.array as Float32Array;
    for (let i = 0; i <= ARC_SEGMENTS; i++) {
      const a = (i / ARC_SEGMENTS) * eqRad;
      arr[i * 3] = Math.sin(a) * arcR;
      arr[i * 3 + 1] = PIVOT_Y - Math.cos(a) * arcR;
      arr[i * 3 + 2] = -0.01;
    }
    this.tiltArcPosAttr.needsUpdate = true;
  }

  private syncVisuals(emitTelemetryNow: boolean): void {
    const rw = this.worldRadius();
    const sample = sampleEquivalentFieldAtTime(this.sim, this.currentTime);

    let wx: number;
    let wy: number;
    let onCircle: boolean;
    let tensionN: number;

    if (this.draggingBall) {
      const rad = (this.draggedAngleDeg * Math.PI) / 180;
      wx = rw * Math.sin(rad);
      wy = PIVOT_Y - rw * Math.cos(rad);
      onCircle = true;
      const cosRel = Math.cos(rad - this.sim.eqAngleRad);
      tensionN = Math.max(0, this.sim.mgEffN * cosRel);
    } else {
      const pos = this.toWorldXY(sample.x, sample.y);
      wx = pos.wx;
      wy = pos.wy;
      onCircle = sample.onCircle;
      tensionN = sample.tensionN;
    }

    // Update plates, electric field lines, protractor dial, reference orbit
    this.updatePlateAndFieldVisuals();
    const dialScale = rw + 0.26;
    this.dialMesh.scale.set(dialScale, dialScale, 1);

    this.refCircleLine.scale.set(rw, rw, 1);
    this.refCircleLine.computeLineDistances();

    // Equivalent vertical axis & lowest/highest point markers
    const eqRad = this.sim.eqAngleRad;
    this.eqAxisLine.scale.set(rw, rw, 1);
    this.eqAxisLine.rotation.z = eqRad;
    this.eqAxisLine.computeLineDistances();
    this.updateTiltArc(rw);

    const lowX = rw * Math.sin(eqRad);
    const lowY = PIVOT_Y - rw * Math.cos(eqRad);
    const highX = -rw * Math.sin(eqRad);
    const highY = PIVOT_Y + rw * Math.cos(eqRad);
    this.eqLowestMarker.position.set(lowX, lowY, -0.01);
    this.eqHighestMarker.position.set(highX, highY, -0.01);

    // Charged ball position & subtle mass scaling
    const ballScale = 0.88 + ((this.config.massKg - 0.2) / 1.3) * 0.28;
    this.ballMesh.scale.setScalar(ballScale);
    this.ballGroup.position.set(wx, wy, 0);

    // String visuals (taut vs slack sagging curve)
    const dx = wx;
    const dy = wy - PIVOT_Y;
    const dist = Math.hypot(dx, dy);

    if (onCircle) {
      this.stringTautMesh.visible = true;
      this.stringSlackLine.visible = false;
      this.stringTautMesh.position.set(0, PIVOT_Y, 0);
      this.stringTautMesh.scale.set(1, dist, 1);
      this.stringTautMesh.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
    } else {
      this.stringTautMesh.visible = false;
      this.stringSlackLine.visible = true;
      const slackSag = Math.max(0.14, (rw - dist) * 0.85 + 0.14);
      const midX = wx * 0.5;
      const midY = (PIVOT_Y + wy) * 0.5 - slackSag;
      const arr = this.stringSlackPosAttr.array as Float32Array;
      for (let i = 0; i <= SLACK_SEGMENTS; i++) {
        const u = i / SLACK_SEGMENTS;
        const inv = 1 - u;
        arr[i * 3] = inv * inv * 0 + 2 * inv * u * midX + u * u * wx;
        arr[i * 3 + 1] = inv * inv * PIVOT_Y + 2 * inv * u * midY + u * u * wy;
        arr[i * 3 + 2] = 0;
      }
      this.stringSlackPosAttr.needsUpdate = true;
      this.stringSlackLine.computeLineDistances();
    }

    // Force vectors on the ball
    const showVec = this.config.showVectors;
    const forceScale = 0.72 / Math.max(2.0, this.sim.mgEffN);
    const mgLen = Math.min(1.3, Math.max(0.32, this.sim.mgN * forceScale));
    const qeLen = Math.min(1.3, Math.abs(this.sim.qEN) * forceScale);
    const mgEffLen = Math.min(1.45, Math.max(0.36, this.sim.mgEffN * forceScale));
    const tenLen =
      onCircle && tensionN > 0.05
        ? Math.min(1.65, Math.max(0.24, tensionN * forceScale))
        : 0;

    // 1. Gravity mg (straight down)
    updateVectorArrow2D(this.mgArrow, wx, wy, 0.05, 0, -1, mgLen, showVec);

    // 2. Electric force qE (horizontal)
    const hasQE = Math.abs(this.sim.qEN) > 0.04;
    updateVectorArrow2D(
      this.qeArrow,
      wx,
      wy,
      0.055,
      this.sim.qEN >= 0 ? 1 : -1,
      0,
      qeLen,
      showVec && hasQE
    );

    // 3. String tension T (toward pivot O)
    const inX = dist > 1e-5 ? -dx / dist : 0;
    const inY = dist > 1e-5 ? -dy / dist : 1;
    updateVectorArrow2D(
      this.tensionArrow,
      wx,
      wy,
      0.06,
      inX,
      inY,
      tenLen,
      showVec && onCircle && tensionN > 0.05
    );

    // 4. Optional equivalent resultant force mg等
    const showRes = showVec && this.config.showResultant && hasQE;
    updateVectorArrow2D(
      this.mgEffArrow,
      wx,
      wy,
      0.045,
      Math.sin(eqRad),
      -Math.cos(eqRad),
      mgEffLen,
      showRes
    );

    // Detachment marker & trails
    const showDetach =
      !this.draggingBall &&
      this.sim.hasDetached &&
      this.sim.detachTime !== null &&
      this.currentTime >= this.sim.detachTime &&
      this.sim.detachX !== null &&
      this.sim.detachY !== null;

    this.detachMarker.visible = showDetach;
    if (showDetach && this.sim.detachX !== null && this.sim.detachY !== null) {
      const detPos = this.toWorldXY(this.sim.detachX, this.sim.detachY);
      this.detachMarker.position.set(detPos.wx, detPos.wy, 0.02);
    }

    this.updateTrailDrawRanges(this.currentTime);

    // Project 2D floating badges
    const { camera } = this.stage;
    const lowOutX = Math.sin(eqRad);
    const lowOutY = -Math.cos(eqRad);
    const lowSideSign = eqRad >= 0 ? 1 : -1;
    this._vEqLow.set(
      lowX + lowOutX * 0.36 + lowSideSign * 0.34,
      lowY + lowOutY * 0.24,
      0.05
    );
    this._vEqHigh.set(highX - lowOutX * 0.32, highY - lowOutY * 0.32, 0.05);
    this._vFieldE.set(0, PIVOT_Y + 1.56, -0.2);

    this._vMg.set(wx - 0.32, wy - mgLen - 0.14, 0.08);
    this._vQE.set(
      wx + (this.sim.qEN >= 0 ? 1 : -1) * (qeLen + 0.18),
      wy + 0.12,
      0.08
    );
    this._vTen.set(wx + inX * (tenLen + 0.2), wy + inY * (tenLen + 0.2), 0.08);
    this._vMgEff.set(
      wx + Math.sin(eqRad) * (mgEffLen + 0.22),
      wy - Math.cos(eqRad) * (mgEffLen + 0.22),
      0.08
    );

    const labels: EquivalentFieldLabels = {
      eqLowest: projectWorldToScreen(this._vEqLow, camera, this.container),
      eqHighest: projectWorldToScreen(this._vEqHigh, camera, this.container),
      fieldE:
        Math.abs(this.config.fieldKVm) >= 0.5
          ? projectWorldToScreen(this._vFieldE, camera, this.container)
          : HIDDEN_POINT,
      vecMg: showVec
        ? projectWorldToScreen(this._vMg, camera, this.container)
        : HIDDEN_POINT,
      vecQE:
        showVec && hasQE
          ? projectWorldToScreen(this._vQE, camera, this.container)
          : HIDDEN_POINT,
      vecTension:
        showVec && onCircle && tensionN > 0.05
          ? projectWorldToScreen(this._vTen, camera, this.container)
          : HIDDEN_POINT,
      vecMgEff: showRes
        ? projectWorldToScreen(this._vMgEff, camera, this.container)
        : HIDDEN_POINT,
      detachPoint:
        showDetach && this.sim.detachX !== null && this.sim.detachY !== null
          ? projectWorldToScreen(
              this._vDetach.set(
                this.toWorldXY(this.sim.detachX, this.sim.detachY).wx,
                this.toWorldXY(this.sim.detachX, this.sim.detachY).wy + 0.24,
                0.08
              ),
              camera,
              this.container
            )
          : HIDDEN_POINT,
    };

    this.callbacks.onLabels(labels);

    const now = performance.now();
    if (emitTelemetryNow || now - this.lastTelemetryEmitMs >= 50) {
      this.lastTelemetryEmitMs = now;
      this.callbacks.onTelemetry(buildEquivalentFieldTelemetry(this.sim, sample));
    }
  }

  private loop = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dtSec = Math.min(0.05, (nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;

    if (this.playing && !this.draggingBall) {
      this.currentTime += dtSec * this.playbackSpeed;
      if (this.currentTime >= this.sim.duration) {
        if (this.config.mode === 'pendulum') {
          this.currentTime = this.currentTime % this.sim.duration;
        } else {
          this.currentTime = this.sim.duration;
          this.playing = false;
          this.callbacks.onPlaybackEnd();
        }
      }
    }

    this.cameraRig.update(dtSec);
    this.syncVisuals(false);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  };

  private updatePointerNDC(ev: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (ev: PointerEvent): void => {
    if (ev.button !== 0) return;
    this.pointerDownInCanvas = true;
    this.pointerDownClient = { x: ev.clientX, y: ev.clientY };
    this.draggedBeyondClick = false;

    this.updatePointerNDC(ev);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.ballHitMesh, false);
    if (hits.length > 0) {
      this.draggingBall = true;
      this.playing = false;
      this.currentTime = 0;
      const sample = sampleEquivalentFieldAtTime(this.sim, 0);
      this.draggedAngleDeg = sample.angleDeg;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';
    }
  };

  private onPointerMove = (ev: PointerEvent): void => {
    this.updatePointerNDC(ev);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    if (!this.draggingBall) {
      const hits = this.raycaster.intersectObject(this.ballHitMesh, false);
      this.stage.renderer.domElement.style.cursor =
        hits.length > 0 ? 'grab' : 'default';
      return;
    }

    const moveDist = Math.hypot(
      ev.clientX - this.pointerDownClient.x,
      ev.clientY - this.pointerDownClient.y
    );
    if (moveDist > 5) {
      this.draggedBeyondClick = true;
    }

    if (this.raycaster.ray.intersectPlane(this.dragPlane, this._vHit)) {
      const dx = this._vHit.x;
      const dy = this._vHit.y - PIVOT_Y;
      const rawDeg = (Math.atan2(dx, -dy) * 180) / Math.PI;
      const clampedDeg = Math.max(-180, Math.min(180, Math.round(rawDeg)));
      this.draggedAngleDeg = clampedDeg;
      this.callbacks.onDragAngle(clampedDeg);
      this.syncVisuals(true);
    }
  };

  private onPointerUp = (): void => {
    if (!this.pointerDownInCanvas) return;
    this.pointerDownInCanvas = false;

    if (this.draggingBall) {
      const wasDrag = this.draggedBeyondClick;
      const finalAngle = this.draggedAngleDeg;
      this.draggingBall = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'grab';

      if (wasDrag) {
        this.callbacks.onDragRelease(finalAngle);
      } else {
        this.callbacks.onTogglePlay();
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
    window.addEventListener('resize', this.onResize);
  }

  public updateConfig(next: EquivalentFieldConfig): void {
    const needsResim =
      next.mode !== this.config.mode ||
      next.lengthM !== this.config.lengthM ||
      next.massKg !== this.config.massKg ||
      next.chargeUC !== this.config.chargeUC ||
      next.fieldKVm !== this.config.fieldKVm ||
      next.releaseAngleDeg !== this.config.releaseAngleDeg ||
      next.v0 !== this.config.v0;

    this.config = { ...next };

    if (needsResim) {
      this.sim = simulateEquivalentField(this.config);
      this.currentTime = Math.min(this.currentTime, this.sim.duration);
      this.rebuildTrailBuffers();
    }

    this.syncVisuals(true);
  }

  public setPlayback(playing: boolean, speed: number): void {
    this.playing = playing;
    this.playbackSpeed = speed;
    if (playing && this.currentTime >= this.sim.duration - 1e-4) {
      this.currentTime = 0;
    }
  }

  public seekTime(t: number): void {
    this.currentTime = Math.max(0, Math.min(this.sim.duration, t));
    this.syncVisuals(true);
  }

  public setCameraPreset(presetId: EquivalentFieldCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.disposableTextures.forEach((t) => t.dispose());
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
