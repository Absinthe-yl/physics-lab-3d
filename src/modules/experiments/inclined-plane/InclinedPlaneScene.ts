import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { solveInclineAtTime } from './physics';
import {
  createBaseNameplateTexture,
  createBlockFaceTexture,
  createProtractorDialTexture,
  createRailRulerTexture,
} from './textures';
import {
  BLOCK_MAX_POS_M,
  BLOCK_MIN_POS_M,
  INCLINED_PLANE_CAMERA_PRESETS,
  InclinedPlaneCameraPresetId,
  InclinedPlaneConfig,
  InclineInstantState,
  RAIL_LENGTH_M,
  SIMULATION_DURATION_S,
} from './types';

const BASE_W = 7.2;
const BASE_H = 0.34;
const BASE_D = 2.35;
const BASE_FOOT_H = 0.05;
const BASE_TOP_Y = BASE_FOOT_H + BASE_H; // 0.39

const HINGE_X = -2.45;
const HINGE_Y = BASE_TOP_Y + 0.34; // 0.73

const RAIL_TOTAL_LEN = 5.2;
const RAIL_ACTIVE_START = 0.1;
const RAIL_THICK = 0.18;
const RAIL_TOP_Y = RAIL_THICK / 2; // 0.09
const RAIL_DEPTH = 1.32;

const STRUT_BASE_X = 1.15;
const STRUT_BASE_Y = BASE_TOP_Y + 0.06;
const STRUT_RAIL_S = 3.55;

const BLOCK_W = 0.72;
const BLOCK_H = 0.46;
const BLOCK_D = 0.72;

const PROTRACTOR_SIZE = 2.65;
const PROTRACTOR_SECTOR_R = PROTRACTOR_SIZE * 0.6;

export interface InclinedPlaneLabels {
  angleBadge: ProjectedPoint;
  mgBadge: ProjectedPoint;
  gxBadge: ProjectedPoint;
  gyBadge: ProjectedPoint;
  normalBadge: ProjectedPoint;
  frictionBadge: ProjectedPoint;
  wedgeAccelBadge: ProjectedPoint;
}

export interface InclinedPlaneCallbacks {
  onStateChange: (state: InclineInstantState) => void;
  onLabels: (labels: InclinedPlaneLabels) => void;
  onDragTheta: (thetaDeg: number) => void;
  onDragStartPos: (startPosM: number) => void;
  onTogglePlay: () => void;
}

interface SculptedArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
}

function createSculptedArrow(colorHex: number, radius = 0.028): SculptedArrow {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.15,
  });

  const shaftGeo = new THREE.CylinderGeometry(radius, radius, 1, 14);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, material);

  const headGeo = new THREE.ConeGeometry(radius * 2.75, 0.22, 16);
  headGeo.translate(0, 0.11, 0);
  const head = new THREE.Mesh(headGeo, material);

  group.add(shaft, head);
  group.visible = false;

  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const norm = new THREE.Vector3();

  return {
    group,
    shaft,
    head,
    material,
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

      const headLen = Math.min(0.22, length * 0.42);
      const shaftLen = Math.max(0.02, length - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.22, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

interface DashedArrow {
  group: THREE.Group;
  line: THREE.Line;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
}

function createDashedArrow(colorHex: number): DashedArrow {
  const group = new THREE.Group();

  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)];
  const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
  const lineMat = new THREE.LineDashedMaterial({
    color: colorHex,
    dashSize: 0.1,
    gapSize: 0.07,
    transparent: true,
    opacity: 0.92,
  });
  const line = new THREE.Line(lineGeo, lineMat);
  line.computeLineDistances();

  const headMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.32,
    metalness: 0.12,
  });
  const headGeo = new THREE.ConeGeometry(0.062, 0.18, 14);
  headGeo.translate(0, 0.09, 0);
  const head = new THREE.Mesh(headGeo, headMat);

  group.add(line, head);
  group.visible = false;

  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const norm = new THREE.Vector3();

  return {
    group,
    line,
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

      const headLen = Math.min(0.18, length * 0.4);
      const shaftLen = Math.max(0.02, length - headLen);
      const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(1, 0, shaftLen, 0);
      posAttr.needsUpdate = true;
      line.computeLineDistances();

      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.18, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

export class InclinedPlaneScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: InclinedPlaneConfig;
  private callbacks: InclinedPlaneCallbacks;

  private simTime = 0;
  private playing = false;
  private speed = 0.5;
  private lastFrameMs = 0;
  private rafId = 0;
  private lastNotifiedMs = 0;
  private disposed = false;

  // Scene hierarchy
  private trackGroup = new THREE.Group();
  private apparatusGroup = new THREE.Group();
  private carriageBlocksGroup = new THREE.Group();
  private inclineGroup = new THREE.Group();
  private blockGroup = new THREE.Group();

  // Dynamic meshes
  private angleSectorMesh!: THREE.Mesh;
  private critAngleLine!: THREE.Line;
  private strutOuterMesh!: THREE.Mesh;
  private strutInnerMesh!: THREE.Mesh;
  private strutTopPin!: THREE.Mesh;
  private handleKnobMat!: THREE.MeshStandardMaterial;
  private handleHitMesh!: THREE.Mesh;
  private blockHitMesh!: THREE.Mesh;
  private blockFrontMat!: THREE.MeshStandardMaterial;
  private currentMassRendered = -1;

  // Force vectors & decomposition rectangle
  private mgArrow!: SculptedArrow;
  private normalArrow!: SculptedArrow;
  private frictionArrow!: SculptedArrow;
  private gxArrow!: DashedArrow;
  private gyArrow!: DashedArrow;
  private decompLines!: THREE.LineSegments;
  private wedgeAccelArrow!: SculptedArrow;

  // Raycasting & direct 3D drag state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragMode: 'none' | 'angle' | 'block' = 'none';
  private pointerDownInsideCanvas = false;
  private pointerDownClient = { x: 0, y: 0 };
  private didDrag = false;
  private blockDragOffsetM = 0;

  // Reusable scratch vectors
  private _v0 = new THREE.Vector3();
  private _v1 = new THREE.Vector3();
  private _v2 = new THREE.Vector3();
  private _v3 = new THREE.Vector3();
  private _v4 = new THREE.Vector3();
  private _v5 = new THREE.Vector3();
  private _v6 = new THREE.Vector3();
  private _hit = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialConfig: InclinedPlaneConfig,
    callbacks: InclinedPlaneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 34,
      shadowExtent: 10,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      INCLINED_PLANE_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.5,
        maxDistance: 28,
        minHorizontalHalfSpan: 4.6,
      }
    );

    this.buildScene();
    this.bindEvents();

    const initialState = solveInclineAtTime(this.config, 0);
    this.applyStateToScene(initialState);
    this.callbacks.onStateChange(initialState);

    this.lastFrameMs = performance.now();
    this.animate(this.lastFrameMs);
  }

  private buildScene(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.42,
      metalness: 0.68,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: '#d8e0ea',
      roughness: 0.3,
      metalness: 0.72,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.22,
      metalness: 0.88,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a64a',
      roughness: 0.26,
      metalness: 0.84,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.86,
      metalness: 0.05,
    });

    // 1. Horizontal Linear Guide Track (visible in 'accelerating' mode)
    const trackLen = 10.6;
    const rodGeo = new THREE.CylinderGeometry(0.055, 0.055, trackLen, 20);
    rodGeo.rotateZ(Math.PI / 2);
    for (const zOff of [-0.82, 0.82]) {
      const rod = new THREE.Mesh(rodGeo, steelMat);
      rod.position.set(0, 0.15, zOff);
      rod.castShadow = true;
      rod.receiveShadow = true;
      this.trackGroup.add(rod);
    }

    const endBlockGeo = new RoundedBoxGeometry(0.28, 0.32, 2.25, 3, 0.04);
    for (const xEnd of [-trackLen / 2, trackLen / 2]) {
      const endBlock = new THREE.Mesh(endBlockGeo, darkAnodizedMat);
      endBlock.position.set(xEnd, 0.16, 0);
      endBlock.castShadow = true;
      endBlock.receiveShadow = true;
      this.trackGroup.add(endBlock);
    }

    // Track base rails
    const trackBed = new THREE.Mesh(
      new RoundedBoxGeometry(trackLen + 0.3, 0.06, 2.3, 2, 0.02),
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.62,
        metalness: 0.3,
      })
    );
    trackBed.position.set(0, 0.03, 0);
    trackBed.receiveShadow = true;
    this.trackGroup.add(trackBed);
    this.trackGroup.visible = this.config.mode === 'accelerating';
    this.stage.scene.add(this.trackGroup);

    // 2. Main Apparatus Group
    this.stage.scene.add(this.apparatusGroup);

    // Linear bearing pillow-blocks (visible in 'accelerating' mode)
    const bearingGeo = new RoundedBoxGeometry(0.62, 0.22, 0.36, 3, 0.04);
    for (const bx of [-2.4, 2.4]) {
      for (const bz of [-0.82, 0.82]) {
        const bearing = new THREE.Mesh(bearingGeo, brassMat);
        bearing.position.set(bx, -0.06, bz);
        bearing.castShadow = true;
        this.carriageBlocksGroup.add(bearing);
      }
    }
    this.apparatusGroup.add(this.carriageBlocksGroup);

    // Heavy anodized base
    const baseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(BASE_W, BASE_H, BASE_D, 4, 0.05),
      darkAnodizedMat
    );
    baseMesh.position.set(0, BASE_FOOT_H + BASE_H / 2, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.apparatusGroup.add(baseMesh);

    // 4 Brass leveling feet
    const footGeo = new THREE.CylinderGeometry(0.14, 0.17, BASE_FOOT_H, 20);
    for (const fx of [-BASE_W / 2 + 0.45, BASE_W / 2 - 0.45]) {
      for (const fz of [-BASE_D / 2 + 0.32, BASE_D / 2 - 0.32]) {
        const foot = new THREE.Mesh(footGeo, brassMat);
        foot.position.set(fx, BASE_FOOT_H / 2, fz);
        this.apparatusGroup.add(foot);
      }
    }

    // Engraved 1:1 Front Nameplate (ONLY model title)
    const plateW = 2.6;
    const plateH = 0.22;
    const nameplateTex = createBaseNameplateTexture(plateW, plateH, maxAniso);
    const nameplateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: nameplateTex,
        roughness: 0.38,
        metalness: 0.25,
      })
    );
    nameplateMesh.position.set(0, BASE_FOOT_H + BASE_H / 2, BASE_D / 2 + 0.005);
    this.apparatusGroup.add(nameplateMesh);

    // Hinge Pedestal at bottom-left
    const cheekGeo = new RoundedBoxGeometry(0.46, 0.48, 0.14, 3, 0.04);
    for (const cz of [-RAIL_DEPTH / 2 - 0.1, RAIL_DEPTH / 2 + 0.1]) {
      const cheek = new THREE.Mesh(cheekGeo, darkAnodizedMat);
      cheek.position.set(HINGE_X, BASE_TOP_Y + 0.22, cz);
      cheek.castShadow = true;
      cheek.receiveShadow = true;
      this.apparatusGroup.add(cheek);
    }

    const hingeShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, RAIL_DEPTH + 0.42, 24),
      steelMat
    );
    hingeShaft.rotation.x = Math.PI / 2;
    hingeShaft.position.set(HINGE_X, HINGE_Y, 0);
    hingeShaft.castShadow = true;
    this.apparatusGroup.add(hingeShaft);

    for (const cz of [-RAIL_DEPTH / 2 - 0.22, RAIL_DEPTH / 2 + 0.22]) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.05, 20),
        brassMat
      );
      cap.rotation.x = Math.PI / 2;
      cap.position.set(HINGE_X, HINGE_Y, cz);
      this.apparatusGroup.add(cap);
    }

    // 2K Protractor Dial aligned precisely with (HINGE_X, HINGE_Y)
    const protractorTex = createProtractorDialTexture(maxAniso);
    const protractorPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(PROTRACTOR_SIZE, PROTRACTOR_SIZE),
      new THREE.MeshBasicMaterial({
        map: protractorTex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    protractorPlane.position.set(
      HINGE_X + 0.38 * PROTRACTOR_SIZE,
      HINGE_Y + 0.38 * PROTRACTOR_SIZE,
      -RAIL_DEPTH / 2 - 0.19
    );
    this.apparatusGroup.add(protractorPlane);

    // Dynamic translucent blue angle sector on the protractor
    const sectorMat = new THREE.MeshBasicMaterial({
      color: '#3b82f6',
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.angleSectorMesh = new THREE.Mesh(
      new THREE.CircleGeometry(PROTRACTOR_SECTOR_R, 32, 0, Math.PI / 6),
      sectorMat
    );
    this.angleSectorMesh.position.set(HINGE_X, HINGE_Y, -RAIL_DEPTH / 2 - 0.18);
    this.apparatusGroup.add(this.angleSectorMesh);

    // Critical angle red dashed indicator on protractor (θ临 = arctan(μ))
    const critGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(PROTRACTOR_SIZE * 0.81, 0, 0),
    ]);
    const critMat = new THREE.LineDashedMaterial({
      color: '#e11d48',
      dashSize: 0.12,
      gapSize: 0.07,
    });
    this.critAngleLine = new THREE.Line(critGeo, critMat);
    this.critAngleLine.computeLineDistances();
    this.critAngleLine.position.set(HINGE_X, HINGE_Y, -RAIL_DEPTH / 2 - 0.17);
    this.apparatusGroup.add(this.critAngleLine);

    // Base Clevis for Telescoping Support Strut
    const strutClevis = new THREE.Mesh(
      new RoundedBoxGeometry(0.42, 0.24, 0.44, 3, 0.04),
      darkAnodizedMat
    );
    strutClevis.position.set(STRUT_BASE_X, BASE_TOP_Y + 0.08, 0);
    strutClevis.castShadow = true;
    this.apparatusGroup.add(strutClevis);

    const outerStrutGeo = new THREE.CylinderGeometry(0.085, 0.095, 1, 20);
    outerStrutGeo.translate(0, 0.5, 0);
    this.strutOuterMesh = new THREE.Mesh(outerStrutGeo, darkAnodizedMat);
    this.strutOuterMesh.castShadow = true;
    this.apparatusGroup.add(this.strutOuterMesh);

    const innerStrutGeo = new THREE.CylinderGeometry(0.048, 0.048, 1, 20);
    innerStrutGeo.translate(0, 0.5, 0);
    this.strutInnerMesh = new THREE.Mesh(innerStrutGeo, brassMat);
    this.strutInnerMesh.castShadow = true;
    this.apparatusGroup.add(this.strutInnerMesh);

    this.strutTopPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.42, 18),
      brassMat
    );
    this.strutTopPin.rotation.x = Math.PI / 2;
    this.apparatusGroup.add(this.strutTopPin);

    // 3. Hinged Inclined Rail Group
    this.inclineGroup.position.set(HINGE_X, HINGE_Y, 0);
    this.apparatusGroup.add(this.inclineGroup);

    const railBeam = new THREE.Mesh(
      new RoundedBoxGeometry(RAIL_TOTAL_LEN, RAIL_THICK, RAIL_DEPTH, 3, 0.025),
      aluminumMat
    );
    railBeam.position.set(RAIL_TOTAL_LEN / 2, 0, 0);
    railBeam.castShadow = true;
    railBeam.receiveShadow = true;
    this.inclineGroup.add(railBeam);

    // Subtle friction surface mat on top of rail
    const railTopMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.72,
      metalness: 0.12,
    });
    const railSurface = new THREE.Mesh(
      new THREE.BoxGeometry(RAIL_LENGTH_M, 0.008, RAIL_DEPTH - 0.14),
      railTopMat
    );
    railSurface.position.set(RAIL_ACTIVE_START + RAIL_LENGTH_M / 2, RAIL_TOP_Y + 0.001, 0);
    railSurface.receiveShadow = true;
    this.inclineGroup.add(railSurface);

    // 4K Precision Centimeter Ruler on the front face of the rail
    const rulerH = 0.155;
    const rulerTex = createRailRulerTexture(RAIL_LENGTH_M, rulerH, RAIL_LENGTH_M, maxAniso);
    const rulerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(RAIL_LENGTH_M, rulerH),
      new THREE.MeshStandardMaterial({
        map: rulerTex,
        roughness: 0.42,
        metalness: 0.1,
      })
    );
    rulerMesh.position.set(
      RAIL_ACTIVE_START + RAIL_LENGTH_M / 2,
      0,
      RAIL_DEPTH / 2 + 0.004
    );
    this.inclineGroup.add(rulerMesh);

    // Bottom & Top rubber bumper stops
    const stopGeo = new RoundedBoxGeometry(0.11, 0.22, RAIL_DEPTH - 0.16, 3, 0.025);
    const botStop = new THREE.Mesh(stopGeo, rubberMat);
    botStop.position.set(0.06, RAIL_TOP_Y + 0.09, 0);
    botStop.castShadow = true;
    this.inclineGroup.add(botStop);

    const topStop = new THREE.Mesh(stopGeo, rubberMat);
    topStop.position.set(RAIL_TOTAL_LEN - 0.06, RAIL_TOP_Y + 0.09, 0);
    topStop.castShadow = true;
    this.inclineGroup.add(topStop);

    // Direct-Drag Elevation Handle (knurled brass knob at upper-right end of rail)
    const handleStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.34, 16),
      steelMat
    );
    handleStem.rotation.x = Math.PI / 2;
    handleStem.position.set(RAIL_TOTAL_LEN - 0.22, 0, RAIL_DEPTH / 2 + 0.15);
    this.inclineGroup.add(handleStem);

    this.handleKnobMat = new THREE.MeshStandardMaterial({
      color: '#d99b26',
      roughness: 0.26,
      metalness: 0.78,
      emissive: '#000000',
    });
    const handleKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.14, 24),
      this.handleKnobMat
    );
    handleKnob.rotation.x = Math.PI / 2;
    handleKnob.position.set(RAIL_TOTAL_LEN - 0.22, 0, RAIL_DEPTH / 2 + 0.34);
    handleKnob.castShadow = true;
    this.inclineGroup.add(handleKnob);

    // Generous invisible hit sphere for effortless 3D handle grabbing
    this.handleHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.handleHitMesh.position.set(RAIL_TOTAL_LEN - 0.22, 0, RAIL_DEPTH / 2 + 0.28);
    this.inclineGroup.add(this.handleHitMesh);

    // 4. Machined Block
    const blockBodyMat = new THREE.MeshStandardMaterial({
      color: '#be123c',
      roughness: 0.32,
      metalness: 0.24,
    });
    const blockBody = new THREE.Mesh(
      new RoundedBoxGeometry(BLOCK_W, BLOCK_H, BLOCK_D, 4, 0.045),
      blockBodyMat
    );
    blockBody.castShadow = true;
    blockBody.receiveShadow = true;
    this.blockGroup.add(blockBody);

    // Metallic top trim plate
    const blockTopPlate = new THREE.Mesh(
      new RoundedBoxGeometry(BLOCK_W - 0.1, 0.026, BLOCK_D - 0.1, 2, 0.01),
      aluminumMat
    );
    blockTopPlate.position.set(0, BLOCK_H / 2 + 0.008, 0);
    this.blockGroup.add(blockTopPlate);

    // 1:1 Front face mass label
    this.blockFrontMat = new THREE.MeshStandardMaterial({
      roughness: 0.36,
      metalness: 0.18,
    });
    const blockFaceMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(BLOCK_W - 0.08, BLOCK_H - 0.08),
      this.blockFrontMat
    );
    blockFaceMesh.position.set(0, 0, BLOCK_D / 2 + 0.005);
    this.blockGroup.add(blockFaceMesh);
    this.refreshBlockMassTexture(this.config.massKg);

    // Generous hit box for dragging the block along the rail
    this.blockHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BLOCK_W + 0.28, BLOCK_H + 0.28, BLOCK_D + 0.28),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.blockGroup.add(this.blockHitMesh);
    this.apparatusGroup.add(this.blockGroup);

    // 5. 3D Force Decomposition Vectors (attached to apparatusGroup so they move with wedge)
    this.mgArrow = createSculptedArrow(0x334155, 0.028);
    this.normalArrow = createSculptedArrow(0x2563eb, 0.028);
    this.frictionArrow = createSculptedArrow(0xe11d48, 0.026);
    this.gxArrow = createDashedArrow(0xd97706);
    this.gyArrow = createDashedArrow(0x64748b);
    this.wedgeAccelArrow = createSculptedArrow(0x0891b2, 0.036);

    const decompGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const decompMat = new THREE.LineDashedMaterial({
      color: '#94a3b8',
      dashSize: 0.08,
      gapSize: 0.06,
      transparent: true,
      opacity: 0.72,
    });
    this.decompLines = new THREE.LineSegments(decompGeo, decompMat);
    this.decompLines.visible = false;

    this.apparatusGroup.add(
      this.mgArrow.group,
      this.normalArrow.group,
      this.frictionArrow.group,
      this.gxArrow.group,
      this.gyArrow.group,
      this.decompLines,
      this.wedgeAccelArrow.group
    );
  }

  private refreshBlockMassTexture(massKg: number): void {
    if (Math.abs(massKg - this.currentMassRendered) < 1e-4) return;
    this.currentMassRendered = massKg;
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const oldMap = this.blockFrontMat.map;
    this.blockFrontMat.map = createBlockFaceTexture(
      BLOCK_W - 0.08,
      BLOCK_H - 0.08,
      massKg,
      maxAniso
    );
    this.blockFrontMat.needsUpdate = true;
    oldMap?.dispose();
  }

  private updateStrutGeometry(thetaRad: number): void {
    const cosT = Math.cos(thetaRad);
    const sinT = Math.sin(thetaRad);

    // Top pin sits just under the rail at distance STRUT_RAIL_S from hinge
    const underOffset = -RAIL_THICK / 2 - 0.05;
    const topX = HINGE_X + STRUT_RAIL_S * cosT - underOffset * sinT;
    const topY = HINGE_Y + STRUT_RAIL_S * sinT + underOffset * cosT;

    const basePos = this._v0.set(STRUT_BASE_X, STRUT_BASE_Y, 0);
    const topPos = this._v1.set(topX, topY, 0);
    const dir = this._v2.subVectors(topPos, basePos);
    const dist = Math.max(0.25, dir.length());
    dir.normalize();

    const up = this._v3.set(0, 1, 0);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, dir);

    const outerLen = Math.min(dist * 0.58, 1.85);
    this.strutOuterMesh.position.copy(basePos);
    this.strutOuterMesh.quaternion.copy(quat);
    this.strutOuterMesh.scale.set(1, outerLen, 1);

    this.strutInnerMesh.position.copy(basePos);
    this.strutInnerMesh.quaternion.copy(quat);
    this.strutInnerMesh.scale.set(1, dist, 1);

    this.strutTopPin.position.copy(topPos);
  }

  private applyStateToScene(state: InclineInstantState): void {
    const thetaRad = (this.config.thetaDeg * Math.PI) / 180;
    const cosT = Math.cos(thetaRad);
    const sinT = Math.sin(thetaRad);

    // Track & carriage visibility
    const isAccel = this.config.mode === 'accelerating';
    this.trackGroup.visible = isAccel;
    this.carriageBlocksGroup.visible = isAccel;
    this.apparatusGroup.position.set(
      state.wedgeVisualOffsetX,
      isAccel ? 0.21 : 0,
      0
    );

    // Rail angle & telescoping strut
    this.inclineGroup.rotation.z = thetaRad;
    this.updateStrutGeometry(thetaRad);

    // Dynamic protractor angle sector
    const oldSectorGeo = this.angleSectorMesh.geometry;
    this.angleSectorMesh.geometry = new THREE.CircleGeometry(
      PROTRACTOR_SECTOR_R,
      32,
      0,
      Math.max(0.02, thetaRad)
    );
    oldSectorGeo.dispose();

    // Critical angle red dashed line in 'fixed' mode (when μ > 0.01)
    if (this.config.mode === 'fixed' && this.config.mu > 0.01) {
      const critRad = Math.min((64 * Math.PI) / 180, Math.atan(this.config.mu));
      this.critAngleLine.visible = true;
      this.critAngleLine.rotation.z = critRad;
    } else {
      this.critAngleLine.visible = false;
    }

    // Block mass texture & exact contact position
    this.refreshBlockMassTexture(this.config.massKg);
    const sWorld = RAIL_ACTIVE_START + state.posAlongM;
    const nWorld = RAIL_TOP_Y + BLOCK_H / 2 + state.normalSepM;
    const bx = HINGE_X + sWorld * cosT - nWorld * sinT;
    const by = HINGE_Y + sWorld * sinT + nWorld * cosT;
    this.blockGroup.position.set(bx, by, 0);
    this.blockGroup.rotation.z = thetaRad;

    // 3D Force Vectors
    const showF = this.config.showForces;
    const forceScale = 1.45 / Math.max(state.weightN, 1); // Normalize mg arrow to 1.45 world units
    const zFront = 0.04;
    const origin = this._v0.set(bx, by, zFront);

    const dirDown = this._v1.set(0, -1, 0);
    const dirGx = this._v2.set(-cosT, -sinT, 0);
    const dirGy = this._v3.set(sinT, -cosT, 0);
    const dirN = this._v4.set(-sinT, cosT, 0);
    const dirF = this._v5.set(
      state.frictionSignedN >= 0 ? cosT : -cosT,
      state.frictionSignedN >= 0 ? sinT : -sinT,
      0
    );

    const mgLen = showF ? state.weightN * forceScale : 0;
    const gxLen = showF ? state.gxN * forceScale : 0;
    const gyLen = showF ? state.gyN * forceScale : 0;
    const nLen = showF ? Math.min(2.6, state.normalN * forceScale) : 0;
    const fLen = showF ? Math.min(2.2, state.frictionMagN * forceScale) : 0;

    this.mgArrow.setVector(origin, dirDown, mgLen);
    this.gxArrow.setVector(origin, dirGx, gxLen);
    this.gyArrow.setVector(origin, dirGy, gyLen);
    this.normalArrow.setVector(origin, dirN, nLen);

    // Place friction vector at bottom contact face of block
    const fOrigin = this._v6.set(
      bx + (BLOCK_H / 2 - 0.03) * sinT,
      by - (BLOCK_H / 2 - 0.03) * cosT,
      zFront + 0.02
    );
    this.frictionArrow.setVector(fOrigin, dirF, fLen);

    // Dashed parallelogram decomposition lines connecting tips of Gx and Gy to tip of mg
    if (showF && gxLen > 0.1 && gyLen > 0.1) {
      const tipMgX = origin.x;
      const tipMgY = origin.y - mgLen;
      const tipGxX = origin.x + dirGx.x * gxLen;
      const tipGxY = origin.y + dirGx.y * gxLen;
      const tipGyX = origin.x + dirGy.x * gyLen;
      const tipGyY = origin.y + dirGy.y * gyLen;

      const posAttr = this.decompLines.geometry.getAttribute(
        'position'
      ) as THREE.BufferAttribute;
      posAttr.setXYZ(0, tipGxX, tipGxY, zFront);
      posAttr.setXYZ(1, tipMgX, tipMgY, zFront);
      posAttr.setXYZ(2, tipGyX, tipGyY, zFront);
      posAttr.setXYZ(3, tipMgX, tipMgY, zFront);
      posAttr.needsUpdate = true;
      this.decompLines.computeLineDistances();
      this.decompLines.visible = true;
    } else {
      this.decompLines.visible = false;
    }

    // Wedge acceleration arrow in 'accelerating' mode
    const showWedgeA = isAccel && Math.abs(this.config.aWedge) > 0.05;
    if (showWedgeA) {
      const sign = this.config.aWedge >= 0 ? 1 : -1;
      const aLen = Math.min(2.0, 0.45 + Math.abs(this.config.aWedge) * 0.08);
      const aOrigin = this._v6.set(sign * (BASE_W / 2 + 0.15), BASE_FOOT_H + BASE_H / 2, 0.35);
      const aDir = this._v1.set(sign, 0, 0);
      this.wedgeAccelArrow.setVector(aOrigin, aDir, aLen);
    } else {
      this.wedgeAccelArrow.setVisible(false);
    }

    this.emitProjectedLabels(state, bx, by, thetaRad, mgLen, gxLen, gyLen, nLen, fLen, showWedgeA);
  }

  private emitProjectedLabels(
    state: InclineInstantState,
    bx: number,
    by: number,
    thetaRad: number,
    mgLen: number,
    gxLen: number,
    gyLen: number,
    nLen: number,
    fLen: number,
    showWedgeA: boolean
  ): void {
    const cam = this.stage.camera;
    const dom = this.container;
    const ax = this.apparatusGroup.position.x;
    const ay = this.apparatusGroup.position.y;
    const cosT = Math.cos(thetaRad);
    const sinT = Math.sin(thetaRad);

    const hidden: ProjectedPoint = { x: 0, y: 0, visible: false };

    // Angle badge near protractor arc bisector
    const halfTheta = thetaRad * 0.5;
    const anglePt = projectWorldToScreen(
      this._v0.set(
        ax + HINGE_X + Math.cos(halfTheta) * 1.15,
        ay + HINGE_Y + Math.sin(halfTheta) * 1.15,
        0.1
      ),
      cam,
      dom
    );

    const mgBadge =
      mgLen > 0.12
        ? projectWorldToScreen(
            this._v0.set(ax + bx, ay + by - mgLen - 0.24, 0.12),
            cam,
            dom
          )
        : hidden;

    const gxBadge =
      gxLen > 0.2
        ? projectWorldToScreen(
            this._v0.set(
              ax + bx - cosT * (gxLen + 0.26),
              ay + by - sinT * (gxLen + 0.26),
              0.12
            ),
            cam,
            dom
          )
        : hidden;

    const gyBadge =
      gyLen > 0.2
        ? projectWorldToScreen(
            this._v0.set(
              ax + bx + sinT * (gyLen + 0.26),
              ay + by - cosT * (gyLen + 0.26),
              0.12
            ),
            cam,
            dom
          )
        : hidden;

    const normalBadge =
      nLen > 0.14
        ? projectWorldToScreen(
            this._v0.set(
              ax + bx - sinT * (nLen + 0.26),
              ay + by + cosT * (nLen + 0.26),
              0.12
            ),
            cam,
            dom
          )
        : hidden;

    const fSign = state.frictionSignedN >= 0 ? 1 : -1;
    const frictionBadge =
      fLen > 0.14
        ? projectWorldToScreen(
            this._v0.set(
              ax + bx + fSign * cosT * (fLen + 0.28) + sinT * 0.14,
              ay + by + fSign * sinT * (fLen + 0.28) - cosT * 0.14,
              0.12
            ),
            cam,
            dom
          )
        : hidden;

    const wedgeAccelBadge = showWedgeA
      ? projectWorldToScreen(
          this._v0.set(
            ax + (this.config.aWedge >= 0 ? 1 : -1) * (BASE_W / 2 + 1.25),
            ay + BASE_FOOT_H + BASE_H + 0.28,
            0.35
          ),
          cam,
          dom
        )
      : hidden;

    this.callbacks.onLabels({
      angleBadge: anglePt,
      mgBadge,
      gxBadge,
      gyBadge,
      normalBadge,
      frictionBadge,
      wedgeAccelBadge,
    });
  }

  private updateRayFromEvent(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInsideCanvas = true;
    this.pointerDownClient = { x: e.clientX, y: e.clientY };
    this.didDrag = false;

    this.updateRayFromEvent(e);

    // Priority 1: Elevation handle to drag incline angle θ
    if (this.raycaster.intersectObject(this.handleHitMesh, false).length > 0) {
      this.dragMode = 'angle';
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.handleKnobMat.emissive.setHex(0x3a2500);
      return;
    }

    // Priority 2: Machined block to drag start position along incline
    if (this.raycaster.intersectObject(this.blockHitMesh, false).length > 0) {
      this.dragMode = 'block';
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';

      if (this.raycaster.ray.intersectPlane(this.dragPlane, this._hit)) {
        const thetaRad = (this.config.thetaDeg * Math.PI) / 180;
        const ax = this.apparatusGroup.position.x;
        const ay = this.apparatusGroup.position.y;
        const dx = this._hit.x - (ax + HINGE_X);
        const dy = this._hit.y - (ay + HINGE_Y);
        const projM = dx * Math.cos(thetaRad) + dy * Math.sin(thetaRad) - RAIL_ACTIVE_START;
        this.blockDragOffsetM = this.config.startPosM - projM;
      } else {
        this.blockDragOffsetM = 0;
      }
      return;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updateRayFromEvent(e);

    if (this.dragMode !== 'none') {
      const distPx = Math.hypot(
        e.clientX - this.pointerDownClient.x,
        e.clientY - this.pointerDownClient.y
      );
      if (distPx > 5) this.didDrag = true;

      if (!this.raycaster.ray.intersectPlane(this.dragPlane, this._hit)) return;
      const ax = this.apparatusGroup.position.x;
      const ay = this.apparatusGroup.position.y;

      if (this.dragMode === 'angle') {
        const dx = Math.max(0.25, this._hit.x - (ax + HINGE_X));
        const dy = this._hit.y - (ay + HINGE_Y);
        const rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
        const clampedDeg = Math.round(Math.max(5, Math.min(60, rawDeg)) * 2) / 2;
        if (Math.abs(clampedDeg - this.config.thetaDeg) >= 0.25) {
          this.config = { ...this.config, thetaDeg: clampedDeg };
          this.simTime = 0;
          const st = solveInclineAtTime(this.config, 0);
          this.applyStateToScene(st);
          this.callbacks.onDragTheta(clampedDeg);
          this.callbacks.onStateChange(st);
        }
      } else if (this.dragMode === 'block' && this.didDrag) {
        const thetaRad = (this.config.thetaDeg * Math.PI) / 180;
        const dx = this._hit.x - (ax + HINGE_X);
        const dy = this._hit.y - (ay + HINGE_Y);
        const projM =
          dx * Math.cos(thetaRad) + dy * Math.sin(thetaRad) - RAIL_ACTIVE_START;
        const nextPos = Math.round(
          Math.max(BLOCK_MIN_POS_M, Math.min(BLOCK_MAX_POS_M, projM + this.blockDragOffsetM)) * 20
        ) / 20;

        if (Math.abs(nextPos - this.config.startPosM) >= 0.02) {
          this.config = { ...this.config, startPosM: nextPos };
          this.simTime = 0;
          const st = solveInclineAtTime(this.config, 0);
          this.applyStateToScene(st);
          this.callbacks.onDragStartPos(nextPos);
          this.callbacks.onStateChange(st);
        }
      }
      return;
    }

    // Hover affordance
    const hitHandle =
      this.raycaster.intersectObject(this.handleHitMesh, false).length > 0;
    const hitBlock =
      !hitHandle &&
      this.raycaster.intersectObject(this.blockHitMesh, false).length > 0;

    this.handleKnobMat.emissive.setHex(hitHandle ? 0x2a1b00 : 0x000000);
    this.stage.renderer.domElement.style.cursor =
      hitHandle || hitBlock ? 'grab' : 'default';
  };

  private handlePointerUp = (): void => {
    if (!this.pointerDownInsideCanvas) return;
    this.pointerDownInsideCanvas = false;

    const wasBlockClick = this.dragMode === 'block' && !this.didDrag;
    this.dragMode = 'none';
    this.cameraRig.setEnabled(true);
    this.handleKnobMat.emissive.setHex(0x000000);
    this.stage.renderer.domElement.style.cursor = 'default';

    if (wasBlockClick) {
      this.callbacks.onTogglePlay();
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

  public updateConfig(next: InclinedPlaneConfig): void {
    this.config = { ...next };
    const st = solveInclineAtTime(this.config, this.simTime);
    this.applyStateToScene(st);
    this.callbacks.onStateChange(st);
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public seek(t: number): void {
    this.simTime = Math.max(0, Math.min(t, SIMULATION_DURATION_S));
    const st = solveInclineAtTime(this.config, this.simTime);
    this.applyStateToScene(st);
    this.callbacks.onStateChange(st);
  }

  public setCameraPreset(presetId: InclinedPlaneCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private animate = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing && this.dragMode === 'none') {
      this.simTime = Math.min(SIMULATION_DURATION_S, this.simTime + dt * this.speed);
      if (this.simTime >= SIMULATION_DURATION_S - 1e-4) {
        this.playing = false;
      }
    }

    this.cameraRig.update(dt);

    const st = solveInclineAtTime(this.config, this.simTime);
    this.applyStateToScene(st);

    if (this.playing || nowMs - this.lastNotifiedMs > 80) {
      if (this.playing) {
        this.callbacks.onStateChange(st);
        this.lastNotifiedMs = nowMs;
      }
    }

    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
