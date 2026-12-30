import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { TroughCollisionSolver } from './solver';
import {
  createBaseNameplateTexture,
  createDepthScaleTexture,
  createPlinthFrontTexture,
} from './textures';
import {
  H_PHYS,
  TROUGH_CAMERA_PRESETS,
  TroughCameraPresetId,
  TroughExamParams,
  TroughSimState,
} from './types';

const BASE_W = 5.4;
const BASE_H = 0.48;
const BASE_D = 3.2;
const Y_GROUND = BASE_H; // Ground plane A2G2B2

const WORLD_H = 5.4; // Height of trough representing H = 40 g t0^2
const WORLD_R = 1.45; // Inner radius R of semicircular trough
const Z_AXIS = 0.55; // Axis O1O2 z-coordinate (concavity curves toward -Z)
const Y_TOP = Y_GROUND + WORLD_H; // Top rim A1G1B1

const BALL_R = 0.13;
const R_TRACK = WORLD_R - BALL_R; // Ball center track radius inside trough
const TRAIL_SAMPLES = 360;
const TRAIL_RADIAL = 8;

export interface TroughLabelAnchors {
  ballATag: ProjectedPoint;
  ballBTag: ProjectedPoint;
  a1Tag: ProjectedPoint;
  g1Tag: ProjectedPoint;
  b1Tag: ProjectedPoint;
  e0Tag: ProjectedPoint;
  eyTag: ProjectedPoint;
  collisionTags: ProjectedPoint[]; // 5 collision or G-crossing badges
}

export interface TroughSceneCallbacks {
  onStateChange: (state: TroughSimState) => void;
  onLabels: (anchors: TroughLabelAnchors) => void;
  onTogglePlay: () => void;
}

interface VectorArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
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

  const shaftGeo = new THREE.CylinderGeometry(0.026, 0.026, 1, 10);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.072, 0.2, 12);
  headGeo.translate(0, 0.1, 0);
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

      const headLen = Math.min(0.2, length * 0.45);
      const shaftLen = Math.max(0.02, length - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.2, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

/** Maps downward physics depth yPhys (0..40) to 3D world Y (resting cleanly at Y_GROUND + BALL_R when yPhys = 40) */
function yPhysToWorld(yPhys: number): number {
  const usableH = WORLD_H - 2 * BALL_R;
  return Y_TOP - BALL_R - (yPhys / H_PHYS) * usableH;
}

/** Maps (phi, yPhys) on inner trough wall to 3D world position */
function troughWallToWorld(phi: number, yPhys: number, out: THREE.Vector3): THREE.Vector3 {
  const x = R_TRACK * Math.sin(phi);
  const z = Z_AXIS - R_TRACK * Math.cos(phi);
  const y = yPhysToWorld(yPhys);
  return out.set(x, y, z);
}

/** Maps ball B's vertical coordinate to 3D world position with clean contact offset at collisions */
function ballBToWorld(yPhysB: number, t: number, out: THREE.Vector3): THREE.Vector3 {
  const baseY = yPhysToWorld(yPhysB);
  // Keep bottom of ball B kissing top of ball A at all 5 collisions (t <= 9),
  // then smoothly ease offset to 0 before hitting the ground at t ~ 10.36
  let gapFactor = 1;
  if (t > 9.1) {
    gapFactor = Math.max(0, 1 - (t - 9.1) / 1.1);
  }
  const y = Math.max(Y_GROUND + BALL_R, baseY + BALL_R * 1.92 * gapFactor);
  return out.set(R_TRACK, y, Z_AXIS);
}

export class TroughCollisionScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: TroughSceneCallbacks;
  private anisotropy: number;

  private solver: TroughCollisionSolver;
  private currentTime = 0;
  private playing = false;
  private speed = 1.0;
  private showVectors = false;

  // Dynamic mode-dependent root
  private dynamicGroup = new THREE.Group();
  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];

  // Static resources
  private staticTexs: THREE.Texture[] = [];

  // Dynamic actors
  private ballAMesh!: THREE.Mesh;
  private ballBMesh!: THREE.Mesh;
  private ballBTrackLine!: THREE.Line;
  private trailTubeGeo!: THREE.TubeGeometry;
  private trailSampleTimes: number[] = [];
  private collisionMarkers: THREE.Mesh[] = [];
  private collisionFlashRing!: THREE.Mesh;
  private eyFieldGroup!: THREE.Group;

  // Vector arrows
  private arrowVa!: VectorArrow;
  private arrowVb!: VectorArrow;
  private arrowE0!: VectorArrow;

  // Pointer click guard
  private pointerDownPos = { x: 0, y: 0 };
  private pointerDownOnCanvas = false;

  // Animation loop
  private rafId = 0;
  private lastFrameTs = 0;
  private lastEmitTs = 0;

  // Reusable scratch vectors
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private tmpProj = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialParams: TroughExamParams,
    callbacks: TroughSceneCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.solver = new TroughCollisionSolver(initialParams);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 35,
      shadowExtent: 9,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      TROUGH_CAMERA_PRESETS,
      'overview',
      {
        minDistance: 4.2,
        maxDistance: 24,
        minHorizontalHalfSpan: 3.1,
      }
    );

    this.buildStaticApparatus();
    this.stage.scene.add(this.dynamicGroup);
    this.rebuildDynamicScene();

    this.bindEvents();
    this.applyStateAt(0, true);

    this.lastFrameTs = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  public getSolver(): TroughCollisionSolver {
    return this.solver;
  }

  public updateParams(nextParams: TroughExamParams): void {
    if (nextParams.mode === this.solver.params.mode) return;
    this.solver = new TroughCollisionSolver(nextParams);
    this.currentTime = 0;
    this.rebuildDynamicScene();
    this.applyStateAt(0, true);
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public setShowVectors(show: boolean): void {
    this.showVectors = show;
    this.applyStateAt(this.currentTime, false);
  }

  public seek(t: number): void {
    this.currentTime = Math.max(0, Math.min(t, this.solver.summary.totalDuration));
    this.applyStateAt(this.currentTime, true);
  }

  public setCameraPreset(presetId: TroughCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private buildStaticApparatus(): void {
    const root = new THREE.Group();

    // 1. Machined alabaster base plinth
    const plinthFrontTex = createPlinthFrontTexture(BASE_W, BASE_H, this.anisotropy);
    this.staticTexs.push(plinthFrontTex);

    const plinthSideMat = new THREE.MeshStandardMaterial({
      color: '#e5dfd3',
      roughness: 0.45,
      metalness: 0.08,
    });
    const plinthFrontMat = new THREE.MeshStandardMaterial({
      map: plinthFrontTex,
      roughness: 0.42,
      metalness: 0.06,
    });
    const plinthGeo = new THREE.BoxGeometry(BASE_W, BASE_H, BASE_D);
    const plinth = new THREE.Mesh(plinthGeo, [
      plinthSideMat,
      plinthSideMat,
      plinthSideMat,
      plinthSideMat,
      plinthFrontMat,
      plinthSideMat,
    ]);
    plinth.position.set(0, BASE_H / 2, 0.05);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    root.add(plinth);

    // 2. Engraved 1:1 lab nameplate on plinth front (strictly full paper title + question number)
    const plateW = 4.6;
    const plateH = 0.36;
    const plateTex = createBaseNameplateTexture(plateW, plateH, this.anisotropy);
    this.staticTexs.push(plateTex);
    const plateMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.34,
      metalness: 0.25,
    });
    const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(plateW, plateH), plateMat);
    plateMesh.position.set(0, BASE_H / 2, 0.05 + BASE_D / 2 + 0.008);
    root.add(plateMesh);

    // 3. Semicircular glass/acrylic vertical trough wall (thetaStart = pi/2, thetaLength = pi => curves toward -Z)
    const wallMat = new THREE.MeshPhysicalMaterial({
      color: '#dbeafe',
      transparent: true,
      opacity: 0.26,
      roughness: 0.12,
      metalness: 0.05,
      transmission: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const wallGeo = new THREE.CylinderGeometry(
      WORLD_R,
      WORLD_R,
      WORLD_H,
      64,
      1,
      true,
      Math.PI / 2,
      Math.PI
    );
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.position.set(0, Y_GROUND + WORLD_H / 2, Z_AXIS);
    root.add(wallMesh);

    // Outer backing rim shell for crisp glass depth
    const outerWallGeo = new THREE.CylinderGeometry(
      WORLD_R + 0.055,
      WORLD_R + 0.055,
      WORLD_H,
      64,
      1,
      true,
      Math.PI / 2,
      Math.PI
    );
    const outerWallMat = new THREE.MeshPhysicalMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.18,
      roughness: 0.22,
      metalness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerWall = new THREE.Mesh(outerWallGeo, outerWallMat);
    outerWall.position.set(0, Y_GROUND + WORLD_H / 2, Z_AXIS);
    root.add(outerWall);

    // 4. Brushed aluminum top & bottom semicircular rim arcs + subtle depth ribs
    const metalMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.28,
      metalness: 0.72,
    });
    const createSemiArcTube = (y: number, radius: number, tubeR: number, mat: THREE.Material) => {
      const pts: THREE.Vector3[] = [];
      const segs = 48;
      for (let i = 0; i <= segs; i++) {
        const phi = -Math.PI / 2 + (i / segs) * Math.PI;
        pts.push(new THREE.Vector3(radius * Math.sin(phi), y, Z_AXIS - radius * Math.cos(phi)));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      return new THREE.Mesh(new THREE.TubeGeometry(curve, 48, tubeR, 10, false), mat);
    };

    root.add(createSemiArcTube(Y_TOP, WORLD_R + 0.025, 0.036, metalMat));
    root.add(createSemiArcTube(Y_GROUND + 0.02, WORLD_R + 0.025, 0.04, metalMat));

    // Subtle horizontal reference rings at y = 10, 20, 30 g t0^2
    const ribMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.45,
      roughness: 0.4,
      metalness: 0.3,
    });
    for (const depth of [10, 20, 30]) {
      root.add(createSemiArcTube(yPhysToWorld(depth), WORLD_R + 0.03, 0.011, ribMat));
    }

    // 5. Vertical edge pillars at A1A2 and B1B2
    const pillarGeo = new THREE.CylinderGeometry(0.034, 0.034, WORLD_H + 0.04, 16);
    const pillarA = new THREE.Mesh(pillarGeo, metalMat);
    pillarA.position.set(-WORLD_R - 0.025, Y_GROUND + WORLD_H / 2, Z_AXIS);
    pillarA.castShadow = true;
    root.add(pillarA);

    const pillarB = new THREE.Mesh(pillarGeo, metalMat);
    pillarB.position.set(WORLD_R + 0.025, Y_GROUND + WORLD_H / 2, Z_AXIS);
    pillarB.castShadow = true;
    root.add(pillarB);

    // 6. Crisp 1:1 vertical depth scale bar beside A1A2 pillar
    const scaleW = 0.34;
    const scaleH = WORLD_H;
    const scaleTex = createDepthScaleTexture(scaleW, scaleH, this.anisotropy);
    this.staticTexs.push(scaleTex);
    const scaleMat = new THREE.MeshStandardMaterial({
      map: scaleTex,
      roughness: 0.5,
      metalness: 0.05,
    });
    const scaleBoard = new THREE.Mesh(new THREE.BoxGeometry(scaleW, scaleH, 0.04), [
      plinthSideMat,
      plinthSideMat,
      plinthSideMat,
      plinthSideMat,
      scaleMat,
      plinthSideMat,
    ]);
    scaleBoard.position.set(-WORLD_R - 0.34, Y_GROUND + WORLD_H / 2, Z_AXIS);
    root.add(scaleBoard);

    // 7. Glowing vertical reference lines: G1G2 (emerald) and B1B2 (cobalt)
    const gLineMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.72,
    });
    const gLine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, WORLD_H, 10),
      gLineMat
    );
    gLine.position.set(0, Y_GROUND + WORLD_H / 2, Z_AXIS - WORLD_R + 0.01);
    root.add(gLine);

    const bLineMat = new THREE.MeshBasicMaterial({
      color: '#3b82f6',
      transparent: true,
      opacity: 0.65,
    });
    const bLine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.013, WORLD_H, 10),
      bLineMat
    );
    bLine.position.set(R_TRACK, Y_GROUND + WORLD_H / 2, Z_AXIS);
    root.add(bLine);

    // Subtle top diameter chord A1 - O1 - B1 and O1 - G1 arrow showing E0 direction
    const chordMat = new THREE.LineDashedMaterial({
      color: '#64748b',
      dashSize: 0.1,
      gapSize: 0.07,
      transparent: true,
      opacity: 0.55,
    });
    const chordGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-WORLD_R, Y_TOP, Z_AXIS),
      new THREE.Vector3(WORLD_R, Y_TOP, Z_AXIS),
    ]);
    const chordLine = new THREE.Line(chordGeo, chordMat);
    chordLine.computeLineDistances();
    root.add(chordLine);

    // 8. Static E0 horizontal uniform electric field arrows (pointing along O1G1 = -Z, amber)
    for (const yFrac of [0.88, 0.55, 0.22]) {
      const y = Y_GROUND + WORLD_H * yFrac;
      for (const x of [-0.65, 0, 0.65]) {
        const arr = createVectorArrow(0xd97706, 0.58);
        arr.setVector(
          new THREE.Vector3(x, y, Z_AXIS + 0.55),
          new THREE.Vector3(0, 0, -1),
          0.95
        );
        root.add(arr.group);
      }
    }

    // 9. Vector arrows (hidden unless showVectors is on)
    this.arrowVa = createVectorArrow(0xe11d48, 0.95);
    this.arrowVb = createVectorArrow(0x2563eb, 0.95);
    this.arrowE0 = createVectorArrow(0xd97706, 0.92);
    root.add(this.arrowVa.group, this.arrowVb.group, this.arrowE0.group);

    this.stage.scene.add(root);
  }

  private clearDynamicGroup(): void {
    while (this.dynamicGroup.children.length > 0) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
    this.disposableGeos.forEach((g) => g.dispose());
    this.disposableMats.forEach((m) => m.dispose());
    this.disposableGeos = [];
    this.disposableMats = [];
    this.collisionMarkers = [];
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposableGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMats.push(m);
    return m;
  }

  private rebuildDynamicScene(): void {
    this.clearDynamicGroup();
    const { summary } = this.solver;

    // 1. Upward uniform electric field Ey arrows (sky blue; taller in q1, half-length in q2/q3)
    this.eyFieldGroup = new THREE.Group();
    const eyArrowLen = summary.mode === 'q1' ? 1.15 : 0.62;
    for (const yBase of [1.2, 3.0, 4.7]) {
      for (const xPos of [-2.18, 2.18]) {
        const arr = createVectorArrow(0x0284c7, 0.62);
        arr.setVector(
          new THREE.Vector3(xPos, yBase, Z_AXIS - 0.35),
          new THREE.Vector3(0, 1, 0),
          eyArrowLen
        );
        this.eyFieldGroup.add(arr.group);
      }
    }
    this.dynamicGroup.add(this.eyFieldGroup);

    // 2. Ball A (+q, crimson glossy sphere with subtle equatorial band)
    const ballAGeo = this.trackGeo(new THREE.SphereGeometry(BALL_R, 32, 24));
    const ballAMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        emissive: '#9f1239',
        emissiveIntensity: 0.2,
        roughness: 0.22,
        metalness: 0.28,
      })
    );
    this.ballAMesh = new THREE.Mesh(ballAGeo, ballAMat);
    this.ballAMesh.castShadow = true;
    this.dynamicGroup.add(this.ballAMesh);

    // 3. Ball B (neutral cobalt sphere)
    const ballBGeo = this.trackGeo(new THREE.SphereGeometry(BALL_R, 32, 24));
    const ballBMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        emissive: '#1e3a8a',
        emissiveIntensity: 0.18,
        roughness: 0.22,
        metalness: 0.28,
      })
    );
    this.ballBMesh = new THREE.Mesh(ballBGeo, ballBMat);
    this.ballBMesh.castShadow = true;
    this.ballBMesh.visible = summary.hasBallB;
    this.dynamicGroup.add(this.ballBMesh);

    // Ball B dashed vertical guide track above B1 down to ground
    const trackGeo = this.trackGeo(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(R_TRACK, Y_TOP + 0.48, Z_AXIS),
        new THREE.Vector3(R_TRACK, Y_GROUND + BALL_R, Z_AXIS),
      ])
    );
    const trackMat = this.trackMat(
      new THREE.LineDashedMaterial({
        color: '#2563eb',
        dashSize: 0.12,
        gapSize: 0.08,
        transparent: true,
        opacity: 0.45,
      })
    );
    this.ballBTrackLine = new THREE.Line(trackGeo, trackMat);
    this.ballBTrackLine.computeLineDistances();
    this.ballBTrackLine.visible = summary.hasBallB;
    this.dynamicGroup.add(this.ballBTrackLine);

    // 4. Progressive 3D trajectory TubeGeometry for Ball A
    const pts: THREE.Vector3[] = [];
    this.trailSampleTimes = [];
    const dur = summary.totalDuration;
    for (let i = 0; i <= TRAIL_SAMPLES; i++) {
      const t = (i / TRAIL_SAMPLES) * dur;
      const st = this.solver.sample(t);
      const p = new THREE.Vector3();
      troughWallToWorld(st.phiA, st.yA, p);
      pts.push(p);
      this.trailSampleTimes.push(t);
    }
    const trailCurve = new THREE.CatmullRomCurve3(pts);
    this.trailTubeGeo = this.trackGeo(
      new THREE.TubeGeometry(trailCurve, TRAIL_SAMPLES, 0.024, TRAIL_RADIAL, false)
    );
    const trailMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f43f5e',
        emissive: '#e11d48',
        emissiveIntensity: 0.35,
        roughness: 0.3,
        metalness: 0.1,
      })
    );
    const trailMesh = new THREE.Mesh(this.trailTubeGeo, trailMat);
    this.dynamicGroup.add(trailMesh);

    // Faint ghost preview curve of the full path
    const ghostGeo = this.trackGeo(new THREE.BufferGeometry().setFromPoints(pts));
    const ghostMat = this.trackMat(
      new THREE.LineBasicMaterial({
        color: '#fb7185',
        transparent: true,
        opacity: 0.28,
      })
    );
    this.dynamicGroup.add(new THREE.Line(ghostGeo, ghostMat));

    // 5. Key event ring markers (5 collisions in q3, or 5 G1G2 crossings in q2)
    if (summary.mode === 'q3') {
      const ringGeo = this.trackGeo(new THREE.TorusGeometry(0.18, 0.022, 12, 32));
      for (const c of summary.collisions) {
        const ringMat = this.trackMat(
          new THREE.MeshStandardMaterial({
            color: '#f59e0b',
            emissive: '#d97706',
            emissiveIntensity: 0.45,
            roughness: 0.25,
            metalness: 0.4,
            transparent: true,
            opacity: 0.9,
          })
        );
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(R_TRACK, yPhysToWorld(c.y) + BALL_R * 0.95, Z_AXIS);
        ring.visible = false;
        this.collisionMarkers.push(ring);
        this.dynamicGroup.add(ring);
      }
    } else if (summary.mode === 'q2') {
      const ringGeo = this.trackGeo(new THREE.TorusGeometry(0.17, 0.02, 12, 32));
      for (const g of summary.gCrossings) {
        const isFifth = g.index === 5;
        const ringMat = this.trackMat(
          new THREE.MeshStandardMaterial({
            color: isFifth ? '#f59e0b' : '#10b981',
            emissive: isFifth ? '#d97706' : '#059669',
            emissiveIntensity: isFifth ? 0.55 : 0.35,
            roughness: 0.25,
            metalness: 0.3,
            transparent: true,
            opacity: 0.9,
          })
        );
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(0, yPhysToWorld(g.y), Z_AXIS - R_TRACK);
        ring.visible = false;
        this.collisionMarkers.push(ring);
        this.dynamicGroup.add(ring);
      }
    }

    // 6. Active collision flash ring pulse
    const flashGeo = this.trackGeo(new THREE.RingGeometry(0.14, 0.28, 32));
    const flashMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.collisionFlashRing = new THREE.Mesh(flashGeo, flashMat);
    this.collisionFlashRing.rotation.x = Math.PI / 2;
    this.collisionFlashRing.visible = false;
    this.dynamicGroup.add(this.collisionFlashRing);
  }

  private applyStateAt(t: number, emitState: boolean): void {
    const state = this.solver.sample(t);
    const { summary } = this.solver;

    // Position Ball A
    troughWallToWorld(state.phiA, state.yA, this.tmpA);
    this.ballAMesh.position.copy(this.tmpA);

    // Position Ball B
    if (state.hasBallB) {
      ballBToWorld(state.yB, state.t, this.tmpB);
      this.ballBMesh.position.copy(this.tmpB);
    }

    // Progressive TubeGeometry drawRange for Ball A's trail
    const dur = Math.max(summary.totalDuration, 1e-4);
    const frac = Math.max(0, Math.min(1, state.t / dur));
    const segsToDraw = Math.floor(frac * TRAIL_SAMPLES);
    this.trailTubeGeo.setDrawRange(0, segsToDraw * TRAIL_RADIAL * 6);

    // Update collision / G-crossing rings visibility
    if (summary.mode === 'q3') {
      this.collisionMarkers.forEach((m, idx) => {
        m.visible = state.collisionsDone >= idx + 1;
      });
    } else if (summary.mode === 'q2') {
      this.collisionMarkers.forEach((m, idx) => {
        m.visible = state.gCrossingsDone >= idx + 1;
      });
    }

    // Active collision flash pulse
    if (state.activeCollisionIndex > 0 && state.collisionFlash > 0.01) {
      const c = summary.collisions[state.activeCollisionIndex - 1];
      if (c) {
        this.collisionFlashRing.visible = true;
        this.collisionFlashRing.position.set(
          R_TRACK,
          yPhysToWorld(c.y) + BALL_R * 0.95,
          Z_AXIS
        );
        const s = 1 + (1 - state.collisionFlash) * 2.1;
        this.collisionFlashRing.scale.set(s, s, 1);
        (this.collisionFlashRing.material as THREE.MeshBasicMaterial).opacity =
          state.collisionFlash * 0.85;
      }
    } else {
      this.collisionFlashRing.visible = false;
    }

    // Optional velocity & force vectors
    if (this.showVectors) {
      // Ball A velocity vector (tangential horizontal + downward vertical)
      const vxA = R_TRACK * Math.cos(state.phiA) * state.omegaA * 0.22;
      const vzA = R_TRACK * Math.sin(state.phiA) * state.omegaA * 0.22;
      const vyAWorld = -state.vyA * 0.16;
      this.tmpDir.set(vxA, vyAWorld, vzA);
      const lenA = Math.min(1.45, this.tmpDir.length());
      this.arrowVa.setVector(this.tmpA, this.tmpDir, lenA);

      // Electric force qE0 on Ball A along -Z
      this.arrowE0.setVector(this.tmpA, this.tmpDir.set(0, 0, -1), 0.72);

      // Ball B velocity vector (downward)
      if (state.hasBallB && !state.landedB) {
        this.arrowVb.setVector(
          this.tmpB,
          this.tmpDir.set(0, -1, 0),
          Math.min(1.5, state.vyB * 0.18)
        );
      } else {
        this.arrowVb.setVisible(false);
      }
    } else {
      this.arrowVa.setVisible(false);
      this.arrowVb.setVisible(false);
      this.arrowE0.setVisible(false);
    }

    if (emitState) {
      this.callbacks.onStateChange(state);
    }
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const state = this.solver.sample(this.currentTime);
    const { summary } = this.solver;

    const hidden: ProjectedPoint = { x: 0, y: 0, visible: false };

    const ballATag = projectWorldToScreen(
      this.tmpProj.copy(this.ballAMesh.position).add(new THREE.Vector3(0, 0.28, 0)),
      cam,
      el
    );

    const ballBTag = state.hasBallB
      ? projectWorldToScreen(
          this.tmpProj.copy(this.ballBMesh.position).add(new THREE.Vector3(0.62, -0.04, 0)),
          cam,
          el
        )
      : hidden;

    const a1Tag = projectWorldToScreen(
      this.tmpProj.set(-WORLD_R - 0.15, Y_TOP + 0.22, Z_AXIS),
      cam,
      el
    );
    const g1Tag = projectWorldToScreen(
      this.tmpProj.set(0, Y_TOP + 0.24, Z_AXIS - WORLD_R),
      cam,
      el
    );
    const b1Tag = projectWorldToScreen(
      this.tmpProj.set(WORLD_R + 0.24, Y_TOP + 0.22, Z_AXIS),
      cam,
      el
    );
    const e0Tag = projectWorldToScreen(
      this.tmpProj.set(0, Y_TOP - 0.55, Z_AXIS + 0.65),
      cam,
      el
    );
    const eyTag = projectWorldToScreen(
      this.tmpProj.set(2.38, Y_GROUND + WORLD_H * 0.58, Z_AXIS - 0.35),
      cam,
      el
    );

    const collisionTags: ProjectedPoint[] = [];
    for (let i = 0; i < 5; i++) {
      if (summary.mode === 'q3' && state.collisionsDone >= i + 1) {
        const c = summary.collisions[i];
        collisionTags.push(
          projectWorldToScreen(
            this.tmpProj.set(R_TRACK + 0.44, yPhysToWorld(c.y) + BALL_R * 0.95, Z_AXIS),
            cam,
            el
          )
        );
      } else if (summary.mode === 'q2' && state.gCrossingsDone >= i + 1) {
        const g = summary.gCrossings[i];
        collisionTags.push(
          projectWorldToScreen(
            this.tmpProj.set(0.36, yPhysToWorld(g.y), Z_AXIS - R_TRACK),
            cam,
            el
          )
        );
      } else {
        collisionTags.push(hidden);
      }
    }

    this.callbacks.onLabels({
      ballATag,
      ballBTag,
      a1Tag,
      g1Tag,
      b1Tag,
      e0Tag,
      eyTag,
      collisionTags,
    });
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownOnCanvas = e.target === this.stage.renderer.domElement;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy < 36) {
      this.callbacks.onTogglePlay();
    }
  };

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
  }

  private animate = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, (ts - this.lastFrameTs) / 1000);
    this.lastFrameTs = ts;

    if (this.playing) {
      // Scale playback: 1 real second = 1.0 t0 unit at 1x speed
      const dur = this.solver.summary.totalDuration;
      this.currentTime = Math.min(dur, this.currentTime + dt * this.speed);
      const shouldEmit = ts - this.lastEmitTs > 32 || this.currentTime >= dur - 1e-4;
      if (shouldEmit) this.lastEmitTs = ts;
      this.applyStateAt(this.currentTime, shouldEmit);
      if (this.currentTime >= dur - 1e-4) {
        this.playing = false;
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);
    this.clearDynamicGroup();
    this.staticTexs.forEach((t) => t.dispose());
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
