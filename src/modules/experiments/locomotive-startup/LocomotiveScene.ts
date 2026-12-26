import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { sampleLocomotiveAt, solveLocomotiveStartup } from './physics';
import {
  createLocomotiveNameplateTexture,
  createLocomotiveSideTexture,
  createWheelFaceTexture,
} from './textures';
import {
  LOCOMOTIVE_CAMERA_PRESETS,
  LocomotiveCameraPresetId,
  LocomotiveConfig,
  LocomotiveSolution,
  LocomotiveTelemetry,
} from './types';

export interface LocomotiveLabels {
  tractionLabel: ProjectedPoint;
  resistanceLabel: ProjectedPoint;
  speedLabel: ProjectedPoint;
}

export interface LocomotiveSceneCallbacks {
  onTelemetry: (telemetry: LocomotiveTelemetry) => void;
  onLabels: (labels: LocomotiveLabels) => void;
  onSolutionChange?: (solution: LocomotiveSolution) => void;
}

const BASE_LENGTH = 11.6;
const BASE_WIDTH = 2.6;
const BASE_HEIGHT = 0.28;
const RAIL_TOP_Y = 0.42;
const WHEEL_RADIUS = 0.22;
const SLEEPER_SPACING = 0.48;
const SLEEPER_COUNT = 23;
const PYLON_SPACING = 2.4;
const PYLON_COUNT = 5;
const SCROLL_SCALE = 0.34; // world units scrolled per physical meter
const WHEEL_SPIN_SCALE = 1.45; // visual angular rate aligned with scrolling track

interface DynamicArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  dirSign: 1 | -1;
}

function forceToArrowLength(forceN: number): number {
  const raw = 0.36 + 0.94 * Math.pow(Math.max(forceN, 100) / 2000, 0.48);
  return Math.min(3.15, Math.max(0.55, raw));
}

export class LocomotiveScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: LocomotiveSceneCallbacks;

  private config: LocomotiveConfig;
  private solution: LocomotiveSolution;
  private simTime = 0;
  private playing = true;
  private playbackSpeed = 2;

  private locomotiveRoot = new THREE.Group();
  private bodySuspensionGroup = new THREE.Group();
  private clickHitMeshes: THREE.Object3D[] = [];
  private wheels: THREE.Mesh[] = [];
  private sleepers: THREE.Mesh[] = [];
  private pylons: THREE.Group[] = [];

  private tractionArrow!: DynamicArrow;
  private resistanceArrow!: DynamicArrow;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownOnCanvas = false;
  private pointerDownPos = { x: 0, y: 0 };

  private rafId = 0;
  private lastFrameMs = 0;
  private lastTelemetryEmitMs = 0;
  private resizeObserver: ResizeObserver;
  private disposed = false;

  // Reusable projection vectors (zero GC churn)
  private tmpTractionPos = new THREE.Vector3();
  private tmpResistancePos = new THREE.Vector3();
  private tmpSpeedPos = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialConfig: LocomotiveConfig,
    callbacks: LocomotiveSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.solution = solveLocomotiveStartup(this.config);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 33,
      shadowExtent: 12,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      LOCOMOTIVE_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.0,
        maxDistance: 28,
        minHorizontalHalfSpan: 5.2,
      }
    );

    this.buildTrackbed();
    this.buildLocomotive();
    this.buildForceArrows();
    this.bindPointerEvents();

    this.resizeObserver = new ResizeObserver(() => {
      if (this.disposed) return;
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.callbacks.onSolutionChange?.(this.solution);
    this.applyStateAtTime(0, true);

    this.lastFrameMs = performance.now();
    this.animate(this.lastFrameMs);
  }

  private buildTrackbed(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const trackGroup = new THREE.Group();

    // Matte granite-silver laboratory testbed plinth
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#e5e7eb',
      roughness: 0.72,
      metalness: 0.08,
    });
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BASE_LENGTH, BASE_HEIGHT, BASE_WIDTH),
      baseMat
    );
    baseMesh.position.set(0, BASE_HEIGHT / 2, 0);
    baseMesh.receiveShadow = true;
    baseMesh.castShadow = true;
    trackGroup.add(baseMesh);

    // Anodized dark chamfer side trims
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.42,
      metalness: 0.55,
    });
    for (const zSign of [-1, 1]) {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(BASE_LENGTH + 0.04, 0.045, 0.05),
        trimMat
      );
      trim.position.set(0, BASE_HEIGHT - 0.02, zSign * (BASE_WIDTH / 2 + 0.01));
      trackGroup.add(trim);
    }

    // Recessed gravel/concrete ballast bed on top of plinth
    const ballastMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.92,
      metalness: 0.02,
    });
    const ballast = new THREE.Mesh(
      new THREE.BoxGeometry(BASE_LENGTH - 0.24, 0.02, 1.82),
      ballastMat
    );
    ballast.position.set(0, BASE_HEIGHT + 0.01, 0);
    ballast.receiveShadow = true;
    trackGroup.add(ballast);

    // Dedicated 1:1 front nameplate plaque (ONLY model title, no formulas/params)
    const plaqueW = 2.8;
    const plaqueH = 0.21;
    const plaqueTex = createLocomotiveNameplateTexture(plaqueW, plaqueH, maxAniso);
    const plaqueGeo = new THREE.BoxGeometry(plaqueW, plaqueH, 0.024);
    const plaqueSideMat = new THREE.MeshStandardMaterial({
      color: '#1e2531',
      roughness: 0.4,
      metalness: 0.5,
    });
    const plaqueFrontMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.35,
      metalness: 0.25,
    });
    const plaqueMesh = new THREE.Mesh(plaqueGeo, [
      plaqueSideMat,
      plaqueSideMat,
      plaqueSideMat,
      plaqueSideMat,
      plaqueFrontMat,
      plaqueSideMat,
    ]);
    plaqueMesh.position.set(0, BASE_HEIGHT / 2, BASE_WIDTH / 2 + 0.016);
    trackGroup.add(plaqueMesh);

    // Scrolling concrete sleeper ties
    const sleeperGeo = new THREE.BoxGeometry(0.14, 0.055, 1.54);
    const sleeperMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.85,
      metalness: 0.05,
    });
    for (let i = 0; i < SLEEPER_COUNT; i++) {
      const sleeper = new THREE.Mesh(sleeperGeo, sleeperMat);
      sleeper.position.set(0, BASE_HEIGHT + 0.038, 0);
      sleeper.receiveShadow = true;
      sleeper.castShadow = true;
      trackGroup.add(sleeper);
      this.sleepers.push(sleeper);
    }

    // Dual brushed steel I-beam railway rails
    const railMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.24,
      metalness: 0.88,
    });
    const railCrownMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.16,
      metalness: 0.94,
    });
    const railLen = BASE_LENGTH - 0.18;
    for (const zPos of [-0.46, 0.46]) {
      const railFoot = new THREE.Mesh(
        new THREE.BoxGeometry(railLen, 0.022, 0.085),
        railMat
      );
      railFoot.position.set(0, BASE_HEIGHT + 0.075, zPos);
      trackGroup.add(railFoot);

      const railWeb = new THREE.Mesh(
        new THREE.BoxGeometry(railLen, 0.044, 0.032),
        railMat
      );
      railWeb.position.set(0, BASE_HEIGHT + 0.105, zPos);
      trackGroup.add(railWeb);

      const railHead = new THREE.Mesh(
        new THREE.BoxGeometry(railLen, 0.024, 0.058),
        railCrownMat
      );
      railHead.position.set(0, RAIL_TOP_Y - 0.012, zPos);
      railHead.castShadow = true;
      railHead.receiveShadow = true;
      trackGroup.add(railHead);
    }

    // Subtle scrolling distance/catenary posts along back edge for speed perception
    const postMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.4,
      metalness: 0.65,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: '#be123c',
      roughness: 0.35,
      metalness: 0.2,
    });
    for (let i = 0; i < PYLON_COUNT; i++) {
      const pylon = new THREE.Group();
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.03, 0.95, 12),
        postMat
      );
      pole.position.y = 0.475;
      pole.castShadow = true;
      pylon.add(pole);

      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.032, 0.28),
        postMat
      );
      arm.position.set(0, 0.92, 0.12);
      pylon.add(arm);

      const marker = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.12, 0.035),
        capMat
      );
      marker.position.set(0, 0.52, 0.03);
      pylon.add(marker);

      pylon.position.set(0, BASE_HEIGHT, -1.08);
      trackGroup.add(pylon);
      this.pylons.push(pylon);
    }

    this.stage.scene.add(trackGroup);
  }

  private buildLocomotive(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    // Shared materials
    const pearlWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.24,
      metalness: 0.18,
    });
    const roofSilverMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.32,
      metalness: 0.35,
    });
    const darkGlassMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.08,
      metalness: 0.78,
    });
    const crimsonAccentMat = new THREE.MeshStandardMaterial({
      color: '#be123c',
      roughness: 0.28,
      metalness: 0.25,
    });
    const bogieMetalMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.45,
      metalness: 0.72,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.18,
      metalness: 0.92,
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fde047',
      emissiveIntensity: 0.95,
      roughness: 0.15,
    });
    const taillightMat = new THREE.MeshStandardMaterial({
      color: '#f43f5e',
      emissive: '#e11d48',
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });

    // 1. Bogies & Rotating Flanged Wheels (attached to locomotiveRoot so they stay on rails)
    const wheelFaceTex = createWheelFaceTexture(maxAniso);
    const wheelTreadMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.26,
      metalness: 0.88,
    });
    const wheelFaceMat = new THREE.MeshStandardMaterial({
      map: wheelFaceTex,
      roughness: 0.3,
      metalness: 0.65,
    });
    const wheelGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.068, 32);
    const flangeGeo = new THREE.CylinderGeometry(WHEEL_RADIUS + 0.022, WHEEL_RADIUS + 0.022, 0.016, 32);
    const axleGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.98, 16);

    const wheelY = RAIL_TOP_Y + WHEEL_RADIUS;
    const axleXs = [-1.85, -1.25, 0.95, 1.55];

    for (const ax of axleXs) {
      const axle = new THREE.Mesh(axleGeo, bogieMetalMat);
      axle.rotation.x = Math.PI / 2;
      axle.position.set(ax, wheelY, 0);
      this.locomotiveRoot.add(axle);

      for (const zSign of [-1, 1]) {
        const wheel = new THREE.Mesh(wheelGeo, [wheelTreadMat, wheelFaceMat, wheelFaceMat]);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(ax, wheelY, zSign * 0.46);
        wheel.castShadow = true;
        this.locomotiveRoot.add(wheel);
        this.wheels.push(wheel);

        // Inner wheel flange
        const flange = new THREE.Mesh(flangeGeo, wheelTreadMat);
        flange.rotation.x = Math.PI / 2;
        flange.position.set(ax, wheelY, zSign * 0.42);
        this.locomotiveRoot.add(flange);
      }
    }

    // Two bogie frames connecting wheel pairs
    for (const bx of [-1.55, 1.25]) {
      for (const zSign of [-1, 1]) {
        const sideBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.96, 0.12, 0.055),
          bogieMetalMat
        );
        sideBar.position.set(bx, wheelY + 0.04, zSign * 0.52);
        sideBar.castShadow = true;
        this.locomotiveRoot.add(sideBar);
      }
      const bolster = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.14, 0.96),
        bogieMetalMat
      );
      bolster.position.set(bx, wheelY + 0.12, 0);
      this.locomotiveRoot.add(bolster);
    }

    // 2. Suspended Body Group (pivots slightly on acceleration for lifelike dynamics)
    this.bodySuspensionGroup.position.set(0, 0.84, 0);
    this.locomotiveRoot.add(this.bodySuspensionGroup);

    // Lower aerodynamic skirt & equipment bay
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(4.25, 0.22, 1.12),
      bogieMetalMat
    );
    skirt.position.set(-0.22, 0.05, 0);
    skirt.castShadow = true;
    this.bodySuspensionGroup.add(skirt);

    // Main Cabin Fuselage with exact 1:1 side livery texture
    const cabinW = 3.56;
    const cabinH = 0.88;
    const cabinD = 1.16;
    const sideTex = createLocomotiveSideTexture(cabinW, cabinH, maxAniso);
    const sideMat = new THREE.MeshStandardMaterial({
      map: sideTex,
      roughness: 0.24,
      metalness: 0.16,
    });
    const cabinMesh = new THREE.Mesh(new THREE.BoxGeometry(cabinW, cabinH, cabinD), [
      pearlWhiteMat,
      pearlWhiteMat,
      roofSilverMat,
      bogieMetalMat,
      sideMat, // +Z front-facing side
      sideMat, // -Z back-facing side
    ]);
    cabinMesh.position.set(-0.56, 0.56, 0);
    cabinMesh.castShadow = true;
    cabinMesh.receiveShadow = true;
    this.bodySuspensionGroup.add(cabinMesh);
    this.clickHitMeshes.push(cabinMesh);

    // Sculpted Roof Fairing Arch
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(cabinW + 0.04, 0.12, cabinD - 0.14),
      roofSilverMat
    );
    roofCap.position.set(-0.56, 1.04, 0);
    roofCap.castShadow = true;
    this.bodySuspensionGroup.add(roofCap);

    // Streamlined Aerodynamic Nose Cone (ExtrudeGeometry side profile)
    const noseShape = new THREE.Shape();
    noseShape.moveTo(0, 0.0);
    noseShape.lineTo(1.52, 0.0);
    noseShape.quadraticCurveTo(1.88, 0.03, 1.92, 0.24);
    noseShape.quadraticCurveTo(1.88, 0.44, 1.25, 0.66);
    noseShape.quadraticCurveTo(0.65, 0.88, 0, 0.96);
    noseShape.closePath();

    const noseDepth = cabinD - 0.08;
    const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
      depth: noseDepth,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.04,
      bevelThickness: 0.04,
    });
    noseGeo.translate(0, 0, -noseDepth / 2);

    const noseMesh = new THREE.Mesh(noseGeo, pearlWhiteMat);
    noseMesh.position.set(1.22, 0.12, 0);
    noseMesh.castShadow = true;
    noseMesh.receiveShadow = true;
    this.bodySuspensionGroup.add(noseMesh);
    this.clickHitMeshes.push(noseMesh);

    // Flush Tinted Cockpit Windshield Visor on nose slope
    const visorShape = new THREE.Shape();
    visorShape.moveTo(0.14, 0.54);
    visorShape.quadraticCurveTo(0.68, 0.54, 1.12, 0.44);
    visorShape.quadraticCurveTo(0.74, 0.72, 0.14, 0.82);
    visorShape.closePath();
    const visorGeo = new THREE.ExtrudeGeometry(visorShape, {
      depth: cabinD - 0.12,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.025,
      bevelThickness: 0.025,
    });
    visorGeo.translate(0, 0, -(cabinD - 0.12) / 2);
    const visorMesh = new THREE.Mesh(visorGeo, darkGlassMat);
    visorMesh.position.set(1.26, 0.16, 0);
    this.bodySuspensionGroup.add(visorMesh);

    // Dynamic Crimson Nose Ribbon (both sides)
    for (const zSign of [-1, 1]) {
      const noseStripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.38, 0.065, 0.02),
        crimsonAccentMat
      );
      noseStripe.position.set(1.88, 0.42, zSign * (cabinD / 2 - 0.005));
      noseStripe.rotation.z = -0.14;
      this.bodySuspensionGroup.add(noseStripe);

      // Warm LED Headlight pods
      const headlight = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.065, 0.12),
        headlightMat
      );
      headlight.position.set(2.92, 0.34, zSign * 0.34);
      headlight.rotation.z = -0.28;
      this.bodySuspensionGroup.add(headlight);
    }

    // Rear Diaphragm & Tail Lights
    const rearCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.86, 1.04),
      bogieMetalMat
    );
    rearCap.position.set(-2.38, 0.55, 0);
    this.bodySuspensionGroup.add(rearCap);

    for (const zSign of [-1, 1]) {
      const tailLight = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.09, 0.14),
        taillightMat
      );
      tailLight.position.set(-2.45, 0.32, zSign * 0.36);
      this.bodySuspensionGroup.add(tailLight);
    }

    // Roof Scissor Pantograph (precision metallic silhouette)
    const pantoGroup = new THREE.Group();
    pantoGroup.position.set(-1.15, 1.10, 0);

    const pantoBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.05, 0.56),
      bogieMetalMat
    );
    pantoGroup.add(pantoBase);

    const lowerArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.56, 10),
      crimsonAccentMat
    );
    lowerArm.position.set(-0.12, 0.18, 0);
    lowerArm.rotation.z = 0.85;
    pantoGroup.add(lowerArm);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.013, 0.58, 10),
      chromeMat
    );
    upperArm.position.set(-0.10, 0.42, 0);
    upperArm.rotation.z = -0.88;
    pantoGroup.add(upperArm);

    const collectorBow = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.025, 0.72),
      bogieMetalMat
    );
    collectorBow.position.set(0.12, 0.56, 0);
    pantoGroup.add(collectorBow);

    this.bodySuspensionGroup.add(pantoGroup);
    this.stage.scene.add(this.locomotiveRoot);
  }

  private createDynamicArrow(color: string, dirSign: 1 | -1): DynamicArrow {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.28,
      metalness: 0.18,
    });

    // Unit-length shaft along +X (scaled dynamically along X)
    const shaftGeo = new THREE.CylinderGeometry(0.042, 0.042, 1, 20);
    shaftGeo.rotateZ(-Math.PI / 2);
    shaftGeo.translate(0.5, 0, 0);
    const shaft = new THREE.Mesh(shaftGeo, mat);
    shaft.castShadow = true;
    group.add(shaft);

    const headGeo = new THREE.ConeGeometry(0.115, 0.30, 24);
    headGeo.rotateZ(-Math.PI / 2);
    const head = new THREE.Mesh(headGeo, mat);
    head.castShadow = true;
    group.add(head);

    if (dirSign === -1) {
      group.rotation.y = Math.PI;
    }

    this.stage.scene.add(group);
    return { group, shaft, head, dirSign };
  }

  private buildForceArrows(): void {
    // Crimson traction force F牵 pointing +X from nose
    this.tractionArrow = this.createDynamicArrow('#e11d48', 1);
    this.tractionArrow.group.position.set(3.22, 1.24, 0);

    // Cool slate resistance force f阻 pointing -X from rear
    this.resistanceArrow = this.createDynamicArrow('#475569', -1);
    this.resistanceArrow.group.position.set(-2.52, 1.24, 0);
  }

  private setArrowLength(arrow: DynamicArrow, totalLength: number): void {
    const headLen = 0.30;
    const shaftLen = Math.max(0.22, totalLength - headLen);
    arrow.shaft.scale.set(shaftLen, 1, 1);
    arrow.head.position.set(shaftLen + headLen * 0.5, 0, 0);
  }

  private bindPointerEvents(): void {
    const dom = this.stage.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.pointerDownOnCanvas = true;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      const hit = this.raycaster.intersectObjects(this.clickHitMeshes, false);
      dom.style.cursor = hit.length > 0 ? 'pointer' : 'grab';
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!this.pointerDownOnCanvas) return;
      this.pointerDownOnCanvas = false;

      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return;

      const rect = dom.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      const hits = this.raycaster.intersectObjects(this.clickHitMeshes, false);
      if (hits.length > 0) {
        this.togglePlay();
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);

    // Store cleanup on instance
    this.cleanupPointers = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
    };
  }

  private cleanupPointers: () => void = () => {};

  public updateConfig(nextConfig: LocomotiveConfig, resetTime = false): void {
    const physicsChanged =
      nextConfig.mode !== this.config.mode ||
      nextConfig.massKg !== this.config.massKg ||
      nextConfig.ratedPowerKw !== this.config.ratedPowerKw ||
      nextConfig.resistanceN !== this.config.resistanceN ||
      nextConfig.targetAccel !== this.config.targetAccel;

    this.config = { ...nextConfig };

    if (physicsChanged) {
      this.solution = solveLocomotiveStartup(this.config);
      this.callbacks.onSolutionChange?.(this.solution);
      if (resetTime) {
        this.simTime = 0;
        this.playing = true;
      } else {
        this.simTime = Math.min(this.simTime, this.solution.duration);
      }
    }

    this.applyStateAtTime(this.simTime, true);
  }

  public togglePlay(): void {
    if (!this.playing && this.simTime >= this.solution.duration - 0.02) {
      this.simTime = 0;
    }
    this.playing = !this.playing;
    this.applyStateAtTime(this.simTime, true);
  }

  public seek(t: number): void {
    this.simTime = Math.max(0, Math.min(this.solution.duration, t));
    this.applyStateAtTime(this.simTime, true);
  }

  public restart(): void {
    this.simTime = 0;
    this.playing = true;
    this.applyStateAtTime(this.simTime, true);
  }

  public setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = speed;
  }

  public setCameraPreset(presetId: LocomotiveCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private applyStateAtTime(t: number, forceEmitTelemetry: boolean): void {
    const tel = sampleLocomotiveAt(this.config, this.solution, t, this.playing);

    // 1. Scroll sleeper ties smoothly backward according to exact physical displacement x
    const sleeperSpan = SLEEPER_COUNT * SLEEPER_SPACING;
    const rawSleeperShift = (tel.x * SCROLL_SCALE) % SLEEPER_SPACING;
    for (let i = 0; i < SLEEPER_COUNT; i++) {
      let sx = -sleeperSpan / 2 + (i + 0.5) * SLEEPER_SPACING - rawSleeperShift;
      if (sx < -sleeperSpan / 2) sx += sleeperSpan;
      this.sleepers[i].position.x = sx;
    }

    // 2. Scroll background distance pylons smoothly with edge fade-scale
    const pylonSpan = PYLON_COUNT * PYLON_SPACING;
    const rawPylonShift = (tel.x * SCROLL_SCALE) % PYLON_SPACING;
    for (let i = 0; i < PYLON_COUNT; i++) {
      let px = -pylonSpan / 2 + (i + 0.5) * PYLON_SPACING - rawPylonShift;
      if (px < -pylonSpan / 2) px += pylonSpan;
      this.pylons[i].position.x = px;
      const edgeFade = Math.max(0, Math.min(1, (5.55 - Math.abs(px)) / 0.85));
      this.pylons[i].scale.setScalar(edgeFade);
      this.pylons[i].visible = edgeFade > 0.02;
    }

    // 3. Spin all 8 wheels accurately in forward (+X) rolling direction
    const wheelAngle = -(tel.x * WHEEL_SPIN_SCALE);
    for (const wheel of this.wheels) {
      wheel.rotation.y = wheelAngle;
    }

    // 4. Subtle acceleration pitch response (nose lifts slightly under strong acceleration, flattens at cruise)
    const targetPitch = Math.min(0.024, Math.max(0, tel.a * 0.008));
    this.bodySuspensionGroup.rotation.z = targetPitch;

    // 5. Update 3D traction & resistance arrows
    const showForces = this.config.showForces;
    this.tractionArrow.group.visible = showForces;
    this.resistanceArrow.group.visible = showForces;

    const tractionLen = forceToArrowLength(tel.F);
    const resistanceLen = forceToArrowLength(tel.f);
    this.setArrowLength(this.tractionArrow, tractionLen);
    this.setArrowLength(this.resistanceArrow, resistanceLen);

    // 6. Emit React telemetry (throttled during continuous playback, immediate on seek/config)
    const now = performance.now();
    if (forceEmitTelemetry || now - this.lastTelemetryEmitMs >= 33) {
      this.lastTelemetryEmitMs = now;
      this.callbacks.onTelemetry(tel);
    }

    // 7. Project 3D floating DOM badges at 60fps
    this.tmpTractionPos.set(3.22 + tractionLen * 0.55, 1.56, 0);
    this.tmpResistancePos.set(-2.52 - resistanceLen * 0.55, 1.56, 0);
    this.tmpSpeedPos.set(0.15, 2.48, 0);

    const hiddenPoint: ProjectedPoint = { x: 0, y: 0, visible: false };
    this.callbacks.onLabels({
      tractionLabel: showForces
        ? projectWorldToScreen(this.tmpTractionPos, this.stage.camera, this.container)
        : hiddenPoint,
      resistanceLabel: showForces
        ? projectWorldToScreen(this.tmpResistancePos, this.stage.camera, this.container)
        : hiddenPoint,
      speedLabel: projectWorldToScreen(this.tmpSpeedPos, this.stage.camera, this.container),
    });
  }

  private animate = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing) {
      this.simTime += dt * this.playbackSpeed;
      if (this.simTime >= this.solution.duration) {
        this.simTime = this.solution.duration;
        this.playing = false;
        this.applyStateAtTime(this.simTime, true);
      } else {
        this.applyStateAtTime(this.simTime, false);
      }
    } else {
      // Keep 3D-tracked DOM labels glued to locomotive during camera orbiting while paused
      this.applyStateAtTime(this.simTime, false);
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.cleanupPointers();
    this.resizeObserver.disconnect();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
