import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { ExamPhysicsSolver } from './solver';
import {
  createBlockFaceTexture,
  createConveyorBeltTexture,
  createConveyorRulerTexture,
  createGroundScaleTexture,
  createPlatformFrontTexture,
  createRollerCapTexture,
} from './textures';
import {
  EXAM_CAMERA_PRESETS,
  ExamCameraPresetId,
  ExamParams,
  SimulationState,
} from './types';

const WORLD_SCALE = 8; // 1 physical meter = 8 world units
const X_CENTER_PHYS = 0.2;

const BLOCK_A_W = 0.42;
const BLOCK_A_H = 0.44;
const BLOCK_A_D = 0.64;

const BLOCK_B_W = 0.48;
const BLOCK_B_H = 0.54;
const BLOCK_B_D = 0.72;

const CONVEYOR_LEFT_PHYS = -0.6;
const GROUND_SPAN_M = 0.8;

export interface SceneLabelAnchors {
  blockA: ProjectedPoint;
  blockB: ProjectedPoint;
  springHint: ProjectedPoint;
  impact1: ProjectedPoint;
  impact3: ProjectedPoint;
  rollerInfo: ProjectedPoint;
  vecVa: ProjectedPoint;
  vecVb: ProjectedPoint;
}

export interface SpringConveyorCallbacks {
  onStateChange: (state: SimulationState) => void;
  onLabels: (anchors: SceneLabelAnchors) => void;
  onBurnString: () => void;
  onFocusPreset: (preset: ExamCameraPresetId) => void;
}

interface VectorArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setColor: (hex: number) => void;
  setVisible: (v: boolean) => void;
}

function toWorldX(physX: number): number {
  return (physX - X_CENTER_PHYS) * WORLD_SCALE;
}

function toWorldY(physY: number): number {
  return physY * WORLD_SCALE;
}

function createVectorArrow(colorHex: number): VectorArrow {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.3,
    metalness: 0.15,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 14);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.088, 0.24, 16);
  headGeo.translate(0, 0.12, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);
  group.visible = false;

  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const normDir = new THREE.Vector3();

  return {
    group,
    shaft,
    head,
    setVector(origin, dir, length) {
      if (length < 0.06) {
        group.visible = false;
        return;
      }
      group.visible = true;
      group.position.copy(origin);
      normDir.copy(dir).normalize();
      quat.setFromUnitVectors(up, normDir);
      group.quaternion.copy(quat);

      const headLen = Math.min(0.24, length * 0.45);
      const shaftLen = Math.max(0.02, length - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.24, 1);
    },
    setColor(hex) {
      mat.color.setHex(hex);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

function createHelicalSpringMesh(): THREE.Mesh {
  const turns = 9;
  const pts: THREE.Vector3[] = [];
  const totalSteps = 180;
  const radius = 0.105;

  for (let i = 0; i <= totalSteps; i++) {
    const u = i / totalSteps;
    // Taper smoothly at the two flat ends
    const endFactor = Math.min(1, u * 16, (1 - u) * 16);
    const angle = u * turns * Math.PI * 2;
    const x = u;
    const y = Math.cos(angle) * radius * endFactor;
    const z = Math.sin(angle) * radius * endFactor;
    pts.push(new THREE.Vector3(x, y, z));
  }

  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 180, 0.018, 10, false);
  const mat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.85,
    roughness: 0.22,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

export class SpringConveyorScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: SpringConveyorCallbacks;
  private anisotropy: number;

  private solver: ExamPhysicsSolver;
  private currentTime = 0;
  private playing = false;
  private speed = 0.25;
  private showVectors = false;

  // Dynamic apparatus group rebuilt when params change
  private apparatusGroup = new THREE.Group();
  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];
  private disposableTexs: THREE.Texture[] = [];

  // Animated 3D references
  private blockA!: THREE.Mesh;
  private blockB!: THREE.Mesh;
  private springMesh!: THREE.Mesh;
  private stringMesh!: THREE.Mesh;
  private leftRoller!: THREE.Group;
  private rightRoller!: THREE.Group;
  private beltTopTex!: THREE.CanvasTexture;
  private beltBottomTex!: THREE.CanvasTexture;

  // Trajectory & bounce markers
  private activeTrailLine!: THREE.Line;
  private activeTrailPositions!: Float32Array;
  private maxTrailPoints = 240;
  private bounceRings: THREE.Mesh[] = [];
  private bouncePulseRing!: THREE.Mesh;

  // Vector arrows
  private arrowVa!: VectorArrow;
  private arrowVb!: VectorArrow;
  private arrowFa!: VectorArrow;
  private arrowFb!: VectorArrow;

  // Raycasting for direct 3D interaction
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private clickableTargets: { mesh: THREE.Object3D; role: 'spring' | 'blockA' | 'blockB' }[] = [];
  private pointerDownPos = { x: 0, y: 0 };
  private pointerDownOnCanvas = false;

  // Frame loop
  private rafId = 0;
  private lastFrameTs = 0;
  private lastTelemetryTs = 0;
  private disposed = false;

  // Reusable vectors for label projection
  private tmpV1 = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpV3 = new THREE.Vector3();
  private tmpV4 = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialParams: ExamParams,
    callbacks: SpringConveyorCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.solver = new ExamPhysicsSolver(initialParams);

    this.stage = createStudioStage(container, {
      fov: 33,
      shadowExtent: 12,
      gridSize: 96,
      gridDivisions: 96,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      EXAM_CAMERA_PRESETS,
      'overview',
      {
        minDistance: 3.2,
        maxDistance: 32,
        minHorizontalHalfSpan: 7.4,
      }
    );

    this.stage.scene.add(this.apparatusGroup);
    this.buildApparatus();

    this.bindEvents();
    this.applyStateAtTime(0, true);
    this.lastFrameTs = performance.now();
    this.animate(this.lastFrameTs);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposableGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMats.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.disposableTexs.push(t);
    return t;
  }

  private clearApparatus(): void {
    this.apparatusGroup.clear();
    this.disposableGeos.forEach((g) => g.dispose());
    this.disposableMats.forEach((m) => m.dispose());
    this.disposableTexs.forEach((t) => t.dispose());
    this.disposableGeos = [];
    this.disposableMats = [];
    this.disposableTexs = [];
    this.clickableTargets = [];
    this.bounceRings = [];
  }

  private buildApparatus(): void {
    this.clearApparatus();
    const { H, r, m1, m2 } = this.solver.params;
    const { L, bounces, tSpring, tBFullStop } = this.solver.summary;

    const platY = toWorldY(H);
    const platW = L * WORLD_SCALE;
    const platD = 1.55;
    const platLeftX = toWorldX(0);
    const platCenterX = platLeftX + platW / 2;
    const platRightX = platLeftX + platW;

    // 1. Elevated Platform (高台)
    const platFrontTex = this.trackTex(createPlatformFrontTexture(L, H, this.anisotropy));
    const platSideMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e5dfd3',
        roughness: 0.72,
        metalness: 0.06,
      })
    );
    const platTopMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.58,
        metalness: 0.16,
      })
    );
    const platFrontMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: platFrontTex,
        roughness: 0.55,
        metalness: 0.04,
      })
    );

    const platBodyH = platY - 0.1;
    const platGeo = this.trackGeo(new THREE.BoxGeometry(platW, platBodyH, platD));
    const platMesh = new THREE.Mesh(platGeo, [
      platSideMat,
      platSideMat,
      platTopMat,
      platSideMat,
      platFrontMat,
      platSideMat,
    ]);
    platMesh.position.set(platCenterX, platBodyH / 2 + 0.04, 0);
    platMesh.castShadow = true;
    platMesh.receiveShadow = true;
    this.apparatusGroup.add(platMesh);

    // Top friction deck slab flush at Y = platY
    const topDeckGeo = this.trackGeo(new THREE.BoxGeometry(platW, 0.06, platD + 0.04));
    const topDeckMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#475569',
        roughness: 0.65,
        metalness: 0.25,
      })
    );
    const topDeck = new THREE.Mesh(topDeckGeo, topDeckMat);
    topDeck.position.set(platCenterX, platY - 0.03, 0);
    topDeck.receiveShadow = true;
    topDeck.castShadow = true;
    this.apparatusGroup.add(topDeck);

    // Dark anodized base plinth under platform
    const plinthGeo = this.trackGeo(new THREE.BoxGeometry(platW + 0.18, 0.12, platD + 0.18));
    const plinthMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#1e2530', roughness: 0.55, metalness: 0.35 })
    );
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.set(platCenterX, 0.06, 0);
    plinth.receiveShadow = true;
    this.apparatusGroup.add(plinth);

    // 2. Embedded Clockwise Horizontal Conveyor Belt (左传送带)
    const rollerR = r * WORLD_SCALE; // 0.40 world units
    const rollerY = platY - rollerR;
    const rightRollerX = platLeftX - rollerR;
    const leftRollerX = toWorldX(CONVEYOR_LEFT_PHYS) + rollerR;
    const beltSpanW = rightRollerX - leftRollerX;
    const beltCenterX = (leftRollerX + rightRollerX) / 2;
    const beltD = 1.24;

    const beltTopTex = this.trackTex(createConveyorBeltTexture(this.anisotropy));
    const beltBottomTex = this.trackTex(createConveyorBeltTexture(this.anisotropy));
    this.beltTopTex = beltTopTex;
    this.beltBottomTex = beltBottomTex;

    const beltTopMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: beltTopTex, roughness: 0.78, metalness: 0.08 })
    );
    const beltBottomMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: beltBottomTex, roughness: 0.82, metalness: 0.08 })
    );
    const beltRubberMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#27303d', roughness: 0.8, metalness: 0.08 })
    );

    // Top flat belt run (top surface strictly at Y = platY)
    const beltThick = 0.036;
    const topBeltGeo = this.trackGeo(new THREE.BoxGeometry(beltSpanW + rollerR * 0.9, beltThick, beltD));
    const topBelt = new THREE.Mesh(topBeltGeo, [
      beltRubberMat,
      beltRubberMat,
      beltTopMat,
      beltRubberMat,
      beltRubberMat,
      beltRubberMat,
    ]);
    topBelt.position.set(beltCenterX + rollerR * 0.45, platY - beltThick / 2, 0);
    topBelt.receiveShadow = true;
    topBelt.castShadow = true;
    this.apparatusGroup.add(topBelt);

    // Bottom return belt run
    const botBeltGeo = this.trackGeo(new THREE.BoxGeometry(beltSpanW, beltThick, beltD));
    const botBelt = new THREE.Mesh(botBeltGeo, [
      beltRubberMat,
      beltRubberMat,
      beltRubberMat,
      beltBottomMat,
      beltRubberMat,
      beltRubberMat,
    ]);
    botBelt.position.set(beltCenterX, rollerY - rollerR + beltThick / 2, 0);
    botBelt.castShadow = true;
    this.apparatusGroup.add(botBelt);

    // Left & Right precision rollers with radial 2K dial end-caps
    const rollerCapTex = this.trackTex(createRollerCapTexture(this.anisotropy));
    const rollerDrumMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.65 })
    );
    const rollerCapMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: rollerCapTex, roughness: 0.36, metalness: 0.35 })
    );

    const buildRoller = (xPos: number) => {
      const grp = new THREE.Group();
      grp.position.set(xPos, rollerY, 0);

      const drumGeo = this.trackGeo(
        new THREE.CylinderGeometry(rollerR - 0.015, rollerR - 0.015, beltD + 0.08, 36)
      );
      drumGeo.rotateX(Math.PI / 2);
      const drum = new THREE.Mesh(drumGeo, rollerDrumMat);
      drum.castShadow = true;
      grp.add(drum);

      const capGeo = this.trackGeo(new THREE.CircleGeometry(rollerR - 0.01, 36));
      const frontCap = new THREE.Mesh(capGeo, rollerCapMat);
      frontCap.position.z = beltD / 2 + 0.045;
      grp.add(frontCap);

      const backCap = new THREE.Mesh(capGeo, rollerCapMat);
      backCap.rotation.y = Math.PI;
      backCap.position.z = -(beltD / 2 + 0.045);
      grp.add(backCap);

      return grp;
    };

    this.leftRoller = buildRoller(leftRollerX);
    this.rightRoller = buildRoller(rightRollerX);
    this.apparatusGroup.add(this.leftRoller, this.rightRoller);

    // Conveyor side aluminum frame rails & calibration ruler
    const frameMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.36, metalness: 0.68 })
    );
    const legMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#3b4452', roughness: 0.45, metalness: 0.55 })
    );

    const railGeo = this.trackGeo(new THREE.BoxGeometry(beltSpanW + rollerR * 1.4, 0.32, 0.08));
    const frontRail = new THREE.Mesh(railGeo, frameMat);
    frontRail.position.set(beltCenterX + rollerR * 0.2, rollerY - 0.02, beltD / 2 + 0.09);
    const backRail = new THREE.Mesh(railGeo, frameMat);
    backRail.position.set(beltCenterX + rollerR * 0.2, rollerY - 0.02, -(beltD / 2 + 0.09));
    this.apparatusGroup.add(frontRail, backRail);

    // Front 4K conveyor distance ruler (0 at platform edge, increasing leftward)
    const convRulerSpanM = Math.abs(CONVEYOR_LEFT_PHYS);
    const convRulerW = convRulerSpanM * WORLD_SCALE;
    const convRulerTex = this.trackTex(
      createConveyorRulerTexture(convRulerSpanM, this.anisotropy)
    );
    const convRulerGeo = this.trackGeo(new THREE.PlaneGeometry(convRulerW, 0.46));
    const convRulerMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: convRulerTex, roughness: 0.48, metalness: 0.05 })
    );
    const convRuler = new THREE.Mesh(convRulerGeo, convRulerMat);
    convRuler.position.set(platLeftX - convRulerW / 2, rollerY - rollerR - 0.3, beltD / 2 + 0.135);
    this.apparatusGroup.add(convRuler);

    // Conveyor support legs down to floor
    const legH = rollerY - rollerR - 0.06;
    const legGeo = this.trackGeo(new THREE.BoxGeometry(0.18, legH, 0.18));
    const legXs = [leftRollerX + 0.35, rightRollerX - 0.35];
    const legZs = [beltD / 2 + 0.02, -(beltD / 2 + 0.02)];
    for (const lx of legXs) {
      for (const lz of legZs) {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(lx, legH / 2 + 0.06, lz);
        leg.castShadow = true;
        leg.receiveShadow = true;
        this.apparatusGroup.add(leg);
      }
      // Cross brace
      const braceGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.14, beltD + 0.16));
      const brace = new THREE.Mesh(braceGeo, legMat);
      brace.position.set(lx, legH * 0.36, 0);
      this.apparatusGroup.add(brace);

      // Floor foot pad
      const footGeo = this.trackGeo(new THREE.BoxGeometry(0.36, 0.08, beltD + 0.36));
      const foot = new THREE.Mesh(footGeo, plinthMat);
      foot.position.set(lx, 0.04, 0);
      this.apparatusGroup.add(foot);
    }

    // 3. Ground Precision Scale Track (0 to 0.80 m from b launch center)
    const bLaunchCenterX = platRightX + BLOCK_B_W / 2;
    const groundTrackW = GROUND_SPAN_M * WORLD_SCALE;
    const groundTex = this.trackTex(createGroundScaleTexture(GROUND_SPAN_M, this.anisotropy));
    const groundTrackGeo = this.trackGeo(new THREE.BoxGeometry(groundTrackW, 0.032, 1.32));
    const groundTrackMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.52, metalness: 0.08 })
    );
    const groundSideMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.5, metalness: 0.25 })
    );
    const groundTrack = new THREE.Mesh(groundTrackGeo, [
      groundSideMat,
      groundSideMat,
      groundTrackMat,
      groundSideMat,
      groundSideMat,
      groundSideMat,
    ]);
    groundTrack.position.set(bLaunchCenterX + groundTrackW / 2, 0.016, 0);
    groundTrack.receiveShadow = true;
    this.apparatusGroup.add(groundTrack);

    // Subtle vertical datum plumb line at d = 0 (b launch drop edge)
    const plumbPts = [
      new THREE.Vector3(bLaunchCenterX, 0.04, 0),
      new THREE.Vector3(bLaunchCenterX, platY, 0),
    ];
    const plumbGeo = this.trackGeo(new THREE.BufferGeometry().setFromPoints(plumbPts));
    const plumbMat = this.trackMat(
      new THREE.LineDashedMaterial({
        color: '#94a3b8',
        dashSize: 0.14,
        gapSize: 0.1,
        transparent: true,
        opacity: 0.55,
      })
    );
    const plumbLine = new THREE.Line(plumbGeo, plumbMat);
    plumbLine.computeLineDistances();
    this.apparatusGroup.add(plumbLine);

    // 4. Blocks a & b
    const blockATex = this.trackTex(createBlockFaceTexture('a', m1, this.anisotropy));
    const blockASideMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#9f1c38', roughness: 0.34, metalness: 0.32 })
    );
    const blockAFrontMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: blockATex, roughness: 0.32, metalness: 0.26 })
    );
    const blockAGeo = this.trackGeo(new THREE.BoxGeometry(BLOCK_A_W, BLOCK_A_H, BLOCK_A_D));
    this.blockA = new THREE.Mesh(blockAGeo, [
      blockASideMat,
      blockASideMat,
      blockASideMat,
      blockASideMat,
      blockAFrontMat,
      blockASideMat,
    ]);
    this.blockA.castShadow = true;
    this.blockA.receiveShadow = true;
    this.apparatusGroup.add(this.blockA);
    this.clickableTargets.push({ mesh: this.blockA, role: 'blockA' });

    const blockBTex = this.trackTex(createBlockFaceTexture('b', m2, this.anisotropy));
    const blockBSideMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.34, metalness: 0.32 })
    );
    const blockBFrontMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: blockBTex, roughness: 0.32, metalness: 0.26 })
    );
    const blockBGeo = this.trackGeo(new THREE.BoxGeometry(BLOCK_B_W, BLOCK_B_H, BLOCK_B_D));
    this.blockB = new THREE.Mesh(blockBGeo, [
      blockBSideMat,
      blockBSideMat,
      blockBSideMat,
      blockBSideMat,
      blockBFrontMat,
      blockBSideMat,
    ]);
    this.blockB.castShadow = true;
    this.blockB.receiveShadow = true;
    this.apparatusGroup.add(this.blockB);
    this.clickableTargets.push({ mesh: this.blockB, role: 'blockB' });

    // 5. Helical Spring & Burnable Thin String
    this.springMesh = createHelicalSpringMesh();
    this.trackGeo(this.springMesh.geometry);
    this.trackMat(this.springMesh.material as THREE.Material);
    this.apparatusGroup.add(this.springMesh);
    this.clickableTargets.push({ mesh: this.springMesh, role: 'spring' });

    const stringGeo = this.trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 1, 10));
    stringGeo.rotateZ(Math.PI / 2);
    stringGeo.translate(0.5, 0, 0);
    const stringMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.35,
        roughness: 0.4,
      })
    );
    this.stringMesh = new THREE.Mesh(stringGeo, stringMat);
    this.apparatusGroup.add(this.stringMesh);
    this.clickableTargets.push({ mesh: this.stringMesh, role: 'spring' });

    // 6. Theoretical Ghost Parabolic Trajectory for Block b
    const ghostPts: THREE.Vector3[] = [];
    const trajSteps = 220;
    const spanT = Math.max(0.05, tBFullStop - tSpring);
    for (let i = 0; i <= trajSteps; i++) {
      const st = this.solver.sample(tSpring + (i / trajSteps) * spanT);
      ghostPts.push(
        new THREE.Vector3(
          toWorldX(st.bx) + BLOCK_B_W / 2,
          toWorldY(st.by) + BLOCK_B_H / 2,
          0
        )
      );
    }
    const ghostGeo = this.trackGeo(new THREE.BufferGeometry().setFromPoints(ghostPts));
    const ghostMat = this.trackMat(
      new THREE.LineDashedMaterial({
        color: '#2563eb',
        dashSize: 0.15,
        gapSize: 0.1,
        transparent: true,
        opacity: 0.32,
      })
    );
    const ghostLine = new THREE.Line(ghostGeo, ghostMat);
    ghostLine.computeLineDistances();
    this.apparatusGroup.add(ghostLine);

    // Active solid progress trail for Block b
    this.activeTrailPositions = new Float32Array(this.maxTrailPoints * 3);
    const activeGeo = this.trackGeo(new THREE.BufferGeometry());
    activeGeo.setAttribute('position', new THREE.BufferAttribute(this.activeTrailPositions, 3));
    activeGeo.setDrawRange(0, 0);
    const activeMat = this.trackMat(
      new THREE.LineBasicMaterial({
        color: '#1d4ed8',
        transparent: true,
        opacity: 0.9,
      })
    );
    this.activeTrailLine = new THREE.Line(activeGeo, activeMat);
    this.activeTrailLine.frustumCulled = false;
    this.apparatusGroup.add(this.activeTrailLine);

    // Ground impact marker rings for first 3 bounces
    const ringGeo = this.trackGeo(new THREE.RingGeometry(0.11, 0.17, 32));
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < Math.min(3, bounces.length); i++) {
      const ev = bounces[i];
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: i === 2 ? '#059669' : '#2563eb',
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
        })
      );
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.position.set(bLaunchCenterX + ev.dFromEdge * WORLD_SCALE, 0.036, 0);
      this.apparatusGroup.add(ring);
      this.bounceRings.push(ring);
    }

    // Animated impact shock ripple ring
    const pulseGeo = this.trackGeo(new THREE.RingGeometry(0.18, 0.24, 32));
    pulseGeo.rotateX(-Math.PI / 2);
    const pulseMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#2563eb',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      })
    );
    this.bouncePulseRing = new THREE.Mesh(pulseGeo, pulseMat);
    this.bouncePulseRing.position.set(0, 0.04, 0);
    this.apparatusGroup.add(this.bouncePulseRing);

    // 7. 3D Force & Velocity Vector Arrows
    this.arrowVa = createVectorArrow(0xbe123c);
    this.arrowVb = createVectorArrow(0x2563eb);
    this.arrowFa = createVectorArrow(0xd97706);
    this.arrowFb = createVectorArrow(0xd97706);
    this.apparatusGroup.add(
      this.arrowVa.group,
      this.arrowVb.group,
      this.arrowFa.group,
      this.arrowFb.group
    );
  }

  public updateParams(nextParams: ExamParams): void {
    this.solver = new ExamPhysicsSolver(nextParams);
    this.buildApparatus();
    this.currentTime = Math.min(this.currentTime, this.solver.summary.totalDuration);
    this.applyStateAtTime(this.currentTime, true);
  }

  public setPlaying(playing: boolean): void {
    if (playing && this.currentTime >= this.solver.summary.totalDuration - 0.002) {
      this.currentTime = 0;
    }
    this.playing = playing;
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public seek(t: number): void {
    this.currentTime = Math.max(0, Math.min(t, this.solver.summary.totalDuration));
    this.applyStateAtTime(this.currentTime, true);
  }

  public setShowVectors(show: boolean): void {
    this.showVectors = show;
    this.applyStateAtTime(this.currentTime, false);
  }

  public setCameraPreset(presetId: ExamCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public getSolver(): ExamPhysicsSolver {
    return this.solver;
  }

  private applyStateAtTime(t: number, emitTelemetry: boolean): void {
    const state = this.solver.sample(t);
    const { L, tSpring, bounces } = this.solver.summary;
    const platRightX = toWorldX(L);
    const bLaunchCenterX = platRightX + BLOCK_B_W / 2;

    // 1. Update Block a & Block b positions
    const aCenterX = toWorldX(state.ax) - BLOCK_A_W / 2;
    const aCenterY = toWorldY(state.ay) + BLOCK_A_H / 2;
    this.blockA.position.set(aCenterX, aCenterY, 0);

    const bCenterX = toWorldX(state.bx) + BLOCK_B_W / 2;
    const bCenterY = toWorldY(state.by) + BLOCK_B_H / 2;
    this.blockB.position.set(bCenterX, bCenterY, 0);

    // 2. Update Helical Spring & Burnable String
    const innerLeftX = toWorldX(state.ax);
    const innerRightX = toWorldX(state.bx);
    const gapW = Math.max(0.05, innerRightX - innerLeftX);
    const springY = toWorldY(this.solver.params.H) + BLOCK_A_H * 0.48;

    this.springMesh.visible = state.springActive;
    if (state.springActive) {
      this.springMesh.position.set(innerLeftX, springY, 0);
      this.springMesh.scale.set(gapW, 1, 1);
    }

    this.stringMesh.visible = state.stringIntact;
    if (state.stringIntact) {
      this.stringMesh.position.set(innerLeftX, springY + 0.15, 0.14);
      this.stringMesh.scale.set(gapW, 1, 1);
    }

    // 3. Update Conveyor Belt UV scrolling & Rollers rotation (clockwise)
    this.leftRoller.rotation.z = -state.rollerAngle;
    this.rightRoller.rotation.z = -state.rollerAngle;
    // Top belt moves rightward (+X), bottom belt returns leftward (-X)
    const uvShift = state.beltTravel * 2.8;
    this.beltTopTex.offset.x = -uvShift;
    this.beltBottomTex.offset.x = uvShift;

    // 4. Update active trajectory trail for block b
    if (t <= tSpring) {
      this.activeTrailLine.geometry.setDrawRange(0, 0);
    } else {
      const span = t - tSpring;
      const count = Math.min(this.maxTrailPoints, Math.max(2, Math.ceil(span * 180)));
      for (let i = 0; i < count; i++) {
        const sampleT = tSpring + (i / (count - 1)) * span;
        const st = this.solver.sample(sampleT);
        this.activeTrailPositions[i * 3] = toWorldX(st.bx) + BLOCK_B_W / 2;
        this.activeTrailPositions[i * 3 + 1] = toWorldY(st.by) + BLOCK_B_H / 2;
        this.activeTrailPositions[i * 3 + 2] = 0.02;
      }
      const attr = this.activeTrailLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      attr.needsUpdate = true;
      this.activeTrailLine.geometry.setDrawRange(0, count);
    }

    // 5. Update ground impact marker rings & impact shock pulse
    for (let i = 0; i < this.bounceRings.length; i++) {
      const mat = this.bounceRings[i].material as THREE.MeshBasicMaterial;
      mat.opacity = state.impactsDone > i ? 0.88 : 0.22;
    }

    const pulseMat = this.bouncePulseRing.material as THREE.MeshBasicMaterial;
    if (state.impactFlash > 0.01 && state.lastImpactIndex >= 0 && bounces[state.lastImpactIndex]) {
      const ev = bounces[state.lastImpactIndex];
      const progress = 1 - state.impactFlash;
      this.bouncePulseRing.position.set(bLaunchCenterX + ev.dFromEdge * WORLD_SCALE, 0.042, 0);
      const scale = 1 + progress * 2.2;
      this.bouncePulseRing.scale.set(scale, 1, scale);
      pulseMat.opacity = state.impactFlash * 0.75;
    } else {
      pulseMat.opacity = 0;
    }

    // 6. Update 3D Vector Arrows (Velocity & Friction/Spring Force)
    if (this.showVectors) {
      const vaMag = Math.hypot(state.avx, state.avy);
      this.tmpV1.set(aCenterX, aCenterY + BLOCK_A_H * 0.62, 0.05);
      this.tmpV2.set(state.avx, state.avy, 0);
      this.arrowVa.setVector(this.tmpV1, this.tmpV2, vaMag * 0.62);

      const vbMag = Math.hypot(state.bvx, state.bvy);
      this.tmpV1.set(bCenterX, bCenterY + BLOCK_B_H * 0.62, 0.05);
      this.tmpV2.set(state.bvx, state.bvy, 0);
      this.arrowVb.setVector(this.tmpV1, this.tmpV2, Math.min(2.2, vbMag * 0.52));

      // Horizontal friction force on a
      if (Math.abs(state.aFriction) > 0.1) {
        this.tmpV1.set(aCenterX, aCenterY - BLOCK_A_H * 0.42, 0.36);
        this.tmpV2.set(Math.sign(state.aFriction), 0, 0);
        this.arrowFa.setColor(state.aFriction > 0 ? 0x059669 : 0xd97706);
        this.arrowFa.setVector(this.tmpV1, this.tmpV2, Math.min(1.1, Math.abs(state.aFriction) * 0.16));
      } else {
        this.arrowFa.setVisible(false);
      }

      // Horizontal friction force on b (during platform slide)
      if (Math.abs(state.bFriction) > 0.1) {
        this.tmpV1.set(bCenterX, bCenterY - BLOCK_B_H * 0.42, 0.4);
        this.tmpV2.set(Math.sign(state.bFriction), 0, 0);
        this.arrowFb.setColor(0xd97706);
        this.arrowFb.setVector(this.tmpV1, this.tmpV2, Math.min(1.1, Math.abs(state.bFriction) * 0.16));
      } else {
        this.arrowFb.setVisible(false);
      }
    } else {
      this.arrowVa.setVisible(false);
      this.arrowVb.setVisible(false);
      this.arrowFa.setVisible(false);
      this.arrowFb.setVisible(false);
    }

    // 7. Project 3D anchor points for 60fps floating DOM pills
    const cam = this.stage.camera;
    const el = this.container;

    // Hide speed pills at t = 0 so the clickable "烧断细线" badge has zero overlap with a/b
    const blockAAnchor = state.stringIntact
      ? { x: 0, y: 0, visible: false }
      : projectWorldToScreen(
          this.tmpV1.set(aCenterX, aCenterY + BLOCK_A_H * 1.18, 0),
          cam,
          el
        );

    const blockBAnchor = state.stringIntact
      ? { x: 0, y: 0, visible: false }
      : projectWorldToScreen(
          this.tmpV2.set(bCenterX, bCenterY + BLOCK_B_H * 1.24, 0),
          cam,
          el
        );

    this.tmpV3.set((innerLeftX + innerRightX) / 2, springY + 0.86, 0.1);
    const springHint = state.stringIntact
      ? projectWorldToScreen(this.tmpV3, cam, el)
      : { x: 0, y: 0, visible: false };

    const ev1 = bounces[0];
    const impact1 =
      ev1 && state.impactsDone >= 1
        ? projectWorldToScreen(
            this.tmpV4.set(bLaunchCenterX + ev1.dFromEdge * WORLD_SCALE, -0.14, 0.88),
            cam,
            el
          )
        : { x: 0, y: 0, visible: false };

    const ev3 = bounces[2];
    const impact3 =
      ev3 && state.impactsDone >= 3
        ? projectWorldToScreen(
            this.tmpV4.set(bLaunchCenterX + ev3.dFromEdge * WORLD_SCALE, -0.14, 0.88),
            cam,
            el
          )
        : { x: 0, y: 0, visible: false };

    const rollerInfo = this.showVectors
      ? projectWorldToScreen(
          this.tmpV4.set(
            this.leftRoller.position.x,
            this.leftRoller.position.y + this.solver.params.r * WORLD_SCALE + 0.56,
            0.3
          ),
          cam,
          el
        )
      : { x: 0, y: 0, visible: false };

    const vecVa =
      this.showVectors && Math.hypot(state.avx, state.avy) > 0.08
        ? projectWorldToScreen(
            this.tmpV4.set(aCenterX + state.avx * 0.35, aCenterY + BLOCK_A_H * 0.95, 0.1),
            cam,
            el
          )
        : { x: 0, y: 0, visible: false };

    const vecVb =
      this.showVectors && Math.hypot(state.bvx, state.bvy) > 0.08
        ? projectWorldToScreen(
            this.tmpV4.set(bCenterX + state.bvx * 0.3, bCenterY + BLOCK_B_H * 0.95, 0.1),
            cam,
            el
          )
        : { x: 0, y: 0, visible: false };

    this.callbacks.onLabels({
      blockA: blockAAnchor,
      blockB: blockBAnchor,
      springHint,
      impact1,
      impact3,
      rollerInfo,
      vecVa,
      vecVb,
    });

    if (emitTelemetry) {
      this.callbacks.onStateChange(state);
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointermove', this.handlePointerMove);
  }

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTest(e: PointerEvent): 'spring' | 'blockA' | 'blockB' | null {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    const meshes = this.clickableTargets
      .filter((t) => t.mesh.visible)
      .map((t) => t.mesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const hitObj = hits[0].object;
    const found = this.clickableTargets.find((t) => t.mesh === hitObj);
    return found ? found.role : null;
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const hit = this.hitTest(e);
    this.stage.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownOnCanvas = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return; // Ignore orbit drag
    const hit = this.hitTest(e);
    if (!hit) return;

    if (hit === 'spring') {
      this.callbacks.onBurnString();
    } else if (hit === 'blockA') {
      this.callbacks.onFocusPreset('conveyor');
    } else if (hit === 'blockB') {
      this.callbacks.onFocusPreset('bounce');
    }
  };

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, (now - this.lastFrameTs) / 1000);
    this.lastFrameTs = now;

    let justFinished = false;
    if (this.playing) {
      this.currentTime += dt * this.speed;
      if (this.currentTime >= this.solver.summary.totalDuration) {
        this.currentTime = this.solver.summary.totalDuration;
        this.playing = false;
        justFinished = true;
      }
    }

    this.cameraRig.update(dt);

    const shouldEmit =
      justFinished || (this.playing && now - this.lastTelemetryTs > 32);
    if (shouldEmit) {
      this.lastTelemetryTs = now;
    }
    this.applyStateAtTime(this.currentTime, shouldEmit);

    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    this.clearApparatus();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
