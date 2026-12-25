import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ProjectedPoint } from '../../../core/types';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import {
  LEVER_CAMERA_PRESETS,
  LeverCameraPresetId,
  LeverConfig,
  LeverTelemetry,
  MAX_DIST_CM,
  MAX_WEIGHTS_PER_SIDE,
  MIN_DIST_CM,
} from './types';
import {
  computeTelemetry,
  createInitialPhysicsState,
  PhysicsState,
  stepLeverPhysics,
} from './physics';
import {
  createBeamScaleTexture,
  createNameplateTexture,
  createProtractorDialTexture,
  createTrayLabelTexture,
  createWeightBandTexture,
} from './textures';

const CM = 0.2; // 1 cm = 0.20 Three.js units (25 cm = 5.0 units)
const PIVOT_Y = 5.25;
const BEAM_LENGTH = 54 * CM; // 10.8 units
const BEAM_HEIGHT = 0.7;
const BEAM_DEPTH = 0.24;

export interface LabelAnchors {
  leftClip: ProjectedPoint;
  rightClip: ProjectedPoint;
  rightNut: ProjectedPoint;
  force1: ProjectedPoint;
  force2: ProjectedPoint;
  arm1: ProjectedPoint;
  arm2: ProjectedPoint;
  dropHint: ProjectedPoint & { text: string; side: 'left' | 'right' };
}

export type WeightSource = 'tray-left' | 'tray-right' | 'stack-left' | 'stack-right';

export interface WeightDropAction {
  from: WeightSource;
  toSide: 'left' | 'right' | null;
  toDistCm?: number;
}

export interface LeverSceneCallbacks {
  onTelemetry: (telemetry: LeverTelemetry) => void;
  onLabels: (anchors: LabelAnchors) => void;
  onDragDistance: (side: 'left' | 'right', distCm: number) => void;
  onTrayClick: (side: 'left' | 'right', delta: 1 | -1) => void;
  onWeightDrop: (action: WeightDropAction) => void;
}

export class LeverScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private cameraRig: CameraRig;

  private config: LeverConfig;
  private physics: PhysicsState;
  private callbacks: LeverSceneCallbacks;

  private beamGroup: THREE.Group;
  private leftClipGroup: THREE.Group;
  private rightClipGroup: THREE.Group;
  private leftHangGroup: THREE.Group;
  private rightHangGroup: THREE.Group;
  private leftHungWeights: THREE.Group[] = [];
  private rightHungWeights: THREE.Group[] = [];
  private leftTrayWeights: THREE.Group[] = [];
  private rightTrayWeights: THREE.Group[] = [];
  private leftNutMesh: THREE.Group;
  private rightNutMesh: THREE.Group;

  // Interactive hit meshes
  private leftClipHit: THREE.Mesh;
  private rightClipHit: THREE.Mesh;
  private leftTrayHit: THREE.Mesh;
  private rightTrayHit: THREE.Mesh;
  private leftStackHit: THREE.Mesh;
  private rightStackHit: THREE.Mesh;

  // Vector visualization group
  private vectorsGroup: THREE.Group;
  private f1Shaft: THREE.Mesh;
  private f1Head: THREE.Mesh;
  private f2Shaft: THREE.Mesh;
  private f2Head: THREE.Mesh;
  private l1Line: THREE.Mesh;
  private l2Line: THREE.Mesh;
  private dropLine1: THREE.Line;
  private dropLine2: THREE.Line;
  private rightAngle1: THREE.Line;
  private rightAngle2: THREE.Line;

  // Label 3D anchor objects
  private anchorLeftClip = new THREE.Object3D();
  private anchorRightClip = new THREE.Object3D();
  private anchorRightNut = new THREE.Object3D();
  private anchorForce1 = new THREE.Vector3();
  private anchorForce2 = new THREE.Vector3();
  private anchorArm1 = new THREE.Vector3();
  private anchorArm2 = new THREE.Vector3();

  // Dragging & Weight-grabbing state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private draggingSide: 'left' | 'right' | null = null;
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private weightDragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.35);
  private pointerDownPos = new THREE.Vector2();

  private dragWeightMesh: THREE.Group;
  private dropTargetGroup: THREE.Group;
  private dropTargetMat: THREE.MeshBasicMaterial;
  private anchorDropHint = new THREE.Object3D();
  private dragWeightTilt = 0;
  private lastDragWorldX = 0;

  private grabState: {
    source: WeightSource;
    startedDragging: boolean;
    hiddenMesh: THREE.Object3D | null;
    targetSide: 'left' | 'right' | null;
    targetDistCm: number;
  } | null = null;

  private rafId = 0;
  private lastTime = 0;
  private lastTelemetryEmit = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: LeverConfig,
    callbacks: LeverSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.physics = createInitialPhysicsState();
    this.callbacks = callbacks;

    // Shared Studio Stage & Camera Rig
    this.stage = createStudioStage(container);
    this.renderer = this.stage.renderer;
    this.scene = this.stage.scene;
    this.camera = this.stage.camera;

    this.cameraRig = new CameraRig(
      this.camera,
      this.renderer.domElement,
      LEVER_CAMERA_PRESETS,
      'front',
      { minDistance: 4.2, maxDistance: 36, minHorizontalHalfSpan: 7.45 }
    );

    // Build Base, Stand & Protractor
    const trayHits = this.buildBaseAndStand();
    this.leftTrayHit = trayHits.leftTrayHit;
    this.rightTrayHit = trayHits.rightTrayHit;

    // Build Lever Beam Assembly
    this.beamGroup = new THREE.Group();
    this.beamGroup.position.set(0, PIVOT_Y, 0);
    this.scene.add(this.beamGroup);

    const beamParts = this.buildLeverBeam();
    this.leftNutMesh = beamParts.leftNut;
    this.rightNutMesh = beamParts.rightNut;

    // Build Sliding Clips & Hanging Weights
    const leftClip = this.buildRiderClip('left');
    this.leftClipGroup = leftClip.clipGroup;
    this.leftHangGroup = leftClip.hangGroup;
    this.leftClipHit = leftClip.hitMesh;
    this.leftStackHit = leftClip.stackHitMesh;
    this.leftHungWeights = leftClip.weights;
    this.beamGroup.add(this.leftClipGroup);

    const rightClip = this.buildRiderClip('right');
    this.rightClipGroup = rightClip.clipGroup;
    this.rightHangGroup = rightClip.hangGroup;
    this.rightClipHit = rightClip.hitMesh;
    this.rightStackHit = rightClip.stackHitMesh;
    this.rightHungWeights = rightClip.weights;
    this.beamGroup.add(this.rightClipGroup);

    // Label Anchors attached to moving 3D parts
    this.anchorLeftClip.position.set(0, 0.88, 0.14);
    this.leftClipGroup.add(this.anchorLeftClip);

    this.anchorRightClip.position.set(0, 0.88, 0.14);
    this.rightClipGroup.add(this.anchorRightClip);

    this.anchorRightNut.position.set(0.32, 0.62, 0);
    this.rightNutMesh.add(this.anchorRightNut);

    // Force & Arm Vectors Overlay
    const vecs = this.buildVectorOverlay();
    this.vectorsGroup = vecs.group;
    this.f1Shaft = vecs.f1Shaft;
    this.f1Head = vecs.f1Head;
    this.f2Shaft = vecs.f2Shaft;
    this.f2Head = vecs.f2Head;
    this.l1Line = vecs.l1Line;
    this.l2Line = vecs.l2Line;
    this.dropLine1 = vecs.dropLine1;
    this.dropLine2 = vecs.dropLine2;
    this.rightAngle1 = vecs.rightAngle1;
    this.rightAngle2 = vecs.rightAngle2;
    this.scene.add(this.vectorsGroup);

    // Floating grabbed 3D weight + magnetic beam drop indicator
    this.dragWeightMesh = this.createWeightMesh(createWeightBandTexture());
    this.dragWeightMesh.scale.setScalar(1.06);
    this.dragWeightMesh.visible = false;
    this.scene.add(this.dragWeightMesh);

    this.dropTargetGroup = new THREE.Group();
    this.dropTargetMat = new THREE.MeshBasicMaterial({
      color: '#be123c',
      transparent: true,
      opacity: 0.72,
    });
    const dropRing = new THREE.Mesh(
      new RoundedBoxGeometry(0.32, BEAM_HEIGHT + 0.24, BEAM_DEPTH + 0.2, 2, 0.04),
      this.dropTargetMat
    );
    this.dropTargetGroup.add(dropRing);
    const dropDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 16, 16),
      this.dropTargetMat
    );
    dropDot.position.y = -BEAM_HEIGHT / 2 - 0.16;
    this.dropTargetGroup.add(dropDot);
    this.anchorDropHint.position.set(0, 0.92, 0.2);
    this.dropTargetGroup.add(this.anchorDropHint);
    this.dropTargetGroup.visible = false;
    this.beamGroup.add(this.dropTargetGroup);

    // Apply initial config
    this.syncVisualsToConfig();

    // Events (touch-safe with pointercancel cleanup)
    this.renderer.domElement.style.touchAction = 'none';
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);

    // Start loop
    this.lastTime = performance.now();
    this.animate(this.lastTime);
  }

  private createWeightMesh(bandTex: THREE.CanvasTexture): THREE.Group {
    const g = new THREE.Group();

    const bodyGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.34, 28);
    const capMat = new THREE.MeshStandardMaterial({
      color: '#b8c0cc',
      metalness: 0.72,
      roughness: 0.26,
    });
    const sideMat = new THREE.MeshStandardMaterial({
      map: bandTex,
      metalness: 0.62,
      roughness: 0.3,
    });
    const body = new THREE.Mesh(bodyGeo, [sideMat, capMat, capMat]);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Top chamfered lip
    const rimGeo = new THREE.TorusGeometry(0.23, 0.016, 10, 28);
    const rim = new THREE.Mesh(rimGeo, capMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.165;
    g.add(rim);

    // Steel hook on top
    const hookMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.88,
      roughness: 0.18,
    });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 10), hookMat);
    stem.position.y = 0.23;
    g.add(stem);

    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 10, 20, Math.PI * 1.45), hookMat);
    loop.position.set(0, 0.34, 0);
    loop.rotation.z = -Math.PI * 0.2;
    g.add(loop);

    return g;
  }

  private buildBaseAndStand(): {
    leftTrayHit: THREE.Mesh;
    rightTrayHit: THREE.Mesh;
  } {
    const baseGroup = new THREE.Group();
    this.scene.add(baseGroup);

    // 4 rubber feet
    const footMat = new THREE.MeshStandardMaterial({
      color: '#1e242c',
      roughness: 0.85,
      metalness: 0.05,
    });
    const footGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.18, 24);
    for (const [fx, fz] of [
      [-5.9, -1.75],
      [5.9, -1.75],
      [-5.9, 1.75],
      [5.9, 1.75],
    ]) {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.09, fz);
      foot.castShadow = true;
      foot.receiveShadow = true;
      baseGroup.add(foot);
    }

    // Dark lower chassis rim
    const subBase = new THREE.Mesh(
      new RoundedBoxGeometry(13.5, 0.18, 4.5, 4, 0.08),
      new THREE.MeshStandardMaterial({
        color: '#2b323d',
        roughness: 0.55,
        metalness: 0.35,
      })
    );
    subBase.position.set(0, 0.25, 0);
    subBase.castShadow = true;
    subBase.receiveShadow = true;
    baseGroup.add(subBase);

    // Warm ceramic-ivory top deck
    const deck = new THREE.Mesh(
      new RoundedBoxGeometry(13.3, 0.28, 4.3, 5, 0.09),
      new THREE.MeshStandardMaterial({
        color: '#eae7df',
        roughness: 0.45,
        metalness: 0.08,
      })
    );
    deck.position.set(0, 0.46, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    baseGroup.add(deck);

    // Front metallic engraved nameplate ("杠杆平衡")
    const plateTex = createNameplateTexture('杠杆平衡');
    const plateMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.35,
      metalness: 0.45,
    });
    const plateSideMat = new THREE.MeshStandardMaterial({
      color: '#272e38',
      roughness: 0.4,
      metalness: 0.5,
    });
    const nameplate = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.54, 0.14), [
      plateSideMat,
      plateSideMat,
      plateSideMat,
      plateSideMat,
      plateMat,
      plateSideMat,
    ]);
    nameplate.position.set(0, 0.41, 2.2);
    nameplate.castShadow = true;
    baseGroup.add(nameplate);

    // Central cast-iron pedestal collar
    const collarMat = new THREE.MeshStandardMaterial({
      color: '#47505c',
      roughness: 0.42,
      metalness: 0.55,
    });
    const pedestal = new THREE.Mesh(
      new RoundedBoxGeometry(2.5, 0.36, 2.0, 4, 0.09),
      collarMat
    );
    pedestal.position.set(0, 0.72, -0.35);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    baseGroup.add(pedestal);

    // 4 corner hex bolts on pedestal
    const boltMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.85,
      roughness: 0.2,
    });
    for (const [bx, bz] of [
      [-0.95, -1.08],
      [0.95, -1.08],
      [-0.95, 0.38],
      [0.95, 0.38],
    ]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 6), boltMat);
      bolt.position.set(bx, 0.92, bz);
      baseGroup.add(bolt);
    }

    // Brass ferrule collar at column base
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c9a145',
      metalness: 0.82,
      roughness: 0.24,
    });
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.28, 32), brassMat);
    ferrule.position.set(0, 1.0, -0.35);
    ferrule.castShadow = true;
    baseGroup.add(ferrule);

    // Chrome vertical stand column
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#dde3ec',
      metalness: 0.9,
      roughness: 0.14,
    });
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.42, 32), chromeMat);
    column.position.set(0, 3.3, -0.35);
    column.castShadow = true;
    column.receiveShadow = true;
    baseGroup.add(column);

    // Circular Precision Protractor Dial mounted behind fulcrum
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const dialGroup = new THREE.Group();
    dialGroup.position.set(0, PIVOT_Y, -0.22);
    baseGroup.add(dialGroup);

    const dialTex = createProtractorDialTexture(maxAniso);
    const dialBezelMat = new THREE.MeshStandardMaterial({
      color: '#525d6d',
      metalness: 0.78,
      roughness: 0.24,
    });
    const dialFaceMat = new THREE.MeshStandardMaterial({
      map: dialTex,
      roughness: 0.58,
      metalness: 0.02,
    });
    const dialBody = new THREE.Mesh(
      // The dial face is rendered by the dedicated CircleGeometry below.
      // Removing the cylinder caps prevents mobile depth-buffer z-fighting.
      new THREE.CylinderGeometry(1.62, 1.62, 0.16, 72, 1, true),
      dialBezelMat
    );
    dialBody.rotation.x = Math.PI / 2;
    dialBody.castShadow = true;
    dialBody.receiveShadow = true;
    dialGroup.add(dialBody);

    // Upright front face CircleGeometry so 0° sits cleanly at 12 o'clock
    const dialFrontFace = new THREE.Mesh(
      new THREE.CircleGeometry(1.57, 72),
      dialFaceMat
    );
    dialFrontFace.position.z = 0.082;
    dialGroup.add(dialFrontFace);

    // Machined stepped outer dark bezel + subtle inner brushed silver ring
    const dialRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.61, 0.06, 20, 72),
      new THREE.MeshStandardMaterial({
        color: '#2d3540',
        metalness: 0.82,
        roughness: 0.2,
      })
    );
    dialRim.position.z = 0.05;
    dialGroup.add(dialRim);

    const dialInnerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.018, 12, 72),
      chromeMat
    );
    // Keep the raised ring clearly in front of the face on narrow/mobile GPUs.
    dialInnerRing.position.z = 0.115;
    dialGroup.add(dialInnerRing);

    // Brass axle connecting dial & beam
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.48, 24), brassMat);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(0, PIVOT_Y, -0.04);
    baseGroup.add(axle);

    // Left & Right Weight Trays
    const bandTex = createWeightBandTexture();
    const buildTray = (side: 'left' | 'right'): THREE.Mesh => {
      const isLeft = side === 'left';
      const xCenter = isLeft ? -3.85 : 3.85;
      const accent = isLeft ? '#9f2c33' : '#2b5f94';
      const trayGroup = new THREE.Group();
      trayGroup.position.set(xCenter, 0.6, 0.35);
      baseGroup.add(trayGroup);

      // Base mat
      const trayBase = new THREE.Mesh(
        new RoundedBoxGeometry(3.7, 0.16, 1.4, 3, 0.04),
        new THREE.MeshStandardMaterial({
          color: accent,
          roughness: 0.48,
          metalness: 0.18,
        })
      );
      trayBase.position.y = 0.08;
      trayBase.castShadow = true;
      trayBase.receiveShadow = true;
      trayGroup.add(trayBase);

      // Front angled nameplate plaque sitting cleanly in front of the tray
      const labelTex = createTrayLabelTexture(
        isLeft ? '左盒 50g' : '右盒 50g',
        accent
      );
      const plaqueBack = new THREE.Mesh(
        new THREE.BoxGeometry(2.72, 0.36, 0.05),
        new THREE.MeshStandardMaterial({
          color: accent,
          roughness: 0.45,
          metalness: 0.2,
        })
      );
      plaqueBack.position.set(0, 0.17, 0.76);
      plaqueBack.rotation.x = -0.26;
      plaqueBack.castShadow = true;
      trayGroup.add(plaqueBack);

      const labelStrip = new THREE.Mesh(
        new THREE.PlaneGeometry(2.64, 0.32),
        new THREE.MeshStandardMaterial({
          map: labelTex,
          roughness: 0.38,
        })
      );
      labelStrip.position.set(0, 0, 0.028);
      plaqueBack.add(labelStrip);

      // 5 spare weights lined up neatly inside the tray
      const weightList = isLeft ? this.leftTrayWeights : this.rightTrayWeights;
      for (let i = 0; i < MAX_WEIGHTS_PER_SIDE; i++) {
        const w = this.createWeightMesh(bandTex);
        const offsetX = (i - (MAX_WEIGHTS_PER_SIDE - 1) / 2) * 0.66;
        w.position.set(offsetX, 0.33, -0.08);
        trayGroup.add(w);
        weightList.push(w);
      }

      // Invisible click hit-box for intuitive weight adding
      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 0.9, 1.5),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.set(0, 0.45, 0);
      trayGroup.add(hitMesh);
      return hitMesh;
    };

    const leftTrayHit = buildTray('left');
    const rightTrayHit = buildTray('right');

    return { leftTrayHit, rightTrayHit };
  }

  private buildLeverBeam(): { leftNut: THREE.Group; rightNut: THREE.Group } {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const scaleTex = createBeamScaleTexture(maxAniso);

    const woodEdgeMat = new THREE.MeshStandardMaterial({
      color: '#dcc9a6',
      roughness: 0.52,
      metalness: 0.04,
    });
    const scaleFaceMat = new THREE.MeshStandardMaterial({
      map: scaleTex,
      roughness: 0.52,
      metalness: 0.02,
    });

    const beamMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BEAM_LENGTH, BEAM_HEIGHT, BEAM_DEPTH),
      [woodEdgeMat, woodEdgeMat, woodEdgeMat, woodEdgeMat, scaleFaceMat, scaleFaceMat]
    );
    beamMesh.castShadow = true;
    beamMesh.receiveShadow = true;
    this.beamGroup.add(beamMesh);

    // Subtle brushed brass end-caps
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c89d3e',
      metalness: 0.84,
      roughness: 0.24,
    });
    const capGeo = new THREE.BoxGeometry(0.1, BEAM_HEIGHT + 0.02, BEAM_DEPTH + 0.02);
    const leftCap = new THREE.Mesh(capGeo, brassMat);
    leftCap.position.x = -BEAM_LENGTH / 2;
    this.beamGroup.add(leftCap);

    const rightCap = new THREE.Mesh(capGeo, brassMat);
    rightCap.position.x = BEAM_LENGTH / 2;
    this.beamGroup.add(rightCap);

    // Central bearing hub + crimson upward needle pointing to protractor 0°
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, BEAM_DEPTH + 0.12, 32),
      new THREE.MeshStandardMaterial({
        color: '#252c37',
        metalness: 0.65,
        roughness: 0.25,
      })
    );
    hub.rotation.x = Math.PI / 2;
    this.beamGroup.add(hub);

    const centerPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, BEAM_DEPTH + 0.16, 20),
      brassMat
    );
    centerPin.rotation.x = Math.PI / 2;
    this.beamGroup.add(centerPin);

    // Tapered crimson precision needle sweeping right across the outer dial ticks
    const needleGeo = new THREE.ConeGeometry(0.044, 1.46, 16);
    const needle = new THREE.Mesh(
      needleGeo,
      new THREE.MeshStandardMaterial({
        color: '#c81e3a',
        roughness: 0.28,
        metalness: 0.22,
      })
    );
    needle.position.set(0, 0.79, -0.1);
    this.beamGroup.add(needle);

    // Threaded brass rods at both ends + knurled leveling nuts ("调平螺母")
    const threadMat = new THREE.MeshStandardMaterial({
      color: '#b88d32',
      metalness: 0.82,
      roughness: 0.34,
    });
    const rodLen = 0.85;
    const rodGeo = new THREE.CylinderGeometry(0.055, 0.055, rodLen, 16);

    const leftRod = new THREE.Mesh(rodGeo, threadMat);
    leftRod.rotation.z = Math.PI / 2;
    leftRod.position.x = -BEAM_LENGTH / 2 - rodLen / 2 + 0.05;
    this.beamGroup.add(leftRod);

    const rightRod = new THREE.Mesh(rodGeo, threadMat);
    rightRod.rotation.z = Math.PI / 2;
    rightRod.position.x = BEAM_LENGTH / 2 + rodLen / 2 - 0.05;
    this.beamGroup.add(rightRod);

    const createKnurledNut = (): THREE.Group => {
      const nut = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.22, 14),
        brassMat
      );
      body.rotation.z = Math.PI / 2;
      body.castShadow = true;
      nut.add(body);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.28, 16),
        threadMat
      );
      collar.rotation.z = Math.PI / 2;
      nut.add(collar);
      return nut;
    };

    const leftNut = createKnurledNut();
    const rightNut = createKnurledNut();
    this.beamGroup.add(leftNut);
    this.beamGroup.add(rightNut);

    return { leftNut, rightNut };
  }

  private buildRiderClip(side: 'left' | 'right'): {
    clipGroup: THREE.Group;
    hangGroup: THREE.Group;
    hitMesh: THREE.Mesh;
    stackHitMesh: THREE.Mesh;
    weights: THREE.Group[];
  } {
    const isLeft = side === 'left';
    const accent = isLeft ? '#be123c' : '#2563eb';
    const clipGroup = new THREE.Group();

    const clipMat = new THREE.MeshStandardMaterial({
      color: accent,
      metalness: 0.35,
      roughness: 0.32,
    });

    // Sleek U-shaped anodized slider collar around the beam
    const topBridge = new THREE.Mesh(
      new RoundedBoxGeometry(0.24, 0.09, BEAM_DEPTH + 0.12, 2, 0.02),
      clipMat
    );
    topBridge.position.y = BEAM_HEIGHT / 2 + 0.04;
    clipGroup.add(topBridge);

    const frontClamp = new THREE.Mesh(
      new RoundedBoxGeometry(0.2, BEAM_HEIGHT + 0.14, 0.06, 2, 0.02),
      clipMat
    );
    frontClamp.position.z = BEAM_DEPTH / 2 + 0.04;
    clipGroup.add(frontClamp);

    const backClamp = new THREE.Mesh(
      new RoundedBoxGeometry(0.2, BEAM_HEIGHT + 0.14, 0.06, 2, 0.02),
      clipMat
    );
    backClamp.position.z = -(BEAM_DEPTH / 2 + 0.04);
    clipGroup.add(backClamp);

    // Small crisp pointer arrow at top of clip pointing right at the cm tick
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.14, 4),
      clipMat
    );
    tip.rotation.z = Math.PI;
    tip.position.set(0, BEAM_HEIGHT / 2 - 0.03, BEAM_DEPTH / 2 + 0.06);
    clipGroup.add(tip);

    // Bottom eyelet ring for the hook
    const eyelet = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.022, 10, 20),
      new THREE.MeshStandardMaterial({
        color: '#d4af37',
        metalness: 0.85,
        roughness: 0.2,
      })
    );
    eyelet.position.set(0, -BEAM_HEIGHT / 2 - 0.09, 0);
    clipGroup.add(eyelet);

    // Invisible generous drag handle on clip
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 1.05, 0.7),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    clipGroup.add(hitMesh);

    // Counter-rotated vertical hanging group
    const hangGroup = new THREE.Group();
    hangGroup.position.set(0, -BEAM_HEIGHT / 2 - 0.14, 0);
    clipGroup.add(hangGroup);

    const bandTex = createWeightBandTexture();
    const weights: THREE.Group[] = [];
    for (let i = 0; i < MAX_WEIGHTS_PER_SIDE; i++) {
      const w = this.createWeightMesh(bandTex);
      // Stack neatly downward: hook links directly to previous weight bottom
      w.position.set(0, -0.34 - i * 0.44, 0);
      hangGroup.add(w);
      weights.push(w);
    }

    // Invisible click hit-box over hanging weights (click to remove 1 weight)
    const stackHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 2.4, 0.7),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    stackHitMesh.position.set(0, -1.25, 0);
    hangGroup.add(stackHitMesh);

    return { clipGroup, hangGroup, hitMesh, stackHitMesh, weights };
  }

  private buildVectorOverlay(): {
    group: THREE.Group;
    f1Shaft: THREE.Mesh;
    f1Head: THREE.Mesh;
    f2Shaft: THREE.Mesh;
    f2Head: THREE.Mesh;
    l1Line: THREE.Mesh;
    l2Line: THREE.Mesh;
    dropLine1: THREE.Line;
    dropLine2: THREE.Line;
    rightAngle1: THREE.Line;
    rightAngle2: THREE.Line;
  } {
    const group = new THREE.Group();

    const mat1 = new THREE.MeshBasicMaterial({ color: '#dc2626' });
    const mat2 = new THREE.MeshBasicMaterial({ color: '#2563eb' });

    const shaftGeo = new THREE.CylinderGeometry(0.036, 0.036, 1, 14);
    const headGeo = new THREE.ConeGeometry(0.11, 0.28, 16);

    const f1Shaft = new THREE.Mesh(shaftGeo, mat1);
    const f1Head = new THREE.Mesh(headGeo, mat1);
    f1Head.rotation.z = Math.PI; // points down

    const f2Shaft = new THREE.Mesh(shaftGeo, mat2);
    const f2Head = new THREE.Mesh(headGeo, mat2);
    f2Head.rotation.z = Math.PI;

    // Horizontal moment arm bars (from fulcrum to line of action)
    const armGeo = new THREE.BoxGeometry(1, 0.048, 0.048);
    const l1Line = new THREE.Mesh(armGeo, new THREE.MeshBasicMaterial({ color: '#e11d48' }));
    const l2Line = new THREE.Mesh(armGeo, new THREE.MeshBasicMaterial({ color: '#2563eb' }));

    // Vertical dashed extension lines from attachment point to horizontal arm axis
    const dashMat1 = new THREE.LineDashedMaterial({
      color: '#e11d48',
      dashSize: 0.14,
      gapSize: 0.09,
      transparent: true,
      opacity: 0.72,
    });
    const dashMat2 = new THREE.LineDashedMaterial({
      color: '#2563eb',
      dashSize: 0.14,
      gapSize: 0.09,
      transparent: true,
      opacity: 0.72,
    });

    const dropLine1 = new THREE.Line(new THREE.BufferGeometry(), dashMat1);
    const dropLine2 = new THREE.Line(new THREE.BufferGeometry(), dashMat2);

    const rightAngle1 = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: '#e11d48' })
    );
    const rightAngle2 = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: '#2563eb' })
    );

    group.add(
      f1Shaft,
      f1Head,
      f2Shaft,
      f2Head,
      l1Line,
      l2Line,
      dropLine1,
      dropLine2,
      rightAngle1,
      rightAngle2
    );

    return {
      group,
      f1Shaft,
      f1Head,
      f2Shaft,
      f2Head,
      l1Line,
      l2Line,
      dropLine1,
      dropLine2,
      rightAngle1,
      rightAngle2,
    };
  }

  public updateConfig(next: LeverConfig): void {
    this.config = { ...next };
    this.syncVisualsToConfig();
  }

  public setCameraPreset(presetId: LeverCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public nudgeBeam(impulse: number): void {
    this.physics.omega += impulse;
  }

  private syncVisualsToConfig(): void {
    // Position clips along beam
    this.leftClipGroup.position.x = -this.config.leftDistCm * CM;
    this.rightClipGroup.position.x = this.config.rightDistCm * CM;

    // Show/hide hung weights and corresponding spare weights in trays
    for (let i = 0; i < MAX_WEIGHTS_PER_SIDE; i++) {
      this.leftHungWeights[i].visible = i < this.config.leftCount;
      this.leftTrayWeights[i].visible = i >= this.config.leftCount;

      this.rightHungWeights[i].visible = i < this.config.rightCount;
      this.rightTrayWeights[i].visible = i >= this.config.rightCount;
    }

    this.leftStackHit.visible = this.config.leftCount > 0;
    this.rightStackHit.visible = this.config.rightCount > 0;

    // Fit hanging-stack hitboxes snugly to the current number of weights
    if (this.config.leftCount > 0) {
      const hL = this.config.leftCount * 0.44 + 0.24;
      this.leftStackHit.scale.set(1, hL / 2.4, 1);
      this.leftStackHit.position.y = -0.14 - hL / 2;
    }
    if (this.config.rightCount > 0) {
      const hR = this.config.rightCount * 0.44 + 0.24;
      this.rightStackHit.scale.set(1, hR / 2.4, 1);
      this.rightStackHit.position.y = -0.14 - hR / 2;
    }

    // Position and spin brass leveling nuts proportionally to mm travel
    const leftOffset = (this.config.leftNutMm / 12) * 0.52;
    this.leftNutMesh.position.x = -BEAM_LENGTH / 2 - 0.18 - leftOffset;
    this.leftNutMesh.rotation.x = this.config.leftNutMm * 1.1;

    const rightOffset = (this.config.rightNutMm / 12) * 0.52;
    this.rightNutMesh.position.x = BEAM_LENGTH / 2 + 0.18 + rightOffset;
    this.rightNutMesh.rotation.x = this.config.rightNutMm * 1.1;

    this.vectorsGroup.visible = this.config.showVectors;
  }

  private updateVectors(telemetry: LeverTelemetry): void {
    if (!this.config.showVectors) return;

    const theta = this.physics.theta;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const zPlane = 0.44;

    // Helper for each side
    const updateSide = (
      side: 'left' | 'right',
      count: number,
      distCm: number,
      forceN: number,
      shaft: THREE.Mesh,
      head: THREE.Mesh,
      armBar: THREE.Mesh,
      dropLine: THREE.Line,
      rightAngle: THREE.Line,
      forceAnchor: THREE.Vector3,
      armAnchor: THREE.Vector3
    ) => {
      const visible = count > 0;
      shaft.visible = visible;
      head.visible = visible;
      armBar.visible = visible;
      dropLine.visible = visible;
      rightAngle.visible = visible;

      if (!visible) return;

      const sign = side === 'left' ? -1 : 1;
      const r = distCm * CM;
      const attachX = sign * r * cosT;
      const attachY = PIVOT_Y + sign * r * sinT;

      // Downward force vector scaled cleanly by Force, placed cleanly beside the hanging stack
      const arrowTotalLen = 0.85 + forceN * 0.72;
      const shaftLen = Math.max(0.35, arrowTotalLen - 0.28);
      const arrowX = attachX;
      shaft.scale.set(1, shaftLen, 1);
      shaft.position.set(arrowX, attachY - shaftLen / 2, zPlane);
      head.position.set(arrowX, attachY - shaftLen - 0.14, zPlane);

      // Place force label clearly outboard so it never touches the weight cylinders
      forceAnchor.set(arrowX + sign * 1.15, attachY - arrowTotalLen * 0.62, zPlane);

      // Horizontal perpendicular moment arm L = d * cos(theta) at pivot height
      const armLen = Math.abs(attachX);
      armBar.scale.set(Math.max(armLen, 0.01), 1, 1);
      armBar.position.set(attachX / 2, PIVOT_Y, zPlane);

      armAnchor.set(attachX / 2, PIVOT_Y + 0.48, zPlane);

      // Dashed vertical line from pivot horizontal level to attachment point
      const dropPts = [
        new THREE.Vector3(attachX, PIVOT_Y, zPlane),
        new THREE.Vector3(attachX, attachY, zPlane),
      ];
      dropLine.geometry.dispose();
      dropLine.geometry = new THREE.BufferGeometry().setFromPoints(dropPts);
      dropLine.computeLineDistances();

      // Right angle symbol ∟ at (attachX, PIVOT_Y) when tilted noticeably
      const s = 0.2;
      const dirX = -sign; // inward toward pivot
      const dirY = attachY >= PIVOT_Y ? 1 : -1;
      const raPts =
        Math.abs(attachY - PIVOT_Y) > 0.22
          ? [
              new THREE.Vector3(attachX + dirX * s, PIVOT_Y, zPlane),
              new THREE.Vector3(attachX + dirX * s, PIVOT_Y + dirY * s, zPlane),
              new THREE.Vector3(attachX, PIVOT_Y + dirY * s, zPlane),
            ]
          : [];
      rightAngle.geometry.dispose();
      rightAngle.geometry = new THREE.BufferGeometry().setFromPoints(raPts);
    };

    updateSide(
      'left',
      this.config.leftCount,
      this.config.leftDistCm,
      telemetry.leftForceN,
      this.f1Shaft,
      this.f1Head,
      this.l1Line,
      this.dropLine1,
      this.rightAngle1,
      this.anchorForce1,
      this.anchorArm1
    );

    updateSide(
      'right',
      this.config.rightCount,
      this.config.rightDistCm,
      telemetry.rightForceN,
      this.f2Shaft,
      this.f2Head,
      this.l2Line,
      this.dropLine2,
      this.rightAngle2,
      this.anchorForce2,
      this.anchorArm2
    );
  }

  private projectWorldPoint(worldPos: THREE.Vector3): ProjectedPoint {
    return projectWorldToScreen(worldPos, this.camera, this.container);
  }

  private emitProjectedLabels(): void {
    const leftWorld = new THREE.Vector3();
    const rightWorld = new THREE.Vector3();
    const nutWorld = new THREE.Vector3();

    this.anchorLeftClip.getWorldPosition(leftWorld);
    this.anchorRightClip.getWorldPosition(rightWorld);
    this.anchorRightNut.getWorldPosition(nutWorld);

    const dropHintWorld = new THREE.Vector3();
    let dropHint: LabelAnchors['dropHint'] = {
      x: 0,
      y: 0,
      visible: false,
      text: '',
      side: 'left',
    };
    if (this.grabState?.startedDragging && this.grabState.targetSide) {
      this.anchorDropHint.getWorldPosition(dropHintWorld);
      const proj = this.projectWorldPoint(dropHintWorld);
      dropHint = {
        ...proj,
        text: `${this.grabState.targetSide === 'left' ? '左' : '右'} ${this.grabState.targetDistCm.toFixed(1)} cm`,
        side: this.grabState.targetSide,
      };
    }

    this.callbacks.onLabels({
      leftClip: this.projectWorldPoint(leftWorld),
      rightClip: this.projectWorldPoint(rightWorld),
      rightNut: this.projectWorldPoint(nutWorld),
      force1: this.config.showVectors && this.config.leftCount > 0
        ? this.projectWorldPoint(this.anchorForce1)
        : { x: 0, y: 0, visible: false },
      force2: this.config.showVectors && this.config.rightCount > 0
        ? this.projectWorldPoint(this.anchorForce2)
        : { x: 0, y: 0, visible: false },
      arm1: this.config.showVectors && this.config.leftCount > 0
        ? this.projectWorldPoint(this.anchorArm1)
        : { x: 0, y: 0, visible: false },
      arm2: this.config.showVectors && this.config.rightCount > 0
        ? this.projectWorldPoint(this.anchorArm2)
        : { x: 0, y: 0, visible: false },
      dropHint,
    });
  }

  private updatePointerFromEvent(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownPos.set(e.clientX, e.clientY);
    this.updatePointerFromEvent(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // 1. Sliding clips along the beam
    const clipHits = this.raycaster.intersectObjects([this.leftClipHit, this.rightClipHit], false);
    if (clipHits.length > 0) {
      this.draggingSide = clipHits[0].object === this.leftClipHit ? 'left' : 'right';
      this.cameraRig.setEnabled(false);
      this.renderer.domElement.style.cursor = 'grabbing';
      return;
    }

    // 2. Grabbable weights: hanging stacks or spare weights in trays
    const grabTargets: THREE.Object3D[] = [];
    if (this.config.leftCount > 0) grabTargets.push(this.leftStackHit);
    if (this.config.rightCount > 0) grabTargets.push(this.rightStackHit);
    if (this.config.leftCount < MAX_WEIGHTS_PER_SIDE) grabTargets.push(this.leftTrayHit);
    if (this.config.rightCount < MAX_WEIGHTS_PER_SIDE) grabTargets.push(this.rightTrayHit);

    const grabHits = this.raycaster.intersectObjects(grabTargets, false);
    if (grabHits.length > 0) {
      const obj = grabHits[0].object;
      let source: WeightSource | null = null;
      if (obj === this.leftStackHit) source = 'stack-left';
      else if (obj === this.rightStackHit) source = 'stack-right';
      else if (obj === this.leftTrayHit) source = 'tray-left';
      else if (obj === this.rightTrayHit) source = 'tray-right';

      if (source) {
        this.grabState = {
          source,
          startedDragging: false,
          hiddenMesh: null,
          targetSide: null,
          targetDistCm: 10,
        };
        this.cameraRig.setEnabled(false);
        this.renderer.domElement.style.cursor = 'grabbing';
      }
    }
  };

  private updateGrabPosition(isTouch = false): void {
    if (!this.grabState) return;
    const hitPt = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.weightDragPlane, hitPt)) return;

    const targetX = hitPt.x;
    // Lift weight slightly above finger on touch screens so thumb doesn't occlude drop target
    const fingerOffsetY = isTouch ? 0.52 : -0.14;
    // Keep dragged weight cleanly above baseplate deck (y=0.60 + weight half-height 0.17)
    const minY = Math.abs(targetX) < 7.0 ? 0.92 : 0.35;
    const targetY = Math.max(minY, hitPt.y + fingerOffsetY);

    // Gentle physical sway based on horizontal drag velocity
    const dx = targetX - this.lastDragWorldX;
    this.lastDragWorldX = targetX;
    this.dragWeightTilt = THREE.MathUtils.lerp(
      this.dragWeightTilt,
      THREE.MathUtils.clamp(-dx * 0.55, -0.35, 0.35),
      0.35
    );

    this.dragWeightMesh.position.set(targetX, targetY, 0.35);
    this.dragWeightMesh.rotation.z = this.dragWeightTilt;

    // Project cursor into rotated beam coordinates to detect magnetic snap zone
    const relX = targetX;
    const relY = hitPt.y - PIVOT_Y;
    const cosT = Math.cos(this.physics.theta);
    const sinT = Math.sin(this.physics.theta);
    const localX = relX * cosT + relY * sinT;
    const localY = -relX * sinT + relY * cosT;

    const side: 'left' | 'right' = localX < 0 ? 'left' : 'right';
    const sideCount = side === 'left' ? this.config.leftCount : this.config.rightCount;
    const sideClipDist = side === 'left' ? this.config.leftDistCm : this.config.rightDistCm;
    const sideClipLocalX = (side === 'left' ? -1 : 1) * sideClipDist * CM;

    const isSameStack =
      (this.grabState.source === 'stack-left' && side === 'left') ||
      (this.grabState.source === 'stack-right' && side === 'right');
    const canAccept = isSameStack || sideCount < MAX_WEIGHTS_PER_SIDE;

    let matchedDist: number | null = null;
    if (canAccept) {
      // Near existing clip/stack on this side -> snap cleanly to that hook
      if (
        Math.abs(localX - sideClipLocalX) < 0.85 &&
        localY > -3.4 &&
        localY < 1.35
      ) {
        matchedDist = sideClipDist;
      } else if (Math.abs(localY) < 1.65) {
        const rawCm = Math.abs(localX) / CM;
        if (rawCm >= 1.4 && rawCm <= 26.2) {
          const clamped = Math.max(MIN_DIST_CM, Math.min(MAX_DIST_CM, rawCm));
          const nearestPeg = Math.round(clamped / 2.5) * 2.5;
          matchedDist =
            Math.abs(clamped - nearestPeg) < 0.45
              ? nearestPeg
              : Math.round(clamped * 2) / 2;
        }
      }
    }

    if (matchedDist !== null) {
      this.grabState.targetSide = side;
      this.grabState.targetDistCm = matchedDist;
      this.dropTargetGroup.position.x = (side === 'left' ? -1 : 1) * matchedDist * CM;
      this.dropTargetMat.color.set(side === 'left' ? '#be123c' : '#2563eb');
      this.dropTargetGroup.visible = true;
    } else {
      this.grabState.targetSide = null;
      this.dropTargetGroup.visible = false;
    }
  }

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerFromEvent(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Active weight grab
    if (this.grabState) {
      const moved = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (!this.grabState.startedDragging && moved >= 4) {
        this.grabState.startedDragging = true;

        // Hide the lifted weight from its source
        let hidden: THREE.Object3D | null = null;
        if (this.grabState.source === 'tray-left') {
          hidden = this.leftTrayWeights[this.config.leftCount] ?? null;
        } else if (this.grabState.source === 'tray-right') {
          hidden = this.rightTrayWeights[this.config.rightCount] ?? null;
        } else if (this.grabState.source === 'stack-left') {
          hidden = this.leftHungWeights[this.config.leftCount - 1] ?? null;
        } else if (this.grabState.source === 'stack-right') {
          hidden = this.rightHungWeights[this.config.rightCount - 1] ?? null;
        }
        if (hidden) hidden.visible = false;
        this.grabState.hiddenMesh = hidden;

        const initPt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.weightDragPlane, initPt)) {
          this.lastDragWorldX = initPt.x;
        }
        this.dragWeightTilt = 0;
        this.dragWeightMesh.visible = true;
      }

      if (this.grabState.startedDragging) {
        this.updateGrabPosition(e.pointerType === 'touch');
      }
      return;
    }

    // Active clip slide
    if (this.draggingSide) {
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
        const dx = hitPt.x;
        const dy = hitPt.y - PIVOT_Y;
        const localX = dx * Math.cos(this.physics.theta) + dy * Math.sin(this.physics.theta);
        const signedCm = this.draggingSide === 'left' ? -localX / CM : localX / CM;
        const clamped = Math.max(MIN_DIST_CM, Math.min(MAX_DIST_CM, signedCm));
        const nearestPeg = Math.round(clamped / 2.5) * 2.5;
        const snapped =
          Math.abs(clamped - nearestPeg) < 0.35
            ? nearestPeg
            : Math.round(clamped * 2) / 2;

        this.callbacks.onDragDistance(this.draggingSide, snapped);
      }
      return;
    }

    // Hover cursor feedback
    const clipHits = this.raycaster.intersectObjects([this.leftClipHit, this.rightClipHit], false);
    if (clipHits.length > 0) {
      this.renderer.domElement.style.cursor = 'ew-resize';
      return;
    }

    const grabTargets: THREE.Object3D[] = [];
    if (this.config.leftCount > 0) grabTargets.push(this.leftStackHit);
    if (this.config.rightCount > 0) grabTargets.push(this.rightStackHit);
    if (this.config.leftCount < MAX_WEIGHTS_PER_SIDE) grabTargets.push(this.leftTrayHit);
    if (this.config.rightCount < MAX_WEIGHTS_PER_SIDE) grabTargets.push(this.rightTrayHit);

    const actionHits = this.raycaster.intersectObjects(grabTargets, false);
    this.renderer.domElement.style.cursor = actionHits.length > 0 ? 'grab' : 'default';
  };

  private handlePointerUp = (_e: PointerEvent): void => {
    if (this.grabState) {
      const state = this.grabState;
      this.grabState = null;
      this.cameraRig.setEnabled(true);
      this.dragWeightMesh.visible = false;
      this.dropTargetGroup.visible = false;
      this.renderer.domElement.style.cursor = 'default';

      if (!state.startedDragging) {
        // Short click fallback: tray adds +1, hanging stack removes -1
        if (state.source === 'tray-left') this.callbacks.onTrayClick('left', 1);
        else if (state.source === 'tray-right') this.callbacks.onTrayClick('right', 1);
        else if (state.source === 'stack-left') this.callbacks.onTrayClick('left', -1);
        else if (state.source === 'stack-right') this.callbacks.onTrayClick('right', -1);
      } else {
        this.callbacks.onWeightDrop({
          from: state.source,
          toSide: state.targetSide,
          toDistCm: state.targetSide ? state.targetDistCm : undefined,
        });
        if (state.targetSide) {
          this.nudgeBeam(state.targetSide === 'left' ? 0.14 : -0.14);
        }
        // Restore visual consistency in case config didn't change (e.g. cancelled drop)
        this.syncVisualsToConfig();
      }
      return;
    }

    if (this.draggingSide) {
      this.draggingSide = null;
      this.cameraRig.setEnabled(true);
      this.renderer.domElement.style.cursor = 'default';
    }
  };

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = (now - this.lastTime) / 1000;
    this.lastTime = now;

    stepLeverPhysics(this.physics, this.config, dt);

    this.beamGroup.rotation.z = this.physics.theta;
    this.leftHangGroup.rotation.z = -this.physics.theta + this.physics.leftSway;
    this.rightHangGroup.rotation.z = -this.physics.theta + this.physics.rightSway;

    this.cameraRig.update(dt);

    const telemetry = computeTelemetry(this.config, this.physics);
    this.updateVectors(telemetry);

    this.renderer.render(this.scene, this.camera);
    this.emitProjectedLabels();

    if (now - this.lastTelemetryEmit > 50) {
      this.lastTelemetryEmit = now;
      this.callbacks.onTelemetry(telemetry);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
