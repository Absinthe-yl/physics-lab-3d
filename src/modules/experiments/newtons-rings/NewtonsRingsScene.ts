import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  clampAirGapNm,
  solveNewtonsRings,
  wavelengthToRgb,
} from './physics';
import {
  createInterferenceTextureBundle,
  createInterferometerNameplateTexture,
  InterferenceTextureBundle,
} from './textures';
import {
  AIR_GAP_MAX_NM,
  CURVATURE_MIN_M,
  NEWTONS_RINGS_CAMERA_PRESETS,
  NewtonsRingsCameraPresetId,
  NewtonsRingsConfig,
  NewtonsRingsTelemetry,
  OPTICAL_APERTURE_RADIUS_MM,
} from './types';

const CONTACT_PLANE_Y = 0.764;
const LENS_RADIUS_WORLD = 1.78;
const MAX_VISUAL_LIFT = 0.48;
const BEAM_SPLITTER_Y = 3.55;

export interface NewtonsRingsLabels {
  lensLabel: ProjectedPoint;
  splitterLabel: ProjectedPoint;
  lampLabel: ProjectedPoint;
  ringLabel: ProjectedPoint;
}

export interface NewtonsRingsCallbacks {
  onTelemetry: (telemetry: NewtonsRingsTelemetry) => void;
  onLabels: (labels: NewtonsRingsLabels) => void;
  onConfigDrag: (patch: Partial<NewtonsRingsConfig>) => void;
}

function buildPlanoConvexGeometry(curvatureRadiusM: number): THREE.LatheGeometry {
  // Exaggerated gentle sag so students can visually see curvature R changing in side view
  const sag = 0.14 + 0.26 * (CURVATURE_MIN_M / curvatureRadiusM);
  const edgeThickness = 0.18;
  const pts: THREE.Vector2[] = [];
  const radialSegs = 36;

  // Convex bottom profile from center (r=0, y=0) to outer rim (r=R, y=sag)
  for (let i = 0; i <= radialSegs; i++) {
    const t = i / radialSegs;
    const r = t * LENS_RADIUS_WORLD;
    const y = sag * t * t;
    pts.push(new THREE.Vector2(r, y));
  }
  // Cylindrical outer edge up to flat top
  pts.push(new THREE.Vector2(LENS_RADIUS_WORLD, sag + edgeThickness));
  // Slight top chamfer
  pts.push(new THREE.Vector2(LENS_RADIUS_WORLD - 0.04, sag + edgeThickness + 0.025));
  // Flat top back to axis
  pts.push(new THREE.Vector2(0, sag + edgeThickness + 0.025));

  return new THREE.LatheGeometry(pts, 72);
}

export class NewtonsRingsScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: NewtonsRingsConfig;
  private callbacks: NewtonsRingsCallbacks;

  // Real-time 2K interference ring texture
  private ringTextureBundle: InterferenceTextureBundle;
  private ringDiscMat!: THREE.MeshBasicMaterial;

  // Draggable upper plano-convex lens assembly
  private upperLensAssembly = new THREE.Group();
  private lensMesh!: THREE.Mesh;
  private brassBezelMat!: THREE.MeshStandardMaterial;
  private hoverHaloMat!: THREE.MeshBasicMaterial;
  private lensHitbox!: THREE.Mesh;
  private screwShafts: THREE.Mesh[] = [];
  private builtCurvatureM: number;

  // Light source & 45° beam-splitter rays
  private raysGroup = new THREE.Group();
  private lampEmitterMat!: THREE.MeshStandardMaterial;
  private beamCoreMat!: THREE.MeshBasicMaterial;
  private beamConeMat!: THREE.MeshBasicMaterial;
  private reflectedBeamMat!: THREE.MeshBasicMaterial;
  private pulseRings: THREE.Mesh[] = [];
  private pulseRingMat!: THREE.MeshBasicMaterial;

  // Liquid medium subtle tint film (visible when n > 1.01, e.g. water)
  private liquidFilmMat!: THREE.MeshPhysicalMaterial;
  private liquidFilmMesh!: THREE.Mesh;

  // Pointer drag state (strict pointerDownOnCanvas guard)
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownOnCanvas = false;
  private isDraggingLens = false;
  private isHoveringLens = false;
  private dragStartClientY = 0;
  private dragStartAirGapNm = 0;
  private activePointerId: number | null = null;

  // Animation loop
  private rafId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private resizeObserver: ResizeObserver;

  // Reusable projection vectors
  private tmpLensAnchor = new THREE.Vector3();
  private tmpSplitterAnchor = new THREE.Vector3(0.75, BEAM_SPLITTER_Y + 0.22, 0);
  private tmpLampAnchor = new THREE.Vector3(-2.05, BEAM_SPLITTER_Y + 0.56, 0);
  private tmpRingAnchor = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialConfig: NewtonsRingsConfig,
    callbacks: NewtonsRingsCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.builtCurvatureM = initialConfig.curvatureRadiusM;
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 9,
    });

    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    this.ringTextureBundle = createInterferenceTextureBundle(this.config, maxAniso);

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      NEWTONS_RINGS_CAMERA_PRESETS,
      'oblique',
      {
        minDistance: 3.6,
        maxDistance: 24,
        minPolarAngle: 0.04,
        maxPolarAngle: Math.PI * 0.485,
        minHorizontalHalfSpan: 3.4,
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
      color: '#252c38',
      roughness: 0.38,
      metalness: 0.62,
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
    this.brassBezelMat = new THREE.MeshStandardMaterial({
      color: '#cfa34e',
      roughness: 0.28,
      metalness: 0.84,
      emissive: new THREE.Color('#000000'),
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#1f242d',
      roughness: 0.88,
      metalness: 0.05,
    });

    // 1. Precision machined optical stage base
    const baseGroup = new THREE.Group();
    const baseW = 5.4;
    const baseH = 0.36;
    const baseD = 4.7;
    const baseBlock = new THREE.Mesh(
      new RoundedBoxGeometry(baseW, baseH, baseD, 4, 0.055),
      brushedAluminum
    );
    baseBlock.position.set(-0.25, 0.06 + baseH / 2, 0);
    baseBlock.castShadow = true;
    baseBlock.receiveShadow = true;
    baseGroup.add(baseBlock);

    // 4 rubber feet
    const footGeo = new THREE.CylinderGeometry(0.24, 0.26, 0.07, 24);
    const footOffsets: [number, number][] = [
      [-2.45, -1.9],
      [1.95, -1.9],
      [-2.45, 1.9],
      [1.95, 1.9],
    ];
    footOffsets.forEach(([fx, fz]) => {
      const foot = new THREE.Mesh(footGeo, rubberMat);
      foot.position.set(fx, 0.035, fz);
      foot.castShadow = true;
      baseGroup.add(foot);
    });

    // Dedicated 1:1 aspect ratio front nameplate plaque (ONLY apparatus title)
    const plaqueW = 2.04;
    const plaqueH = 0.27;
    const plaqueTex = createInterferometerNameplateTexture(plaqueW, plaqueH, maxAniso);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.38,
        metalness: 0.25,
      })
    );
    plaque.position.set(0, 0.24, baseD / 2 + 0.006);
    baseGroup.add(plaque);
    scene.add(baseGroup);

    // 2. Lower circular optical stage mount & black optical absorber pad
    const lowerRing = new THREE.Mesh(
      new THREE.CylinderGeometry(2.14, 2.24, 0.16, 64),
      anodizedDark
    );
    lowerRing.position.set(0, 0.42 + 0.08, 0);
    lowerRing.castShadow = true;
    lowerRing.receiveShadow = true;
    scene.add(lowerRing);

    const absorberPad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.88, 1.88, 0.05, 64),
      new THREE.MeshStandardMaterial({
        color: '#0b0f17',
        roughness: 0.95,
        metalness: 0.02,
      })
    );
    absorberPad.position.set(0, 0.54, 0);
    scene.add(absorberPad);

    // 3. Lower flat optical glass plate
    const lowerGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#e6f4ff',
      roughness: 0.07,
      metalness: 0.04,
      transparent: true,
      opacity: 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      depthWrite: false,
    });
    const lowerFlatPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(1.86, 1.86, 0.21, 64),
      lowerGlassMat
    );
    lowerFlatPlate.position.set(0, 0.55 + 0.105, 0);
    scene.add(lowerFlatPlate);

    // Subtle polished glass rim highlight on lower plate
    const lowerPlateRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.86, 0.014, 14, 72),
      new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        roughness: 0.15,
        metalness: 0.2,
        transparent: true,
        opacity: 0.55,
      })
    );
    lowerPlateRim.rotation.x = Math.PI / 2;
    lowerPlateRim.position.y = 0.76;
    scene.add(lowerPlateRim);

    // 4. Real-time 2K Procedural Interference Ring Plane (exact 1:1 square UV on circle)
    this.ringDiscMat = new THREE.MeshBasicMaterial({
      map: this.ringTextureBundle.texture,
      toneMapped: false,
    });
    const ringDisc = new THREE.Mesh(
      new THREE.CircleGeometry(LENS_RADIUS_WORLD, 128),
      this.ringDiscMat
    );
    ringDisc.rotation.x = -Math.PI / 2;
    ringDisc.position.set(0, CONTACT_PLANE_Y, 0);
    scene.add(ringDisc);

    // Optional thin water meniscus film when medium refractive index n > 1.01
    this.liquidFilmMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.05,
      metalness: 0.0,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    this.liquidFilmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.82, 1.84, 0.04, 64),
      this.liquidFilmMat
    );
    this.liquidFilmMesh.position.set(0, CONTACT_PLANE_Y + 0.02, 0);
    this.liquidFilmMesh.visible = false;
    scene.add(this.liquidFilmMesh);

    // 5. Draggable Upper Plano-Convex Lens + Brass Compression Ring + 3 Thumbscrews
    const upperGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#f0f9ff',
      roughness: 0.05,
      metalness: 0.02,
      transparent: true,
      opacity: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.lensMesh = new THREE.Mesh(
      buildPlanoConvexGeometry(this.config.curvatureRadiusM),
      upperGlassMat
    );
    this.upperLensAssembly.add(this.lensMesh);

    // Machined brass compression bezel ring
    const bezelOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(2.04, 2.08, 0.22, 64, 1, true),
      this.brassBezelMat
    );
    bezelOuter.position.y = 0.34;
    bezelOuter.castShadow = true;
    this.upperLensAssembly.add(bezelOuter);

    const bezelTopLip = new THREE.Mesh(
      new THREE.RingGeometry(1.77, 2.04, 64),
      this.brassBezelMat
    );
    bezelTopLip.rotation.x = -Math.PI / 2;
    bezelTopLip.position.y = 0.45;
    this.upperLensAssembly.add(bezelTopLip);

    const bezelBottomLip = new THREE.Mesh(
      new THREE.RingGeometry(1.78, 2.08, 64),
      this.brassBezelMat
    );
    bezelBottomLip.rotation.x = Math.PI / 2;
    bezelBottomLip.position.y = 0.23;
    this.upperLensAssembly.add(bezelBottomLip);

    const bezelInnerWall = new THREE.Mesh(
      new THREE.CylinderGeometry(1.78, 1.78, 0.22, 64, 1, true),
      anodizedDark
    );
    bezelInnerWall.position.y = 0.34;
    this.upperLensAssembly.add(bezelInnerWall);

    // Subtle interactive hover ring around brass bezel
    this.hoverHaloMat = new THREE.MeshBasicMaterial({
      color: '#3b82f6',
      transparent: true,
      opacity: 0,
    });
    const hoverHalo = new THREE.Mesh(
      new THREE.TorusGeometry(2.08, 0.022, 12, 72),
      this.hoverHaloMat
    );
    hoverHalo.rotation.x = Math.PI / 2;
    hoverHalo.position.y = 0.455;
    this.upperLensAssembly.add(hoverHalo);

    // 3 brass compression lugs + knurled thumbscrews (at 30°, 150°, 270° so front +Z is clear)
    const screwAnglesDeg = [30, 150, 270];
    const lugGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.16, 20);
    const knobGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.18, 24);
    const shaftGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 16);

    screwAnglesDeg.forEach((deg) => {
      const rad = THREE.MathUtils.degToRad(deg);
      const rLug = 2.02;
      const lx = Math.cos(rad) * rLug;
      const lz = -Math.sin(rad) * rLug;

      // Upper lug & knurled thumbscrew on lens bezel
      const lug = new THREE.Mesh(lugGeo, this.brassBezelMat);
      lug.position.set(lx, 0.34, lz);
      lug.castShadow = true;
      this.upperLensAssembly.add(lug);

      const knob = new THREE.Mesh(knobGeo, this.brassBezelMat);
      knob.position.set(lx, 0.56, lz);
      knob.castShadow = true;
      this.upperLensAssembly.add(knob);

      // Fixed lower threaded post + variable-length vertical screw shaft
      const postCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.15, 0.18, 20),
        anodizedDark
      );
      postCollar.position.set(lx, 0.58, lz);
      scene.add(postCollar);

      const shaft = new THREE.Mesh(shaftGeo, satinSteel);
      shaft.position.set(lx, 0.85, lz);
      scene.add(shaft);
      this.screwShafts.push(shaft);
    });

    // Invisible generous drag hitbox for upper lens assembly
    this.lensHitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(2.16, 2.16, 0.62, 32),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.lensHitbox.position.y = 0.35;
    this.upperLensAssembly.add(this.lensHitbox);

    this.upperLensAssembly.position.y = CONTACT_PLANE_Y + 0.004;
    scene.add(this.upperLensAssembly);

    // 6. Overhead 45° Beam-Splitter & Monochromatic Light Source Arm
    const opticalPostGroup = new THREE.Group();
    const postX = -2.42;

    // Post base flange
    const postFlange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.38, 0.14, 32),
      anodizedDark
    );
    postFlange.position.set(postX, 0.42 + 0.07, 0);
    postFlange.castShadow = true;
    opticalPostGroup.add(postFlange);

    // Main brushed stainless optical column
    const postHeight = 4.18;
    const postRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125, 0.125, postHeight, 28),
      satinSteel
    );
    postRod.position.set(postX, 0.49 + postHeight / 2, 0);
    postRod.castShadow = true;
    opticalPostGroup.add(postRod);

    // Horizontal monochromatic collimator lamp housing
    const lampClamp = new THREE.Mesh(
      new RoundedBoxGeometry(0.36, 0.46, 0.44, 3, 0.04),
      anodizedDark
    );
    lampClamp.position.set(postX, BEAM_SPLITTER_Y, 0);
    opticalPostGroup.add(lampClamp);

    const lampBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.27, 0.82, 32),
      anodizedDark
    );
    lampBody.rotation.z = Math.PI / 2;
    lampBody.position.set(postX + 0.46, BEAM_SPLITTER_Y, 0);
    lampBody.castShadow = true;
    opticalPostGroup.add(lampBody);

    // Cooling fins on lamp housing
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.29, 0.29, 0.035, 32),
        satinSteel
      );
      fin.rotation.z = Math.PI / 2;
      fin.position.set(postX + 0.22 + i * 0.11, BEAM_SPLITTER_Y, 0);
      opticalPostGroup.add(fin);
    }

    // Glowing collimator emitter aperture
    this.lampEmitterMat = new THREE.MeshStandardMaterial({
      color: '#ffbf00',
      emissive: new THREE.Color('#ffaa00'),
      emissiveIntensity: 1.8,
      roughness: 0.12,
      metalness: 0.1,
    });
    const lampAperture = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 0.05, 32),
      this.lampEmitterMat
    );
    lampAperture.rotation.z = Math.PI / 2;
    lampAperture.position.set(postX + 0.88, BEAM_SPLITTER_Y, 0);
    opticalPostGroup.add(lampAperture);

    // Top cantilever arm holding the viewing ring & 45° beam-splitter mount
    const topArm = new THREE.Mesh(
      new RoundedBoxGeometry(2.58, 0.14, 0.22, 3, 0.03),
      anodizedDark
    );
    topArm.position.set(postX / 2, 4.46, 0);
    topArm.castShadow = true;
    opticalPostGroup.add(topArm);

    // Open circular observation eyepiece ring (hollow so top-down view is 100% clear!)
    const eyepieceRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.055, 16, 48),
      anodizedDark
    );
    eyepieceRing.rotation.x = Math.PI / 2;
    eyepieceRing.position.set(0, 4.5, 0);
    opticalPostGroup.add(eyepieceRing);

    const eyepieceBrassAccent = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.025, 12, 48),
      this.brassBezelMat
    );
    eyepieceBrassAccent.rotation.x = Math.PI / 2;
    eyepieceBrassAccent.position.set(0, 4.55, 0);
    opticalPostGroup.add(eyepieceBrassAccent);

    // 45° Beam-Splitter Gimbal Frame & Half-Silvered Optical Glass Plate
    const splitterGroup = new THREE.Group();
    splitterGroup.position.set(0, BEAM_SPLITTER_Y, 0);

    // Support yoke struts connecting beam-splitter down from the top arm (on the -Z side to keep front open)
    const yokeStrut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.92, 16),
      satinSteel
    );
    yokeStrut.position.set(0, 0.45, -0.58);
    splitterGroup.add(yokeStrut);

    const yokeHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.16, 18),
      this.brassBezelMat
    );
    yokeHub.rotation.x = Math.PI / 2;
    yokeHub.position.set(0, 0, -0.56);
    splitterGroup.add(yokeHub);

    // 45° tilted plate frame (reflects +X horizontal beam straight downward -Y!)
    const tiltedPlate = new THREE.Group();
    tiltedPlate.rotation.z = -Math.PI / 4;

    const glassPlate = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.032, 0.96),
      new THREE.MeshPhysicalMaterial({
        color: '#e0f2fe',
        roughness: 0.04,
        metalness: 0.18,
        transparent: true,
        opacity: 0.22,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    tiltedPlate.add(glassPlate);

    // Slim anodized edge rails on the 45° beam-splitter
    const railLongGeo = new THREE.BoxGeometry(1.16, 0.055, 0.05);
    const railZ1 = new THREE.Mesh(railLongGeo, anodizedDark);
    railZ1.position.z = 0.48;
    const railZ2 = new THREE.Mesh(railLongGeo, anodizedDark);
    railZ2.position.z = -0.48;
    const railShortGeo = new THREE.BoxGeometry(0.05, 0.055, 0.96);
    const railX1 = new THREE.Mesh(railShortGeo, anodizedDark);
    railX1.position.x = 0.56;
    const railX2 = new THREE.Mesh(railShortGeo, anodizedDark);
    railX2.position.x = -0.56;
    tiltedPlate.add(railZ1, railZ2, railX1, railX2);

    splitterGroup.add(tiltedPlate);
    opticalPostGroup.add(splitterGroup);
    scene.add(opticalPostGroup);

    // 7. Monochromatic / White-Light Optical Path Beams
    this.beamCoreMat = new THREE.MeshBasicMaterial({
      color: '#ffbf00',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.beamConeMat = new THREE.MeshBasicMaterial({
      color: '#ffbf00',
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.reflectedBeamMat = new THREE.MeshBasicMaterial({
      color: '#ffbf00',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: '#ffdf66',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    // Horizontal incident beam (lamp -> 45° beam-splitter)
    const horizLen = Math.abs(postX + 0.88);
    const horizBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.22, horizLen, 28, 1, true),
      this.beamCoreMat
    );
    horizBeam.rotation.z = Math.PI / 2;
    horizBeam.position.set((postX + 0.88) / 2, BEAM_SPLITTER_Y, 0);
    this.raysGroup.add(horizBeam);

    // Vertical downward incident cone (45° beam-splitter -> Newton's rings disc)
    const downLen = BEAM_SPLITTER_Y - CONTACT_PLANE_Y;
    const downBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 1.48, downLen, 40, 1, true),
      this.beamConeMat
    );
    downBeam.position.set(0, CONTACT_PLANE_Y + downLen / 2, 0);
    this.raysGroup.add(downBeam);

    // Central crisp incident/reflected optical axis beam
    const upLen = 4.5 - CONTACT_PLANE_Y;
    const upBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.36, upLen, 32, 1, true),
      this.reflectedBeamMat
    );
    upBeam.position.set(0, CONTACT_PLANE_Y + upLen / 2, 0);
    this.raysGroup.add(upBeam);

    // Subtle animated wavefront rings drifting down along incident beam
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.012, 10, 48),
        this.pulseRingMat
      );
      ring.rotation.x = Math.PI / 2;
      this.raysGroup.add(ring);
      this.pulseRings.push(ring);
    }

    scene.add(this.raysGroup);
  }

  public updateConfig(next: NewtonsRingsConfig): void {
    const curvatureChanged = Math.abs(next.curvatureRadiusM - this.builtCurvatureM) > 1e-4;
    this.config = { ...next };

    if (curvatureChanged) {
      const oldGeo = this.lensMesh.geometry;
      this.lensMesh.geometry = buildPlanoConvexGeometry(this.config.curvatureRadiusM);
      oldGeo.dispose();
      this.builtCurvatureM = this.config.curvatureRadiusM;
    }

    this.applyConfigToScene(true);
  }

  private applyConfigToScene(emitTelemetry: boolean): void {
    // 1. Update 2K procedural interference ring texture
    this.ringTextureBundle.update(this.config);

    // 2. Position upper plano-convex lens assembly according to airGapNm
    const visualLift = (this.config.airGapNm / AIR_GAP_MAX_NM) * MAX_VISUAL_LIFT;
    const assemblyY = CONTACT_PLANE_Y + 0.004 + visualLift;
    this.upperLensAssembly.position.y = assemblyY;

    // Update 3 vertical brass screw shafts to connect lower mount to upper bezel cleanly
    const shaftBottomY = 0.56;
    const shaftTopY = assemblyY + 0.34;
    const shaftLen = Math.max(0.15, shaftTopY - shaftBottomY);
    this.screwShafts.forEach((shaft) => {
      shaft.scale.set(1, shaftLen, 1);
      shaft.position.y = shaftBottomY + shaftLen / 2;
    });

    // 3. Liquid film visibility (when n > 1.01, e.g. water n = 1.33)
    const hasLiquid = this.config.refractiveIndex > 1.01;
    this.liquidFilmMesh.visible = hasLiquid;
    if (hasLiquid) {
      const filmHeight = Math.max(0.035, visualLift + 0.045);
      this.liquidFilmMesh.scale.set(1, filmHeight / 0.04, 1);
      this.liquidFilmMesh.position.y = CONTACT_PLANE_Y + filmHeight / 2;
    }

    // 4. Tint light source & beams to exact spectral RGB (or warm white in white-light mode)
    this.raysGroup.visible = this.config.showRays;
    const beamColor = new THREE.Color();
    if (this.config.lightMode === 'white') {
      beamColor.set('#fff7e6');
    } else {
      const [r, g, b] = wavelengthToRgb(this.config.wavelengthNm);
      beamColor.setRGB(r, g, b);
    }

    this.lampEmitterMat.color.copy(beamColor);
    this.lampEmitterMat.emissive.copy(beamColor);
    this.beamCoreMat.color.copy(beamColor);
    this.beamConeMat.color.copy(beamColor);
    this.reflectedBeamMat.color.copy(beamColor);
    this.pulseRingMat.color.copy(beamColor);

    if (emitTelemetry) {
      this.callbacks.onTelemetry(solveNewtonsRings(this.config));
    }
  }

  public setCameraPreset(presetId: NewtonsRingsCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTestLens(e: PointerEvent): boolean {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.lensHitbox, false);
    return hits.length > 0;
  }

  private setHoverVisual(active: boolean): void {
    this.isHoveringLens = active;
    this.hoverHaloMat.opacity = this.isDraggingLens ? 0.85 : active ? 0.45 : 0;
    this.brassBezelMat.emissive.set(
      this.isDraggingLens ? '#3b2806' : active ? '#1f1503' : '#000000'
    );
    this.stage.renderer.domElement.style.cursor = this.isDraggingLens
      ? 'ns-resize'
      : active
        ? 'grab'
        : 'default';
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;

    if (this.hitTestLens(e)) {
      this.isDraggingLens = true;
      this.activePointerId = e.pointerId;
      this.dragStartClientY = e.clientY;
      this.dragStartAirGapNm = this.config.airGapNm;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
      this.setHoverVisual(true);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isDraggingLens && e.pointerId === this.activePointerId) {
      // Dragging upward (negative deltaY) lifts the lens -> increases airGapNm
      const deltaY = this.dragStartClientY - e.clientY;
      const nmPerPixel = 6.5;
      const nextAirGap = clampAirGapNm(this.dragStartAirGapNm + deltaY * nmPerPixel);

      if (nextAirGap !== this.config.airGapNm) {
        this.config.airGapNm = nextAirGap;
        this.applyConfigToScene(true);
        this.callbacks.onConfigDrag({ airGapNm: nextAirGap });
      }
      return;
    }

    if (!this.pointerDownOnCanvas) {
      const hit = this.hitTestLens(e);
      if (hit !== this.isHoveringLens) {
        this.setHoverVisual(hit);
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (this.isDraggingLens && e.pointerId === this.activePointerId) {
      this.isDraggingLens = false;
      this.activePointerId = null;
      this.cameraRig.setEnabled(true);
      try {
        this.stage.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture already released
      }
      this.setHoverVisual(this.hitTestLens(e));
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
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.elapsed += dt;

    this.cameraRig.update(dt);

    // Gently drift wavefront rings down the incident light cone
    if (this.config.showRays) {
      const topY = BEAM_SPLITTER_Y - 0.12;
      const botY = CONTACT_PLANE_Y + 0.14;
      const span = topY - botY;
      this.pulseRings.forEach((ring, idx) => {
        const phase = (this.elapsed * 0.42 + idx / this.pulseRings.length) % 1;
        const y = topY - phase * span;
        const radiusScale = 0.8 + phase * 3.1;
        ring.position.set(0, y, 0);
        ring.scale.set(radiusScale, radiusScale, 1);
      });
    }

    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitProjectedLabels();
  };

  private emitProjectedLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const visualLift = (this.config.airGapNm / AIR_GAP_MAX_NM) * MAX_VISUAL_LIFT;

    this.tmpLensAnchor.set(2.26, CONTACT_PLANE_Y + 0.46 + visualLift, 0);

    // Position r1 label right at the 1st dark ring radius on +X axis
    const r1Mm = Math.sqrt(
      (this.config.curvatureRadiusM * this.config.wavelengthNm * 1e-9) /
        this.config.refractiveIndex
    ) * 1000;
    const r1World = Math.min(
      LENS_RADIUS_WORLD * 0.9,
      (r1Mm / OPTICAL_APERTURE_RADIUS_MM) * (LENS_RADIUS_WORLD * 0.972)
    );
    this.tmpRingAnchor.set(r1World, CONTACT_PLANE_Y + 0.08, 0.42);

    this.callbacks.onLabels({
      lensLabel: projectWorldToScreen(this.tmpLensAnchor, cam, el),
      splitterLabel: projectWorldToScreen(this.tmpSplitterAnchor, cam, el),
      lampLabel: projectWorldToScreen(this.tmpLampAnchor, cam, el),
      ringLabel: projectWorldToScreen(this.tmpRingAnchor, cam, el),
    });
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.unbindPointerEvents();
    this.resizeObserver.disconnect();
    this.ringTextureBundle.dispose();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
