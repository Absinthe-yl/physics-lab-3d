import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import {
  CALIPER_CAMERA_PRESETS,
  CaliperCameraPresetId,
  CaliperMicrometerConfig,
  MICROMETER_CAMERA_PRESETS,
  MICROMETER_MAX_MM,
  MICROMETER_MIN_MM,
  quantizeCaliperMm,
  quantizeMicrometerMm,
  solveCaliperReading,
  VernierDivisions,
} from './physics';
import {
  createCaliperMainScaleTexture,
  createInstrumentNameplateTexture,
  createMicrometerSleeveTexture,
  createMicrometerThimbleTexture,
  createVernierScaleTexture,
} from './textures';

const MM_TO_WORLD_CALIPER = 0.16;
const CALIPER_ZERO_X = -3.6;
const CALIPER_BEAM_Y = 3.35;
const CALIPER_BEAM_H = 1.02;
const CALIPER_BEAM_BOTTOM_Y = CALIPER_BEAM_Y - CALIPER_BEAM_H / 2; // 2.84
const VERNIER_PLATE_H = 0.76;

const MM_TO_WORLD_MICRO = 0.22;
const MICRO_AXIS_Y = 3.52;
const ANVIL_FACE_X = -1.75;
const SLEEVE_RADIUS = 0.455;
const SLEEVE_LEN = 3.6;
const SLEEVE_CENTER_X = 2.05;
const SLEEVE_LEFT_X = SLEEVE_CENTER_X - SLEEVE_LEN / 2; // 0.25
const SLEEVE_ZERO_OFFSET = 0.45;
const SLEEVE_ZERO_X = SLEEVE_LEFT_X + SLEEVE_ZERO_OFFSET; // 0.70
const THIMBLE_RADIUS = 0.495;
const THIMBLE_LEN = 2.55;

export interface CaliperMicrometerCallbacks {
  onDragCaliperMm: (mm: number) => void;
  onDragMicrometerMm: (mm: number) => void;
}

type DragTarget = 'none' | 'vernier' | 'thimble';

function getVernierPlateSpec(divisions: VernierDivisions): {
  plateW: number;
  zeroOffset: number;
} {
  if (divisions === 10) return { plateW: 2.4, zeroOffset: 0.35 };
  if (divisions === 20) return { plateW: 3.9, zeroOffset: 0.35 };
  return { plateW: 8.7, zeroOffset: 0.35 };
}

export class CaliperMicrometerScene {
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: CaliperMicrometerConfig;
  private callbacks: CaliperMicrometerCallbacks;
  private maxAniso: number;

  // Instrument root groups
  private caliperGroup = new THREE.Group();
  private micrometerGroup = new THREE.Group();

  // Caliper dynamic objects
  private vernierGroup = new THREE.Group();
  private vernierPlateMesh!: THREE.Mesh;
  private vernierPlateMat!: THREE.MeshStandardMaterial;
  private vernierBackMesh!: THREE.Mesh;
  private vernierRollerGroup = new THREE.Group();
  private vernierHitbox!: THREE.Mesh;
  private caliperSpecimenMesh!: THREE.Mesh;
  private alignmentMarkerGroup = new THREE.Group();
  private builtVernierDivisions: VernierDivisions | null = null;
  private vernierTextures = new Map<VernierDivisions, THREE.CanvasTexture>();

  // Micrometer dynamic objects
  private spindleMesh!: THREE.Mesh;
  private microSpecimenMesh!: THREE.Mesh;
  private thimbleGroup = new THREE.Group();
  private thimbleHitbox!: THREE.Mesh;
  private thimbleMat!: THREE.MeshStandardMaterial;

  // Dragging & pointer state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragTarget: DragTarget = 'none';
  private hoveredTarget: DragTarget = 'none';
  private pointerDownOnCanvas = false;
  private dragStartWorldX = 0;
  private dragStartClientY = 0;
  private dragStartMm = 0;

  // Reusable math objects
  private readonly tmpIntersect = new THREE.Vector3();

  // Animation loop
  private rafId = 0;
  private lastTime = 0;
  private activePresetId: CaliperCameraPresetId = 'front';
  private disposed = false;

  // Disposable textures
  private ownedTextures: THREE.Texture[] = [];

  constructor(
    container: HTMLElement,
    initialConfig: CaliperMicrometerConfig,
    callbacks: CaliperMicrometerCallbacks
  ) {
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 32,
      shadowExtent: 9,
    });
    this.maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    const initialPresets =
      this.config.instrument === 'caliper'
        ? CALIPER_CAMERA_PRESETS
        : MICROMETER_CAMERA_PRESETS;

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      initialPresets,
      'front',
      {
        minDistance: 2.6,
        maxDistance: 24,
        minPolarAngle: 0.2,
        maxPolarAngle: Math.PI * 0.49,
        minHorizontalHalfSpan: 6.2,
      }
    );

    this.buildBasePlinth();
    this.buildCaliper();
    this.buildMicrometer();

    this.stage.scene.add(this.caliperGroup, this.micrometerGroup);
    this.applyConfigToScene(true);

    this.bindEvents();
    this.lastTime = performance.now();
    this.animate();
  }

  private buildBasePlinth(): void {
    const plinthGroup = new THREE.Group();

    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: '#252d3a',
      roughness: 0.42,
      metalness: 0.52,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.28,
      metalness: 0.78,
    });

    // Main laboratory stand base
    const baseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(11.6, 0.36, 2.35, 4, 0.05),
      darkAnodizedMat
    );
    baseMesh.position.set(0.4, 0.18, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    plinthGroup.add(baseMesh);

    // Subtle metallic top accent border
    const trimMesh = new THREE.Mesh(
      new RoundedBoxGeometry(11.2, 0.03, 2.05, 2, 0.01),
      trimMat
    );
    trimMesh.position.set(0.4, 0.365, 0);
    trimMesh.receiveShadow = true;
    plinthGroup.add(trimMesh);

    // Dedicated front nameplate plaque (strict 1:1 aspect ratio, title ONLY)
    const plaqueW = 3.8;
    const plaqueH = 0.28;
    const plaqueTex = createInstrumentNameplateTexture(
      plaqueW,
      plaqueH,
      this.maxAniso
    );
    this.ownedTextures.push(plaqueTex);

    const plaqueMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.45,
        metalness: 0.25,
      })
    );
    plaqueMesh.position.set(0.4, 0.18, 1.182);
    plinthGroup.add(plaqueMesh);

    this.stage.scene.add(plinthGroup);
  }

  private buildCaliper(): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#cfd8e3',
      roughness: 0.28,
      metalness: 0.82,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.36,
      metalness: 0.78,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d49a3a',
      roughness: 0.26,
      metalness: 0.86,
    });
    const standMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.35,
      metalness: 0.75,
    });

    // Support cradle pillars resting on base plinth (keeping jaws completely unobstructed)
    for (const px of [-4.25, 5.45]) {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.14, 2.52, 24),
        standMat
      );
      pillar.position.set(px, 1.62, -0.22);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.caliperGroup.add(pillar);

      const bracket = new THREE.Mesh(
        new RoundedBoxGeometry(0.38, 0.26, 0.44, 3, 0.03),
        darkSteelMat
      );
      bracket.position.set(px, 2.88, -0.14);
      bracket.castShadow = true;
      this.caliperGroup.add(bracket);
    }

    // Main beam body
    const beamW = 11.2;
    const beamCenterX = 1.3; // left = -4.3, right = +6.9
    const beamLeftX = beamCenterX - beamW / 2;
    const beamDepth = 0.16;

    const beamMesh = new THREE.Mesh(
      new RoundedBoxGeometry(beamW, CALIPER_BEAM_H, beamDepth, 3, 0.015),
      steelMat
    );
    beamMesh.position.set(beamCenterX, CALIPER_BEAM_Y, 0);
    beamMesh.castShadow = true;
    beamMesh.receiveShadow = true;
    this.caliperGroup.add(beamMesh);

    // 4K Main scale front plate (strict 1:1 aspect ratio)
    const zeroOffsetFromLeft = CALIPER_ZERO_X - beamLeftX; // 0.70
    const mainScaleTex = createCaliperMainScaleTexture(
      beamW,
      CALIPER_BEAM_H,
      zeroOffsetFromLeft,
      MM_TO_WORLD_CALIPER,
      60,
      this.maxAniso
    );
    this.ownedTextures.push(mainScaleTex);

    const mainScalePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(beamW, CALIPER_BEAM_H),
      new THREE.MeshStandardMaterial({
        map: mainScaleTex,
        roughness: 0.34,
        metalness: 0.42,
      })
    );
    mainScalePlane.position.set(beamCenterX, CALIPER_BEAM_Y, beamDepth / 2 + 0.004);
    this.caliperGroup.add(mainScalePlane);

    // Fixed external jaw (left of CALIPER_ZERO_X, measuring face at exact x = CALIPER_ZERO_X)
    const fixedExtShape = new THREE.Shape();
    fixedExtShape.moveTo(0, 0);
    fixedExtShape.lineTo(0, -1.96);
    fixedExtShape.lineTo(-0.22, -1.96);
    fixedExtShape.lineTo(-0.68, -1.12);
    fixedExtShape.lineTo(-0.72, 0);
    fixedExtShape.closePath();

    const fixedExtGeo = new THREE.ExtrudeGeometry(fixedExtShape, {
      depth: beamDepth,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    fixedExtGeo.translate(CALIPER_ZERO_X, CALIPER_BEAM_BOTTOM_Y, -beamDepth / 2);
    const fixedExtJaw = new THREE.Mesh(fixedExtGeo, steelMat);
    fixedExtJaw.castShadow = true;
    fixedExtJaw.receiveShadow = true;
    this.caliperGroup.add(fixedExtJaw);

    // Fixed internal jaw (upper left, measuring face at x = CALIPER_ZERO_X)
    const fixedIntShape = new THREE.Shape();
    fixedIntShape.moveTo(0, 0);
    fixedIntShape.lineTo(0, 1.05);
    fixedIntShape.lineTo(-0.14, 1.05);
    fixedIntShape.lineTo(-0.56, 0.34);
    fixedIntShape.lineTo(-0.56, 0);
    fixedIntShape.closePath();

    const fixedIntGeo = new THREE.ExtrudeGeometry(fixedIntShape, {
      depth: beamDepth * 0.8,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    fixedIntGeo.translate(
      CALIPER_ZERO_X,
      CALIPER_BEAM_Y + CALIPER_BEAM_H / 2,
      -(beamDepth * 0.8) / 2
    );
    const fixedIntJaw = new THREE.Mesh(fixedIntGeo, steelMat);
    fixedIntJaw.castShadow = true;
    this.caliperGroup.add(fixedIntJaw);

    // Clamped brass test cylinder between external jaws
    const specimenGeo = new THREE.CylinderGeometry(1, 1, 0.44, 48);
    specimenGeo.rotateX(Math.PI / 2);
    this.caliperSpecimenMesh = new THREE.Mesh(specimenGeo, brassMat);
    this.caliperSpecimenMesh.position.set(CALIPER_ZERO_X, 1.68, 0);
    this.caliperSpecimenMesh.castShadow = true;
    this.caliperSpecimenMesh.receiveShadow = true;
    this.caliperGroup.add(this.caliperSpecimenMesh);

    // Sliding vernier jaw group (origin at x = CALIPER_ZERO_X + d * MM_TO_WORLD_CALIPER)
    const slideExtShape = new THREE.Shape();
    slideExtShape.moveTo(0, 0);
    slideExtShape.lineTo(0, -1.96);
    slideExtShape.lineTo(0.22, -1.96);
    slideExtShape.lineTo(0.68, -1.12);
    slideExtShape.lineTo(0.72, 0);
    slideExtShape.closePath();

    const slideExtGeo = new THREE.ExtrudeGeometry(slideExtShape, {
      depth: beamDepth + 0.02,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    slideExtGeo.translate(0, CALIPER_BEAM_BOTTOM_Y, -(beamDepth + 0.02) / 2);
    const slideExtJaw = new THREE.Mesh(slideExtGeo, steelMat);
    slideExtJaw.castShadow = true;
    slideExtJaw.receiveShadow = true;
    this.vernierGroup.add(slideExtJaw);

    // Sliding internal jaw (upper)
    const slideIntShape = new THREE.Shape();
    slideIntShape.moveTo(0, 0);
    slideIntShape.lineTo(0, 1.05);
    slideIntShape.lineTo(0.14, 1.05);
    slideIntShape.lineTo(0.56, 0.34);
    slideIntShape.lineTo(0.56, 0);
    slideIntShape.closePath();

    const slideIntGeo = new THREE.ExtrudeGeometry(slideIntShape, {
      depth: beamDepth * 0.8,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    slideIntGeo.translate(
      0,
      CALIPER_BEAM_Y + CALIPER_BEAM_H / 2,
      -(beamDepth * 0.8) / 2
    );
    const slideIntJaw = new THREE.Mesh(slideIntGeo, steelMat);
    slideIntJaw.castShadow = true;
    this.vernierGroup.add(slideIntJaw);

    // Top slider carriage & brass locking screw
    const topCarriage = new THREE.Mesh(
      new RoundedBoxGeometry(1.45, 0.24, beamDepth + 0.14, 3, 0.02),
      darkSteelMat
    );
    topCarriage.position.set(0.72, CALIPER_BEAM_Y + CALIPER_BEAM_H / 2 + 0.1, 0);
    topCarriage.castShadow = true;
    this.vernierGroup.add(topCarriage);

    const screwStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.24, 20),
      brassMat
    );
    screwStem.position.set(0.92, CALIPER_BEAM_Y + CALIPER_BEAM_H / 2 + 0.3, 0);
    this.vernierGroup.add(screwStem);

    const screwHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.14, 24),
      brassMat
    );
    screwHead.position.set(0.92, CALIPER_BEAM_Y + CALIPER_BEAM_H / 2 + 0.44, 0);
    screwHead.castShadow = true;
    this.vernierGroup.add(screwHead);

    // Vernier scale plate & backing (dynamically resized per 10/20/50 divisions)
    this.vernierBackMesh = new THREE.Mesh(
      new RoundedBoxGeometry(1, VERNIER_PLATE_H, beamDepth + 0.06, 3, 0.015),
      darkSteelMat
    );
    this.vernierBackMesh.position.set(0, CALIPER_BEAM_BOTTOM_Y - VERNIER_PLATE_H / 2, 0.01);
    this.vernierBackMesh.castShadow = true;
    this.vernierBackMesh.receiveShadow = true;
    this.vernierGroup.add(this.vernierBackMesh);

    this.vernierPlateMat = new THREE.MeshStandardMaterial({
      roughness: 0.34,
      metalness: 0.38,
    });
    this.vernierPlateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, VERNIER_PLATE_H),
      this.vernierPlateMat
    );
    this.vernierPlateMesh.position.set(
      0,
      CALIPER_BEAM_BOTTOM_Y - VERNIER_PLATE_H / 2,
      (beamDepth + 0.06) / 2 + 0.014
    );
    this.vernierGroup.add(this.vernierPlateMesh);

    // Thumb roller wheel on bottom-right of vernier slider
    const rollerWheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.18, 28),
      brassMat
    );
    rollerWheel.rotation.x = Math.PI / 2;
    rollerWheel.castShadow = true;
    this.vernierRollerGroup.add(rollerWheel);
    this.vernierRollerGroup.position.set(2.0, CALIPER_BEAM_BOTTOM_Y - VERNIER_PLATE_H - 0.12, 0.04);
    this.vernierGroup.add(this.vernierRollerGroup);

    // Invisible expanded hitbox for effortless 3D dragging of the vernier jaw
    this.vernierHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(1, 2.9, 0.75),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.vernierHitbox.position.set(0, 2.2, 0.05);
    this.vernierGroup.add(this.vernierHitbox);

    this.caliperGroup.add(this.vernierGroup);

    // Subtle glowing red/amber alignment indicator pinpointing aligned vernier tick k
    const glowMat = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const highlightBar = new THREE.Mesh(
      new THREE.PlaneGeometry(0.045, 0.96),
      glowMat
    );
    highlightBar.position.set(0, CALIPER_BEAM_BOTTOM_Y, 0.132);
    this.alignmentMarkerGroup.add(highlightBar);

    const arrowMat = new THREE.MeshBasicMaterial({
      color: '#dc2626',
    });
    const topTri = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.15, 3), arrowMat);
    topTri.rotation.z = Math.PI;
    topTri.position.set(0, CALIPER_BEAM_BOTTOM_Y + 0.58, 0.135);
    this.alignmentMarkerGroup.add(topTri);

    const botTri = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.15, 3), arrowMat);
    botTri.position.set(0, CALIPER_BEAM_BOTTOM_Y - 0.58, 0.135);
    this.alignmentMarkerGroup.add(botTri);

    this.caliperGroup.add(this.alignmentMarkerGroup);

    this.rebuildVernierPlate(this.config.divisions);
  }

  private rebuildVernierPlate(divisions: VernierDivisions): void {
    if (this.builtVernierDivisions === divisions) return;
    this.builtVernierDivisions = divisions;

    const { plateW, zeroOffset } = getVernierPlateSpec(divisions);
    const centerX = plateW / 2 - zeroOffset;

    let tex = this.vernierTextures.get(divisions);
    if (!tex) {
      tex = createVernierScaleTexture(
        divisions,
        plateW,
        VERNIER_PLATE_H,
        zeroOffset,
        MM_TO_WORLD_CALIPER,
        this.maxAniso
      );
      this.vernierTextures.set(divisions, tex);
      this.ownedTextures.push(tex);
    }

    this.vernierPlateMat.map = tex;
    this.vernierPlateMat.needsUpdate = true;

    this.vernierPlateMesh.scale.set(plateW, 1, 1);
    this.vernierPlateMesh.position.x = centerX;

    this.vernierBackMesh.scale.set(plateW, 1, 1);
    this.vernierBackMesh.position.x = centerX;

    this.vernierRollerGroup.position.x = plateW - zeroOffset - 0.25;

    this.vernierHitbox.scale.set(Math.max(2.6, plateW + 0.8), 1, 1);
    this.vernierHitbox.position.x = centerX;
  }

  private buildMicrometer(): void {
    const frameEnamelMat = new THREE.MeshStandardMaterial({
      color: '#2b3a4f',
      roughness: 0.42,
      metalness: 0.45,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#d8e0ea',
      roughness: 0.22,
      metalness: 0.88,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.35,
      metalness: 0.72,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#c87533',
      roughness: 0.28,
      metalness: 0.84,
    });

    // U-shaped bow frame (authentic Chinese lab micrometer geometry)
    const uPoints: THREE.Vector3[] = [
      new THREE.Vector3(-2.35, MICRO_AXIS_Y, 0),
      new THREE.Vector3(-2.75, MICRO_AXIS_Y - 0.72, 0),
      new THREE.Vector3(-2.35, 1.45, 0),
      new THREE.Vector3(-0.75, 0.92, 0),
      new THREE.Vector3(0.45, 1.45, 0),
      new THREE.Vector3(0.65, MICRO_AXIS_Y - 0.72, 0),
      new THREE.Vector3(0.42, MICRO_AXIS_Y, 0),
    ];
    const uCurve = new THREE.CatmullRomCurve3(uPoints);
    const uFrameMesh = new THREE.Mesh(
      new THREE.TubeGeometry(uCurve, 64, 0.34, 24, false),
      frameEnamelMat
    );
    uFrameMesh.castShadow = true;
    uFrameMesh.receiveShadow = true;
    this.micrometerGroup.add(uFrameMesh);

    // Cradle foot anchoring the U-frame cleanly onto the base plinth
    const footMesh = new THREE.Mesh(
      new RoundedBoxGeometry(1.5, 0.68, 0.88, 4, 0.06),
      darkSteelMat
    );
    footMesh.position.set(-0.78, 0.68, 0);
    footMesh.castShadow = true;
    footMesh.receiveShadow = true;
    this.micrometerGroup.add(footMesh);

    // Left anvil boss & fixed measuring anvil (right face at exact x = ANVIL_FACE_X = -1.75)
    const anvilBoss = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.44, 0.65, 32),
      frameEnamelMat
    );
    anvilBoss.rotation.z = -Math.PI / 2;
    anvilBoss.position.set(-2.32, MICRO_AXIS_Y, 0);
    anvilBoss.castShadow = true;
    this.micrometerGroup.add(anvilBoss);

    const anvilMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.56, 32),
      chromeMat
    );
    anvilMesh.rotation.z = -Math.PI / 2;
    anvilMesh.position.set(ANVIL_FACE_X - 0.28, MICRO_AXIS_Y, 0);
    anvilMesh.castShadow = true;
    this.micrometerGroup.add(anvilMesh);

    // Right sleeve collar & locking lever
    const rightBoss = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.52, 0.62, 32),
      darkSteelMat
    );
    rightBoss.rotation.z = -Math.PI / 2;
    rightBoss.position.set(0.32, MICRO_AXIS_Y, 0);
    rightBoss.castShadow = true;
    this.micrometerGroup.add(rightBoss);

    // Moving spindle (right side of specimen; left face sits at ANVIL_FACE_X + d * MM_TO_WORLD_MICRO)
    const spindleLen = 2.6;
    const spindleGeo = new THREE.CylinderGeometry(0.24, 0.24, spindleLen, 32);
    spindleGeo.rotateZ(-Math.PI / 2);
    // Shift so local x = 0 is the LEFT measuring face
    spindleGeo.translate(spindleLen / 2, 0, 0);
    this.spindleMesh = new THREE.Mesh(spindleGeo, chromeMat);
    this.spindleMesh.position.set(ANVIL_FACE_X, MICRO_AXIS_Y, 0);
    this.spindleMesh.castShadow = true;
    this.micrometerGroup.add(this.spindleMesh);

    // Clamped copper wire / precision metal sphere between anvil and spindle
    this.microSpecimenMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 36, 28),
      copperMat
    );
    this.microSpecimenMesh.position.set(ANVIL_FACE_X, MICRO_AXIS_Y, 0);
    this.microSpecimenMesh.castShadow = true;
    this.microSpecimenMesh.receiveShadow = true;
    this.micrometerGroup.add(this.microSpecimenMesh);

    // Fixed sleeve with high-DPI 1:1 cylindrical scale texture (u = 0.5 facing +Z)
    const sleeveTex = createMicrometerSleeveTexture(
      SLEEVE_RADIUS,
      SLEEVE_LEN,
      SLEEVE_ZERO_OFFSET,
      MM_TO_WORLD_MICRO,
      12,
      this.maxAniso
    );
    this.ownedTextures.push(sleeveTex);

    const sleeveGeo = new THREE.CylinderGeometry(
      SLEEVE_RADIUS,
      SLEEVE_RADIUS,
      SLEEVE_LEN,
      72,
      1,
      true,
      Math.PI
    );
    sleeveGeo.rotateZ(-Math.PI / 2);
    const sleeveMesh = new THREE.Mesh(
      sleeveGeo,
      new THREE.MeshStandardMaterial({
        map: sleeveTex,
        roughness: 0.3,
        metalness: 0.45,
      })
    );
    sleeveMesh.position.set(SLEEVE_CENTER_X, MICRO_AXIS_Y, 0);
    sleeveMesh.castShadow = true;
    sleeveMesh.receiveShadow = true;
    this.micrometerGroup.add(sleeveMesh);

    // Rotating thimble group (origin at left edge of thimble along X, axis at y = MICRO_AXIS_Y)
    const thimbleTex = createMicrometerThimbleTexture(
      THIMBLE_RADIUS,
      THIMBLE_LEN,
      this.maxAniso
    );
    this.ownedTextures.push(thimbleTex);

    this.thimbleMat = new THREE.MeshStandardMaterial({
      map: thimbleTex,
      roughness: 0.32,
      metalness: 0.48,
    });

    const thimbleGeo = new THREE.CylinderGeometry(
      THIMBLE_RADIUS,
      THIMBLE_RADIUS,
      THIMBLE_LEN,
      72,
      1,
      true,
      Math.PI
    );
    thimbleGeo.rotateZ(-Math.PI / 2);
    // Shift so local x = 0 is the exact LEFT edge of the thimble
    thimbleGeo.translate(THIMBLE_LEN / 2, 0, 0);
    const thimbleMesh = new THREE.Mesh(thimbleGeo, this.thimbleMat);
    thimbleMesh.castShadow = true;
    thimbleMesh.receiveShadow = true;
    this.thimbleGroup.add(thimbleMesh);

    // Thimble right end cap & fine-adjustment ratchet knob
    const capMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(THIMBLE_RADIUS * 0.62, THIMBLE_RADIUS, 0.24, 48),
      chromeMat
    );
    capMesh.rotation.z = -Math.PI / 2;
    capMesh.position.set(THIMBLE_LEN + 0.12, 0, 0);
    capMesh.castShadow = true;
    this.thimbleGroup.add(capMesh);

    const ratchetMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.78, 36),
      darkSteelMat
    );
    ratchetMesh.rotation.z = -Math.PI / 2;
    ratchetMesh.position.set(THIMBLE_LEN + 0.62, 0, 0);
    ratchetMesh.castShadow = true;
    this.thimbleGroup.add(ratchetMesh);

    // Invisible expanded hitbox for direct vertical drag rotation of the thimble
    this.thimbleHitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(THIMBLE_RADIUS + 0.25, THIMBLE_RADIUS + 0.25, THIMBLE_LEN + 1.1, 20),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.thimbleHitbox.rotation.z = -Math.PI / 2;
    this.thimbleHitbox.position.set((THIMBLE_LEN + 1.1) / 2, 0, 0);
    this.thimbleGroup.add(this.thimbleHitbox);

    this.thimbleGroup.position.set(SLEEVE_ZERO_X, MICRO_AXIS_Y, 0);
    this.micrometerGroup.add(this.thimbleGroup);
  }

  public updateConfig(next: CaliperMicrometerConfig): void {
    const instrumentChanged = next.instrument !== this.config.instrument;
    this.config = { ...next };
    this.applyConfigToScene(instrumentChanged);
  }

  private applyConfigToScene(resetCameraIfInstrumentChanged: boolean): void {
    const isCaliper = this.config.instrument === 'caliper';
    this.caliperGroup.visible = isCaliper;
    this.micrometerGroup.visible = !isCaliper;

    if (isCaliper) {
      this.rebuildVernierPlate(this.config.divisions);
      const reading = solveCaliperReading(this.config.caliperMm, this.config.divisions);
      const openingWorld = reading.totalMm * MM_TO_WORLD_CALIPER;

      this.vernierGroup.position.x = CALIPER_ZERO_X + openingWorld;

      // Brass test cylinder snugly clamped between jaws
      if (reading.totalMm >= 0.4) {
        const radius = openingWorld / 2;
        this.caliperSpecimenMesh.visible = true;
        this.caliperSpecimenMesh.position.x = CALIPER_ZERO_X + radius;
        this.caliperSpecimenMesh.scale.set(radius, radius, 1);
      } else {
        this.caliperSpecimenMesh.visible = false;
      }

      // Alignment indicator at exact aligned main-scale tick (M + k)
      this.alignmentMarkerGroup.visible = this.config.showAlignmentHint;
      this.alignmentMarkerGroup.position.x =
        CALIPER_ZERO_X + reading.alignedMainScaleMm * MM_TO_WORLD_CALIPER;
    } else {
      const d = quantizeMicrometerMm(this.config.micrometerMm);
      const openingWorld = d * MM_TO_WORLD_MICRO;

      // Spindle left face sits at ANVIL_FACE_X + openingWorld
      this.spindleMesh.position.x = ANVIL_FACE_X + openingWorld;

      // Clamped copper sphere/wire between anvil and spindle
      if (d >= 0.25) {
        const radius = openingWorld / 2;
        this.microSpecimenMesh.visible = true;
        this.microSpecimenMesh.position.x = ANVIL_FACE_X + radius;
        this.microSpecimenMesh.scale.set(radius, radius, radius);
      } else {
        this.microSpecimenMesh.visible = false;
      }

      // Thimble translates along X and rotates proportionally: 0.5 mm per 2π rad
      this.thimbleGroup.position.x = SLEEVE_ZERO_X + openingWorld;
      this.thimbleGroup.rotation.x = (d / 0.5) * Math.PI * 2;
    }

    if (resetCameraIfInstrumentChanged) {
      this.rebuildCameraRigPresets();
      this.setCameraPreset(this.activePresetId);
    }
  }

  private rebuildCameraRigPresets(): void {
    // Re-create CameraRig presets cleanly by jumping via current preset coordinates
    const presets =
      this.config.instrument === 'caliper'
        ? CALIPER_CAMERA_PRESETS
        : MICROMETER_CAMERA_PRESETS;
    const targetPreset = presets.find((p) => p.id === this.activePresetId) ?? presets[0];
    this.cameraRig.controls.target.set(...targetPreset.target);
  }

  public setCameraPreset(presetId: CaliperCameraPresetId): void {
    this.activePresetId = presetId;
    const isCaliper = this.config.instrument === 'caliper';

    if (presetId === 'closeup') {
      if (isCaliper) {
        const reading = solveCaliperReading(this.config.caliperMm, this.config.divisions);
        const { plateW, zeroOffset } = getVernierPlateSpec(this.config.divisions);
        // Frame the vernier zero and aligned zone cleanly
        const focusX =
          CALIPER_ZERO_X +
          reading.totalMm * MM_TO_WORLD_CALIPER +
          Math.min(plateW * 0.36, 2.2) -
          zeroOffset * 0.4;
        const dist = this.config.divisions === 50 ? 6.8 : 4.8;
        this.animateCameraTo(
          new THREE.Vector3(focusX, 2.86, dist),
          new THREE.Vector3(focusX, 2.84, 0)
        );
      } else {
        const d = quantizeMicrometerMm(this.config.micrometerMm);
        const junctionX = SLEEVE_ZERO_X + d * MM_TO_WORLD_MICRO + 0.12;
        this.animateCameraTo(
          new THREE.Vector3(junctionX, MICRO_AXIS_Y + 0.04, 4.15),
          new THREE.Vector3(junctionX, MICRO_AXIS_Y, 0)
        );
      }
      return;
    }

    const presets = isCaliper ? CALIPER_CAMERA_PRESETS : MICROMETER_CAMERA_PRESETS;
    const found = presets.find((p) => p.id === presetId) ?? presets[0];
    this.animateCameraTo(
      new THREE.Vector3(...found.position),
      new THREE.Vector3(...found.target)
    );
  }

  private customCamTransition: {
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    progress: number;
  } | null = null;

  private animateCameraTo(toPos: THREE.Vector3, toTarget: THREE.Vector3): void {
    this.customCamTransition = {
      fromPos: this.stage.camera.position.clone(),
      toPos,
      fromTarget: this.cameraRig.controls.target.clone(),
      toTarget,
      progress: 0,
    };
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTestDraggable(e: PointerEvent): DragTarget {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    if (this.config.instrument === 'caliper') {
      const hits = this.raycaster.intersectObject(this.vernierHitbox, false);
      return hits.length > 0 ? 'vernier' : 'none';
    }
    const hits = this.raycaster.intersectObject(this.thimbleHitbox, false);
    return hits.length > 0 ? 'thimble' : 'none';
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.customCamTransition = null;

    const hit = this.hitTestDraggable(e);
    if (hit === 'none') return;

    this.dragTarget = hit;
    this.cameraRig.setEnabled(false);

    if (hit === 'vernier') {
      this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpIntersect);
      this.dragStartWorldX = this.tmpIntersect.x;
      this.dragStartMm = this.config.caliperMm;
      this.stage.renderer.domElement.style.cursor = 'grabbing';
    } else if (hit === 'thimble') {
      this.dragStartClientY = e.clientY;
      this.dragStartMm = this.config.micrometerMm;
      this.stage.renderer.domElement.style.cursor = 'ns-resize';
    }

    try {
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.dragTarget === 'vernier') {
      this.updatePointerNdc(e);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpIntersect)) {
        const dxWorld = this.tmpIntersect.x - this.dragStartWorldX;
        const nextMm = quantizeCaliperMm(
          this.dragStartMm + dxWorld / MM_TO_WORLD_CALIPER,
          this.config.divisions
        );
        if (Math.abs(nextMm - this.config.caliperMm) > 1e-5) {
          this.config.caliperMm = nextMm;
          this.applyConfigToScene(false);
          this.callbacks.onDragCaliperMm(nextMm);
        }
      }
      return;
    }

    if (this.dragTarget === 'thimble') {
      // Dragging DOWN rotates thimble front face downward -> unscrews right -> increases d
      const dyPx = e.clientY - this.dragStartClientY;
      // 180 px vertical drag = 0.500 mm (1 full thimble turn); Shift slows for 0.001 mm precision
      const mmPerPx = e.shiftKey ? 0.0005 : 0.0028;
      const rawMm = Math.max(
        MICROMETER_MIN_MM,
        Math.min(MICROMETER_MAX_MM, this.dragStartMm + dyPx * mmPerPx)
      );
      const nextMm = quantizeMicrometerMm(rawMm);
      if (Math.abs(nextMm - this.config.micrometerMm) > 1e-6) {
        this.config.micrometerMm = nextMm;
        this.applyConfigToScene(false);
        this.callbacks.onDragMicrometerMm(nextMm);
      }
      return;
    }

    // Hover feedback
    const hit = this.hitTestDraggable(e);
    if (hit !== this.hoveredTarget) {
      this.hoveredTarget = hit;
      this.stage.renderer.domElement.style.cursor =
        hit === 'vernier'
          ? 'ew-resize'
          : hit === 'thimble'
            ? 'ns-resize'
            : 'grab';
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (this.dragTarget !== 'none') {
      this.dragTarget = 'none';
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor =
        this.hoveredTarget === 'vernier'
          ? 'ew-resize'
          : this.hoveredTarget === 'thimble'
            ? 'ns-resize'
            : 'grab';
      try {
        this.stage.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  private onResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
    this.cameraRig.controls.addEventListener('start', () => {
      this.customCamTransition = null;
    });
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.customCamTransition) {
      this.customCamTransition.progress = Math.min(
        1,
        this.customCamTransition.progress + dt * 2.9
      );
      const t = this.customCamTransition.progress;
      const ease = 1 - Math.pow(1 - t, 3);
      this.stage.camera.position.lerpVectors(
        this.customCamTransition.fromPos,
        this.customCamTransition.toPos,
        ease
      );
      this.cameraRig.controls.target.lerpVectors(
        this.customCamTransition.fromTarget,
        this.customCamTransition.toTarget,
        ease
      );
      if (t >= 1) this.customCamTransition = null;
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.ownedTextures.forEach((tex) => tex.dispose());
    this.ownedTextures = [];
    this.vernierTextures.clear();

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
