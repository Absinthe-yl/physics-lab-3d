import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  clampScreenDistanceM,
  solveOpticalDiffraction,
  wavelengthToRgb,
} from './physics';
import {
  createDiffractionScreenTextureBundle,
  createOpticalBenchNameplateTexture,
  createOpticalBenchScaleTexture,
  DiffractionScreenTextureBundle,
} from './textures';
import {
  APERTURE_RANGES,
  BENCH_LENGTH_M,
  DIFFRACTION_CAMERA_PRESETS,
  DiffractionCameraPresetId,
  OpticalDiffractionConfig,
  OpticalDiffractionTelemetry,
} from './types';

const TRACK_WORLD_LEN = 9.0; // 0.0 m -> -4.5, 1.5 m -> +4.5 (6.0 world units per meter)
const TRACK_START_X = -TRACK_WORLD_LEN / 2;
const TRACK_END_X = TRACK_WORLD_LEN / 2;
const UNITS_PER_METER = TRACK_WORLD_LEN / BENCH_LENGTH_M; // 6.0

const RAIL_TOP_Y = 0.68;
const OPTICAL_AXIS_Y = 1.85;
const LASER_EXIT_X = -4.12;
const SCREEN_FACE_X = 4.42;
const SCREEN_SIZE_W = 2.6;

export interface OpticalDiffractionLabels {
  laserLabel: ProjectedPoint;
  carriageLabel: ProjectedPoint;
  screenLabel: ProjectedPoint;
}

export interface OpticalDiffractionCallbacks {
  onTelemetry: (telemetry: OpticalDiffractionTelemetry) => void;
  onLabels: (labels: OpticalDiffractionLabels) => void;
  onConfigDrag: (patch: Partial<OpticalDiffractionConfig>) => void;
}

function screenDistanceToWorldX(L: number): number {
  return TRACK_END_X - L * UNITS_PER_METER;
}

export class OpticalDiffractionScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: OpticalDiffractionConfig;
  private callbacks: OpticalDiffractionCallbacks;

  // Real-time 2K diffraction screen texture
  private screenTextureBundle: DiffractionScreenTextureBundle;

  // Draggable aperture carriage
  private carriageGroup = new THREE.Group();
  private carriageHitbox!: THREE.Mesh;
  private brassAccentMat!: THREE.MeshStandardMaterial;
  private hoverHaloMat!: THREE.MeshBasicMaterial;

  // Mode-specific 3D aperture inserts inside carriage
  private slitGroup = new THREE.Group();
  private slitBladePos!: THREE.Mesh;
  private slitBladeNeg!: THREE.Mesh;
  private pinholeGroup = new THREE.Group();
  private pinholePlateMesh!: THREE.Mesh;
  private pinholeRimMesh!: THREE.Mesh;
  private discGroup = new THREE.Group();
  private opaqueDiscMesh!: THREE.Mesh;

  // Laser head & beams
  private raysGroup = new THREE.Group();
  private laserEmitterMat!: THREE.MeshStandardMaterial;
  private incidentBeamMesh!: THREE.Mesh;
  private incidentBeamMat!: THREE.MeshBasicMaterial;
  private diffractedConeMesh!: THREE.Mesh;
  private diffractedConeMat!: THREE.MeshBasicMaterial;
  private diffractedCoreMesh!: THREE.Mesh;
  private diffractedCoreMat!: THREE.MeshBasicMaterial;
  private pulseRings: THREE.Mesh[] = [];
  private pulseRingMat!: THREE.MeshBasicMaterial;

  // Pointer drag state (strict pointerDownOnCanvas guard)
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private tmpPlaneHit = new THREE.Vector3();
  private pointerDownOnCanvas = false;
  private isDraggingCarriage = false;
  private isHoveringCarriage = false;
  private dragStartPlaneX = 0;
  private dragStartCarriageX = 0;
  private activePointerId: number | null = null;

  // Animation loop
  private rafId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private resizeObserver: ResizeObserver;

  // Reusable projection anchors
  private tmpLaserAnchor = new THREE.Vector3(-4.45, OPTICAL_AXIS_Y + 0.58, 0);
  private tmpCarriageAnchor = new THREE.Vector3();
  private tmpScreenAnchor = new THREE.Vector3(SCREEN_FACE_X, OPTICAL_AXIS_Y + 1.56, 0);

  constructor(
    container: HTMLElement,
    initialConfig: OpticalDiffractionConfig,
    callbacks: OpticalDiffractionCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 32,
      shadowExtent: 12,
    });

    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    this.screenTextureBundle = createDiffractionScreenTextureBundle(this.config, maxAniso);

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      DIFFRACTION_CAMERA_PRESETS,
      'oblique',
      {
        minDistance: 3.2,
        maxDistance: 26,
        minPolarAngle: 0.14,
        maxPolarAngle: Math.PI * 0.485,
        minHorizontalHalfSpan: 5.4,
      }
    );

    this.buildApparatus(maxAniso);
    this.applyConfigToScene(true);

    this.bindPointerEvents();
    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.lastTs = performance.now();
    this.animate(this.lastTs);
  }

  private buildApparatus(maxAniso: number): void {
    const { scene } = this.stage;

    const anodizedDark = new THREE.MeshStandardMaterial({
      color: '#242b37',
      roughness: 0.38,
      metalness: 0.62,
    });
    const anodizedCharcoal = new THREE.MeshStandardMaterial({
      color: '#1b2029',
      roughness: 0.45,
      metalness: 0.5,
    });
    const brushedAluminum = new THREE.MeshStandardMaterial({
      color: '#cfd6e0',
      roughness: 0.3,
      metalness: 0.72,
    });
    const satinSteel = new THREE.MeshStandardMaterial({
      color: '#9aa5b4',
      roughness: 0.24,
      metalness: 0.82,
    });
    this.brassAccentMat = new THREE.MeshStandardMaterial({
      color: '#cfa34e',
      roughness: 0.28,
      metalness: 0.84,
      emissive: new THREE.Color('#000000'),
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#1d222b',
      roughness: 0.88,
      metalness: 0.05,
    });

    // 1. Precision Extruded Optical Bench (0.0 m to 1.5 m)
    const benchGroup = new THREE.Group();

    const railW = 10.1;
    const railH = 0.34;
    const railD = 0.86;
    const mainRail = new THREE.Mesh(
      new RoundedBoxGeometry(railW, railH, railD, 4, 0.045),
      brushedAluminum
    );
    mainRail.position.set(0, RAIL_TOP_Y - railH / 2, 0);
    mainRail.castShadow = true;
    mainRail.receiveShadow = true;
    benchGroup.add(mainRail);

    // Top dovetail guide groove along rail
    const railGroove = new THREE.Mesh(
      new THREE.BoxGeometry(railW - 0.16, 0.035, 0.24),
      anodizedCharcoal
    );
    railGroove.position.set(0, RAIL_TOP_Y - 0.005, 0);
    benchGroup.add(railGroove);

    // End caps
    const endCapGeo = new RoundedBoxGeometry(0.14, railH + 0.04, railD + 0.04, 3, 0.03);
    [-railW / 2 - 0.04, railW / 2 + 0.04].forEach((ex) => {
      const cap = new THREE.Mesh(endCapGeo, anodizedDark);
      cap.position.set(ex, RAIL_TOP_Y - railH / 2, 0);
      cap.castShadow = true;
      benchGroup.add(cap);
    });

    // Three machined bridge pedestals & rubber feet supporting the optical bench
    const pedestalXs = [-4.45, 0, 4.45];
    pedestalXs.forEach((px, idx) => {
      const pedW = idx === 1 ? 2.58 : 0.72;
      const ped = new THREE.Mesh(
        new RoundedBoxGeometry(pedW, 0.28, 1.06, 3, 0.04),
        anodizedDark
      );
      ped.position.set(px, 0.2, 0);
      ped.castShadow = true;
      ped.receiveShadow = true;
      benchGroup.add(ped);

      const footGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.07, 20);
      const zOffs = [-0.42, 0.42];
      const xOffs = idx === 1 ? [-1.05, 1.05] : [0];
      xOffs.forEach((dx) => {
        zOffs.forEach((dz) => {
          const foot = new THREE.Mesh(footGeo, rubberMat);
          foot.position.set(px + dx, 0.035, dz);
          foot.castShadow = true;
          benchGroup.add(foot);
        });
      });
    });

    // 4K 0 - 1.5 m precision rail scale inlaid on front face (strict 1:1 aspect ratio)
    // Usable tick region is 95% of strip width -> 9.0 / 0.95 = 9.4737 world units
    const scaleW = TRACK_WORLD_LEN / 0.95;
    const scaleH = 0.24;
    const scaleTex = createOpticalBenchScaleTexture(scaleW, scaleH, maxAniso);
    const scaleStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(scaleW, scaleH),
      new THREE.MeshStandardMaterial({
        map: scaleTex,
        roughness: 0.36,
        metalness: 0.18,
      })
    );
    scaleStrip.position.set(0, RAIL_TOP_Y - railH / 2, railD / 2 + 0.006);
    benchGroup.add(scaleStrip);

    // Dedicated 1:1 aspect ratio front nameplate plaque on center pedestal (ONLY apparatus title)
    const plaqueW = 2.28;
    const plaqueH = 0.24;
    const plaqueTex = createOpticalBenchNameplateTexture(plaqueW, plaqueH, maxAniso);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.38,
        metalness: 0.22,
      })
    );
    plaque.position.set(0, 0.2, 0.536);
    benchGroup.add(plaque);

    scene.add(benchGroup);

    // 2. Left Monochromatic Laser Head (at x = 0.0 m -> -4.5)
    const laserGroup = new THREE.Group();
    const laserSaddle = new THREE.Mesh(
      new RoundedBoxGeometry(0.68, 0.22, 1.02, 3, 0.035),
      anodizedDark
    );
    laserSaddle.position.set(TRACK_START_X, RAIL_TOP_Y + 0.08, 0);
    laserSaddle.castShadow = true;
    laserGroup.add(laserSaddle);

    const laserPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.11, OPTICAL_AXIS_Y - RAIL_TOP_Y - 0.14, 24),
      satinSteel
    );
    laserPost.position.set(TRACK_START_X, (RAIL_TOP_Y + OPTICAL_AXIS_Y) / 2, 0);
    laserPost.castShadow = true;
    laserGroup.add(laserPost);

    // Cylindrical He-Ne laser body
    const laserBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.23, 0.78, 32),
      anodizedDark
    );
    laserBody.rotation.z = Math.PI / 2;
    laserBody.position.set(TRACK_START_X - 0.04, OPTICAL_AXIS_Y, 0);
    laserBody.castShadow = true;
    laserGroup.add(laserBody);

    // Brushed steel cooling fins on laser housing
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.255, 0.255, 0.03, 32),
        satinSteel
      );
      fin.rotation.z = Math.PI / 2;
      fin.position.set(TRACK_START_X - 0.24 + i * 0.11, OPTICAL_AXIS_Y, 0);
      laserGroup.add(fin);
    }

    // Brass collimator nozzle & glowing spectral output lens
    const laserNozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.15, 0.16, 28),
      this.brassAccentMat
    );
    laserNozzle.rotation.z = Math.PI / 2;
    laserNozzle.position.set(LASER_EXIT_X - 0.06, OPTICAL_AXIS_Y, 0);
    laserGroup.add(laserNozzle);

    this.laserEmitterMat = new THREE.MeshStandardMaterial({
      color: '#ff2400',
      emissive: new THREE.Color('#ff2400'),
      emissiveIntensity: 2.0,
      roughness: 0.12,
      metalness: 0.05,
    });
    const laserLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.04, 24),
      this.laserEmitterMat
    );
    laserLens.rotation.z = Math.PI / 2;
    laserLens.position.set(LASER_EXIT_X + 0.01, OPTICAL_AXIS_Y, 0);
    laserGroup.add(laserLens);

    scene.add(laserGroup);

    // 3. Middle Directly 3D-Draggable Aperture Carriage
    const saddle = new THREE.Mesh(
      new RoundedBoxGeometry(0.56, 0.22, 1.04, 3, 0.035),
      anodizedDark
    );
    saddle.position.set(0, RAIL_TOP_Y + 0.08, 0);
    saddle.castShadow = true;
    this.carriageGroup.add(saddle);

    // Brass index pointer pointing down at the 4K bench ruler scale
    const indexPointer = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.14, 4),
      this.brassAccentMat
    );
    indexPointer.rotation.x = Math.PI;
    indexPointer.position.set(0, RAIL_TOP_Y - 0.02, 0.51);
    this.carriageGroup.add(indexPointer);

    // Knurled brass lock thumbscrew on front of saddle
    const lockKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.105, 0.16, 24),
      this.brassAccentMat
    );
    lockKnob.rotation.x = Math.PI / 2;
    lockKnob.position.set(0, RAIL_TOP_Y + 0.08, 0.58);
    lockKnob.castShadow = true;
    this.carriageGroup.add(lockKnob);

    // Vertical stainless column
    const postH = OPTICAL_AXIS_Y - RAIL_TOP_Y - 0.56;
    const carriagePost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.09, postH, 24),
      satinSteel
    );
    carriagePost.position.set(0, RAIL_TOP_Y + 0.16 + postH / 2, 0);
    carriagePost.castShadow = true;
    this.carriageGroup.add(carriagePost);

    // Circular anodized aperture carrier ring (facing X axis)
    const carrierRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.6, 0.075, 18, 56),
      anodizedDark
    );
    carrierRing.rotation.y = Math.PI / 2;
    carrierRing.position.set(0, OPTICAL_AXIS_Y, 0);
    carrierRing.castShadow = true;
    this.carriageGroup.add(carrierRing);

    const carrierBrassRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.6, 0.028, 12, 56),
      this.brassAccentMat
    );
    carrierBrassRim.rotation.y = Math.PI / 2;
    carrierBrassRim.position.set(0.06, OPTICAL_AXIS_Y, 0);
    this.carriageGroup.add(carrierBrassRim);

    // Subtle blue hover/drag feedback halo around aperture holder
    this.hoverHaloMat = new THREE.MeshBasicMaterial({
      color: '#3b82f6',
      transparent: true,
      opacity: 0,
    });
    const hoverHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.7, 0.024, 12, 64),
      this.hoverHaloMat
    );
    hoverHalo.rotation.y = Math.PI / 2;
    hoverHalo.position.set(0, OPTICAL_AXIS_Y, 0);
    this.carriageGroup.add(hoverHalo);

    // Mode 1: Single-slit precision knife-edge blades
    const bladeMat = new THREE.MeshStandardMaterial({
      color: '#181e28',
      roughness: 0.34,
      metalness: 0.72,
    });
    const bladeGeo = new THREE.BoxGeometry(0.036, 1.08, 0.48);
    this.slitBladePos = new THREE.Mesh(bladeGeo, bladeMat);
    this.slitBladePos.position.set(0, OPTICAL_AXIS_Y, 0.28);
    this.slitBladeNeg = new THREE.Mesh(bladeGeo, bladeMat);
    this.slitBladeNeg.position.set(0, OPTICAL_AXIS_Y, -0.28);
    // Clip ring mask around blades so they stay cleanly inside the circular mount
    this.slitGroup.add(this.slitBladePos, this.slitBladeNeg);
    this.carriageGroup.add(this.slitGroup);

    // Mode 2: Circular pinhole plate
    const pinholeMat = new THREE.MeshStandardMaterial({
      color: '#171c26',
      roughness: 0.42,
      metalness: 0.65,
      side: THREE.DoubleSide,
    });
    this.pinholePlateMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.075, 0.56, 48),
      pinholeMat
    );
    this.pinholePlateMesh.rotation.y = Math.PI / 2;
    this.pinholePlateMesh.position.set(0, OPTICAL_AXIS_Y, 0);

    this.pinholeRimMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.012, 10, 36),
      this.brassAccentMat
    );
    this.pinholeRimMesh.rotation.y = Math.PI / 2;
    this.pinholeRimMesh.position.set(0, OPTICAL_AXIS_Y, 0);

    this.pinholeGroup.add(this.pinholePlateMesh, this.pinholeRimMesh);
    this.carriageGroup.add(this.pinholeGroup);

    // Mode 3: Opaque circular disc suspended on clear optical glass plate (Poisson spot)
    const carrierGlass = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 48),
      new THREE.MeshPhysicalMaterial({
        color: '#e0f2fe',
        roughness: 0.06,
        metalness: 0.05,
        transparent: true,
        opacity: 0.24,
        clearcoat: 1.0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    carrierGlass.rotation.y = Math.PI / 2;
    carrierGlass.position.set(0, OPTICAL_AXIS_Y, 0);

    this.opaqueDiscMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.042, 36),
      new THREE.MeshStandardMaterial({
        color: '#0f131b',
        roughness: 0.55,
        metalness: 0.35,
      })
    );
    this.opaqueDiscMesh.rotation.z = Math.PI / 2;
    this.opaqueDiscMesh.position.set(0, OPTICAL_AXIS_Y, 0);

    this.discGroup.add(carrierGlass, this.opaqueDiscMesh);
    this.carriageGroup.add(this.discGroup);

    // Invisible generous drag hitbox spanning carriage saddle + aperture frame
    this.carriageHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 2.1, 1.48),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.carriageHitbox.position.set(0, 1.56, 0);
    this.carriageGroup.add(this.carriageHitbox);

    scene.add(this.carriageGroup);

    // 4. Right Dark Matte Viewing Screen (at x = 1.5 m -> +4.5)
    const screenGroup = new THREE.Group();
    const screenSaddle = new THREE.Mesh(
      new RoundedBoxGeometry(0.64, 0.22, 1.06, 3, 0.035),
      anodizedDark
    );
    screenSaddle.position.set(TRACK_END_X, RAIL_TOP_Y + 0.08, 0);
    screenSaddle.castShadow = true;
    screenGroup.add(screenSaddle);

    const screenPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.12, 0.62, 24),
      satinSteel
    );
    screenPost.position.set(TRACK_END_X, RAIL_TOP_Y + 0.36, 0);
    screenPost.castShadow = true;
    screenGroup.add(screenPost);

    // Heavy anodized screen housing frame
    const screenHousing = new THREE.Mesh(
      new RoundedBoxGeometry(0.16, SCREEN_SIZE_W + 0.22, SCREEN_SIZE_W + 0.22, 4, 0.04),
      anodizedDark
    );
    screenHousing.position.set(TRACK_END_X + 0.02, OPTICAL_AXIS_Y, 0);
    screenHousing.castShadow = true;
    screenHousing.receiveShadow = true;
    screenGroup.add(screenHousing);

    // Real-time 2K square diffraction pattern surface facing -X (toward laser & aperture)
    const screenFace = new THREE.Mesh(
      new THREE.PlaneGeometry(SCREEN_SIZE_W, SCREEN_SIZE_W),
      new THREE.MeshBasicMaterial({
        map: this.screenTextureBundle.texture,
        toneMapped: false,
      })
    );
    screenFace.rotation.y = -Math.PI / 2;
    screenFace.position.set(SCREEN_FACE_X, OPTICAL_AXIS_Y, 0);
    screenGroup.add(screenFace);

    scene.add(screenGroup);

    // 5. Monochromatic Laser Beam & Diffracted Light Cone
    this.incidentBeamMat = new THREE.MeshBasicMaterial({
      color: '#ff2400',
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.incidentBeamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 1, 24, 1, true),
      this.incidentBeamMat
    );
    this.incidentBeamMesh.rotation.z = Math.PI / 2;
    this.incidentBeamMesh.position.y = OPTICAL_AXIS_Y;
    this.raysGroup.add(this.incidentBeamMesh);

    this.diffractedConeMat = new THREE.MeshBasicMaterial({
      color: '#ff2400',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    // Unit-length cone oriented along +X (top radius at -X aperture, bottom radius at +X screen)
    const coneGeo = new THREE.CylinderGeometry(0.06, 0.5, 1, 40, 1, true);
    coneGeo.rotateZ(Math.PI / 2);
    this.diffractedConeMesh = new THREE.Mesh(coneGeo, this.diffractedConeMat);
    this.diffractedConeMesh.position.y = OPTICAL_AXIS_Y;
    this.raysGroup.add(this.diffractedConeMesh);

    // Inner brighter central diffraction beam core
    this.diffractedCoreMat = new THREE.MeshBasicMaterial({
      color: '#ff4824',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coreGeo = new THREE.CylinderGeometry(0.035, 0.2, 1, 32, 1, true);
    coreGeo.rotateZ(Math.PI / 2);
    this.diffractedCoreMesh = new THREE.Mesh(coreGeo, this.diffractedCoreMat);
    this.diffractedCoreMesh.position.y = OPTICAL_AXIS_Y;
    this.raysGroup.add(this.diffractedCoreMesh);

    // Subtle animated wavefront rings traveling from laser to aperture
    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: '#ff6644',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.075, 0.008, 10, 32),
        this.pulseRingMat
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.y = OPTICAL_AXIS_Y;
      this.raysGroup.add(ring);
      this.pulseRings.push(ring);
    }

    scene.add(this.raysGroup);
  }

  public updateConfig(next: OpticalDiffractionConfig): void {
    this.config = { ...next };
    this.applyConfigToScene(true);
  }

  private applyConfigToScene(emitTelemetry: boolean): void {
    const telemetry = solveOpticalDiffraction(this.config);

    // 1. Update 2K procedural diffraction texture on viewing screen
    this.screenTextureBundle.update(this.config);

    // 2. Position aperture carriage along 0 - 1.5 m optical rail
    const carriageX = screenDistanceToWorldX(this.config.screenDistanceM);
    this.carriageGroup.position.x = carriageX;

    // 3. Switch & scale 3D aperture insert inside carriage
    this.slitGroup.visible = this.config.mode === 'slit';
    this.pinholeGroup.visible = this.config.mode === 'pinhole';
    this.discGroup.visible = this.config.mode === 'disc';

    const range = APERTURE_RANGES[this.config.mode];
    const normD =
      (this.config.apertureMm - range.minMm) / Math.max(1e-4, range.maxMm - range.minMm);

    if (this.config.mode === 'slit') {
      // Visual slit half-gap scales smoothly from 0.018 to 0.072 world units
      const halfGap = 0.018 + normD * 0.054;
      this.slitBladePos.position.z = 0.24 + halfGap;
      this.slitBladeNeg.position.z = -0.24 - halfGap;
    } else if (this.config.mode === 'pinhole') {
      const visualHoleR = 0.042 + normD * 0.09;
      const oldGeo = this.pinholePlateMesh.geometry;
      this.pinholePlateMesh.geometry = new THREE.RingGeometry(visualHoleR, 0.56, 48);
      oldGeo.dispose();
      const oldRim = this.pinholeRimMesh.geometry;
      this.pinholeRimMesh.geometry = new THREE.TorusGeometry(visualHoleR, 0.012, 10, 36);
      oldRim.dispose();
    } else {
      const scaleDisc = 0.65 + normD * 1.15;
      this.opaqueDiscMesh.scale.set(scaleDisc, 1, scaleDisc);
    }

    // 4. Update incident beam & diffracted fan/cone geometry & spectral color
    this.raysGroup.visible = this.config.showRays;

    const incidentLen = Math.max(0.08, carriageX - LASER_EXIT_X);
    this.incidentBeamMesh.scale.set(1, incidentLen, 1);
    this.incidentBeamMesh.position.x = LASER_EXIT_X + incidentLen / 2;

    const diffLen = Math.max(0.2, SCREEN_FACE_X - carriageX);
    this.diffractedConeMesh.position.x = carriageX + diffLen / 2;
    this.diffractedCoreMesh.position.x = carriageX + diffLen / 2;

    if (this.config.mode === 'slit') {
      // Horizontal fan spreads along Z proportionally to centralFringeWidthMm
      const halfSpreadZ = Math.min(
        1.22,
        Math.max(0.32, (telemetry.centralFringeWidthMm / telemetry.screenHalfSpanMm) * 1.55)
      );
      this.diffractedConeMesh.scale.set(diffLen, 0.62, halfSpreadZ * 2.0);
      this.diffractedCoreMesh.scale.set(diffLen, 0.42, halfSpreadZ * 1.15);
    } else if (this.config.mode === 'pinhole') {
      const spreadR = Math.min(
        1.15,
        Math.max(0.34, (telemetry.airyRadiusMm / telemetry.screenHalfSpanMm) * 2.6)
      );
      this.diffractedConeMesh.scale.set(diffLen, spreadR * 2.0, spreadR * 2.0);
      this.diffractedCoreMesh.scale.set(diffLen, spreadR * 1.05, spreadR * 1.05);
    } else {
      const spreadR = Math.min(
        1.18,
        Math.max(0.48, (telemetry.discShadowRadiusMm / telemetry.screenHalfSpanMm) * 2.2)
      );
      this.diffractedConeMesh.scale.set(diffLen, spreadR * 2.1, spreadR * 2.1);
      // Slim central bright Poisson spot ray right down the optical axis!
      this.diffractedCoreMesh.scale.set(diffLen, 0.24, 0.24);
    }

    const [r, g, b] = wavelengthToRgb(this.config.wavelengthNm);
    const beamColor = new THREE.Color(r, g, b);
    this.laserEmitterMat.color.copy(beamColor);
    this.laserEmitterMat.emissive.copy(beamColor);
    this.incidentBeamMat.color.copy(beamColor);
    this.diffractedConeMat.color.copy(beamColor);
    this.diffractedCoreMat.color.copy(beamColor);
    this.pulseRingMat.color.copy(beamColor);

    if (emitTelemetry) {
      this.callbacks.onTelemetry(telemetry);
    }
  }

  public setCameraPreset(presetId: DiffractionCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTestCarriage(e: PointerEvent): boolean {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.carriageHitbox, false);
    return hits.length > 0;
  }

  private intersectDragPlaneX(e: PointerEvent): number | null {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hit = this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpPlaneHit);
    return hit ? hit.x : null;
  }

  private setHoverVisual(active: boolean): void {
    this.isHoveringCarriage = active;
    this.hoverHaloMat.opacity = this.isDraggingCarriage ? 0.85 : active ? 0.48 : 0;
    this.brassAccentMat.emissive.set(
      this.isDraggingCarriage ? '#3b2806' : active ? '#1e1403' : '#000000'
    );
    this.stage.renderer.domElement.style.cursor = this.isDraggingCarriage
      ? 'ew-resize'
      : active
        ? 'grab'
        : 'default';
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;

    if (this.hitTestCarriage(e)) {
      const planeX = this.intersectDragPlaneX(e);
      if (planeX === null) return;

      this.isDraggingCarriage = true;
      this.activePointerId = e.pointerId;
      this.dragStartPlaneX = planeX;
      this.dragStartCarriageX = this.carriageGroup.position.x;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
      this.setHoverVisual(true);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isDraggingCarriage && e.pointerId === this.activePointerId) {
      const planeX = this.intersectDragPlaneX(e);
      if (planeX === null) return;

      const nextWorldX = this.dragStartCarriageX + (planeX - this.dragStartPlaneX);
      const nextL = clampScreenDistanceM((TRACK_END_X - nextWorldX) / UNITS_PER_METER);

      if (Math.abs(nextL - this.config.screenDistanceM) > 1e-4) {
        this.config.screenDistanceM = nextL;
        this.applyConfigToScene(true);
        this.callbacks.onConfigDrag({ screenDistanceM: nextL });
      }
      return;
    }

    if (!this.pointerDownOnCanvas) {
      const hit = this.hitTestCarriage(e);
      if (hit !== this.isHoveringCarriage) {
        this.setHoverVisual(hit);
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (this.isDraggingCarriage && e.pointerId === this.activePointerId) {
      this.isDraggingCarriage = false;
      this.activePointerId = null;
      this.cameraRig.setEnabled(true);
      try {
        this.stage.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture already released
      }
      this.setHoverVisual(this.hitTestCarriage(e));
    }
  };

  private bindPointerEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  private unbindPointerEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }

  private animate = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.elapsed += dt;

    // Animate subtle laser wavefront rings drifting from laser nozzle to aperture carriage
    if (this.config.showRays) {
      const carriageX = this.carriageGroup.position.x;
      const span = Math.max(0.08, carriageX - LASER_EXIT_X);
      for (let i = 0; i < this.pulseRings.length; i++) {
        const phase = (this.elapsed * 0.72 + i / this.pulseRings.length) % 1;
        const ring = this.pulseRings[i];
        ring.position.x = LASER_EXIT_X + phase * span;
        ring.visible = span > 0.25;
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    // Project 3D anchors to screen coordinates for imperative DOM pills
    this.tmpCarriageAnchor.set(this.carriageGroup.position.x, OPTICAL_AXIS_Y + 0.86, 0);

    this.callbacks.onLabels({
      laserLabel: projectWorldToScreen(this.tmpLaserAnchor, this.stage.camera, this.container),
      carriageLabel: projectWorldToScreen(
        this.tmpCarriageAnchor,
        this.stage.camera,
        this.container
      ),
      screenLabel: projectWorldToScreen(this.tmpScreenAnchor, this.stage.camera, this.container),
    });
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.unbindPointerEvents();
    this.cameraRig.dispose();
    this.screenTextureBundle.dispose();
    this.stage.dispose();
  }
}
