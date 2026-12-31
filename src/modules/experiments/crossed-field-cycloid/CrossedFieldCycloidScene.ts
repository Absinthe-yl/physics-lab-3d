import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import {
  analyzeCycloid,
  buildCycloidPath,
  buildCycloidTelemetry,
  sampleCycloidAt,
} from './physics';
import {
  createCycloidNameplateTexture,
  createMagneticFieldBackplaneTexture,
  createPlatePolarityTexture,
} from './textures';
import {
  CYCLOID_CAMERA_PRESETS,
  CycloidAnalysis,
  CycloidCameraPresetId,
  CycloidConfig,
  CycloidLabels,
  CycloidTelemetry,
} from './types';

export interface CrossedFieldCycloidCallbacks {
  onTelemetry: (t: CycloidTelemetry) => void;
  onLabels: (labels: CycloidLabels) => void;
  onConfigDrag: (patch: Partial<CycloidConfig>) => void;
}

const ORIGIN_X = -3.9;
const ORIGIN_Y = 3.05;
const WORLD_SCALE = 0.68; // 1 m -> 0.68 world units
const VEL_ARROW_SCALE = 0.56; // 1 m/s -> 0.56 world units

const PLATE_W = 9.4;
const PLATE_H = 0.16;
const PLATE_D = 1.75;
const HALF_GAP = 2.25;

function physToWorld(x: number, y: number, z = 0): THREE.Vector3 {
  return new THREE.Vector3(ORIGIN_X + x * WORLD_SCALE, ORIGIN_Y + y * WORLD_SCALE, z);
}

interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
}

function createVectorArrow3D(color: string, radius = 0.026): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.24,
    roughness: 0.28,
    metalness: 0.18,
  });

  const shaftGeo = new THREE.CylinderGeometry(radius, radius, 1, 14);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(radius * 2.7, 0.19, 16);
  headGeo.translate(0, 0.095, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);
  return { group, shaft, head };
}

function updateVectorArrow3D(
  arrow: VectorArrow3D,
  origin: THREE.Vector3,
  dx: number,
  dy: number
): void {
  const len = Math.hypot(dx, dy);
  if (len < 0.05) {
    arrow.group.visible = false;
    return;
  }
  arrow.group.visible = true;
  arrow.group.position.copy(origin);
  // Default arrow points along +Y; rotate around Z so +Y aligns with (dx, dy)
  const angle = Math.atan2(dy, dx) - Math.PI / 2;
  arrow.group.rotation.set(0, 0, angle);

  const headLen = Math.min(0.19, len * 0.45);
  const shaftLen = Math.max(0.01, len - headLen);
  arrow.shaft.scale.set(1, shaftLen, 1);
  arrow.head.position.set(0, shaftLen, 0);
  arrow.head.scale.set(1, headLen / 0.19, 1);
}

export class CrossedFieldCycloidScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: CrossedFieldCycloidCallbacks;

  private config: CycloidConfig;
  private analysis: CycloidAnalysis;
  private time = 0;
  private playing = true;
  private speedScale = 0.5;
  private rafId = 0;
  private lastTs = 0;
  private lastEmit = 0;

  // Dynamic trajectory & apparatus meshes
  private trajectoryGroup = new THREE.Group();
  private eFieldArrows: THREE.Group[] = [];
  private particleMesh!: THREE.Mesh;
  private particleHalo!: THREE.Mesh;
  private extremumMarker!: THREE.Mesh;

  // Velocity-matching decomposition group
  private decompGroup = new THREE.Group();
  private auxCircleRing!: THREE.Mesh;
  private auxCircleDisc!: THREE.Mesh;
  private auxCenterDot!: THREE.Mesh;
  private centerGuideLine!: THREE.Line;
  private radiusSpoke!: THREE.Line;
  private parallelogramLine!: THREE.Line;
  private vMatchArrow!: VectorArrow3D;
  private vCircArrow!: VectorArrow3D;
  private vTotalArrow!: VectorArrow3D;

  // Interactive draggable v0 arrow handle at origin
  private v0Arrow!: VectorArrow3D;
  private dragHandle!: THREE.Mesh;
  private dragRing!: THREE.Mesh;
  private dragHit!: THREE.Mesh;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragging = false;
  private hover = false;
  private pointerDownInCanvas = false;
  private unbindPointer: () => void = () => {};

  // Projected label anchors
  private originHandleAnchor = new THREE.Vector3();
  private particleAnchor = new THREE.Vector3();
  private auxCenterAnchor = new THREE.Vector3();
  private extremumAnchor = new THREE.Vector3();
  private fieldLegendAnchor = new THREE.Vector3();

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: CycloidConfig,
    callbacks: CrossedFieldCycloidCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.analysis = analyzeCycloid(this.config);
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, { fov: 33, shadowExtent: 10 });
    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      CYCLOID_CAMERA_PRESETS,
      'front',
      { minDistance: 4.2, maxDistance: 26, minHorizontalHalfSpan: 5.4 }
    );

    this.buildApparatus();
    this.rebuildTrajectory();
    this.updateDynamicState();
    this.bindPointerEvents();

    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.lastTs = performance.now();
    this.emitTelemetryNow();
    this.animate(this.lastTs);
  }

  private buildApparatus(): void {
    const { scene, renderer } = this.stage;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const baseMat = new THREE.MeshStandardMaterial({
      color: '#eae7df',
      roughness: 0.48,
      metalness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#2b323d',
      roughness: 0.4,
      metalness: 0.45,
    });
    const plateMat = new THREE.MeshStandardMaterial({
      color: '#d4dbe4',
      roughness: 0.28,
      metalness: 0.72,
    });
    const insulatorMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.35,
      metalness: 0.35,
    });

    // Plinth & trim
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.24, 2.35), baseMat);
    plinth.position.set(0, 0.18, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(10.35, 0.08, 2.48), trimMat);
    trim.position.set(0, 0.06, 0);
    scene.add(trim);

    // Front nameplate (strict 1:1 aspect ratio, model name only)
    const npW = 2.8;
    const npH = 0.23;
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: createCycloidNameplateTexture(npW, npH, maxAniso),
        roughness: 0.35,
        metalness: 0.28,
      })
    );
    nameplate.position.set(0, 0.18, 1.181);
    scene.add(nameplate);

    // Bottom & Top parallel metal plates
    const bottomPlateY = ORIGIN_Y - HALF_GAP - PLATE_H / 2;
    const topPlateY = ORIGIN_Y + HALF_GAP + PLATE_H / 2;

    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(PLATE_W, PLATE_H, PLATE_D), plateMat);
    topPlate.position.set(0, topPlateY, 0);
    topPlate.castShadow = true;
    topPlate.receiveShadow = true;
    scene.add(topPlate);

    const bottomPlate = new THREE.Mesh(new THREE.BoxGeometry(PLATE_W, PLATE_H, PLATE_D), plateMat);
    bottomPlate.position.set(0, bottomPlateY, 0);
    bottomPlate.castShadow = true;
    bottomPlate.receiveShadow = true;
    scene.add(bottomPlate);

    // Polarity strips on front faces of top (+) and bottom (-) plates
    const topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(PLATE_W - 0.06, PLATE_H * 0.84),
      new THREE.MeshStandardMaterial({
        map: createPlatePolarityTexture('+', PLATE_W - 0.06, PLATE_H * 0.84, maxAniso),
        roughness: 0.32,
        metalness: 0.15,
      })
    );
    topStrip.position.set(0, topPlateY, PLATE_D / 2 + 0.004);
    scene.add(topStrip);

    const bottomStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(PLATE_W - 0.06, PLATE_H * 0.84),
      new THREE.MeshStandardMaterial({
        map: createPlatePolarityTexture('-', PLATE_W - 0.06, PLATE_H * 0.84, maxAniso),
        roughness: 0.32,
        metalness: 0.15,
      })
    );
    bottomStrip.position.set(0, bottomPlateY, PLATE_D / 2 + 0.004);
    scene.add(bottomStrip);

    // Support standoffs from plinth to bottom plate & insulated side posts
    const footH = bottomPlateY - PLATE_H / 2 - 0.3;
    const footGeo = new THREE.CylinderGeometry(0.11, 0.14, footH, 20);
    for (const sx of [-3.8, 3.8]) {
      for (const sz of [-0.55, 0.55]) {
        const foot = new THREE.Mesh(footGeo, trimMat);
        foot.position.set(sx, 0.3 + footH / 2, sz);
        foot.castShadow = true;
        scene.add(foot);
      }
    }

    const postH = HALF_GAP * 2;
    const postGeo = new THREE.CylinderGeometry(0.055, 0.055, postH, 16);
    for (const sx of [-PLATE_W / 2 + 0.22, PLATE_W / 2 - 0.22]) {
      const post = new THREE.Mesh(postGeo, insulatorMat);
      post.position.set(sx, ORIGIN_Y, -PLATE_D / 2 + 0.2);
      scene.add(post);
    }

    // Translucent magnetic field backplane with "×" markers
    const bpW = PLATE_W - 0.48;
    const bpH = HALF_GAP * 2 - 0.12;
    const backplane = new THREE.Mesh(
      new THREE.PlaneGeometry(bpW, bpH),
      new THREE.MeshBasicMaterial({
        map: createMagneticFieldBackplaneTexture(bpW, bpH, maxAniso),
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    backplane.position.set(0, ORIGIN_Y, -0.46);
    scene.add(backplane);

    // Subtle 3D wireframe bounding box for the crossed-field chamber
    const boxEdges = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(bpW, bpH, 1.1)
    );
    const boxFrame = new THREE.LineSegments(
      boxEdges,
      new THREE.LineBasicMaterial({
        color: '#60a5fa',
        transparent: true,
        opacity: 0.32,
      })
    );
    boxFrame.position.set(0, ORIGIN_Y, 0.08);
    scene.add(boxFrame);

    // Uniform downward electric field lines (E along -y)
    const eLineCount = 7;
    const eSpanX = PLATE_W - 1.4;
    const eShaftH = HALF_GAP * 2 - 0.56;
    const eMat = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0.24,
    });
    const eShaftGeo = new THREE.CylinderGeometry(0.011, 0.011, eShaftH, 8);
    const eHeadGeo = new THREE.ConeGeometry(0.048, 0.16, 12);
    eHeadGeo.rotateX(Math.PI); // point downward (-y)

    for (let i = 0; i < eLineCount; i++) {
      const gx = -eSpanX / 2 + (i / (eLineCount - 1)) * eSpanX;
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(eShaftGeo, eMat);
      const head = new THREE.Mesh(eHeadGeo, eMat);
      head.position.set(0, -eShaftH / 2 - 0.06, 0);
      g.add(shaft, head);
      g.position.set(gx, ORIGIN_Y + 0.04, -0.34);
      scene.add(g);
      this.eFieldArrows.push(g);
    }

    // Horizontal reference axis y = 0 (subtle dashed line)
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(ORIGIN_X - 0.2, ORIGIN_Y, 0.01),
      new THREE.Vector3(PLATE_W / 2 - 0.3, ORIGIN_Y, 0.01),
    ]);
    const axisLine = new THREE.Line(
      axisGeo,
      new THREE.LineDashedMaterial({
        color: '#64748b',
        dashSize: 0.14,
        gapSize: 0.1,
        transparent: true,
        opacity: 0.45,
      })
    );
    axisLine.computeLineDistances();
    scene.add(axisLine);

    // Emitter nozzle ring at origin O
    const nozzle = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.024, 14, 32),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.28,
        metalness: 0.65,
      })
    );
    nozzle.position.set(ORIGIN_X, ORIGIN_Y, 0.04);
    scene.add(nozzle);

    // Draggable initial velocity v0 arrow + handle
    this.v0Arrow = createVectorArrow3D('#0ea5e9', 0.024);
    scene.add(this.v0Arrow.group);

    this.dragHandle = new THREE.Mesh(
      new THREE.SphereGeometry(0.088, 22, 16),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#0369a1',
        emissiveIntensity: 0.32,
        roughness: 0.22,
        metalness: 0.2,
      })
    );
    scene.add(this.dragHandle);

    this.dragRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.165, 0.018, 12, 32),
      new THREE.MeshBasicMaterial({
        color: '#0284c7',
        transparent: true,
        opacity: 0.48,
      })
    );
    scene.add(this.dragRing);

    this.dragHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    scene.add(this.dragHit);

    // Particle + glow halo
    this.particleMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 24, 18),
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.42,
        roughness: 0.2,
        metalness: 0.25,
      })
    );
    scene.add(this.particleMesh);

    this.particleHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.175, 20, 14),
      new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );
    scene.add(this.particleHalo);

    // Extremum point marker (lowest or highest point)
    this.extremumMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 20, 14),
      new THREE.MeshStandardMaterial({
        color: '#0d9488',
        emissive: '#0f766e',
        emissiveIntensity: 0.3,
        roughness: 0.25,
      })
    );
    scene.add(this.extremumMarker);

    // Velocity-matching decomposition helpers
    this.auxCircleRing = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.022, 14, 72),
      new THREE.MeshStandardMaterial({
        color: '#6366f1',
        emissive: '#4f46e5',
        emissiveIntensity: 0.22,
        transparent: true,
        opacity: 0.68,
        roughness: 0.25,
      })
    );
    this.decompGroup.add(this.auxCircleRing);

    this.auxCircleDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1, 64),
      new THREE.MeshBasicMaterial({
        color: '#818cf8',
        transparent: true,
        opacity: 0.09,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.decompGroup.add(this.auxCircleDisc);

    this.auxCenterDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 18, 14),
      new THREE.MeshStandardMaterial({
        color: '#4f46e5',
        emissive: '#3730a3',
        emissiveIntensity: 0.3,
        roughness: 0.25,
      })
    );
    this.decompGroup.add(this.auxCenterDot);

    this.centerGuideLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(1, 0, 0),
      ]),
      new THREE.LineDashedMaterial({
        color: '#6366f1',
        dashSize: 0.14,
        gapSize: 0.1,
        transparent: true,
        opacity: 0.55,
      })
    );
    this.decompGroup.add(this.centerGuideLine);

    this.radiusSpoke = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 1, 0),
      ]),
      new THREE.LineBasicMaterial({
        color: '#4f46e5',
        transparent: true,
        opacity: 0.62,
      })
    );
    this.decompGroup.add(this.radiusSpoke);

    this.parallelogramLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, 0),
      ]),
      new THREE.LineDashedMaterial({
        color: '#94a3b8',
        dashSize: 0.07,
        gapSize: 0.06,
        transparent: true,
        opacity: 0.72,
      })
    );
    this.decompGroup.add(this.parallelogramLine);

    this.vMatchArrow = createVectorArrow3D('#059669', 0.025);
    this.vCircArrow = createVectorArrow3D('#4f46e5', 0.025);
    this.vTotalArrow = createVectorArrow3D('#e11d48', 0.03);
    this.decompGroup.add(
      this.vMatchArrow.group,
      this.vCircArrow.group,
      this.vTotalArrow.group
    );

    scene.add(this.trajectoryGroup);
    scene.add(this.decompGroup);

    this.fieldLegendAnchor.set(PLATE_W / 2 - 1.25, ORIGIN_Y + HALF_GAP - 0.36, 0.05);
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const ch = g.children[0];
      g.remove(ch);
      if ((ch as THREE.Mesh).geometry) (ch as THREE.Mesh).geometry.dispose();
      const mat = (ch as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    }
  }

  private rebuildTrajectory(): void {
    this.analysis = analyzeCycloid(this.config);
    if (this.time > this.analysis.duration) {
      this.time = this.analysis.duration;
    }

    this.clearGroup(this.trajectoryGroup);
    const samples = buildCycloidPath(this.config, 220);
    const pts: THREE.Vector3[] = [];
    for (const s of samples) {
      const w = physToWorld(s.x, s.y, 0.04);
      if (pts.length === 0 || pts[pts.length - 1].distanceTo(w) > 1e-4) {
        pts.push(w);
      }
    }

    if (pts.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 180, 0.028, 10, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.28,
        roughness: 0.26,
        metalness: 0.15,
      });
      this.trajectoryGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
    }

    // Update electric field line visual intensity subtly with E
    const eOpacity = 0.14 + ((this.config.electricFieldE - 0.8) / 1.6) * 0.22;
    for (const g of this.eFieldArrows) {
      const first = g.children[0] as THREE.Mesh | undefined;
      if (first && first.material) {
        (first.material as THREE.MeshBasicMaterial).opacity = eOpacity;
      }
    }

    // Update horizontal center guide line
    const cyWorld = ORIGIN_Y + (this.analysis.vCircSigned / this.analysis.omega) * WORLD_SCALE;
    const endXWorld = ORIGIN_X + this.analysis.vMatch * this.analysis.duration * WORLD_SCALE;
    const guidePos = new Float32Array([
      ORIGIN_X,
      cyWorld,
      0.015,
      Math.max(ORIGIN_X + 0.5, endXWorld),
      cyWorld,
      0.015,
    ]);
    this.centerGuideLine.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(guidePos, 3)
    );
    this.centerGuideLine.computeLineDistances();

    // Extremum marker (lowest or highest point at t = T/2)
    const showExtremum = this.analysis.radius > 0.05;
    this.extremumMarker.visible = showExtremum;
    if (showExtremum) {
      const exW = physToWorld(this.analysis.extremumX, this.analysis.extremumY, 0.05);
      this.extremumMarker.position.copy(exW);
      const yOffset = this.analysis.extremumY < 0 ? -0.34 : 0.34;
      this.extremumAnchor.copy(exW).add(new THREE.Vector3(0.15, yOffset, 0));
    } else {
      this.extremumAnchor.set(0, -100, 0);
    }
  }

  private updateDynamicState(): void {
    const sample = sampleCycloidAt(this.config, this.time, this.analysis);
    const pWorld = physToWorld(sample.x, sample.y, 0.065);
    this.particleMesh.position.copy(pWorld);
    this.particleHalo.position.copy(pWorld);

    // Update interactive v0 arrow & handle at origin O
    const originPos = new THREE.Vector3(ORIGIN_X, ORIGIN_Y, 0.09);
    const v0Len = this.config.v0 * VEL_ARROW_SCALE;
    updateVectorArrow3D(this.v0Arrow, originPos, v0Len, 0);

    const handlePos = new THREE.Vector3(ORIGIN_X + v0Len, ORIGIN_Y, 0.1);
    this.dragHandle.position.copy(handlePos);
    this.dragRing.position.copy(handlePos);
    this.dragHit.position.copy(handlePos);
    (this.dragRing.material as THREE.MeshBasicMaterial).opacity = this.dragging
      ? 0.92
      : this.hover
        ? 0.78
        : 0.46;

    this.originHandleAnchor.copy(handlePos).add(new THREE.Vector3(0.08, 0.44, 0));
    const nearHandle = pWorld.distanceTo(handlePos) < 1.8 || this.analysis.caseKind === 'balanced';
    this.particleAnchor
      .copy(pWorld)
      .add(new THREE.Vector3(0.28, nearHandle ? -0.36 : 0.32, 0));

    // Velocity-matching decomposition visualization
    const showDecomp = this.config.showDecomposition;
    this.decompGroup.visible = showDecomp;

    if (showDecomp) {
      const rWorld = this.analysis.radius * WORLD_SCALE;
      const hasCircle = rWorld > 0.04;
      const cWorld = physToWorld(sample.centerX, sample.centerY, 0.03);

      this.auxCircleRing.visible = hasCircle;
      this.auxCircleDisc.visible = hasCircle;
      this.auxCenterDot.visible = hasCircle;
      this.centerGuideLine.visible = hasCircle;
      this.radiusSpoke.visible = hasCircle;

      if (hasCircle) {
        this.auxCircleRing.position.copy(cWorld);
        this.auxCircleRing.scale.set(rWorld, rWorld, 1);
        this.auxCircleDisc.position.set(cWorld.x, cWorld.y, 0.012);
        this.auxCircleDisc.scale.set(rWorld, rWorld, 1);
        this.auxCenterDot.position.set(cWorld.x, cWorld.y, 0.055);

        const spokePos = new Float32Array([
          cWorld.x,
          cWorld.y,
          0.045,
          pWorld.x,
          pWorld.y,
          0.045,
        ]);
        this.radiusSpoke.geometry.setAttribute(
          'position',
          new THREE.BufferAttribute(spokePos, 3)
        );
        this.radiusSpoke.geometry.attributes.position.needsUpdate = true;

        this.auxCenterAnchor
          .copy(cWorld)
          .add(new THREE.Vector3(0, this.analysis.vCircSigned < 0 ? -0.28 : 0.28, 0));
      } else {
        this.auxCenterAnchor.set(0, -100, 0);
      }

      // Three semantic velocity arrows from particle P
      const arrowOrigin = new THREE.Vector3(pWorld.x, pWorld.y, 0.09);
      const vmDx = sample.vMatch * VEL_ARROW_SCALE;
      const vcDx = sample.vCircX * VEL_ARROW_SCALE;
      const vcDy = sample.vCircY * VEL_ARROW_SCALE;
      const vtDx = sample.vx * VEL_ARROW_SCALE;
      const vtDy = sample.vy * VEL_ARROW_SCALE;

      updateVectorArrow3D(this.vMatchArrow, arrowOrigin, vmDx, 0);
      updateVectorArrow3D(this.vCircArrow, arrowOrigin, vcDx, vcDy);
      updateVectorArrow3D(this.vTotalArrow, arrowOrigin, vtDx, vtDy);

      const showParallelogram = hasCircle && Math.hypot(vcDx, vcDy) > 0.06;
      this.parallelogramLine.visible = showParallelogram;
      if (showParallelogram) {
        const pPos = new Float32Array([
          arrowOrigin.x + vmDx,
          arrowOrigin.y,
          0.085,
          arrowOrigin.x + vtDx,
          arrowOrigin.y + vtDy,
          0.085,
          arrowOrigin.x + vcDx,
          arrowOrigin.y + vcDy,
          0.085,
        ]);
        this.parallelogramLine.geometry.setAttribute(
          'position',
          new THREE.BufferAttribute(pPos, 3)
        );
        this.parallelogramLine.geometry.attributes.position.needsUpdate = true;
        this.parallelogramLine.computeLineDistances();
      }
    } else {
      this.auxCenterAnchor.set(0, -100, 0);
    }
  }

  private bindPointerEvents(): void {
    const dom = this.stage.renderer.domElement;

    const updatePointer = (ev: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      this.pointerDownInCanvas = true;
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.raycaster.intersectObject(this.dragHit, false).length > 0) {
        this.dragging = true;
        this.cameraRig.setEnabled(false);
        dom.style.cursor = 'grabbing';
        dom.setPointerCapture(ev.pointerId);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.dragging) {
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, pt)) {
          const rawV0 = (pt.x - ORIGIN_X) / VEL_ARROW_SCALE;
          const nextV0 = Math.max(0, Math.min(2.8, Math.round(rawV0 * 20) / 20));
          if (Math.abs(nextV0 - this.config.v0) > 0.005) {
            this.config.v0 = nextV0;
            this.rebuildTrajectory();
            this.updateDynamicState();
            this.callbacks.onConfigDrag({ v0: nextV0 });
            this.emitTelemetryNow();
          }
        }
        return;
      }
      this.hover = this.raycaster.intersectObject(this.dragHit, false).length > 0;
      dom.style.cursor = this.hover ? 'grab' : '';
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!this.pointerDownInCanvas) return;
      this.pointerDownInCanvas = false;
      if (this.dragging) {
        this.dragging = false;
        this.cameraRig.setEnabled(true);
        dom.style.cursor = this.hover ? 'grab' : '';
        if (dom.hasPointerCapture(ev.pointerId)) {
          dom.releasePointerCapture(ev.pointerId);
        }
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    this.unbindPointer = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }

  private emitTelemetryNow(): void {
    this.callbacks.onTelemetry(
      buildCycloidTelemetry(this.config, this.time, this.playing, this.speedScale)
    );
  }

  private animate = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    if (this.playing) {
      this.time += dt * this.speedScale;
      if (this.time >= this.analysis.duration) {
        this.time = this.time % this.analysis.duration;
      }
    }

    this.updateDynamicState();
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    const { camera } = this.stage;
    const hideAux = !this.config.showDecomposition || this.analysis.radius <= 0.05;
    const hideExt = this.analysis.radius <= 0.05;

    this.callbacks.onLabels({
      originHandle: projectWorldToScreen(this.originHandleAnchor, camera, this.container),
      particleSpeed: projectWorldToScreen(this.particleAnchor, camera, this.container),
      auxCenter: hideAux
        ? { x: -9999, y: -9999, visible: false }
        : projectWorldToScreen(this.auxCenterAnchor, camera, this.container),
      extremumPoint: hideExt
        ? { x: -9999, y: -9999, visible: false }
        : projectWorldToScreen(this.extremumAnchor, camera, this.container),
      fieldLegend: projectWorldToScreen(this.fieldLegendAnchor, camera, this.container),
    });

    if (ts - this.lastEmit > 55) {
      this.lastEmit = ts;
      this.emitTelemetryNow();
    }
  };

  public updateConfig(next: CycloidConfig): void {
    this.config = { ...next };
    this.rebuildTrajectory();
    this.updateDynamicState();
    this.emitTelemetryNow();
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
    this.emitTelemetryNow();
  }

  public seek(t: number): void {
    this.time = Math.max(0, Math.min(this.analysis.duration, t));
    this.updateDynamicState();
    this.emitTelemetryNow();
  }

  public setSpeedScale(scale: number): void {
    this.speedScale = scale;
    this.emitTelemetryNow();
  }

  public restart(): void {
    this.time = 0;
    this.playing = true;
    this.updateDynamicState();
    this.emitTelemetryNow();
  }

  public setCameraPreset(presetId: CycloidCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.unbindPointer();
    this.resizeObserver.disconnect();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
