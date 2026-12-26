import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { computeConveyorSummary, sampleConveyorState } from './physics';
import {
  createBaseNameplateTexture,
  createBlockFaceTexture,
  createConveyorBeltTexture,
  createRollerCapTexture,
  createScratchMarkTexture,
  createSideRulerTexture,
} from './textures';
import {
  CONVEYOR_BELT_LENGTH_M,
  ConveyorSimulationState,
  ConveyorSummary,
  INCLINED_CONVEYOR_CAMERA_PRESETS,
  InclinedConveyorCameraPresetId,
  InclinedConveyorConfig,
} from './types';

const BELT_LEN = CONVEYOR_BELT_LENGTH_M; // 1 m = 1 world unit
const BELT_WIDTH = 1.38;
const ROLLER_RADIUS = 0.36;
const BELT_THICK = 0.024;
const BELT_REPEAT_X = 4.5; // 1 texture repeat = 2.0 m
const BASE_TOP_Y = 0.34;
const PIVOT_Y = 1.24;

const BLOCK_W = 0.68;
const BLOCK_H = 0.48;
const BLOCK_D = 0.68;

export interface InclinedConveyorLabels {
  blockBadge: ProjectedPoint;
  beltBadge: ProjectedPoint;
  scratchBadge: ProjectedPoint;
  angleBadge: ProjectedPoint;
  mgBadge: ProjectedPoint;
  normalBadge: ProjectedPoint;
  frictionBadge: ProjectedPoint;
}

export interface InclinedConveyorCallbacks {
  onStateChange: (state: ConveyorSimulationState, summary: ConveyorSummary) => void;
  onLabels: (labels: InclinedConveyorLabels) => void;
  onTogglePlay: () => void;
}

interface SculptedArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setColor: (hex: number) => void;
  setVisible: (v: boolean) => void;
}

function createSculptedArrow(colorHex: number): SculptedArrow {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.16,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 16);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, material);

  const headGeo = new THREE.ConeGeometry(0.088, 0.24, 18);
  headGeo.translate(0, 0.12, 0);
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

      const headLen = Math.min(0.24, length * 0.42);
      const shaftLen = Math.max(0.02, length - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.24, 1);
    },
    setColor(hex) {
      material.color.setHex(hex);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

export class InclinedConveyorScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: InclinedConveyorConfig;
  private summary: ConveyorSummary;
  private callbacks: InclinedConveyorCallbacks;

  private currentTime = 0;
  private playing = false;
  private speed = 0.5;
  private disposed = false;
  private rafId = 0;
  private lastFrameMs = 0;

  // Dynamic apparatus groups
  private conveyorGroup = new THREE.Group();
  private lowerRollerGroup = new THREE.Group();
  private upperRollerGroup = new THREE.Group();
  private leftSupportsGroup = new THREE.Group();
  private rightSupportsGroup = new THREE.Group();
  private rightPistons: THREE.Mesh[] = [];
  private rightBearingGroup = new THREE.Group();
  private angleArcGroup = new THREE.Group();
  private angleSectorMesh: THREE.Mesh | null = null;
  private angleRimLine: THREE.Line | null = null;

  // Belt & scratch textures/meshes
  private beltTopTex!: THREE.CanvasTexture;
  private beltBottomTex!: THREE.CanvasTexture;
  private scratchTex!: THREE.CanvasTexture;
  private scratchMesh!: THREE.Mesh;
  private heatGlowMesh!: THREE.Mesh;

  // Block
  private blockGroup = new THREE.Group();
  private blockHitMesh!: THREE.Mesh;
  private blockFaceMat!: THREE.MeshStandardMaterial;
  private blockFaceTex!: THREE.CanvasTexture;
  private lastMassKg: number;

  // Force vectors
  private mgArrow!: SculptedArrow;
  private normalArrow!: SculptedArrow;
  private frictionArrow!: SculptedArrow;

  // Raycast & pointer click guard
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownOnCanvas = false;
  private pointerDownPos = { x: 0, y: 0 };

  // Reusable world vectors
  private tmpVec = new THREE.Vector3();
  private blockWorldPos = new THREE.Vector3();
  private beltBadgePos = new THREE.Vector3();
  private scratchBadgePos = new THREE.Vector3();
  private angleBadgePos = new THREE.Vector3();
  private mgLabelPos = new THREE.Vector3();
  private normalLabelPos = new THREE.Vector3();
  private frictionLabelPos = new THREE.Vector3();
  private dirVec = new THREE.Vector3();
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: InclinedConveyorConfig,
    callbacks: InclinedConveyorCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.lastMassKg = initialConfig.massKg;
    this.summary = computeConveyorSummary(this.config);
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 11,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      INCLINED_CONVEYOR_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.0,
        maxDistance: 28,
        minHorizontalHalfSpan: 5.5,
      }
    );

    this.buildBaseplate();
    this.buildSupports();
    this.buildConveyorAssembly();
    this.buildForceVectors();

    this.applyGeometryForAngle();
    this.applySimulationFrame(0, true);

    this.bindPointerEvents();

    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.lastFrameMs = performance.now();
    this.animate(this.lastFrameMs);
  }

  private getMaxAnisotropy(): number {
    return this.stage.renderer.capabilities.getMaxAnisotropy();
  }

  private buildBaseplate(): void {
    const baseW = 10.6;
    const baseH = BASE_TOP_Y;
    const baseD = 2.75;

    const baseMat = new THREE.MeshStandardMaterial({
      color: '#e5e7eb',
      roughness: 0.52,
      metalness: 0.12,
    });
    const baseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(baseW, baseH, baseD, 3, 0.04),
      baseMat
    );
    baseMesh.position.set(0, baseH / 2, 0);
    baseMesh.receiveShadow = true;
    baseMesh.castShadow = true;
    this.stage.scene.add(baseMesh);

    // Subtle dark rubber anti-vibration pads
    const footMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.85,
      metalness: 0.05,
    });
    const footGeo = new THREE.BoxGeometry(0.55, 0.04, 0.45);
    for (const sx of [-4.6, 4.6]) {
      for (const sz of [-1.05, 1.05]) {
        const foot = new THREE.Mesh(footGeo, footMat);
        foot.position.set(sx, 0.02, sz);
        this.stage.scene.add(foot);
      }
    }

    // Dedicated 1:1 engraved nameplate on front face: ONLY "倾斜传送带实验台"
    const plateW = 3.1;
    const plateH = 0.24;
    const plateTex = createBaseNameplateTexture(
      plateW,
      plateH,
      this.getMaxAnisotropy()
    );
    const plateMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.36,
      metalness: 0.22,
    });
    const plateBodyMat = new THREE.MeshStandardMaterial({
      color: '#1f2631',
      roughness: 0.4,
      metalness: 0.3,
    });
    const plateMesh = new THREE.Mesh(
      new THREE.BoxGeometry(plateW, plateH, 0.03),
      [
        plateBodyMat,
        plateBodyMat,
        plateBodyMat,
        plateBodyMat,
        plateMat, // +Z front
        plateBodyMat,
      ]
    );
    plateMesh.position.set(0, baseH / 2, baseD / 2 + 0.015);
    this.stage.scene.add(plateMesh);
  }

  private buildSupports(): void {
    const steelDark = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.38,
      metalness: 0.62,
    });
    const steelLight = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.78,
    });
    const flangeMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.45,
      metalness: 0.55,
    });

    // Lower pivot twin support columns (fixed height PIVOT_Y - BASE_TOP_Y)
    const leftColH = PIVOT_Y - BASE_TOP_Y;
    const leftColGeo = new THREE.BoxGeometry(0.24, leftColH, 0.14);
    const footGeo = new THREE.BoxGeometry(0.56, 0.06, 0.34);
    const bearingGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.16, 24);
    bearingGeo.rotateX(Math.PI / 2);

    for (const sz of [-0.78, 0.78]) {
      const col = new THREE.Mesh(leftColGeo, steelDark);
      col.position.set(0, BASE_TOP_Y + leftColH / 2, sz);
      col.castShadow = true;
      col.receiveShadow = true;
      this.leftSupportsGroup.add(col);

      const foot = new THREE.Mesh(footGeo, flangeMat);
      foot.position.set(0, BASE_TOP_Y + 0.03, sz);
      this.leftSupportsGroup.add(foot);

      const bearing = new THREE.Mesh(bearingGeo, steelLight);
      bearing.position.set(0, PIVOT_Y, sz);
      this.leftSupportsGroup.add(bearing);
    }

    // Crossbar connecting lower legs
    const crossbar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.56, 16).rotateX(Math.PI / 2),
      steelDark
    );
    crossbar.position.set(0, BASE_TOP_Y + 0.36, 0);
    this.leftSupportsGroup.add(crossbar);
    this.stage.scene.add(this.leftSupportsGroup);

    // Right telescopic twin support columns (dynamic height with angle θ)
    const sleeveH = 1.65;
    const sleeveGeo = new THREE.CylinderGeometry(0.11, 0.12, sleeveH, 20);
    const pistonGeo = new THREE.CylinderGeometry(0.068, 0.068, 1, 20);
    pistonGeo.translate(0, 0.5, 0);

    for (const sz of [-0.78, 0.78]) {
      const foot = new THREE.Mesh(footGeo, flangeMat);
      foot.position.set(0, BASE_TOP_Y + 0.03, sz);
      this.rightSupportsGroup.add(foot);

      const sleeve = new THREE.Mesh(sleeveGeo, steelDark);
      sleeve.position.set(0, BASE_TOP_Y + sleeveH / 2, sz);
      sleeve.castShadow = true;
      this.rightSupportsGroup.add(sleeve);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.135, 0.135, 0.09, 20),
        steelLight
      );
      collar.position.set(0, BASE_TOP_Y + sleeveH, sz);
      this.rightSupportsGroup.add(collar);

      const piston = new THREE.Mesh(pistonGeo, steelLight);
      piston.position.set(0, BASE_TOP_Y + 0.5, sz);
      piston.castShadow = true;
      this.rightSupportsGroup.add(piston);
      this.rightPistons.push(piston);

      const bearing = new THREE.Mesh(bearingGeo, steelLight);
      bearing.position.set(0, 0, sz);
      this.rightBearingGroup.add(bearing);
    }

    const rightCrossbar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.56, 16).rotateX(Math.PI / 2),
      steelDark
    );
    rightCrossbar.position.set(0, BASE_TOP_Y + 0.45, 0);
    this.rightSupportsGroup.add(rightCrossbar);
    this.rightSupportsGroup.add(this.rightBearingGroup);
    this.stage.scene.add(this.rightSupportsGroup);

    // Angle indicator group at lower pivot
    this.stage.scene.add(this.angleArcGroup);
  }

  private buildConveyorAssembly(): void {
    const aniso = this.getMaxAnisotropy();

    // Aluminum side chassis rails
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.34,
      metalness: 0.56,
    });
    const railH = 0.38;
    const railThickness = 0.07;

    // Front rail with 4K 1:1 calibrated meter ruler on +Z face
    const rulerTex = createSideRulerTexture(BELT_LEN, railH, BELT_LEN, aniso);
    const rulerMat = new THREE.MeshStandardMaterial({
      map: rulerTex,
      roughness: 0.42,
      metalness: 0.12,
    });
    const frontRail = new THREE.Mesh(
      new THREE.BoxGeometry(BELT_LEN, railH, railThickness),
      [frameMat, frameMat, frameMat, frameMat, rulerMat, frameMat]
    );
    frontRail.position.set(BELT_LEN / 2, 0, BELT_WIDTH / 2 + railThickness / 2 + 0.02);
    frontRail.castShadow = true;
    frontRail.receiveShadow = true;
    this.conveyorGroup.add(frontRail);

    const backRail = new THREE.Mesh(
      new THREE.BoxGeometry(BELT_LEN, railH, railThickness),
      frameMat
    );
    backRail.position.set(BELT_LEN / 2, 0, -(BELT_WIDTH / 2 + railThickness / 2 + 0.02));
    backRail.castShadow = true;
    backRail.receiveShadow = true;
    this.conveyorGroup.add(backRail);

    // Internal dark support deck under top belt run
    const deckMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BELT_LEN - 0.1, 0.16, BELT_WIDTH - 0.04),
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.65,
        metalness: 0.35,
      })
    );
    deckMesh.position.set(BELT_LEN / 2, ROLLER_RADIUS - 0.1, 0);
    this.conveyorGroup.add(deckMesh);

    // Lower & upper precision rollers
    const rollerCapTex = createRollerCapTexture(aniso);
    const rollerBarrelMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.32,
      metalness: 0.68,
    });
    const rollerCapMat = new THREE.MeshStandardMaterial({
      map: rollerCapTex,
      roughness: 0.3,
      metalness: 0.4,
    });

    const buildRoller = (targetGroup: THREE.Group, xPos: number) => {
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(ROLLER_RADIUS, ROLLER_RADIUS, BELT_WIDTH, 32),
        [rollerBarrelMat, rollerCapMat, rollerCapMat]
      );
      cyl.rotation.x = Math.PI / 2;
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      targetGroup.add(cyl);

      // Steel axle protruding into bearings
      const axle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, BELT_WIDTH + 0.38, 16).rotateX(
          Math.PI / 2
        ),
        new THREE.MeshStandardMaterial({
          color: '#94a3b8',
          roughness: 0.25,
          metalness: 0.85,
        })
      );
      targetGroup.add(axle);

      targetGroup.position.set(xPos, 0, 0);
      this.conveyorGroup.add(targetGroup);
    };

    buildRoller(this.lowerRollerGroup, 0);
    buildRoller(this.upperRollerGroup, BELT_LEN);

    // Drive motor housing behind upper roller
    const motorGroup = new THREE.Group();
    const motorBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.56, 24).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.42,
        metalness: 0.52,
      })
    );
    motorBody.position.set(BELT_LEN, 0, -(BELT_WIDTH / 2 + 0.46));
    motorBody.castShadow = true;
    motorGroup.add(motorBody);

    const motorRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.285, 0.018, 12, 28),
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#059669',
        emissiveIntensity: 0.4,
        roughness: 0.3,
      })
    );
    motorRing.position.set(BELT_LEN, 0, -(BELT_WIDTH / 2 + 0.22));
    motorGroup.add(motorRing);
    this.conveyorGroup.add(motorGroup);

    // Endless rubber conveyor belt (top run, bottom run, curved roller wraps)
    this.beltTopTex = createConveyorBeltTexture(aniso);
    this.beltTopTex.repeat.set(BELT_REPEAT_X, 1);

    this.beltBottomTex = createConveyorBeltTexture(aniso);
    this.beltBottomTex.repeat.set(BELT_REPEAT_X, 1);

    const beltTopMat = new THREE.MeshStandardMaterial({
      map: this.beltTopTex,
      roughness: 0.82,
      metalness: 0.04,
    });
    const beltBottomMat = new THREE.MeshStandardMaterial({
      map: this.beltBottomTex,
      roughness: 0.85,
      metalness: 0.04,
    });
    const beltWrapMat = new THREE.MeshStandardMaterial({
      color: '#293240',
      roughness: 0.84,
      metalness: 0.04,
    });

    const topRun = new THREE.Mesh(
      new THREE.BoxGeometry(BELT_LEN, BELT_THICK, BELT_WIDTH - 0.02),
      [
        beltWrapMat,
        beltWrapMat,
        beltTopMat, // +Y top surface
        beltWrapMat,
        beltWrapMat,
        beltWrapMat,
      ]
    );
    topRun.position.set(BELT_LEN / 2, ROLLER_RADIUS + BELT_THICK / 2, 0);
    topRun.receiveShadow = true;
    this.conveyorGroup.add(topRun);

    const bottomRun = new THREE.Mesh(
      new THREE.BoxGeometry(BELT_LEN, BELT_THICK, BELT_WIDTH - 0.02),
      [
        beltWrapMat,
        beltWrapMat,
        beltWrapMat,
        beltBottomMat,
        beltWrapMat,
        beltWrapMat,
      ]
    );
    bottomRun.position.set(BELT_LEN / 2, -(ROLLER_RADIUS + BELT_THICK / 2), 0);
    bottomRun.castShadow = true;
    this.conveyorGroup.add(bottomRun);

    // Semi-cylindrical rubber wraps over both rollers
    const wrapR = ROLLER_RADIUS + BELT_THICK * 0.85;
    const leftWrapGeo = new THREE.CylinderGeometry(
      wrapR,
      wrapR,
      BELT_WIDTH - 0.02,
      24,
      1,
      true,
      Math.PI / 2,
      Math.PI
    );
    leftWrapGeo.rotateX(Math.PI / 2);
    const leftWrap = new THREE.Mesh(leftWrapGeo, beltWrapMat);
    leftWrap.position.set(0, 0, 0);
    leftWrap.rotation.z = Math.PI / 2;
    this.conveyorGroup.add(leftWrap);

    const rightWrapGeo = new THREE.CylinderGeometry(
      wrapR,
      wrapR,
      BELT_WIDTH - 0.02,
      24,
      1,
      true,
      Math.PI / 2,
      Math.PI
    );
    rightWrapGeo.rotateX(Math.PI / 2);
    const rightWrap = new THREE.Mesh(rightWrapGeo, beltWrapMat);
    rightWrap.position.set(BELT_LEN, 0, 0);
    rightWrap.rotation.z = -Math.PI / 2;
    this.conveyorGroup.add(rightWrap);

    // Dynamic Glowing Chalk Scratch Strip ("划痕") on top belt surface
    this.scratchTex = createScratchMarkTexture(aniso);
    const scratchMat = new THREE.MeshStandardMaterial({
      map: this.scratchTex,
      emissive: new THREE.Color('#fbbf24'),
      emissiveIntensity: 0.42,
      emissiveMap: this.scratchTex,
      transparent: true,
      opacity: 0.96,
      roughness: 0.72,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const scratchGeo = new THREE.PlaneGeometry(1, BLOCK_D * 0.72);
    scratchGeo.rotateX(-Math.PI / 2);
    this.scratchMesh = new THREE.Mesh(scratchGeo, scratchMat);
    this.scratchMesh.position.set(0, ROLLER_RADIUS + BELT_THICK + 0.006, 0);
    this.scratchMesh.visible = false;
    this.conveyorGroup.add(this.scratchMesh);

    // Subtle friction thermal glow pad right under the block while slipping
    const heatGlowMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const heatGlowGeo = new THREE.PlaneGeometry(BLOCK_W * 1.08, BLOCK_D * 0.86);
    heatGlowGeo.rotateX(-Math.PI / 2);
    this.heatGlowMesh = new THREE.Mesh(heatGlowGeo, heatGlowMat);
    this.heatGlowMesh.position.set(0, ROLLER_RADIUS + BELT_THICK + 0.008, 0);
    this.heatGlowMesh.visible = false;
    this.conveyorGroup.add(this.heatGlowMesh);

    // Sliding Block (clickable to play/pause)
    this.blockFaceTex = createBlockFaceTexture(
      BLOCK_W,
      BLOCK_H,
      this.config.massKg,
      aniso
    );
    this.blockFaceMat = new THREE.MeshStandardMaterial({
      map: this.blockFaceTex,
      roughness: 0.34,
      metalness: 0.18,
    });
    const blockBodyMat = new THREE.MeshStandardMaterial({
      color: '#b91c3a',
      roughness: 0.38,
      metalness: 0.22,
    });

    const blockMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BLOCK_W, BLOCK_H, BLOCK_D),
      [
        blockBodyMat,
        blockBodyMat,
        blockBodyMat,
        blockBodyMat,
        this.blockFaceMat, // +Z front
        blockBodyMat,
      ]
    );
    blockMesh.castShadow = true;
    blockMesh.receiveShadow = true;
    this.blockGroup.add(blockMesh);

    // Subtle brushed brass top cap on block
    const topCap = new THREE.Mesh(
      new RoundedBoxGeometry(BLOCK_W * 0.88, 0.03, BLOCK_D * 0.88, 2, 0.01),
      new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.28,
        metalness: 0.65,
      })
    );
    topCap.position.y = BLOCK_H / 2 + 0.012;
    this.blockGroup.add(topCap);

    // Invisible slightly larger click hitbox for easy play/pause clicking
    this.blockHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BLOCK_W * 1.25, BLOCK_H * 1.3, BLOCK_D * 1.25),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.blockGroup.add(this.blockHitMesh);

    this.conveyorGroup.add(this.blockGroup);
    this.stage.scene.add(this.conveyorGroup);
  }

  private buildForceVectors(): void {
    this.mgArrow = createSculptedArrow(0x475569); // slate gravity
    this.normalArrow = createSculptedArrow(0x2563eb); // blue normal force
    this.frictionArrow = createSculptedArrow(0xd97706); // amber kinetic / emerald static

    this.stage.scene.add(
      this.mgArrow.group,
      this.normalArrow.group,
      this.frictionArrow.group
    );
  }

  private applyGeometryForAngle(): void {
    const theta = this.summary.thetaRad;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const pivotX = -(BELT_LEN * cosT) / 2;
    const upperX = pivotX + BELT_LEN * cosT;
    const upperY = PIVOT_Y + BELT_LEN * sinT;

    this.conveyorGroup.position.set(pivotX, PIVOT_Y, 0);
    this.conveyorGroup.rotation.z = theta;

    this.leftSupportsGroup.position.set(pivotX, 0, 0);
    this.rightSupportsGroup.position.set(upperX, 0, 0);

    const pistonLen = Math.max(0.2, upperY - (BASE_TOP_Y + 0.5));
    for (const piston of this.rightPistons) {
      piston.scale.set(1, pistonLen, 1);
    }
    this.rightBearingGroup.position.set(0, upperY, 0);

    // Rebuild angle indicator sector & horizontal datum at lower pivot
    this.angleArcGroup.clear();
    if (this.angleSectorMesh) {
      this.angleSectorMesh.geometry.dispose();
      this.angleSectorMesh = null;
    }
    if (this.angleRimLine) {
      this.angleRimLine.geometry.dispose();
      this.angleRimLine = null;
    }

    const arcR = 1.65;
    const arcZ = BELT_WIDTH / 2 + 0.12;
    const sectorGeo = new THREE.CircleGeometry(arcR, 28, 0, theta);
    const sectorMat = new THREE.MeshBasicMaterial({
      color: '#2563eb',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.angleSectorMesh = new THREE.Mesh(sectorGeo, sectorMat);
    this.angleSectorMesh.position.set(pivotX, PIVOT_Y, arcZ);
    this.angleArcGroup.add(this.angleSectorMesh);

    const rimPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * theta;
      rimPts.push(
        new THREE.Vector3(
          pivotX + Math.cos(a) * arcR,
          PIVOT_Y + Math.sin(a) * arcR,
          arcZ + 0.005
        )
      );
    }
    const rimGeo = new THREE.BufferGeometry().setFromPoints(rimPts);
    this.angleRimLine = new THREE.Line(
      rimGeo,
      new THREE.LineBasicMaterial({ color: '#2563eb', transparent: true, opacity: 0.75 })
    );
    this.angleArcGroup.add(this.angleRimLine);

    // Horizontal reference dashed baseline
    const refGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(pivotX, PIVOT_Y, arcZ),
      new THREE.Vector3(pivotX + 2.35, PIVOT_Y, arcZ),
    ]);
    const refLine = new THREE.Line(
      refGeo,
      new THREE.LineBasicMaterial({ color: '#64748b', transparent: true, opacity: 0.55 })
    );
    this.angleArcGroup.add(refLine);

    this.angleBadgePos.set(
      pivotX + Math.cos(theta * 0.5) * (arcR + 0.42),
      PIVOT_Y + Math.sin(theta * 0.5) * (arcR + 0.42),
      arcZ
    );
  }

  private applySimulationFrame(t: number, emitCallback: boolean): void {
    this.currentTime = Math.max(0, Math.min(this.summary.totalDuration, t));
    const state = sampleConveyorState(this.config, this.summary, this.currentTime);

    const theta = this.summary.thetaRad;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    // 1. Scroll belt texture & rotate rollers proportionally to beltTravelM
    const repeatMeters = BELT_LEN / BELT_REPEAT_X; // 2.0 m per repeat
    this.beltTopTex.offset.x = -(state.beltTravelM / repeatMeters);
    this.beltBottomTex.offset.x = state.beltTravelM / repeatMeters;

    const rollerAngle = -(state.beltTravelM / ROLLER_RADIUS);
    this.lowerRollerGroup.rotation.z = rollerAngle;
    this.upperRollerGroup.rotation.z = rollerAngle;

    // 2. Position block on top belt surface
    const blockYLocal = ROLLER_RADIUS + BELT_THICK + BLOCK_H / 2;
    this.blockGroup.position.set(state.s, blockYLocal, 0);

    // 3. Update glowing chalk scratch mark ("划痕") locked to belt surface
    const clampedStart = Math.max(0, Math.min(BELT_LEN, state.scratchStartM));
    const clampedEnd = Math.max(0, Math.min(BELT_LEN, state.scratchEndM));
    const visibleLen = clampedEnd - clampedStart;

    if (visibleLen > 0.02) {
      this.scratchMesh.visible = true;
      this.scratchMesh.position.x = (clampedStart + clampedEnd) / 2;
      this.scratchMesh.scale.set(visibleLen, 1, 1);
      const scratchTileM = 1.4;
      this.scratchTex.repeat.set(Math.max(0.4, visibleLen / scratchTileM), 1);
      // Lock chalk grain to moving rubber surface
      this.scratchTex.offset.x = -(state.beltTravelM / scratchTileM);
    } else {
      this.scratchMesh.visible = false;
    }

    // Thermal friction glow directly under block while slipping
    this.heatGlowMesh.visible = state.isSlipping && state.t > 0.005;
    this.heatGlowMesh.position.x = state.s;

    // 4. Compute world center of block & update 3D force vectors
    this.conveyorGroup.updateMatrixWorld(true);
    this.blockWorldPos.set(state.s, blockYLocal, 0);
    this.conveyorGroup.localToWorld(this.blockWorldPos);

    const forceScale = 0.135;
    const showF = this.config.showForces;

    if (showF) {
      const mgLen = Math.min(2.4, state.weightN * forceScale);
      this.dirVec.set(0, -1, 0);
      this.mgArrow.setVector(this.blockWorldPos, this.dirVec, mgLen);
      this.mgLabelPos
        .copy(this.blockWorldPos)
        .addScaledVector(this.dirVec, mgLen + 0.28);

      const nLen = Math.min(2.4, state.normalForceN * forceScale);
      this.dirVec.set(-sinT, cosT, 0);
      this.normalArrow.setVector(this.blockWorldPos, this.dirVec, nLen);
      this.normalLabelPos
        .copy(this.blockWorldPos)
        .addScaledVector(this.dirVec, nLen + 0.28);

      const fLen = Math.min(2.4, Math.abs(state.frictionN) * forceScale);
      const fSign = state.frictionN >= 0 ? 1 : -1;
      this.dirVec.set(fSign * cosT, fSign * sinT, 0);
      this.frictionArrow.setColor(state.isSlipping ? 0xd97706 : 0x059669);
      this.frictionArrow.setVector(this.blockWorldPos, this.dirVec, fLen);
      this.frictionLabelPos
        .copy(this.blockWorldPos)
        .addScaledVector(this.dirVec, fLen + 0.34);
    } else {
      this.mgArrow.setVisible(false);
      this.normalArrow.setVisible(false);
      this.frictionArrow.setVisible(false);
    }

    // 5. Compute label anchor positions
    this.beltBadgePos.set(BELT_LEN - 0.2, ROLLER_RADIUS + 0.65, 0);
    this.conveyorGroup.localToWorld(this.beltBadgePos);

    if (visibleLen > 0.12) {
      this.scratchBadgePos.set(
        (clampedStart + clampedEnd) / 2,
        ROLLER_RADIUS + BELT_THICK + 0.34,
        -0.38
      );
      this.conveyorGroup.localToWorld(this.scratchBadgePos);
    }

    if (emitCallback) {
      this.callbacks.onStateChange(state, this.summary);
    }
  }

  private emitProjectedLabels(): void {
    const cam = this.stage.camera;
    const dom = this.container;
    const hidden: ProjectedPoint = { x: 0, y: 0, visible: false };

    const blockTopAnchor = this.tmpVec
      .copy(this.blockWorldPos)
      .add(new THREE.Vector3(0, 0.68, 0));

    const showScratch = this.scratchMesh.visible && this.scratchMesh.scale.x > 0.15;
    const showF = this.config.showForces;

    this.callbacks.onLabels({
      blockBadge: projectWorldToScreen(blockTopAnchor, cam, dom),
      beltBadge: projectWorldToScreen(this.beltBadgePos, cam, dom),
      scratchBadge: showScratch
        ? projectWorldToScreen(this.scratchBadgePos, cam, dom)
        : hidden,
      angleBadge: projectWorldToScreen(this.angleBadgePos, cam, dom),
      mgBadge: showF ? projectWorldToScreen(this.mgLabelPos, cam, dom) : hidden,
      normalBadge: showF
        ? projectWorldToScreen(this.normalLabelPos, cam, dom)
        : hidden,
      frictionBadge: showF
        ? projectWorldToScreen(this.frictionLabelPos, cam, dom)
        : hidden,
    });
  }

  private bindPointerEvents(): void {
    const canvas = this.stage.renderer.domElement;

    const updateNdc = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      this.pointerDownOnCanvas = true;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      updateNdc(e);
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      const hits = this.raycaster.intersectObject(this.blockHitMesh, false);
      canvas.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!this.pointerDownOnCanvas) return;
      this.pointerDownOnCanvas = false;

      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (Math.hypot(dx, dy) > 7) return;

      updateNdc(e);
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      const hits = this.raycaster.intersectObject(this.blockHitMesh, false);
      if (hits.length > 0) {
        this.callbacks.onTogglePlay();
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    this.unbindPointerEvents = () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }

  private unbindPointerEvents: () => void = () => {};

  public updateConfig(nextConfig: InclinedConveyorConfig): void {
    const angleChanged = Math.abs(nextConfig.angleDeg - this.config.angleDeg) > 1e-4;
    const massChanged = Math.abs(nextConfig.massKg - this.lastMassKg) > 1e-4;

    this.config = { ...nextConfig };
    this.summary = computeConveyorSummary(this.config);

    if (angleChanged) {
      this.applyGeometryForAngle();
    }

    if (massChanged) {
      this.lastMassKg = nextConfig.massKg;
      this.blockFaceTex.dispose();
      this.blockFaceTex = createBlockFaceTexture(
        BLOCK_W,
        BLOCK_H,
        nextConfig.massKg,
        this.getMaxAnisotropy()
      );
      this.blockFaceMat.map = this.blockFaceTex;
      this.blockFaceMat.needsUpdate = true;
    }

    const clampedT = Math.min(this.currentTime, this.summary.totalDuration);
    this.applySimulationFrame(clampedT, true);
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
    if (playing && this.currentTime >= this.summary.totalDuration - 1e-4) {
      this.currentTime = 0;
    }
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public seek(t: number): void {
    this.applySimulationFrame(t, true);
  }

  public getSummary(): ConveyorSummary {
    return this.summary;
  }

  public setCameraPreset(id: InclinedConveyorCameraPresetId): void {
    this.cameraRig.goToPreset(id);
  }

  private animate = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing) {
      const nextT = this.currentTime + dt * this.speed;
      if (nextT >= this.summary.totalDuration) {
        this.playing = false;
        this.applySimulationFrame(this.summary.totalDuration, true);
      } else {
        this.applySimulationFrame(nextT, true);
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitProjectedLabels();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.unbindPointerEvents();
    this.resizeObserver.disconnect();
    this.beltTopTex.dispose();
    this.beltBottomTex.dispose();
    this.scratchTex.dispose();
    this.blockFaceTex.dispose();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
