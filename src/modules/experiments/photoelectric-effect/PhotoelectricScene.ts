import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { solvePhotoelectric } from './physics';
import {
  createMicroammeterDialTexture,
  createPhotoelectricNameplateTexture,
  createRheostatCoilTexture,
  createRheostatScaleTexture,
  createVoltmeterDialTexture,
} from './textures';
import {
  getCathodeMetal,
  MAX_CURRENT_UA,
  MAX_VOLTAGE_V,
  MIN_VOLTAGE_V,
  PHOTOELECTRIC_CAMERA_PRESETS,
  PhotoelectricCameraPresetId,
  PhotoelectricConfig,
  PhotoelectricTelemetry,
} from './types';

export interface PhotoelectricLabels {
  cathodeK: ProjectedPoint;
  anodeA: ProjectedPoint;
  lampLabel: ProjectedPoint;
  rheostatLabel: ProjectedPoint;
  ammeterLabel: ProjectedPoint;
}

export interface PhotoelectricCallbacks {
  onTelemetry: (telemetry: PhotoelectricTelemetry) => void;
  onLabels: (labels: PhotoelectricLabels) => void;
  onConfigDrag: (patch: Partial<PhotoelectricConfig>) => void;
}

interface ElectronParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  mesh: THREE.Mesh;
  halo: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshBasicMaterial;
}

const TUBE_CENTER_Y = 2.08;
const TUBE_CENTER_Z = -0.22;
const CATHODE_EMIT_X = -0.78;
const ANODE_COLLECT_X = 0.86;
const ELECTRODE_GAP = ANODE_COLLECT_X - CATHODE_EMIT_X;
const V_UNIT = 1.95; // world units/s per sqrt(eV)

const RHEOSTAT_Z = 1.24;
const RHEOSTAT_HALF_SPAN = 1.48; // x in [-1.48, +1.48] maps linearly to [-4V, +4V]

function voltageToRheostatX(voltageV: number): number {
  const frac = (voltageV - MIN_VOLTAGE_V) / (MAX_VOLTAGE_V - MIN_VOLTAGE_V);
  return -RHEOSTAT_HALF_SPAN + frac * (RHEOSTAT_HALF_SPAN * 2);
}

function rheostatXToVoltage(x: number): number {
  const clamped = Math.max(-RHEOSTAT_HALF_SPAN, Math.min(RHEOSTAT_HALF_SPAN, x));
  const frac = (clamped + RHEOSTAT_HALF_SPAN) / (RHEOSTAT_HALF_SPAN * 2);
  const raw = MIN_VOLTAGE_V + frac * (MAX_VOLTAGE_V - MIN_VOLTAGE_V);
  return Math.round(raw * 20) / 20; // 0.05 V steps
}

function createCurvedWire(
  points: [number, number, number][],
  colorHex: number,
  radius = 0.024
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
  );
  const geo = new THREE.TubeGeometry(curve, 32, radius, 10, false);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.45,
    metalness: 0.12,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

export class PhotoelectricScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: PhotoelectricConfig;
  private telemetry: PhotoelectricTelemetry;
  private callbacks: PhotoelectricCallbacks;

  private animFrameId = 0;
  private lastTime = performance.now();
  private disposed = false;

  // Dynamic 3D references
  private cathodeMat!: THREE.MeshStandardMaterial;
  private cathodeGlowMat!: THREE.MeshBasicMaterial;
  private beamMat!: THREE.MeshBasicMaterial;
  private beamInnerMat!: THREE.MeshBasicMaterial;
  private beamGroup!: THREE.Group;
  private lampLensMat!: THREE.MeshStandardMaterial;
  private lampIndicatorMat!: THREE.MeshStandardMaterial;
  private lampPointLight!: THREE.PointLight;

  private eFieldGroup!: THREE.Group;
  private eFieldMat!: THREE.MeshStandardMaterial;

  private rheostatSliderGroup!: THREE.Group;
  private rheostatHandleMat!: THREE.MeshStandardMaterial;
  private ammeterNeedlePivot!: THREE.Group;
  private voltmeterNeedlePivot!: THREE.Group;
  private displayCurrentUa = 0;
  private displayVoltageV = 0;

  // Interactive hit meshes
  private lampHitMeshes: THREE.Object3D[] = [];
  private sliderHitMeshes: THREE.Object3D[] = [];

  // Electron particle pool
  private particles: ElectronParticle[] = [];
  private spawnAccumulator = 0;

  // Pointer interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.95);
  private dragIntersect = new THREE.Vector3();
  private isDraggingRheostat = false;
  private pointerDownOnCanvas = false;
  private pointerDownPos = new THREE.Vector2();
  private hoveredTarget: 'none' | 'lamp' | 'slider' = 'none';

  // Projected label anchor points
  private readonly anchorCathode = new THREE.Vector3(-0.92, TUBE_CENTER_Y + 0.96, TUBE_CENTER_Z);
  private readonly anchorAnode = new THREE.Vector3(0.92, TUBE_CENTER_Y + 0.96, TUBE_CENTER_Z);
  private readonly anchorLamp = new THREE.Vector3(2.58, 3.68, 0.56);
  private readonly anchorRheostat = new THREE.Vector3(0, 1.08, RHEOSTAT_Z + 0.25);
  private readonly anchorAmmeter = new THREE.Vector3(3.02, 1.88, -0.15);

  constructor(
    container: HTMLElement,
    initialConfig: PhotoelectricConfig,
    callbacks: PhotoelectricCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.telemetry = solvePhotoelectric(this.config);
    this.displayCurrentUa = this.telemetry.currentUa;
    this.displayVoltageV = this.config.voltageV;
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 9.5,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      PHOTOELECTRIC_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.6,
        maxDistance: 24,
        minHorizontalHalfSpan: 4.9,
      }
    );

    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    this.buildBaseAndNameplate(maxAniso);
    this.buildPhototube();
    this.buildLightEmitter();
    this.buildRheostat(maxAniso);
    this.buildMeters(maxAniso);
    this.buildConnectingWires();
    this.buildElectricFieldIndicator();
    this.buildElectronPool();

    this.syncVisualState();
    this.bindEvents();

    // Emit initial telemetry once scene is ready
    this.callbacks.onTelemetry(this.telemetry);

    this.lastTime = performance.now();
    this.animate();
  }

  private buildBaseAndNameplate(maxAniso: number): void {
    const baseGroup = new THREE.Group();

    // Main matte anodized lab bench chassis
    const chassisGeo = new RoundedBoxGeometry(8.5, 0.42, 4.15, 4, 0.06);
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.42,
      metalness: 0.15,
    });
    const chassis = new THREE.Mesh(chassisGeo, chassisMat);
    chassis.position.set(0, 0.27, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    baseGroup.add(chassis);

    // Subtle dark recessed top deck inlay
    const deckGeo = new RoundedBoxGeometry(8.15, 0.03, 3.8, 3, 0.02);
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.55,
      metalness: 0.06,
    });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(0, 0.485, 0);
    deck.receiveShadow = true;
    baseGroup.add(deck);

    // Four dark rubber anti-slip feet
    const footGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.06, 20);
    const footMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.85,
    });
    const footOffsets: [number, number][] = [
      [-3.8, -1.7],
      [3.8, -1.7],
      [-3.8, 1.7],
      [3.8, 1.7],
    ];
    footOffsets.forEach(([fx, fz]) => {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.03, fz);
      baseGroup.add(foot);
    });

    // Dedicated 3D Nameplate on front center (1:1 aspect ratio, title ONLY)
    const plateW = 2.05;
    const plateH = 0.26;
    const plateTex = createPhotoelectricNameplateTexture(plateW, plateH, maxAniso);
    const plateSideMat = new THREE.MeshStandardMaterial({
      color: 0x1f2631,
      roughness: 0.4,
      metalness: 0.35,
    });
    const plateFrontMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.36,
      metalness: 0.18,
    });
    const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(plateW, plateH, 0.03), [
      plateSideMat,
      plateSideMat,
      plateSideMat,
      plateSideMat,
      plateFrontMat,
      plateSideMat,
    ]);
    plateMesh.position.set(0, 0.27, 2.085);
    baseGroup.add(plateMesh);

    this.stage.scene.add(baseGroup);
  }

  private buildPhototube(): void {
    const tubeGroup = new THREE.Group();
    tubeGroup.position.set(0, TUBE_CENTER_Y, TUBE_CENTER_Z);

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.26,
      metalness: 0.82,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.38,
      metalness: 0.65,
    });
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.05,
    });

    // Insulated pedestal supports at left and right ends of the quartz tube
    [-1.22, 1.22].forEach((px) => {
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.915, 0.042, 16, 48),
        darkMetalMat
      );
      collar.rotation.y = Math.PI / 2;
      collar.position.set(px, 0, 0);
      collar.castShadow = true;
      tubeGroup.add(collar);

      // Vertical support pillar from base deck (local y = 0.50 - TUBE_CENTER_Y = -1.58)
      const pillarH = 0.66;
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.11, pillarH, 20),
        steelMat
      );
      pillar.position.set(px, -0.92 - pillarH / 2, 0);
      pillar.castShadow = true;
      tubeGroup.add(pillar);

      const flange = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 0.08, 24),
        darkMetalMat
      );
      flange.position.set(px, 0.52 - TUBE_CENTER_Y, 0);
      tubeGroup.add(flange);
    });

    // Curved Metallic Cathode K (left side, concave surface facing +X)
    const metalSpec = getCathodeMetal(this.config.metalId);
    this.cathodeMat = new THREE.MeshStandardMaterial({
      color: metalSpec.metalColorHex,
      roughness: 0.22,
      metalness: 0.86,
      side: THREE.DoubleSide,
    });

    const cathodeRadius = 0.56;
    const cathodeHeight = 0.92;
    const cathodeArc = new THREE.CylinderGeometry(
      cathodeRadius,
      cathodeRadius,
      cathodeHeight,
      36,
      1,
      true,
      -Math.PI / 2 - 0.86,
      1.72
    );
    const cathodeMesh = new THREE.Mesh(cathodeArc, this.cathodeMat);
    cathodeMesh.position.set(-0.32, 0, 0); // inner apex at x = -0.32 - 0.56 = -0.88
    cathodeMesh.castShadow = true;
    tubeGroup.add(cathodeMesh);

    // Subtle illuminated light spot on Cathode K inner concave face
    this.cathodeGlowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.telemetry.spectralHex),
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowArc = new THREE.CylinderGeometry(
      cathodeRadius - 0.008,
      cathodeRadius - 0.008,
      0.66,
      28,
      1,
      true,
      -Math.PI / 2 - 0.62,
      1.24
    );
    const cathodeGlow = new THREE.Mesh(glowArc, this.cathodeGlowMat);
    cathodeGlow.position.set(-0.32, 0, 0);
    tubeGroup.add(cathodeGlow);

    // Cathode K mounting stem & ceramic insulator going left and down to base
    const kStemH = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.62, 16),
      steelMat
    );
    kStemH.rotation.z = Math.PI / 2;
    kStemH.position.set(-1.18, 0, 0);
    tubeGroup.add(kStemH);

    const kInsulator = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.22, 18),
      ceramicMat
    );
    kInsulator.rotation.z = Math.PI / 2;
    kInsulator.position.set(-1.52, 0, 0);
    tubeGroup.add(kInsulator);

    // Collecting Anode A (right side, precision ring + cross-wire collector)
    const anodeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.028, 16, 36),
      steelMat
    );
    anodeRing.rotation.y = Math.PI / 2;
    anodeRing.position.set(ANODE_COLLECT_X, 0, 0);
    tubeGroup.add(anodeRing);

    const crossBarV = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.54, 10),
      steelMat
    );
    crossBarV.position.set(ANODE_COLLECT_X, 0, 0);
    tubeGroup.add(crossBarV);

    const crossBarZ = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.54, 10),
      steelMat
    );
    crossBarZ.rotation.x = Math.PI / 2;
    crossBarZ.position.set(ANODE_COLLECT_X, 0, 0);
    tubeGroup.add(crossBarZ);

    // Anode A support stem & ceramic seal
    const aStemH = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.66, 16),
      steelMat
    );
    aStemH.rotation.z = Math.PI / 2;
    aStemH.position.set(1.20, 0, 0);
    tubeGroup.add(aStemH);

    const aInsulator = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.22, 18),
      ceramicMat
    );
    aInsulator.rotation.z = Math.PI / 2;
    aInsulator.position.set(1.52, 0, 0);
    tubeGroup.add(aInsulator);

    // Seamless blown-quartz vacuum envelope (CapsuleGeometry rotated horizontally)
    const quartzGeo = new THREE.CapsuleGeometry(0.90, 1.50, 24, 48);
    quartzGeo.rotateZ(Math.PI / 2);
    const quartzMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.20,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.9,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const quartzTube = new THREE.Mesh(quartzGeo, quartzMat);
    quartzTube.renderOrder = 3;
    tubeGroup.add(quartzTube);

    // Subtle glass vacuum seal tip on top-left
    const tipGeo = new THREE.ConeGeometry(0.075, 0.22, 16);
    const tipMesh = new THREE.Mesh(tipGeo, quartzMat);
    tipMesh.position.set(-0.55, 0.96, 0);
    tubeGroup.add(tipMesh);

    this.stage.scene.add(tubeGroup);
  }

  private buildLightEmitter(): void {
    const emitterPos = new THREE.Vector3(2.45, 3.22, 0.62);
    const cathodeTarget = new THREE.Vector3(-0.82, TUBE_CENTER_Y, TUBE_CENTER_Z);

    // Articulated dark anodized optical stand rising from base deck
    const standGroup = new THREE.Group();
    const standMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.36,
      metalness: 0.62,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.85,
    });

    const baseMount = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.1, 24),
      standMat
    );
    baseMount.position.set(emitterPos.x, 0.54, emitterPos.z);
    standGroup.add(baseMount);

    const postH = emitterPos.y - 0.56;
    const verticalPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.065, postH, 20),
      chromeMat
    );
    verticalPost.position.set(emitterPos.x, 0.56 + postH / 2, emitterPos.z);
    verticalPost.castShadow = true;
    standGroup.add(verticalPost);

    const clampJoint = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 18, 18),
      standMat
    );
    clampJoint.position.copy(emitterPos);
    standGroup.add(clampJoint);
    this.stage.scene.add(standGroup);

    // Clickable Monochromatic Lamp Head aimed directly at Cathode K
    const lampHead = new THREE.Group();
    lampHead.position.copy(emitterPos);
    lampHead.lookAt(cathodeTarget);

    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.32,
      metalness: 0.58,
    });

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.82, 28),
      housingMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.castShadow = true;
    lampHead.add(barrel);

    // Cooling fins around lamp barrel
    for (let i = -2; i <= 1; i++) {
      const fin = new THREE.Mesh(
        new THREE.TorusGeometry(0.275, 0.018, 10, 28),
        chromeMat
      );
      fin.position.z = i * 0.11 - 0.08;
      lampHead.add(fin);
    }

    // Aperture hood facing +Z (which lookAt aims at cathodeTarget)
    const hood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.25, 0.22, 28, 1, true),
      housingMat
    );
    hood.rotation.x = Math.PI / 2;
    hood.position.z = 0.48;
    lampHead.add(hood);

    // Glowing optical exit lens
    this.lampLensMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.telemetry.spectralHex),
      emissive: new THREE.Color(this.telemetry.spectralHex),
      emissiveIntensity: 1.6,
      roughness: 0.15,
      metalness: 0.1,
    });
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.20, 28),
      this.lampLensMat
    );
    lens.position.z = 0.415;
    lampHead.add(lens);

    // Power indicator ring on rear of lamp housing
    this.lampIndicatorMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const powerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.018, 10, 24),
      this.lampIndicatorMat
    );
    powerRing.position.z = -0.415;
    lampHead.add(powerRing);

    this.lampHitMeshes.push(barrel, hood, lens, powerRing);
    this.stage.scene.add(lampHead);

    // Volumetric spectral light beam from lamp lens straight onto Cathode K
    const lensWorld = emitterPos
      .clone()
      .add(cathodeTarget.clone().sub(emitterPos).normalize().multiplyScalar(0.45));
    const beamVec = cathodeTarget.clone().sub(lensWorld);
    const beamLen = beamVec.length();

    this.beamGroup = new THREE.Group();
    this.beamGroup.position.copy(lensWorld);
    this.beamGroup.lookAt(cathodeTarget);

    this.beamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.telemetry.spectralHex),
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerConeGeo = new THREE.CylinderGeometry(0.36, 0.16, beamLen, 28, 1, true);
    outerConeGeo.rotateX(Math.PI / 2);
    outerConeGeo.translate(0, 0, beamLen / 2);
    const outerCone = new THREE.Mesh(outerConeGeo, this.beamMat);
    outerCone.renderOrder = 2;
    this.beamGroup.add(outerCone);

    this.beamInnerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.telemetry.spectralHex),
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerConeGeo = new THREE.CylinderGeometry(0.19, 0.09, beamLen, 20, 1, true);
    innerConeGeo.rotateX(Math.PI / 2);
    innerConeGeo.translate(0, 0, beamLen / 2);
    const innerCone = new THREE.Mesh(innerConeGeo, this.beamInnerMat);
    innerCone.renderOrder = 2;
    this.beamGroup.add(innerCone);

    this.stage.scene.add(this.beamGroup);

    // Soft colored point light right in front of Cathode K for realistic spectral glow
    this.lampPointLight = new THREE.PointLight(
      new THREE.Color(this.telemetry.spectralHex),
      1.2,
      4.2
    );
    this.lampPointLight.position.set(-0.45, TUBE_CENTER_Y + 0.12, TUBE_CENTER_Z + 0.22);
    this.stage.scene.add(this.lampPointLight);
  }

  private buildRheostat(maxAniso: number): void {
    const rheoGroup = new THREE.Group();
    rheoGroup.position.set(0, 0.50, RHEOSTAT_Z);

    const endBracketMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.36,
      metalness: 0.62,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.88,
    });

    // End brackets
    [-1.66, 1.66].forEach((bx) => {
      const bracket = new THREE.Mesh(
        new RoundedBoxGeometry(0.16, 0.56, 0.44, 3, 0.025),
        endBracketMat
      );
      bracket.position.set(bx, 0.28, 0);
      bracket.castShadow = true;
      rheoGroup.add(bracket);
    });

    // Coiled ceramic resistance drum
    const coilR = 0.16;
    const coilLen = 3.16;
    const coilTex = createRheostatCoilTexture(coilR, coilLen, maxAniso);
    const coilMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(coilR, coilR, coilLen, 28),
      new THREE.MeshStandardMaterial({
        map: coilTex,
        roughness: 0.42,
        metalness: 0.52,
      })
    );
    coilMesh.rotation.z = Math.PI / 2;
    coilMesh.position.set(0, 0.24, 0);
    coilMesh.castShadow = true;
    rheoGroup.add(coilMesh);

    // Top chrome slide rod
    const topRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 3.36, 16),
      chromeMat
    );
    topRod.rotation.z = Math.PI / 2;
    topRod.position.set(0, 0.49, 0);
    rheoGroup.add(topRod);

    // Calibrated front scale plate (-4V .. +4V) with 1:1 aspect ratio
    const scaleW = 3.24;
    const scaleH = 0.22;
    const scaleTex = createRheostatScaleTexture(scaleW, scaleH, maxAniso);
    const scalePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(scaleW, scaleH),
      new THREE.MeshStandardMaterial({
        map: scaleTex,
        roughness: 0.4,
        metalness: 0.05,
      })
    );
    scalePlane.position.set(0, 0.13, 0.25);
    scalePlane.rotation.x = -0.32;
    rheoGroup.add(scalePlane);

    // Draggable 3D Sliding Wiper Knob
    this.rheostatSliderGroup = new THREE.Group();
    this.rheostatSliderGroup.position.set(
      voltageToRheostatX(this.config.voltageV),
      0.49,
      0
    );

    this.rheostatHandleMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.28,
      metalness: 0.35,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.26,
      metalness: 0.8,
    });

    const knobTop = new THREE.Mesh(
      new RoundedBoxGeometry(0.32, 0.18, 0.34, 3, 0.04),
      this.rheostatHandleMat
    );
    knobTop.position.set(0, 0.10, 0);
    knobTop.castShadow = true;
    this.rheostatSliderGroup.add(knobTop);

    // Brass contact brush hugging the coil
    const brush = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.24, 0.18),
      brassMat
    );
    brush.position.set(0, -0.10, 0);
    this.rheostatSliderGroup.add(brush);

    // Crisp red pointer needle on front of slider pointing down to scale
    const pointer = new THREE.Mesh(
      new THREE.ConeGeometry(0.036, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.3 })
    );
    pointer.rotation.x = Math.PI;
    pointer.position.set(0, -0.14, 0.21);
    this.rheostatSliderGroup.add(pointer);

    this.sliderHitMeshes.push(knobTop, brush);
    rheoGroup.add(this.rheostatSliderGroup);

    this.stage.scene.add(rheoGroup);
  }

  private buildMeters(maxAniso: number): void {
    const buildSingleMeter = (
      xPos: number,
      yRot: number,
      dialTex: THREE.CanvasTexture,
      needleColor: number
    ): THREE.Group => {
      const meterGroup = new THREE.Group();
      meterGroup.position.set(xPos, 0.50, -0.18);
      meterGroup.rotation.y = yRot;

      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.36,
        metalness: 0.32,
      });

      // Angled laboratory desktop meter housing
      const housing = new THREE.Mesh(
        new RoundedBoxGeometry(1.52, 1.18, 0.72, 4, 0.06),
        bodyMat
      );
      housing.position.set(0, 0.59, 0);
      housing.rotation.x = -0.22;
      housing.castShadow = true;
      housing.receiveShadow = true;
      meterGroup.add(housing);

      // Dial face (strictly matching 1.32 x 0.96 world aspect ratio)
      const dialW = 1.32;
      const dialH = 0.96;
      const dialGroup = new THREE.Group();
      dialGroup.position.set(0, 0.62, 0.365);
      dialGroup.rotation.x = -0.22;

      const dialFace = new THREE.Mesh(
        new THREE.PlaneGeometry(dialW, dialH),
        new THREE.MeshStandardMaterial({
          map: dialTex,
          roughness: 0.42,
          metalness: 0.02,
        })
      );
      dialGroup.add(dialFace);

      // Pivoting analog needle (pivot near bottom center matching dial arc center cy = 0.88 * H)
      const needlePivot = new THREE.Group();
      needlePivot.position.set(0, -dialH * 0.38, 0.015);

      const needleMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.62, 0.01),
        new THREE.MeshStandardMaterial({ color: needleColor, roughness: 0.3 })
      );
      needleMesh.position.set(0, 0.31, 0);
      needlePivot.add(needleMesh);

      const pivotCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.025, 16),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.5 })
      );
      pivotCap.rotation.x = Math.PI / 2;
      needlePivot.add(pivotCap);

      dialGroup.add(needlePivot);
      meterGroup.add(dialGroup);

      // Binding posts (terminals) on base front of meter
      [-0.36, 0.36].forEach((tx, idx) => {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.055, 0.14, 16),
          new THREE.MeshStandardMaterial({
            color: idx === 0 ? 0x1e293b : 0xdc2626,
            roughness: 0.35,
          })
        );
        post.position.set(tx, 0.07, 0.52);
        meterGroup.add(post);
      });

      this.stage.scene.add(meterGroup);
      return needlePivot;
    };

    const voltDialTex = createVoltmeterDialTexture(1.32, 0.96, maxAniso);
    const ampDialTex = createMicroammeterDialTexture(1.32, 0.96, maxAniso);

    this.voltmeterNeedlePivot = buildSingleMeter(-3.02, 0.22, voltDialTex, 0x0f172a);
    this.ammeterNeedlePivot = buildSingleMeter(3.02, -0.22, ampDialTex, 0xe11d48);
  }

  private buildConnectingWires(): void {
    // Neat lab jumper wires connecting Cathode K, Anode A, Voltmeter, Microammeter, and Rheostat
    const wires = [
      // Cathode K seal -> Voltmeter left terminal
      createCurvedWire(
        [
          [-1.58, TUBE_CENTER_Y, TUBE_CENTER_Z],
          [-2.02, 1.55, TUBE_CENTER_Z + 0.15],
          [-2.35, 0.65, 0.22],
          [-2.75, 0.58, 0.35],
        ],
        0x2563eb
      ),
      // Anode A seal -> Microammeter positive terminal
      createCurvedWire(
        [
          [1.58, TUBE_CENTER_Y, TUBE_CENTER_Z],
          [2.05, 1.55, TUBE_CENTER_Z + 0.15],
          [2.42, 0.68, 0.20],
          [2.72, 0.58, 0.34],
        ],
        0xdc2626
      ),
      // Voltmeter -> Rheostat left bracket
      createCurvedWire(
        [
          [-2.68, 0.56, 0.42],
          [-2.35, 0.54, 1.02],
          [-1.68, 0.68, RHEOSTAT_Z],
        ],
        0x334155
      ),
      // Microammeter -> Rheostat right bracket
      createCurvedWire(
        [
          [2.68, 0.56, 0.42],
          [2.35, 0.54, 1.02],
          [1.68, 0.68, RHEOSTAT_Z],
        ],
        0x334155
      ),
    ];

    wires.forEach((w) => this.stage.scene.add(w));
  }

  private buildElectricFieldIndicator(): void {
    this.eFieldGroup = new THREE.Group();
    this.eFieldGroup.position.set(0.04, TUBE_CENTER_Y + 0.56, TUBE_CENTER_Z);

    this.eFieldMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      roughness: 0.3,
      metalness: 0.15,
      transparent: true,
      opacity: 0.72,
    });

    // Horizontal arrow shaft + cone head (points +X by default, rotated 180 deg when reversed)
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.78, 12),
      this.eFieldMat
    );
    shaft.rotation.z = -Math.PI / 2;
    shaft.position.x = -0.08;

    const head = new THREE.Mesh(
      new THREE.ConeGeometry(0.065, 0.19, 14),
      this.eFieldMat
    );
    head.rotation.z = -Math.PI / 2;
    head.position.x = 0.40;

    this.eFieldGroup.add(shaft, head);
    this.stage.scene.add(this.eFieldGroup);
  }

  private buildElectronPool(): void {
    const coreGeo = new THREE.SphereGeometry(0.044, 14, 14);
    const haloGeo = new THREE.SphereGeometry(0.092, 12, 12);

    const poolSize = 54;
    for (let i = 0; i < poolSize; i++) {
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.5,
        roughness: 0.18,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(coreGeo, coreMat);
      const halo = new THREE.Mesh(haloGeo, haloMat);
      mesh.add(halo);
      mesh.visible = false;
      this.stage.scene.add(mesh);

      this.particles.push({
        active: false,
        x: CATHODE_EMIT_X,
        y: TUBE_CENTER_Y,
        z: TUBE_CENTER_Z,
        vx: 0,
        vy: 0,
        vz: 0,
        mesh,
        halo,
        coreMat,
        haloMat,
      });
    }
  }

  private spawnElectron(): void {
    const slot = this.particles.find((p) => !p.active);
    if (!slot) return;

    const eKm = this.telemetry.maxKineticEv;
    if (eKm <= 1e-5) return;

    // Sample initial kinetic energy from [0.18 * E_km, E_km]
    // Bias slightly toward higher energies so fastest electrons clearly probe U_c!
    const uRand = Math.random();
    const frac = 0.18 + 0.82 * Math.pow(uRand, 0.72);
    const ek0 = eKm * frac;

    const angle = (Math.random() - 0.5) * 0.95;
    const yOff = (Math.random() - 0.5) * 0.56;
    const zOff = Math.sin(angle) * 0.34;

    slot.active = true;
    slot.x = CATHODE_EMIT_X + (1 - Math.cos(angle)) * 0.14;
    slot.y = TUBE_CENTER_Y + yOff;
    slot.z = TUBE_CENTER_Z + zOff;

    slot.vx = V_UNIT * Math.sqrt(ek0);
    // Gentle focusing toward Anode A center
    slot.vy = -yOff * 0.38 + (Math.random() - 0.5) * 0.18;
    slot.vz = -zOff * 0.38 + (Math.random() - 0.5) * 0.18;

    slot.coreMat.color.setHex(0x38bdf8);
    slot.coreMat.emissive.setHex(0x0284c7);
    slot.haloMat.color.setHex(0x7dd3fc);
    slot.mesh.position.set(slot.x, slot.y, slot.z);
    slot.mesh.visible = true;
  }

  private updateElectrons(dt: number): void {
    // Emit new photoelectrons strictly when lampOn && E_photon > W_0
    if (this.telemetry.isEmitting) {
      const ratePerSec = 8 + 30 * this.config.intensity;
      this.spawnAccumulator += dt * ratePerSec;
      while (this.spawnAccumulator >= 1) {
        this.spawnAccumulator -= 1;
        this.spawnElectron();
      }
    } else {
      this.spawnAccumulator = 0;
    }

    // Exact uniform electric field acceleration a_x = (V_UNIT^2 / (2 * GAP)) * U
    const ax = ((V_UNIT * V_UNIT) / (2 * ELECTRODE_GAP)) * this.config.voltageV;

    for (const p of this.particles) {
      if (!p.active) continue;

      const vxNext = p.vx + ax * dt;
      p.x += 0.5 * (p.vx + vxNext) * dt;
      p.vx = vxNext;

      p.y += p.vy * dt;
      p.z += p.vz * dt;

      // Subtle focusing force toward axis when accelerating
      if (this.config.voltageV > 0) {
        p.vy += (TUBE_CENTER_Y - p.y) * 1.1 * dt;
        p.vz += (TUBE_CENTER_Z - p.z) * 1.1 * dt;
      }

      // Color cue when electron decelerates and turns back under reverse voltage!
      if (p.vx < -0.02) {
        p.coreMat.color.setHex(0xfb7185);
        p.coreMat.emissive.setHex(0xe11d48);
        p.haloMat.color.setHex(0xfda4af);
      }

      const radialDist = Math.hypot(p.y - TUBE_CENTER_Y, p.z - TUBE_CENTER_Z);
      const hitAnode = p.x >= ANODE_COLLECT_X;
      const returnedToCathode = p.x <= CATHODE_EMIT_X - 0.05 && p.vx < 0;
      const hitWall = radialDist > 0.78;

      if (hitAnode || returnedToCathode || hitWall) {
        p.active = false;
        p.mesh.visible = false;
      } else {
        p.mesh.position.set(p.x, p.y, p.z);
      }
    }
  }

  private syncVisualState(): void {
    const metal = getCathodeMetal(this.config.metalId);
    this.cathodeMat.color.setHex(metal.metalColorHex);

    const specColor = new THREE.Color(this.telemetry.spectralHex);
    const activeIntensity = this.config.lampOn ? this.config.intensity : 0;

    // Update spectral beam & cathode glow
    this.beamGroup.visible = this.config.lampOn;
    this.beamMat.color.copy(specColor);
    this.beamMat.opacity = 0.10 + 0.22 * activeIntensity;
    this.beamInnerMat.color.copy(specColor);
    this.beamInnerMat.opacity = 0.16 + 0.30 * activeIntensity;

    this.cathodeGlowMat.color.copy(specColor);
    this.cathodeGlowMat.opacity = this.config.lampOn ? 0.18 + 0.42 * activeIntensity : 0;

    this.lampLensMat.color.copy(this.config.lampOn ? specColor : new THREE.Color(0x334155));
    this.lampLensMat.emissive.copy(specColor);
    this.lampLensMat.emissiveIntensity = this.config.lampOn ? 0.8 + 1.4 * activeIntensity : 0;

    this.lampIndicatorMat.color.setHex(this.config.lampOn ? 0x10b981 : 0x64748b);
    this.lampIndicatorMat.emissive.setHex(this.config.lampOn ? 0x10b981 : 0x000000);
    this.lampIndicatorMat.emissiveIntensity = this.config.lampOn ? 1.5 : 0;

    this.lampPointLight.color.copy(specColor);
    this.lampPointLight.intensity = this.config.lampOn ? 0.45 + 1.35 * activeIntensity : 0;

    // Update 3D rheostat slider position
    const sliderX = voltageToRheostatX(this.config.voltageV);
    this.rheostatSliderGroup.position.x = sliderX;
    this.anchorRheostat.x = sliderX;

    // Update Electric Field / Force direction indicator
    const absU = Math.abs(this.config.voltageV);
    this.eFieldGroup.visible = this.config.showEField && absU > 0.04;
    if (this.eFieldGroup.visible) {
      // Arrow shows electrostatic force direction on electrons: +X when U > 0 (accelerating), -X when U < 0 (retarding)
      const isAccelerating = this.config.voltageV > 0;
      this.eFieldGroup.rotation.y = isAccelerating ? 0 : Math.PI;
      this.eFieldMat.color.setHex(isAccelerating ? 0x059669 : 0xe11d48);
      const s = 0.65 + 0.35 * Math.min(1, absU / 3.0);
      this.eFieldGroup.scale.set(s, 1, 1);
    }
  }

  private updateAnalogNeedles(dt: number): void {
    const smooth = 1 - Math.exp(-dt * 12);
    this.displayCurrentUa += (this.telemetry.currentUa - this.displayCurrentUa) * smooth;
    this.displayVoltageV += (this.config.voltageV - this.displayVoltageV) * smooth;

    // Arc spans from -0.82*PI to -0.18*PI -> relative to vertical (+Y = -0.5*PI), angle is +/- 0.32*PI
    const maxDeflect = Math.PI * 0.32;

    const ampFrac = Math.max(0, Math.min(1, this.displayCurrentUa / MAX_CURRENT_UA));
    this.ammeterNeedlePivot.rotation.z = maxDeflect - ampFrac * (maxDeflect * 2);

    const voltFrac = Math.max(-1, Math.min(1, this.displayVoltageV / MAX_VOLTAGE_V));
    this.voltmeterNeedlePivot.rotation.z = -voltFrac * maxDeflect;
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.pointerDownPos.set(e.clientX, e.clientY);

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    const sliderHits = this.raycaster.intersectObjects(this.sliderHitMeshes, false);
    if (sliderHits.length > 0) {
      this.isDraggingRheostat = true;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.rheostatHandleMat.emissive.setHex(0x1d4ed8);
      this.rheostatHandleMat.emissiveIntensity = 0.35;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);

    if (this.isDraggingRheostat) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
        const newV = rheostatXToVoltage(this.dragIntersect.x);
        if (Math.abs(newV - this.config.voltageV) > 1e-4) {
          this.config.voltageV = newV;
          this.telemetry = solvePhotoelectric(this.config);
          this.syncVisualState();
          this.callbacks.onTelemetry(this.telemetry);
          this.callbacks.onConfigDrag({ voltageV: newV });
        }
      }
      return;
    }

    // Hover feedback for lamp & rheostat slider
    const sliderHits = this.raycaster.intersectObjects(this.sliderHitMeshes, false);
    if (sliderHits.length > 0) {
      this.hoveredTarget = 'slider';
      this.stage.renderer.domElement.style.cursor = 'grab';
      this.rheostatHandleMat.emissive.setHex(0x2563eb);
      this.rheostatHandleMat.emissiveIntensity = 0.22;
      return;
    }

    if (this.hoveredTarget === 'slider') {
      this.rheostatHandleMat.emissive.setHex(0x000000);
      this.rheostatHandleMat.emissiveIntensity = 0;
    }

    const lampHits = this.raycaster.intersectObjects(this.lampHitMeshes, false);
    if (lampHits.length > 0) {
      this.hoveredTarget = 'lamp';
      this.stage.renderer.domElement.style.cursor = 'pointer';
    } else {
      this.hoveredTarget = 'none';
      this.stage.renderer.domElement.style.cursor = 'default';
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const wasDownOnCanvas = this.pointerDownOnCanvas;
    this.pointerDownOnCanvas = false;

    if (this.isDraggingRheostat) {
      this.isDraggingRheostat = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'grab';
      this.rheostatHandleMat.emissive.setHex(0x000000);
      this.rheostatHandleMat.emissiveIntensity = 0;
      return;
    }

    if (!wasDownOnCanvas) return;

    const moveDist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (moveDist > 6) return;

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    const lampHits = this.raycaster.intersectObjects(this.lampHitMeshes, false);
    if (lampHits.length > 0) {
      const nextLampOn = !this.config.lampOn;
      this.config.lampOn = nextLampOn;
      this.telemetry = solvePhotoelectric(this.config);
      this.syncVisualState();
      this.callbacks.onTelemetry(this.telemetry);
      this.callbacks.onConfigDrag({ lampOn: nextLampOn });
    }
  };

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
  }

  public updateConfig(nextConfig: PhotoelectricConfig): void {
    this.config = { ...nextConfig };
    this.telemetry = solvePhotoelectric(this.config);
    this.syncVisualState();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setCameraPreset(presetId: PhotoelectricCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    this.callbacks.onLabels({
      cathodeK: projectWorldToScreen(this.anchorCathode, cam, el),
      anodeA: projectWorldToScreen(this.anchorAnode, cam, el),
      lampLabel: projectWorldToScreen(this.anchorLamp, cam, el),
      rheostatLabel: projectWorldToScreen(this.anchorRheostat, cam, el),
      ammeterLabel: projectWorldToScreen(this.anchorAmmeter, cam, el),
    });
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.animFrameId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.04, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.cameraRig.update(dt);
    this.updateElectrons(dt);
    this.updateAnalogNeedles(dt);

    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
