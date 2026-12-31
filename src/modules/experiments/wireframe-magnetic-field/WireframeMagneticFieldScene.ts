import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ProjectedPoint } from '../../../core/types';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import {
  buildWireframeTrajectory,
  evaluateManualDragState,
  evaluateWireframeAtTime,
  WireframeTrajectory,
} from './physics';
import {
  createDeckTexture,
  createNameplateTexture,
  createRulerTexture,
} from './textures';
import {
  WIREFRAME_CAMERA_PRESETS,
  WireframeCameraPresetId,
  WireframeConfig,
  WireframeSnapshot,
} from './types';

const DECK_WIDTH = 11.4;
const DECK_DEPTH = 3.6;
const DECK_TOP_Y = 0.48;
const UNIFORM_SCALE = 1.62;
const UNIFORM_CENTER_Y = 3.25;
const FREEFALL_SCALE = 1.05;
const FREEFALL_FIELD_BOT_Y = 2.65;
const CURRENT_BEAD_COUNT = 28;

export interface WireframeLabelAnchors {
  loop: ProjectedPoint;
  field: ProjectedPoint;
  vel: ProjectedPoint;
  ampere: ProjectedPoint;
  gravity: ProjectedPoint;
  dropHeight: ProjectedPoint;
}

export interface WireframeSceneCallbacks {
  onSnapshot: (snapshot: WireframeSnapshot) => void;
  onLabels: (anchors: WireframeLabelAnchors) => void;
  onScrubTime: (t: number) => void;
  onDropHeightChange: (h: number) => void;
  onReleaseFreefall: () => void;
  onTogglePlay: () => void;
  onPlaybackEnded: () => void;
}

interface VectorArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
}

export class WireframeMagneticFieldScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private cameraRig: CameraRig;

  private config: WireframeConfig;
  private trajectory: WireframeTrajectory;
  private callbacks: WireframeSceneCallbacks;

  private time = 0;
  private playing = false;
  private speed = 0.5;
  private currentPhase = 0;

  // Dynamic apparatus groups rebuilt on config geometry change
  private dynamicGroup!: THREE.Group;
  private fieldGroup!: THREE.Group;
  private fieldVolumeMat!: THREE.MeshPhysicalMaterial;
  private guideGroup!: THREE.Group;

  // Wireframe assembly
  private loopGroup!: THREE.Group;
  private loopWireGroup!: THREE.Group;
  private loopHit!: THREE.Mesh;
  private carriageArm!: THREE.Mesh;
  private releaseClipGroup!: THREE.Group;
  private copperMat!: THREE.MeshStandardMaterial;

  // Animated induced current particles
  private currentBeads: THREE.Mesh[] = [];
  private currentBeadMat!: THREE.MeshStandardMaterial;

  // 3D Force & Velocity vectors
  private vectorsGroup!: THREE.Group;
  private vecVel!: VectorArrow;
  private vecAmpere!: VectorArrow;
  private vecGravity!: VectorArrow;

  // Anchors
  private anchorLoop = new THREE.Vector3();
  private anchorField = new THREE.Vector3();
  private anchorVel = new THREE.Vector3();
  private anchorAmpere = new THREE.Vector3();
  private anchorGravity = new THREE.Vector3();
  private anchorDropHeight = new THREE.Vector3();

  // Direct 3D drag state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private pointerDownOnCanvas = false;
  private pointerDownHitLoop = false;
  private draggingLoop = false;
  private downClientX = 0;
  private downClientY = 0;
  private dragOffsetS = 0;
  private manualS = 0;
  private manualV = 0;
  private lastDragMoveTime = 0;

  // Reusable textures/geometries created dynamically so we can dispose cleanly
  private dynamicDisposables: { dispose: () => void }[] = [];

  private rafId = 0;
  private lastNow = 0;
  private lastEmitNow = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: WireframeConfig,
    callbacks: WireframeSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.trajectory = buildWireframeTrajectory(this.config);
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, { shadowExtent: 10 });
    this.renderer = this.stage.renderer;
    this.scene = this.stage.scene;
    this.camera = this.stage.camera;

    this.cameraRig = new CameraRig(
      this.camera,
      this.renderer.domElement,
      WIREFRAME_CAMERA_PRESETS,
      'front',
      { minDistance: 4.5, maxDistance: 32, minHorizontalHalfSpan: 6.4 }
    );

    this.copperMat = new THREE.MeshStandardMaterial({
      color: '#d97a45',
      metalness: 0.84,
      roughness: 0.22,
    });

    this.buildBase();
    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.dynamicGroup);

    this.fieldGroup = new THREE.Group();
    this.guideGroup = new THREE.Group();
    this.dynamicGroup.add(this.fieldGroup, this.guideGroup);

    this.loopGroup = new THREE.Group();
    this.loopWireGroup = new THREE.Group();
    this.loopGroup.add(this.loopWireGroup);
    this.scene.add(this.loopGroup);

    this.loopHit = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 0.7),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.loopGroup.add(this.loopHit);

    const armMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.45,
      metalness: 0.3,
    });
    this.carriageArm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1, 14), armMat);
    this.carriageArm.castShadow = true;
    this.loopGroup.add(this.carriageArm);

    this.releaseClipGroup = new THREE.Group();
    this.scene.add(this.releaseClipGroup);
    this.buildReleaseClip();

    this.buildCurrentBeads();
    this.buildVectorArrows();

    this.rebuildDynamicApparatus();
    this.applyStateAtTime(0, true);

    this.renderer.domElement.style.touchAction = 'none';
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);

    this.lastNow = performance.now();
    this.animate(this.lastNow);
  }

  private buildBase(): void {
    const baseGroup = new THREE.Group();
    this.scene.add(baseGroup);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // 4 rubber feet
    const footMat = new THREE.MeshStandardMaterial({
      color: '#1e242c',
      roughness: 0.85,
      metalness: 0.05,
    });
    const footGeo = new THREE.CylinderGeometry(0.28, 0.32, 0.14, 24);
    for (const [fx, fz] of [
      [-5.1, -1.35],
      [5.1, -1.35],
      [-5.1, 1.35],
      [5.1, 1.35],
    ]) {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.07, fz);
      foot.castShadow = true;
      foot.receiveShadow = true;
      baseGroup.add(foot);
    }

    // Anodized dark chassis
    const chassis = new THREE.Mesh(
      new RoundedBoxGeometry(DECK_WIDTH + 0.2, 0.18, DECK_DEPTH + 0.2, 4, 0.06),
      new THREE.MeshStandardMaterial({
        color: '#2b323d',
        roughness: 0.5,
        metalness: 0.38,
      })
    );
    chassis.position.set(0, 0.22, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    baseGroup.add(chassis);

    // Porcelain-ivory top deck (1:1 aspect ratio)
    const deckTex = createDeckTexture(DECK_WIDTH, DECK_DEPTH, maxAniso);
    const sideMat = new THREE.MeshStandardMaterial({
      color: '#dfe4ec',
      roughness: 0.48,
      metalness: 0.06,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.52,
      metalness: 0.03,
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH, 0.2, DECK_DEPTH), [
      sideMat,
      sideMat,
      topMat,
      sideMat,
      sideMat,
      sideMat,
    ]);
    deck.position.set(0, 0.38, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    baseGroup.add(deck);

    // Engraved metallic front nameplate (exact 1:1 ratio 3.0 x 0.46, title ONLY)
    const plateW = 3.0;
    const plateH = 0.46;
    const plateTex = createNameplateTexture('线框进出有界磁场', plateW, plateH, maxAniso);
    const plateSideMat = new THREE.MeshStandardMaterial({
      color: '#262d37',
      roughness: 0.42,
      metalness: 0.5,
    });
    const plateFaceMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.35,
      metalness: 0.45,
    });
    const nameplate = new THREE.Mesh(new THREE.BoxGeometry(plateW, plateH, 0.12), [
      plateSideMat,
      plateSideMat,
      plateSideMat,
      plateSideMat,
      plateFaceMat,
      plateSideMat,
    ]);
    nameplate.position.set(0, 0.3, DECK_DEPTH / 2 + 0.1);
    nameplate.castShadow = true;
    baseGroup.add(nameplate);
  }

  private buildReleaseClip(): void {
    const clipMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      metalness: 0.5,
      roughness: 0.35,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      metalness: 0.3,
      roughness: 0.35,
    });
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.16, 0.24, 3, 0.03), clipMat);
    const indicator = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.26), accentMat);
    indicator.position.y = 0.04;
    this.releaseClipGroup.add(body, indicator);
  }

  private buildCurrentBeads(): void {
    this.currentBeadMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.15,
      transparent: true,
      opacity: 0.92,
    });
    const geo = new THREE.SphereGeometry(0.068, 14, 14);
    for (let i = 0; i < CURRENT_BEAD_COUNT; i++) {
      const m = new THREE.Mesh(geo, this.currentBeadMat);
      this.scene.add(m);
      this.currentBeads.push(m);
    }
  }

  private createArrow(color: string): VectorArrow {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color });
    const shaftGeo = new THREE.CylinderGeometry(0.034, 0.034, 1, 12);
    const headGeo = new THREE.ConeGeometry(0.105, 0.26, 14);
    const shaft = new THREE.Mesh(shaftGeo, mat);
    const head = new THREE.Mesh(headGeo, mat);
    group.add(shaft, head);
    this.vectorsGroup.add(group);
    return { group, shaft, head };
  }

  private buildVectorArrows(): void {
    this.vectorsGroup = new THREE.Group();
    this.scene.add(this.vectorsGroup);
    this.vecVel = this.createArrow('#e11d48');
    this.vecAmpere = this.createArrow('#d97706');
    this.vecGravity = this.createArrow('#475569');
  }

  private positionArrowDir(
    arrow: VectorArrow,
    origin: THREE.Vector3,
    dirVec: THREE.Vector3,
    magnitude: number,
    scalePerUnit: number,
    anchorOut: THREE.Vector3,
    labelOffset: THREE.Vector3
  ): boolean {
    if (magnitude < 0.03 || dirVec.lengthSq() < 1e-6) {
      arrow.group.visible = false;
      return false;
    }
    arrow.group.visible = true;
    const dir = dirVec.clone().normalize();
    const totalLen = Math.min(2.1, 0.42 + magnitude * scalePerUnit);
    const shaftLen = Math.max(0.16, totalLen - 0.26);

    arrow.group.position.copy(origin);
    arrow.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

    arrow.shaft.scale.set(1, shaftLen, 1);
    arrow.shaft.position.set(0, shaftLen / 2, 0);
    arrow.head.position.set(0, shaftLen + 0.13, 0);

    anchorOut
      .copy(origin)
      .addScaledVector(dir, totalLen + 0.28)
      .add(labelOffset);
    return true;
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
  }

  private disposeDynamicResources(): void {
    for (const d of this.dynamicDisposables) {
      d.dispose();
    }
    this.dynamicDisposables = [];
  }

  private trackDisposable<T extends { dispose: () => void }>(res: T): T {
    this.dynamicDisposables.push(res);
    return res;
  }

  private getEffectiveFieldWidth(): number {
    return Math.max(this.config.fieldWidth, this.config.sideLength + 0.35);
  }

  private getWorldScale(): number {
    return this.config.motionMode === 'uniform' ? UNIFORM_SCALE : FREEFALL_SCALE;
  }

  private getFieldBoundsWorld(): {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    zDepth: number;
  } {
    const scale = this.getWorldScale();
    const d = this.getEffectiveFieldWidth();
    const L = this.config.sideLength;

    if (this.config.motionMode === 'uniform') {
      const halfW = (d * scale) / 2;
      const halfH = Math.max(1.38, (L * scale) / 2 + 0.52);
      return {
        xMin: -halfW,
        xMax: halfW,
        yMin: UNIFORM_CENTER_Y - halfH,
        yMax: UNIFORM_CENTER_Y + halfH,
        zDepth: 0.96,
      };
    }

    const halfW = Math.max(1.35, (L * scale) / 2 + 0.58);
    return {
      xMin: -halfW,
      xMax: halfW,
      yMin: FREEFALL_FIELD_BOT_Y,
      yMax: FREEFALL_FIELD_BOT_Y + d * scale,
      zDepth: 0.96,
    };
  }

  /**
   * Returns loop vertices in local coordinates (origin at leading edge center) in strict CCW order.
   */
  private getLoopLocalVertices(): THREE.Vector3[] {
    const L = this.config.sideLength * this.getWorldScale();
    if (this.config.motionMode === 'uniform') {
      if (this.config.shape === 'rectangle') {
        return [
          new THREE.Vector3(-L, -L / 2, 0),
          new THREE.Vector3(0, -L / 2, 0),
          new THREE.Vector3(0, L / 2, 0),
          new THREE.Vector3(-L, L / 2, 0),
        ];
      }
      // Triangle: apex leading at x = 0, base vertical at x = -L
      return [
        new THREE.Vector3(-L, -L / 2, 0),
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-L, L / 2, 0),
      ];
    }

    // Freefall mode: leading edge at y = 0, trailing edge at y = +L
    if (this.config.shape === 'rectangle') {
      return [
        new THREE.Vector3(-L / 2, 0, 0),
        new THREE.Vector3(L / 2, 0, 0),
        new THREE.Vector3(L / 2, L, 0),
        new THREE.Vector3(-L / 2, L, 0),
      ];
    }
    // Triangle: apex leading at y = 0, base horizontal at y = +L
    return [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(L / 2, L, 0),
      new THREE.Vector3(-L / 2, L, 0),
    ];
  }

  private rebuildDynamicApparatus(): void {
    this.clearGroup(this.fieldGroup);
    this.clearGroup(this.guideGroup);
    this.clearGroup(this.loopWireGroup);
    this.disposeDynamicResources();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const bounds = this.getFieldBoundsWorld();
    const fW = bounds.xMax - bounds.xMin;
    const fH = bounds.yMax - bounds.yMin;
    const fCx = (bounds.xMin + bounds.xMax) / 2;
    const fCy = (bounds.yMin + bounds.yMax) / 2;

    // 1. Translucent light-blue bounded magnetic field volume
    const boxGeo = this.trackDisposable(new THREE.BoxGeometry(fW, fH, bounds.zDepth));
    this.fieldVolumeMat = this.trackDisposable(
      new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.06,
        transparent: true,
        opacity: 0.13,
        roughness: 0.15,
        metalness: 0.02,
        depthWrite: false,
      })
    );
    const fieldBox = new THREE.Mesh(boxGeo, this.fieldVolumeMat);
    fieldBox.position.set(fCx, fCy, 0);
    this.fieldGroup.add(fieldBox);

    // Crisp magnetic field boundary edges
    const edgesGeo = this.trackDisposable(new THREE.EdgesGeometry(boxGeo));
    const edgesMat = this.trackDisposable(
      new THREE.LineBasicMaterial({
        color: '#0284c7',
        transparent: true,
        opacity: 0.65,
      })
    );
    const fieldEdges = new THREE.LineSegments(edgesGeo, edgesMat);
    fieldEdges.position.set(fCx, fCy, 0);
    this.fieldGroup.add(fieldEdges);

    // Highlighted entry & exit boundary planes
    const boundaryMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({
        color: '#0284c7',
        transparent: true,
        opacity: 0.52,
      })
    );
    if (this.config.motionMode === 'uniform') {
      const barGeo = this.trackDisposable(new THREE.CylinderGeometry(0.022, 0.022, fH, 10));
      for (const bx of [bounds.xMin, bounds.xMax]) {
        for (const bz of [-bounds.zDepth / 2, bounds.zDepth / 2]) {
          const bar = new THREE.Mesh(barGeo, boundaryMat);
          bar.position.set(bx, fCy, bz);
          this.fieldGroup.add(bar);
        }
      }
    } else {
      const barGeo = this.trackDisposable(new THREE.CylinderGeometry(0.022, 0.022, fW, 10));
      barGeo.rotateZ(Math.PI / 2);
      for (const by of [bounds.yMin, bounds.yMax]) {
        for (const bz of [-bounds.zDepth / 2, bounds.zDepth / 2]) {
          const bar = new THREE.Mesh(barGeo, boundaryMat);
          bar.position.set(fCx, by, bz);
          this.fieldGroup.add(bar);
        }
      }
    }

    // 2. Neatly arrayed 3D inward magnetic field symbols (×) inside the volume
    const crossMat = this.trackDisposable(
      new THREE.MeshBasicMaterial({
        color: '#0369a1',
        transparent: true,
        opacity: 0.42,
      })
    );
    const barCrossGeo = this.trackDisposable(new THREE.BoxGeometry(0.24, 0.032, 0.032));
    const ringGeo = this.trackDisposable(new THREE.TorusGeometry(0.16, 0.018, 8, 22));

    const cols = Math.max(3, Math.min(6, Math.round(fW / 0.78)));
    const rows = Math.max(3, Math.min(5, Math.round(fH / 0.78)));
    const padX = Math.min(0.42, fW * 0.16);
    const padY = Math.min(0.42, fH * 0.16);

    for (let r = 0; r < rows; r++) {
      const cy =
        rows === 1
          ? fCy
          : bounds.yMin + padY + (r / (rows - 1)) * (fH - padY * 2);
      for (let c = 0; c < cols; c++) {
        const cx =
          cols === 1
            ? fCx
            : bounds.xMin + padX + (c / (cols - 1)) * (fW - padX * 2);
        const sym = new THREE.Group();
        const b1 = new THREE.Mesh(barCrossGeo, crossMat);
        b1.rotation.z = Math.PI / 4;
        const b2 = new THREE.Mesh(barCrossGeo, crossMat);
        b2.rotation.z = -Math.PI / 4;
        const ring = new THREE.Mesh(ringGeo, crossMat);
        sym.add(b1, b2, ring);
        sym.position.set(cx, cy, -0.22);
        this.fieldGroup.add(sym);
      }
    }

    // 3. Support frame, guide rails & 1:1 calibrated ruler
    const chromeMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        metalness: 0.85,
        roughness: 0.2,
      })
    );
    const postMat = this.trackDisposable(
      new THREE.MeshStandardMaterial({
        color: '#475569',
        metalness: 0.45,
        roughness: 0.4,
      })
    );

    if (this.config.motionMode === 'uniform') {
      const railY = 1.12;
      const railLen = 9.8;
      const railGeo = this.trackDisposable(new THREE.CylinderGeometry(0.055, 0.055, railLen, 20));
      railGeo.rotateZ(Math.PI / 2);
      const rail = new THREE.Mesh(railGeo, chromeMat);
      rail.position.set(0, railY, 0);
      rail.castShadow = true;
      this.guideGroup.add(rail);

      const postH = railY - DECK_TOP_Y;
      const postGeo = this.trackDisposable(new THREE.CylinderGeometry(0.09, 0.12, postH, 16));
      for (const px of [-4.6, 4.6]) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(px, DECK_TOP_Y + postH / 2, 0);
        post.castShadow = true;
        this.guideGroup.add(post);
      }

      // Horizontal 1:1 ruler plate mounted on front of rail
      const rulerW = fW;
      const rulerH = 0.34;
      const rulerTex = this.trackDisposable(
        createRulerTexture(rulerW, rulerH, this.getEffectiveFieldWidth(), 'horizontal', maxAniso)
      );
      const rulerGeo = this.trackDisposable(new THREE.BoxGeometry(rulerW, rulerH, 0.05));
      const rulerSide = this.trackDisposable(
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 })
      );
      const rulerFace = this.trackDisposable(
        new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.35 })
      );
      const ruler = new THREE.Mesh(rulerGeo, [
        rulerSide,
        rulerSide,
        rulerSide,
        rulerSide,
        rulerFace,
        rulerSide,
      ]);
      ruler.position.set(fCx, railY - 0.34, 0.12);
      this.guideGroup.add(ruler);
    } else {
      // Vertical twin gantry rods
      const topBarY = Math.max(6.8, bounds.yMax + (this.config.dropHeight + this.config.sideLength) * FREEFALL_SCALE + 0.55);
      const rodH = topBarY - DECK_TOP_Y;
      const rodX = bounds.xMax + 0.52;
      const rodGeo = this.trackDisposable(new THREE.CylinderGeometry(0.055, 0.055, rodH, 16));
      for (const rx of [-rodX, rodX]) {
        const rod = new THREE.Mesh(rodGeo, chromeMat);
        rod.position.set(rx, DECK_TOP_Y + rodH / 2, 0);
        rod.castShadow = true;
        this.guideGroup.add(rod);
      }
      const crossGeo = this.trackDisposable(
        new THREE.CylinderGeometry(0.05, 0.05, rodX * 2 + 0.24, 16)
      );
      crossGeo.rotateZ(Math.PI / 2);
      const topCross = new THREE.Mesh(crossGeo, postMat);
      topCross.position.set(0, topBarY, 0);
      this.guideGroup.add(topCross);

      // Vertical 1:1 ruler plate beside magnetic field
      const rulerW = 0.42;
      const rulerH = fH;
      const rulerTex = this.trackDisposable(
        createRulerTexture(rulerW, rulerH, this.getEffectiveFieldWidth(), 'vertical', maxAniso)
      );
      const rulerGeo = this.trackDisposable(new THREE.BoxGeometry(rulerW, rulerH, 0.05));
      const rulerSide = this.trackDisposable(
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 })
      );
      const rulerFace = this.trackDisposable(
        new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.35 })
      );
      const ruler = new THREE.Mesh(rulerGeo, [
        rulerSide,
        rulerSide,
        rulerSide,
        rulerSide,
        rulerFace,
        rulerSide,
      ]);
      ruler.position.set(bounds.xMax + 0.24, fCy, 0.08);
      this.guideGroup.add(ruler);
    }

    // 4. Copper wireframe tubes & spherical miter joints
    const verts = this.getLoopLocalVertices();
    const wireRad = 0.048;
    const jointGeo = this.trackDisposable(new THREE.SphereGeometry(wireRad * 1.18, 14, 14));

    for (let i = 0; i < verts.length; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % verts.length];
      const diff = new THREE.Vector3().subVectors(b, a);
      const segLen = diff.length();

      const tubeGeo = this.trackDisposable(new THREE.CylinderGeometry(wireRad, wireRad, segLen, 16));
      const tube = new THREE.Mesh(tubeGeo, this.copperMat);
      tube.position.addVectors(a, b).multiplyScalar(0.5);
      tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.clone().normalize());
      tube.castShadow = true;
      tube.receiveShadow = true;
      this.loopWireGroup.add(tube);

      const joint = new THREE.Mesh(jointGeo, this.copperMat);
      joint.position.copy(a);
      joint.castShadow = true;
      this.loopWireGroup.add(joint);
    }

    // Hit box & carriage arm sizing
    const Lw = this.config.sideLength * this.getWorldScale();
    if (this.config.motionMode === 'uniform') {
      this.loopHit.scale.set(Lw + 0.45, Lw + 0.45, 1);
      this.loopHit.position.set(-Lw / 2, 0, 0);

      const armTopY = -Lw / 2;
      const armBotY = 1.12 - UNIFORM_CENTER_Y;
      const armLen = Math.max(0.2, armTopY - armBotY);
      this.carriageArm.visible = true;
      this.carriageArm.scale.set(1, armLen, 1);
      this.carriageArm.position.set(-Lw / 2, (armTopY + armBotY) / 2, 0);
      this.releaseClipGroup.visible = false;
    } else {
      this.loopHit.scale.set(Lw + 0.45, Lw + 0.45, 1);
      this.loopHit.position.set(0, Lw / 2, 0);
      this.carriageArm.visible = false;
      this.releaseClipGroup.visible = true;
    }

    this.fieldGroup.visible = this.config.showField;
    this.vectorsGroup.visible = this.config.showVectors;
  }

  private getLoopOriginForS(s: number): THREE.Vector3 {
    const scale = this.getWorldScale();
    const bounds = this.getFieldBoundsWorld();
    if (this.config.motionMode === 'uniform') {
      return new THREE.Vector3(bounds.xMin + s * scale, UNIFORM_CENTER_Y, 0);
    }
    return new THREE.Vector3(0, bounds.yMax - s * scale, 0);
  }

  private updateCurrentBeads(origin: THREE.Vector3, currentA: number, dt: number): void {
    const absI = Math.abs(currentA);
    if (absI < 0.025) {
      for (const b of this.currentBeads) b.visible = false;
      return;
    }

    const localVerts = this.getLoopLocalVertices();
    const pts = localVerts.map((v) => v.clone().add(origin));

    const segLens: number[] = [];
    let perimeter = 0;
    for (let i = 0; i < pts.length; i++) {
      const len = pts[i].distanceTo(pts[(i + 1) % pts.length]);
      segLens.push(len);
      perimeter += len;
    }
    if (perimeter < 0.01) return;

    // Positive currentA => CCW (forward along pts); Negative => CW (reverse along pts)
    const flowRate = THREE.MathUtils.clamp(currentA * 0.24, -1.8, 1.8);
    this.currentPhase = (this.currentPhase + flowRate * dt + 10) % 1;

    const alpha = THREE.MathUtils.clamp(absI / 0.65, 0.25, 0.96);
    this.currentBeadMat.opacity = alpha;
    const beadScale = THREE.MathUtils.clamp(0.72 + Math.min(absI, 5) * 0.08, 0.72, 1.15);

    for (let i = 0; i < this.currentBeads.length; i++) {
      const bead = this.currentBeads[i];
      bead.visible = true;
      bead.scale.setScalar(beadScale);

      const u = (this.currentPhase + i / this.currentBeads.length) % 1;
      let targetDist = u * perimeter;

      for (let sIdx = 0; sIdx < segLens.length; sIdx++) {
        if (targetDist <= segLens[sIdx] || sIdx === segLens.length - 1) {
          const frac = segLens[sIdx] > 1e-5 ? targetDist / segLens[sIdx] : 0;
          bead.position.lerpVectors(pts[sIdx], pts[(sIdx + 1) % pts.length], frac);
          break;
        }
        targetDist -= segLens[sIdx];
      }
    }
  }

  private renderSnapshot(snap: WireframeSnapshot, forceEmit: boolean): void {
    const origin = this.getLoopOriginForS(snap.s);
    this.loopGroup.position.copy(origin);

    const scale = this.getWorldScale();
    const Lw = this.config.sideLength * scale;
    const bounds = this.getFieldBoundsWorld();

    // Update release clip in freefall mode
    if (this.config.motionMode === 'freefall') {
      const releaseTopY = bounds.yMax + (this.config.dropHeight + this.config.sideLength) * scale;
      this.releaseClipGroup.position.set(0, releaseTopY + 0.1, 0);
      this.anchorDropHeight.set(
        Lw * 0.62 + 0.55,
        bounds.yMax + (this.config.dropHeight * scale) * 0.5,
        0
      );
    }

    // Center of wireframe in world coordinates
    const loopCenter =
      this.config.motionMode === 'uniform'
        ? new THREE.Vector3(origin.x - Lw * 0.5, origin.y, 0)
        : new THREE.Vector3(0, origin.y + Lw * 0.5, 0);

    this.anchorLoop.set(loopCenter.x, loopCenter.y + Lw * 0.5 + 0.42, 0);
    this.anchorField.set(
      (bounds.xMin + bounds.xMax) * 0.5,
      bounds.yMax + 0.34,
      0
    );

    const showVec = this.config.showVectors;
    this.vectorsGroup.visible = showVec;

    let showVel = false;
    let showAmp = false;
    let showGrav = false;

    if (showVec) {
      if (this.config.motionMode === 'uniform') {
        const vDir = new THREE.Vector3(snap.v >= 0 ? 1 : -1, 0, 0);
        showVel = this.positionArrowDir(
          this.vecVel,
          new THREE.Vector3(origin.x + 0.08, origin.y + 0.24, 0.08),
          vDir,
          Math.abs(snap.v),
          0.35,
          this.anchorVel,
          new THREE.Vector3(0, 0.16, 0)
        );

        const ampDir = new THREE.Vector3(snap.ampereN >= 0 ? 1 : -1, 0, 0);
        showAmp = this.positionArrowDir(
          this.vecAmpere,
          new THREE.Vector3(loopCenter.x, loopCenter.y - 0.18, 0.1),
          ampDir,
          Math.abs(snap.ampereN),
          0.42,
          this.anchorAmpere,
          new THREE.Vector3(0, -0.18, 0)
        );
        this.vecGravity.group.visible = false;
      } else {
        // Freefall mode: motion axis is -Y
        const vDir = new THREE.Vector3(0, -1, 0);
        showVel = this.positionArrowDir(
          this.vecVel,
          new THREE.Vector3(Lw * 0.5 + 0.22, loopCenter.y, 0.08),
          vDir,
          Math.abs(snap.v),
          0.26,
          this.anchorVel,
          new THREE.Vector3(0.32, 0, 0)
        );

        // Ampère force opposes downward fall => +Y when ampereN < 0
        const ampDir = new THREE.Vector3(0, snap.ampereN <= 0 ? 1 : -1, 0);
        showAmp = this.positionArrowDir(
          this.vecAmpere,
          new THREE.Vector3(-0.14, loopCenter.y, 0.1),
          ampDir,
          Math.abs(snap.ampereN),
          0.42,
          this.anchorAmpere,
          new THREE.Vector3(-0.38, 0.05, 0)
        );

        showGrav = this.positionArrowDir(
          this.vecGravity,
          new THREE.Vector3(0.14, loopCenter.y, 0.1),
          new THREE.Vector3(0, -1, 0),
          snap.gravityN,
          0.42,
          this.anchorGravity,
          new THREE.Vector3(0.38, -0.05, 0)
        );
      }
    }

    const hiddenPt: ProjectedPoint = { x: 0, y: 0, visible: false };
    const showH = this.config.motionMode === 'freefall' && (snap.t < 0.02 || this.draggingLoop);

    this.callbacks.onLabels({
      loop: projectWorldToScreen(this.anchorLoop, this.camera, this.container),
      field: this.config.showField
        ? projectWorldToScreen(this.anchorField, this.camera, this.container)
        : hiddenPt,
      vel: showVel ? projectWorldToScreen(this.anchorVel, this.camera, this.container) : hiddenPt,
      ampere: showAmp
        ? projectWorldToScreen(this.anchorAmpere, this.camera, this.container)
        : hiddenPt,
      gravity: showGrav
        ? projectWorldToScreen(this.anchorGravity, this.camera, this.container)
        : hiddenPt,
      dropHeight: showH
        ? projectWorldToScreen(this.anchorDropHeight, this.camera, this.container)
        : hiddenPt,
    });

    if (forceEmit) {
      this.callbacks.onSnapshot(snap);
    }
  }

  private applyStateAtTime(t: number, forceEmit = false): WireframeSnapshot {
    const snap = evaluateWireframeAtTime(this.config, t, this.trajectory);
    this.renderSnapshot(snap, forceEmit);
    return snap;
  }

  public updateConfig(next: WireframeConfig): void {
    const geometryChanged =
      next.shape !== this.config.shape ||
      next.motionMode !== this.config.motionMode ||
      next.sideLength !== this.config.sideLength ||
      next.fieldWidth !== this.config.fieldWidth ||
      next.dropHeight !== this.config.dropHeight;

    this.config = { ...next };
    this.trajectory = buildWireframeTrajectory(this.config);

    if (geometryChanged) {
      this.rebuildDynamicApparatus();
    } else {
      this.fieldGroup.visible = this.config.showField;
      this.vectorsGroup.visible = this.config.showVectors;
    }

    if (this.time > this.trajectory.duration) {
      this.time = this.trajectory.duration;
    }
    this.applyStateAtTime(this.time, true);
  }

  public setPlayback(playing: boolean, speed: number): void {
    this.playing = playing;
    this.speed = speed;
  }

  public seekTime(t: number): void {
    this.time = Math.max(0, Math.min(t, this.trajectory.duration));
    this.applyStateAtTime(this.time, true);
  }

  public setCameraPreset(presetId: WireframeCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private updatePointer(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private worldPointToS(pt: THREE.Vector3): number {
    const scale = this.getWorldScale();
    const bounds = this.getFieldBoundsWorld();
    if (this.config.motionMode === 'uniform') {
      return (pt.x - bounds.xMin) / scale;
    }
    return (bounds.yMax - pt.y) / scale;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.downClientX = e.clientX;
    this.downClientY = e.clientY;
    this.draggingLoop = false;

    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.loopHit, false);
    this.pointerDownHitLoop = hits.length > 0;

    if (this.pointerDownHitLoop) {
      this.cameraRig.setEnabled(false);
      this.renderer.domElement.style.cursor = 'grabbing';
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
        const curSnap = evaluateWireframeAtTime(this.config, this.time, this.trajectory);
        const pointerS = this.worldPointToS(hitPt);
        this.dragOffsetS = curSnap.s - pointerS;
        this.manualS = curSnap.s;
        this.manualV = 0;
        this.lastDragMoveTime = performance.now();
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    if (this.pointerDownOnCanvas && this.pointerDownHitLoop) {
      const dx = e.clientX - this.downClientX;
      const dy = e.clientY - this.downClientY;
      if (!this.draggingLoop && Math.hypot(dx, dy) > 5) {
        this.draggingLoop = true;
        this.playing = false;
        this.renderer.domElement.style.cursor =
          this.config.motionMode === 'uniform' ? 'ew-resize' : 'ns-resize';
      }

      if (this.draggingLoop) {
        const hitPt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
          const now = performance.now();
          const dtSec = Math.max(0.008, (now - this.lastDragMoveTime) / 1000);
          this.lastDragMoveTime = now;

          if (this.config.motionMode === 'uniform') {
            const rawS = this.worldPointToS(hitPt) + this.dragOffsetS;
            const nextS = THREE.MathUtils.clamp(
              rawS,
              this.trajectory.sStart,
              this.trajectory.sEnd
            );
            const instV = THREE.MathUtils.clamp((nextS - this.manualS) / dtSec, -5.0, 5.0);
            this.manualV = this.manualV * 0.45 + instV * 0.55;
            this.manualS = nextS;

            const mappedT =
              (nextS - this.trajectory.sStart) / Math.max(0.1, this.config.speedV0);
            this.time = THREE.MathUtils.clamp(mappedT, 0, this.trajectory.duration);

            const dragSnap = evaluateManualDragState(
              this.config,
              this.manualS,
              this.manualV,
              this.time,
              this.trajectory
            );
            this.renderSnapshot(dragSnap, true);
            this.callbacks.onScrubTime(this.time);
          } else {
            // Freefall mode: vertical drag adjusts initial release height h
            const bounds = this.getFieldBoundsWorld();
            const scale = this.getWorldScale();
            const targetLeadY = hitPt.y - this.dragOffsetS * scale;
            const nextH = THREE.MathUtils.clamp(
              Number(((targetLeadY - bounds.yMax) / scale).toFixed(2)),
              0.2,
              2.2
            );
            if (Math.abs(nextH - this.config.dropHeight) >= 0.02) {
              this.config = { ...this.config, dropHeight: nextH };
              this.trajectory = buildWireframeTrajectory(this.config);
              this.time = 0;
              this.rebuildDynamicApparatus();
              this.applyStateAtTime(0, true);
              this.callbacks.onDropHeightChange(nextH);
            }
          }
        }
      }
      return;
    }

    const hits = this.raycaster.intersectObject(this.loopHit, false);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private handlePointerUp = (): void => {
    const wasCanvasClick =
      this.pointerDownOnCanvas && this.pointerDownHitLoop && !this.draggingLoop;
    const wasFreefallDrag =
      this.pointerDownOnCanvas &&
      this.pointerDownHitLoop &&
      this.draggingLoop &&
      this.config.motionMode === 'freefall';
    const wasUniformDrag =
      this.pointerDownOnCanvas &&
      this.pointerDownHitLoop &&
      this.draggingLoop &&
      this.config.motionMode === 'uniform';

    if (this.pointerDownHitLoop) {
      this.cameraRig.setEnabled(true);
      this.renderer.domElement.style.cursor = 'grab';
    }

    this.pointerDownOnCanvas = false;
    this.pointerDownHitLoop = false;
    this.draggingLoop = false;
    this.manualV = 0;

    if (wasUniformDrag) {
      this.applyStateAtTime(this.time, true);
    } else if (wasFreefallDrag) {
      this.time = 0;
      this.playing = true;
      this.callbacks.onReleaseFreefall();
    } else if (wasCanvasClick) {
      this.callbacks.onTogglePlay();
    }
  };

  private handleResize = (): void => {
    this.stage.resize();
  };

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;

    if (this.playing && !this.draggingLoop) {
      this.time += dt * this.speed;
      if (this.time >= this.trajectory.duration) {
        this.time = this.trajectory.duration;
        this.playing = false;
        this.applyStateAtTime(this.time, true);
        this.callbacks.onPlaybackEnded();
      }
    }

    this.cameraRig.update(dt);

    const shouldEmit = now - this.lastEmitNow >= 40;
    let snap: WireframeSnapshot;

    if (this.draggingLoop && this.config.motionMode === 'uniform') {
      // Decay manual drag speed smoothly to 0 if pointer pauses
      if (now - this.lastDragMoveTime > 70) {
        this.manualV *= Math.exp(-dt * 14);
        if (Math.abs(this.manualV) < 0.03) this.manualV = 0;
      }
      snap = evaluateManualDragState(
        this.config,
        this.manualS,
        this.manualV,
        this.time,
        this.trajectory
      );
      this.renderSnapshot(snap, shouldEmit);
    } else {
      snap = this.applyStateAtTime(this.time, shouldEmit);
    }

    if (shouldEmit) this.lastEmitNow = now;

    const origin = this.getLoopOriginForS(snap.s);
    this.updateCurrentBeads(
      origin,
      snap.currentA,
      dt * (this.playing || this.draggingLoop ? Math.max(0.55, this.speed) : 0.35)
    );

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.disposeDynamicResources();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
