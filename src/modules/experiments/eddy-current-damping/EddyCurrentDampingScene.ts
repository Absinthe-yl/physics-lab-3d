import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';
import {
  buildTelemetrySnapshot,
  createInitialDriveState,
  createInitialTubeStates,
  stepDriveSystem,
  stepTubeMagnet,
} from './physics';
import {
  createAluminumDiscTexture,
  createCylinderMagnetTexture,
  createEddyNameplateTexture,
  createHeightScaleTexture,
  createPoleBadgeTexture,
  createTubePlaqueTexture,
} from './textures';
import {
  DAMPING_CAMERA_PRESETS,
  DRIVE_CAMERA_PRESETS,
  DriveState,
  EddyCameraPresetId,
  EddyConfig,
  EddyMode,
  EddyTelemetry,
  TUBE_LENGTH_M,
  TubeKind,
  TubeMagnetState,
} from './types';

export interface EddyLabels {
  closedTubeLabel: ProjectedPoint;
  slottedTubeLabel: ProjectedPoint;
  plasticTubeLabel: ProjectedPoint;
  dampingForceLabel: ProjectedPoint;
  lowerEddyLabel: ProjectedPoint;
  upperEddyLabel: ProjectedPoint;
  driveMagnetLabel: ProjectedPoint;
  driveDiscLabel: ProjectedPoint;
  driveEddyLabel: ProjectedPoint;
}

export interface EddySceneCallbacks {
  onTelemetry: (telemetry: EddyTelemetry) => void;
  onLabels: (labels: EddyLabels) => void;
}

interface EddyRingAssembly {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  arrowsGroup: THREE.Group;
  arrowMat: THREE.MeshStandardMaterial;
}

interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setLength: (len: number) => void;
}

const TUBE_X: Record<TubeKind, number> = {
  closedCopper: -2.5,
  slottedCopper: 0,
  plastic: 2.5,
};

const TUBE_BOTTOM_Y = 0.62;
const TUBE_WORLD_H = 4.55;
const TUBE_TOP_Y = TUBE_BOTTOM_Y + TUBE_WORLD_H;
const MAGNET_R = 0.25;
const MAGNET_H = 0.52;
const MAGNET_TOP_Y = TUBE_TOP_Y - MAGNET_H * 0.56;
const MAGNET_BOT_Y = TUBE_BOTTOM_Y + MAGNET_H * 0.54;
const MAGNET_TRAVEL_Y = MAGNET_TOP_Y - MAGNET_BOT_Y;

const DRIVE_DISC_Y = 2.44;
const DRIVE_MAGNET_PLANE_Y = 1.55;

function hiddenPoint(): ProjectedPoint {
  return { x: 0, y: 0, visible: false };
}

function createVectorArrow(colorHex: string, radius = 0.044): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.28,
    roughness: 0.28,
    metalness: 0.15,
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 16), mat);
  shaft.position.y = 0.5;
  group.add(shaft);

  const head = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.5, 0.28, 18), mat);
  head.position.y = 1.14;
  group.add(head);

  const setLength = (len: number) => {
    const clamped = Math.max(0, len);
    if (clamped < 0.06) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const headLen = Math.min(0.28, clamped * 0.42);
    const shaftLen = Math.max(0.02, clamped - headLen);
    shaft.scale.set(1, shaftLen, 1);
    shaft.position.y = shaftLen / 2;
    head.scale.set(1, headLen / 0.28, 1);
    head.position.y = shaftLen + headLen / 2;
  };

  return { group, shaft, head, setLength };
}

function createEddyRingAssembly(
  radius: number,
  tubeRadius: number,
  colorHex: string
): EddyRingAssembly {
  const group = new THREE.Group();
  const ringMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.85,
    roughness: 0.22,
    metalness: 0.1,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tubeRadius, 14, 48), ringMat);
  ringMesh.rotation.x = Math.PI / 2;
  group.add(ringMesh);

  const arrowsGroup = new THREE.Group();
  const arrowMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 1.0,
    roughness: 0.2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const coneGeo = new THREE.ConeGeometry(tubeRadius * 2.1, tubeRadius * 5.2, 12);

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const cone = new THREE.Mesh(coneGeo, arrowMat);
    cone.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    // Point cone tangentially along increasing angle (CCW when viewed from +Y if rotated properly)
    // Tangent to (cos a, 0, sin a) is (-sin a, 0, cos a)
    const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle)).normalize();
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    arrowsGroup.add(cone);
  }
  group.add(arrowsGroup);

  return { group, ringMesh, ringMat, arrowsGroup, arrowMat };
}

function buildCombinedPresets(): CameraPresetConfig[] {
  const list: CameraPresetConfig[] = [];
  for (const p of DAMPING_CAMERA_PRESETS) {
    list.push({ ...p, id: `damping:${p.id}` });
  }
  for (const p of DRIVE_CAMERA_PRESETS) {
    list.push({ ...p, id: `drive:${p.id}` });
  }
  return list;
}

export class EddyCurrentDampingScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: EddySceneCallbacks;

  private config: EddyConfig;
  private tubes: Record<TubeKind, TubeMagnetState>;
  private drive: DriveState;

  // Mode root groups
  private dampingGroup = new THREE.Group();
  private driveGroup = new THREE.Group();

  // Damping apparatus refs
  private magnetMeshes!: Record<TubeKind, THREE.Mesh>;
  private gateButtonMesh!: THREE.Mesh;
  private gateHitTargets: THREE.Object3D[] = [];
  private gatePressTimer = 0;
  private lowerEddyRing!: EddyRingAssembly;
  private upperEddyRing!: EddyRingAssembly;
  private dampingForceArrow!: VectorArrow3D;

  // Drive apparatus refs
  private uMagnetGroup = new THREE.Group();
  private uMagnetHitTargets: THREE.Object3D[] = [];
  private discGroup = new THREE.Group();
  private solidDiscMesh!: THREE.Mesh;
  private slottedDiscGroup!: THREE.Group;
  private driveEddyGroup = new THREE.Group();
  private driveEddyLeft!: EddyRingAssembly;
  private driveEddyRight!: EddyRingAssembly;
  private driveTorqueArrow!: VectorArrow3D;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownOnCanvas = false;
  private pointerDownPos = { x: 0, y: 0 };
  private draggedTube: TubeKind | null = null;
  private dragPlane = new THREE.Plane();
  private dragIntersect = new THREE.Vector3();
  private dragMagnetOffsetY = 0;
  private prevDragAngle = 0;
  private draggingDriveMagnet = false;

  // Animation loop & telemetry throttle
  private rafId = 0;
  private lastTime = performance.now();
  private lastTelemetryEmit = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: EddyConfig,
    callbacks: EddySceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.tubes = createInitialTubeStates(this.config);
    this.drive = createInitialDriveState(this.config);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 35,
      shadowExtent: 9.5,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      buildCombinedPresets(),
      `${this.config.mode}:front`,
      {
        minDistance: 3.4,
        maxDistance: 22,
        minPolarAngle: 0.08,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 4.5,
      }
    );

    this.buildPedestal();
    this.buildDampingApparatus();
    this.buildDriveApparatus();

    this.stage.scene.add(this.dampingGroup);
    this.stage.scene.add(this.driveGroup);

    this.syncModeVisibility();
    this.syncVisuals(0.016);
    this.emitTelemetry(true);

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.animate();
  }

  private buildPedestal(): void {
    const anisotropy = this.stage.renderer.capabilities.getMaxAnisotropy();
    const { scene } = this.stage;

    const pedestalMat = new THREE.MeshStandardMaterial({
      color: '#202836',
      roughness: 0.42,
      metalness: 0.55,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.3,
      metalness: 0.72,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.9,
      metalness: 0.05,
    });

    const baseW = 8.4;
    const baseH = 0.38;
    const baseD = 3.6;

    const pedestal = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, baseH, baseD),
      pedestalMat
    );
    pedestal.position.set(0, 0.08 + baseH / 2, 0);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const topPlate = new THREE.Mesh(
      new THREE.BoxGeometry(baseW - 0.16, 0.04, baseD - 0.16),
      trimMat
    );
    topPlate.position.set(0, 0.08 + baseH + 0.02, 0);
    topPlate.receiveShadow = true;
    scene.add(topPlate);

    // 4 rubber feet
    const footGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.08, 20);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const foot = new THREE.Mesh(footGeo, rubberMat);
        foot.position.set(sx * (baseW / 2 - 0.45), 0.04, sz * (baseD / 2 - 0.42));
        foot.castShadow = true;
        scene.add(foot);
      }
    }

    // Front 3D nameplate (exact 1:1 aspect ratio, title ONLY)
    const npW = 2.95;
    const npH = 0.32;
    const npTex = createEddyNameplateTexture(npW, npH, anisotropy);
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: npTex,
        roughness: 0.35,
        metalness: 0.28,
      })
    );
    nameplate.position.set(0, 0.08 + baseH / 2, baseD / 2 + 0.006);
    scene.add(nameplate);
  }

  private buildDampingApparatus(): void {
    const anisotropy = this.stage.renderer.capabilities.getMaxAnisotropy();
    const grp = this.dampingGroup;

    const copperMat = new THREE.MeshStandardMaterial({
      color: '#c87544',
      roughness: 0.28,
      metalness: 0.82,
      side: THREE.DoubleSide,
    });
    const copperGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#e59f71',
      roughness: 0.12,
      metalness: 0.12,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pvcMat = new THREE.MeshPhysicalMaterial({
      color: '#e2e8f0',
      roughness: 0.28,
      metalness: 0.04,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.42,
      metalness: 0.62,
    });
    const cushionMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.88,
      metalness: 0.06,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.3,
      metalness: 0.78,
    });

    const tubeOuterR = 0.41;
    const tubeMidY = TUBE_BOTTOM_Y + TUBE_WORLD_H / 2;

    const tubeMeta: Array<{
      kind: TubeKind;
      label: string;
      accent: string;
    }> = [
      { kind: 'closedCopper', label: '闭合铜管', accent: '#f59e0b' },
      { kind: 'slottedCopper', label: '切缝铜管', accent: '#fb7185' },
      { kind: 'plastic', label: '塑料管', accent: '#38bdf8' },
    ];

    const magnetTex = createCylinderMagnetTexture(MAGNET_R, MAGNET_H, anisotropy);
    const magnetSideMat = new THREE.MeshStandardMaterial({
      map: magnetTex,
      roughness: 0.28,
      metalness: 0.42,
    });
    const magnetTopMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.32,
      metalness: 0.38,
    });
    const magnetBotMat = new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      roughness: 0.32,
      metalness: 0.38,
    });
    const magnetGeo = new THREE.CylinderGeometry(MAGNET_R, MAGNET_R, MAGNET_H, 32);

    const magnets: Partial<Record<TubeKind, THREE.Mesh>> = {};

    for (const meta of tubeMeta) {
      const tx = TUBE_X[meta.kind];

      // Bottom rubber drop cushion + mounting flange
      const cushion = new THREE.Mesh(
        new THREE.CylinderGeometry(tubeOuterR + 0.06, tubeOuterR + 0.1, 0.14, 32),
        cushionMat
      );
      cushion.position.set(tx, 0.55, 0);
      cushion.receiveShadow = true;
      grp.add(cushion);

      // Top & bottom retaining collars
      for (const cy of [TUBE_BOTTOM_Y + 0.06, TUBE_TOP_Y - 0.06]) {
        const collar = new THREE.Mesh(
          new THREE.TorusGeometry(tubeOuterR + 0.02, 0.045, 14, 36),
          collarMat
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.set(tx, cy, 0);
        grp.add(collar);
      }

      // Tube cylinder walls
      if (meta.kind === 'closedCopper') {
        // Back & side solid copper cutaway shell (open facing +Z for crystal-clear view)
        const backShell = new THREE.Mesh(
          new THREE.CylinderGeometry(
            tubeOuterR,
            tubeOuterR,
            TUBE_WORLD_H,
            40,
            1,
            true,
            Math.PI * 0.28,
            Math.PI * 1.44
          ),
          copperMat
        );
        backShell.position.set(tx, tubeMidY, 0);
        backShell.castShadow = true;
        grp.add(backShell);

        // Front translucent copper window showing closed continuity
        const frontWindow = new THREE.Mesh(
          new THREE.CylinderGeometry(
            tubeOuterR,
            tubeOuterR,
            TUBE_WORLD_H,
            24,
            1,
            true,
            -Math.PI * 0.28,
            Math.PI * 0.56
          ),
          copperGlassMat
        );
        frontWindow.position.set(tx, tubeMidY, 0);
        grp.add(frontWindow);

        // Copper continuity rings along the tube so closure is obvious
        for (const frac of [0.22, 0.5, 0.78]) {
          const band = new THREE.Mesh(
            new THREE.TorusGeometry(tubeOuterR + 0.008, 0.014, 10, 40),
            copperMat
          );
          band.rotation.x = Math.PI / 2;
          band.position.set(tx, TUBE_BOTTOM_Y + TUBE_WORLD_H * frac, 0);
          grp.add(band);
        }
      } else if (meta.kind === 'slottedCopper') {
        // Two separated copper half-shells with a prominent full-height vertical slit
        // Left-back arc and Right-back arc leaving a clear open vertical slit on the front & right-front
        const leftShell = new THREE.Mesh(
          new THREE.CylinderGeometry(
            tubeOuterR,
            tubeOuterR,
            TUBE_WORLD_H,
            24,
            1,
            true,
            Math.PI * 0.34,
            Math.PI * 0.62
          ),
          copperMat
        );
        leftShell.position.set(tx, tubeMidY, 0);
        leftShell.castShadow = true;
        grp.add(leftShell);

        const rightShell = new THREE.Mesh(
          new THREE.CylinderGeometry(
            tubeOuterR,
            tubeOuterR,
            TUBE_WORLD_H,
            24,
            1,
            true,
            Math.PI * 1.04,
            Math.PI * 0.62
          ),
          copperMat
        );
        rightShell.position.set(tx, tubeMidY, 0);
        rightShell.castShadow = true;
        grp.add(rightShell);

        // Insulating dark-slate slit edge markers running vertically along the cut
        const edgeMat = new THREE.MeshStandardMaterial({
          color: '#0f172a',
          roughness: 0.7,
        });
        for (const ang of [Math.PI * 0.34, Math.PI * 0.96, Math.PI * 1.04, Math.PI * 1.66]) {
          const strip = new THREE.Mesh(
            new THREE.BoxGeometry(0.032, TUBE_WORLD_H - 0.16, 0.032),
            edgeMat
          );
          strip.position.set(
            tx + Math.sin(ang) * tubeOuterR,
            tubeMidY,
            Math.cos(ang) * tubeOuterR
          );
          grp.add(strip);
        }
      } else {
        // Translucent frosted PVC plastic tube
        const pvcShell = new THREE.Mesh(
          new THREE.CylinderGeometry(
            tubeOuterR,
            tubeOuterR,
            TUBE_WORLD_H,
            36,
            1,
            true,
            0,
            Math.PI * 2
          ),
          pvcMat
        );
        pvcShell.position.set(tx, tubeMidY, 0);
        grp.add(pvcShell);
      }

      // Tube front base plaque (1:1 aspect ratio)
      const pqW = 1.04;
      const pqH = 0.28;
      const plaque = new THREE.Mesh(
        new THREE.PlaneGeometry(pqW, pqH),
        new THREE.MeshStandardMaterial({
          map: createTubePlaqueTexture(meta.label, meta.accent, pqW, pqH, anisotropy),
          roughness: 0.36,
        })
      );
      plaque.position.set(tx, 0.62, 0.64);
      plaque.rotation.x = -0.35;
      grp.add(plaque);

      // Cylindrical NdFeB Magnet inside the tube
      const magnet = new THREE.Mesh(magnetGeo, [
        magnetSideMat,
        magnetTopMat,
        magnetBotMat,
      ]);
      magnet.position.set(tx, MAGNET_TOP_Y, 0);
      magnet.castShadow = true;
      magnet.userData = { tubeKind: meta.kind };
      grp.add(magnet);
      magnets[meta.kind] = magnet;
    }

    this.magnetMeshes = magnets as Record<TubeKind, THREE.Mesh>;

    // Vertical 0..100 cm ruler scale strip on the right
    const scaleW = 0.42;
    const scaleH = TUBE_WORLD_H;
    const scaleMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(scaleW, scaleH),
      new THREE.MeshStandardMaterial({
        map: createHeightScaleTexture(scaleW, scaleH, anisotropy),
        roughness: 0.45,
      })
    );
    scaleMesh.position.set(3.48, tubeMidY, 0);
    grp.add(scaleMesh);

    const scaleBack = new THREE.Mesh(
      new THREE.BoxGeometry(scaleW + 0.04, scaleH + 0.04, 0.05),
      collarMat
    );
    scaleBack.position.set(3.48, tubeMidY, -0.03);
    grp.add(scaleBack);

    // Top synchronous release gantry frame & clickable release button
    for (const px of [-3.32, 3.32]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.075, TUBE_WORLD_H + 0.56, 18),
        steelMat
      );
      post.position.set(px, 0.48 + (TUBE_WORLD_H + 0.56) / 2, -0.25);
      post.castShadow = true;
      grp.add(post);
    }

    const crossbar = new THREE.Mesh(
      new THREE.BoxGeometry(7.05, 0.16, 0.34),
      collarMat
    );
    crossbar.position.set(0, TUBE_TOP_Y + 0.36, -0.1);
    crossbar.castShadow = true;
    grp.add(crossbar);
    this.gateHitTargets.push(crossbar);

    // 3 release solenoids above each tube
    for (const kind of ['closedCopper', 'slottedCopper', 'plastic'] as TubeKind[]) {
      const latch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, 0.24, 18),
        steelMat
      );
      latch.position.set(TUBE_X[kind], TUBE_TOP_Y + 0.2, 0);
      grp.add(latch);
      this.gateHitTargets.push(latch);
    }

    // Center clickable release button on top of crossbar
    this.gateButtonMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.26, 0.16, 24),
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#059669',
        emissiveIntensity: 0.25,
        roughness: 0.3,
        metalness: 0.2,
      })
    );
    this.gateButtonMesh.position.set(0, TUBE_TOP_Y + 0.52, -0.1);
    grp.add(this.gateButtonMesh);
    this.gateHitTargets.push(this.gateButtonMesh);

    // 3D Luminous Eddy Current Rings around Closed Copper Tube
    this.lowerEddyRing = createEddyRingAssembly(tubeOuterR + 0.06, 0.032, '#f59e0b');
    this.lowerEddyRing.group.position.set(TUBE_X.closedCopper, MAGNET_TOP_Y - 0.42, 0);
    grp.add(this.lowerEddyRing.group);

    this.upperEddyRing = createEddyRingAssembly(tubeOuterR + 0.06, 0.032, '#0ea5e9');
    this.upperEddyRing.group.position.set(TUBE_X.closedCopper, MAGNET_TOP_Y + 0.42, 0);
    grp.add(this.upperEddyRing.group);

    // Upward Damping Force Vector (F阻) on Closed Copper Magnet
    this.dampingForceArrow = createVectorArrow('#10b981', 0.045);
    this.dampingForceArrow.group.position.set(TUBE_X.closedCopper - 0.68, MAGNET_TOP_Y, 0.18);
    grp.add(this.dampingForceArrow.group);
  }

  private buildDriveApparatus(): void {
    const anisotropy = this.stage.renderer.capabilities.getMaxAnisotropy();
    const grp = this.driveGroup;

    const steelMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.26,
      metalness: 0.85,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.38,
      metalness: 0.68,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.28,
      metalness: 0.85,
    });
    const redMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.32,
      metalness: 0.32,
    });
    const blueMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.32,
      metalness: 0.32,
    });

    // 1. Motor housing & bearing base centered on pedestal
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.78, 0.36, 32),
      darkMetalMat
    );
    housing.position.set(0, 0.66, 0);
    housing.castShadow = true;
    housing.receiveShadow = true;
    grp.add(housing);

    // 2. Rotating U-Shaped Strong Magnet Assembly
    this.uMagnetGroup.position.set(0, 0.84, 0);
    grp.add(this.uMagnetGroup);

    const driveShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.42, 24),
      steelMat
    );
    driveShaft.position.y = 0.16;
    this.uMagnetGroup.add(driveShaft);
    this.uMagnetHitTargets.push(driveShaft);

    // Tactile brass grip ring for direct mouse rotation
    const gripRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.055, 14, 36),
      brassMat
    );
    gripRing.rotation.x = Math.PI / 2;
    gripRing.position.y = 0.12;
    this.uMagnetGroup.add(gripRing);
    this.uMagnetHitTargets.push(gripRing);

    // Horizontal magnet yoke bar
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.28, 0.62), steelMat);
    yoke.position.y = 0.36;
    yoke.castShadow = true;
    this.uMagnetGroup.add(yoke);
    this.uMagnetHitTargets.push(yoke);

    // N-pole upright arm (left, red) & S-pole upright arm (right, blue)
    // Seated cleanly atop the yoke (y = 0.50) to eliminate any coplanar z-fighting
    const armW = 0.56;
    const armH = 0.68;
    const armD = 0.616;
    const armX = 1.01;
    const armCenterY = 0.50 + armH / 2; // top at local y = 1.18 -> world y = 2.02

    const nArm = new THREE.Mesh(new THREE.BoxGeometry(armW, armH, armD), redMat);
    nArm.position.set(-armX, armCenterY, 0);
    nArm.castShadow = true;
    this.uMagnetGroup.add(nArm);
    this.uMagnetHitTargets.push(nArm);

    const sArm = new THREE.Mesh(new THREE.BoxGeometry(armW, armH, armD), blueMat);
    sArm.position.set(armX, armCenterY, 0);
    sArm.castShadow = true;
    this.uMagnetGroup.add(sArm);
    this.uMagnetHitTargets.push(sArm);

    // Crisp 1:1 N / S pole badges on front & back of arms
    const badgeW = 0.44;
    const badgeH = 0.44;
    const nBadgeMat = new THREE.MeshStandardMaterial({
      map: createPoleBadgeTexture('N', badgeW, badgeH, anisotropy),
      roughness: 0.35,
    });
    const sBadgeMat = new THREE.MeshStandardMaterial({
      map: createPoleBadgeTexture('S', badgeW, badgeH, anisotropy),
      roughness: 0.35,
    });
    const badgeGeo = new THREE.PlaneGeometry(badgeW, badgeH);

    for (const sz of [-1, 1]) {
      const nb = new THREE.Mesh(badgeGeo, nBadgeMat);
      nb.position.set(-armX, armCenterY + 0.08, sz * (armD / 2 + 0.006));
      if (sz < 0) nb.rotation.y = Math.PI;
      this.uMagnetGroup.add(nb);

      const sb = new THREE.Mesh(badgeGeo, sBadgeMat);
      sb.position.set(armX, armCenterY + 0.08, sz * (armD / 2 + 0.006));
      if (sz < 0) sb.rotation.y = Math.PI;
      this.uMagnetGroup.add(sb);
    }

    // Subtle translucent magnetic flux arcs from N pole up through disc to S pole
    const fluxCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-armX, 1.18, 0),
      new THREE.Vector3(-armX * 0.72, 1.98, 0),
      new THREE.Vector3(0, 2.24, 0),
      new THREE.Vector3(armX * 0.72, 1.98, 0),
      new THREE.Vector3(armX, 1.18, 0),
    ]);
    const fluxMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    for (const dz of [-0.14, 0.14]) {
      const arc = new THREE.Mesh(
        new THREE.TubeGeometry(fluxCurve, 32, 0.016, 8, false),
        fluxMat
      );
      arc.position.z = dz;
      this.uMagnetGroup.add(arc);
    }

    // 3. Independent Overhead Arch Portal + Central Needle Bearing (ZERO contact with U-magnet!)
    const archX = 2.65;
    const archTopY = 3.55;
    for (const sx of [-1, 1]) {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, archTopY - 0.48, 20),
        steelMat
      );
      pillar.position.set(sx * archX, 0.48 + (archTopY - 0.48) / 2, 0);
      pillar.castShadow = true;
      grp.add(pillar);

      const flange = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.25, 0.1, 20),
        darkMetalMat
      );
      flange.position.set(sx * archX, 0.53, 0);
      grp.add(flange);
    }

    const archBeam = new THREE.Mesh(
      new THREE.BoxGeometry(archX * 2 + 0.28, 0.16, 0.24),
      darkMetalMat
    );
    archBeam.position.set(0, archTopY, 0);
    archBeam.castShadow = true;
    grp.add(archBeam);

    // Central precision needle suspension stem descending to disc center jewel cap
    const upperSpindle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.07, 0.72, 20),
      brassMat
    );
    upperSpindle.position.set(0, archTopY - 0.42, 0);
    grp.add(upperSpindle);

    const needlePin = new THREE.Mesh(
      new THREE.ConeGeometry(0.045, 0.34, 16),
      steelMat
    );
    needlePin.rotation.x = Math.PI; // point downward to disc hub
    needlePin.position.set(0, DRIVE_DISC_Y + 0.22, 0);
    grp.add(needlePin);

    // 4. Lightweight Aluminum Disc (Solid & Slotted variants)
    this.discGroup.position.set(0, DRIVE_DISC_Y, 0);
    grp.add(this.discGroup);

    const discR = 1.62;
    const discH = 0.085;
    const discEdgeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.25,
      metalness: 0.85,
    });

    const solidTex = createAluminumDiscTexture(false, anisotropy);
    const solidFaceMat = new THREE.MeshStandardMaterial({
      map: solidTex,
      roughness: 0.3,
      metalness: 0.72,
    });
    this.solidDiscMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(discR, discR, discH, 64),
      [discEdgeMat, solidFaceMat, solidFaceMat]
    );
    this.solidDiscMesh.castShadow = true;
    this.solidDiscMesh.receiveShadow = true;
    this.discGroup.add(this.solidDiscMesh);

    // Slotted disc group: texture + physical dark rim cutouts
    this.slottedDiscGroup = new THREE.Group();
    const slottedTex = createAluminumDiscTexture(true, anisotropy);
    const slottedFaceMat = new THREE.MeshStandardMaterial({
      map: slottedTex,
      roughness: 0.32,
      metalness: 0.72,
    });
    const slottedBase = new THREE.Mesh(
      new THREE.CylinderGeometry(discR, discR, discH, 64),
      [discEdgeMat, slottedFaceMat, slottedFaceMat]
    );
    slottedBase.castShadow = true;
    slottedBase.receiveShadow = true;
    this.slottedDiscGroup.add(slottedBase);

    const slitMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.85,
    });
    const numSlits = 12;
    for (let i = 0; i < numSlits; i++) {
      const ang = (i / numSlits) * Math.PI * 2 + Math.PI / numSlits;
      const notch = new THREE.Mesh(
        new THREE.BoxGeometry(discR * 0.72, discH + 0.012, 0.045),
        slitMat
      );
      notch.position.set(
        Math.cos(ang) * (discR * 0.64),
        0,
        Math.sin(ang) * (discR * 0.64)
      );
      notch.rotation.y = -ang;
      this.slottedDiscGroup.add(notch);
    }
    this.discGroup.add(this.slottedDiscGroup);

    // Center jewel pivot cap on top of disc
    const hubCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 0.1, 24),
      brassMat
    );
    hubCap.position.y = discH / 2 + 0.04;
    this.discGroup.add(hubCap);

    // 5. Dynamic Glowing 3D Eddy Current Loops on Aluminum Disc (follows magnet poles)
    this.driveEddyGroup.position.set(0, DRIVE_DISC_Y + discH / 2 + 0.025, 0);
    grp.add(this.driveEddyGroup);

    this.driveEddyLeft = createEddyRingAssembly(0.42, 0.026, '#f59e0b');
    this.driveEddyLeft.group.position.set(-armX, 0, 0);
    this.driveEddyGroup.add(this.driveEddyLeft.group);

    this.driveEddyRight = createEddyRingAssembly(0.42, 0.026, '#0ea5e9');
    this.driveEddyRight.group.position.set(armX, 0, 0);
    this.driveEddyGroup.add(this.driveEddyRight.group);

    // Tangential electromagnetic drive force arrow on disc rim
    this.driveTorqueArrow = createVectorArrow('#10b981', 0.04);
    this.driveTorqueArrow.group.position.set(-armX, 0.12, 0);
    this.driveEddyGroup.add(this.driveTorqueArrow.group);
  }

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownOnCanvas = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    if (this.config.mode === 'damping') {
      const magnetList = Object.values(this.magnetMeshes);
      const magnetHits = this.raycaster.intersectObjects(magnetList, false);
      if (magnetHits.length > 0) {
        const hitObj = magnetHits[0].object;
        const kind = hitObj.userData.tubeKind as TubeKind | undefined;
        if (kind) {
          this.draggedTube = kind;
          this.tubes[kind].dragging = true;
          this.tubes[kind].landed = false;
          this.cameraRig.setEnabled(false);

          // Camera-facing vertical plane passing through the tube axis
          const camDir = new THREE.Vector3();
          this.stage.camera.getWorldDirection(camDir);
          camDir.y = 0;
          if (camDir.lengthSq() < 1e-4) camDir.set(0, 0, -1);
          camDir.normalize();
          const tubeAnchor = new THREE.Vector3(TUBE_X[kind], hitObj.position.y, 0);
          this.dragPlane.setFromNormalAndCoplanarPoint(camDir, tubeAnchor);
          if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
            this.dragMagnetOffsetY = hitObj.position.y - this.dragIntersect.y;
          } else {
            this.dragMagnetOffsetY = 0;
          }
          this.stage.renderer.domElement.style.cursor = 'grabbing';
          return;
        }
      }
    } else {
      const driveHits = this.raycaster.intersectObjects(this.uMagnetHitTargets, false);
      if (driveHits.length > 0) {
        this.draggingDriveMagnet = true;
        this.drive.draggingMagnet = true;
        this.cameraRig.setEnabled(false);

        this.dragPlane.setFromNormalAndCoplanarPoint(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(0, DRIVE_MAGNET_PLANE_Y, 0)
        );
        if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
          this.prevDragAngle = Math.atan2(-this.dragIntersect.z, this.dragIntersect.x);
        }
        this.stage.renderer.domElement.style.cursor = 'grabbing';
        return;
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    if (this.draggedTube) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
        const targetY = THREE.MathUtils.clamp(
          this.dragIntersect.y + this.dragMagnetOffsetY,
          MAGNET_BOT_Y,
          MAGNET_TOP_Y
        );
        const nextDropM = ((MAGNET_TOP_Y - targetY) / MAGNET_TRAVEL_Y) * TUBE_LENGTH_M;
        const st = this.tubes[this.draggedTube];
        const rawV = (nextDropM - st.dropM) / 0.016;
        // Smooth velocity slightly so eddy rings glow crisply without spikes
        st.velocityMs = THREE.MathUtils.lerp(
          st.velocityMs,
          THREE.MathUtils.clamp(rawV, -2.6, 2.6),
          0.45
        );
        st.dropM = THREE.MathUtils.clamp(nextDropM, 0, TUBE_LENGTH_M);
      }
      return;
    }

    if (this.draggingDriveMagnet) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
        const angle = Math.atan2(-this.dragIntersect.z, this.dragIntersect.x);
        let delta = angle - this.prevDragAngle;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        this.prevDragAngle = angle;

        this.drive.magnetAngleRad += delta;
        const instOmega = THREE.MathUtils.clamp(delta / 0.016, -16, 16);
        this.drive.magnetOmegaRadS = THREE.MathUtils.lerp(
          this.drive.magnetOmegaRadS,
          instOmega,
          0.4
        );
      }
      return;
    }

    // Hover cursor feedback when not dragging
    const dom = this.stage.renderer.domElement;
    if (this.config.mode === 'damping') {
      const hoverTargets = [
        ...Object.values(this.magnetMeshes),
        ...this.gateHitTargets,
      ];
      const hits = this.raycaster.intersectObjects(hoverTargets, false);
      dom.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    } else {
      const hits = this.raycaster.intersectObjects(this.uMagnetHitTargets, false);
      dom.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (this.draggedTube) {
      const st = this.tubes[this.draggedTube];
      st.dragging = false;
      st.velocityMs = 0;
      st.fallTimeS = 0;
      st.landed = st.dropM >= TUBE_LENGTH_M - 0.006;
      this.draggedTube = null;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'grab';
      this.emitTelemetry(true);
      return;
    }

    if (this.draggingDriveMagnet) {
      this.draggingDriveMagnet = false;
      this.drive.draggingMagnet = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'grab';
      this.emitTelemetry(true);
      return;
    }

    // Click check on top synchronous release gate in damping mode
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (this.config.mode === 'damping' && Math.hypot(dx, dy) <= 6) {
      this.updatePointerNdc(e);
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      const hits = this.raycaster.intersectObjects(this.gateHitTargets, false);
      if (hits.length > 0) {
        this.releaseAllMagnets();
      }
    }
  };

  private syncModeVisibility(): void {
    const isDamping = this.config.mode === 'damping';
    this.dampingGroup.visible = isDamping;
    this.driveGroup.visible = !isDamping;

    const isSolid = this.config.discType === 'solid';
    this.solidDiscMesh.visible = isSolid;
    this.slottedDiscGroup.visible = !isSolid;
  }

  public updateConfig(next: EddyConfig): void {
    const modeChanged = next.mode !== this.config.mode;
    this.config = { ...next };
    this.syncModeVisibility();

    if (modeChanged) {
      this.cameraRig.goToPreset(`${this.config.mode}:front`);
      if (this.config.mode === 'damping') {
        this.releaseAllMagnets();
      } else {
        this.drive = createInitialDriveState(this.config);
      }
    }

    this.emitTelemetry(true);
  }

  public releaseAllMagnets(): void {
    this.tubes = createInitialTubeStates(this.config);
    this.gatePressTimer = 0.25;
    this.emitTelemetry(true);
  }

  public setCameraPreset(presetId: EddyCameraPresetId, modeOverride?: EddyMode): void {
    const m = modeOverride ?? this.config.mode;
    this.cameraRig.goToPreset(`${m}:${presetId}`);
  }

  private syncVisuals(dt: number): void {
    if (this.config.mode === 'damping') {
      this.syncDampingVisuals(dt);
    } else {
      this.syncDriveVisuals(dt);
    }
  }

  private syncDampingVisuals(dt: number): void {
    // Animate release gate button press feedback
    if (this.gatePressTimer > 0) {
      this.gatePressTimer = Math.max(0, this.gatePressTimer - dt);
      const dip = Math.sin((this.gatePressTimer / 0.25) * Math.PI) * 0.06;
      this.gateButtonMesh.position.y = TUBE_TOP_Y + 0.52 - dip;
    } else {
      this.gateButtonMesh.position.y = TUBE_TOP_Y + 0.52;
    }

    for (const kind of ['closedCopper', 'slottedCopper', 'plastic'] as TubeKind[]) {
      const st = this.tubes[kind];
      const y = MAGNET_TOP_Y - (st.dropM / TUBE_LENGTH_M) * MAGNET_TRAVEL_Y;
      this.magnetMeshes[kind].position.y = y;
    }

    // Closed copper tube eddy current rings & damping force arrow
    const closed = this.tubes.closedCopper;
    const magnetY = this.magnetMeshes.closedCopper.position.y;
    const speedMag = Math.abs(closed.velocityMs);
    const showVisuals = this.config.showEddyVisuals && speedMag > 0.01;

    const intensity = showVisuals
      ? THREE.MathUtils.clamp((speedMag / Math.max(0.18, closed.terminalSpeedMs)) * 0.95, 0.12, 1.0)
      : 0;

    // Lower ring ("来拒" when falling down, v > 0)
    const lowerY = magnetY - 0.42;
    const lowerVisible = showVisuals && lowerY >= TUBE_BOTTOM_Y + 0.12;
    this.lowerEddyRing.group.visible = lowerVisible;
    if (lowerVisible) {
      this.lowerEddyRing.group.position.y = lowerY;
      this.lowerEddyRing.ringMat.opacity = intensity * 0.88;
      this.lowerEddyRing.arrowMat.opacity = intensity * 0.96;
      this.lowerEddyRing.ringMat.emissiveIntensity = 0.4 + intensity * 0.9;
      // Rotate CW viewed from +Y when v > 0 (negative Y rotation)
      const sign = closed.velocityMs >= 0 ? -1 : 1;
      const spinSpeed = 2.4 + intensity * 5.2;
      this.lowerEddyRing.arrowsGroup.rotation.y += sign * spinSpeed * dt;
      this.lowerEddyRing.arrowsGroup.scale.x = sign < 0 ? -1 : 1;
    }

    // Upper ring ("去留" when falling down, v > 0 -> opposite direction)
    const upperY = magnetY + 0.42;
    const upperVisible = showVisuals && upperY <= TUBE_TOP_Y - 0.12;
    this.upperEddyRing.group.visible = upperVisible;
    if (upperVisible) {
      this.upperEddyRing.group.position.y = upperY;
      this.upperEddyRing.ringMat.opacity = intensity * 0.88;
      this.upperEddyRing.arrowMat.opacity = intensity * 0.96;
      this.upperEddyRing.ringMat.emissiveIntensity = 0.4 + intensity * 0.9;
      const sign = closed.velocityMs >= 0 ? 1 : -1;
      const spinSpeed = 2.4 + intensity * 5.2;
      this.upperEddyRing.arrowsGroup.rotation.y += sign * spinSpeed * dt;
      this.upperEddyRing.arrowsGroup.scale.x = sign < 0 ? -1 : 1;
    }

    // Damping force arrow (points upward when falling down, downward when dragged up)
    const weightN = 0.04 * 9.8;
    const forceRatio = Math.abs(closed.dampingForceN) / weightN;
    if (showVisuals && forceRatio > 0.04) {
      this.dampingForceArrow.group.position.set(TUBE_X.closedCopper - 0.68, magnetY, 0.18);
      this.dampingForceArrow.group.rotation.z = closed.dampingForceN >= 0 ? 0 : Math.PI;
      this.dampingForceArrow.setLength(THREE.MathUtils.clamp(forceRatio * 1.05, 0.22, 1.45));
    } else {
      this.dampingForceArrow.setLength(0);
    }
  }

  private syncDriveVisuals(dt: number): void {
    this.uMagnetGroup.rotation.y = this.drive.magnetAngleRad;
    this.discGroup.rotation.y = this.drive.discAngleRad;
    this.driveEddyGroup.rotation.y = this.drive.magnetAngleRad;

    const slipMag = Math.abs(this.drive.slipOmegaRadS);
    const discScale = this.config.discType === 'solid' ? 1.0 : 0.18;
    const showVisuals = this.config.showEddyVisuals && slipMag > 0.08;
    const intensity = showVisuals
      ? THREE.MathUtils.clamp((slipMag / 4.2) * discScale, 0.08, 1.0)
      : 0;

    const slipSign = this.drive.slipOmegaRadS >= 0 ? 1 : -1;
    const spinSpeed = 1.8 + Math.min(slipMag, 10) * 1.1;

    this.driveEddyLeft.group.visible = showVisuals;
    this.driveEddyRight.group.visible = showVisuals;

    if (showVisuals) {
      this.driveEddyLeft.ringMat.opacity = intensity * 0.85;
      this.driveEddyLeft.arrowMat.opacity = intensity * 0.95;
      this.driveEddyLeft.arrowsGroup.rotation.y += slipSign * spinSpeed * dt;
      this.driveEddyLeft.arrowsGroup.scale.x = slipSign < 0 ? -1 : 1;

      this.driveEddyRight.ringMat.opacity = intensity * 0.85;
      this.driveEddyRight.arrowMat.opacity = intensity * 0.95;
      this.driveEddyRight.arrowsGroup.rotation.y -= slipSign * spinSpeed * dt;
      this.driveEddyRight.arrowsGroup.scale.x = slipSign > 0 ? -1 : 1;

      // Tangential driving force arrow pointing along magnet rotation direction at N-pole radius
      this.driveTorqueArrow.group.position.set(-1.01, 0.12, 0);
      // Local tangent to CCW rotation around +Y at (-x, 0, 0) is +Z (angle rotation.x = +PI/2)
      this.driveTorqueArrow.group.rotation.set(slipSign >= 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0);
      this.driveTorqueArrow.setLength(THREE.MathUtils.clamp(intensity * 1.05, 0.18, 1.1));
    } else {
      this.driveTorqueArrow.setLength(0);
    }
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const container = this.container;

    if (this.config.mode === 'damping') {
      const closedY = this.magnetMeshes.closedCopper.position.y;
      const showClosedForce =
        this.config.showEddyVisuals && Math.abs(this.tubes.closedCopper.velocityMs) > 0.02;

      this.callbacks.onLabels({
        closedTubeLabel: projectWorldToScreen(
          new THREE.Vector3(TUBE_X.closedCopper, TUBE_TOP_Y + 0.02, 0.55),
          cam,
          container
        ),
        slottedTubeLabel: projectWorldToScreen(
          new THREE.Vector3(TUBE_X.slottedCopper, TUBE_TOP_Y + 0.02, 0.55),
          cam,
          container
        ),
        plasticTubeLabel: projectWorldToScreen(
          new THREE.Vector3(TUBE_X.plastic, TUBE_TOP_Y + 0.02, 0.55),
          cam,
          container
        ),
        dampingForceLabel: showClosedForce
          ? projectWorldToScreen(
              new THREE.Vector3(TUBE_X.closedCopper - 0.85, closedY + 0.55, 0.25),
              cam,
              container
            )
          : hiddenPoint(),
        lowerEddyLabel:
          showClosedForce && this.lowerEddyRing.group.visible
            ? projectWorldToScreen(
                new THREE.Vector3(TUBE_X.closedCopper + 0.62, closedY - 0.42, 0.28),
                cam,
                container
              )
            : hiddenPoint(),
        upperEddyLabel:
          showClosedForce && this.upperEddyRing.group.visible
            ? projectWorldToScreen(
                new THREE.Vector3(TUBE_X.closedCopper + 0.62, closedY + 0.42, 0.28),
                cam,
                container
              )
            : hiddenPoint(),
        driveMagnetLabel: hiddenPoint(),
        driveDiscLabel: hiddenPoint(),
        driveEddyLabel: hiddenPoint(),
      });
    } else {
      const showDriveEddy =
        this.config.showEddyVisuals && Math.abs(this.drive.slipOmegaRadS) > 0.12;
      this.callbacks.onLabels({
        closedTubeLabel: hiddenPoint(),
        slottedTubeLabel: hiddenPoint(),
        plasticTubeLabel: hiddenPoint(),
        dampingForceLabel: hiddenPoint(),
        lowerEddyLabel: hiddenPoint(),
        upperEddyLabel: hiddenPoint(),
        driveMagnetLabel: projectWorldToScreen(
          new THREE.Vector3(0, 1.35, 1.25),
          cam,
          container
        ),
        driveDiscLabel: projectWorldToScreen(
          new THREE.Vector3(1.85, DRIVE_DISC_Y + 0.25, 0),
          cam,
          container
        ),
        driveEddyLabel: showDriveEddy
          ? projectWorldToScreen(
              new THREE.Vector3(-1.35, DRIVE_DISC_Y + 0.42, 0.35),
              cam,
              container
            )
          : hiddenPoint(),
      });
    }
  }

  private emitTelemetry(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryEmit < 65) return;
    this.lastTelemetryEmit = now;
    this.callbacks.onTelemetry(buildTelemetrySnapshot(this.config, this.tubes, this.drive));
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.config.mode === 'damping') {
      stepTubeMagnet(this.tubes.closedCopper, this.config, dt);
      stepTubeMagnet(this.tubes.slottedCopper, this.config, dt);
      stepTubeMagnet(this.tubes.plastic, this.config, dt);
    } else {
      stepDriveSystem(this.drive, this.config, dt);
    }

    this.syncVisuals(dt);
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    this.emitLabels();
    this.emitTelemetry(false);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
