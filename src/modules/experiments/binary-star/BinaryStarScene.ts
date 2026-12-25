import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { clampSeparation, solveBinaryStar, starVisualRadius } from './physics';
import {
  createOrbitalDialTexture,
  createOrreryNameplateTexture,
  createStarHaloTexture,
  createStarSurfaceTexture,
} from './textures';
import {
  BINARY_STAR_CAMERA_PRESETS,
  BinaryStarCameraPresetId,
  BinaryStarConfig,
  BinaryStarTelemetry,
} from './types';

const AU_SCALE = 1.0; // 1 AU = 1.0 world unit
const DIAL_RADIUS = 5.4; // comfortably encloses max r = 4.8 AU
const TABLE_TOP_Y = 0.52;
const ORBIT_Y = 1.2;
const DASH_COUNT = 26;

export interface BinaryStarLabels {
  starA: ProjectedPoint;
  starB: ProjectedPoint;
  comO: ProjectedPoint;
  forceA: ProjectedPoint;
  forceB: ProjectedPoint;
  velA: ProjectedPoint;
  velB: ProjectedPoint;
}

export interface BinaryStarCallbacks {
  onTelemetry: (telemetry: BinaryStarTelemetry) => void;
  onLabels: (labels: BinaryStarLabels) => void;
  onConfigDrag: (patch: Partial<BinaryStarConfig>) => void;
  onTogglePlay: () => void;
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
    metalness: 0.16,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 16);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);
  shaft.castShadow = true;

  const headGeo = new THREE.ConeGeometry(0.095, 0.26, 18);
  headGeo.translate(0, 0.13, 0);
  const head = new THREE.Mesh(headGeo, mat);
  head.castShadow = true;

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

type DragTarget = 'none' | 'starA' | 'starB';

export class BinaryStarScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: BinaryStarConfig;
  private telemetry: BinaryStarTelemetry;
  private callbacks: BinaryStarCallbacks;

  private theta = 0.52; // initial pleasing diagonal phase
  private rafId = 0;
  private lastTime = 0;
  private disposed = false;

  // Star A & Star B assemblies
  private starAGroup = new THREE.Group();
  private starBGroup = new THREE.Group();
  private starAMesh!: THREE.Mesh;
  private starBMesh!: THREE.Mesh;
  private starAHalo!: THREE.Sprite;
  private starBHalo!: THREE.Sprite;
  private starAHitbox!: THREE.Mesh;
  private starBHitbox!: THREE.Mesh;
  private starADropPin!: THREE.Mesh;
  private starBDropPin!: THREE.Mesh;
  private starAFootprint!: THREE.Mesh;
  private starBFootprint!: THREE.Mesh;
  private dragRingA!: THREE.Mesh;
  private dragRingB!: THREE.Mesh;

  // Dynamic concentric orbital rings
  private orbitRingA!: THREE.Mesh;
  private orbitRingB!: THREE.Mesh;
  private dialRingA!: THREE.Mesh;
  private dialRingB!: THREE.Mesh;
  private lastR1 = -1;
  private lastR2 = -1;

  // Dashed connecting line through O
  private dashMeshes: THREE.Mesh[] = [];

  // 3D Sculpted force & velocity vectors
  private forceArrowA!: SculptedArrow;
  private forceArrowB!: SculptedArrow;
  private velArrowA!: SculptedArrow;
  private velArrowB!: SculptedArrow;

  // Pointer & drag state
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private orbitPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ORBIT_Y);
  private pointerDownOnCanvas = false;
  private pointerDownClient = { x: 0, y: 0 };
  private dragTarget: DragTarget = 'none';
  private hoveredTarget: DragTarget = 'none';

  // Reusable scratch vectors (zero per-frame allocations)
  private posA = new THREE.Vector3();
  private posB = new THREE.Vector3();
  private dirAtoB = new THREE.Vector3();
  private dirBtoA = new THREE.Vector3();
  private tanA = new THREE.Vector3();
  private tanB = new THREE.Vector3();
  private tempVec = new THREE.Vector3();
  private tempVec2 = new THREE.Vector3();
  private upAxis = new THREE.Vector3(0, 1, 0);

  constructor(
    container: HTMLElement,
    initialConfig: BinaryStarConfig,
    callbacks: BinaryStarCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.telemetry = solveBinaryStar(this.config);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 35,
      shadowExtent: 9.5,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      BINARY_STAR_CAMERA_PRESETS,
      'oblique',
      {
        minDistance: 4.5,
        maxDistance: 28,
        minPolarAngle: 0.05,
        maxPolarAngle: Math.PI * 0.47,
        minHorizontalHalfSpan: 6.2,
      }
    );

    this.buildOrreryTable();
    this.buildCenterOfMass();
    this.buildOrbitRings();
    this.buildDashedConnector();
    this.buildStars();
    this.buildVectors();

    this.syncOrbitalRadii();
    this.syncStarVisualScales();
    this.updateStarKinematics();
    this.callbacks.onTelemetry(this.telemetry);

    this.bindEvents();
    this.lastTime = performance.now();
    this.animate();
  }

  private buildOrreryTable(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const tableGroup = new THREE.Group();

    // Lower matte dark anodized plinth foot
    const lowerPlinthMat = new THREE.MeshStandardMaterial({
      color: '#2d3748',
      roughness: 0.45,
      metalness: 0.52,
    });
    const lowerPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(DIAL_RADIUS + 0.34, DIAL_RADIUS + 0.5, 0.24, 96),
      lowerPlinthMat
    );
    lowerPlinth.position.y = 0.12;
    lowerPlinth.receiveShadow = true;
    lowerPlinth.castShadow = true;
    tableGroup.add(lowerPlinth);

    // Upper brushed satin aluminum housing
    const upperBodyMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.32,
      metalness: 0.65,
    });
    const upperBody = new THREE.Mesh(
      new THREE.CylinderGeometry(DIAL_RADIUS + 0.16, DIAL_RADIUS + 0.28, 0.28, 96),
      upperBodyMat
    );
    upperBody.position.y = 0.38;
    upperBody.receiveShadow = true;
    upperBody.castShadow = true;
    tableGroup.add(upperBody);

    // Machined brass bezel collar around the orbital dial
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c99b44',
      roughness: 0.26,
      metalness: 0.85,
    });
    const brassBezel = new THREE.Mesh(
      new THREE.TorusGeometry(DIAL_RADIUS + 0.04, 0.055, 20, 128),
      brassMat
    );
    brassBezel.rotation.x = Math.PI / 2;
    brassBezel.position.y = TABLE_TOP_Y + 0.01;
    brassBezel.castShadow = true;
    tableGroup.add(brassBezel);

    // 2K 1:1 square radial distance dial disc
    const dialTex = createOrbitalDialTexture(DIAL_RADIUS / AU_SCALE, maxAniso);
    const dialMat = new THREE.MeshStandardMaterial({
      map: dialTex,
      roughness: 0.58,
      metalness: 0.04,
    });
    const dialDisc = new THREE.Mesh(new THREE.CircleGeometry(DIAL_RADIUS, 96), dialMat);
    dialDisc.rotation.x = -Math.PI / 2;
    dialDisc.position.y = TABLE_TOP_Y + 0.004;
    dialDisc.receiveShadow = true;
    tableGroup.add(dialDisc);

    // Front angled nameplate mount with strictly 1:1 aspect ratio plaque ("双星运动演示仪")
    const plaqueW = 2.6;
    const plaqueH = 0.42;
    const nameplateGroup = new THREE.Group();
    nameplateGroup.position.set(0, 0.25, DIAL_RADIUS + 0.32);
    nameplateGroup.rotation.x = -0.32;

    const frameMesh = new THREE.Mesh(
      new RoundedBoxGeometry(plaqueW + 0.12, plaqueH + 0.1, 0.08, 4, 0.02),
      brassMat
    );
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    nameplateGroup.add(frameMesh);

    const plaqueTex = createOrreryNameplateTexture(plaqueW, plaqueH, maxAniso);
    const plaqueMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.38,
        metalness: 0.22,
      })
    );
    plaqueMesh.position.z = 0.042;
    nameplateGroup.add(plaqueMesh);

    tableGroup.add(nameplateGroup);
    this.stage.scene.add(tableGroup);
  }

  private buildCenterOfMass(): void {
    const comGroup = new THREE.Group();

    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a246',
      roughness: 0.22,
      metalness: 0.88,
    });

    // Brass base collar on the dial at O
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.06, 32), brassMat);
    collar.position.y = TABLE_TOP_Y + 0.03;
    collar.castShadow = true;
    comGroup.add(collar);

    // Fine vertical brass spindle from dial center up to ORBIT_Y
    const spindleHeight = ORBIT_Y - TABLE_TOP_Y;
    const spindle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.026, spindleHeight, 20),
      brassMat
    );
    spindle.position.y = TABLE_TOP_Y + spindleHeight * 0.5;
    spindle.castShadow = true;
    comGroup.add(spindle);

    // Central brass Common Center of Mass sphere O
    const comCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 32, 32),
      new THREE.MeshStandardMaterial({
        color: '#eab308',
        emissive: '#b45309',
        emissiveIntensity: 0.28,
        roughness: 0.2,
        metalness: 0.85,
      })
    );
    comCore.position.y = ORBIT_Y;
    comCore.castShadow = true;
    comGroup.add(comCore);

    // Horizontal brass equatorial marker ring around O
    const comRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.014, 14, 48), brassMat);
    comRing.rotation.x = Math.PI / 2;
    comRing.position.y = ORBIT_Y;
    comGroup.add(comRing);

    this.stage.scene.add(comGroup);
  }

  private buildOrbitRings(): void {
    const ringMatA = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      emissive: '#f43f5e',
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    });
    const ringMatB = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      emissive: '#3b82f6',
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    });

    this.orbitRingA = new THREE.Mesh(new THREE.TorusGeometry(1, 0.018, 16, 128), ringMatA);
    this.orbitRingA.rotation.x = Math.PI / 2;
    this.orbitRingA.position.y = ORBIT_Y;
    this.stage.scene.add(this.orbitRingA);

    this.orbitRingB = new THREE.Mesh(new THREE.TorusGeometry(2, 0.018, 16, 128), ringMatB);
    this.orbitRingB.rotation.x = Math.PI / 2;
    this.orbitRingB.position.y = ORBIT_Y;
    this.stage.scene.add(this.orbitRingB);

    const dialRingMatA = new THREE.MeshBasicMaterial({
      color: '#e11d48',
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    });
    const dialRingMatB = new THREE.MeshBasicMaterial({
      color: '#2563eb',
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    });

    this.dialRingA = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.02, 128), dialRingMatA);
    this.dialRingA.rotation.x = -Math.PI / 2;
    this.dialRingA.position.y = TABLE_TOP_Y + 0.012;
    this.stage.scene.add(this.dialRingA);

    this.dialRingB = new THREE.Mesh(new THREE.RingGeometry(1.98, 2.02, 128), dialRingMatB);
    this.dialRingB.rotation.x = -Math.PI / 2;
    this.dialRingB.position.y = TABLE_TOP_Y + 0.012;
    this.stage.scene.add(this.dialRingB);
  }

  private buildDashedConnector(): void {
    const dashGeo = new THREE.CylinderGeometry(0.016, 0.016, 1, 10);
    const dashMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.4,
      metalness: 0.45,
      transparent: true,
      opacity: 0.78,
    });

    for (let i = 0; i < DASH_COUNT; i++) {
      const m = new THREE.Mesh(dashGeo, dashMat);
      m.visible = false;
      this.dashMeshes.push(m);
      this.stage.scene.add(m);
    }
  }

  private buildStars(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    // Star A (m1): warm crimson-gold luminous star
    const texA = createStarSurfaceTexture('warm', maxAniso);
    this.starAMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 36),
      new THREE.MeshStandardMaterial({
        map: texA,
        emissive: '#f59e0b',
        emissiveMap: texA,
        emissiveIntensity: 0.58,
        roughness: 0.35,
        metalness: 0.05,
      })
    );
    this.starAMesh.castShadow = true;
    this.starAGroup.add(this.starAMesh);

    this.starAHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createStarHaloTexture('rgba(251, 146, 60, 0.65)', 'rgba(225, 29, 72, 0.18)'),
        transparent: true,
        depthWrite: false,
      })
    );
    this.starAGroup.add(this.starAHalo);

    this.dragRingA = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.045, 14, 48),
      new THREE.MeshBasicMaterial({
        color: '#e11d48',
        transparent: true,
        opacity: 0.65,
      })
    );
    this.dragRingA.rotation.x = Math.PI / 2;
    this.dragRingA.visible = false;
    this.starAGroup.add(this.dragRingA);

    this.starAHitbox = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.starAGroup.add(this.starAHitbox);
    this.stage.scene.add(this.starAGroup);

    // Star B (m2): bright cobalt-white luminous star
    const texB = createStarSurfaceTexture('cool', maxAniso);
    this.starBMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 36),
      new THREE.MeshStandardMaterial({
        map: texB,
        emissive: '#60a5fa',
        emissiveMap: texB,
        emissiveIntensity: 0.62,
        roughness: 0.32,
        metalness: 0.05,
      })
    );
    this.starBMesh.castShadow = true;
    this.starBGroup.add(this.starBMesh);

    this.starBHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createStarHaloTexture('rgba(147, 197, 253, 0.72)', 'rgba(37, 99, 235, 0.18)'),
        transparent: true,
        depthWrite: false,
      })
    );
    this.starBGroup.add(this.starBHalo);

    this.dragRingB = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.045, 14, 48),
      new THREE.MeshBasicMaterial({
        color: '#2563eb',
        transparent: true,
        opacity: 0.65,
      })
    );
    this.dragRingB.rotation.x = Math.PI / 2;
    this.dragRingB.visible = false;
    this.starBGroup.add(this.dragRingB);

    this.starBHitbox = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.starBGroup.add(this.starBHitbox);
    this.stage.scene.add(this.starBGroup);

    // Slender translucent drop pins & dial footprints connecting stars to the radial scale below
    const pinH = ORBIT_Y - TABLE_TOP_Y;
    const pinGeo = new THREE.CylinderGeometry(0.01, 0.01, pinH, 10);
    this.starADropPin = new THREE.Mesh(
      pinGeo,
      new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.38 })
    );
    this.starBDropPin = new THREE.Mesh(
      pinGeo,
      new THREE.MeshBasicMaterial({ color: '#2563eb', transparent: true, opacity: 0.38 })
    );
    this.stage.scene.add(this.starADropPin, this.starBDropPin);

    const footGeo = new THREE.CircleGeometry(0.09, 24);
    this.starAFootprint = new THREE.Mesh(
      footGeo,
      new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.7 })
    );
    this.starAFootprint.rotation.x = -Math.PI / 2;
    this.starAFootprint.position.y = TABLE_TOP_Y + 0.015;

    this.starBFootprint = new THREE.Mesh(
      footGeo,
      new THREE.MeshBasicMaterial({ color: '#2563eb', transparent: true, opacity: 0.7 })
    );
    this.starBFootprint.rotation.x = -Math.PI / 2;
    this.starBFootprint.position.y = TABLE_TOP_Y + 0.015;
    this.stage.scene.add(this.starAFootprint, this.starBFootprint);
  }

  private buildVectors(): void {
    // Equal-length mutual gravitational attraction arrows F (emerald green)
    this.forceArrowA = createSculptedArrow(0x059669);
    this.forceArrowB = createSculptedArrow(0x059669);
    // Tangent velocity arrows v1 (crimson) & v2 (cobalt)
    this.velArrowA = createSculptedArrow(0xbe123c);
    this.velArrowB = createSculptedArrow(0x2563eb);

    this.stage.scene.add(
      this.forceArrowA.group,
      this.forceArrowB.group,
      this.velArrowA.group,
      this.velArrowB.group
    );
  }

  private syncOrbitalRadii(): void {
    const r1World = this.telemetry.r1 * AU_SCALE;
    const r2World = this.telemetry.r2 * AU_SCALE;

    if (Math.abs(r1World - this.lastR1) > 1e-4) {
      this.lastR1 = r1World;
      this.orbitRingA.geometry.dispose();
      this.orbitRingA.geometry = new THREE.TorusGeometry(Math.max(0.08, r1World), 0.018, 16, 128);
      this.dialRingA.geometry.dispose();
      this.dialRingA.geometry = new THREE.RingGeometry(
        Math.max(0.04, r1World - 0.025),
        r1World + 0.025,
        128
      );
    }

    if (Math.abs(r2World - this.lastR2) > 1e-4) {
      this.lastR2 = r2World;
      this.orbitRingB.geometry.dispose();
      this.orbitRingB.geometry = new THREE.TorusGeometry(Math.max(0.08, r2World), 0.018, 16, 128);
      this.dialRingB.geometry.dispose();
      this.dialRingB.geometry = new THREE.RingGeometry(
        Math.max(0.04, r2World - 0.025),
        r2World + 0.025,
        128
      );
    }
  }

  private syncStarVisualScales(): void {
    const radA = starVisualRadius(this.config.m1);
    const radB = starVisualRadius(this.config.m2);

    this.starAMesh.scale.setScalar(radA);
    this.starAHalo.scale.setScalar(radA * 3.4);
    this.dragRingA.scale.setScalar(radA);

    this.starBMesh.scale.setScalar(radB);
    this.starBHalo.scale.setScalar(radB * 3.4);
    this.dragRingB.scale.setScalar(radB);
  }

  private updateStarKinematics(): void {
    const r1 = this.telemetry.r1 * AU_SCALE;
    const r2 = this.telemetry.r2 * AU_SCALE;
    const cosT = Math.cos(this.theta);
    const sinT = Math.sin(this.theta);

    // Star A & Star B strictly opposite across O (0, ORBIT_Y, 0)
    this.posA.set(r1 * cosT, ORBIT_Y, -r1 * sinT);
    this.posB.set(-r2 * cosT, ORBIT_Y, r2 * sinT);

    this.starAGroup.position.copy(this.posA);
    this.starBGroup.position.copy(this.posB);

    // Subtle axial self-rotation of each star
    this.starAMesh.rotation.y = this.theta * 1.4;
    this.starBMesh.rotation.y = -this.theta * 1.8;

    // Update drop pins & radial dial footprints
    const pinMidY = (ORBIT_Y + TABLE_TOP_Y) * 0.5;
    this.starADropPin.position.set(this.posA.x, pinMidY, this.posA.z);
    this.starBDropPin.position.set(this.posB.x, pinMidY, this.posB.z);
    this.starAFootprint.position.set(this.posA.x, TABLE_TOP_Y + 0.015, this.posA.z);
    this.starBFootprint.position.set(this.posB.x, TABLE_TOP_Y + 0.015, this.posB.z);

    // Update dashed connecting line strictly passing through O
    this.dirAtoB.subVectors(this.posB, this.posA);
    const totalLen = this.dirAtoB.length();
    if (totalLen > 1e-4) {
      this.dirAtoB.multiplyScalar(1 / totalLen);
      this.dirBtoA.copy(this.dirAtoB).negate();
    }

    const radA = starVisualRadius(this.config.m1);
    const radB = starVisualRadius(this.config.m2);
    const dashLen = 0.14;
    const dashGap = 0.12;
    const stride = dashLen + dashGap;

    const quat = new THREE.Quaternion().setFromUnitVectors(this.upAxis, this.dirAtoB);
    let idx = 0;
    for (let s = radA + 0.14; s < totalLen - radB - 0.14 && idx < DASH_COUNT; s += stride) {
      const segEnd = Math.min(s + dashLen, totalLen - radB - 0.12);
      const midS = (s + segEnd) * 0.5;
      // Leave clean breathing room around the brass center-of-mass sphere O
      if (Math.abs(midS - r1) < 0.2) continue;
      const segL = segEnd - s;
      if (segL < 0.03) continue;

      const mesh = this.dashMeshes[idx++];
      mesh.visible = true;
      mesh.position.copy(this.posA).addScaledVector(this.dirAtoB, midS);
      mesh.scale.set(1, segL, 1);
      mesh.quaternion.copy(quat);
    }
    for (; idx < DASH_COUNT; idx++) {
      this.dashMeshes[idx].visible = false;
    }

    // Update 3D sculpted vectors (mutual gravity F + tangent velocities v1, v2)
    this.tanA.set(-sinT, 0, -cosT);
    this.tanB.set(sinT, 0, cosT);

    if (this.config.showVectors) {
      const maxForceLen = Math.max(0.55, totalLen * 0.42);
      const forceLen = Math.min(maxForceLen, 0.5 + Math.sqrt(this.telemetry.forceF) * 0.34);

      // Start each gravity arrow cleanly outside the star surface
      this.tempVec.copy(this.posA).addScaledVector(this.dirAtoB, radA + 0.04);
      this.forceArrowA.setVector(this.tempVec, this.dirAtoB, forceLen);

      this.tempVec.copy(this.posB).addScaledVector(this.dirBtoA, radB + 0.04);
      this.forceArrowB.setVector(this.tempVec, this.dirBtoA, forceLen);

      const velLenA = Math.min(2.6, Math.max(0.32, this.telemetry.v1 * 0.38));
      const velLenB = Math.min(2.6, Math.max(0.32, this.telemetry.v2 * 0.38));

      this.tempVec.copy(this.posA).addScaledVector(this.tanA, radA + 0.04);
      this.velArrowA.setVector(this.tempVec, this.tanA, velLenA);

      this.tempVec.copy(this.posB).addScaledVector(this.tanB, radB + 0.04);
      this.velArrowB.setVector(this.tempVec, this.tanB, velLenB);
    } else {
      this.forceArrowA.setVisible(false);
      this.forceArrowB.setVisible(false);
      this.velArrowA.setVisible(false);
      this.velArrowB.setVisible(false);
    }
  }

  private emitProjectedLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const radA = starVisualRadius(this.config.m1);
    const radB = starVisualRadius(this.config.m2);

    this.tempVec.set(this.posA.x, this.posA.y + radA + 0.38, this.posA.z);
    const starA = projectWorldToScreen(this.tempVec, cam, el);

    this.tempVec.set(this.posB.x, this.posB.y + radB + 0.38, this.posB.z);
    const starB = projectWorldToScreen(this.tempVec, cam, el);

    this.tempVec.set(0, ORBIT_Y + 0.34, 0);
    const comO = projectWorldToScreen(this.tempVec, cam, el);

    const hidden: ProjectedPoint = { x: 0, y: 0, visible: false };
    let forceA = hidden;
    let forceB = hidden;
    let velA = hidden;
    let velB = hidden;

    if (this.config.showVectors) {
      const totalLen = this.telemetry.r1 + this.telemetry.r2;
      const maxForceLen = Math.max(0.55, totalLen * 0.42);
      const forceLen = Math.min(maxForceLen, 0.5 + Math.sqrt(this.telemetry.forceF) * 0.34);

      this.tempVec
        .copy(this.posA)
        .addScaledVector(this.dirAtoB, radA + forceLen * 0.62)
        .add(this.tempVec2.set(0, 0.24, 0));
      forceA = projectWorldToScreen(this.tempVec, cam, el);

      this.tempVec
        .copy(this.posB)
        .addScaledVector(this.dirBtoA, radB + forceLen * 0.62)
        .add(this.tempVec2.set(0, 0.24, 0));
      forceB = projectWorldToScreen(this.tempVec, cam, el);

      const velLenA = Math.min(2.6, Math.max(0.32, this.telemetry.v1 * 0.38));
      const velLenB = Math.min(2.6, Math.max(0.32, this.telemetry.v2 * 0.38));

      this.tempVec
        .copy(this.posA)
        .addScaledVector(this.tanA, radA + velLenA + 0.26);
      velA = projectWorldToScreen(this.tempVec, cam, el);

      this.tempVec
        .copy(this.posB)
        .addScaledVector(this.tanB, radB + velLenB + 0.26);
      velB = projectWorldToScreen(this.tempVec, cam, el);
    }

    this.callbacks.onLabels({ starA, starB, comO, forceA, forceB, velA, velB });
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTestStars(): DragTarget {
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    const hits = this.raycaster.intersectObjects([this.starAHitbox, this.starBHitbox], false);
    if (hits.length === 0) return 'none';
    return hits[0].object === this.starAHitbox ? 'starA' : 'starB';
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.pointerDownClient.x = e.clientX;
    this.pointerDownClient.y = e.clientY;

    this.updatePointerNDC(e);
    const hit = this.hitTestStars();
    if (hit !== 'none') {
      this.dragTarget = hit;
      this.cameraRig.setEnabled(false);
      this.dragRingA.visible = hit === 'starA';
      this.dragRingB.visible = hit === 'starB';
      this.stage.renderer.domElement.style.cursor = 'grabbing';
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);

    if (this.dragTarget !== 'none') {
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
      const hitPoint = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.orbitPlane, hitPoint)) {
        const r = Math.hypot(hitPoint.x, hitPoint.z) / AU_SCALE;
        const totalMass = this.config.m1 + this.config.m2;
        const frac =
          this.dragTarget === 'starA'
            ? this.config.m2 / totalMass
            : this.config.m1 / totalMass;

        const newL = clampSeparation(r / Math.max(0.12, frac));
        // Smoothly follow pointer azimuth around O while dragging
        if (r > 0.15) {
          this.theta =
            this.dragTarget === 'starA'
              ? Math.atan2(-hitPoint.z, hitPoint.x)
              : Math.atan2(hitPoint.z, -hitPoint.x);
        }

        if (Math.abs(newL - this.config.separationL) > 1e-3) {
          this.config.separationL = newL;
          this.telemetry = solveBinaryStar(this.config);
          this.syncOrbitalRadii();
          this.callbacks.onTelemetry(this.telemetry);
          this.callbacks.onConfigDrag({ separationL: newL });
        }
        this.updateStarKinematics();
      }
      return;
    }

    // Hover feedback over Star A / Star B
    const hit = this.hitTestStars();
    if (hit !== this.hoveredTarget) {
      this.hoveredTarget = hit;
      this.dragRingA.visible = hit === 'starA';
      this.dragRingB.visible = hit === 'starB';
      this.stage.renderer.domElement.style.cursor = hit !== 'none' ? 'grab' : '';
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const wasDownOnCanvas = this.pointerDownOnCanvas;
    this.pointerDownOnCanvas = false;

    if (this.dragTarget !== 'none') {
      const dist = Math.hypot(
        e.clientX - this.pointerDownClient.x,
        e.clientY - this.pointerDownClient.y
      );
      if (wasDownOnCanvas && dist < 6) {
        this.callbacks.onTogglePlay();
      }
      this.dragTarget = 'none';
      this.cameraRig.setEnabled(true);
      this.dragRingA.visible = this.hoveredTarget === 'starA';
      this.dragRingB.visible = this.hoveredTarget === 'starB';
      this.stage.renderer.domElement.style.cursor = this.hoveredTarget !== 'none' ? 'grab' : '';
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
    window.addEventListener('resize', this.handleResize);
  }

  public updateConfig(nextConfig: BinaryStarConfig): void {
    this.config = { ...nextConfig };
    this.telemetry = solveBinaryStar(this.config);
    this.syncOrbitalRadii();
    this.syncStarVisualScales();
    this.updateStarKinematics();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setCameraPreset(presetId: BinaryStarCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public resetPhase(): void {
    this.theta = 0.52;
    this.updateStarKinematics();
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.config.playing && this.dragTarget === 'none') {
      this.theta = (this.theta + this.telemetry.omega * this.config.timeScale * dt) % (Math.PI * 2);
      this.updateStarKinematics();
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitProjectedLabels();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
