import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  getContactDistanceM,
  normalizeInitialPositions,
  solveCollisionAtTime,
} from './physics';
import {
  createAirTrackScaleTexture,
  createGliderFaceTexture,
  createNameplateTexture,
} from './textures';
import {
  BUMPER_LEN_M,
  COLLISION_CAMERA_PRESETS,
  CollisionCameraPresetId,
  CollisionConfig,
  CollisionTelemetry,
  GLIDER_LENGTH_M,
  SPRING_REST_LEN_M,
  TRACK_LENGTH_M,
  TRACK_LIMIT_M,
  WORLD_SCALE,
} from './types';

export interface CollisionLabels {
  v1: ProjectedPoint;
  v2: ProjectedPoint;
  springEp: ProjectedPoint;
}

export interface CollisionSceneCallbacks {
  onTelemetry: (telemetry: CollisionTelemetry) => void;
  onLabels: (labels: CollisionLabels) => void;
  onDragPositions: (x1Init: number, x2Init: number) => void;
  onDragVelocity: (which: 1 | 2, value: number) => void;
  onPlaybackEnd: () => void;
  onPauseForDrag: () => void;
}

type DragTarget = 'none' | 'glider1' | 'glider2' | 'vel1' | 'vel2';

const GLIDER_W = GLIDER_LENGTH_M * WORLD_SCALE; // 0.92
const GLIDER_H = 0.44;
const GLIDER_D = 0.68;
const GLIDER_CENTER_Y = 1.12;
const ARROW_Y = 1.78;
const VEL_ARROW_SCALE = 0.36; // world units per m/s

class HelicalSpringCurve extends THREE.Curve<THREE.Vector3> {
  private length: number;
  private coils: number;
  private radius: number;

  constructor(length: number, coils = 9, radius = 0.105) {
    super();
    this.length = Math.max(0.12, length);
    this.coils = coils;
    this.radius = radius;
  }

  getPoint(t: number, optionalTarget = new THREE.Vector3()): THREE.Vector3 {
    const x = -t * this.length; // extends from 0 (right, glider 2 face) to -length (left)
    const endLead = 0.06;
    let r = this.radius;
    if (t < endLead) {
      r = this.radius * (t / endLead);
    } else if (t > 1 - endLead) {
      r = this.radius * ((1 - t) / endLead);
    }
    const angle = t * this.coils * Math.PI * 2;
    const y = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    return optionalTarget.set(x, y, z);
  }
}

export class CollisionScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: CollisionSceneCallbacks;

  private config: CollisionConfig;
  private simTime = 0;
  private playing = false;
  private speed = 1;
  private telemetry: CollisionTelemetry;

  // 3D Groups & Meshes
  private glider1Group = new THREE.Group();
  private glider2Group = new THREE.Group();
  private glider1HitMesh!: THREE.Mesh;
  private glider2HitMesh!: THREE.Mesh;
  private glider1Weights: THREE.Mesh[] = [];
  private glider2Weights: THREE.Mesh[] = [];

  // Mode-specific bumper groups
  private elasticBumpers: THREE.Object3D[] = [];
  private inelasticBumpers: THREE.Object3D[] = [];
  private springAssembly = new THREE.Group();
  private springCoilMesh!: THREE.Mesh;
  private springFreeDisc!: THREE.Mesh;
  private springStrikePlate!: THREE.Mesh;
  private lastSpringLenWorld = -1;

  // Velocity arrow assemblies
  private vel1Group = new THREE.Group();
  private vel1Shaft!: THREE.Mesh;
  private vel1Head!: THREE.Mesh;
  private vel1Handle!: THREE.Mesh;
  private vel1Hitbox!: THREE.Mesh;

  private vel2Group = new THREE.Group();
  private vel2Shaft!: THREE.Mesh;
  private vel2Head!: THREE.Mesh;
  private vel2Handle!: THREE.Mesh;
  private vel2Hitbox!: THREE.Mesh;

  // Interaction & Raycasting
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private dragTarget: DragTarget = 'none';
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragOffsetX = 0;
  private pointerDownInCanvas = false;

  // Animation loop
  private rafId = 0;
  private lastFrameTime = 0;
  private disposed = false;

  private _tmpWorld = new THREE.Vector3();
  private _tmpHit = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialConfig: CollisionConfig,
    callbacks: CollisionSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.telemetry = solveCollisionAtTime(this.config, 0);

    this.stage = createStudioStage(container, {
      fov: 34,
      shadowExtent: 12,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      COLLISION_CAMERA_PRESETS,
      'front',
      {
        minDistance: 5.5,
        maxDistance: 32,
        minHorizontalHalfSpan: 6.8,
      }
    );

    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    this.buildAirTrackBench(maxAniso);
    this.buildGliders(maxAniso);
    this.buildVelocityArrows();

    this.syncWeightPlates();
    this.syncModeVisuals();
    this.applyStateToScene(this.telemetry);
    this.callbacks.onTelemetry(this.telemetry);

    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.animate(this.lastFrameTime);
  }

  private buildAirTrackBench(anisotropy: number): void {
    const bench = new THREE.Group();

    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: '#1e2530',
      roughness: 0.42,
      metalness: 0.55,
    });
    const brushedAluMat = new THREE.MeshStandardMaterial({
      color: '#cfd6df',
      roughness: 0.3,
      metalness: 0.72,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.36,
      metalness: 0.65,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.88,
      metalness: 0.05,
    });

    // 4 machined leveling feet
    const footGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.08, 24);
    const footPositions: [number, number][] = [
      [-5.4, -0.55],
      [5.4, -0.55],
      [-5.4, 0.55],
      [5.4, 0.55],
    ];
    for (const [fx, fz] of footPositions) {
      const foot = new THREE.Mesh(footGeo, rubberMat);
      foot.position.set(fx, 0.04, fz);
      foot.castShadow = true;
      foot.receiveShadow = true;
      bench.add(foot);
    }

    // Heavy lab base
    const baseW = 12.6;
    const baseH = 0.28;
    const baseD = 1.55;
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, baseH, baseD),
      darkAnodizedMat
    );
    baseMesh.position.set(0, 0.08 + baseH / 2, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    bench.add(baseMesh);

    // Subtle machined top trim plate on base
    const trimMesh = new THREE.Mesh(
      new THREE.BoxGeometry(baseW - 0.16, 0.025, baseD - 0.16),
      darkSteelMat
    );
    trimMesh.position.set(0, 0.36 + 0.0125, 0);
    trimMesh.receiveShadow = true;
    bench.add(trimMesh);

    // 1:1 aspect ratio front nameplate plaque (ONLY title: 碰撞实验台)
    const plateW = 2.2;
    const plateH = 0.22;
    const plateTex = createNameplateTexture(plateW, plateH, anisotropy);
    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.35,
        metalness: 0.25,
      })
    );
    plateMesh.position.set(0, 0.22, baseD / 2 + 0.008);
    bench.add(plateMesh);

    // 4 Support pillars connecting base to air-track rail
    const pillarGeo = new THREE.BoxGeometry(0.32, 0.28, 0.62);
    const pillarXs = [-5.0, -1.7, 1.7, 5.0];
    for (const px of pillarXs) {
      const pillar = new THREE.Mesh(pillarGeo, darkSteelMat);
      pillar.position.set(px, 0.36 + 0.14, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      bench.add(pillar);
    }

    // Precision air-track main beam
    const trackW = 12.24;
    const beamH = 0.26;
    const beamD = 0.72;
    const beamMesh = new THREE.Mesh(
      new THREE.BoxGeometry(trackW, beamH, beamD),
      brushedAluMat
    );
    beamMesh.position.set(0, 0.64 + beamH / 2, 0);
    beamMesh.castShadow = true;
    beamMesh.receiveShadow = true;
    bench.add(beamMesh);

    // Prismatic top guide rail ridge
    const ridgeShape = new THREE.Shape();
    ridgeShape.moveTo(-0.24, 0);
    ridgeShape.lineTo(0.24, 0);
    ridgeShape.lineTo(0.11, 0.11);
    ridgeShape.lineTo(-0.11, 0.11);
    ridgeShape.closePath();

    const ridgeGeo = new THREE.ExtrudeGeometry(ridgeShape, {
      depth: trackW - 0.12,
      bevelEnabled: false,
    });
    ridgeGeo.rotateY(Math.PI / 2);
    ridgeGeo.translate(-(trackW - 0.12) / 2, 0.9, 0);
    const ridgeMesh = new THREE.Mesh(ridgeGeo, brushedAluMat);
    ridgeMesh.castShadow = true;
    ridgeMesh.receiveShadow = true;
    bench.add(ridgeMesh);

    // Crisp 4K Centimeter Scale Bar mounted on the front face of the air-track beam
    const scaleW = TRACK_LENGTH_M * WORLD_SCALE; // 12.0
    const scaleH = 0.22;
    const scaleTex = createAirTrackScaleTexture(
      scaleW,
      scaleH,
      TRACK_LENGTH_M,
      anisotropy
    );
    const scaleMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(scaleW, scaleH),
      new THREE.MeshStandardMaterial({
        map: scaleTex,
        roughness: 0.42,
        metalness: 0.12,
      })
    );
    scaleMesh.position.set(0, 0.77, beamD / 2 + 0.008);
    bench.add(scaleMesh);

    // Machined end bumpers at both ends of the air track
    const bracketGeo = new THREE.BoxGeometry(0.16, 0.46, 0.76);
    const cushionGeo = new THREE.BoxGeometry(0.08, 0.24, 0.48);
    for (const dir of [-1, 1] as const) {
      const bracket = new THREE.Mesh(bracketGeo, darkAnodizedMat);
      bracket.position.set(dir * 6.08, 1.03, 0);
      bracket.castShadow = true;
      bench.add(bracket);

      const cushion = new THREE.Mesh(cushionGeo, rubberMat);
      cushion.position.set(dir * 5.96, 1.1, 0);
      cushion.castShadow = true;
      bench.add(cushion);
    }

    this.stage.scene.add(bench);
  }

  private buildSingleGlider(
    label: 'm₁' | 'm₂',
    palette: 'crimson' | 'cobalt',
    anisotropy: number
  ): {
    group: THREE.Group;
    hitMesh: THREE.Mesh;
    weights: THREE.Mesh[];
  } {
    const group = new THREE.Group();
    const baseColor = palette === 'crimson' ? '#be123c' : '#2563eb';

    const faceTex = createGliderFaceTexture(
      GLIDER_W,
      GLIDER_H,
      label,
      palette,
      anisotropy
    );

    const sideMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.34,
      metalness: 0.48,
    });
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.32,
      metalness: 0.38,
    });

    // BoxGeometry material order: +X, -X, +Y, -Y, +Z (front), -Z (back)
    const bodyMaterials = [
      sideMat,
      sideMat,
      sideMat,
      sideMat,
      faceMat,
      faceMat,
    ];

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(GLIDER_W, GLIDER_H, GLIDER_D),
      bodyMaterials
    );
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Subtle anodized skirt flanges straddling the air-track rail
    const skirtMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.38,
      metalness: 0.65,
    });
    const skirtGeo = new THREE.BoxGeometry(GLIDER_W - 0.06, 0.08, 0.06);
    for (const sz of [-0.28, 0.28]) {
      const skirt = new THREE.Mesh(skirtGeo, skirtMat);
      skirt.position.set(0, -GLIDER_H / 2 - 0.02, sz);
      skirt.castShadow = true;
      group.add(skirt);
    }

    // Precision stacked brass mass plates on top of the glider (up to 4 plates reflecting mass)
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a24c',
      roughness: 0.28,
      metalness: 0.78,
    });
    const weights: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(GLIDER_W * 0.64, 0.045, GLIDER_D * 0.56),
        brassMat
      );
      plate.position.set(0, GLIDER_H / 2 + 0.025 + i * 0.048, 0);
      plate.castShadow = true;
      plate.receiveShadow = true;
      group.add(plate);
      weights.push(plate);
    }

    group.position.set(0, GLIDER_CENTER_Y, 0);
    return { group, hitMesh: body, weights };
  }

  private buildGliders(anisotropy: number): void {
    const g1 = this.buildSingleGlider('m₁', 'crimson', anisotropy);
    this.glider1Group = g1.group;
    this.glider1HitMesh = g1.hitMesh;
    this.glider1Weights = g1.weights;

    const g2 = this.buildSingleGlider('m₂', 'cobalt', anisotropy);
    this.glider2Group = g2.group;
    this.glider2HitMesh = g2.hitMesh;
    this.glider2Weights = g2.weights;

    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.16,
      metalness: 0.92,
    });
    const latchMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.55,
      metalness: 0.35,
    });
    const copperRingMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.3,
      metalness: 0.75,
    });

    const bumperWorld = BUMPER_LEN_M * WORLD_SCALE; // 0.10

    // 1. Elastic mode bumpers: polished steel domes on inner faces
    const makeElasticBumper = (dir: 1 | -1) => {
      const holder = new THREE.Group();
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.12, 0.035, 24),
        chromeMat
      );
      collar.rotation.z = Math.PI / 2;
      collar.position.set(dir * (GLIDER_W / 2 + 0.0175), 0, 0);
      holder.add(collar);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        chromeMat
      );
      dome.rotation.z = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      dome.scale.set(1, (bumperWorld - 0.02) / 0.085, 1);
      dome.position.set(dir * (GLIDER_W / 2 + 0.02), 0, 0);
      dome.castShadow = true;
      holder.add(dome);
      return holder;
    };

    const el1 = makeElasticBumper(1);
    const el2 = makeElasticBumper(-1);
    this.glider1Group.add(el1);
    this.glider2Group.add(el2);
    this.elasticBumpers.push(el1, el2);

    // 2. Inelastic mode bumpers: magnetic latch pads
    const makeInelasticPad = (dir: 1 | -1) => {
      const holder = new THREE.Group();
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, bumperWorld, 24),
        latchMat
      );
      pad.rotation.z = Math.PI / 2;
      pad.position.set(dir * (GLIDER_W / 2 + bumperWorld / 2), 0, 0);
      pad.castShadow = true;
      holder.add(pad);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.095, 0.014, 12, 24),
        copperRingMat
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.set(dir * (GLIDER_W / 2 + bumperWorld - 0.006), 0, 0);
      holder.add(ring);
      return holder;
    };

    const in1 = makeInelasticPad(1);
    const in2 = makeInelasticPad(-1);
    this.glider1Group.add(in1);
    this.glider2Group.add(in2);
    this.inelasticBumpers.push(in1, in2);

    // 3. Spring mode: strike plate on Glider 1 + helical coil spring mounted on Glider 2 left face
    this.springStrikePlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125, 0.125, 0.018, 24),
      chromeMat
    );
    this.springStrikePlate.rotation.z = Math.PI / 2;
    this.springStrikePlate.position.set(GLIDER_W / 2 + 0.009, 0, 0);
    this.glider1Group.add(this.springStrikePlate);

    const mountFlange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.025, 24),
      chromeMat
    );
    mountFlange.rotation.z = Math.PI / 2;
    mountFlange.position.set(-0.0125, 0, 0);
    this.springAssembly.add(mountFlange);

    const springMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.88,
    });
    const initLen = SPRING_REST_LEN_M * WORLD_SCALE;
    const initCurve = new HelicalSpringCurve(initLen);
    this.springCoilMesh = new THREE.Mesh(
      new THREE.TubeGeometry(initCurve, 96, 0.017, 8, false),
      springMat
    );
    this.springCoilMesh.castShadow = true;
    this.springAssembly.add(this.springCoilMesh);

    this.springFreeDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.115, 0.022, 24),
      chromeMat
    );
    this.springFreeDisc.rotation.z = Math.PI / 2;
    this.springFreeDisc.position.set(-initLen, 0, 0);
    this.springFreeDisc.castShadow = true;
    this.springAssembly.add(this.springFreeDisc);

    this.springAssembly.position.set(-GLIDER_W / 2, 0, 0);
    this.glider2Group.add(this.springAssembly);
    this.lastSpringLenWorld = initLen;

    this.stage.scene.add(this.glider1Group);
    this.stage.scene.add(this.glider2Group);
  }

  private buildSingleVelocityArrow(colorHex: string): {
    group: THREE.Group;
    shaft: THREE.Mesh;
    head: THREE.Mesh;
    handle: THREE.Mesh;
    hitbox: THREE.Mesh;
  } {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.28,
      metalness: 0.25,
    });

    const shaftGeo = new THREE.CylinderGeometry(0.026, 0.026, 1, 16);
    shaftGeo.rotateZ(-Math.PI / 2);
    const shaft = new THREE.Mesh(shaftGeo, mat);
    shaft.castShadow = true;
    group.add(shaft);

    const headGeo = new THREE.ConeGeometry(0.078, 0.2, 20);
    headGeo.rotateZ(-Math.PI / 2);
    const head = new THREE.Mesh(headGeo, mat);
    head.castShadow = true;
    group.add(head);

    const handle = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 20, 16),
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: colorHex,
        emissiveIntensity: 0.22,
        roughness: 0.2,
        metalness: 0.15,
      })
    );
    handle.castShadow = true;
    group.add(handle);

    // Generous invisible hitbox for effortless velocity dragging
    const hitbox = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    group.add(hitbox);

    group.position.set(0, ARROW_Y, 0);
    this.stage.scene.add(group);
    return { group, shaft, head, handle, hitbox };
  }

  private buildVelocityArrows(): void {
    const a1 = this.buildSingleVelocityArrow('#e11d48');
    this.vel1Group = a1.group;
    this.vel1Shaft = a1.shaft;
    this.vel1Head = a1.head;
    this.vel1Handle = a1.handle;
    this.vel1Hitbox = a1.hitbox;

    const a2 = this.buildSingleVelocityArrow('#2563eb');
    this.vel2Group = a2.group;
    this.vel2Shaft = a2.shaft;
    this.vel2Head = a2.head;
    this.vel2Handle = a2.handle;
    this.vel2Hitbox = a2.hitbox;
  }

  private updateArrowVisual(
    group: THREE.Group,
    shaft: THREE.Mesh,
    head: THREE.Mesh,
    handle: THREE.Mesh,
    hitbox: THREE.Mesh,
    gliderWorldX: number,
    velocity: number
  ): void {
    group.position.set(gliderWorldX, ARROW_Y, 0);
    const mag = Math.abs(velocity);
    if (mag < 0.04) {
      shaft.visible = false;
      head.visible = false;
      handle.position.set(0, 0, 0);
      hitbox.position.set(0, 0, 0);
      return;
    }

    const dir = velocity >= 0 ? 1 : -1;
    const totalLen = Math.max(0.28, mag * VEL_ARROW_SCALE);
    const headLen = 0.2;
    const shaftLen = Math.max(0.08, totalLen - headLen);

    shaft.visible = true;
    head.visible = true;
    shaft.scale.set(shaftLen, 1, 1);
    shaft.position.set(dir * (shaftLen / 2), 0, 0);

    head.rotation.y = dir === 1 ? 0 : Math.PI;
    head.position.set(dir * (shaftLen + headLen / 2), 0, 0);

    const tipX = dir * (shaftLen + headLen);
    handle.position.set(tipX, 0, 0);
    hitbox.position.set(tipX, 0, 0);
  }

  private updateSpringGeometry(springLenWorld: number): void {
    if (Math.abs(springLenWorld - this.lastSpringLenWorld) < 0.002) return;
    this.lastSpringLenWorld = springLenWorld;

    const curve = new HelicalSpringCurve(springLenWorld);
    const nextGeo = new THREE.TubeGeometry(curve, 96, 0.017, 8, false);
    this.springCoilMesh.geometry.dispose();
    this.springCoilMesh.geometry = nextGeo;
    this.springFreeDisc.position.set(-springLenWorld, 0, 0);
  }

  private syncWeightPlates(): void {
    const count1 = Math.min(4, Math.max(0, Math.round((this.config.m1 - 0.5) / 1.1)));
    const count2 = Math.min(4, Math.max(0, Math.round((this.config.m2 - 0.5) / 1.1)));
    this.glider1Weights.forEach((w, idx) => {
      w.visible = idx < count1;
    });
    this.glider2Weights.forEach((w, idx) => {
      w.visible = idx < count2;
    });
  }

  private syncModeVisuals(): void {
    const { mode } = this.config;
    this.elasticBumpers.forEach((b) => {
      b.visible = mode === 'elastic';
    });
    this.inelasticBumpers.forEach((b) => {
      b.visible = mode === 'inelastic';
    });
    this.springAssembly.visible = mode === 'spring';
    this.springStrikePlate.visible = mode === 'spring';
  }

  private applyStateToScene(state: CollisionTelemetry): void {
    const x1World = state.x1 * WORLD_SCALE;
    const x2World = state.x2 * WORLD_SCALE;

    this.glider1Group.position.x = x1World;
    this.glider2Group.position.x = x2World;

    if (this.config.mode === 'spring') {
      const springLenWorld = state.springVisualLen * WORLD_SCALE;
      this.updateSpringGeometry(springLenWorld);
    }

    this.updateArrowVisual(
      this.vel1Group,
      this.vel1Shaft,
      this.vel1Head,
      this.vel1Handle,
      this.vel1Hitbox,
      x1World,
      state.v1
    );
    this.updateArrowVisual(
      this.vel2Group,
      this.vel2Shaft,
      this.vel2Head,
      this.vel2Handle,
      this.vel2Hitbox,
      x2World,
      state.v2
    );
  }

  private emitLabels(): void {
    const x1World = this.telemetry.x1 * WORLD_SCALE;
    const x2World = this.telemetry.x2 * WORLD_SCALE;

    const tip1X = x1World + this.vel1Handle.position.x;
    this._tmpWorld.set(tip1X, ARROW_Y + 0.28, 0);
    const v1Pt = projectWorldToScreen(
      this._tmpWorld,
      this.stage.camera,
      this.container
    );

    const tip2X = x2World + this.vel2Handle.position.x;
    this._tmpWorld.set(tip2X, ARROW_Y + 0.28, 0);
    const v2Pt = projectWorldToScreen(
      this._tmpWorld,
      this.stage.camera,
      this.container
    );

    let springPt: ProjectedPoint = { x: 0, y: 0, visible: false };
    if (
      this.config.mode === 'spring' &&
      this.telemetry.phase === 'contact' &&
      this.telemetry.epSpring > 0.05
    ) {
      const springMidX =
        x2World - GLIDER_W / 2 - (this.telemetry.springVisualLen * WORLD_SCALE) / 2;
      this._tmpWorld.set(springMidX, GLIDER_CENTER_Y + 0.36, 0);
      springPt = projectWorldToScreen(
        this._tmpWorld,
        this.stage.camera,
        this.container
      );
    }

    this.callbacks.onLabels({
      v1: v1Pt,
      v2: v2Pt,
      springEp: springPt,
    });
  }

  // ---- Pointer / Direct 3D Interaction ----

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private chooseDragPlane(yLevel: number): void {
    // Choose horizontal plane when looking from above (top view), vertical Z=0 otherwise
    const camDir = new THREE.Vector3();
    this.stage.camera.getWorldDirection(camDir);
    if (Math.abs(camDir.y) > Math.abs(camDir.z)) {
      this.dragPlane.set(new THREE.Vector3(0, 1, 0), -yLevel);
    } else {
      this.dragPlane.set(new THREE.Vector3(0, 0, 1), 0);
    }
  }

  private intersectDragX(): number | null {
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    if (this.raycaster.ray.intersectPlane(this.dragPlane, this._tmpHit)) {
      return this._tmpHit.x;
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInCanvas = true;
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    const targets = [
      this.vel1Hitbox,
      this.vel2Hitbox,
      this.glider1HitMesh,
      this.glider2HitMesh,
    ];
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return;

    const hitObj = hits[0].object;
    if (hitObj === this.vel1Hitbox) {
      this.dragTarget = 'vel1';
      this.chooseDragPlane(ARROW_Y);
    } else if (hitObj === this.vel2Hitbox) {
      this.dragTarget = 'vel2';
      this.chooseDragPlane(ARROW_Y);
    } else if (hitObj === this.glider1HitMesh) {
      this.dragTarget = 'glider1';
      this.chooseDragPlane(GLIDER_CENTER_Y);
    } else if (hitObj === this.glider2HitMesh) {
      this.dragTarget = 'glider2';
      this.chooseDragPlane(GLIDER_CENTER_Y);
    }

    if (this.dragTarget !== 'none') {
      this.cameraRig.setEnabled(false);
      this.playing = false;
      this.simTime = 0;
      this.callbacks.onPauseForDrag();
      this.telemetry = solveCollisionAtTime(this.config, 0);
      this.applyStateToScene(this.telemetry);
      this.callbacks.onTelemetry(this.telemetry);

      const hitX = this.intersectDragX();
      if (hitX !== null) {
        if (this.dragTarget === 'glider1') {
          this.dragOffsetX = this.telemetry.x1 * WORLD_SCALE - hitX;
        } else if (this.dragTarget === 'glider2') {
          this.dragOffsetX = this.telemetry.x2 * WORLD_SCALE - hitX;
        }
      }
      this.stage.renderer.domElement.style.cursor = 'grabbing';
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);

    if (this.dragTarget === 'none') {
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
      const hits = this.raycaster.intersectObjects(
        [
          this.vel1Hitbox,
          this.vel2Hitbox,
          this.glider1HitMesh,
          this.glider2HitMesh,
        ],
        false
      );
      this.stage.renderer.domElement.style.cursor =
        hits.length > 0 ? 'grab' : 'default';
      return;
    }

    const hitX = this.intersectDragX();
    if (hitX === null) return;

    const dContact = getContactDistanceM(this.config.mode);
    const minSep = dContact + 0.08;
    const { x1Init, x2Init } = normalizeInitialPositions(this.config);

    if (this.dragTarget === 'glider1') {
      const targetM = (hitX + this.dragOffsetX) / WORLD_SCALE;
      const clampedX1 = Math.max(
        -TRACK_LIMIT_M,
        Math.min(x2Init - minSep, Math.round(targetM * 20) / 20)
      );
      if (Math.abs(clampedX1 - this.config.x1Init) >= 0.01) {
        this.config = { ...this.config, x1Init: clampedX1 };
        this.telemetry = solveCollisionAtTime(this.config, 0);
        this.applyStateToScene(this.telemetry);
        this.callbacks.onTelemetry(this.telemetry);
        this.callbacks.onDragPositions(clampedX1, x2Init);
      }
    } else if (this.dragTarget === 'glider2') {
      const targetM = (hitX + this.dragOffsetX) / WORLD_SCALE;
      const clampedX2 = Math.max(
        x1Init + minSep,
        Math.min(TRACK_LIMIT_M, Math.round(targetM * 20) / 20)
      );
      if (Math.abs(clampedX2 - this.config.x2Init) >= 0.01) {
        this.config = { ...this.config, x2Init: clampedX2 };
        this.telemetry = solveCollisionAtTime(this.config, 0);
        this.applyStateToScene(this.telemetry);
        this.callbacks.onTelemetry(this.telemetry);
        this.callbacks.onDragPositions(x1Init, clampedX2);
      }
    } else if (this.dragTarget === 'vel1') {
      const originX = x1Init * WORLD_SCALE;
      const rawV = (hitX - originX) / VEL_ARROW_SCALE;
      const snapped = Math.max(-4.0, Math.min(6.0, Math.round(rawV * 10) / 10));
      if (Math.abs(snapped - this.config.v1) >= 0.05) {
        this.config = { ...this.config, v1: snapped };
        this.telemetry = solveCollisionAtTime(this.config, 0);
        this.applyStateToScene(this.telemetry);
        this.callbacks.onTelemetry(this.telemetry);
        this.callbacks.onDragVelocity(1, snapped);
      }
    } else if (this.dragTarget === 'vel2') {
      const originX = x2Init * WORLD_SCALE;
      const rawV = (hitX - originX) / VEL_ARROW_SCALE;
      const snapped = Math.max(-4.0, Math.min(4.0, Math.round(rawV * 10) / 10));
      if (Math.abs(snapped - this.config.v2) >= 0.05) {
        this.config = { ...this.config, v2: snapped };
        this.telemetry = solveCollisionAtTime(this.config, 0);
        this.applyStateToScene(this.telemetry);
        this.callbacks.onTelemetry(this.telemetry);
        this.callbacks.onDragVelocity(2, snapped);
      }
    }
  };

  private onPointerUp = (): void => {
    if (!this.pointerDownInCanvas) return;
    this.pointerDownInCanvas = false;

    if (this.dragTarget !== 'none') {
      this.dragTarget = 'none';
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'default';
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

  // ---- Public API ----

  public updateConfig(next: CollisionConfig): void {
    this.config = { ...next };
    this.syncWeightPlates();
    this.syncModeVisuals();
    this.telemetry = solveCollisionAtTime(this.config, this.simTime);
    if (this.simTime > this.telemetry.duration) {
      this.simTime = this.telemetry.duration;
      this.telemetry = solveCollisionAtTime(this.config, this.simTime);
    }
    this.applyStateToScene(this.telemetry);
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setPlayback(playing: boolean, speed: number): void {
    this.speed = speed;
    if (playing && this.simTime >= this.telemetry.duration - 1e-3) {
      this.simTime = 0;
    }
    this.playing = playing;
  }

  public seekTime(t: number): void {
    this.simTime = Math.max(0, Math.min(t, this.telemetry.duration));
    this.telemetry = solveCollisionAtTime(this.config, this.simTime);
    this.applyStateToScene(this.telemetry);
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setCameraPreset(presetId: CollisionCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.playing) {
      this.simTime += dt * this.speed;
      if (this.simTime >= this.telemetry.duration) {
        this.simTime = this.telemetry.duration;
        this.playing = false;
        this.telemetry = solveCollisionAtTime(this.config, this.simTime);
        this.applyStateToScene(this.telemetry);
        this.callbacks.onTelemetry(this.telemetry);
        this.callbacks.onPlaybackEnd();
      } else {
        this.telemetry = solveCollisionAtTime(this.config, this.simTime);
        this.applyStateToScene(this.telemetry);
        this.callbacks.onTelemetry(this.telemetry);
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
