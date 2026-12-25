import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { clampConfig, solveDynamicEquilibrium } from './physics';
import {
  createBaseNameplateTexture,
  createMastScaleTexture,
  createProtractorDialTexture,
} from './textures';
import {
  CIRCLE_MAX_PHI,
  CIRCLE_MIN_PHI,
  DYNAMIC_EQ_CAMERA_PRESETS,
  DynamicEqCameraPresetId,
  DynamicEqConfig,
  DynamicEqTelemetry,
  TRIANGLE_MAX_THETA,
  TRIANGLE_MIN_THETA,
} from './types';

const SCALE = 2.15; // 1 physical meter = 2.15 world units
const BASE_TOP_Y = 0.36;
const SPHERE_CENTER_Y = BASE_TOP_Y + 0.04;
const BALL_RADIUS = 0.24;
const CIRCLE_CENTER_Y = 3.3;
const RING_RADIUS = 2.22;
const FORCE_SCALE = 0.075; // world units per Newton

export interface DynamicEqLabels {
  /** Mode 1: Similar Triangle labels */
  pulleyO: ProjectedPoint;
  centerC: ProjectedPoint;
  forceN: ProjectedPoint;
  forceT: ProjectedPoint;
  forceG: ProjectedPoint;
  /** Mode 2: Dynamic Circle labels */
  anchorM: ProjectedPoint;
  anchorN: ProjectedPoint;
  forceF1: ProjectedPoint;
  forceF2: ProjectedPoint;
  forceGCircle: ProjectedPoint;
}

export interface DynamicEqCallbacks {
  onTelemetry: (telemetry: DynamicEqTelemetry) => void;
  onLabels: (labels: DynamicEqLabels) => void;
  onConfigDrag: (patch: Partial<DynamicEqConfig>) => void;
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
    metalness: 0.2,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.036, 0.036, 1, 16);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.095, 0.26, 18);
  headGeo.translate(0, 0.13, 0);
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

      const headLen = Math.min(0.26, length * 0.42);
      const shaftLen = Math.max(0.02, length - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.26, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

function orientCylinderBetween(
  mesh: THREE.Mesh,
  a: THREE.Vector3,
  b: THREE.Vector3,
  upVec: THREE.Vector3,
  dirVec: THREE.Vector3
): void {
  dirVec.subVectors(b, a);
  const len = dirVec.length();
  if (len < 1e-4) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  mesh.position.copy(a).addScaledVector(dirVec, 0.5);
  mesh.scale.set(1, len, 1);
  dirVec.multiplyScalar(1 / len);
  mesh.quaternion.setFromUnitVectors(upVec, dirVec);
}

const HIDDEN_PT: ProjectedPoint = { x: 0, y: 0, visible: false };

type DragTarget = 'none' | 'triangle-ball' | 'circle-arm';

export class DynamicEquilibriumScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: DynamicEqConfig;
  private callbacks: DynamicEqCallbacks;
  private telemetry: DynamicEqTelemetry;

  // Mode root groups
  private triangleGroup = new THREE.Group();
  private circleGroup = new THREE.Group();

  // Mode 1: Similar Triangle apparatus
  private domeMesh!: THREE.Mesh;
  private domeCollar!: THREE.Mesh;
  private pulleyAssembly = new THREE.Group();
  private triBallGroup = new THREE.Group();
  private triBallMat!: THREE.MeshStandardMaterial;
  private triHaloRing!: THREE.Mesh;
  private cordOB!: THREE.Mesh;
  private cordTail!: THREE.Mesh;
  private triProofGroup = new THREE.Group();
  private strutOC!: THREE.Mesh;
  private strutCB!: THREE.Mesh;
  private triFillMesh!: THREE.Mesh;
  private arrowTriN!: SculptedArrow;
  private arrowTriT!: SculptedArrow;
  private arrowTriG!: SculptedArrow;

  // Mode 2: Dynamic Circle apparatus
  private circleBallGroup = new THREE.Group();
  private circleBallMat!: THREE.MeshStandardMaterial;
  private circleHaloRing!: THREE.Mesh;
  private anchorMGroup = new THREE.Group();
  private anchorNGroup = new THREE.Group();
  private anchorMMat!: THREE.MeshStandardMaterial;
  private anchorNMat!: THREE.MeshStandardMaterial;
  private cordOM!: THREE.Mesh;
  private cordON!: THREE.Mesh;
  private sectorArcMesh!: THREE.Mesh;
  private arrowCirF1!: SculptedArrow;
  private arrowCirF2!: SculptedArrow;
  private arrowCirG!: SculptedArrow;

  // Hitboxes & drag state
  private triHitTargets: THREE.Object3D[] = [];
  private cirHitTargets: THREE.Object3D[] = [];
  private dragTarget: DragTarget = 'none';
  private hoveredTarget: DragTarget = 'none';
  private pointerDownOnCanvas = false;
  private dragStartAngleRad = 0;
  private dragStartPhiDeg = 0;

  // Raycaster & scratch vectors
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private hitPoint = new THREE.Vector3();
  private upVec = new THREE.Vector3(0, 1, 0);
  private dirVec = new THREE.Vector3();
  private tempA = new THREE.Vector3();
  private tempB = new THREE.Vector3();
  private tempC = new THREE.Vector3();

  // Loop & lifecycle
  private rafId = 0;
  private lastTime = performance.now();
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: DynamicEqConfig,
    callbacks: DynamicEqCallbacks
  ) {
    this.container = container;
    this.config = clampConfig(initialConfig);
    this.callbacks = callbacks;
    this.telemetry = solveDynamicEquilibrium(this.config);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 9,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      DYNAMIC_EQ_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.5,
        maxDistance: 28,
        minPolarAngle: 0.15,
        maxPolarAngle: Math.PI * 0.49,
        minHorizontalHalfSpan: 4.4,
      }
    );

    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    this.buildBase(maxAniso);
    this.buildTriangleApparatus(maxAniso);
    this.buildCircleApparatus(maxAniso);

    this.stage.scene.add(this.triangleGroup, this.circleGroup);

    this.syncGeometry();
    this.bindEvents();
    this.animate();
  }

  private buildBase(maxAniso: number): void {
    const baseGroup = new THREE.Group();

    const baseW = 7.4;
    const baseH = BASE_TOP_Y;
    const baseD = 2.6;

    const baseGeo = new RoundedBoxGeometry(baseW, baseH, baseD, 4, 0.05);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#e5e9f0',
      roughness: 0.42,
      metalness: 0.16,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = baseH / 2;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    baseGroup.add(baseMesh);

    // Subtle dark anodized top inlay strip
    const trimGeo = new THREE.BoxGeometry(baseW - 0.18, 0.025, baseD - 0.18);
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.35,
      metalness: 0.35,
    });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.y = baseH + 0.008;
    trim.receiveShadow = true;
    baseGroup.add(trim);

    // Dedicated 1:1 aspect-ratio front nameplate plaque (ONLY title: 动态平衡实验仪)
    const plaqueW = 2.2;
    const plaqueH = 0.24;
    const plaqueTex = createBaseNameplateTexture(plaqueW, plaqueH, maxAniso);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.35,
        metalness: 0.25,
      })
    );
    plaque.position.set(0, baseH / 2, baseD / 2 + 0.006);
    baseGroup.add(plaque);

    this.stage.scene.add(baseGroup);
  }

  private buildTriangleApparatus(maxAniso: number): void {
    // Smooth hemispherical dome (scaled dynamically to R * SCALE - BALL_RADIUS)
    const domeGeo = new THREE.SphereGeometry(1, 64, 40, 0, Math.PI * 2, 0, Math.PI / 2);
    const domeMat = new THREE.MeshPhysicalMaterial({
      color: '#dce6f2',
      roughness: 0.16,
      metalness: 0.08,
      transmission: 0.25,
      transparent: true,
      opacity: 0.92,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    this.domeMesh = new THREE.Mesh(domeGeo, domeMat);
    this.domeMesh.position.set(0, SPHERE_CENTER_Y, 0);
    this.domeMesh.castShadow = true;
    this.domeMesh.receiveShadow = true;
    this.triangleGroup.add(this.domeMesh);

    // Precision dark anodized equatorial base collar
    const collarGeo = new THREE.TorusGeometry(1, 0.025, 16, 64);
    collarGeo.rotateX(Math.PI / 2);
    this.domeCollar = new THREE.Mesh(
      collarGeo,
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.35,
        metalness: 0.65,
      })
    );
    this.domeCollar.position.set(0, SPHERE_CENTER_Y, 0);
    this.triangleGroup.add(this.domeCollar);

    // Center C marker dot on front
    const centerDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 20, 20),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3, metalness: 0.5 })
    );
    centerDot.position.set(0, SPHERE_CENTER_Y, 0.04);
    this.triangleGroup.add(centerDot);

    // Rear precision support mast with 1:1 height scale strip
    const mastZ = -0.82;
    const mastH = 6.1;
    const mastMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, mastH, 0.18),
      new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.32,
        metalness: 0.72,
      })
    );
    mastMesh.position.set(0, BASE_TOP_Y + mastH / 2, mastZ);
    mastMesh.castShadow = true;
    this.triangleGroup.add(mastMesh);

    // 1:1 scale ruler strip mounted on the front face of the mast
    const scaleW = 0.22;
    const scaleH = 2.6 * SCALE;
    const mastScaleTex = createMastScaleTexture(scaleW, scaleH, 2.6, maxAniso);
    const scaleStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(scaleW, scaleH),
      new THREE.MeshStandardMaterial({
        map: mastScaleTex,
        roughness: 0.4,
        metalness: 0.2,
      })
    );
    scaleStrip.position.set(0, SPHERE_CENTER_Y + scaleH / 2, mastZ + 0.095);
    this.triangleGroup.add(scaleStrip);

    // Pulley assembly (moves vertically with H)
    const armLen = Math.abs(mastZ);
    const cantilever = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, armLen, 16),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3, metalness: 0.75 })
    );
    cantilever.rotation.x = Math.PI / 2;
    cantilever.position.set(0, 0, -armLen / 2);
    this.pulleyAssembly.add(cantilever);

    // Brass pulley wheel at O(0, 0, 0) in local coords
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.08, 32),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.25, metalness: 0.8 })
    );
    wheel.rotation.x = Math.PI / 2;
    wheel.castShadow = true;
    this.pulleyAssembly.add(wheel);

    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.8 })
    );
    axle.rotation.x = Math.PI / 2;
    this.pulleyAssembly.add(axle);

    this.triangleGroup.add(this.pulleyAssembly);

    // Left-side winch spool on base for realistic cord routing
    const winch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.24, 24),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.7 })
    );
    winch.rotation.x = Math.PI / 2;
    winch.position.set(-2.5, BASE_TOP_Y + 0.18, 0);
    winch.castShadow = true;
    this.triangleGroup.add(winch);

    // Draggable metallic ball B
    this.triBallMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.22,
      metalness: 0.52,
    });
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 36, 28),
      this.triBallMat
    );
    ballMesh.castShadow = true;
    this.triBallGroup.add(ballMesh);

    // Hover/drag magnetic ring
    this.triHaloRing = new THREE.Mesh(
      new THREE.TorusGeometry(BALL_RADIUS + 0.08, 0.022, 14, 40),
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        roughness: 0.25,
        metalness: 0.3,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.triBallGroup.add(this.triHaloRing);

    // Generous invisible hitbox for effortless mouse/touch grabbing
    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS * 2.1, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.triBallGroup.add(hitSphere);
    this.triHitTargets.push(ballMesh, hitSphere);
    this.triangleGroup.add(this.triBallGroup);

    // 3D braided cords
    const cordGeo = new THREE.CylinderGeometry(0.024, 0.024, 1, 12);
    const cordMat = new THREE.MeshStandardMaterial({
      color: '#1e40af',
      roughness: 0.5,
      metalness: 0.12,
    });
    this.cordOB = new THREE.Mesh(cordGeo, cordMat);
    this.cordOB.castShadow = true;
    this.cordTail = new THREE.Mesh(
      cordGeo,
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.55, metalness: 0.15 })
    );
    this.triangleGroup.add(this.cordOB, this.cordTail);

    // Similar triangle geometric overlay ΔCBO
    const strutGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 10);
    this.strutOC = new THREE.Mesh(
      strutGeo,
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, transparent: true, opacity: 0.55 })
    );
    this.strutCB = new THREE.Mesh(
      strutGeo,
      new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.4, transparent: true, opacity: 0.72 })
    );
    const triFillGeo = new THREE.BufferGeometry();
    triFillGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(9), 3)
    );
    this.triFillMesh = new THREE.Mesh(
      triFillGeo,
      new THREE.MeshBasicMaterial({
        color: '#10b981',
        transparent: true,
        opacity: 0.11,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.triProofGroup.add(this.strutOC, this.strutCB, this.triFillMesh);
    this.triangleGroup.add(this.triProofGroup);

    // 3D Force Arrows
    this.arrowTriN = createSculptedArrow(0x059669); // Emerald N
    this.arrowTriT = createSculptedArrow(0x2563eb); // Blue T
    this.arrowTriG = createSculptedArrow(0x0f172a); // Slate mg
    this.triangleGroup.add(this.arrowTriN.group, this.arrowTriT.group, this.arrowTriG.group);
  }

  private buildCircleApparatus(maxAniso: number): void {
    // Rear vertical pedestal supporting the circular protractor ring
    const standZ = -0.58;
    const standH = CIRCLE_CENTER_Y - BASE_TOP_Y;
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, standH, 24),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.32, metalness: 0.74 })
    );
    stand.position.set(0, BASE_TOP_Y + standH / 2, standZ);
    stand.castShadow = true;
    this.circleGroup.add(stand);

    const hubArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, Math.abs(standZ) - 0.18, 20),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.7 })
    );
    hubArm.rotation.x = Math.PI / 2;
    hubArm.position.set(0, CIRCLE_CENTER_Y, standZ / 2 - 0.08);
    this.circleGroup.add(hubArm);

    // 2K 1:1 square Protractor Dial right behind the cords
    const dialSize = RING_RADIUS * 2.28;
    const dialTex = createProtractorDialTexture(dialSize, dialSize, maxAniso);
    const dialPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(dialSize, dialSize),
      new THREE.MeshStandardMaterial({
        map: dialTex,
        transparent: true,
        roughness: 0.4,
        metalness: 0.12,
        depthWrite: false,
      })
    );
    dialPlane.position.set(0, CIRCLE_CENTER_Y, -0.16);
    this.circleGroup.add(dialPlane);

    // Outer anodized circular track ring
    const ringMesh = new THREE.Mesh(
      new THREE.TorusGeometry(RING_RADIUS, 0.055, 20, 80),
      new THREE.MeshStandardMaterial({
        color: '#475569',
        roughness: 0.3,
        metalness: 0.75,
      })
    );
    ringMesh.position.set(0, CIRCLE_CENTER_Y, 0);
    ringMesh.castShadow = true;
    this.circleGroup.add(ringMesh);

    // Rigid brass sector arc connecting M and N (locked angle α)
    this.sectorArcMesh = new THREE.Mesh(
      new THREE.TorusGeometry(RING_RADIUS, 0.072, 16, 64, (120 * Math.PI) / 180),
      new THREE.MeshStandardMaterial({
        color: '#d97706',
        roughness: 0.28,
        metalness: 0.78,
      })
    );
    this.sectorArcMesh.position.set(0, CIRCLE_CENTER_Y, 0);
    this.circleGroup.add(this.sectorArcMesh);
    this.cirHitTargets.push(this.sectorArcMesh);

    // Anchor clamp M (left cord F1, rose accent)
    this.anchorMMat = new THREE.MeshStandardMaterial({
      color: '#be123c',
      roughness: 0.28,
      metalness: 0.45,
    });
    const knobM = new THREE.Mesh(new THREE.SphereGeometry(0.145, 24, 20), this.anchorMMat);
    knobM.castShadow = true;
    const hitM = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 14, 14),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.anchorMGroup.add(knobM, hitM);
    this.cirHitTargets.push(knobM, hitM);
    this.circleGroup.add(this.anchorMGroup);

    // Anchor clamp N (right cord F2, blue accent)
    this.anchorNMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.28,
      metalness: 0.45,
    });
    const knobN = new THREE.Mesh(new THREE.SphereGeometry(0.145, 24, 20), this.anchorNMat);
    knobN.castShadow = true;
    const hitN = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 14, 14),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.anchorNGroup.add(knobN, hitN);
    this.cirHitTargets.push(knobN, hitN);
    this.circleGroup.add(this.anchorNGroup);

    // Hanging metallic ball at O (also draggable to rotate φ)
    this.circleBallMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.22,
      metalness: 0.65,
    });
    const centerBall = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 36, 28),
      this.circleBallMat
    );
    centerBall.castShadow = true;
    this.circleHaloRing = new THREE.Mesh(
      new THREE.TorusGeometry(BALL_RADIUS + 0.08, 0.022, 14, 40),
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        roughness: 0.25,
        metalness: 0.3,
        transparent: true,
        opacity: 0.0,
      })
    );
    const hitCenter = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS * 2.2, 14, 14),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.circleBallGroup.add(centerBall, this.circleHaloRing, hitCenter);
    this.circleBallGroup.position.set(0, CIRCLE_CENTER_Y, 0);
    this.cirHitTargets.push(centerBall, hitCenter);
    this.circleGroup.add(this.circleBallGroup);

    // Two taut 3D braided cords OM and ON
    const cordGeo = new THREE.CylinderGeometry(0.026, 0.026, 1, 12);
    this.cordOM = new THREE.Mesh(
      cordGeo,
      new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.45, metalness: 0.15 })
    );
    this.cordON = new THREE.Mesh(
      cordGeo,
      new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.45, metalness: 0.15 })
    );
    this.circleGroup.add(this.cordOM, this.cordON);

    // 3D Force Arrows at O
    this.arrowCirF1 = createSculptedArrow(0xbe123c); // Rose F1
    this.arrowCirF2 = createSculptedArrow(0x2563eb); // Blue F2
    this.arrowCirG = createSculptedArrow(0x0f172a); // Slate mg
    this.circleGroup.add(this.arrowCirF1.group, this.arrowCirF2.group, this.arrowCirG.group);
  }

  public updateConfig(nextConfig: DynamicEqConfig): void {
    const prevAlpha = this.config.alphaDeg;
    this.config = clampConfig(nextConfig);
    this.telemetry = solveDynamicEquilibrium(this.config);

    if (Math.abs(prevAlpha - this.config.alphaDeg) > 0.01) {
      this.sectorArcMesh.geometry.dispose();
      this.sectorArcMesh.geometry = new THREE.TorusGeometry(
        RING_RADIUS,
        0.072,
        16,
        64,
        (this.config.alphaDeg * Math.PI) / 180
      );
    }

    this.syncGeometry();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setCameraPreset(presetId: DynamicEqCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private syncGeometry(): void {
    const isTriangle = this.config.mode === 'triangle';
    this.triangleGroup.visible = isTriangle;
    this.circleGroup.visible = !isTriangle;

    if (isTriangle) {
      const tri = this.telemetry.triangle;
      const domeSurfaceR = Math.max(0.5, tri.R * SCALE - BALL_RADIUS);
      this.domeMesh.scale.setScalar(domeSurfaceR);
      this.domeCollar.scale.setScalar(domeSurfaceR);

      const pulleyY = SPHERE_CENTER_Y + tri.H * SCALE;
      this.pulleyAssembly.position.set(0, pulleyY, 0);

      const ballX = tri.ballX * SCALE;
      const ballY = SPHERE_CENTER_Y + tri.ballY * SCALE;
      this.triBallGroup.position.set(ballX, ballY, 0);

      // Cord OB & tail cord to left winch
      this.tempA.set(ballX, ballY, 0);
      this.tempB.set(0, pulleyY, 0);
      orientCylinderBetween(this.cordOB, this.tempA, this.tempB, this.upVec, this.dirVec);

      this.tempC.set(-2.5, BASE_TOP_Y + 0.18, 0);
      orientCylinderBetween(this.cordTail, this.tempB, this.tempC, this.upVec, this.dirVec);

      // Geometric triangle ΔCBO overlay
      this.triProofGroup.visible = this.config.showForces;
      if (this.config.showForces) {
        const ptC = new THREE.Vector3(0, SPHERE_CENTER_Y, 0.03);
        const ptO = new THREE.Vector3(0, pulleyY, 0.03);
        const ptB = new THREE.Vector3(ballX, ballY, 0.03);
        orientCylinderBetween(this.strutOC, ptC, ptO, this.upVec, this.dirVec);
        orientCylinderBetween(this.strutCB, ptC, ptB, this.upVec, this.dirVec);

        const posAttr = this.triFillMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, ptC.x, ptC.y, 0.01);
        posAttr.setXYZ(1, ptO.x, ptO.y, 0.01);
        posAttr.setXYZ(2, ptB.x, ptB.y, 0.01);
        posAttr.needsUpdate = true;
      }

      // 3D Force arrows on ball B
      if (this.config.showForces) {
        const origin = this.tempA.set(ballX, ballY, 0.04);
        this.arrowTriN.setVector(
          origin,
          this.tempB.set(tri.normalDir[0], tri.normalDir[1], 0),
          tri.supportN * FORCE_SCALE
        );
        this.arrowTriT.setVector(
          origin,
          this.tempB.set(tri.tensionDir[0], tri.tensionDir[1], 0),
          tri.tensionT * FORCE_SCALE
        );
        this.arrowTriG.setVector(
          origin,
          this.tempB.set(0, -1, 0),
          tri.weightN * FORCE_SCALE
        );
      } else {
        this.arrowTriN.setVisible(false);
        this.arrowTriT.setVisible(false);
        this.arrowTriG.setVisible(false);
      }
    } else {
      const cir = this.telemetry.circle;
      const origin = this.tempC.set(0, CIRCLE_CENTER_Y, 0);

      const mPos = this.tempA.set(
        cir.f1Dir[0] * RING_RADIUS,
        CIRCLE_CENTER_Y + cir.f1Dir[1] * RING_RADIUS,
        0
      );
      const nPos = this.tempB.set(
        cir.f2Dir[0] * RING_RADIUS,
        CIRCLE_CENTER_Y + cir.f2Dir[1] * RING_RADIUS,
        0
      );

      this.anchorMGroup.position.copy(mPos);
      this.anchorNGroup.position.copy(nPos);

      // Rotate sector arc so it spans cleanly from N (angle = 90° - φ) to M (angle = 90° - φ + α)
      const startAngleRad = ((90 - cir.phiDeg) * Math.PI) / 180;
      this.sectorArcMesh.rotation.z = startAngleRad;

      orientCylinderBetween(this.cordOM, origin, mPos, this.upVec, this.dirVec);
      orientCylinderBetween(this.cordON, origin, nPos, this.upVec, this.dirVec);

      if (this.config.showForces) {
        const fOrigin = this.tempA.set(0, CIRCLE_CENTER_Y, 0.04);
        this.arrowCirF1.setVector(
          fOrigin,
          this.tempB.set(cir.f1Dir[0], cir.f1Dir[1], 0),
          cir.f1N * FORCE_SCALE
        );
        this.arrowCirF2.setVector(
          fOrigin,
          this.tempB.set(cir.f2Dir[0], cir.f2Dir[1], 0),
          cir.f2N * FORCE_SCALE
        );
        this.arrowCirG.setVector(
          fOrigin,
          this.tempB.set(0, -1, 0),
          cir.weightN * FORCE_SCALE
        );
      } else {
        this.arrowCirF1.setVisible(false);
        this.arrowCirF2.setVisible(false);
        this.arrowCirG.setVisible(false);
      }
    }
  }

  private projectLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const isTriangle = this.config.mode === 'triangle';
    const showF = this.config.showForces;

    if (isTriangle) {
      const tri = this.telemetry.triangle;
      const ballX = tri.ballX * SCALE;
      const ballY = SPHERE_CENTER_Y + tri.ballY * SCALE;
      const pulleyY = SPHERE_CENTER_Y + tri.H * SCALE;

      const nLen = tri.supportN * FORCE_SCALE + 0.32;
      const tLen = tri.tensionT * FORCE_SCALE + 0.32;
      const gLen = tri.weightN * FORCE_SCALE + 0.32;

      this.callbacks.onLabels({
        pulleyO: projectWorldToScreen(this.tempA.set(-0.34, pulleyY + 0.14, 0), cam, el),
        centerC: projectWorldToScreen(this.tempA.set(-0.28, SPHERE_CENTER_Y + 0.04, 0.1), cam, el),
        forceN: showF
          ? projectWorldToScreen(
              this.tempA.set(ballX + tri.normalDir[0] * nLen, ballY + tri.normalDir[1] * nLen, 0.06),
              cam,
              el
            )
          : HIDDEN_PT,
        forceT: showF
          ? projectWorldToScreen(
              this.tempA.set(
                ballX + tri.tensionDir[0] * tLen + 0.18,
                ballY + tri.tensionDir[1] * tLen + 0.12,
                0.06
              ),
              cam,
              el
            )
          : HIDDEN_PT,
        forceG: showF
          ? projectWorldToScreen(this.tempA.set(ballX + 0.12, ballY - gLen, 0.06), cam, el)
          : HIDDEN_PT,
        anchorM: HIDDEN_PT,
        anchorN: HIDDEN_PT,
        forceF1: HIDDEN_PT,
        forceF2: HIDDEN_PT,
        forceGCircle: HIDDEN_PT,
      });
    } else {
      const cir = this.telemetry.circle;
      const f1Len = Math.max(0.45, cir.f1N * FORCE_SCALE) + 0.34;
      const f2Len = Math.max(0.45, cir.f2N * FORCE_SCALE) + 0.34;
      const gLen = cir.weightN * FORCE_SCALE + 0.34;

      this.callbacks.onLabels({
        pulleyO: HIDDEN_PT,
        centerC: HIDDEN_PT,
        forceN: HIDDEN_PT,
        forceT: HIDDEN_PT,
        forceG: HIDDEN_PT,
        anchorM: projectWorldToScreen(
          this.tempA.set(
            cir.f1Dir[0] * (RING_RADIUS + 0.32),
            CIRCLE_CENTER_Y + cir.f1Dir[1] * (RING_RADIUS + 0.32),
            0.06
          ),
          cam,
          el
        ),
        anchorN: projectWorldToScreen(
          this.tempA.set(
            cir.f2Dir[0] * (RING_RADIUS + 0.32),
            CIRCLE_CENTER_Y + cir.f2Dir[1] * (RING_RADIUS + 0.32),
            0.06
          ),
          cam,
          el
        ),
        forceF1:
          showF && cir.f1N > 0.25
            ? projectWorldToScreen(
                this.tempA.set(cir.f1Dir[0] * f1Len, CIRCLE_CENTER_Y + cir.f1Dir[1] * f1Len, 0.06),
                cam,
                el
              )
            : HIDDEN_PT,
        forceF2:
          showF && cir.f2N > 0.25
            ? projectWorldToScreen(
                this.tempA.set(cir.f2Dir[0] * f2Len, CIRCLE_CENTER_Y + cir.f2Dir[1] * f2Len, 0.06),
                cam,
                el
              )
            : HIDDEN_PT,
        forceGCircle: showF
          ? projectWorldToScreen(this.tempA.set(0.18, CIRCLE_CENTER_Y - gLen, 0.06), cam, el)
          : HIDDEN_PT,
      });
    }
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastTarget(): DragTarget {
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    if (this.config.mode === 'triangle') {
      const hits = this.raycaster.intersectObjects(this.triHitTargets, false);
      return hits.length > 0 ? 'triangle-ball' : 'none';
    }
    const hits = this.raycaster.intersectObjects(this.cirHitTargets, false);
    return hits.length > 0 ? 'circle-arm' : 'none';
  }

  private updateHoverVisuals(): void {
    const dom = this.stage.renderer.domElement;
    const active = this.dragTarget !== 'none' ? this.dragTarget : this.hoveredTarget;

    if (this.dragTarget !== 'none') {
      dom.style.cursor = 'grabbing';
    } else if (this.hoveredTarget !== 'none') {
      dom.style.cursor = 'grab';
    } else {
      dom.style.cursor = 'default';
    }

    const triHighlight = active === 'triangle-ball';
    (this.triHaloRing.material as THREE.MeshStandardMaterial).opacity = triHighlight ? 0.72 : 0;
    this.triBallMat.emissive.setHex(triHighlight ? 0x3b1212 : 0x000000);

    const cirHighlight = active === 'circle-arm';
    (this.circleHaloRing.material as THREE.MeshStandardMaterial).opacity = cirHighlight ? 0.72 : 0;
    this.anchorMMat.emissive.setHex(cirHighlight ? 0x3b0f1b : 0x000000);
    this.anchorNMat.emissive.setHex(cirHighlight ? 0x10224a : 0x000000);
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.updatePointerNdc(e);
    const hit = this.raycastTarget();
    if (hit === 'none') return;

    this.dragTarget = hit;
    this.cameraRig.setEnabled(false);

    if (hit === 'circle-arm') {
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.hitPoint)) {
        this.dragStartAngleRad = Math.atan2(
          this.hitPoint.x,
          this.hitPoint.y - CIRCLE_CENTER_Y
        );
        this.dragStartPhiDeg = this.config.phiDeg;
      }
    }

    this.stage.renderer.domElement.setPointerCapture(e.pointerId);
    this.updateHoverVisuals();
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);

    if (this.dragTarget === 'none') {
      const nextHover = this.raycastTarget();
      if (nextHover !== this.hoveredTarget) {
        this.hoveredTarget = nextHover;
        this.updateHoverVisuals();
      }
      return;
    }

    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    if (!this.raycaster.ray.intersectPlane(this.dragPlane, this.hitPoint)) return;

    if (this.dragTarget === 'triangle-ball') {
      const dx = Math.max(0.05, this.hitPoint.x);
      const dy = Math.max(0.05, this.hitPoint.y - SPHERE_CENTER_Y);
      const rawTheta = (Math.atan2(dx, dy) * 180) / Math.PI;
      const clampedTheta = Math.max(
        TRIANGLE_MIN_THETA,
        Math.min(TRIANGLE_MAX_THETA, Math.round(rawTheta * 2) / 2)
      );
      if (Math.abs(clampedTheta - this.config.thetaDeg) >= 0.25) {
        this.config = clampConfig({ ...this.config, thetaDeg: clampedTheta });
        this.telemetry = solveDynamicEquilibrium(this.config);
        this.syncGeometry();
        this.callbacks.onTelemetry(this.telemetry);
        this.callbacks.onConfigDrag({ thetaDeg: clampedTheta });
      }
    } else if (this.dragTarget === 'circle-arm') {
      const currAngle = Math.atan2(
        this.hitPoint.x,
        this.hitPoint.y - CIRCLE_CENTER_Y
      );
      let deltaRad = currAngle - this.dragStartAngleRad;
      if (deltaRad > Math.PI) deltaRad -= Math.PI * 2;
      if (deltaRad < -Math.PI) deltaRad += Math.PI * 2;
      const maxPhi = Math.min(CIRCLE_MAX_PHI, this.config.alphaDeg - 8);
      const nextPhi = Math.max(
        CIRCLE_MIN_PHI,
        Math.min(maxPhi, Math.round((this.dragStartPhiDeg + (deltaRad * 180) / Math.PI) * 2) / 2)
      );
      if (Math.abs(nextPhi - this.config.phiDeg) >= 0.25) {
        this.config = clampConfig({ ...this.config, phiDeg: nextPhi });
        this.telemetry = solveDynamicEquilibrium(this.config);
        this.syncGeometry();
        this.callbacks.onTelemetry(this.telemetry);
        this.callbacks.onConfigDrag({ phiDeg: nextPhi });
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (this.dragTarget !== 'none') {
      this.dragTarget = 'none';
      this.cameraRig.setEnabled(true);
      try {
        this.stage.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was not active
      }
      this.updateHoverVisuals();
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

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.projectLabels();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.stage.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if ('map' in m && m.map instanceof THREE.Texture) {
            m.map.dispose();
          }
          m.dispose();
        });
      }
    });

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
