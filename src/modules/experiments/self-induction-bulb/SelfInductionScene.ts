import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  SIM_DURATION_S,
  solveSelfInduction,
  SWITCH_CLOSE_T,
  SWITCH_OPEN_T,
} from './physics';
import {
  createBaseNameplateTexture,
  createBatteryPanelTexture,
  createBreadboardDeckTexture,
  createBulbHaloTexture,
  createSilkscreenLabelTexture,
} from './textures';
import {
  SELF_INDUCTION_CAMERA_PRESETS,
  SelfInductionCameraPresetId,
  SelfInductionConfig,
  SelfInductionTelemetry,
} from './types';

const DECK_Y = 0.28;
const WIRE_Y = DECK_Y + 0.11;
const BUS_X = 2.65;
const BOTTOM_Z = 1.4;
const MID_Z = 0.05;
const BACK_Z = -1.28;

export interface SelfInductionLabels {
  switchLabel: ProjectedPoint;
  coilLabel: ProjectedPoint;
  bulbALabel: ProjectedPoint;
  bulbBLabel: ProjectedPoint;
}

export interface SelfInductionCallbacks {
  onTelemetry: (telemetry: SelfInductionTelemetry) => void;
  onLabels: (labels: SelfInductionLabels) => void;
  onPlaybackChange: (playing: boolean) => void;
}

interface BulbRig {
  group: THREE.Group;
  updateGlow: (brightnessRatio: number) => void;
}

interface InductorRig {
  group: THREE.Group;
  updateFlux: (normCurrent: number) => void;
}

interface FlowTrack {
  curve: THREE.CurvePath<THREE.Vector3>;
  length: number;
  markers: THREE.Mesh[];
  phase: number;
  material: THREE.MeshStandardMaterial;
}

function createPolylineCurve(points: [number, number, number][]): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 0; i < points.length - 1; i++) {
    const a = new THREE.Vector3(...points[i]);
    const b = new THREE.Vector3(...points[i + 1]);
    path.add(new THREE.LineCurve3(a, b));
  }
  return path;
}

function createWireMesh(
  points: [number, number, number][],
  colorHex: number,
  radius = 0.032
): THREE.Mesh {
  const path = createPolylineCurve(points);
  const segs = Math.max(18, points.length * 14);
  const geo = new THREE.TubeGeometry(path, segs, radius, 10, false);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.38,
    metalness: 0.22,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createBindingPost(colorHex = 0xd4a24c): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.095, 0.08, 18),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.28, metalness: 0.72 })
  );
  base.position.y = 0.04;
  const stud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.18, 16),
    new THREE.MeshStandardMaterial({ color: 0xe2b85b, roughness: 0.22, metalness: 0.85 })
  );
  stud.position.y = 0.13;
  const nut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.07, 16),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.65 })
  );
  nut.position.y = 0.21;
  g.add(base, stud, nut);
  return g;
}

export class SelfInductionScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: SelfInductionConfig;
  private callbacks: SelfInductionCallbacks;

  private timeS = 0;
  private playing = true;
  private speed = 0.5;
  private rafId = 0;
  private lastTs = 0;
  private lastUiEmitTs = 0;

  // Interactive 3D brass knife switch
  private knifeBladePivot = new THREE.Group();
  private switchHandleMat!: THREE.MeshStandardMaterial;
  private switchHitbox!: THREE.Mesh;
  private currentBladeAngle = 0.72;
  private switchHovered = false;

  // Pointer & click-safety state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownOnCanvas = false;
  private pointerDownPos = { x: 0, y: 0 };

  // Mode-specific 3D groups
  private cutoffGroup = new THREE.Group();
  private turnonGroup = new THREE.Group();

  // Active incandescent bulbs & inductor coils
  private cutoffBulb!: BulbRig;
  private cutoffInductor!: InductorRig;
  private turnonBulbA!: BulbRig;
  private turnonBulbB!: BulbRig;
  private turnonInductor!: InductorRig;

  // Animated current-direction tracks
  private cutoffMainTracks: FlowTrack[] = [];
  private cutoffBulbTrack!: FlowTrack;
  private cutoffCoilTrack!: FlowTrack;
  private turnonMainTracks: FlowTrack[] = [];
  private turnonBranchATrack!: FlowTrack;
  private turnonBranchBTrack!: FlowTrack;

  // 3D anchor points for floating glass pills
  private switchAnchor = new THREE.Vector3(1.45, DECK_Y + 0.92, BOTTOM_Z);
  private cutoffCoilAnchor = new THREE.Vector3(0, DECK_Y + 1.05, BACK_Z);
  private cutoffBulbAnchor = new THREE.Vector3(1.18, DECK_Y + 0.82, MID_Z + 0.12);
  private turnonCoilAnchor = new THREE.Vector3(1.15, DECK_Y + 1.05, BACK_Z);
  private turnonBulbAAnchor = new THREE.Vector3(-1.15, DECK_Y + 1.24, BACK_Z);
  private turnonBulbBAnchor = new THREE.Vector3(-1.72, DECK_Y + 0.78, MID_Z + 0.15);

  private upVec = new THREE.Vector3(0, 1, 0);
  private tmpPos = new THREE.Vector3();
  private tmpTan = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();

  constructor(
    container: HTMLElement,
    initialConfig: SelfInductionConfig,
    callbacks: SelfInductionCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 8,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      SELF_INDUCTION_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.2,
        maxDistance: 22,
        minHorizontalHalfSpan: 4.5,
      }
    );

    this.buildBaseBench();
    this.buildBatteryAndSwitch();
    this.buildCutoffCircuit();
    this.buildTurnonCircuit();
    this.syncModeVisibility();

    this.bindEvents();
    this.applyStateAtTime(this.timeS, true);

    this.lastTs = performance.now();
    this.animate(this.lastTs);
  }

  private get maxAniso(): number {
    return this.stage.renderer.capabilities.getMaxAnisotropy();
  }

  private buildBaseBench(): void {
    const group = new THREE.Group();

    // Brushed aluminum perimeter frame
    const chassis = new THREE.Mesh(
      new RoundedBoxGeometry(7.56, 0.26, 4.76, 4, 0.055),
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.36,
        metalness: 0.52,
      })
    );
    chassis.position.y = 0.14;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    group.add(chassis);

    // Phenolic breadboard deck with crisp 1:1 grid texture
    const deckW = 7.18;
    const deckD = 4.38;
    const deckTex = createBreadboardDeckTexture(deckW, deckD, this.maxAniso);
    const deck = new THREE.Mesh(
      new THREE.PlaneGeometry(deckW, deckD),
      new THREE.MeshStandardMaterial({
        map: deckTex,
        roughness: 0.68,
        metalness: 0.04,
      })
    );
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = DECK_Y - 0.008;
    deck.receiveShadow = true;
    group.add(deck);

    // Four matte rubber corner feet
    const footGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.04, 20);
    const footMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.85,
      metalness: 0.05,
    });
    const footCoords: [number, number][] = [
      [-3.35, -1.95],
      [3.35, -1.95],
      [-3.35, 1.95],
      [3.35, 1.95],
    ];
    for (const [fx, fz] of footCoords) {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.02, fz);
      group.add(foot);
    }

    // Dedicated front beveled 3D nameplate plaque (ONLY "自感现象实验台", 1:1 aspect ratio)
    const plaqueW = 2.45;
    const plaqueH = 0.21;
    const plaqueBacking = new THREE.Mesh(
      new RoundedBoxGeometry(plaqueW + 0.06, plaqueH + 0.04, 0.05, 3, 0.015),
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.35,
        metalness: 0.45,
      })
    );
    plaqueBacking.position.set(0, 0.145, 2.385);
    group.add(plaqueBacking);

    const plaqueTex = createBaseNameplateTexture(plaqueW, plaqueH, this.maxAniso);
    const plaqueFace = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.42,
        metalness: 0.15,
      })
    );
    plaqueFace.position.set(0, 0.145, 2.412);
    group.add(plaqueFace);

    this.stage.scene.add(group);
  }

  private addSilkscreenPlate(
    parent: THREE.Object3D,
    symbol: string,
    x: number,
    z: number,
    w = 0.56,
    h = 0.24,
    accentHex = '#0f172a'
  ): void {
    const tex = createSilkscreenLabelTexture(symbol, w, h, accentHex, this.maxAniso);
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.65,
        metalness: 0.02,
      })
    );
    plate.rotation.x = -Math.PI / 2;
    plate.position.set(x, DECK_Y + 0.002, z);
    parent.add(plate);
  }

  private buildBatteryAndSwitch(): void {
    const commonGroup = new THREE.Group();

    // --- DC Battery Pack (E) on bottom-left ---
    const batGroup = new THREE.Group();
    batGroup.position.set(-1.45, DECK_Y, BOTTOM_Z);

    const batBody = new THREE.Mesh(
      new RoundedBoxGeometry(1.56, 0.58, 0.72, 4, 0.045),
      new THREE.MeshStandardMaterial({
        color: '#2b3648',
        roughness: 0.44,
        metalness: 0.28,
      })
    );
    batBody.position.y = 0.29;
    batBody.castShadow = true;
    batBody.receiveShadow = true;
    batGroup.add(batBody);

    const panelW = 1.38;
    const panelH = 0.4;
    const panelTex = createBatteryPanelTexture(panelW, panelH, this.maxAniso);
    const panelFace = new THREE.Mesh(
      new THREE.PlaneGeometry(panelW, panelH),
      new THREE.MeshStandardMaterial({
        map: panelTex,
        roughness: 0.45,
        metalness: 0.12,
      })
    );
    panelFace.position.set(0, 0.29, 0.363);
    batGroup.add(panelFace);

    const posPost = createBindingPost(0xdc2626);
    posPost.position.set(-0.5, 0.56, 0);
    const negPost = createBindingPost(0x1e293b);
    negPost.position.set(0.5, 0.56, 0);
    batGroup.add(posPost, negPost);

    commonGroup.add(batGroup);

    // --- Interactive 3D Brass Knife Switch (S) on bottom-right ---
    const swGroup = new THREE.Group();
    swGroup.position.set(1.45, DECK_Y, BOTTOM_Z);

    const swBase = new THREE.Mesh(
      new RoundedBoxGeometry(1.42, 0.14, 0.68, 4, 0.03),
      new THREE.MeshStandardMaterial({
        color: '#3f4756',
        roughness: 0.55,
        metalness: 0.14,
      })
    );
    swBase.position.y = 0.07;
    swBase.castShadow = true;
    swBase.receiveShadow = true;
    swGroup.add(swBase);

    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d9a441',
      roughness: 0.24,
      metalness: 0.86,
    });

    // Left hinge post & right binding post
    const leftPost = createBindingPost(0xd9a441);
    leftPost.position.set(-0.48, 0.12, 0);
    const rightPost = createBindingPost(0xd9a441);
    rightPost.position.set(0.48, 0.12, 0);
    swGroup.add(leftPost, rightPost);

    // Hinge bracket on left
    const hingeBracket = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.24, 0.16),
      brassMat
    );
    hingeBracket.position.set(-0.34, 0.24, 0);
    hingeBracket.castShadow = true;
    swGroup.add(hingeBracket);

    // Twin jaw clips on right
    for (const dz of [-0.055, 0.055]) {
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.035), brassMat);
      jaw.position.set(0.36, 0.25, dz);
      jaw.castShadow = true;
      swGroup.add(jaw);
    }

    // Pivoted brass knife blade + turned bakelite insulated handle
    this.knifeBladePivot.position.set(-0.34, 0.28, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.045), brassMat);
    blade.position.set(0.42, 0, 0);
    blade.castShadow = true;

    this.switchHandleMat = new THREE.MeshStandardMaterial({
      color: '#9f1d2c',
      roughness: 0.32,
      metalness: 0.08,
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0,
    });
    const handleNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 0.14, 16),
      brassMat
    );
    handleNeck.rotation.z = -Math.PI / 2;
    handleNeck.position.set(0.89, 0, 0);

    const handleGrip = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.082, 0.24, 10, 20),
      this.switchHandleMat
    );
    handleGrip.rotation.z = -Math.PI / 2;
    handleGrip.position.set(1.1, 0, 0);
    handleGrip.castShadow = true;

    this.knifeBladePivot.add(blade, handleNeck, handleGrip);
    this.knifeBladePivot.rotation.z = this.currentBladeAngle;
    swGroup.add(this.knifeBladePivot);

    // Invisible generous click hitbox covering the entire knife switch
    this.switchHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 1.15, 0.95),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.switchHitbox.position.set(0.18, 0.55, 0);
    swGroup.add(this.switchHitbox);

    commonGroup.add(swGroup);

    this.addSilkscreenPlate(commonGroup, 'E', -1.45, BOTTOM_Z + 0.56, 0.44, 0.22, '#1e293b');
    this.addSilkscreenPlate(commonGroup, 'S', 1.45, BOTTOM_Z + 0.56, 0.44, 0.22, '#9f1d2c');

    this.stage.scene.add(commonGroup);
  }

  private buildIncandescentBulb(haloTex: THREE.CanvasTexture): BulbRig {
    const group = new THREE.Group();

    // Ceramic socket pedestal
    const socketBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.44, 0.14, 28),
      new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        roughness: 0.42,
        metalness: 0.05,
      })
    );
    socketBase.position.y = 0.07;
    socketBase.castShadow = true;
    socketBase.receiveShadow = true;
    group.add(socketBase);

    // Brass screw collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.24, 0.24, 24),
      new THREE.MeshStandardMaterial({
        color: '#d4a24c',
        roughness: 0.26,
        metalness: 0.85,
      })
    );
    collar.position.y = 0.22;
    collar.castShadow = true;
    group.add(collar);

    // Left & right binding posts
    const termL = createBindingPost(0xd4a24c);
    termL.position.set(-0.46, 0.02, 0);
    const termR = createBindingPost(0xd4a24c);
    termR.position.set(0.46, 0.02, 0);
    group.add(termL, termR);

    // Lead-in filament support posts
    const leadMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.35,
      metalness: 0.85,
    });
    for (const dx of [-0.08, 0.08]) {
      const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.38, 8), leadMat);
      lead.position.set(dx, 0.5, 0);
      group.add(lead);
    }

    // Coiled tungsten filament arch
    const filPts: THREE.Vector3[] = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const angle = Math.PI * (1 - u);
      const x = Math.cos(angle) * 0.11;
      const y = 0.67 + Math.sin(angle) * 0.13 + Math.sin(u * Math.PI * 10) * 0.012;
      const z = Math.cos(u * Math.PI * 10) * 0.012;
      filPts.push(new THREE.Vector3(x, y, z));
    }
    const filCurve = new THREE.CatmullRomCurve3(filPts);
    const filamentMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.3,
      metalness: 0.7,
      emissive: new THREE.Color('#ff9d2e'),
      emissiveIntensity: 0,
    });
    const filamentMesh = new THREE.Mesh(
      new THREE.TubeGeometry(filCurve, 44, 0.015, 8, false),
      filamentMat
    );
    group.add(filamentMesh);

    // Inner incandescent core glow sphere
    const innerCoreMat = new THREE.MeshBasicMaterial({
      color: '#fff6cc',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), innerCoreMat);
    innerCore.position.y = 0.72;
    group.add(innerCore);

    // Clear blown-glass bulb envelope
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.08,
      metalness: 0.0,
      transparent: true,
      opacity: 0.36,
      reflectivity: 0.9,
      clearcoat: 1.0,
      emissive: new THREE.Color('#ffbd4a'),
      emissiveIntensity: 0,
      depthWrite: false,
    });
    const glassBulb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 28, 22), glassMat);
    glassBulb.scale.set(1, 1.12, 1);
    glassBulb.position.y = 0.7;
    group.add(glassBulb);

    // Dynamic PointLight casting real warm incandescent glow onto breadboard & coil
    const pointLight = new THREE.PointLight('#ffbb44', 0, 7.5, 1.7);
    pointLight.position.set(0, 0.74, 0);
    group.add(pointLight);

    // Radial billboard halo sprite for unmistakable flash-brighter bloom
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: new THREE.Color('#ffbe55'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.position.set(0, 0.72, 0);
    haloSprite.scale.set(0.01, 0.01, 1);
    group.add(haloSprite);

    const coldColor = new THREE.Color('#ff8c1a');
    const steadyColor = new THREE.Color('#ffba42');
    const flashColor = new THREE.Color('#fffbe0');
    const tmpColor = new THREE.Color();

    const updateGlow = (brightnessRatio: number) => {
      const r = Math.max(0, brightnessRatio);
      if (r < 0.004) {
        filamentMat.emissiveIntensity = 0;
        innerCoreMat.opacity = 0;
        glassMat.emissiveIntensity = 0;
        pointLight.intensity = 0;
        haloMat.opacity = 0;
        haloSprite.scale.set(0.01, 0.01, 1);
        return;
      }

      // Perceptual response: r = 1 is clear warm steady glow; r > 1 surges into dramatic flash!
      const eff =
        r <= 1
          ? Math.pow(r, 0.68)
          : 1 + 0.78 * Math.log1p((r - 1) * 1.45);

      if (r <= 1) {
        tmpColor.lerpColors(coldColor, steadyColor, Math.min(1, eff));
      } else {
        const flashBlend = Math.min(1, (r - 1) / 3.5);
        tmpColor.lerpColors(steadyColor, flashColor, flashBlend);
      }

      filamentMat.emissive.copy(tmpColor);
      filamentMat.emissiveIntensity = 1.8 * eff;

      innerCoreMat.color.copy(tmpColor);
      innerCoreMat.opacity = Math.min(0.95, 0.42 * eff);

      glassMat.emissive.copy(tmpColor);
      glassMat.emissiveIntensity = Math.min(1.4, 0.28 * eff);

      pointLight.color.copy(tmpColor);
      pointLight.intensity = Math.min(9.5, 1.55 * eff * (r > 1 ? 1.45 : 1));

      haloMat.color.copy(tmpColor);
      haloMat.opacity = Math.min(0.96, 0.44 * eff);
      const haloSize = 0.72 + Math.min(2.35, 0.56 * eff + (r > 1 ? 0.35 * (eff - 1) : 0));
      haloSprite.scale.set(haloSize, haloSize, 1);
    };

    return { group, updateGlow };
  }

  private buildInductorCoil(): InductorRig {
    const group = new THREE.Group();

    // Mounting pedestal
    const base = new THREE.Mesh(
      new RoundedBoxGeometry(1.78, 0.14, 0.88, 4, 0.03),
      new THREE.MeshStandardMaterial({
        color: '#3f4756',
        roughness: 0.55,
        metalness: 0.14,
      })
    );
    base.position.y = 0.07;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Binding posts
    const termL = createBindingPost(0xd4a24c);
    termL.position.set(-0.78, 0.12, 0);
    const termR = createBindingPost(0xd4a24c);
    termR.position.set(0.78, 0.12, 0);
    group.add(termL, termR);

    // Laminated silicon-steel iron core protruding from both ends
    const core = new THREE.Mesh(
      new RoundedBoxGeometry(1.36, 0.34, 0.34, 3, 0.025),
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.38,
        metalness: 0.78,
      })
    );
    core.position.y = 0.42;
    core.castShadow = true;
    group.add(core);

    // Two dark phenolic bobbin end flanges
    const flangeMat = new THREE.MeshStandardMaterial({
      color: '#4a2518',
      roughness: 0.46,
      metalness: 0.08,
    });
    for (const fx of [-0.48, 0.48]) {
      const flange = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.06, 28),
        flangeMat
      );
      flange.rotation.z = Math.PI / 2;
      flange.position.set(fx, 0.42, 0);
      flange.castShadow = true;
      group.add(flange);
    }

    // Enameled copper wire windings (16 crisp metallic ribs)
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#c96f3b',
      roughness: 0.24,
      metalness: 0.86,
    });
    const turns = 16;
    const span = 0.88;
    for (let i = 0; i < turns; i++) {
      const x = -span / 2 + (i / (turns - 1)) * span;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.032, 12, 28), copperMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(x, 0.42, 0);
      ring.castShadow = true;
      group.add(ring);
    }

    // Subtle translucent magnetic field energy rings (glow cyan when coil carries current i_L)
    const fluxRingsMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    for (const rx of [-0.28, 0, 0.28]) {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.012, 8, 32), fluxRingsMat);
      halo.rotation.y = Math.PI / 2;
      halo.position.set(rx, 0.42, 0);
      group.add(halo);
    }

    const updateFlux = (normCurrent: number) => {
      const c = Math.max(0, Math.min(1.2, normCurrent));
      fluxRingsMat.opacity = c > 0.02 ? Math.min(0.65, c * 0.55) : 0;
    };

    return { group, updateFlux };
  }

  private buildWirewoundResistor(): THREE.Group {
    const group = new THREE.Group();

    const base = new THREE.Mesh(
      new RoundedBoxGeometry(1.42, 0.14, 0.68, 4, 0.03),
      new THREE.MeshStandardMaterial({
        color: '#3f4756',
        roughness: 0.55,
        metalness: 0.14,
      })
    );
    base.position.y = 0.07;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const termL = createBindingPost(0xd4a24c);
    termL.position.set(-0.58, 0.12, 0);
    const termR = createBindingPost(0xd4a24c);
    termR.position.set(0.58, 0.12, 0);
    group.add(termL, termR);

    // Ceramic resistor tube body
    const ceramic = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.88, 24),
      new THREE.MeshStandardMaterial({
        color: '#e2d9c8',
        roughness: 0.52,
        metalness: 0.06,
      })
    );
    ceramic.rotation.z = Math.PI / 2;
    ceramic.position.y = 0.34;
    ceramic.castShadow = true;
    group.add(ceramic);

    // Metallic end caps + decorative resistance bands
    const capMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.28,
      metalness: 0.82,
    });
    for (const cx of [-0.42, 0.42]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.12, 24), capMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(cx, 0.34, 0);
      group.add(cap);
    }

    const bandColors = [0xb45309, 0x1e293b, 0xd97706];
    bandColors.forEach((col, idx) => {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.146, 0.146, 0.055, 24),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.4, metalness: 0.1 })
      );
      band.rotation.z = Math.PI / 2;
      band.position.set(-0.2 + idx * 0.18, 0.34, 0);
      group.add(band);
    });

    return group;
  }

  private createFlowTrack(
    parent: THREE.Object3D,
    points: [number, number, number][],
    count: number,
    colorHex: number
  ): FlowTrack {
    const curve = createPolylineCurve(points);
    const length = curve.getLength();
    const coneGeo = new THREE.ConeGeometry(0.062, 0.16, 12);
    const material = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.1,
    });

    const markers: THREE.Mesh[] = [];
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(coneGeo, material);
      mesh.visible = false;
      parent.add(mesh);
      markers.push(mesh);
    }

    return { curve, length, markers, phase: 0, material };
  }

  private updateFlowTrack(
    track: FlowTrack,
    signedCurrentA: number,
    dt: number,
    colorHex?: number
  ): void {
    const absI = Math.abs(signedCurrentA);
    const visible = this.config.showCurrentDots && absI > 0.018;

    if (colorHex !== undefined) {
      track.material.color.setHex(colorHex);
      track.material.emissive.setHex(colorHex);
    }

    if (!visible) {
      for (const m of track.markers) m.visible = false;
      return;
    }

    // Advance phase proportionally to signed current (smoothly reverses when signedCurrentA < 0)
    const speedWorld = Math.sign(signedCurrentA) * Math.min(3.8, 0.42 + absI * 1.15);
    track.phase = (((track.phase + (speedWorld * dt) / Math.max(track.length, 0.2)) % 1) + 1) % 1;

    const n = track.markers.length;
    const reverse = signedCurrentA < 0;

    for (let i = 0; i < n; i++) {
      const u = Math.min(0.999, Math.max(0.001, (i / n + track.phase) % 1));
      const p = track.curve.getPointAt(u, this.tmpPos);
      const tan = track.curve.getTangentAt(u, this.tmpTan);
      if (!p || !tan) continue;
      if (reverse) this.tmpTan.negate();

      const m = track.markers[i];
      m.visible = true;
      m.position.copy(this.tmpPos);
      m.position.y += 0.055;
      this.tmpQuat.setFromUnitVectors(this.upVec, this.tmpTan.normalize());
      m.quaternion.copy(this.tmpQuat);

      const s = 0.78 + Math.min(0.45, absI * 0.22);
      m.scale.setScalar(s);
    }
  }

  private buildCutoffCircuit(): void {
    const haloTex = createBulbHaloTexture();

    // Incandescent bulb in middle parallel branch
    this.cutoffBulb = this.buildIncandescentBulb(haloTex);
    this.cutoffBulb.group.position.set(0, DECK_Y, MID_Z);
    this.cutoffGroup.add(this.cutoffBulb.group);
    this.addSilkscreenPlate(this.cutoffGroup, '灯', 0, MID_Z + 0.56, 0.48, 0.22, '#b45309');

    // Copper-wound iron-core inductor coil in back parallel branch
    this.cutoffInductor = this.buildInductorCoil();
    this.cutoffInductor.group.position.set(0, DECK_Y, BACK_Z);
    this.cutoffGroup.add(this.cutoffInductor.group);
    this.addSilkscreenPlate(this.cutoffGroup, 'L', 0, BACK_Z + 0.62, 0.48, 0.22, '#1d4ed8');

    // Main battery + switch wires (only carry current when switch S is closed)
    const mainLeftPts: [number, number, number][] = [
      [-1.95, DECK_Y + 0.74, BOTTOM_Z],
      [-2.42, DECK_Y + 0.68, 1.24],
      [-BUS_X, DECK_Y + 0.46, 0.96],
      [-BUS_X, WIRE_Y + 0.06, 0.48],
      [-BUS_X, WIRE_Y, MID_Z],
    ];
    const mainRightPts: [number, number, number][] = [
      [BUS_X, WIRE_Y, MID_Z],
      [BUS_X, WIRE_Y, BOTTOM_Z],
      [1.93, DECK_Y + 0.26, BOTTOM_Z],
    ];
    const mainBottomPts: [number, number, number][] = [
      [0.97, DECK_Y + 0.26, BOTTOM_Z],
      [0.2, WIRE_Y, BOTTOM_Z],
      [-0.95, DECK_Y + 0.74, BOTTOM_Z],
    ];

    this.cutoffGroup.add(
      createWireMesh(mainLeftPts, 0xdc2626),
      createWireMesh(mainRightPts, 0x334155),
      createWireMesh(mainBottomPts, 0x334155)
    );

    // Parallel Bulb branch (left bus -> bulb -> right bus)
    const bulbLeftPts: [number, number, number][] = [
      [-BUS_X, WIRE_Y, MID_Z],
      [-0.46, DECK_Y + 0.16, MID_Z],
    ];
    const bulbRightPts: [number, number, number][] = [
      [0.46, DECK_Y + 0.16, MID_Z],
      [BUS_X, WIRE_Y, MID_Z],
    ];
    const bulbTrackPts: [number, number, number][] = [
      [-BUS_X, WIRE_Y, MID_Z],
      [-0.55, WIRE_Y, MID_Z],
      [0.55, WIRE_Y, MID_Z],
      [BUS_X, WIRE_Y, MID_Z],
    ];
    this.cutoffGroup.add(
      createWireMesh(bulbLeftPts, 0xd97706),
      createWireMesh(bulbRightPts, 0xd97706)
    );

    // Parallel Inductor branch (left bus -> back -> coil -> right bus)
    const coilLeftPts: [number, number, number][] = [
      [-BUS_X, WIRE_Y, MID_Z],
      [-BUS_X, WIRE_Y, BACK_Z],
      [-0.78, DECK_Y + 0.26, BACK_Z],
    ];
    const coilRightPts: [number, number, number][] = [
      [0.78, DECK_Y + 0.26, BACK_Z],
      [BUS_X, WIRE_Y, BACK_Z],
      [BUS_X, WIRE_Y, MID_Z],
    ];
    const coilTrackPts: [number, number, number][] = [
      [-BUS_X, WIRE_Y, MID_Z],
      [-BUS_X, WIRE_Y, BACK_Z],
      [-0.85, WIRE_Y, BACK_Z],
      [0.85, WIRE_Y, BACK_Z],
      [BUS_X, WIRE_Y, BACK_Z],
      [BUS_X, WIRE_Y, MID_Z],
    ];
    this.cutoffGroup.add(
      createWireMesh(coilLeftPts, 0x2563eb),
      createWireMesh(coilRightPts, 0x2563eb)
    );

    // Junction brass posts at left/right split nodes
    for (const jx of [-BUS_X, BUS_X]) {
      const node = createBindingPost(0x64748b);
      node.position.set(jx, DECK_Y, MID_Z);
      this.cutoffGroup.add(node);
    }

    // Current-direction tracks
    this.cutoffMainTracks = [
      this.createFlowTrack(this.cutoffGroup, mainLeftPts, 4, 0xef4444),
      this.createFlowTrack(this.cutoffGroup, mainRightPts, 3, 0xef4444),
      this.createFlowTrack(this.cutoffGroup, mainBottomPts, 3, 0xef4444),
    ];
    this.cutoffBulbTrack = this.createFlowTrack(this.cutoffGroup, bulbTrackPts, 7, 0xf59e0b);
    this.cutoffCoilTrack = this.createFlowTrack(this.cutoffGroup, coilTrackPts, 10, 0x2563eb);

    this.stage.scene.add(this.cutoffGroup);
  }

  private buildTurnonCircuit(): void {
    const haloTex = createBulbHaloTexture();

    // Middle branch: Bulb B (left) + Matching Resistor R (right)
    this.turnonBulbB = this.buildIncandescentBulb(haloTex);
    this.turnonBulbB.group.position.set(-1.15, DECK_Y, MID_Z);
    this.turnonGroup.add(this.turnonBulbB.group);
    this.addSilkscreenPlate(this.turnonGroup, '灯 B', -1.15, MID_Z + 0.56, 0.56, 0.22, '#b45309');

    const resistor = this.buildWirewoundResistor();
    resistor.position.set(1.15, DECK_Y, MID_Z);
    this.turnonGroup.add(resistor);
    this.addSilkscreenPlate(this.turnonGroup, 'R', 1.15, MID_Z + 0.52, 0.44, 0.22, '#475569');

    // Back branch: Bulb A (left) + Inductor Coil L (right)
    this.turnonBulbA = this.buildIncandescentBulb(haloTex);
    this.turnonBulbA.group.position.set(-1.15, DECK_Y, BACK_Z);
    this.turnonGroup.add(this.turnonBulbA.group);
    this.addSilkscreenPlate(this.turnonGroup, '灯 A', -1.15, BACK_Z + 0.56, 0.56, 0.22, '#1d4ed8');

    this.turnonInductor = this.buildInductorCoil();
    this.turnonInductor.group.position.set(1.15, DECK_Y, BACK_Z);
    this.turnonGroup.add(this.turnonInductor.group);
    this.addSilkscreenPlate(this.turnonGroup, 'L', 1.15, BACK_Z + 0.62, 0.44, 0.22, '#1d4ed8');

    // Main battery + switch wires
    const mainLeftPts: [number, number, number][] = [
      [-1.95, DECK_Y + 0.74, BOTTOM_Z],
      [-2.42, DECK_Y + 0.68, 1.24],
      [-BUS_X, DECK_Y + 0.46, 0.96],
      [-BUS_X, WIRE_Y + 0.06, 0.48],
      [-BUS_X, WIRE_Y, MID_Z],
    ];
    const mainRightPts: [number, number, number][] = [
      [BUS_X, WIRE_Y, MID_Z],
      [BUS_X, WIRE_Y, BOTTOM_Z],
      [1.93, DECK_Y + 0.26, BOTTOM_Z],
    ];
    const mainBottomPts: [number, number, number][] = [
      [0.97, DECK_Y + 0.26, BOTTOM_Z],
      [0.2, WIRE_Y, BOTTOM_Z],
      [-0.95, DECK_Y + 0.74, BOTTOM_Z],
    ];
    this.turnonGroup.add(
      createWireMesh(mainLeftPts, 0xdc2626),
      createWireMesh(mainRightPts, 0x334155),
      createWireMesh(mainBottomPts, 0x334155)
    );

    // Branch B wires (Bulb B + Resistor R)
    this.turnonGroup.add(
      createWireMesh(
        [
          [-BUS_X, WIRE_Y, MID_Z],
          [-1.61, DECK_Y + 0.16, MID_Z],
        ],
        0xd97706
      ),
      createWireMesh(
        [
          [-0.69, DECK_Y + 0.16, MID_Z],
          [0.57, DECK_Y + 0.26, MID_Z],
        ],
        0xd97706
      ),
      createWireMesh(
        [
          [1.73, DECK_Y + 0.26, MID_Z],
          [BUS_X, WIRE_Y, MID_Z],
        ],
        0xd97706
      )
    );

    // Branch A wires (Bulb A + Inductor L)
    this.turnonGroup.add(
      createWireMesh(
        [
          [-BUS_X, WIRE_Y, MID_Z],
          [-BUS_X, WIRE_Y, BACK_Z],
          [-1.61, DECK_Y + 0.16, BACK_Z],
        ],
        0x2563eb
      ),
      createWireMesh(
        [
          [-0.69, DECK_Y + 0.16, BACK_Z],
          [0.37, DECK_Y + 0.26, BACK_Z],
        ],
        0x2563eb
      ),
      createWireMesh(
        [
          [1.93, DECK_Y + 0.26, BACK_Z],
          [BUS_X, WIRE_Y, BACK_Z],
          [BUS_X, WIRE_Y, MID_Z],
        ],
        0x2563eb
      )
    );

    for (const jx of [-BUS_X, BUS_X]) {
      const node = createBindingPost(0x64748b);
      node.position.set(jx, DECK_Y, MID_Z);
      this.turnonGroup.add(node);
    }

    const branchBTrackPts: [number, number, number][] = [
      [-BUS_X, WIRE_Y, MID_Z],
      [BUS_X, WIRE_Y, MID_Z],
    ];
    const branchATrackPts: [number, number, number][] = [
      [-BUS_X, WIRE_Y, MID_Z],
      [-BUS_X, WIRE_Y, BACK_Z],
      [BUS_X, WIRE_Y, BACK_Z],
      [BUS_X, WIRE_Y, MID_Z],
    ];

    this.turnonMainTracks = [
      this.createFlowTrack(this.turnonGroup, mainLeftPts, 4, 0xef4444),
      this.createFlowTrack(this.turnonGroup, mainRightPts, 3, 0xef4444),
      this.createFlowTrack(this.turnonGroup, mainBottomPts, 3, 0xef4444),
    ];
    this.turnonBranchBTrack = this.createFlowTrack(this.turnonGroup, branchBTrackPts, 7, 0xf59e0b);
    this.turnonBranchATrack = this.createFlowTrack(this.turnonGroup, branchATrackPts, 10, 0x2563eb);

    this.stage.scene.add(this.turnonGroup);
  }

  private syncModeVisibility(): void {
    const isCutoff = this.config.mode === 'cutoff';
    this.cutoffGroup.visible = isCutoff;
    this.turnonGroup.visible = !isCutoff;
  }

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitSwitch(): boolean {
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    return this.raycaster.intersectObject(this.switchHitbox, false).length > 0;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownOnCanvas = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    const over = this.hitSwitch();
    if (over !== this.switchHovered) {
      this.switchHovered = over;
      this.stage.renderer.domElement.style.cursor = over ? 'pointer' : '';
      this.switchHandleMat.emissive.set(over ? '#dc2626' : '#000000');
      this.switchHandleMat.emissiveIntensity = over ? 0.35 : 0;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) return;

    this.updatePointerNdc(e);
    if (this.hitSwitch()) {
      this.toggleKnifeSwitch();
    }
  };

  private onResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  /**
   * Direct 3D knife switch click action:
   * - In cutoff mode: if switch is closed -> immediately opens at t = 2.0 s to trigger the cut-off flash!
   *   If switch is open -> closes at t = 0.2 s and plays!
   * - In turnon mode: if open -> closes at t = 0.2 s and plays; if closed -> opens at t = 0 s and pauses.
   */
  public toggleKnifeSwitch(): void {
    const current = solveSelfInduction(this.config, this.timeS);
    if (this.config.mode === 'cutoff') {
      if (current.switchClosed) {
        this.timeS = SWITCH_OPEN_T;
        this.playing = true;
      } else {
        this.timeS = SWITCH_CLOSE_T;
        this.playing = true;
      }
    } else {
      if (current.switchClosed) {
        this.timeS = 0;
        this.playing = false;
      } else {
        this.timeS = SWITCH_CLOSE_T;
        this.playing = true;
      }
    }
    this.callbacks.onPlaybackChange(this.playing);
    this.applyStateAtTime(this.timeS, true);
  }

  public updateConfig(next: SelfInductionConfig): void {
    const modeChanged = next.mode !== this.config.mode;
    this.config = { ...next };
    if (modeChanged) {
      this.syncModeVisibility();
      this.timeS = 0;
      this.playing = true;
      this.callbacks.onPlaybackChange(true);
    }
    this.applyStateAtTime(this.timeS, true);
  }

  public setPlaying(playing: boolean): void {
    if (playing && this.timeS >= SIM_DURATION_S - 0.01) {
      this.timeS = 0;
    }
    this.playing = playing;
    this.callbacks.onPlaybackChange(this.playing);
  }

  public seek(timeS: number): void {
    this.timeS = Math.max(0, Math.min(SIM_DURATION_S, timeS));
    this.applyStateAtTime(this.timeS, true);
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public restart(): void {
    this.timeS = 0;
    this.playing = true;
    this.callbacks.onPlaybackChange(true);
    this.applyStateAtTime(this.timeS, true);
  }

  public setCameraPreset(presetId: SelfInductionCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private applyStateAtTime(t: number, emitNow: boolean, dt = 0): void {
    const telemetry = solveSelfInduction(this.config, t);

    // Smoothly animate brass knife blade angle
    const targetBladeAngle = telemetry.switchClosed ? 0.0 : 0.72;
    if (dt > 0) {
      this.currentBladeAngle += (targetBladeAngle - this.currentBladeAngle) * Math.min(1, dt * 16);
    } else {
      this.currentBladeAngle = targetBladeAngle;
    }
    this.knifeBladePivot.rotation.z = this.currentBladeAngle;

    if (this.config.mode === 'cutoff') {
      this.cutoffBulb.updateGlow(telemetry.brightnessRatio);
      const normCoil =
        telemetry.iSteadyCoilA > 1e-4 ? telemetry.iInductorA / telemetry.iSteadyCoilA : 0;
      this.cutoffInductor.updateFlux(normCoil);

      const iMain = telemetry.switchClosed ? telemetry.iInductorA + telemetry.iBulbA : 0;
      for (const track of this.cutoffMainTracks) {
        this.updateFlowTrack(track, iMain, dt);
      }
      // Bulb current color shifts from amber (normal) to vivid crimson-orange when REVERSED!
      const bulbDotColor = telemetry.iBulbA < 0 ? 0xf43f5e : 0xf59e0b;
      this.updateFlowTrack(this.cutoffBulbTrack, telemetry.iBulbA, dt, bulbDotColor);
      this.updateFlowTrack(this.cutoffCoilTrack, telemetry.iInductorA, dt, 0x2563eb);
    } else {
      this.turnonBulbA.updateGlow(telemetry.brightnessRatio);
      this.turnonBulbB.updateGlow(telemetry.bulbBBrightnessRatio);
      const normCoil =
        telemetry.iSteadyCoilA > 1e-4 ? telemetry.iInductorA / telemetry.iSteadyCoilA : 0;
      this.turnonInductor.updateFlux(normCoil);

      const iMain = telemetry.switchClosed ? telemetry.iBulbA + telemetry.iBulbBA : 0;
      for (const track of this.turnonMainTracks) {
        this.updateFlowTrack(track, iMain, dt);
      }
      this.updateFlowTrack(this.turnonBranchATrack, telemetry.iBulbA, dt, 0x2563eb);
      this.updateFlowTrack(this.turnonBranchBTrack, telemetry.iBulbBA, dt, 0xf59e0b);
    }

    if (emitNow) {
      this.callbacks.onTelemetry(telemetry);
    }
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const isCutoff = this.config.mode === 'cutoff';

    this.callbacks.onLabels({
      switchLabel: projectWorldToScreen(this.switchAnchor, cam, el),
      coilLabel: projectWorldToScreen(
        isCutoff ? this.cutoffCoilAnchor : this.turnonCoilAnchor,
        cam,
        el
      ),
      bulbALabel: projectWorldToScreen(
        isCutoff ? this.cutoffBulbAnchor : this.turnonBulbAAnchor,
        cam,
        el
      ),
      bulbBLabel: isCutoff
        ? { x: 0, y: 0, visible: false }
        : projectWorldToScreen(this.turnonBulbBAnchor, cam, el),
    });
  }

  private animate = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    if (this.playing) {
      this.timeS += dt * this.speed;
      if (this.timeS >= SIM_DURATION_S) {
        this.timeS = SIM_DURATION_S;
        this.playing = false;
        this.callbacks.onPlaybackChange(false);
        this.applyStateAtTime(this.timeS, true, dt);
      } else {
        const shouldEmit = ts - this.lastUiEmitTs >= 32;
        if (shouldEmit) this.lastUiEmitTs = ts;
        this.applyStateAtTime(this.timeS, shouldEmit, dt);
      }
    } else {
      // Keep knife switch lerp smooth even while paused
      this.applyStateAtTime(this.timeS, false, dt);
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
