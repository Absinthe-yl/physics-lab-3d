import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  clampRodTheta,
  rodThetaAtTime,
  solveInclineProjectile,
  solveLinkedRod,
} from './physics';
import {
  createApparatusNameplateTexture,
  createHorizontalRailScaleTexture,
  createInclineSurfaceTexture,
  createVerticalWallScaleTexture,
} from './textures';
import {
  LINKED_ROD_CAMERA_PRESETS,
  LinkedRodCameraPresetId,
  LinkedRodProjectileConfig,
  LinkedRodProjectileTelemetry,
} from './types';

const BENCH_TOP_Y = 0.44;
const CORNER_X = -2.45;
const CORNER_Y = BENCH_TOP_Y + 0.26;
const TRACK_Z = 0.14;
const ROD_SCALE = 2.15; // 1 m = 2.15 world units
const HIDDEN_PT: ProjectedPoint = { x: 0, y: 0, visible: false };

export interface LinkedRodProjectileLabels {
  rodA: ProjectedPoint;
  rodB: ProjectedPoint;
  rodVCommon: ProjectedPoint;
  rodTheta: ProjectedPoint;
  incLaunch: ProjectedPoint;
  incBall: ProjectedPoint;
  incTheta: ProjectedPoint;
  incAlpha: ProjectedPoint;
  incRange: ProjectedPoint;
}

export interface LinkedRodProjectileCallbacks {
  onTelemetry: (telemetry: LinkedRodProjectileTelemetry) => void;
  onLabels: (labels: LinkedRodProjectileLabels) => void;
  onConfigDrag: (patch: Partial<LinkedRodProjectileConfig>) => void;
}

interface SculptedArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
}

function createSculptedArrow(colorHex: number, radius = 0.032): SculptedArrow {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.18,
  });

  const shaftGeo = new THREE.CylinderGeometry(radius, radius, 1, 14);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headR = radius * 2.8;
  const headH = radius * 7.8;
  const headGeo = new THREE.ConeGeometry(headR, headH, 16);
  headGeo.translate(0, headH * 0.5, 0);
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
      if (length < 0.08 || dir.lengthSq() < 1e-8) {
        group.visible = false;
        return;
      }
      group.visible = true;
      group.position.copy(origin);
      norm.copy(dir).normalize();
      quat.setFromUnitVectors(up, norm);
      group.quaternion.copy(quat);

      const effHead = Math.min(headH, length * 0.42);
      const shaftLen = Math.max(0.02, length - effHead);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, effHead / headH, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

function createDashedSegment(colorHex: number): THREE.Line {
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(),
    new THREE.Vector3(1, 0, 0),
  ]);
  const mat = new THREE.LineDashedMaterial({
    color: colorHex,
    dashSize: 0.11,
    gapSize: 0.07,
    transparent: true,
    opacity: 0.78,
  });
  const line = new THREE.Line(geo, mat);
  line.computeLineDistances();
  return line;
}

function updateLinePoints(line: THREE.Line, pts: THREE.Vector3[], dashed = true): void {
  line.geometry.dispose();
  line.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  if (dashed) line.computeLineDistances();
}

function createAngleSector(colorHex: number, opacity = 0.22): {
  group: THREE.Group;
  fill: THREE.Mesh;
  arc: THREE.Line;
  update: (
    center: THREE.Vector3,
    radius: number,
    startAngle: number,
    endAngle: number
  ) => void;
} {
  const group = new THREE.Group();
  const fillMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const fill = new THREE.Mesh(new THREE.BufferGeometry(), fillMat);

  const arcMat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.9,
  });
  const arc = new THREE.Line(new THREE.BufferGeometry(), arcMat);

  group.add(fill, arc);

  return {
    group,
    fill,
    arc,
    update(center, radius, startAngle, endAngle) {
      const segs = 28;
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      for (let i = 0; i <= segs; i++) {
        const a = startAngle + (i / segs) * (endAngle - startAngle);
        shape.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
      }
      shape.closePath();

      fill.geometry.dispose();
      fill.geometry = new THREE.ShapeGeometry(shape);
      fill.position.copy(center);

      const arcPts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const a = startAngle + (i / segs) * (endAngle - startAngle);
        arcPts.push(
          new THREE.Vector3(
            center.x + Math.cos(a) * radius,
            center.y + Math.sin(a) * radius,
            center.z + 0.004
          )
        );
      }
      arc.geometry.dispose();
      arc.geometry = new THREE.BufferGeometry().setFromPoints(arcPts);
    },
  };
}

type DragTarget = 'none' | 'sliderA' | 'sliderB' | 'launchV0';

export class LinkedRodProjectileScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: LinkedRodProjectileConfig;
  private callbacks: LinkedRodProjectileCallbacks;

  private maxAnisotropy: number;
  private rafId = 0;
  private lastTimestamp = 0;
  private lastTelemetryEmit = 0;

  // Playback state
  private playing = false;
  private playbackSpeed = 0.5;
  private rodTimeS = 0;
  private inclineTimeS = 0;

  // Mode root groups
  private rodGroup = new THREE.Group();
  private inclineGroup = new THREE.Group();

  // Mode 1: Corner rod objects
  private sliderAGroup = new THREE.Group();
  private sliderBGroup = new THREE.Group();
  private sliderAMat!: THREE.MeshStandardMaterial;
  private sliderBMat!: THREE.MeshStandardMaterial;
  private sliderARing!: THREE.Mesh;
  private sliderBRing!: THREE.Mesh;
  private rodMesh!: THREE.Mesh;
  private rodBandMesh!: THREE.Mesh;

  // Mode 1: Velocity decomposition vectors & guides
  private rodVecGroup = new THREE.Group();
  private arrowV1!: SculptedArrow;
  private arrowVRodA!: SculptedArrow;
  private arrowVPerpA!: SculptedArrow;
  private arrowV2!: SculptedArrow;
  private arrowVRodB!: SculptedArrow;
  private arrowVPerpB!: SculptedArrow;
  private rectLineA1!: THREE.Line;
  private rectLineA2!: THREE.Line;
  private rectLineB1!: THREE.Line;
  private rectLineB2!: THREE.Line;
  private rightAngleA!: THREE.Line;
  private rightAngleB!: THREE.Line;
  private rodThetaArc!: ReturnType<typeof createAngleSector>;

  // Mode 2: Inclined plane objects
  private inclineWedgeGroup = new THREE.Group();
  private inclineSurfaceTex!: THREE.CanvasTexture;
  private launcherGroup = new THREE.Group();
  private launchHandleMesh!: THREE.Mesh;
  private launchHandleMat!: THREE.MeshStandardMaterial;
  private ballMesh!: THREE.Mesh;
  private landingRing!: THREE.Mesh;
  private parabolaLine!: THREE.Line;
  private trailTubeMesh: THREE.Mesh | null = null;
  private trailTubeMat!: THREE.MeshStandardMaterial;
  private builtInclineTheta = -1;

  // Mode 2: Velocity vectors & angle arcs
  private inclineVecGroup = new THREE.Group();
  private arrowVx!: SculptedArrow;
  private arrowVy!: SculptedArrow;
  private arrowVTotal!: SculptedArrow;
  private incRect1!: THREE.Line;
  private incRect2!: THREE.Line;
  private incHorizRef!: THREE.Line;
  private incThetaArc!: ReturnType<typeof createAngleSector>;
  private incAlphaArc!: ReturnType<typeof createAngleSector>;
  private arrowLaunchPreview!: SculptedArrow;

  // Cached Mode 2 geometry mapping
  private incLaunchX = -3.2;
  private incLaunchY = BENCH_TOP_Y + 3.2;
  private incRunW = 6.0;
  private incRiseH = 4.5;
  private incScaleS = 1.0;

  // Direct 3D interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -TRACK_Z);
  private hitTargets: { mesh: THREE.Object3D; target: DragTarget }[] = [];
  private activeDrag: DragTarget = 'none';
  private hoveredTarget: DragTarget = 'none';
  private pointerDownOnCanvas = false;
  private pointerDownPos = new THREE.Vector2();
  private didDragMove = false;

  // Reusable scratch vectors
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpHit = new THREE.Vector3();
  private readonly labelPos = {
    rodA: new THREE.Vector3(),
    rodB: new THREE.Vector3(),
    rodVCommon: new THREE.Vector3(),
    rodTheta: new THREE.Vector3(),
    incLaunch: new THREE.Vector3(),
    incBall: new THREE.Vector3(),
    incTheta: new THREE.Vector3(),
    incAlpha: new THREE.Vector3(),
    incRange: new THREE.Vector3(),
  };

  constructor(
    container: HTMLElement,
    initialConfig: LinkedRodProjectileConfig,
    callbacks: LinkedRodProjectileCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 9.5,
    });
    this.maxAnisotropy = this.stage.renderer.capabilities.getMaxAnisotropy();

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      LINKED_ROD_CAMERA_PRESETS,
      'front',
      {
        minDistance: 5.5,
        maxDistance: 28,
        minHorizontalHalfSpan: 5.8,
      }
    );

    // Sync initial times
    const initRod = solveLinkedRod(
      this.config.rodLengthM,
      this.config.rodThetaDeg,
      this.config.sliderSpeedV2
    );
    this.rodTimeS = initRod.timeS;
    const initInc = solveInclineProjectile(
      this.config.inclineThetaDeg,
      this.config.launchSpeedV0,
      this.config.gravity,
      999
    );
    this.inclineTimeS = initInc.tLandS;

    this.buildBaseBench();
    this.buildRodMode();
    this.buildInclineMode();

    this.stage.scene.add(this.rodGroup, this.inclineGroup);
    this.syncVisibility();
    this.updateRodVisuals();
    this.updateInclineVisuals();

    this.bindEvents();
    this.emitTelemetry(true);
    this.lastTimestamp = performance.now();
    this.animate(this.lastTimestamp);
  }

  private buildBaseBench(): void {
    const baseW = 10.6;
    const baseH = BENCH_TOP_Y;
    const baseD = 2.6;

    const benchMat = new THREE.MeshStandardMaterial({
      color: '#e6e8ed',
      roughness: 0.42,
      metalness: 0.25,
    });
    const benchGeo = new RoundedBoxGeometry(baseW, baseH, baseD, 4, 0.05);
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(0, baseH / 2, 0);
    bench.receiveShadow = true;
    bench.castShadow = true;
    this.stage.scene.add(bench);

    // Subtle dark trim plinth under bench
    const footMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.55,
      metalness: 0.35,
    });
    for (const sx of [-4.6, 4.6]) {
      for (const sz of [-0.95, 0.95]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.06, 20), footMat);
        foot.position.set(sx, 0.03, sz);
        this.stage.scene.add(foot);
      }
    }

    // Dedicated 1:1 aspect ratio anodized nameplate plaque on front face
    const plaqueW = 3.2;
    const plaqueH = 0.28;
    const plaqueD = 0.04;
    const plaqueTex = createApparatusNameplateTexture(plaqueW, plaqueH, this.maxAnisotropy);
    const plaqueBodyMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.4,
      metalness: 0.5,
    });
    const plaqueFrontMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.35,
      metalness: 0.2,
    });
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(plaqueW, plaqueH, plaqueD), [
      plaqueBodyMat,
      plaqueBodyMat,
      plaqueBodyMat,
      plaqueBodyMat,
      plaqueFrontMat,
      plaqueBodyMat,
    ]);
    plaque.position.set(0, baseH * 0.5, baseD / 2 + plaqueD / 2 - 0.005);
    this.stage.scene.add(plaque);
  }

  private buildRodMode(): void {
    // Vertical smooth wall at left corner
    const wallW = 0.62;
    const wallH = 5.4;
    const wallD = 1.15;
    const wallMaxM = wallH / ROD_SCALE;
    const wallTex = createVerticalWallScaleTexture(wallW, wallH, wallMaxM, this.maxAnisotropy);

    const wallSideMat = new THREE.MeshStandardMaterial({
      color: '#d8dee9',
      roughness: 0.38,
      metalness: 0.32,
    });
    const wallFrontMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.45,
      metalness: 0.14,
    });
    const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(wallW, wallH, wallD), [
      wallSideMat,
      wallSideMat,
      wallSideMat,
      wallSideMat,
      wallFrontMat,
      wallSideMat,
    ]);
    wallMesh.position.set(CORNER_X - wallW / 2 - 0.08, CORNER_Y + wallH / 2 - 0.12, 0);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    this.rodGroup.add(wallMesh);

    // Precision vertical chrome guide rail on wall right face
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.18,
      metalness: 0.85,
    });
    const vRail = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, wallH - 0.12, 16), chromeMat);
    vRail.position.set(CORNER_X - 0.02, CORNER_Y + wallH / 2 - 0.12, TRACK_Z);
    this.rodGroup.add(vRail);

    // Horizontal floor guide rail extending rightward from corner
    const hRailW = 6.2;
    const hRailH = 0.26;
    const hRailD = 1.15;
    const hRailMaxM = hRailW / ROD_SCALE;
    const hRailTex = createHorizontalRailScaleTexture(hRailW, hRailH, hRailMaxM, this.maxAnisotropy);

    const hRailFrontMat = new THREE.MeshStandardMaterial({
      map: hRailTex,
      roughness: 0.48,
      metalness: 0.12,
    });
    const hRailMesh = new THREE.Mesh(new THREE.BoxGeometry(hRailW, hRailH, hRailD), [
      wallSideMat,
      wallSideMat,
      wallSideMat,
      wallSideMat,
      hRailFrontMat,
      wallSideMat,
    ]);
    hRailMesh.position.set(CORNER_X + hRailW / 2, BENCH_TOP_Y + hRailH / 2, 0);
    hRailMesh.castShadow = true;
    hRailMesh.receiveShadow = true;
    this.rodGroup.add(hRailMesh);

    // Chrome horizontal guide rod
    const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, hRailW - 0.12, 16), chromeMat);
    hBar.rotation.z = Math.PI / 2;
    hBar.position.set(CORNER_X + hRailW / 2, CORNER_Y - 0.02, TRACK_Z);
    this.rodGroup.add(hBar);

    // Corner right-angle brass bracket
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a359',
      roughness: 0.3,
      metalness: 0.72,
    });
    const cornerBlock = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.24, 0.36, 3, 0.03), brassMat);
    cornerBlock.position.set(CORNER_X - 0.06, CORNER_Y - 0.06, TRACK_Z);
    this.rodGroup.add(cornerBlock);

    // Slider A (Crimson, moves along vertical wall)
    this.sliderAMat = new THREE.MeshStandardMaterial({
      color: '#be123c',
      roughness: 0.28,
      metalness: 0.22,
    });
    const bodyA = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.46, 0.32, 4, 0.05), this.sliderAMat);
    bodyA.castShadow = true;
    const pinA = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.4, 20), brassMat);
    pinA.rotation.x = Math.PI / 2;
    this.sliderARing = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.024, 12, 32),
      new THREE.MeshBasicMaterial({ color: '#fb7185', transparent: true, opacity: 0.0 })
    );
    this.sliderARing.position.z = 0.22;
    const hitA = new THREE.Mesh(
      new THREE.SphereGeometry(0.58, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.sliderAGroup.add(bodyA, pinA, this.sliderARing, hitA);
    this.hitTargets.push({ mesh: hitA, target: 'sliderA' });
    this.rodGroup.add(this.sliderAGroup);

    // Slider B (Cobalt, moves along horizontal floor)
    this.sliderBMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.28,
      metalness: 0.22,
    });
    const bodyB = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.26, 0.32, 4, 0.05), this.sliderBMat);
    bodyB.castShadow = true;
    const pinB = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.4, 20), brassMat);
    pinB.rotation.x = Math.PI / 2;
    this.sliderBRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.024, 12, 32),
      new THREE.MeshBasicMaterial({ color: '#60a5fa', transparent: true, opacity: 0.0 })
    );
    this.sliderBRing.position.z = 0.22;
    const hitB = new THREE.Mesh(
      new THREE.SphereGeometry(0.58, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.sliderBGroup.add(bodyB, pinB, this.sliderBRing, hitB);
    this.hitTargets.push({ mesh: hitB, target: 'sliderB' });
    this.rodGroup.add(this.sliderBGroup);

    // Rigid light rod connecting A and B
    const rodMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.26,
      metalness: 0.68,
    });
    this.rodMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 1, 20), rodMat);
    this.rodMesh.castShadow = true;
    this.rodBandMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.062, 0.22, 20),
      new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.3, metalness: 0.3 })
    );
    this.rodGroup.add(this.rodMesh, this.rodBandMesh);

    // Velocity decomposition vectors & rectangles
    this.arrowV1 = createSculptedArrow(0xe11d48, 0.036);
    this.arrowVRodA = createSculptedArrow(0x059669, 0.034);
    this.arrowVPerpA = createSculptedArrow(0xd97706, 0.028);

    this.arrowV2 = createSculptedArrow(0x2563eb, 0.036);
    this.arrowVRodB = createSculptedArrow(0x059669, 0.034);
    this.arrowVPerpB = createSculptedArrow(0x7c3aed, 0.028);

    this.rectLineA1 = createDashedSegment(0x475569);
    this.rectLineA2 = createDashedSegment(0x475569);
    this.rectLineB1 = createDashedSegment(0x475569);
    this.rectLineB2 = createDashedSegment(0x475569);

    const raMat = new THREE.LineBasicMaterial({ color: 0x059669, transparent: true, opacity: 0.85 });
    this.rightAngleA = new THREE.Line(new THREE.BufferGeometry(), raMat);
    this.rightAngleB = new THREE.Line(new THREE.BufferGeometry(), raMat);

    this.rodThetaArc = createAngleSector(0x059669, 0.18);

    this.rodVecGroup.add(
      this.arrowV1.group,
      this.arrowVRodA.group,
      this.arrowVPerpA.group,
      this.arrowV2.group,
      this.arrowVRodB.group,
      this.arrowVPerpB.group,
      this.rectLineA1,
      this.rectLineA2,
      this.rectLineB1,
      this.rectLineB2,
      this.rightAngleA,
      this.rightAngleB,
      this.rodThetaArc.group
    );
    this.rodGroup.add(this.rodVecGroup);
  }

  private buildInclineMode(): void {
    this.inclineSurfaceTex = createInclineSurfaceTexture(7.0, 1.4, this.maxAnisotropy);
    this.inclineGroup.add(this.inclineWedgeGroup);

    // Top launcher platform & barrel
    const darkMetal = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.32,
      metalness: 0.62,
    });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.56, 20), darkMetal);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(-0.34, 0.12, 0.06);
    barrel.castShadow = true;
    const mount = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.14, 0.54, 3, 0.03), darkMetal);
    mount.position.set(-0.36, -0.05, 0.06);
    this.launcherGroup.add(barrel, mount);
    this.inclineGroup.add(this.launcherGroup);

    // Interactive v0 launch handle sphere (drag horizontally to adjust v0)
    this.launchHandleMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.25,
      metalness: 0.25,
      emissive: '#1d4ed8',
      emissiveIntensity: 0.18,
    });
    this.launchHandleMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 20), this.launchHandleMat);
    const launchHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.launchHandleMesh.add(launchHit);
    this.hitTargets.push({ mesh: launchHit, target: 'launchV0' });
    this.inclineGroup.add(this.launchHandleMesh);

    this.arrowLaunchPreview = createSculptedArrow(0x2563eb, 0.028);
    this.inclineGroup.add(this.arrowLaunchPreview.group);

    // Projectile ball (metallic crimson sphere)
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.155, 28, 28),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        roughness: 0.2,
        metalness: 0.32,
      })
    );
    this.ballMesh.castShadow = true;
    this.inclineGroup.add(this.ballMesh);

    // Landing target ring
    this.landingRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.026, 12, 32),
      new THREE.MeshStandardMaterial({
        color: '#059669',
        roughness: 0.3,
        metalness: 0.3,
      })
    );
    this.inclineGroup.add(this.landingRing);

    // Full dashed parabola
    this.parabolaLine = createDashedSegment(0x64748b);
    this.inclineGroup.add(this.parabolaLine);

    // Glowing 3D tube trail material
    this.trailTubeMat = new THREE.MeshStandardMaterial({
      color: '#3b82f6',
      emissive: '#2563eb',
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.15,
    });

    // Velocity vectors & angle arcs
    this.arrowVx = createSculptedArrow(0x2563eb, 0.03);
    this.arrowVy = createSculptedArrow(0xd97706, 0.03);
    this.arrowVTotal = createSculptedArrow(0xe11d48, 0.036);
    this.incRect1 = createDashedSegment(0x475569);
    this.incRect2 = createDashedSegment(0x475569);
    this.incHorizRef = createDashedSegment(0x0f172a);
    this.incThetaArc = createAngleSector(0x2563eb, 0.2);
    this.incAlphaArc = createAngleSector(0xe11d48, 0.22);

    this.inclineVecGroup.add(
      this.arrowVx.group,
      this.arrowVy.group,
      this.arrowVTotal.group,
      this.incRect1,
      this.incRect2,
      this.incHorizRef,
      this.incThetaArc.group,
      this.incAlphaArc.group
    );
    this.inclineGroup.add(this.inclineVecGroup);
  }

  private rebuildInclineWedge(thetaDeg: number): void {
    if (Math.abs(this.builtInclineTheta - thetaDeg) < 1e-4) return;
    this.builtInclineTheta = thetaDeg;

    while (this.inclineWedgeGroup.children.length > 0) {
      const child = this.inclineWedgeGroup.children[0] as THREE.Mesh;
      this.inclineWedgeGroup.remove(child);
      child.geometry?.dispose();
    }

    const thetaRad = THREE.MathUtils.degToRad(thetaDeg);
    const tanT = Math.tan(thetaRad);
    const maxRun = 6.9;
    const maxRise = 4.35;
    this.incRunW = Math.min(maxRun, maxRise / tanT);
    this.incRiseH = this.incRunW * tanT;
    this.incLaunchX = -this.incRunW * 0.48;
    this.incLaunchY = BENCH_TOP_Y + this.incRiseH;

    const depth = 1.45;
    const shape = new THREE.Shape();
    shape.moveTo(this.incLaunchX, BENCH_TOP_Y);
    shape.lineTo(this.incLaunchX + this.incRunW, BENCH_TOP_Y);
    shape.lineTo(this.incLaunchX, this.incLaunchY);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    extrudeGeo.translate(0, 0, -depth / 2);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#dce3ec',
      roughness: 0.42,
      metalness: 0.22,
    });
    const wedge = new THREE.Mesh(extrudeGeo, bodyMat);
    wedge.castShadow = true;
    wedge.receiveShadow = true;
    this.inclineWedgeGroup.add(wedge);

    // Top calibrated inclined surface plate
    const slopeLen = Math.hypot(this.incRunW, this.incRiseH);
    const plateMat = new THREE.MeshStandardMaterial({
      map: this.inclineSurfaceTex,
      roughness: 0.36,
      metalness: 0.15,
    });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.05, depth + 0.04), plateMat);
    plate.position.set(
      this.incLaunchX + this.incRunW / 2,
      BENCH_TOP_Y + this.incRiseH / 2 + 0.015,
      0
    );
    plate.rotation.z = -thetaRad;
    plate.receiveShadow = true;
    this.inclineWedgeGroup.add(plate);

    // Position top launcher
    this.launcherGroup.position.set(this.incLaunchX, this.incLaunchY, 0);
  }

  private syncVisibility(): void {
    const isRod = this.config.mode === 'rod';
    this.rodGroup.visible = isRod;
    this.inclineGroup.visible = !isRod;
    this.rodVecGroup.visible = isRod && this.config.showVectors;
    this.inclineVecGroup.visible = !isRod && this.config.showVectors;
  }

  private updateRodVisuals(): void {
    const rod = solveLinkedRod(
      this.config.rodLengthM,
      this.config.rodThetaDeg,
      this.config.sliderSpeedV2
    );
    const posA = new THREE.Vector3(CORNER_X, CORNER_Y + rod.yAM * ROD_SCALE, TRACK_Z);
    const posB = new THREE.Vector3(CORNER_X + rod.xBM * ROD_SCALE, CORNER_Y, TRACK_Z);

    this.sliderAGroup.position.copy(posA);
    this.sliderBGroup.position.copy(posB);

    // Orient rigid rod between A and B
    const rodA = posA.clone().setZ(TRACK_Z + 0.05);
    const rodB = posB.clone().setZ(TRACK_Z + 0.05);
    this.tmpDir.subVectors(rodB, rodA);
    const len = this.tmpDir.length();
    this.rodMesh.position.copy(rodA).addScaledVector(this.tmpDir, 0.5);
    this.rodMesh.scale.set(1, len, 1);
    const unitRod = this.tmpDir.clone().normalize();
    this.rodMesh.quaternion.setFromUnitVectors(this.upVec, unitRod);

    this.rodBandMesh.position.copy(this.rodMesh.position);
    this.rodBandMesh.quaternion.copy(this.rodMesh.quaternion);

    // Hover/drag highlight ring
    (this.sliderARing.material as THREE.MeshBasicMaterial).opacity =
      this.activeDrag === 'sliderA' || this.hoveredTarget === 'sliderA' ? 0.9 : 0;
    (this.sliderBRing.material as THREE.MeshBasicMaterial).opacity =
      this.activeDrag === 'sliderB' || this.hoveredTarget === 'sliderB' ? 0.9 : 0;

    // Velocity decomposition arrows & rectangles
    const sinT = Math.sin(rod.thetaRad);
    const cosT = Math.cos(rod.thetaRad);
    const vScale = Math.min(0.64, 2.05 / Math.max(rod.v1, rod.v2, 1.4));
    const vecZ = TRACK_Z + 0.16;

    const origA = new THREE.Vector3(posA.x, posA.y, vecZ);
    const origB = new THREE.Vector3(posB.x, posB.y, vecZ);

    const dirDown = new THREE.Vector3(0, -1, 0);
    const dirRight = new THREE.Vector3(1, 0, 0);
    const dirAlong = new THREE.Vector3(sinT, -cosT, 0);
    const dirPerpA = new THREE.Vector3(-cosT, -sinT, 0);
    const dirPerpB = new THREE.Vector3(cosT, sinT, 0);

    const lenV1 = rod.v1 * vScale;
    const lenV2 = rod.v2 * vScale;
    const lenVRod = rod.vRodA * vScale;
    const lenVPerpA = rod.vPerpA * vScale;
    const lenVPerpB = rod.vPerpB * vScale;

    this.arrowV1.setVector(origA, dirDown, lenV1);
    this.arrowVRodA.setVector(origA, dirAlong, lenVRod);
    this.arrowVPerpA.setVector(origA, dirPerpA, lenVPerpA);

    this.arrowV2.setVector(origB, dirRight, lenV2);
    this.arrowVRodB.setVector(origB, dirAlong, lenVRod);
    this.arrowVPerpB.setVector(origB, dirPerpB, lenVPerpB);

    // Decomposition rectangle lines at A
    const tipV1 = origA.clone().addScaledVector(dirDown, lenV1);
    const tipVRodA = origA.clone().addScaledVector(dirAlong, lenVRod);
    const tipVPerpA = origA.clone().addScaledVector(dirPerpA, lenVPerpA);
    updateLinePoints(this.rectLineA1, [tipVRodA, tipV1]);
    updateLinePoints(this.rectLineA2, [tipVPerpA, tipV1]);

    // Right angle corner near tipVRodA
    const raSize = Math.min(0.18, lenVRod * 0.25, lenVPerpA * 0.25);
    const raA1 = tipVRodA.clone().addScaledVector(dirAlong, -raSize);
    const raA2 = raA1.clone().addScaledVector(dirPerpA, raSize);
    const raA3 = tipVRodA.clone().addScaledVector(dirPerpA, raSize);
    updateLinePoints(this.rightAngleA, [raA1, raA2, raA3], false);

    // Decomposition rectangle lines at B
    const tipV2 = origB.clone().addScaledVector(dirRight, lenV2);
    const tipVRodB = origB.clone().addScaledVector(dirAlong, lenVRod);
    const tipVPerpB = origB.clone().addScaledVector(dirPerpB, lenVPerpB);
    updateLinePoints(this.rectLineB1, [tipVRodB, tipV2]);
    updateLinePoints(this.rectLineB2, [tipVPerpB, tipV2]);

    const raSizeB = Math.min(0.18, lenVRod * 0.25, lenVPerpB * 0.25);
    const raB1 = tipVRodB.clone().addScaledVector(dirAlong, -raSizeB);
    const raB2 = raB1.clone().addScaledVector(dirPerpB, raSizeB);
    const raB3 = tipVRodB.clone().addScaledVector(dirPerpB, raSizeB);
    updateLinePoints(this.rightAngleB, [raB1, raB2, raB3], false);

    // Angle theta sector at A (from -PI/2 downward to -PI/2 + thetaRad)
    const arcR = 0.72;
    this.rodThetaArc.update(
      new THREE.Vector3(posA.x, posA.y, TRACK_Z + 0.08),
      arcR,
      -Math.PI / 2,
      -Math.PI / 2 + rod.thetaRad
    );

    // Label world anchors
    this.labelPos.rodA.set(posA.x - 0.62, posA.y + 0.16, vecZ);
    this.labelPos.rodB.set(posB.x + Math.max(0.75, lenV2 * 0.6), posB.y + 0.42, vecZ);
    this.labelPos.rodVCommon.set(
      (posA.x + posB.x) * 0.5 + cosT * 0.42,
      (posA.y + posB.y) * 0.5 + sinT * 0.42,
      vecZ
    );
    const midAngle = -Math.PI / 2 + rod.thetaRad * 0.5;
    this.labelPos.rodTheta.set(
      posA.x + Math.cos(midAngle) * (arcR + 0.32),
      posA.y + Math.sin(midAngle) * (arcR + 0.32),
      vecZ
    );
  }

  private updateInclineVisuals(): void {
    this.rebuildInclineWedge(this.config.inclineThetaDeg);
    const inc = solveInclineProjectile(
      this.config.inclineThetaDeg,
      this.config.launchSpeedV0,
      this.config.gravity,
      this.inclineTimeS
    );

    // Isotropic scale S maps exact physical parabola onto the inclined plane cleanly
    // while visibly lengthening the range down the slope as v0 grows from 2 to 8 m/s!
    const targetFrac = Math.max(
      0.32,
      Math.min(0.86, 0.36 + 0.48 * ((this.config.launchSpeedV0 - 2.0) / 6.0))
    );
    this.incScaleS = (this.incRunW * targetFrac) / Math.max(0.01, inc.xLandM);

    const ballZ = 0.14;
    const startY = this.incLaunchY + 0.14;
    const toWorld = (xm: number, ym: number, z = ballZ) =>
      new THREE.Vector3(this.incLaunchX + xm * this.incScaleS, startY - ym * this.incScaleS, z);

    // Launch handle & preview arrow
    const previewLen = 0.55 + ((this.config.launchSpeedV0 - 2.0) / 6.0) * 1.15;
    const launchOrigin = new THREE.Vector3(this.incLaunchX, startY, ballZ);
    this.arrowLaunchPreview.setVector(launchOrigin, new THREE.Vector3(1, 0, 0), previewLen);
    this.launchHandleMesh.position.set(this.incLaunchX + previewLen, startY, ballZ);
    this.launchHandleMat.emissiveIntensity =
      this.activeDrag === 'launchV0' || this.hoveredTarget === 'launchV0' ? 0.55 : 0.18;

    // Full dashed parabola
    const curveSamples = 56;
    const fullPts: THREE.Vector3[] = [];
    for (let i = 0; i <= curveSamples; i++) {
      const tt = (i / curveSamples) * inc.tLandS;
      fullPts.push(toWorld(inc.v0 * tt, 0.5 * inc.gravity * tt * tt, ballZ));
    }
    updateLinePoints(this.parabolaLine, fullPts, true);

    // Progressive glowing 3D tube trail from t = 0 to current time
    if (this.trailTubeMesh) {
      this.inclineGroup.remove(this.trailTubeMesh);
      this.trailTubeMesh.geometry.dispose();
      this.trailTubeMesh = null;
    }
    if (inc.timeS > 0.015) {
      const trailPts: THREE.Vector3[] = [];
      const segs = 36;
      for (let i = 0; i <= segs; i++) {
        const tt = (i / segs) * inc.timeS;
        trailPts.push(toWorld(inc.v0 * tt, 0.5 * inc.gravity * tt * tt, ballZ));
      }
      const curve = new THREE.CatmullRomCurve3(trailPts);
      const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.036, 10, false);
      this.trailTubeMesh = new THREE.Mesh(tubeGeo, this.trailTubeMat);
      this.inclineGroup.add(this.trailTubeMesh);
    }

    // Ball current position
    const ballPos = toWorld(inc.xM, inc.yM, ballZ);
    this.ballMesh.position.copy(ballPos);

    // Landing marker ring flush on incline
    const landPos = toWorld(inc.xLandM, inc.yLandM, ballZ);
    this.landingRing.position.set(landPos.x, landPos.y - 0.04, 0.06);
    this.landingRing.rotation.set(Math.PI / 2, 0, -inc.thetaRad);

    // Velocity vectors at current ball position (preserving exact angle alpha!)
    const vScale = Math.min(0.24, 1.85 / Math.max(inc.vLand, 4.0));
    const vxLen = inc.vx * vScale;
    const vyLen = inc.vy * vScale;
    const vLen = inc.speed * vScale;
    const vecOrigin = ballPos.clone().setZ(ballZ + 0.08);

    this.arrowVx.setVector(vecOrigin, new THREE.Vector3(1, 0, 0), vxLen);
    this.arrowVy.setVector(vecOrigin, new THREE.Vector3(0, -1, 0), vyLen);
    this.arrowVTotal.setVector(vecOrigin, new THREE.Vector3(inc.vx, -inc.vy, 0), vLen);

    const tipVx = vecOrigin.clone().add(new THREE.Vector3(vxLen, 0, 0));
    const tipVy = vecOrigin.clone().add(new THREE.Vector3(0, -vyLen, 0));
    const tipV = vecOrigin.clone().add(new THREE.Vector3(vxLen, -vyLen, 0));
    updateLinePoints(this.incRect1, [tipVx, tipV], true);
    updateLinePoints(this.incRect2, [tipVy, tipV], true);

    // Horizontal reference line at landing point for angle alpha
    const landRefOrigin = landPos.clone().setZ(ballZ + 0.06);
    updateLinePoints(
      this.incHorizRef,
      [landRefOrigin, landRefOrigin.clone().add(new THREE.Vector3(1.45, 0, 0))],
      true
    );

    // Slope angle theta arc at bottom-right corner of wedge
    const baseVertex = new THREE.Vector3(
      this.incLaunchX + this.incRunW,
      BENCH_TOP_Y + 0.03,
      0.76
    );
    const thetaArcR = 0.85;
    this.incThetaArc.update(
      baseVertex,
      thetaArcR,
      Math.PI - inc.thetaRad,
      Math.PI
    );

    // Impact velocity angle alpha arc at landing point (below horizontal)
    const alphaRad = THREE.MathUtils.degToRad(inc.alphaLandDeg);
    const alphaArcR = 0.72;
    this.incAlphaArc.update(landRefOrigin, alphaArcR, -alphaRad, 0);

    // Label anchors
    this.labelPos.incLaunch.set(this.incLaunchX + previewLen * 0.55, startY + 0.44, ballZ);
    this.labelPos.incBall.set(ballPos.x + 0.42, ballPos.y + 0.42, ballZ + 0.1);
    const thetaMid = Math.PI - inc.thetaRad * 0.5;
    this.labelPos.incTheta.set(
      baseVertex.x + Math.cos(thetaMid) * (thetaArcR + 0.34),
      baseVertex.y + Math.sin(thetaMid) * (thetaArcR + 0.34),
      0.8
    );
    const alphaMid = -alphaRad * 0.5;
    this.labelPos.incAlpha.set(
      landRefOrigin.x + Math.cos(alphaMid) * (alphaArcR + 0.36),
      landRefOrigin.y + Math.sin(alphaMid) * (alphaArcR + 0.36),
      ballZ + 0.1
    );
    this.labelPos.incRange.set(landPos.x - 0.15, landPos.y - 0.55, ballZ + 0.1);
  }

  private emitTelemetry(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryEmit < 32) return;
    this.lastTelemetryEmit = now;

    const rod = solveLinkedRod(
      this.config.rodLengthM,
      this.config.rodThetaDeg,
      this.config.sliderSpeedV2
    );
    const incline = solveInclineProjectile(
      this.config.inclineThetaDeg,
      this.config.launchSpeedV0,
      this.config.gravity,
      this.inclineTimeS
    );

    const isRod = this.config.mode === 'rod';
    this.callbacks.onTelemetry({
      mode: this.config.mode,
      rod,
      incline,
      timeS: isRod ? this.rodTimeS : incline.timeS,
      durationS: isRod ? rod.durationS : incline.tLandS,
      playing: this.playing,
    });
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const isRod = this.config.mode === 'rod';
    const showVec = this.config.showVectors;

    this.callbacks.onLabels({
      rodA: isRod ? projectWorldToScreen(this.labelPos.rodA, cam, el) : HIDDEN_PT,
      rodB: isRod ? projectWorldToScreen(this.labelPos.rodB, cam, el) : HIDDEN_PT,
      rodVCommon:
        isRod && showVec ? projectWorldToScreen(this.labelPos.rodVCommon, cam, el) : HIDDEN_PT,
      rodTheta:
        isRod && showVec ? projectWorldToScreen(this.labelPos.rodTheta, cam, el) : HIDDEN_PT,
      incLaunch: !isRod ? projectWorldToScreen(this.labelPos.incLaunch, cam, el) : HIDDEN_PT,
      incBall: !isRod ? projectWorldToScreen(this.labelPos.incBall, cam, el) : HIDDEN_PT,
      incTheta:
        !isRod && showVec ? projectWorldToScreen(this.labelPos.incTheta, cam, el) : HIDDEN_PT,
      incAlpha:
        !isRod && showVec ? projectWorldToScreen(this.labelPos.incAlpha, cam, el) : HIDDEN_PT,
      incRange: !isRod ? projectWorldToScreen(this.labelPos.incRange, cam, el) : HIDDEN_PT,
    });
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickTarget(): DragTarget {
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const activeMeshes = this.hitTargets
      .filter((t) =>
        this.config.mode === 'rod'
          ? t.target === 'sliderA' || t.target === 'sliderB'
          : t.target === 'launchV0'
      )
      .map((t) => t.mesh);

    const hits = this.raycaster.intersectObjects(activeMeshes, false);
    if (hits.length === 0) return 'none';
    const found = this.hitTargets.find((t) => t.mesh === hits[0].object);
    return found ? found.target : 'none';
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownOnCanvas = true;
    this.didDragMove = false;
    this.pointerDownPos.set(e.clientX, e.clientY);
    this.updatePointerNdc(e);

    const picked = this.pickTarget();
    if (picked !== 'none') {
      this.activeDrag = picked;
      this.playing = false;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      e.preventDefault();
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    if (this.activeDrag !== 'none') {
      if (
        Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 4
      ) {
        this.didDragMove = true;
      }

      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpHit)) {
        if (this.activeDrag === 'sliderA') {
          const yM = Math.max(0.1, (this.tmpHit.y - CORNER_Y) / ROD_SCALE);
          const cosT = Math.max(0.2588, Math.min(0.9659, yM / this.config.rodLengthM));
          const thetaDeg = Math.round(clampRodTheta(THREE.MathUtils.radToDeg(Math.acos(cosT))) * 2) / 2;
          this.config.rodThetaDeg = thetaDeg;
          const rod = solveLinkedRod(
            this.config.rodLengthM,
            thetaDeg,
            this.config.sliderSpeedV2
          );
          this.rodTimeS = rod.timeS;
          this.updateRodVisuals();
          this.callbacks.onConfigDrag({ rodThetaDeg: thetaDeg });
          this.emitTelemetry();
        } else if (this.activeDrag === 'sliderB') {
          const xM = Math.max(0.1, (this.tmpHit.x - CORNER_X) / ROD_SCALE);
          const sinT = Math.max(0.2588, Math.min(0.9659, xM / this.config.rodLengthM));
          const thetaDeg = Math.round(clampRodTheta(THREE.MathUtils.radToDeg(Math.asin(sinT))) * 2) / 2;
          this.config.rodThetaDeg = thetaDeg;
          const rod = solveLinkedRod(
            this.config.rodLengthM,
            thetaDeg,
            this.config.sliderSpeedV2
          );
          this.rodTimeS = rod.timeS;
          this.updateRodVisuals();
          this.callbacks.onConfigDrag({ rodThetaDeg: thetaDeg });
          this.emitTelemetry();
        } else if (this.activeDrag === 'launchV0') {
          const dx = this.tmpHit.x - this.incLaunchX;
          const frac = Math.max(0, Math.min(1, (dx - 0.55) / 1.15));
          const v0 = Math.round((2.0 + frac * 6.0) * 10) / 10;
          this.config.launchSpeedV0 = v0;
          const inc = solveInclineProjectile(
            this.config.inclineThetaDeg,
            v0,
            this.config.gravity,
            999
          );
          this.inclineTimeS = inc.tLandS;
          this.updateInclineVisuals();
          this.callbacks.onConfigDrag({ launchSpeedV0: v0 });
          this.emitTelemetry();
        }
      }
      return;
    }

    const hovered = this.pickTarget();
    if (hovered !== this.hoveredTarget) {
      this.hoveredTarget = hovered;
      this.stage.renderer.domElement.style.cursor = hovered !== 'none' ? 'grab' : 'default';
      if (this.config.mode === 'rod') this.updateRodVisuals();
      else this.updateInclineVisuals();
    }
  };

  private onPointerUp = (): void => {
    const wasOnCanvas = this.pointerDownOnCanvas;
    this.pointerDownOnCanvas = false;

    if (this.activeDrag !== 'none') {
      const wasLaunchClick = this.activeDrag === 'launchV0' && !this.didDragMove && wasOnCanvas;
      this.activeDrag = 'none';
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor =
        this.hoveredTarget !== 'none' ? 'grab' : 'default';
      if (wasLaunchClick) {
        this.restartPlayback();
      }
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
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  public updateConfig(next: LinkedRodProjectileConfig): void {
    const modeChanged = next.mode !== this.config.mode;
    const rodParamChanged =
      next.rodThetaDeg !== this.config.rodThetaDeg ||
      next.rodLengthM !== this.config.rodLengthM ||
      next.sliderSpeedV2 !== this.config.sliderSpeedV2;
    const incParamChanged =
      next.inclineThetaDeg !== this.config.inclineThetaDeg ||
      next.launchSpeedV0 !== this.config.launchSpeedV0 ||
      next.gravity !== this.config.gravity;

    this.config = { ...next };
    this.syncVisibility();

    if (modeChanged) {
      this.playing = false;
      if (this.config.mode === 'incline') {
        const inc = solveInclineProjectile(
          this.config.inclineThetaDeg,
          this.config.launchSpeedV0,
          this.config.gravity,
          999
        );
        this.inclineTimeS = inc.tLandS;
      }
    }

    if (rodParamChanged) {
      const rod = solveLinkedRod(
        this.config.rodLengthM,
        this.config.rodThetaDeg,
        this.config.sliderSpeedV2
      );
      this.rodTimeS = rod.timeS;
    }

    if (incParamChanged) {
      const inc = solveInclineProjectile(
        this.config.inclineThetaDeg,
        this.config.launchSpeedV0,
        this.config.gravity,
        999
      );
      if (this.inclineTimeS > inc.tLandS || !this.playing) {
        this.inclineTimeS = inc.tLandS;
      }
    }

    this.updateRodVisuals();
    this.updateInclineVisuals();
    this.emitTelemetry(true);
  }

  public togglePlay(): void {
    if (this.playing) {
      this.playing = false;
      this.emitTelemetry(true);
      return;
    }

    if (this.config.mode === 'rod') {
      const rod = solveLinkedRod(
        this.config.rodLengthM,
        this.config.rodThetaDeg,
        this.config.sliderSpeedV2
      );
      if (this.rodTimeS >= rod.durationS - 0.02) {
        this.rodTimeS = 0;
      }
    } else {
      const inc = solveInclineProjectile(
        this.config.inclineThetaDeg,
        this.config.launchSpeedV0,
        this.config.gravity,
        this.inclineTimeS
      );
      if (this.inclineTimeS >= inc.tLandS - 0.01) {
        this.inclineTimeS = 0;
      }
    }
    this.playing = true;
    this.emitTelemetry(true);
  }

  public restartPlayback(): void {
    if (this.config.mode === 'rod') {
      this.rodTimeS = 0;
      const theta = rodThetaAtTime(this.config.rodLengthM, this.config.sliderSpeedV2, 0);
      this.config.rodThetaDeg = theta;
      this.updateRodVisuals();
      this.callbacks.onConfigDrag({ rodThetaDeg: theta });
    } else {
      this.inclineTimeS = 0;
      this.updateInclineVisuals();
    }
    this.playing = true;
    this.emitTelemetry(true);
  }

  public seekTime(t: number): void {
    this.playing = false;
    if (this.config.mode === 'rod') {
      const rod = solveLinkedRod(
        this.config.rodLengthM,
        this.config.rodThetaDeg,
        this.config.sliderSpeedV2
      );
      this.rodTimeS = Math.max(0, Math.min(rod.durationS, t));
      const theta =
        Math.round(rodThetaAtTime(this.config.rodLengthM, this.config.sliderSpeedV2, this.rodTimeS) * 2) / 2;
      this.config.rodThetaDeg = theta;
      this.updateRodVisuals();
      this.callbacks.onConfigDrag({ rodThetaDeg: theta });
    } else {
      const inc = solveInclineProjectile(
        this.config.inclineThetaDeg,
        this.config.launchSpeedV0,
        this.config.gravity,
        t
      );
      this.inclineTimeS = inc.timeS;
      this.updateInclineVisuals();
    }
    this.emitTelemetry(true);
  }

  public setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = speed;
  }

  public setCameraPreset(presetId: LinkedRodCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private animate = (now: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;

    if (this.playing) {
      const simDt = dt * this.playbackSpeed;
      if (this.config.mode === 'rod') {
        const rod = solveLinkedRod(
          this.config.rodLengthM,
          this.config.rodThetaDeg,
          this.config.sliderSpeedV2
        );
        this.rodTimeS += simDt;
        if (this.rodTimeS >= rod.durationS) {
          this.rodTimeS = rod.durationS;
          this.playing = false;
        }
        const theta = rodThetaAtTime(
          this.config.rodLengthM,
          this.config.sliderSpeedV2,
          this.rodTimeS
        );
        this.config.rodThetaDeg = theta;
        this.updateRodVisuals();
        this.callbacks.onConfigDrag({ rodThetaDeg: Math.round(theta * 2) / 2 });
        this.emitTelemetry();
      } else {
        const inc = solveInclineProjectile(
          this.config.inclineThetaDeg,
          this.config.launchSpeedV0,
          this.config.gravity,
          this.inclineTimeS + simDt
        );
        this.inclineTimeS = inc.timeS;
        if (inc.landed) {
          this.playing = false;
        }
        this.updateInclineVisuals();
        this.emitTelemetry();
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    this.inclineSurfaceTex?.dispose();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
