import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { KeplerFieldSolver } from './solver';
import {
  createBaseNameplateTexture,
  createCoordinatePlateTexture,
} from './textures';
import {
  KEPLER_CAMERA_PRESETS,
  KeplerCameraPresetId,
  KeplerFieldParams,
  KeplerSimState,
  PARTICLE_Y,
  PHYS_CX,
  PHYS_CY,
  PHYS_X_MAX,
  PLATE_D,
  PLATE_W,
  STAGE_TOP_Y,
  WORLD_SCALE,
} from './types';

const ARC_TUBE_SEGS = 96;
const POST_TUBE_SEGS = 180;
const TUBE_RADIAL_SEGS = 10;

export interface KeplerLabelAnchors {
  particleTag: ProjectedPoint;
  chargeQTag: ProjectedPoint;
  landmarkMTag: ProjectedPoint;
  landmarkNTag: ProjectedPoint;
  landmarkATag: ProjectedPoint;
  fieldBTag: ProjectedPoint;
  vNTag: ProjectedPoint;
  vATag: ProjectedPoint;
}

export interface KeplerFieldCallbacks {
  onStateChange: (state: KeplerSimState) => void;
  onLabels: (anchors: KeplerLabelAnchors) => void;
  onTogglePlay: () => void;
  onJumpToLandmark: (landmark: 'M' | 'N' | 'A') => void;
}

interface VectorArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
}

function physToWorld(
  px: number,
  py: number,
  worldY = PARTICLE_Y,
  out = new THREE.Vector3()
): THREE.Vector3 {
  return out.set(
    (px - PHYS_CX) * WORLD_SCALE,
    worldY,
    -(py - PHYS_CY) * WORLD_SCALE
  );
}

function createVectorArrow(
  colorHex: number,
  radius = 0.026,
  opacity = 1
): VectorArrow {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.16,
    emissive: colorHex,
    emissiveIntensity: 0.16,
    transparent: opacity < 1,
    opacity,
  });

  const shaftGeo = new THREE.CylinderGeometry(radius, radius, 1, 12);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headRadius = radius * 2.75;
  const headHeight = radius * 7.8;
  const headGeo = new THREE.ConeGeometry(headRadius, headHeight, 14);
  headGeo.translate(0, headHeight * 0.5, 0);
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
      if (length < 0.05) {
        group.visible = false;
        return;
      }
      group.visible = true;
      group.position.copy(origin);
      normDir.copy(dir).normalize();
      quat.setFromUnitVectors(up, normDir);
      group.quaternion.copy(quat);

      const hLen = Math.min(headHeight, length * 0.44);
      const sLen = Math.max(0.02, length - hLen);
      shaft.scale.set(1, sLen, 1);
      head.position.set(0, sLen, 0);
      head.scale.set(1, hLen / headHeight, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

export class KeplerFieldScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: KeplerFieldCallbacks;
  private anisotropy: number;

  private solver: KeplerFieldSolver;
  private currentTime = 0;
  private playing = false;
  private speed = 1.0;
  private showVectors = false;

  // Dynamic mode-dependent groups
  private staticGroup = new THREE.Group();
  private combinedOnlyGroup = new THREE.Group();
  private magneticOnlyGroup = new THREE.Group();

  // Particle & trail meshes
  private particleGroup!: THREE.Group;
  private particleCore!: THREE.Mesh;
  private particleHalo!: THREE.Mesh;
  private chargeQGroup!: THREE.Group;
  private chargeQCore!: THREE.Mesh;
  private chargeQHalo!: THREE.Mesh;
  private equipotentialRings: THREE.Mesh[] = [];

  private arcTrailGeo!: THREE.TubeGeometry;
  private ellipseTrailGeo!: THREE.TubeGeometry;
  private straightTrailGeo!: THREE.TubeGeometry;

  private landmarkAPulse!: THREE.Mesh;

  // Reference velocity arrows at N and A
  private refArrowVN!: VectorArrow;
  private refArrowVA!: VectorArrow;

  // Live 3D vector arrows on particle +q
  private arrowV!: VectorArrow;
  private arrowFB!: VectorArrow;
  private arrowFE!: VectorArrow;

  // Raycasting & direct interaction
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private clickableTargets: {
    mesh: THREE.Object3D;
    role: 'particle' | 'M' | 'N' | 'A';
  }[] = [];
  private pointerDownPos = { x: 0, y: 0 };
  private pointerDownOnCanvas = false;

  // Animation loop & temps
  private rafId = 0;
  private lastFrameTs = 0;
  private elapsedClock = 0;
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpOrigin = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialParams: KeplerFieldParams,
    callbacks: KeplerFieldCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.solver = new KeplerFieldSolver(initialParams);

    this.stage = createStudioStage(container, {
      fov: 35,
      shadowExtent: 11,
      fogNear: 48,
      fogFar: 140,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      KEPLER_CAMERA_PRESETS,
      'overview',
      {
        minDistance: 4.2,
        maxDistance: 28,
        minPolarAngle: 0.04,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 6.2,
      }
    );

    this.stage.scene.add(this.staticGroup);
    this.stage.scene.add(this.combinedOnlyGroup);
    this.stage.scene.add(this.magneticOnlyGroup);

    this.buildBaseAndPlate();
    this.buildMagneticFieldVolume();
    this.buildNegativeCharge();
    this.buildGuidePathsAndTrails();
    this.buildLandmarksAndParticle();
    this.buildArrows();

    this.applyModeVisibility();
    this.syncAtTime(0, true);
    this.bindEvents();

    this.lastFrameTs = performance.now();
    this.animate(this.lastFrameTs);
  }

  public getSolver(): KeplerFieldSolver {
    return this.solver;
  }

  public updateParams(params: KeplerFieldParams): void {
    this.solver = new KeplerFieldSolver(params);
    this.currentTime = 0;
    this.applyModeVisibility();
    this.syncAtTime(0, true);
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public setShowVectors(show: boolean): void {
    this.showVectors = show;
    this.syncAtTime(this.currentTime, false);
  }

  public seek(time: number): void {
    this.currentTime = Math.max(0, Math.min(this.solver.summary.totalDuration, time));
    this.syncAtTime(this.currentTime, true);
  }

  public setCameraPreset(preset: KeplerCameraPresetId): void {
    this.cameraRig.goToPreset(preset);
  }

  private buildBaseAndPlate(): void {
    // Sleek dark-slate precision base plinth
    const plinthW = PLATE_W + 0.44;
    const plinthD = PLATE_D + 0.44;
    const plinthH = 0.48;

    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#1e2633',
      roughness: 0.48,
      metalness: 0.28,
    });
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(plinthW, plinthH, plinthD),
      plinthMat
    );
    plinth.position.set(0, plinthH / 2 + 0.02, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.staticGroup.add(plinth);

    // Subtle brushed aluminum perimeter bezel frame
    const bezelMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.3,
      metalness: 0.65,
    });
    const bezelH = 0.06;
    const bezelThick = 0.08;
    const topY = STAGE_TOP_Y - 0.01;
    const northBezel = new THREE.Mesh(
      new THREE.BoxGeometry(PLATE_W + bezelThick * 2, bezelH, bezelThick),
      bezelMat
    );
    northBezel.position.set(0, topY, -(PLATE_D / 2 + bezelThick / 2));
    const southBezel = northBezel.clone();
    southBezel.position.z = PLATE_D / 2 + bezelThick / 2;

    const westBezel = new THREE.Mesh(
      new THREE.BoxGeometry(bezelThick, bezelH, PLATE_D),
      bezelMat
    );
    westBezel.position.set(-(PLATE_W / 2 + bezelThick / 2), topY, 0);
    const eastBezel = westBezel.clone();
    eastBezel.position.x = PLATE_W / 2 + bezelThick / 2;

    this.staticGroup.add(northBezel, southBezel, westBezel, eastBezel);

    // High-DPI 1:1 coordinate stage plate
    const plateTex = createCoordinatePlateTexture(this.anisotropy);
    const plateMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.72,
      metalness: 0.04,
    });
    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(PLATE_W, PLATE_D),
      plateMat
    );
    plateMesh.rotation.x = -Math.PI / 2;
    plateMesh.position.set(0, STAGE_TOP_Y, 0);
    plateMesh.receiveShadow = true;
    this.staticGroup.add(plateMesh);

    // 1:1 Aspect-Ratio Front Nameplate (ONLY official exam title & question number)
    const plaqueW = 6.2;
    const plaqueH = 0.38;
    const plaqueTex = createBaseNameplateTexture(plaqueW, plaqueH, this.anisotropy);
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.36,
      metalness: 0.32,
    });
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      plaqueMat
    );
    plaque.position.set(0, 0.26, plinthD / 2 + 0.008);
    this.staticGroup.add(plaque);
  }

  private buildMagneticFieldVolume(): void {
    // Translucent 3D volume over x > 0
    const magW = PHYS_X_MAX - 0; // 2.4
    const magH = 1.65;
    const magD = PLATE_D - 0.12;
    const centerX = (0 + PHYS_X_MAX) / 2 - PHYS_CX;

    const volGeo = new THREE.BoxGeometry(magW, magH, magD);
    const volMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.2,
      metalness: 0.0,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const volMesh = new THREE.Mesh(volGeo, volMat);
    volMesh.position.set(centerX, STAGE_TOP_Y + magH / 2 + 0.02, 0);
    this.staticGroup.add(volMesh);

    // Crisp glass edge wireframe along x = 0 boundary and outer corners
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(volGeo),
      new THREE.LineBasicMaterial({
        color: '#0ea5e9',
        transparent: true,
        opacity: 0.28,
      })
    );
    edges.position.copy(volMesh.position);
    this.staticGroup.add(edges);

    // Downward sky-blue B vector arrows (-Y = into plane ⊗)
    const arrowMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.32,
      metalness: 0.1,
      transparent: true,
      opacity: 0.45,
    });
    const shaftGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.85, 8);
    const coneGeo = new THREE.ConeGeometry(0.052, 0.18, 10);
    coneGeo.rotateX(Math.PI); // Point downward (-Y)

    const bArrowPositions: [number, number][] = [
      [0.85, -3.2],
      [1.85, -3.2],
      [0.85, -1.2],
      [1.85, -1.2],
      [0.85, 1.0],
      [1.85, 1.0],
      [0.85, 3.0],
      [1.85, 3.0],
    ];
    for (const [px, py] of bArrowPositions) {
      const pos = physToWorld(px, py, STAGE_TOP_Y + 1.05);
      const g = new THREE.Group();
      g.position.copy(pos);
      const shaft = new THREE.Mesh(shaftGeo, arrowMat);
      const cone = new THREE.Mesh(coneGeo, arrowMat);
      cone.position.y = -0.49;
      g.add(shaft, cone);
      this.staticGroup.add(g);
    }
  }

  private buildNegativeCharge(): void {
    const [o1x, o1y] = this.solver.summary.O1;
    this.chargeQGroup = new THREE.Group();
    this.chargeQGroup.position.copy(physToWorld(o1x, o1y, PARTICLE_Y + 0.04));

    // Glowing violet/cobalt fixed charge -48q
    this.chargeQCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 32, 32),
      new THREE.MeshStandardMaterial({
        color: '#4f46e5',
        emissive: '#6366f1',
        emissiveIntensity: 0.65,
        roughness: 0.18,
        metalness: 0.25,
      })
    );
    this.chargeQCore.castShadow = true;

    this.chargeQHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 24, 24),
      new THREE.MeshBasicMaterial({
        color: '#818cf8',
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );

    // Subtle mounting pedestal pin to stage plate
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.055, PARTICLE_Y - STAGE_TOP_Y + 0.04, 12),
      new THREE.MeshStandardMaterial({
        color: '#6366f1',
        roughness: 0.35,
        metalness: 0.4,
      })
    );
    pin.position.y = -(PARTICLE_Y - STAGE_TOP_Y + 0.04) / 2;

    this.chargeQGroup.add(pin, this.chargeQCore, this.chargeQHalo);
    this.combinedOnlyGroup.add(this.chargeQGroup);

    // Delicate concentric equipotential rings on the coordinate plate around O₁
    const ringRadii = [0.75, 1.35, 2.0, 2.95, 4.15];
    const o1Floor = physToWorld(o1x, o1y, STAGE_TOP_Y + 0.008);
    for (let i = 0; i < ringRadii.length; i++) {
      const rad = ringRadii[i];
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(rad - 0.014, rad + 0.014, 72),
        new THREE.MeshBasicMaterial({
          color: '#6366f1',
          transparent: true,
          opacity: Math.max(0.06, 0.22 - i * 0.035),
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.copy(o1Floor);
      this.combinedOnlyGroup.add(ring);
      this.equipotentialRings.push(ring);
    }
  }

  private buildGuidePathsAndTrails(): void {
    const { O1, N, A, radiusR } = this.solver.summary;
    const guideY = STAGE_TOP_Y + 0.018;

    // 1. Dashed reference circle around O₁ of radius R = 2 (both modes)
    const circlePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 128; i++) {
      const ang = (i / 128) * Math.PI * 2;
      circlePts.push(
        physToWorld(
          O1[0] + radiusR * Math.cos(ang),
          O1[1] + radiusR * Math.sin(ang),
          guideY
        )
      );
    }
    const circleLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(circlePts),
      new THREE.LineDashedMaterial({
        color: '#94a3b8',
        dashSize: 0.14,
        gapSize: 0.12,
        transparent: true,
        opacity: 0.65,
      })
    );
    circleLine.computeLineDistances();
    this.staticGroup.add(circleLine);

    // 2. Dashed radii O₁M and O₁N (shows the 60° central angle clearly)
    const [mx, my] = this.solver.summary.M;
    const radiusLinesGeo = new THREE.BufferGeometry().setFromPoints([
      physToWorld(O1[0], O1[1], guideY),
      physToWorld(mx, my, guideY),
      physToWorld(O1[0], O1[1], guideY),
      physToWorld(N[0], N[1], guideY),
    ]);
    const radiusLines = new THREE.LineSegments(
      radiusLinesGeo,
      new THREE.LineDashedMaterial({
        color: '#64748b',
        dashSize: 0.12,
        gapSize: 0.1,
        transparent: true,
        opacity: 0.55,
      })
    );
    radiusLines.computeLineDistances();
    this.staticGroup.add(radiusLines);

    // 3. Dashed full ellipse guide (upper subtle guide + lower continuation) & major axis NA (combined mode)
    const combinedSolver = new KeplerFieldSolver({ mode: 'combined' });
    const fullEllipsePts = combinedSolver
      .sampleEllipsePoints(0, Math.PI * 2, 180)
      .map(([px, py]) => physToWorld(px, py, guideY));
    const ellipseGuide = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(fullEllipsePts),
      new THREE.LineDashedMaterial({
        color: '#6366f1',
        dashSize: 0.16,
        gapSize: 0.13,
        transparent: true,
        opacity: 0.45,
      })
    );
    ellipseGuide.computeLineDistances();
    this.combinedOnlyGroup.add(ellipseGuide);

    // Dashed major axis from N through O₁ to A
    const majorAxisLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        physToWorld(N[0], N[1], guideY),
        physToWorld(A[0], A[1], guideY),
      ]),
      new THREE.LineDashedMaterial({
        color: '#0f766e',
        dashSize: 0.16,
        gapSize: 0.12,
        transparent: true,
        opacity: 0.5,
      })
    );
    majorAxisLine.computeLineDistances();
    this.combinedOnlyGroup.add(majorAxisLine);

    // 4. Dashed straight continuation guide in magnetic-only mode
    const magSolver = new KeplerFieldSolver({ mode: 'magnetic-only' });
    const straightGuidePts = magSolver
      .sampleStraightPoints(32)
      .map(([px, py]) => physToWorld(px, py, guideY));
    const straightGuide = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(straightGuidePts),
      new THREE.LineDashedMaterial({
        color: '#0284c7',
        dashSize: 0.16,
        gapSize: 0.12,
        transparent: true,
        opacity: 0.55,
      })
    );
    straightGuide.computeLineDistances();
    this.magneticOnlyGroup.add(straightGuide);

    // 5. Dynamic growing glowing crimson trail along arc MN
    const arcPts = combinedSolver
      .sampleArcPoints(ARC_TUBE_SEGS)
      .map(([px, py]) => physToWorld(px, py, PARTICLE_Y));
    const arcCurve = new THREE.CatmullRomCurve3(arcPts);
    this.arcTrailGeo = new THREE.TubeGeometry(
      arcCurve,
      ARC_TUBE_SEGS,
      0.036,
      TUBE_RADIAL_SEGS,
      false
    );
    this.arcTrailGeo.setDrawRange(0, 0);
    const arcTrailMesh = new THREE.Mesh(
      this.arcTrailGeo,
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#f43f5e',
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.1,
      })
    );
    this.staticGroup.add(arcTrailMesh);

    // 6. Dynamic growing glowing cobalt-emerald trail along upper Kepler ellipse NA (sampled uniformly in time!)
    const ellipseTimePts: THREE.Vector3[] = [];
    const { tArc: cTArc, tPost: cTPost } = combinedSolver.summary;
    for (let i = 0; i <= POST_TUBE_SEGS; i++) {
      const st = combinedSolver.sample(cTArc + (i / POST_TUBE_SEGS) * cTPost);
      ellipseTimePts.push(physToWorld(st.x, st.y, PARTICLE_Y));
    }
    const ellipseCurve = new THREE.CatmullRomCurve3(ellipseTimePts);
    this.ellipseTrailGeo = new THREE.TubeGeometry(
      ellipseCurve,
      POST_TUBE_SEGS,
      0.038,
      TUBE_RADIAL_SEGS,
      false
    );
    this.ellipseTrailGeo.setDrawRange(0, 0);
    const ellipseTrailMesh = new THREE.Mesh(
      this.ellipseTrailGeo,
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#0ea5e9',
        emissiveIntensity: 0.52,
        roughness: 0.25,
        metalness: 0.15,
      })
    );
    this.combinedOnlyGroup.add(ellipseTrailMesh);

    // 7. Dynamic growing straight trail in magnetic-only mode
    const straightTimePts: THREE.Vector3[] = [];
    const { tArc: mTArc, tPost: mTPost } = magSolver.summary;
    for (let i = 0; i <= 72; i++) {
      const st = magSolver.sample(mTArc + (i / 72) * mTPost);
      straightTimePts.push(physToWorld(st.x, st.y, PARTICLE_Y));
    }
    const straightCurve = new THREE.CatmullRomCurve3(straightTimePts);
    this.straightTrailGeo = new THREE.TubeGeometry(
      straightCurve,
      72,
      0.036,
      TUBE_RADIAL_SEGS,
      false
    );
    this.straightTrailGeo.setDrawRange(0, 0);
    const straightTrailMesh = new THREE.Mesh(
      this.straightTrailGeo,
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#38bdf8',
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.1,
      })
    );
    this.magneticOnlyGroup.add(straightTrailMesh);
  }

  private buildLandmarksAndParticle(): void {
    const { M, N, A } = this.solver.summary;

    const createLandmark = (
      px: number,
      py: number,
      colorHex: number,
      role: 'M' | 'N' | 'A',
      parent: THREE.Group
    ) => {
      const g = new THREE.Group();
      g.position.copy(physToWorld(px, py, STAGE_TOP_Y + 0.025));

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.026, 12, 32),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.45,
          roughness: 0.25,
          metalness: 0.2,
        })
      );
      ring.rotation.x = Math.PI / 2;

      const dot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.03, 18),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.35,
          roughness: 0.3,
        })
      );

      // Generous invisible click hitbox
      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 0.42, 16),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.18;
      this.clickableTargets.push({ mesh: hit, role });

      g.add(ring, dot, hit);
      parent.add(g);
      return ring;
    };

    createLandmark(M[0], M[1], 0xe11d48, 'M', this.staticGroup);
    createLandmark(N[0], N[1], 0x0284c7, 'N', this.staticGroup);
    createLandmark(A[0], A[1], 0x059669, 'A', this.combinedOnlyGroup);

    // Subtle pulsing highlight ring at apogee A
    this.landmarkAPulse = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.32, 36),
      new THREE.MeshBasicMaterial({
        color: '#10b981',
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.landmarkAPulse.rotation.x = -Math.PI / 2;
    this.landmarkAPulse.position.copy(physToWorld(A[0], A[1], STAGE_TOP_Y + 0.02));
    this.combinedOnlyGroup.add(this.landmarkAPulse);

    // Moving positive particle +q
    this.particleGroup = new THREE.Group();
    this.particleCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.155, 28, 28),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#fb7185',
        emissiveIntensity: 0.55,
        roughness: 0.18,
        metalness: 0.18,
      })
    );
    this.particleCore.castShadow = true;

    this.particleHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.245, 20, 20),
      new THREE.MeshBasicMaterial({
        color: '#fda4af',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );

    const particleHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 14, 14),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.clickableTargets.push({ mesh: particleHit, role: 'particle' });

    this.particleGroup.add(this.particleCore, this.particleHalo, particleHit);
    this.staticGroup.add(this.particleGroup);
  }

  private buildArrows(): void {
    // Reference velocity arrows at N (vN) and A (vA = -vN/3)
    const { N, A, uPerp } = this.solver.summary;

    this.refArrowVN = createVectorArrow(0x2563eb, 0.022, 0.85);
    this.refArrowVN.setVector(
      physToWorld(N[0], N[1], PARTICLE_Y + 0.02),
      new THREE.Vector3(uPerp[0], 0, -uPerp[1]),
      1.35
    );
    this.staticGroup.add(this.refArrowVN.group);

    this.refArrowVA = createVectorArrow(0x059669, 0.024, 0.92);
    this.refArrowVA.setVector(
      physToWorld(A[0], A[1], PARTICLE_Y + 0.02),
      new THREE.Vector3(-uPerp[0], 0, uPerp[1]),
      0.85
    );
    this.combinedOnlyGroup.add(this.refArrowVA.group);

    // Live 3D vector arrows on particle +q
    this.arrowV = createVectorArrow(0x2563eb, 0.026); // Blue velocity v
    this.arrowFB = createVectorArrow(0xd97706, 0.026); // Amber Lorentz force FB
    this.arrowFE = createVectorArrow(0xe11d48, 0.026); // Rose Coulomb force FE
    this.staticGroup.add(this.arrowV.group, this.arrowFB.group, this.arrowFE.group);
  }

  private applyModeVisibility(): void {
    const isCombined = this.solver.params.mode === 'combined';
    this.combinedOnlyGroup.visible = isCombined;
    this.magneticOnlyGroup.visible = !isCombined;
  }

  private syncAtTime(time: number, emitState: boolean): void {
    const st = this.solver.sample(time);
    const isCombined = st.mode === 'combined';

    // Update particle position
    physToWorld(st.x, st.y, PARTICLE_Y, this.particleGroup.position);

    // Update growing arc trail drawRange
    const arcSegCount = Math.round(st.arcProgress * ARC_TUBE_SEGS);
    this.arcTrailGeo.setDrawRange(0, arcSegCount * TUBE_RADIAL_SEGS * 6);

    // Update growing post-N trail drawRange
    if (isCombined) {
      const postSegCount = Math.round(st.postProgress * POST_TUBE_SEGS);
      this.ellipseTrailGeo.setDrawRange(0, postSegCount * TUBE_RADIAL_SEGS * 6);
      this.straightTrailGeo.setDrawRange(0, 0);
    } else {
      const postSegCount = Math.round(st.postProgress * 72);
      this.straightTrailGeo.setDrawRange(0, postSegCount * TUBE_RADIAL_SEGS * 6);
      this.ellipseTrailGeo.setDrawRange(0, 0);
    }

    // Show reference vA arrow when apogee is reached or nearly reached
    this.refArrowVA.setVisible(isCombined && st.postProgress >= 0.94);

    // Update live 3D vector arrows on particle +q
    if (this.showVectors) {
      this.tmpOrigin.copy(this.particleGroup.position);
      // Velocity vector v (scaled cleanly so v=6 -> 1.45, v=2 -> 0.65)
      this.tmpDir.set(st.vx, 0, -st.vy);
      const vLen = 0.25 + st.speed * 0.2;
      this.arrowV.setVector(this.tmpOrigin, this.tmpDir, vLen);

      // Lorentz force FB (only in x > 0)
      if (st.fB > 1e-4) {
        this.tmpDir.set(st.fBx, 0, -st.fBy);
        const fbLen = 0.42 + st.fB * 0.12;
        this.arrowFB.setVector(this.tmpOrigin, this.tmpDir, fbLen);
      } else {
        this.arrowFB.setVisible(false);
      }

      // Coulomb force FE (only in combined mode)
      if (st.fE > 1e-4) {
        this.tmpDir.set(st.fEx, 0, -st.fEy);
        // Sublinear scale so FE=12 at perigee and FE=1.33 at apogee are both crisp and legible
        const feLen = 0.35 + Math.sqrt(st.fE) * 0.34;
        this.arrowFE.setVector(this.tmpOrigin, this.tmpDir, feLen);
      } else {
        this.arrowFE.setVisible(false);
      }
    } else {
      this.arrowV.setVisible(false);
      this.arrowFB.setVisible(false);
      this.arrowFE.setVisible(false);
    }

    if (emitState) {
      this.callbacks.onStateChange(st);
    }
  }

  private updateProjectedLabels(): void {
    const cam = this.stage.camera;
    const dom = this.container;
    const isCombined = this.solver.params.mode === 'combined';
    const { O1, M, N, A, uPerp } = this.solver.summary;
    const st = this.solver.sample(this.currentTime);

    const hidden: ProjectedPoint = { x: 0, y: 0, visible: false };

    // Particle +q tag
    this.tmpVec.copy(this.particleGroup.position).add(new THREE.Vector3(0, 0.42, 0));
    const particleTag = projectWorldToScreen(this.tmpVec, cam, dom);

    // Fixed -48q charge tag
    const chargeQTag = isCombined
      ? projectWorldToScreen(
          physToWorld(O1[0], O1[1], PARTICLE_Y + 0.56, this.tmpVec),
          cam,
          dom
        )
      : hidden;

    // Landmark M, N, A tags
    const landmarkMTag = projectWorldToScreen(
      physToWorld(M[0] + 0.42, M[1] - 0.35, STAGE_TOP_Y + 0.2, this.tmpVec),
      cam,
      dom
    );
    const landmarkNTag = projectWorldToScreen(
      physToWorld(N[0] + 0.48, N[1] + 0.15, STAGE_TOP_Y + 0.25, this.tmpVec),
      cam,
      dom
    );
    const landmarkATag = isCombined
      ? projectWorldToScreen(
          physToWorld(A[0] - 0.15, A[1] - 0.45, STAGE_TOP_Y + 0.28, this.tmpVec),
          cam,
          dom
        )
      : hidden;

    // Magnetic field B region badge
    const fieldBTag = projectWorldToScreen(
      physToWorld(1.35, 3.65, STAGE_TOP_Y + 1.45, this.tmpVec),
      cam,
      dom
    );

    // vN reference tag
    const vNTag = projectWorldToScreen(
      physToWorld(N[0] + uPerp[0] * 1.48, N[1] + uPerp[1] * 1.48, PARTICLE_Y + 0.24, this.tmpVec),
      cam,
      dom
    );

    // vA opposite velocity tag (visible when particle reaches apogee A)
    const vATag =
      isCombined && st.postProgress >= 0.94
        ? projectWorldToScreen(
            physToWorld(
              A[0] - uPerp[0] * 1.05,
              A[1] - uPerp[1] * 1.05,
              PARTICLE_Y + 0.24,
              this.tmpVec
            ),
            cam,
            dom
          )
        : hidden;

    this.callbacks.onLabels({
      particleTag,
      chargeQTag,
      landmarkMTag,
      landmarkNTag,
      landmarkATag,
      fieldBTag,
      vNTag,
      vATag,
    });
  }

  private hitTest(clientX: number, clientY: number): 'particle' | 'M' | 'N' | 'A' | null {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    const isCombined = this.solver.params.mode === 'combined';
    const activeTargets = this.clickableTargets.filter(
      (t) => isCombined || t.role !== 'A'
    );
    const meshes = activeTargets.map((t) => t.mesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;

    const hitObj = hits[0].object;
    const found = activeTargets.find((t) => t.mesh === hitObj);
    return found ? found.role : null;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownOnCanvas = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    const role = this.hitTest(e.clientX, e.clientY);
    this.stage.renderer.domElement.style.cursor = role ? 'pointer' : 'grab';
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (dist > 6) return;

    const role = this.hitTest(e.clientX, e.clientY);
    if (!role) return;

    if (role === 'particle') {
      if (!this.playing && this.currentTime >= this.solver.summary.totalDuration - 0.005) {
        this.seek(0);
      }
      this.callbacks.onTogglePlay();
    } else {
      this.callbacks.onJumpToLandmark(role);
    }
  };

  private onResize = () => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  private animate = (ts: number) => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTs) / 1000));
    this.lastFrameTs = ts;
    this.elapsedClock += dt;

    // Gentle living pulse on negative charge halo & apogee ring
    const pulse = 1 + Math.sin(this.elapsedClock * 3.0) * 0.08;
    this.chargeQHalo.scale.setScalar(pulse);
    this.particleHalo.scale.setScalar(1 + Math.sin(this.elapsedClock * 4.2) * 0.09);
    if (this.landmarkAPulse) {
      const aPulse = 1 + Math.sin(this.elapsedClock * 3.2) * 0.12;
      this.landmarkAPulse.scale.setScalar(aPulse);
    }

    if (this.playing) {
      const dur = this.solver.summary.totalDuration;
      this.currentTime = Math.min(dur, this.currentTime + dt * this.speed);
      this.syncAtTime(this.currentTime, true);
      if (this.currentTime >= dur - 1e-5) {
        this.playing = false;
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.updateProjectedLabels();
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.stage.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m && 'map' in m && m.map instanceof THREE.Texture) {
            m.map.dispose();
          }
          m?.dispose();
        });
      }
    });

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
