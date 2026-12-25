import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { DecayFieldSolver } from './solver';
import {
  createBaseNameplateTexture,
  createPlatePolarityTexture,
  createPlinthFrontTexture,
} from './textures';
import {
  CAPACITOR_LENGTH_D,
  CYLINDER_LENGTH_D,
  DECAY_CAMERA_PRESETS,
  DecayCameraPresetId,
  DecayExamParams,
  DecaySimState,
} from './types';

const D_WORLD = 3.2; // 1 d = 3.2 world units
const R_CYL = D_WORLD / 2; // 1.6 world units
const Y_AXIS = 3.15; // Centerline height above floor
const CYL_LEN = CYLINDER_LENGTH_D * D_WORLD; // 8.32
const CAP_LEN = CAPACITOR_LENGTH_D * D_WORLD; // 7.68
const TUBE_SEGMENTS = 220;
const TUBE_RADIAL = 10;

export interface DecayLabelAnchors {
  decayHint: ProjectedPoint;
  thTag: ProjectedPoint;
  alphaTag: ProjectedPoint;
  wallTanTag: ProjectedPoint;
  plateTanTag: ProjectedPoint;
  fieldBTag: ProjectedPoint;
  fieldETag: ProjectedPoint;
  radiusHelperTag: ProjectedPoint;
}

export interface DecayFieldCallbacks {
  onStateChange: (state: DecaySimState) => void;
  onLabels: (anchors: DecayLabelAnchors) => void;
  onTriggerDecay: () => void;
  onFocusPreset: (preset: DecayCameraPresetId) => void;
}

interface VectorArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
}

function toWorldPos(xD: number, yD: number, zD: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(xD * D_WORLD, Y_AXIS + yD * D_WORLD, zD * D_WORLD);
}

function createVectorArrow(colorHex: number, opacity = 1): VectorArrow {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.3,
    metalness: 0.15,
    transparent: opacity < 1,
    opacity,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 12);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.088, 0.24, 14);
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
    setVisible(v) {
      group.visible = v;
    },
  };
}

export class DecayFieldScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: DecayFieldCallbacks;
  private anisotropy: number;

  private solver: DecayFieldSolver;
  private currentTime = 0;
  private playing = false;
  private speed = 1.0;
  private showVectors = false;

  // Dynamic apparatus root
  private apparatusGroup = new THREE.Group();
  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];
  private disposableTexs: THREE.Texture[] = [];

  // Particle & trail meshes
  private parentNucleusGroup!: THREE.Group;
  private decayFlashRing!: THREE.Mesh;
  private thSphere!: THREE.Mesh;
  private alphaSphere!: THREE.Mesh;
  private thTubeGeo!: THREE.TubeGeometry;
  private alphaTubeGeo!: THREE.TubeGeometry;
  private wallTangentMarker!: THREE.Mesh;
  private plateTangentMarker!: THREE.Mesh;
  private helperGeometryGroup!: THREE.Group;

  // Cached trajectory time arrays for exact tube drawRange mapping
  private thSampleTimes: number[] = [];
  private alphaSampleTimes: number[] = [];

  // Vector arrows
  private arrowThV!: VectorArrow;
  private arrowThF!: VectorArrow;
  private arrowAlphaV!: VectorArrow;
  private arrowAlphaF!: VectorArrow;

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private clickableTargets: { mesh: THREE.Object3D; role: 'decay' | 'cylinder' | 'capacitor' }[] = [];
  private pointerDownPos = { x: 0, y: 0 };
  private pointerDownOnCanvas = false;

  // Animation loop
  private rafId = 0;
  private lastFrameTs = 0;
  private lastTelemetryTs = 0;
  private disposed = false;

  // Reusable temp vectors
  private tmpV1 = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpV3 = new THREE.Vector3();
  private tmpV4 = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialParams: DecayExamParams,
    callbacks: DecayFieldCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.solver = new DecayFieldSolver(initialParams);

    this.stage = createStudioStage(container, {
      fov: 32,
      shadowExtent: 14,
      gridSize: 100,
      gridDivisions: 100,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      DECAY_CAMERA_PRESETS,
      'overview',
      {
        minDistance: 3.2,
        maxDistance: 38,
        minHorizontalHalfSpan: 9.4,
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
  }

  private buildApparatus(): void {
    this.clearApparatus();
    const { summary } = this.solver;

    // 1. Shared Laboratory Base Plinth & Nameplate
    const totalW = CYL_LEN + CAP_LEN + 0.6;
    const plinthCenterX = (CAP_LEN - CYL_LEN) / 2;
    const plinthFrontTex = this.trackTex(createPlinthFrontTexture(this.anisotropy));
    const plinthNeutralMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#e5dfd3', roughness: 0.72, metalness: 0.08 })
    );
    const plinthFrontMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: plinthFrontTex, roughness: 0.58, metalness: 0.05 })
    );
    const darkMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#27303d', roughness: 0.48, metalness: 0.45 })
    );
    const brushedAlumMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.34, metalness: 0.72 })
    );

    const footGeo = this.trackGeo(new THREE.BoxGeometry(totalW + 0.2, 0.14, 3.6));
    const foot = new THREE.Mesh(footGeo, darkMetalMat);
    foot.position.set(plinthCenterX, 0.07, 0);
    foot.receiveShadow = true;
    this.apparatusGroup.add(foot);

    const plinthGeo = this.trackGeo(new THREE.BoxGeometry(totalW, 0.42, 3.3));
    const plinth = new THREE.Mesh(plinthGeo, [
      plinthNeutralMat,
      plinthNeutralMat,
      plinthNeutralMat,
      plinthNeutralMat,
      plinthFrontMat,
      plinthNeutralMat,
    ]);
    plinth.position.set(plinthCenterX, 0.35, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.apparatusGroup.add(plinth);

    // Center engraved nameplate on plinth front (strict 1:1 aspect ratio matching texture)
    const plateW = 6.4;
    const plateH = 0.42;
    const nameTex = this.trackTex(createBaseNameplateTexture(plateW, plateH, this.anisotropy));
    const nameGeo = this.trackGeo(new THREE.BoxGeometry(plateW, plateH, 0.06));
    const nameMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: nameTex, roughness: 0.4, metalness: 0.25 })
    );
    const nameplate = new THREE.Mesh(nameGeo, [
      darkMetalMat,
      darkMetalMat,
      darkMetalMat,
      darkMetalMat,
      nameMat,
      darkMetalMat,
    ]);
    nameplate.position.set(plinthCenterX, 0.35, 1.66);
    this.apparatusGroup.add(nameplate);

    // 2. Left Thin-Walled Optical Glass Cylinder (薄壁圆筒, x in [-CYL_LEN, 0])
    const cylGeo = this.trackGeo(
      new THREE.CylinderGeometry(R_CYL, R_CYL, CYL_LEN, 64, 1, true)
    );
    cylGeo.rotateZ(Math.PI / 2);
    const glassMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#e0f2fe',
        roughness: 0.12,
        metalness: 0.05,
        transmission: 0.0,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const cylMesh = new THREE.Mesh(cylGeo, glassMat);
    cylMesh.position.set(-CYL_LEN / 2, Y_AXIS, 0);
    this.apparatusGroup.add(cylMesh);
    this.clickableTargets.push({ mesh: cylMesh, role: 'cylinder' });

    // Metallic rim rings at cylinder left end, middle rib, and junction (x = 0)
    const rimGeo = this.trackGeo(new THREE.TorusGeometry(R_CYL + 0.02, 0.055, 16, 64));
    rimGeo.rotateY(Math.PI / 2);
    [-CYL_LEN, -CYL_LEN / 2, 0].forEach((xPos, idx) => {
      const rim = new THREE.Mesh(rimGeo, idx === 1 ? brushedAlumMat : darkMetalMat);
      rim.position.set(xPos, Y_AXIS, 0);
      rim.castShadow = true;
      this.apparatusGroup.add(rim);
    });

    // Sleek machined cradle pedestals supporting the cylinder
    const cradleH = Y_AXIS - R_CYL - 0.56;
    const cradleGeo = this.trackGeo(new THREE.BoxGeometry(0.32, cradleH, 1.4));
    [-CYL_LEN + 1.1, -1.2].forEach((xPos) => {
      const post = new THREE.Mesh(cradleGeo, brushedAlumMat);
      post.position.set(xPos, 0.56 + cradleH / 2, 0);
      post.castShadow = true;
      this.apparatusGroup.add(post);
    });

    // Uniform Magnetic Field B Arrows inside Cylinder (pointing along -X)
    const fieldBOffsets: [number, number][] = [
      [0.88, 0],
      [-0.88, 0],
      [0, 0.92],
      [0, -0.92],
    ];
    for (const [oy, oz] of fieldBOffsets) {
      const bArrow = createVectorArrow(0x0284c7, 0.42);
      bArrow.setVector(
        new THREE.Vector3(-1.4, Y_AXIS + oy, oz),
        new THREE.Vector3(-1, 0, 0),
        CYL_LEN - 2.6
      );
      this.apparatusGroup.add(bArrow.group);
    }

    // 3. Right Parallel-Plate Capacitor (平行板电容器, x in [0, CAP_LEN])
    const plateThick = 0.16;
    const plateDepth = 2.85;
    const plateGeo = this.trackGeo(new THREE.BoxGeometry(CAP_LEN, plateThick, plateDepth));

    const posFrontTex = this.trackTex(createPlatePolarityTexture('+', this.anisotropy));
    const negFrontTex = this.trackTex(createPlatePolarityTexture('-', this.anisotropy));

    const plateMetalTopMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#b42343', roughness: 0.36, metalness: 0.45 })
    );
    const plateMetalBotMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#2456c4', roughness: 0.36, metalness: 0.45 })
    );
    const posFrontMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: posFrontTex, roughness: 0.35, metalness: 0.3 })
    );
    const negFrontMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: negFrontTex, roughness: 0.35, metalness: 0.3 })
    );

    // Top positive plate (inner lower face strictly at Y = Y_AXIS + R_CYL)
    const topPlate = new THREE.Mesh(plateGeo, [
      plateMetalTopMat,
      plateMetalTopMat,
      plateMetalTopMat,
      plateMetalTopMat,
      posFrontMat,
      plateMetalTopMat,
    ]);
    topPlate.position.set(CAP_LEN / 2, Y_AXIS + R_CYL + plateThick / 2, 0);
    topPlate.castShadow = true;
    topPlate.receiveShadow = true;
    this.apparatusGroup.add(topPlate);
    this.clickableTargets.push({ mesh: topPlate, role: 'capacitor' });

    // Bottom negative plate (inner upper face strictly at Y = Y_AXIS - R_CYL)
    const botPlate = new THREE.Mesh(plateGeo, [
      plateMetalBotMat,
      plateMetalBotMat,
      plateMetalBotMat,
      plateMetalBotMat,
      negFrontMat,
      plateMetalBotMat,
    ]);
    botPlate.position.set(CAP_LEN / 2, Y_AXIS - R_CYL - plateThick / 2, 0);
    botPlate.castShadow = true;
    botPlate.receiveShadow = true;
    this.apparatusGroup.add(botPlate);
    this.clickableTargets.push({ mesh: botPlate, role: 'capacitor' });

    // Dielectric standoff columns connecting capacitor plates to base plinth
    const botStandH = Y_AXIS - R_CYL - plateThick - 0.56;
    const botStandGeo = this.trackGeo(new THREE.CylinderGeometry(0.11, 0.14, botStandH, 16));
    const ceramicMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3, metalness: 0.1 })
    );
    const rearPostH = D_WORLD + plateThick;
    const rearPostGeo = this.trackGeo(new THREE.CylinderGeometry(0.08, 0.08, rearPostH, 14));

    [1.2, CAP_LEN - 1.1].forEach((xPos) => {
      const stand = new THREE.Mesh(botStandGeo, ceramicMat);
      stand.position.set(xPos, 0.56 + botStandH / 2, 0);
      stand.castShadow = true;
      this.apparatusGroup.add(stand);

      // Rear acrylic insulator rod holding upper plate cleanly without obstructing front view
      const rearRod = new THREE.Mesh(rearPostGeo, ceramicMat);
      rearRod.position.set(xPos, Y_AXIS, -plateDepth / 2 + 0.18);
      this.apparatusGroup.add(rearRod);
    });

    // Uniform Electric Field E Arrows between plates (pointing along -Y, placed slightly behind z=0)
    const eCount = 5;
    for (let i = 0; i < eCount; i++) {
      const xPos = ((i + 0.65) / (eCount + 0.3)) * CAP_LEN;
      const eArrow = createVectorArrow(0xd97706, 0.36);
      eArrow.setVector(
        new THREE.Vector3(xPos, Y_AXIS + R_CYL - 0.18, -0.78),
        new THREE.Vector3(0, -1, 0),
        D_WORLD - 0.36
      );
      this.apparatusGroup.add(eArrow.group);
    }

    // 4. Shared Horizontal Centerline & Angle Theta Arc
    const axisPts = [
      new THREE.Vector3(-CYL_LEN - 0.4, Y_AXIS, 0),
      new THREE.Vector3(CAP_LEN + 0.4, Y_AXIS, 0),
    ];
    const axisGeo = this.trackGeo(new THREE.BufferGeometry().setFromPoints(axisPts));
    const axisMat = this.trackMat(
      new THREE.LineDashedMaterial({
        color: '#475569',
        dashSize: 0.22,
        gapSize: 0.14,
        transparent: true,
        opacity: 0.6,
      })
    );
    const axisLine = new THREE.Line(axisGeo, axisMat);
    axisLine.computeLineDistances();
    this.apparatusGroup.add(axisLine);

    // Subtle angle theta sector arc at the decay junction
    const arcPts: THREE.Vector3[] = [];
    const arcR = 0.85;
    for (let i = 0; i <= 24; i++) {
      const ang = (i / 24) * summary.thetaRad;
      arcPts.push(new THREE.Vector3(Math.cos(ang) * arcR, Y_AXIS + Math.sin(ang) * arcR, 0.02));
    }
    const arcGeo = this.trackGeo(new THREE.BufferGeometry().setFromPoints(arcPts));
    const arcMat = this.trackMat(
      new THREE.LineBasicMaterial({ color: '#2563eb', transparent: true, opacity: 0.72 })
    );
    this.apparatusGroup.add(new THREE.Line(arcGeo, arcMat));

    // 5. Stationary Parent U-238 Nucleus Cluster (clickable to trigger decay)
    this.parentNucleusGroup = new THREE.Group();
    this.parentNucleusGroup.position.set(0, Y_AXIS, 0);

    const coreGeo = this.trackGeo(new THREE.SphereGeometry(0.24, 24, 24));
    const coreMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#059669',
        emissive: '#047857',
        emissiveIntensity: 0.35,
        roughness: 0.28,
        metalness: 0.25,
      })
    );
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    this.parentNucleusGroup.add(coreMesh);
    this.clickableTargets.push({ mesh: coreMesh, role: 'decay' });

    // Nucleon cluster beads around U-238 core
    const beadGeo = this.trackGeo(new THREE.SphereGeometry(0.095, 14, 14));
    const protonMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.3, metalness: 0.2 })
    );
    const neutronMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.3, metalness: 0.2 })
    );
    const offsets = [
      [0.18, 0.08, 0.09],
      [-0.17, 0.1, 0.08],
      [0.06, -0.18, 0.11],
      [-0.08, -0.15, -0.12],
      [0.14, -0.04, -0.15],
      [-0.16, 0.04, -0.12],
      [0.02, 0.19, -0.06],
      [-0.04, 0.02, 0.2],
    ];
    offsets.forEach(([ox, oy, oz], idx) => {
      const b = new THREE.Mesh(beadGeo, idx % 2 === 0 ? protonMat : neutronMat);
      b.position.set(ox, oy, oz);
      this.parentNucleusGroup.add(b);
      this.clickableTargets.push({ mesh: b, role: 'decay' });
    });
    this.apparatusGroup.add(this.parentNucleusGroup);

    // Decay burst halo ring
    const flashGeo = this.trackGeo(new THREE.RingGeometry(0.18, 0.28, 32));
    const flashMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      })
    );
    this.decayFlashRing = new THREE.Mesh(flashGeo, flashMat);
    this.decayFlashRing.position.set(0, Y_AXIS, 0.05);
    this.apparatusGroup.add(this.decayFlashRing);

    // 6. Daughter Th-234 & Alpha He-4 Particle Spheres
    const thGeo = this.trackGeo(new THREE.SphereGeometry(0.21, 28, 28));
    const thMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dc2626',
        emissive: '#991b1b',
        emissiveIntensity: 0.28,
        roughness: 0.24,
        metalness: 0.28,
      })
    );
    this.thSphere = new THREE.Mesh(thGeo, thMat);
    this.thSphere.castShadow = true;
    this.apparatusGroup.add(this.thSphere);

    const alphaGeo = this.trackGeo(new THREE.SphereGeometry(0.145, 24, 24));
    const alphaMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        emissive: '#1d4ed8',
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.25,
      })
    );
    this.alphaSphere = new THREE.Mesh(alphaGeo, alphaMat);
    this.alphaSphere.castShadow = true;
    this.apparatusGroup.add(this.alphaSphere);

    // 7. Full Theoretical Dashed Trajectories + Dynamic 3D Glowing Tube Trails
    const { thPoints, alphaPoints } = this.solver.sampleFullTrajectories(TUBE_SEGMENTS);
    this.thSampleTimes = thPoints.map((p) => p.t);
    this.alphaSampleTimes = alphaPoints.map((p) => p.t);

    const thVecs = thPoints.map((p) => toWorldPos(p.x, p.y, p.z, new THREE.Vector3()));
    const alphaVecs = alphaPoints.map((p) => toWorldPos(p.x, p.y, p.z, new THREE.Vector3()));

    // Ghost dashed trajectories
    const thGhostGeo = this.trackGeo(new THREE.BufferGeometry().setFromPoints(thVecs));
    const thGhostMat = this.trackMat(
      new THREE.LineDashedMaterial({
        color: '#be123c',
        dashSize: 0.16,
        gapSize: 0.12,
        transparent: true,
        opacity: 0.32,
      })
    );
    const thGhostLine = new THREE.Line(thGhostGeo, thGhostMat);
    thGhostLine.computeLineDistances();
    this.apparatusGroup.add(thGhostLine);

    const alphaGhostGeo = this.trackGeo(new THREE.BufferGeometry().setFromPoints(alphaVecs));
    const alphaGhostMat = this.trackMat(
      new THREE.LineDashedMaterial({
        color: '#2563eb',
        dashSize: 0.16,
        gapSize: 0.12,
        transparent: true,
        opacity: 0.32,
      })
    );
    const alphaGhostLine = new THREE.Line(alphaGhostGeo, alphaGhostMat);
    alphaGhostLine.computeLineDistances();
    this.apparatusGroup.add(alphaGhostLine);

    // Solid glowing 3D Tube trails revealed smoothly via setDrawRange
    const thCurve = new THREE.CatmullRomCurve3(thVecs);
    this.thTubeGeo = this.trackGeo(
      new THREE.TubeGeometry(thCurve, TUBE_SEGMENTS, 0.044, TUBE_RADIAL, false)
    );
    this.thTubeGeo.setDrawRange(0, 0);
    const thTubeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#be123c',
        emissiveIntensity: 0.25,
        roughness: 0.3,
        metalness: 0.15,
      })
    );
    this.apparatusGroup.add(new THREE.Mesh(this.thTubeGeo, thTubeMat));

    const alphaCurve = new THREE.CatmullRomCurve3(alphaVecs);
    this.alphaTubeGeo = this.trackGeo(
      new THREE.TubeGeometry(alphaCurve, TUBE_SEGMENTS, 0.038, TUBE_RADIAL, false)
    );
    this.alphaTubeGeo.setDrawRange(0, 0);
    const alphaTubeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        emissive: '#1d4ed8',
        emissiveIntensity: 0.28,
        roughness: 0.3,
        metalness: 0.15,
      })
    );
    this.apparatusGroup.add(new THREE.Mesh(this.alphaTubeGeo, alphaTubeMat));

    // 8. Tangency Point Marker Spheres (wall tangency + upper plate tangency)
    const markerGeo = this.trackGeo(new THREE.SphereGeometry(0.11, 20, 20));
    const wallMarkerMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#059669',
        emissive: '#059669',
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.35,
      })
    );
    this.wallTangentMarker = new THREE.Mesh(markerGeo, wallMarkerMat);
    toWorldPos(
      summary.thKeyXD,
      summary.thKeyYD,
      summary.thKeyZD,
      this.wallTangentMarker.position
    );
    this.apparatusGroup.add(this.wallTangentMarker);

    const plateMarkerMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#059669',
        emissive: '#059669',
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.35,
      })
    );
    this.plateTangentMarker = new THREE.Mesh(markerGeo, plateMarkerMat);
    toWorldPos(
      summary.alphaKeyXD,
      Math.min(0.5, summary.alphaPeakYD),
      0,
      this.plateTangentMarker.position
    );
    this.apparatusGroup.add(this.plateTangentMarker);

    // 9. Helper Cross-Section Geometry Group (2R = d/2 cyclotron circle in yz-plane at x = thKeyX)
    this.helperGeometryGroup = new THREE.Group();
    const helperX = summary.thKeyXD * D_WORLD;
    const cylCirclePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      cylCirclePts.push(
        new THREE.Vector3(helperX, Y_AXIS + Math.sin(a) * R_CYL, Math.cos(a) * R_CYL)
      );
    }
    const cylCircleGeo = this.trackGeo(new THREE.BufferGeometry().setFromPoints(cylCirclePts));
    const cylCircleMat = this.trackMat(
      new THREE.LineBasicMaterial({ color: '#64748b', transparent: true, opacity: 0.55 })
    );
    this.helperGeometryGroup.add(new THREE.Line(cylCircleGeo, cylCircleMat));

    // Exact projected cyclotron circle of radius R centered at (0, -R)
    const rWorld = summary.thRadiusD * D_WORLD;
    const cycPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      cycPts.push(
        new THREE.Vector3(
          helperX,
          Y_AXIS + Math.sin(a) * rWorld,
          -rWorld + Math.cos(a) * rWorld
        )
      );
    }
    const cycGeo = this.trackGeo(new THREE.BufferGeometry().setFromPoints(cycPts));
    const cycMat = this.trackMat(
      new THREE.LineBasicMaterial({ color: '#be123c', transparent: true, opacity: 0.85 })
    );
    this.helperGeometryGroup.add(new THREE.Line(cycGeo, cycMat));

    // Diameter bar from center axis (0,0) to wall tangent point (0, -2R)
    const diamPts = [
      new THREE.Vector3(helperX, Y_AXIS, 0),
      new THREE.Vector3(helperX, Y_AXIS, -2 * rWorld),
    ];
    const diamGeo = this.trackGeo(new THREE.BufferGeometry().setFromPoints(diamPts));
    const diamMat = this.trackMat(
      new THREE.LineBasicMaterial({ color: '#059669', transparent: true, opacity: 0.9 })
    );
    this.helperGeometryGroup.add(new THREE.Line(diamGeo, diamMat));

    // Center dot of cyclotron circle
    const cDotGeo = this.trackGeo(new THREE.SphereGeometry(0.06, 14, 14));
    const cDotMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#be123c' }));
    const cDot = new THREE.Mesh(cDotGeo, cDotMat);
    cDot.position.set(helperX, Y_AXIS, -rWorld);
    this.helperGeometryGroup.add(cDot);

    this.helperGeometryGroup.visible = this.showVectors;
    this.apparatusGroup.add(this.helperGeometryGroup);

    // 10. Live 3D Vector Arrows (Velocity + Lorentz / Electric Force)
    this.arrowThV = createVectorArrow(0xbe123c);
    this.arrowThF = createVectorArrow(0x059669);
    this.arrowAlphaV = createVectorArrow(0x2563eb);
    this.arrowAlphaF = createVectorArrow(0xd97706);
    this.apparatusGroup.add(
      this.arrowThV.group,
      this.arrowThF.group,
      this.arrowAlphaV.group,
      this.arrowAlphaF.group
    );
  }

  public updateParams(nextParams: DecayExamParams): void {
    this.solver = new DecayFieldSolver(nextParams);
    this.buildApparatus();
    this.currentTime = Math.min(this.currentTime, this.solver.summary.totalDuration);
    this.applyStateAtTime(this.currentTime, true);
  }

  public setPlaying(playing: boolean): void {
    if (playing && this.currentTime >= this.solver.summary.totalDuration - 0.005) {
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
    if (this.helperGeometryGroup) {
      this.helperGeometryGroup.visible = show;
    }
    this.applyStateAtTime(this.currentTime, false);
  }

  public setCameraPreset(presetId: DecayCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
    // Automatically reveal the cross-section geometry circle in the axial view!
    if (this.helperGeometryGroup) {
      this.helperGeometryGroup.visible = this.showVectors || presetId === 'axial';
    }
  }

  public getSolver(): DecayFieldSolver {
    return this.solver;
  }

  private findTubeSegmentCount(times: number[], t: number): number {
    if (t <= 1e-5) return 0;
    let lo = 0;
    let hi = times.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (times[mid] <= t) lo = mid;
      else hi = mid - 1;
    }
    return Math.min(TUBE_SEGMENTS, lo);
  }

  private applyStateAtTime(t: number, emitTelemetry: boolean): void {
    const state = this.solver.sample(t);
    const { summary } = this.solver;

    // 1. Parent nucleus vs daughter particles visibility
    this.parentNucleusGroup.visible = !state.decayed;
    this.thSphere.visible = state.decayed;
    this.alphaSphere.visible = state.decayed;

    // Brief luminous burst ring on decay
    const flashMat = this.decayFlashRing.material as THREE.MeshBasicMaterial;
    if (state.decayFlash > 0.01) {
      const p = 1 - state.decayFlash;
      const sc = 1 + p * 3.8;
      this.decayFlashRing.scale.set(sc, sc, 1);
      flashMat.opacity = state.decayFlash * 0.8;
    } else {
      flashMat.opacity = 0;
    }

    // 2. Particle 3D positions
    toWorldPos(state.thX, state.thY, state.thZ, this.thSphere.position);
    toWorldPos(state.alphaX, state.alphaY, 0, this.alphaSphere.position);

    // 3. Tube draw ranges (zero allocation 60fps progress reveal)
    const thSegs = this.findTubeSegmentCount(this.thSampleTimes, t);
    this.thTubeGeo.setDrawRange(0, thSegs * TUBE_RADIAL * 6);

    const alphaSegs = this.findTubeSegmentCount(this.alphaSampleTimes, t);
    this.alphaTubeGeo.setDrawRange(0, alphaSegs * TUBE_RADIAL * 6);

    // 4. Tangency markers highlight
    const wallMat = this.wallTangentMarker.material as THREE.MeshStandardMaterial;
    wallMat.opacity = state.thReachedKey ? 0.96 : 0.25;
    this.wallTangentMarker.scale.setScalar(state.thReachedKey ? 1.2 : 0.85);

    const plateMat = this.plateTangentMarker.material as THREE.MeshStandardMaterial;
    plateMat.opacity = state.alphaReachedKey ? 0.96 : 0.25;
    this.plateTangentMarker.scale.setScalar(state.alphaReachedKey ? 1.2 : 0.85);

    // 5. 3D Vectors (Velocity + Lorentz / Electric Force)
    if (this.showVectors && state.decayed) {
      if (state.thActive) {
        this.tmpV1.set(state.thVx, state.thVy, state.thVz);
        this.arrowThV.setVector(this.thSphere.position, this.tmpV1, 1.15);

        this.tmpV2.set(state.thFx, state.thFy, state.thFz);
        this.arrowThF.setVector(this.thSphere.position, this.tmpV2, 0.92);
      } else {
        this.arrowThV.setVisible(false);
        this.arrowThF.setVisible(false);
      }

      if (state.alphaActive) {
        this.tmpV1.set(state.alphaVx, state.alphaVy, 0);
        this.arrowAlphaV.setVector(this.alphaSphere.position, this.tmpV1, 1.2);

        this.tmpV2.set(0, -1, 0);
        this.arrowAlphaF.setVector(this.alphaSphere.position, this.tmpV2, 0.88);
      } else {
        this.arrowAlphaV.setVisible(false);
        this.arrowAlphaF.setVisible(false);
      }
    } else {
      this.arrowThV.setVisible(false);
      this.arrowThF.setVisible(false);
      this.arrowAlphaV.setVisible(false);
      this.arrowAlphaF.setVisible(false);
    }

    // 6. Project 3D anchors for 60fps DOM mini-pills
    const cam = this.stage.camera;
    const el = this.container;

    const decayHint = !state.decayed
      ? projectWorldToScreen(this.tmpV1.set(0, Y_AXIS + 0.65, 0), cam, el)
      : { x: 0, y: 0, visible: false };

    const thTag = state.decayed
      ? projectWorldToScreen(
          this.tmpV1.copy(this.thSphere.position).add(this.tmpV4.set(0, 0.45, 0)),
          cam,
          el
        )
      : { x: 0, y: 0, visible: false };

    const alphaTagOffsetY = state.alphaY > 0.25 ? -0.46 : 0.44;
    const alphaTag = state.decayed
      ? projectWorldToScreen(
          this.tmpV2.copy(this.alphaSphere.position).add(this.tmpV4.set(0, alphaTagOffsetY, 0)),
          cam,
          el
        )
      : { x: 0, y: 0, visible: false };

    const wallTanTag = state.thReachedKey
      ? projectWorldToScreen(
          this.tmpV3
            .copy(this.wallTangentMarker.position)
            .add(this.tmpV4.set(0, -0.78, 0)),
          cam,
          el
        )
      : { x: 0, y: 0, visible: false };

    const plateTanTag = state.alphaReachedKey
      ? projectWorldToScreen(
          this.tmpV3
            .copy(this.plateTangentMarker.position)
            .add(this.tmpV4.set(0, 0.56, 0)),
          cam,
          el
        )
      : { x: 0, y: 0, visible: false };

    const fieldBTag = this.showVectors
      ? projectWorldToScreen(this.tmpV3.set(-CYL_LEN * 0.68, Y_AXIS + R_CYL + 0.42, 0), cam, el)
      : { x: 0, y: 0, visible: false };

    const fieldETag = this.showVectors
      ? projectWorldToScreen(this.tmpV3.set(CAP_LEN * 0.72, Y_AXIS - R_CYL - 0.56, 0), cam, el)
      : { x: 0, y: 0, visible: false };

    const radiusHelperTag =
      this.helperGeometryGroup && this.helperGeometryGroup.visible
        ? projectWorldToScreen(
            this.tmpV3.set(
              summary.thKeyXD * D_WORLD,
              Y_AXIS + summary.thRadiusD * D_WORLD + 0.36,
              -summary.thRadiusD * D_WORLD
            ),
            cam,
            el
          )
        : { x: 0, y: 0, visible: false };

    this.callbacks.onLabels({
      decayHint,
      thTag,
      alphaTag,
      wallTanTag,
      plateTanTag,
      fieldBTag,
      fieldETag,
      radiusHelperTag,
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

  private hitTest(e: PointerEvent): 'decay' | 'cylinder' | 'capacitor' | null {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    const meshes = this.clickableTargets
      .filter((t) => t.mesh.visible && (t.role !== 'decay' || this.parentNucleusGroup.visible))
      .map((t) => t.mesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const found = this.clickableTargets.find((t) => t.mesh === hits[0].object);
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
    if (dist > 6) return;

    const hit = this.hitTest(e);
    if (!hit) return;

    if (hit === 'decay') {
      this.callbacks.onTriggerDecay();
    } else if (hit === 'cylinder') {
      this.callbacks.onFocusPreset('axial');
    } else if (hit === 'capacitor') {
      this.callbacks.onFocusPreset('capacitor');
    }
  };

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, (now - this.lastFrameTs) / 1000);
    this.lastFrameTs = now;

    // Subtle idle rotation for stationary U-238 nucleus before decay
    if (this.parentNucleusGroup.visible) {
      this.parentNucleusGroup.rotation.y += dt * 0.9;
      this.parentNucleusGroup.rotation.x += dt * 0.45;
    }

    let justFinished = false;
    if (this.playing) {
      this.currentTime += dt * this.speed * 1.45;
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
