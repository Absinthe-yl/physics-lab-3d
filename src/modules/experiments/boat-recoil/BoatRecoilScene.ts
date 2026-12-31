import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  BoatRecoilSimulation,
  buildSimulation,
  computeRecoilState,
  progressToTime,
} from './physics';
import {
  createBaseNameplateTexture,
  createBoatDeckTexture,
  createHorizontalRulerTexture,
  createMassPlaqueTexture,
  createVerticalRulerTexture,
} from './textures';
import {
  BALLOON_CAMERA_PRESETS,
  BOAT_CAMERA_PRESETS,
  BoatCameraPresetId,
  BoatRecoilConfig,
  BoatRecoilTelemetry,
} from './types';

export interface BoatRecoilLabels {
  person: ProjectedPoint;
  carrier: ProjectedPoint;
  cm: ProjectedPoint;
}

export interface BoatRecoilSceneCallbacks {
  onTelemetry: (telemetry: BoatRecoilTelemetry) => void;
  onLabels: (labels: BoatRecoilLabels) => void;
  onPlayingChange: (playing: boolean) => void;
}

const BOAT_WORLD_SCALE = 0.92; // world units per meter
const WATER_SURFACE_Y = 1.12;
const DECK_TOP_Y = 1.34;

const BALLOON_WORLD_SCALE = 0.38; // world units per meter
const BALLOON_CM_Y = 2.95;

class SleekArrow {
  public readonly group = new THREE.Group();
  private shaft: THREE.Mesh;
  private head: THREE.Mesh;

  constructor(color: string) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.32,
      metalness: 0.14,
      emissive: color,
      emissiveIntensity: 0.16,
    });
    const shaftGeo = new THREE.CylinderGeometry(0.026, 0.026, 1, 16);
    shaftGeo.rotateZ(-Math.PI / 2);
    shaftGeo.translate(0.5, 0, 0);
    this.shaft = new THREE.Mesh(shaftGeo, mat);

    const headGeo = new THREE.ConeGeometry(0.072, 0.19, 20);
    headGeo.rotateZ(-Math.PI / 2);
    headGeo.translate(0.095, 0, 0);
    this.head = new THREE.Mesh(headGeo, mat);

    this.group.add(this.shaft, this.head);
    this.group.visible = false;
  }

  public setVector(
    origin: THREE.Vector3,
    vx: number,
    vy: number,
    scale: number,
    visible: boolean
  ): void {
    const mag = Math.hypot(vx, vy);
    if (!visible || mag < 0.03) {
      this.group.visible = false;
      return;
    }
    const len = Math.min(2.1, Math.max(0.32, mag * scale));
    const shaftLen = Math.max(0.1, len - 0.19);
    this.group.visible = true;
    this.group.position.copy(origin);
    this.group.rotation.set(0, 0, Math.atan2(vy, vx));
    this.shaft.scale.set(shaftLen, 1, 1);
    this.head.position.set(shaftLen, 0, 0);
  }
}

class DisplacementBracket {
  public readonly group = new THREE.Group();
  private bar: THREE.Mesh;
  private startTick: THREE.Mesh;
  private endTick: THREE.Mesh;
  private startDot: THREE.Mesh;
  private endDot: THREE.Mesh;

  constructor(color: string, vertical = false) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.35,
      metalness: 0.1,
      emissive: color,
      emissiveIntensity: 0.18,
    });

    const barGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 12);
    if (!vertical) {
      barGeo.rotateZ(Math.PI / 2);
    }
    this.bar = new THREE.Mesh(barGeo, mat);

    const tickGeo = vertical
      ? new THREE.BoxGeometry(0.24, 0.026, 0.026)
      : new THREE.BoxGeometry(0.026, 0.24, 0.026);
    this.startTick = new THREE.Mesh(tickGeo, mat);
    this.endTick = new THREE.Mesh(tickGeo, mat);

    const dotGeo = new THREE.SphereGeometry(0.044, 14, 14);
    this.startDot = new THREE.Mesh(dotGeo, mat);
    this.endDot = new THREE.Mesh(dotGeo, mat);

    this.group.add(
      this.bar,
      this.startTick,
      this.endTick,
      this.startDot,
      this.endDot
    );
    this.group.visible = false;
  }

  public setHorizontal(
    x0: number,
    x1: number,
    y: number,
    z: number,
    visible: boolean
  ): void {
    const len = Math.abs(x1 - x0);
    if (!visible || len < 0.04) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    const mid = (x0 + x1) * 0.5;
    this.bar.position.set(mid, y, z);
    this.bar.scale.set(len, 1, 1);
    this.startTick.position.set(x0, y, z);
    this.endTick.position.set(x1, y, z);
    this.startDot.position.set(x0, y, z);
    this.endDot.position.set(x1, y, z);
  }

  public setVertical(
    y0: number,
    y1: number,
    x: number,
    z: number,
    visible: boolean
  ): void {
    const len = Math.abs(y1 - y0);
    if (!visible || len < 0.04) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    const mid = (y0 + y1) * 0.5;
    this.bar.position.set(x, mid, z);
    this.bar.scale.set(1, len, 1);
    this.startTick.position.set(x, y0, z);
    this.endTick.position.set(x, y1, z);
    this.startDot.position.set(x, y0, z);
    this.endDot.position.set(x, y1, z);
  }
}

interface ArticulatedFigure {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  haloMesh: THREE.Mesh;
}

export class BoatRecoilScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: BoatRecoilSceneCallbacks;
  private maxAniso: number;

  private config: BoatRecoilConfig;
  private sim: BoatRecoilSimulation;
  private time = 0;
  private playing = false;
  private playbackSpeed = 1;
  private currentPreset: BoatCameraPresetId = 'front';

  // Dragging state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private pointerDownOnCanvas = false;
  private isDragging = false;
  private isHoveringDraggable = false;
  private dragProgress = 0;
  private dragVelocityRel = 0;
  private lastDragProgress = 0;
  private lastDragTimeMs = 0;

  // Shared base
  private baseGroup = new THREE.Group();

  // Mode 1: Boat on calm water
  private boatModeGroup = new THREE.Group();
  private boatGroup = new THREE.Group();
  private boatHullGroup = new THREE.Group();
  private boatPlaqueMesh!: THREE.Mesh;
  private boatPlaqueTex: THREE.CanvasTexture | null = null;
  private boatDeckTex: THREE.CanvasTexture | null = null;
  private personFigure!: ArticulatedFigure;
  private boatPersonBracket = new DisplacementBracket('#f43f5e', false);
  private boatCarrierBracket = new DisplacementBracket('#2563eb', false);
  private boatPersonArrow = new SleekArrow('#e11d48');
  private boatCarrierArrow = new SleekArrow('#2563eb');
  private boatCmBeacon!: THREE.Mesh;

  // Mode 2: Balloon & rope ladder
  private balloonModeGroup = new THREE.Group();
  private balloonGroup = new THREE.Group();
  private ladderGroup = new THREE.Group();
  private balloonPlaqueMesh!: THREE.Mesh;
  private balloonPlaqueTex: THREE.CanvasTexture | null = null;
  private climberFigure!: ArticulatedFigure;
  private balloonPersonBracket = new DisplacementBracket('#f43f5e', true);
  private balloonCarrierBracket = new DisplacementBracket('#2563eb', true);
  private balloonPersonArrow = new SleekArrow('#e11d48');
  private balloonCarrierArrow = new SleekArrow('#2563eb');
  private balloonCmBeacon!: THREE.Mesh;

  // Reusable projection anchors
  private personAnchor = new THREE.Vector3();
  private carrierAnchor = new THREE.Vector3();
  private cmAnchor = new THREE.Vector3();

  private rafId = 0;
  private lastFrameMs = 0;
  private lastTelemetryPushMs = 0;

  constructor(
    container: HTMLElement,
    initialConfig: BoatRecoilConfig,
    callbacks: BoatRecoilSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.sim = buildSimulation(this.config);

    this.stage = createStudioStage(container, {
      fov: 34,
      shadowExtent: 12,
    });
    this.maxAniso = Math.min(
      16,
      this.stage.renderer.capabilities.getMaxAnisotropy()
    );

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      initialConfig.mode === 'boat'
        ? BOAT_CAMERA_PRESETS
        : BALLOON_CAMERA_PRESETS,
      'front',
      {
        minDistance: 5.5,
        maxDistance: 28,
        minHorizontalHalfSpan: 6.4,
      }
    );

    this.buildSharedBase();
    this.buildBoatMode();
    this.buildBalloonMode();

    this.stage.scene.add(
      this.baseGroup,
      this.boatModeGroup,
      this.balloonModeGroup
    );

    this.rebuildDynamicGeometry();
    this.syncModeVisibility();
    this.applyState(true);

    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  private buildSharedBase(): void {
    const baseW = 12.2;
    const baseH = 0.36;
    const baseD = 3.2;

    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#2c3543',
      roughness: 0.42,
      metalness: 0.42,
    });
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, baseH, baseD),
      plinthMat
    );
    plinth.position.set(0, baseH / 2, 0);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    this.baseGroup.add(plinth);

    // Brushed aluminum top trim rim
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.32,
      metalness: 0.65,
    });
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(baseW + 0.04, 0.03, baseD + 0.04),
      trimMat
    );
    trim.position.set(0, baseH + 0.015, 0);
    trim.receiveShadow = true;
    this.baseGroup.add(trim);

    // Dedicated front anodized nameplate (strictly title only, 1:1 aspect ratio)
    const plateW = 3.2;
    const plateH = 0.26;
    const plateTex = createBaseNameplateTexture(plateW, plateH, this.maxAniso);
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.38,
        metalness: 0.2,
      })
    );
    plate.position.set(0, baseH / 2, baseD / 2 + 0.012);
    this.baseGroup.add(plate);
  }

  private createArticulatedFigure(): ArticulatedFigure {
    const group = new THREE.Group();

    const vestMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      roughness: 0.42,
      metalness: 0.06,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.65,
      metalness: 0.05,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: '#f3cfb3',
      roughness: 0.55,
      metalness: 0.02,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.72,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.55,
    });

    // Subtle ground grab halo ring
    const haloMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.31, 32),
      new THREE.MeshBasicMaterial({
        color: '#f43f5e',
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
      })
    );
    haloMesh.rotation.x = -Math.PI / 2;
    haloMesh.position.y = 0.012;
    group.add(haloMesh);

    // Legs (pivoted at hip y = 0.46)
    const makeLeg = (zOffset: number) => {
      const legGroup = new THREE.Group();
      legGroup.position.set(0, 0.46, zOffset);
      const legMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.056, 0.32, 8, 12),
        pantsMat
      );
      legMesh.position.y = -0.21;
      legMesh.castShadow = true;
      const shoe = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.065, 0.1),
        shoeMat
      );
      shoe.position.set(0.03, -0.425, 0);
      shoe.castShadow = true;
      legGroup.add(legMesh, shoe);
      return legGroup;
    };

    const leftLeg = makeLeg(-0.085);
    const rightLeg = makeLeg(0.085);
    group.add(leftLeg, rightLeg);

    // Torso
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.125, 0.28, 10, 16),
      vestMat
    );
    torso.position.y = 0.68;
    torso.castShadow = true;
    group.add(torso);

    // Arms (pivoted at shoulder y = 0.82)
    const makeArm = (zOffset: number) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(0, 0.82, zOffset);
      const upper = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.044, 0.26, 8, 10),
        vestMat
      );
      upper.position.y = -0.15;
      upper.castShadow = true;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), skinMat);
      hand.position.y = -0.31;
      armGroup.add(upper, hand);
      return armGroup;
    };

    const leftArm = makeArm(-0.175);
    const rightArm = makeArm(0.175);
    group.add(leftArm, rightArm);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 18), skinMat);
    head.position.y = 1.04;
    head.castShadow = true;
    group.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hair.position.set(-0.01, 1.055, 0);
    group.add(hair);

    // Generous invisible drag hit-box
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, 1.38, 0.82),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.y = 0.66;
    hitMesh.userData.draggable = true;
    group.add(hitMesh);

    return {
      group,
      hitMesh,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      haloMesh,
    };
  }

  private buildBoatMode(): void {
    const tankW = 11.6;
    const tankH = 0.92;
    const tankD = 2.66;
    const baseTopY = 0.39;

    // Tank bottom basin (matte pale teal)
    const basinFloor = new THREE.Mesh(
      new THREE.BoxGeometry(tankW - 0.08, 0.06, tankD - 0.08),
      new THREE.MeshStandardMaterial({
        color: '#dbeafe',
        roughness: 0.72,
        metalness: 0.05,
      })
    );
    basinFloor.position.set(0, baseTopY + 0.03, 0);
    basinFloor.receiveShadow = true;
    this.boatModeGroup.add(basinFloor);

    // Calm crystal-clear water volume
    const waterH = WATER_SURFACE_Y - (baseTopY + 0.06);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.12,
      metalness: 0.02,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const waterBody = new THREE.Mesh(
      new THREE.BoxGeometry(tankW - 0.12, waterH, tankD - 0.12),
      waterMat
    );
    waterBody.position.set(0, baseTopY + 0.06 + waterH / 2, 0);
    this.boatModeGroup.add(waterBody);

    // Subtle crisp water top surface plane
    const waterSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(tankW - 0.12, tankD - 0.12),
      new THREE.MeshStandardMaterial({
        color: '#7dd3fc',
        roughness: 0.08,
        metalness: 0.15,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    waterSurface.rotation.x = -Math.PI / 2;
    waterSurface.position.set(0, WATER_SURFACE_Y, 0);
    this.boatModeGroup.add(waterSurface);

    // Glass tank walls (front, back, left, right)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const frontGlass = new THREE.Mesh(
      new THREE.BoxGeometry(tankW, tankH, 0.04),
      glassMat
    );
    frontGlass.position.set(0, baseTopY + tankH / 2, tankD / 2);
    const backGlass = new THREE.Mesh(
      new THREE.BoxGeometry(tankW, tankH, 0.04),
      glassMat
    );
    backGlass.position.set(0, baseTopY + tankH / 2, -tankD / 2);
    const leftGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, tankH, tankD - 0.04),
      glassMat
    );
    leftGlass.position.set(-tankW / 2, baseTopY + tankH / 2, 0);
    const rightGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, tankH, tankD - 0.04),
      glassMat
    );
    rightGlass.position.set(tankW / 2, baseTopY + tankH / 2, 0);
    this.boatModeGroup.add(frontGlass, backGlass, leftGlass, rightGlass);

    // Brushed corner posts & top rim rails
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.32,
      metalness: 0.68,
    });
    const postGeo = new THREE.BoxGeometry(0.07, tankH + 0.04, 0.07);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, frameMat);
        post.position.set(
          sx * (tankW / 2),
          baseTopY + tankH / 2 + 0.01,
          sz * (tankD / 2)
        );
        this.boatModeGroup.add(post);
      }
    }

    // 4K Horizontal Meter Ruler mounted cleanly on front tank shelf
    const rulerW = 11.2;
    const rulerH = 0.22;
    const halfSpanM = (rulerW / 2) / BOAT_WORLD_SCALE;
    const rulerTex = createHorizontalRulerTexture(
      rulerW,
      rulerH,
      -halfSpanM,
      halfSpanM,
      this.maxAniso
    );
    const rulerBack = new THREE.Mesh(
      new THREE.BoxGeometry(rulerW, rulerH, 0.04),
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.4,
        metalness: 0.35,
      })
    );
    rulerBack.position.set(0, baseTopY + rulerH / 2 + 0.02, tankD / 2 + 0.09);
    const rulerFace = new THREE.Mesh(
      new THREE.PlaneGeometry(rulerW, rulerH),
      new THREE.MeshStandardMaterial({
        map: rulerTex,
        roughness: 0.38,
        metalness: 0.05,
      })
    );
    rulerFace.position.set(0, baseTopY + rulerH / 2 + 0.02, tankD / 2 + 0.114);
    this.boatModeGroup.add(rulerBack, rulerFace);

    // Fixed Green System Center-of-Mass (CM) Reference Marker at x = 0
    const cmMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      roughness: 0.28,
      metalness: 0.12,
      emissive: '#059669',
      emissiveIntensity: 0.28,
    });

    // Vertical CM reference rod behind boat at z = -0.96 (never clips boat)
    const cmRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 2.55, 16),
      cmMat
    );
    cmRod.position.set(0, 1.78, -0.96);
    this.boatModeGroup.add(cmRod);

    // Floating CM buoy ring at water surface
    const cmBuoy = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.036, 14, 28),
      cmMat
    );
    cmBuoy.rotation.x = Math.PI / 2;
    cmBuoy.position.set(0, WATER_SURFACE_Y + 0.015, -0.96);
    this.boatModeGroup.add(cmBuoy);

    // Top CM diamond beacon
    this.boatCmBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12, 0),
      cmMat
    );
    this.boatCmBeacon.position.set(0, 3.08, -0.96);
    this.boatModeGroup.add(this.boatCmBeacon);

    // Front CM pointer triangle right above ruler 0 m
    const cmFrontPin = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.14, 16),
      cmMat
    );
    cmFrontPin.rotation.x = Math.PI;
    cmFrontPin.position.set(0, baseTopY + rulerH + 0.11, tankD / 2 + 0.09);
    this.boatModeGroup.add(cmFrontPin);

    // Boat group & hull container
    this.boatGroup.add(this.boatHullGroup);

    // Boat mass plaque (front hull side)
    this.boatPlaqueMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.12, 0.24),
      new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.05 })
    );
    this.boatPlaqueMesh.position.set(0, 1.18, 0.575);
    this.boatGroup.add(this.boatPlaqueMesh);

    this.boatModeGroup.add(this.boatGroup);

    // Articulated person figure
    this.personFigure = this.createArticulatedFigure();
    this.boatModeGroup.add(this.personFigure.group);

    // Brackets & velocity arrows
    this.boatModeGroup.add(
      this.boatPersonBracket.group,
      this.boatCarrierBracket.group,
      this.boatPersonArrow.group,
      this.boatCarrierArrow.group
    );
  }

  private buildBalloonMode(): void {
    const baseTopY = 0.39;

    // Vertical altitude scale tower on the left (x = -3.35)
    const rulerW = 0.58;
    const rulerH = 5.1;
    const towerCenterY = baseTopY + rulerH / 2 + 0.02;
    const minMeter = (baseTopY + 0.02 - BALLOON_CM_Y) / BALLOON_WORLD_SCALE;
    const maxMeter =
      (baseTopY + 0.02 + rulerH - BALLOON_CM_Y) / BALLOON_WORLD_SCALE;

    const vRulerTex = createVerticalRulerTexture(
      rulerW,
      rulerH,
      minMeter,
      maxMeter,
      this.maxAniso
    );
    const towerBack = new THREE.Mesh(
      new THREE.BoxGeometry(rulerW, rulerH, 0.08),
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.4,
        metalness: 0.38,
      })
    );
    towerBack.position.set(-3.35, towerCenterY, -0.1);
    towerBack.castShadow = true;

    const towerFace = new THREE.Mesh(
      new THREE.PlaneGeometry(rulerW, rulerH),
      new THREE.MeshStandardMaterial({
        map: vRulerTex,
        roughness: 0.38,
        metalness: 0.05,
      })
    );
    towerFace.position.set(-3.35, towerCenterY, -0.054);
    this.balloonModeGroup.add(towerBack, towerFace);

    // Fixed Green System CM Horizontal Reference Line at y = BALLOON_CM_Y
    const cmMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      roughness: 0.28,
      metalness: 0.12,
      emissive: '#059669',
      emissiveIntensity: 0.28,
    });
    const cmBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 5.8, 16),
      cmMat
    );
    cmBar.rotation.z = Math.PI / 2;
    cmBar.position.set(-0.15, BALLOON_CM_Y, -0.55);
    this.balloonModeGroup.add(cmBar);

    this.balloonCmBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      cmMat
    );
    this.balloonCmBeacon.position.set(2.75, BALLOON_CM_Y, -0.55);
    this.balloonModeGroup.add(this.balloonCmBeacon);

    // Hot-air / helium balloon envelope + basket (anchored at carrierCoord)
    // Balloon envelope sits above carrierCoord (y = +0.85 local)
    const envelopePoints: THREE.Vector2[] = [
      new THREE.Vector2(0.01, 0.36),
      new THREE.Vector2(0.2, 0.42),
      new THREE.Vector2(0.46, 0.62),
      new THREE.Vector2(0.68, 0.92),
      new THREE.Vector2(0.76, 1.24),
      new THREE.Vector2(0.72, 1.54),
      new THREE.Vector2(0.52, 1.78),
      new THREE.Vector2(0.24, 1.92),
      new THREE.Vector2(0.01, 1.96),
    ];
    const envelopeGeo = new THREE.LatheGeometry(envelopePoints, 32);
    const envelopeMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.28,
      metalness: 0.14,
    });
    const envelope = new THREE.Mesh(envelopeGeo, envelopeMat);
    envelope.castShadow = true;
    this.balloonGroup.add(envelope);

    // Crisp white equatorial stripe band around balloon
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.752, 0.045, 12, 36),
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        roughness: 0.35,
      })
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.24;
    this.balloonGroup.add(band);

    // Suspension cables from envelope neck to basket
    const ropeMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.7,
    });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cable = new THREE.Mesh(
          new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8),
          ropeMat
        );
        cable.position.set(sx * 0.2, 0.2, sz * 0.18);
        this.balloonGroup.add(cable);
      }
    }

    // Woven basket centered around local y = -0.1
    const basket = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.36, 0.56),
      new THREE.MeshStandardMaterial({
        color: '#b47b44',
        roughness: 0.78,
        metalness: 0.04,
      })
    );
    basket.position.y = -0.08;
    basket.castShadow = true;
    this.balloonGroup.add(basket);

    // Basket mass plaque
    this.balloonPlaqueMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.2),
      new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.05 })
    );
    this.balloonPlaqueMesh.position.set(0, -0.08, 0.292);
    this.balloonGroup.add(this.balloonPlaqueMesh);

    // Soft rope ladder group hanging beneath basket
    this.balloonGroup.add(this.ladderGroup);
    this.balloonModeGroup.add(this.balloonGroup);

    // Climber figure (slightly smaller scale for balloon proportion)
    this.climberFigure = this.createArticulatedFigure();
    this.climberFigure.group.scale.setScalar(0.76);
    this.climberFigure.haloMesh.visible = false;
    this.balloonModeGroup.add(this.climberFigure.group);

    this.balloonModeGroup.add(
      this.balloonPersonBracket.group,
      this.balloonCarrierBracket.group,
      this.balloonPersonArrow.group,
      this.balloonCarrierArrow.group
    );
  }

  private rebuildDynamicGeometry(): void {
    // 1. Rebuild wooden boat hull & deck sized to L
    while (this.boatHullGroup.children.length > 0) {
      const child = this.boatHullGroup.children.pop()!;
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const mats = Array.isArray(child.material)
          ? child.material
          : [child.material];
        mats.forEach((m) => m.dispose());
      }
    }
    if (this.boatDeckTex) {
      this.boatDeckTex.dispose();
      this.boatDeckTex = null;
    }

    const L = this.config.relativeLengthM;
    const deckLen = L * BOAT_WORLD_SCALE;
    const hullLen = deckLen + 0.62;
    const hullW = 1.08;
    const hullH = 0.44;

    // Tapered wooden hull profile (extruded along Z)
    const halfTop = hullLen / 2;
    const halfBot = Math.max(0.6, halfTop - 0.36);
    const shape = new THREE.Shape();
    shape.moveTo(-halfBot, 0);
    shape.lineTo(halfBot, 0);
    shape.lineTo(halfTop, hullH);
    shape.lineTo(-halfTop, hullH);
    shape.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(shape, {
      depth: hullW,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    hullGeo.translate(0, 0, -hullW / 2);

    const hullMat = new THREE.MeshStandardMaterial({
      color: '#9a6332',
      roughness: 0.62,
      metalness: 0.05,
    });
    const hullMesh = new THREE.Mesh(hullGeo, hullMat);
    hullMesh.position.y = DECK_TOP_Y - hullH - 0.02;
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    this.boatHullGroup.add(hullMesh);

    // Non-slip textured wooden deck (1:1 aspect ratio)
    const deckW = deckLen + 0.24;
    const deckD = hullW - 0.1;
    this.boatDeckTex = createBoatDeckTexture(deckW, deckD, this.maxAniso);
    const deckMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(deckW, deckD),
      new THREE.MeshStandardMaterial({
        map: this.boatDeckTex,
        roughness: 0.72,
        metalness: 0.02,
      })
    );
    deckMesh.rotation.x = -Math.PI / 2;
    deckMesh.position.y = DECK_TOP_Y;
    deckMesh.receiveShadow = true;
    this.boatHullGroup.add(deckMesh);

    // Raised gunwale rails along front & back edges
    const railMat = new THREE.MeshStandardMaterial({
      color: '#6b3e1a',
      roughness: 0.52,
      metalness: 0.08,
    });
    for (const sz of [-1, 1]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(hullLen - 0.06, 0.075, 0.065),
        railMat
      );
      rail.position.set(0, DECK_TOP_Y + 0.032, sz * (hullW / 2 - 0.025));
      rail.castShadow = true;
      this.boatHullGroup.add(rail);
    }

    // Update boat & balloon mass plaques
    const massLabel = `M = ${this.config.carrierMassKg.toFixed(0)} kg`;
    if (this.boatPlaqueTex) this.boatPlaqueTex.dispose();
    this.boatPlaqueTex = createMassPlaqueTexture(
      1.12,
      0.24,
      massLabel,
      '#2563eb',
      this.maxAniso
    );
    (this.boatPlaqueMesh.material as THREE.MeshStandardMaterial).map =
      this.boatPlaqueTex;
    (this.boatPlaqueMesh.material as THREE.MeshStandardMaterial).needsUpdate =
      true;

    if (this.balloonPlaqueTex) this.balloonPlaqueTex.dispose();
    this.balloonPlaqueTex = createMassPlaqueTexture(
      0.62,
      0.2,
      massLabel,
      '#2563eb',
      this.maxAniso
    );
    (this.balloonPlaqueMesh.material as THREE.MeshStandardMaterial).map =
      this.balloonPlaqueTex;
    (this.balloonPlaqueMesh.material as THREE.MeshStandardMaterial).needsUpdate =
      true;

    // 2. Rebuild rope ladder sized to L for balloon mode
    while (this.ladderGroup.children.length > 0) {
      const child = this.ladderGroup.children.pop()!;
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const mats = Array.isArray(child.material)
          ? child.material
          : [child.material];
        mats.forEach((m) => m.dispose());
      }
    }

    const ladderTopY = -0.26;
    const ladderLenWorld = (L + 0.45) * BALLOON_WORLD_SCALE;
    const ropeMat = new THREE.MeshStandardMaterial({
      color: '#a16207',
      roughness: 0.82,
    });
    const rungMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.65,
    });

    for (const sx of [-0.18, 0.18]) {
      const sideRope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, ladderLenWorld, 8),
        ropeMat
      );
      sideRope.position.set(sx, ladderTopY - ladderLenWorld / 2, 0);
      this.ladderGroup.add(sideRope);
    }

    const rungCount = Math.max(5, Math.round(L * 2.5));
    for (let i = 1; i <= rungCount; i++) {
      const y = ladderTopY - (i / (rungCount + 0.5)) * ladderLenWorld;
      const rung = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.4, 8),
        rungMat
      );
      rung.rotation.z = Math.PI / 2;
      rung.position.set(0, y, 0);
      this.ladderGroup.add(rung);
    }
  }

  private syncModeVisibility(): void {
    const isBoat = this.config.mode === 'boat';
    this.boatModeGroup.visible = isBoat;
    this.balloonModeGroup.visible = !isBoat;
  }

  private animateFigure(
    fig: ArticulatedFigure,
    sRel: number,
    isClimbing: boolean
  ): void {
    const phase = sRel * 4.8;
    const swing = Math.sin(phase) * (isClimbing ? 0.55 : 0.45);
    if (isClimbing) {
      fig.leftArm.rotation.x = -2.2 + swing * 0.6;
      fig.rightArm.rotation.x = -2.2 - swing * 0.6;
      fig.leftLeg.rotation.x = -0.35 - swing * 0.55;
      fig.rightLeg.rotation.x = -0.35 + swing * 0.55;
    } else {
      fig.leftArm.rotation.x = 0;
      fig.rightArm.rotation.x = 0;
      fig.leftLeg.rotation.x = 0;
      fig.rightLeg.rotation.x = 0;
      fig.leftArm.rotation.z = swing;
      fig.rightArm.rotation.z = -swing;
      fig.leftLeg.rotation.z = -swing * 0.85;
      fig.rightLeg.rotation.z = swing * 0.85;
    }
  }

  private applyState(forceTelemetry = false): void {
    const telemetry = this.isDragging
      ? computeRecoilState(this.sim, this.time, {
          u: this.dragProgress,
          vRel: this.dragVelocityRel,
          phaseLabel: '手动拖拽演示',
        })
      : computeRecoilState(this.sim, this.time);

    const showVec = this.config.showVectors;

    if (this.config.mode === 'boat') {
      const xBoat = telemetry.carrierCoord * BOAT_WORLD_SCALE;
      const xPerson = telemetry.personCoord * BOAT_WORLD_SCALE;
      const xBoat0 = telemetry.carrierStartCoord * BOAT_WORLD_SCALE;
      const xPerson0 = telemetry.personStartCoord * BOAT_WORLD_SCALE;

      this.boatGroup.position.set(xBoat, 0, 0);
      this.personFigure.group.position.set(xPerson, DECK_TOP_Y, 0);
      this.animateFigure(this.personFigure, telemetry.sRel, false);

      // Ground-frame displacement brackets
      this.boatPersonBracket.setHorizontal(xPerson0, xPerson, 2.7, 0, true);
      this.boatCarrierBracket.setHorizontal(xBoat0, xBoat, 0.86, 1.05, true);

      // Velocity arrows
      this.boatPersonArrow.setVector(
        new THREE.Vector3(xPerson, DECK_TOP_Y + 0.72, 0.36),
        telemetry.vPerson,
        0,
        0.95,
        showVec
      );
      this.boatCarrierArrow.setVector(
        new THREE.Vector3(xBoat, 1.18, 0.72),
        telemetry.vCarrier,
        0,
        0.95,
        showVec
      );

      // Subtle highlight on grab halo when hovering or dragging
      const haloMat = this.personFigure.haloMesh.material as THREE.MeshBasicMaterial;
      haloMat.opacity = this.isDragging ? 0.75 : this.isHoveringDraggable ? 0.58 : 0.28;

      // Label anchor positions (staggered vertically & horizontally so they never overlap)
      const midPersonX =
        Math.abs(xPerson - xPerson0) > 0.2 ? (xPerson0 + xPerson) * 0.5 : xPerson;
      const midBoatX =
        Math.abs(xBoat - xBoat0) > 0.2 ? (xBoat0 + xBoat) * 0.5 : xBoat;

      this.personAnchor.set(midPersonX, 2.98, 0);
      this.carrierAnchor.set(midBoatX, 0.62, 1.14);
      this.cmAnchor.set(0, 3.38, -0.96);
    } else {
      const yBalloon = BALLOON_CM_Y + telemetry.carrierCoord * BALLOON_WORLD_SCALE;
      const yPerson = BALLOON_CM_Y + telemetry.personCoord * BALLOON_WORLD_SCALE;
      const yBalloon0 =
        BALLOON_CM_Y + telemetry.carrierStartCoord * BALLOON_WORLD_SCALE;
      const yPerson0 =
        BALLOON_CM_Y + telemetry.personStartCoord * BALLOON_WORLD_SCALE;

      this.balloonGroup.position.set(0, yBalloon, 0);
      // Place climber slightly in front of ladder rungs so hands grip cleanly
      this.climberFigure.group.position.set(0, yPerson - 0.45, 0.14);
      this.animateFigure(this.climberFigure, telemetry.sRel, true);

      // Vertical ground-frame displacement brackets
      this.balloonPersonBracket.setVertical(yPerson0, yPerson, 1.18, 0, true);
      this.balloonCarrierBracket.setVertical(yBalloon0, yBalloon, -1.32, 0, true);

      // Vertical velocity arrows
      this.balloonPersonArrow.setVector(
        new THREE.Vector3(0.42, yPerson, 0.18),
        0,
        telemetry.vPerson,
        0.9,
        showVec
      );
      this.balloonCarrierArrow.setVector(
        new THREE.Vector3(-0.62, yBalloon + 0.15, 0.24),
        0,
        telemetry.vCarrier,
        0.9,
        showVec
      );

      const midPersonY =
        Math.abs(yPerson - yPerson0) > 0.15 ? (yPerson0 + yPerson) * 0.5 : yPerson;
      const midBalloonY =
        Math.abs(yBalloon - yBalloon0) > 0.15
          ? (yBalloon0 + yBalloon) * 0.5
          : yBalloon + 0.4;

      this.personAnchor.set(1.88, midPersonY, 0);
      this.carrierAnchor.set(-2.02, midBalloonY, 0);
      this.cmAnchor.set(2.85, BALLOON_CM_Y, -0.55);
    }

    const now = performance.now();
    if (forceTelemetry || now - this.lastTelemetryPushMs > 32) {
      this.lastTelemetryPushMs = now;
      this.callbacks.onTelemetry(telemetry);
    }
  }

  private pushProjectedLabels(): void {
    this.callbacks.onLabels({
      person: projectWorldToScreen(
        this.personAnchor,
        this.stage.camera,
        this.container
      ),
      carrier: projectWorldToScreen(
        this.carrierAnchor,
        this.stage.camera,
        this.container
      ),
      cm: projectWorldToScreen(
        this.cmAnchor,
        this.stage.camera,
        this.container
      ),
    });
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private getDraggableTarget(): THREE.Object3D {
    return this.config.mode === 'boat'
      ? this.personFigure.hitMesh
      : this.climberFigure.hitMesh;
  }

  private updateDragFromPointer(): void {
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hitPoint = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.dragPlane, hitPoint)) return;

    const m = this.config.personMassKg;
    const M = this.config.carrierMassKg;
    const L = this.config.relativeLengthM;
    const totalM = m + M;

    // Solve exact relative progress u in [0, 1] from world cursor position
    let uNew = this.dragProgress;
    if (this.config.mode === 'boat') {
      const personCoordTarget = hitPoint.x / BOAT_WORLD_SCALE;
      const personStart = (M / totalM) * (-L / 2);
      const sNew = (personCoordTarget - personStart) * (totalM / M);
      uNew = Math.max(0, Math.min(1, sNew / L));
    } else {
      const personCoordTarget = (hitPoint.y - BALLOON_CM_Y) / BALLOON_WORLD_SCALE;
      const d0 = 0.55;
      const personStart = (M / totalM) * -(L + d0);
      const sNew = (personCoordTarget - personStart) * (totalM / M);
      uNew = Math.max(0, Math.min(1, sNew / L));
    }

    const now = performance.now();
    const dtSec = Math.max(0.012, (now - this.lastDragTimeMs) / 1000);
    const rawVelRel = ((uNew - this.lastDragProgress) * L) / dtSec;
    this.dragVelocityRel = this.dragVelocityRel * 0.5 + rawVelRel * 0.5;
    this.lastDragProgress = uNew;
    this.lastDragTimeMs = now;

    this.dragProgress = uNew;
    this.time = progressToTime(uNew, this.sim.duration, this.config.walkProfile);
    this.applyState(true);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.getDraggableTarget(), false);
    if (hits.length > 0) {
      this.isDragging = true;
      this.playing = false;
      this.callbacks.onPlayingChange(false);
      this.cameraRig.setEnabled(false);

      const curState = computeRecoilState(this.sim, this.time);
      this.dragProgress = curState.progress;
      this.lastDragProgress = curState.progress;
      this.dragVelocityRel = 0;
      this.lastDragTimeMs = performance.now();

      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
      this.updateDragFromPointer();
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    if (this.isDragging) {
      this.updateDragFromPointer();
      return;
    }

    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.getDraggableTarget(), false);
    const hovering = hits.length > 0;
    if (hovering !== this.isHoveringDraggable) {
      this.isHoveringDraggable = hovering;
      this.stage.renderer.domElement.style.cursor = hovering ? 'grab' : '';
      this.applyState(false);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;
    if (this.isDragging) {
      this.isDragging = false;
      this.dragVelocityRel = 0;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = this.isHoveringDraggable
        ? 'grab'
        : '';
      if (this.stage.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.stage.renderer.domElement.releasePointerCapture(e.pointerId);
      }
      this.applyState(true);
    }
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

  private loop = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing && !this.isDragging) {
      this.time += dt * this.playbackSpeed;
      if (this.time >= this.sim.duration) {
        this.time = this.sim.duration;
        this.playing = false;
        this.callbacks.onPlayingChange(false);
        this.applyState(true);
      } else {
        this.applyState(false);
      }
    } else if (this.isDragging) {
      // Gently decay drag velocity arrow when cursor stops moving while held
      if (nowMs - this.lastDragTimeMs > 80 && Math.abs(this.dragVelocityRel) > 0.01) {
        this.dragVelocityRel *= 0.82;
        this.applyState(false);
      }
    }

    // Gentle rotation on CM beacon diamonds for visual polish
    this.boatCmBeacon.rotation.y += dt * 0.9;
    this.balloonCmBeacon.rotation.y += dt * 0.9;

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.pushProjectedLabels();
  };

  public updateConfig(nextConfig: BoatRecoilConfig): void {
    const modeChanged = nextConfig.mode !== this.config.mode;
    const geomChanged =
      nextConfig.relativeLengthM !== this.config.relativeLengthM ||
      nextConfig.carrierMassKg !== this.config.carrierMassKg;

    this.config = { ...nextConfig };
    this.sim = buildSimulation(this.config);

    if (geomChanged) {
      this.rebuildDynamicGeometry();
    }
    if (modeChanged) {
      this.syncModeVisibility();
      this.time = 0;
      this.playing = false;
      this.callbacks.onPlayingChange(false);
      // Rebuild CameraRig presets for the active mode
      this.cameraRig.dispose();
      this.cameraRig = new CameraRig(
        this.stage.camera,
        this.stage.renderer.domElement,
        this.config.mode === 'boat'
          ? BOAT_CAMERA_PRESETS
          : BALLOON_CAMERA_PRESETS,
        this.currentPreset,
        {
          minDistance: 5.5,
          maxDistance: 28,
          minHorizontalHalfSpan: 6.4,
        }
      );
    }

    this.applyState(true);
  }

  public togglePlay(): void {
    if (this.playing) {
      this.playing = false;
    } else {
      if (this.time >= this.sim.duration - 0.01) {
        this.time = 0;
      }
      this.playing = true;
    }
    this.callbacks.onPlayingChange(this.playing);
    this.applyState(true);
  }

  public seek(t: number): void {
    this.time = Math.max(0, Math.min(this.sim.duration, t));
    this.applyState(true);
  }

  public setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = speed;
  }

  public restart(autoPlay = true): void {
    this.time = 0;
    this.playing = autoPlay;
    this.callbacks.onPlayingChange(this.playing);
    this.applyState(true);
  }

  public setCameraPreset(presetId: BoatCameraPresetId): void {
    this.currentPreset = presetId;
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);

    if (this.boatPlaqueTex) this.boatPlaqueTex.dispose();
    if (this.balloonPlaqueTex) this.balloonPlaqueTex.dispose();
    if (this.boatDeckTex) this.boatDeckTex.dispose();

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
