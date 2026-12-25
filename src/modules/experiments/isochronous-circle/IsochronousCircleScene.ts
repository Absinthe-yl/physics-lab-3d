import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { clampMiddleAngle, solveIsochronousSystem } from './physics';
import {
  createBaseScaleTexture,
  createColumnScaleTexture,
  createNameplateTexture,
} from './textures';
import {
  ISOCHRONOUS_CAMERA_PRESETS,
  IsochronousCameraPresetId,
  IsochronousConfig,
  IsochronousTelemetry,
} from './types';

export interface IsochronousLabels {
  topOrBase: ProjectedPoint;
  tracks: [ProjectedPoint, ProjectedPoint, ProjectedPoint];
}

export interface IsochronousSceneCallbacks {
  onTelemetry: (telemetry: IsochronousTelemetry) => void;
  onLabels: (labels: IsochronousLabels) => void;
  onMiddleAngleDrag: (angleDeg: number) => void;
}

const BASE_W = 6.8;
const BASE_H = 0.26;
const BASE_D = 1.64;
const BASE_TOP_Y = BASE_H;

const CIRCLE_SCALE = 1.95; // world units per meter in circle mode
const RING_BOTTOM_Y = BASE_TOP_Y + 0.26;

const SAME_BASE_SCALE = 1.38; // world units per meter in same-base mode
const RAMP_FLOOR_Y = BASE_TOP_Y + 0.18;
const COLUMN_HEIGHT_M = 4.0;
const COLUMN_RADIUS = 0.078;

const BALL_RADIUS = 0.115;
const TRACK_LANE_Z: [number, number, number] = [-0.22, 0.0, 0.22];
const TRACK_COLORS: [number, number, number] = [0xe11d48, 0x2563eb, 0xd97706];
const TRACK_EMISSIVES: [number, number, number] = [0x9f1239, 0x1d4ed8, 0xb45309];

interface TrackVisual {
  group: THREE.Group;
  railLeft: THREE.Mesh;
  railRight: THREE.Mesh;
  accentStrip: THREE.Mesh;
  endStop: THREE.Mesh;
  arrivalPulse: THREE.Mesh;
  ball: THREE.Mesh;
  ballMat: THREE.MeshStandardMaterial;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  normalUp: THREE.Vector3;
  labelWorld: THREE.Vector3;
}

export class IsochronousCircleScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: IsochronousSceneCallbacks;

  private config: IsochronousConfig;
  private timeS = 0;
  private playing = false;
  private speed = 1;
  private lastTelemetryEmit = 0;

  // Groups
  private circleGroup = new THREE.Group();
  private sameBaseGroup = new THREE.Group();

  // Circle mode meshes
  private ringFront!: THREE.Mesh;
  private ringBack!: THREE.Mesh;
  private ringSpacersGroup = new THREE.Group();
  private cradleGroup = new THREE.Group();
  private diameterLine!: THREE.Line;
  private topReleaseGate!: THREE.Mesh;
  private circleDragHandle!: THREE.Group;
  private circleDragGlow!: THREE.Mesh;

  // Same-base mode meshes
  private verticalColumn!: THREE.Mesh;
  private baseRailMesh!: THREE.Mesh;
  private finishGateGroup = new THREE.Group();
  private rampDragHandle!: THREE.Group;
  private rampDragGlow!: THREE.Mesh;

  // Shared tracks & angle arc
  private tracks: TrackVisual[] = [];
  private angleArcMesh!: THREE.Mesh;
  private angleArcMat!: THREE.MeshBasicMaterial;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private draggingHandle = false;
  private pointerDownOnCanvas = false;
  private pointerDownPos = new THREE.Vector2();

  // Lifecycle
  private rafId = 0;
  private lastFrameTime = performance.now();
  private resizeObserver: ResizeObserver;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(
    container: HTMLElement,
    initialConfig: IsochronousConfig,
    callbacks: IsochronousSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 9,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      ISOCHRONOUS_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.5,
        maxDistance: 28,
        minHorizontalHalfSpan: 3.6,
      }
    );

    this.buildLabBase();
    this.buildCircleAssembly();
    this.buildSameBaseAssembly();
    this.buildTracksAndBalls();
    this.buildAngleArc();

    this.syncGeometryToConfig();
    this.updateBallsForCurrentTime();
    this.emitTelemetry(true);

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.lastFrameTime = performance.now();
    this.animate();
  }

  private trackDisposable<T extends { dispose: () => void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private buildLabBase(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    const baseScaleTex = this.trackDisposable(
      createBaseScaleTexture(BASE_W, BASE_H, maxAniso)
    );
    const sideMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#e5e7eb',
        roughness: 0.45,
        metalness: 0.25,
      })
    );
    const topMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        roughness: 0.38,
        metalness: 0.2,
      })
    );
    const frontMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        map: baseScaleTex,
        roughness: 0.42,
        metalness: 0.12,
      })
    );

    const baseGeo = this.trackDisposable(new THREE.BoxGeometry(BASE_W, BASE_H, BASE_D));
    const baseMesh = new THREE.Mesh(baseGeo, [
      sideMat,
      sideMat,
      topMat,
      sideMat,
      frontMat,
      sideMat,
    ]);
    baseMesh.position.set(0, BASE_H / 2, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.stage.scene.add(baseMesh);

    // Subtle dark rubber feet
    const footGeo = this.trackDisposable(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 24));
    const footMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 })
    );
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const foot = new THREE.Mesh(footGeo, footMat);
        foot.position.set(sx * (BASE_W / 2 - 0.35), 0.02, sz * (BASE_D / 2 - 0.24));
        this.stage.scene.add(foot);
      }
    }

    // Dedicated 1:1 aspect ratio 3D nameplate plaque ('等时圆模型' ONLY)
    const plaqueW = 1.76;
    const plaqueH = 0.24;
    const plaqueD = 0.024;
    const plaqueTex = this.trackDisposable(
      createNameplateTexture(plaqueW, plaqueH, maxAniso)
    );
    const plaqueDarkMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#1b222d',
        roughness: 0.38,
        metalness: 0.5,
      })
    );
    const plaqueFrontMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    const plaqueGeo = this.trackDisposable(
      new THREE.BoxGeometry(plaqueW, plaqueH, plaqueD)
    );
    const plaqueMesh = new THREE.Mesh(plaqueGeo, [
      plaqueDarkMat,
      plaqueDarkMat,
      plaqueDarkMat,
      plaqueDarkMat,
      plaqueFrontMat,
      plaqueDarkMat,
    ]);
    plaqueMesh.position.set(0, BASE_H / 2, BASE_D / 2 + plaqueD / 2 + 0.002);
    plaqueMesh.castShadow = true;
    this.stage.scene.add(plaqueMesh);
  }

  private buildCircleAssembly(): void {
    const steelMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.24,
        metalness: 0.85,
      })
    );
    const darkAnodizedMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.38,
        metalness: 0.65,
      })
    );

    // Double-rimmed steel ring (unit radius, scaled dynamically)
    const ringGeo = this.trackDisposable(new THREE.TorusGeometry(1, 0.022, 24, 128));
    this.ringFront = new THREE.Mesh(ringGeo, steelMat);
    this.ringFront.castShadow = true;
    this.ringFront.receiveShadow = true;
    this.circleGroup.add(this.ringFront);

    this.ringBack = new THREE.Mesh(ringGeo, steelMat);
    this.ringBack.castShadow = true;
    this.ringBack.receiveShadow = true;
    this.circleGroup.add(this.ringBack);

    // Radial spacers joining front & back ring flanges every 30 degrees
    const spacerGeo = this.trackDisposable(
      new THREE.CylinderGeometry(0.022, 0.022, 0.62, 12)
    );
    spacerGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const spacer = new THREE.Mesh(spacerGeo, darkAnodizedMat);
      spacer.userData.angle = (i * Math.PI) / 6;
      this.ringSpacersGroup.add(spacer);
    }
    this.circleGroup.add(this.ringSpacersGroup);

    // Bottom pedestal cradle holding the steel ring firmly on the base
    const cradleBlockGeo = this.trackDisposable(new THREE.BoxGeometry(0.95, 0.32, 0.78));
    const cradleBlock = new THREE.Mesh(cradleBlockGeo, darkAnodizedMat);
    cradleBlock.position.set(0, BASE_TOP_Y + 0.16, 0);
    cradleBlock.castShadow = true;
    cradleBlock.receiveShadow = true;
    this.cradleGroup.add(cradleBlock);

    const clampGeo = this.trackDisposable(new THREE.BoxGeometry(1.18, 0.08, 0.84));
    const clamp = new THREE.Mesh(clampGeo, steelMat);
    clamp.position.set(0, BASE_TOP_Y + 0.04, 0);
    clamp.receiveShadow = true;
    this.cradleGroup.add(clamp);
    this.circleGroup.add(this.cradleGroup);

    // Vertical reference diameter (dashed line from A to bottom C)
    const diamGeo = this.trackDisposable(new THREE.BufferGeometry());
    diamGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, -0.28, 0, 1, -0.28], 3)
    );
    const diamMat = this.trackDisposable(
      new THREE.LineDashedMaterial({
        color: '#64748b',
        dashSize: 0.12,
        gapSize: 0.08,
        transparent: true,
        opacity: 0.7,
      })
    );
    this.diameterLine = new THREE.Line(diamGeo, diamMat);
    this.circleGroup.add(this.diameterLine);

    // Top electromagnetic release gate housing at vertex A
    const gateGeo = this.trackDisposable(new THREE.BoxGeometry(0.28, 0.14, 0.72));
    this.topReleaseGate = new THREE.Mesh(gateGeo, darkAnodizedMat);
    this.topReleaseGate.castShadow = true;
    this.circleGroup.add(this.topReleaseGate);

    // Interactive 3D Drag Handle for middle chord endpoint B2 on circle rim
    this.circleDragHandle = new THREE.Group();
    const collarGeo = this.trackDisposable(new THREE.CylinderGeometry(0.11, 0.11, 0.74, 24));
    collarGeo.rotateX(Math.PI / 2);
    const collarMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        roughness: 0.25,
        metalness: 0.55,
        emissive: '#1d4ed8',
        emissiveIntensity: 0.25,
      })
    );
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.userData.isDragHandle = true;
    collar.castShadow = true;
    this.circleDragHandle.add(collar);

    // Front brass knurled knob for unmistakable affordance
    const knobGeo = this.trackDisposable(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 24));
    knobGeo.rotateX(Math.PI / 2);
    const knobMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        roughness: 0.22,
        metalness: 0.82,
      })
    );
    const knob = new THREE.Mesh(knobGeo, knobMat);
    knob.position.z = 0.4;
    knob.userData.isDragHandle = true;
    this.circleDragHandle.add(knob);

    // Subtle translucent interactive halo ring
    const haloGeo = this.trackDisposable(new THREE.RingGeometry(0.13, 0.185, 32));
    const haloMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({
        color: '#3b82f6',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
      })
    );
    this.circleDragGlow = new THREE.Mesh(haloGeo, haloMat);
    this.circleDragGlow.position.z = 0.41;
    this.circleDragGlow.userData.isDragHandle = true;
    this.circleDragHandle.add(this.circleDragGlow);

    // Invisible larger hit sphere for effortless touch/mouse grabbing
    const hitGeo = this.trackDisposable(new THREE.SphereGeometry(0.32, 16, 16));
    const hitMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    const hitSphere = new THREE.Mesh(hitGeo, hitMat);
    hitSphere.userData.isDragHandle = true;
    this.circleDragHandle.add(hitSphere);

    this.circleGroup.add(this.circleDragHandle);
    this.stage.scene.add(this.circleGroup);
  }

  private buildSameBaseAssembly(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const poleWorldH = COLUMN_HEIGHT_M * SAME_BASE_SCALE;

    const colTex = this.trackDisposable(
      createColumnScaleTexture(COLUMN_HEIGHT_M, COLUMN_RADIUS, poleWorldH, maxAniso)
    );
    const colGeo = this.trackDisposable(
      new THREE.CylinderGeometry(COLUMN_RADIUS, COLUMN_RADIUS, poleWorldH, 32)
    );
    const colMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        map: colTex,
        roughness: 0.28,
        metalness: 0.72,
      })
    );
    this.verticalColumn = new THREE.Mesh(colGeo, colMat);
    this.verticalColumn.castShadow = true;
    this.verticalColumn.receiveShadow = true;
    this.sameBaseGroup.add(this.verticalColumn);

    // Horizontal common base rail between xStart and xEnd
    const railGeo = this.trackDisposable(new THREE.BoxGeometry(1, 0.14, 0.86));
    const railMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.36,
        metalness: 0.65,
      })
    );
    this.baseRailMesh = new THREE.Mesh(railGeo, railMat);
    this.baseRailMesh.castShadow = true;
    this.baseRailMesh.receiveShadow = true;
    this.sameBaseGroup.add(this.baseRailMesh);

    // Finish gate at right bottom endpoint (x = +d/2)
    const postGeo = this.trackDisposable(new THREE.CylinderGeometry(0.032, 0.032, 0.56, 16));
    const gateMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.35,
        metalness: 0.6,
      })
    );
    const frontPost = new THREE.Mesh(postGeo, gateMat);
    frontPost.position.set(0, 0.28, 0.42);
    const backPost = new THREE.Mesh(postGeo, gateMat);
    backPost.position.set(0, 0.28, -0.42);
    const crossBarGeo = this.trackDisposable(new THREE.BoxGeometry(0.06, 0.06, 0.9));
    const crossBarMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        roughness: 0.3,
        metalness: 0.4,
        emissive: '#059669',
        emissiveIntensity: 0.25,
      })
    );
    const crossBar = new THREE.Mesh(crossBarGeo, crossBarMat);
    crossBar.position.set(0, 0.55, 0);
    this.finishGateGroup.add(frontPost, backPost, crossBar);
    this.sameBaseGroup.add(this.finishGateGroup);

    // Interactive 3D Drag Carriage on the vertical column for Track 2's top height
    this.rampDragHandle = new THREE.Group();
    const sleeveGeo = this.trackDisposable(
      new THREE.CylinderGeometry(COLUMN_RADIUS + 0.045, COLUMN_RADIUS + 0.045, 0.26, 24)
    );
    const sleeveMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        roughness: 0.26,
        metalness: 0.55,
        emissive: '#1d4ed8',
        emissiveIntensity: 0.28,
      })
    );
    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.userData.isDragHandle = true;
    sleeve.castShadow = true;
    this.rampDragHandle.add(sleeve);

    const knobGeo = this.trackDisposable(new THREE.CylinderGeometry(0.072, 0.072, 0.14, 24));
    knobGeo.rotateX(Math.PI / 2);
    const knobMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        roughness: 0.22,
        metalness: 0.82,
      })
    );
    const knob = new THREE.Mesh(knobGeo, knobMat);
    knob.position.z = 0.16;
    knob.userData.isDragHandle = true;
    this.rampDragHandle.add(knob);

    const haloGeo = this.trackDisposable(new THREE.RingGeometry(0.13, 0.185, 32));
    const haloMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({
        color: '#3b82f6',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
      })
    );
    this.rampDragGlow = new THREE.Mesh(haloGeo, haloMat);
    this.rampDragGlow.position.z = 0.24;
    this.rampDragGlow.userData.isDragHandle = true;
    this.rampDragHandle.add(this.rampDragGlow);

    const hitGeo = this.trackDisposable(new THREE.SphereGeometry(0.34, 16, 16));
    const hitMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    const hitSphere = new THREE.Mesh(hitGeo, hitMat);
    hitSphere.userData.isDragHandle = true;
    this.rampDragHandle.add(hitSphere);

    this.sameBaseGroup.add(this.rampDragHandle);
    this.stage.scene.add(this.sameBaseGroup);
  }

  private buildTracksAndBalls(): void {
    const railMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.18,
        metalness: 0.9,
      })
    );
    const unitRailGeo = this.trackDisposable(new THREE.CylinderGeometry(0.018, 0.018, 1, 12));
    const unitStripGeo = this.trackDisposable(new THREE.BoxGeometry(0.016, 1, 0.068));
    const stopGeo = this.trackDisposable(new THREE.CylinderGeometry(0.055, 0.055, 0.045, 20));
    const pulseGeo = this.trackDisposable(new THREE.RingGeometry(0.09, 0.16, 32));
    const ballGeo = this.trackDisposable(new THREE.SphereGeometry(BALL_RADIUS, 32, 24));

    for (let i = 0; i < 3; i++) {
      const group = new THREE.Group();

      const railLeft = new THREE.Mesh(unitRailGeo, railMat);
      railLeft.position.z = -0.045;
      railLeft.castShadow = true;

      const railRight = new THREE.Mesh(unitRailGeo, railMat);
      railRight.position.z = 0.045;
      railRight.castShadow = true;

      const stripMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: TRACK_COLORS[i],
          roughness: 0.35,
          metalness: 0.45,
          emissive: TRACK_EMISSIVES[i],
          emissiveIntensity: i === 1 ? 0.25 : 0.1,
        })
      );
      const accentStrip = new THREE.Mesh(unitStripGeo, stripMat);
      accentStrip.position.x = -0.016;

      group.add(railLeft, railRight, accentStrip);
      this.stage.scene.add(group);

      const stopMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: '#334155',
          roughness: 0.35,
          metalness: 0.65,
        })
      );
      const endStop = new THREE.Mesh(stopGeo, stopMat);
      this.stage.scene.add(endStop);

      const pulseMat = this.trackDisposable(
        new THREE.MeshBasicMaterial({
          color: '#10b981',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
        })
      );
      const arrivalPulse = new THREE.Mesh(pulseGeo, pulseMat);
      this.stage.scene.add(arrivalPulse);

      const ballMat = this.trackDisposable(
        new THREE.MeshStandardMaterial({
          color: TRACK_COLORS[i],
          roughness: 0.16,
          metalness: 0.72,
          emissive: TRACK_EMISSIVES[i],
          emissiveIntensity: 0.32,
        })
      );
      const ball = new THREE.Mesh(ballGeo, ballMat);
      ball.castShadow = true;
      ball.userData.isBall = true;
      this.stage.scene.add(ball);

      this.tracks.push({
        group,
        railLeft,
        railRight,
        accentStrip,
        endStop,
        arrivalPulse,
        ball,
        ballMat,
        startPos: new THREE.Vector3(),
        endPos: new THREE.Vector3(),
        normalUp: new THREE.Vector3(0, 1, 0),
        labelWorld: new THREE.Vector3(),
      });
    }
  }

  private buildAngleArc(): void {
    const geo = this.trackDisposable(new THREE.RingGeometry(0.45, 0.5, 32, 1, 0, Math.PI / 4));
    this.angleArcMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({
        color: '#2563eb',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
      })
    );
    this.angleArcMesh = new THREE.Mesh(geo, this.angleArcMat);
    this.stage.scene.add(this.angleArcMesh);
  }

  private rebuildAngleArcGeometry(startAngle: number, sweepAngle: number): void {
    const oldGeo = this.angleArcMesh.geometry;
    this.angleArcMesh.geometry = new THREE.RingGeometry(
      0.46,
      0.52,
      36,
      1,
      startAngle,
      sweepAngle
    );
    oldGeo.dispose();
  }

  private getCircleCenter(): THREE.Vector3 {
    return new THREE.Vector3(0, RING_BOTTOM_Y + this.config.radiusM * CIRCLE_SCALE, 0);
  }

  private syncGeometryToConfig(): void {
    const isCircle = this.config.mode === 'circle';
    this.circleGroup.visible = isCircle;
    this.sameBaseGroup.visible = !isCircle;

    const telemetry = solveIsochronousSystem(
      this.config,
      this.timeS,
      this.playing,
      this.speed
    );

    if (isCircle) {
      const rWorld = this.config.radiusM * CIRCLE_SCALE;
      const center = this.getCircleCenter();
      const topA = new THREE.Vector3(0, center.y + rWorld, 0);

      // Position double steel ring
      this.ringFront.scale.set(rWorld, rWorld, 1);
      this.ringFront.position.set(0, center.y, 0.31);
      this.ringBack.scale.set(rWorld, rWorld, 1);
      this.ringBack.position.set(0, center.y, -0.31);

      // Position radial spacers
      this.ringSpacersGroup.children.forEach((child) => {
        const ang = child.userData.angle as number;
        child.position.set(
          Math.cos(ang) * rWorld,
          center.y + Math.sin(ang) * rWorld,
          0
        );
      });

      // Vertical reference diameter
      const posAttr = this.diameterLine.geometry.getAttribute(
        'position'
      ) as THREE.BufferAttribute;
      posAttr.setXYZ(0, 0, RING_BOTTOM_Y, -0.28);
      posAttr.setXYZ(1, 0, topA.y, -0.28);
      posAttr.needsUpdate = true;
      this.diameterLine.computeLineDistances();

      // Top release gate
      this.topReleaseGate.position.set(0, topA.y + 0.04, 0);

      // Update 3 chords from A to B_i
      for (let i = 0; i < 3; i++) {
        const trk = telemetry.tracks[i];
        const thetaRad = (trk.angleDeg * Math.PI) / 180;
        const laneZ = TRACK_LANE_Z[i];
        const chordLenWorld = 2 * rWorld * Math.cos(thetaRad);

        const start = new THREE.Vector3(0, topA.y, laneZ);
        const end = new THREE.Vector3(
          chordLenWorld * Math.sin(thetaRad),
          topA.y - chordLenWorld * Math.cos(thetaRad),
          laneZ
        );

        this.placeTrackMesh(this.tracks[i], start, end);

        // Label slightly outside the circle rim at B_i
        const outDir = new THREE.Vector3(end.x - center.x, end.y - center.y, 0).normalize();
        this.tracks[i].labelWorld.set(
          end.x + outDir.x * 0.44,
          end.y + outDir.y * 0.44,
          laneZ + 0.2
        );

        if (i === 1) {
          this.circleDragHandle.position.set(end.x, end.y, 0);
          // Angle arc at A from downward vertical (-PI/2) by +thetaRad
          this.angleArcMesh.position.set(0, topA.y, 0.08);
          this.rebuildAngleArcGeometry(-Math.PI / 2, thetaRad);
        }
      }
    } else {
      const dWorld = this.config.baseM * SAME_BASE_SCALE;
      const xStart = -dWorld / 2;
      const xEnd = dWorld / 2;
      const poleWorldH = COLUMN_HEIGHT_M * SAME_BASE_SCALE;

      this.verticalColumn.position.set(xStart - 0.08, BASE_TOP_Y + poleWorldH / 2, 0);
      this.baseRailMesh.scale.set(dWorld + 0.32, 1, 1);
      this.baseRailMesh.position.set(0, RAMP_FLOOR_Y - 0.09, 0);
      this.finishGateGroup.position.set(xEnd + 0.08, RAMP_FLOOR_Y - 0.02, 0);

      for (let i = 0; i < 3; i++) {
        const trk = telemetry.tracks[i];
        const thetaRad = (trk.angleDeg * Math.PI) / 180;
        const laneZ = TRACK_LANE_Z[i];
        const hWorld = dWorld * Math.tan(thetaRad);

        const start = new THREE.Vector3(xStart, RAMP_FLOOR_Y + hWorld, laneZ);
        const end = new THREE.Vector3(xEnd, RAMP_FLOOR_Y, laneZ);

        this.placeTrackMesh(this.tracks[i], start, end);

        // Label cleanly to the left of each ramp's start point
        this.tracks[i].labelWorld.set(xStart - 0.56, start.y, laneZ + 0.15);

        if (i === 1) {
          this.rampDragHandle.position.set(xStart - 0.08, start.y, 0);
          // Angle arc at bottom-right finish vertex from horizontal left (PI) down by -thetaRad
          this.angleArcMesh.position.set(xEnd, RAMP_FLOOR_Y, 0.28);
          this.rebuildAngleArcGeometry(Math.PI - thetaRad, thetaRad);
        }
      }
    }
  }

  private placeTrackMesh(
    visual: TrackVisual,
    start: THREE.Vector3,
    end: THREE.Vector3
  ): void {
    visual.startPos.copy(start);
    visual.endPos.copy(end);

    const dir = new THREE.Vector3().subVectors(end, start);
    const len = Math.max(0.05, dir.length());
    const unitDir = dir.clone().divideScalar(len);

    // Upward perpendicular normal in the XY plane (pointing above the inclined rail)
    const normalUp = new THREE.Vector3(-unitDir.y, unitDir.x, 0).normalize();
    if (normalUp.y < 0) normalUp.negate();
    visual.normalUp.copy(normalUp);

    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    visual.group.position.copy(mid);

    // Align local +Y with unitDir
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      unitDir
    );
    visual.group.quaternion.copy(quat);

    visual.railLeft.scale.set(1, len, 1);
    visual.railRight.scale.set(1, len, 1);
    visual.accentStrip.scale.set(1, len, 1);

    // End stop bumper right at endPos
    visual.endStop.position.copy(end);
    visual.endStop.quaternion.copy(quat);

    // Arrival pulse ring facing front camera at endPos
    visual.arrivalPulse.position.set(end.x, end.y, end.z + 0.09);
  }

  private updateBallsForCurrentTime(): void {
    const telemetry = solveIsochronousSystem(
      this.config,
      this.timeS,
      this.playing,
      this.speed
    );

    for (let i = 0; i < 3; i++) {
      const trk = telemetry.tracks[i];
      const vis = this.tracks[i];

      const pos = new THREE.Vector3().lerpVectors(vis.startPos, vis.endPos, trk.progress);
      // Offset ball tangentially above the twin rails so it never clips
      pos.addScaledVector(vis.normalUp, BALL_RADIUS + 0.012);
      vis.ball.position.copy(pos);

      // Arrival glow & expanding emerald pulse ring
      const pulseMat = vis.arrivalPulse.material as THREE.MeshBasicMaterial;
      if (trk.arrived && this.timeS > 0.01) {
        const dtSince = Math.max(0, this.timeS - trk.arrivalTimeS);
        const pulseT = Math.min(1, dtSince / 0.22);
        const scale = 1.0 + pulseT * 1.45;
        vis.arrivalPulse.scale.set(scale, scale, 1);
        pulseMat.opacity = (1 - pulseT * 0.72) * 0.85;
        vis.ballMat.emissiveIntensity = 0.72 - pulseT * 0.25;
      } else {
        pulseMat.opacity = 0;
        vis.ballMat.emissiveIntensity = 0.32;
      }
    }
  }

  private emitTelemetry(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryEmit < 32) return;
    this.lastTelemetryEmit = now;

    const telemetry = solveIsochronousSystem(
      this.config,
      this.timeS,
      this.playing,
      this.speed
    );
    this.callbacks.onTelemetry(telemetry);
  }

  private emitLabels(): void {
    const isCircle = this.config.mode === 'circle';
    let topOrBaseWorld: THREE.Vector3;

    if (isCircle) {
      const rWorld = this.config.radiusM * CIRCLE_SCALE;
      const center = this.getCircleCenter();
      topOrBaseWorld = new THREE.Vector3(0, center.y + rWorld + 0.36, 0.15);
    } else {
      topOrBaseWorld = new THREE.Vector3(0, RAMP_FLOOR_Y - 0.34, 0.48);
    }

    const labels: IsochronousLabels = {
      topOrBase: projectWorldToScreen(topOrBaseWorld, this.stage.camera, this.container),
      tracks: [
        projectWorldToScreen(this.tracks[0].labelWorld, this.stage.camera, this.container),
        projectWorldToScreen(this.tracks[1].labelWorld, this.stage.camera, this.container),
        projectWorldToScreen(this.tracks[2].labelWorld, this.stage.camera, this.container),
      ],
    };
    this.callbacks.onLabels(labels);
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    // Gentle breathing pulse on the active draggable handle halo
    const glowScale = 1 + Math.sin(now * 0.004) * 0.09;
    this.circleDragGlow.scale.set(glowScale, glowScale, 1);
    this.rampDragGlow.scale.set(glowScale, glowScale, 1);

    if (this.playing) {
      const telemetry = solveIsochronousSystem(
        this.config,
        this.timeS,
        this.playing,
        this.speed
      );
      this.timeS += rawDt * this.speed;
      if (this.timeS >= telemetry.durationS) {
        this.timeS = telemetry.durationS;
        this.playing = false;
        this.updateBallsForCurrentTime();
        this.emitTelemetry(true);
      } else {
        this.updateBallsForCurrentTime();
        this.emitTelemetry(false);
      }
    }

    this.cameraRig.update(rawDt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  // --- Pointer & Direct 3D Interaction ---

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private getActiveDragTargets(): THREE.Object3D[] {
    return this.config.mode === 'circle'
      ? [this.circleDragHandle]
      : [this.rampDragHandle];
  }

  private getBallTargets(): THREE.Object3D[] {
    return this.tracks.map((t) => t.ball);
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.pointerDownPos.set(e.clientX, e.clientY);

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    const hits = this.raycaster.intersectObjects(this.getActiveDragTargets(), true);
    if (hits.length > 0) {
      this.draggingHandle = true;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    if (this.draggingHandle) {
      const hitPoint = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPoint)) {
        let newAngleDeg: number;
        if (this.config.mode === 'circle') {
          const center = this.getCircleCenter();
          const rWorld = this.config.radiusM * CIRCLE_SCALE;
          const topA = new THREE.Vector3(0, center.y + rWorld, 0);
          const dx = Math.max(0.05, hitPoint.x - topA.x);
          const dy = Math.max(0.05, topA.y - hitPoint.y);
          newAngleDeg = (Math.atan2(dx, dy) * 180) / Math.PI;
        } else {
          const dWorld = this.config.baseM * SAME_BASE_SCALE;
          const hWorld = Math.max(0.15, hitPoint.y - RAMP_FLOOR_Y);
          newAngleDeg = (Math.atan2(hWorld, dWorld) * 180) / Math.PI;
        }

        const clamped = clampMiddleAngle(newAngleDeg, this.config.mode);
        if (Math.abs(clamped - this.config.middleAngleDeg) >= 0.1) {
          this.config = { ...this.config, middleAngleDeg: clamped };
          this.playing = false;
          this.timeS = 0;
          this.syncGeometryToConfig();
          this.updateBallsForCurrentTime();
          this.emitTelemetry(true);
          this.callbacks.onMiddleAngleDrag(clamped);
        }
      }
      return;
    }

    // Hover cursor feedback
    const handleHits = this.raycaster.intersectObjects(this.getActiveDragTargets(), true);
    if (handleHits.length > 0) {
      this.stage.renderer.domElement.style.cursor = 'grab';
      return;
    }
    const ballHits = this.raycaster.intersectObjects(this.getBallTargets(), false);
    if (ballHits.length > 0) {
      this.stage.renderer.domElement.style.cursor = 'pointer';
      return;
    }
    this.stage.renderer.domElement.style.cursor = 'default';
  };

  private onPointerUp = (e: PointerEvent): void => {
    const wasDownOnCanvas = this.pointerDownOnCanvas;
    this.pointerDownOnCanvas = false;

    if (this.draggingHandle) {
      this.draggingHandle = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'grab';
      if (this.stage.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.stage.renderer.domElement.releasePointerCapture(e.pointerId);
      }
      return;
    }

    // Click on any ball (only if pointerdown originated inside canvas & didn't orbit-drag)
    if (!wasDownOnCanvas) return;
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (dist > 6) return;

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    const ballHits = this.raycaster.intersectObjects(this.getBallTargets(), false);
    if (ballHits.length > 0) {
      this.togglePlay();
    }
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  // --- Public Control API ---

  public updateConfig(next: IsochronousConfig): void {
    const modeChanged = next.mode !== this.config.mode;
    const geomChanged =
      modeChanged ||
      next.radiusM !== this.config.radiusM ||
      next.baseM !== this.config.baseM ||
      next.middleAngleDeg !== this.config.middleAngleDeg ||
      next.gravity !== this.config.gravity;

    this.config = {
      ...next,
      middleAngleDeg: clampMiddleAngle(next.middleAngleDeg, next.mode),
    };

    if (geomChanged) {
      this.playing = false;
      this.timeS = 0;
      this.syncGeometryToConfig();
      this.updateBallsForCurrentTime();
      this.emitTelemetry(true);
    }
  }

  public togglePlay(): void {
    const telemetry = solveIsochronousSystem(
      this.config,
      this.timeS,
      this.playing,
      this.speed
    );
    if (this.playing) {
      this.playing = false;
    } else {
      if (this.timeS >= telemetry.durationS - 0.01) {
        this.timeS = 0;
      }
      this.playing = true;
    }
    this.updateBallsForCurrentTime();
    this.emitTelemetry(true);
  }

  public restart(): void {
    this.timeS = 0;
    this.playing = true;
    this.updateBallsForCurrentTime();
    this.emitTelemetry(true);
  }

  public seek(t: number): void {
    const telemetry = solveIsochronousSystem(
      this.config,
      this.timeS,
      this.playing,
      this.speed
    );
    this.playing = false;
    this.timeS = Math.max(0, Math.min(t, telemetry.durationS));
    this.updateBallsForCurrentTime();
    this.emitTelemetry(true);
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
    this.emitTelemetry(true);
  }

  public setCameraPreset(presetId: IsochronousCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    this.angleArcMesh.geometry.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
