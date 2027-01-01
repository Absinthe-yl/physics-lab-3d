import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  getNextRangeId,
  solveMultimeter,
} from './physics';
import {
  createBaseNameplateTexture,
  createInternalSchematicTexture,
  createMeterControlPanelTexture,
  createOhmmeterDialTexture,
  createSilkscreenPlateTexture,
} from './textures';
import {
  MULTIMETER_CAMERA_PRESETS,
  MultimeterCameraPresetId,
  MultimeterConfig,
  MultimeterTelemetry,
  OhmRangeId,
  ProbeConnectionMode,
  RESISTOR_PRESETS,
} from './types';

export interface MultimeterLabels {
  dialLabel: ProjectedPoint;
  rangeLabel: ProjectedPoint;
  zeroLabel: ProjectedPoint;
  rxLabel: ProjectedPoint;
  internalLabel: ProjectedPoint;
}

export interface MultimeterSceneCallbacks {
  onTelemetry: (telemetry: MultimeterTelemetry) => void;
  onLabels: (labels: MultimeterLabels) => void;
  onRangeClick: (nextRange: OhmRangeId) => void;
  onZeroOffsetChange: (zeroOffset: number) => void;
  onConnectionToggle: (nextConnection: ProbeConnectionMode) => void;
  onResistorCycle: (nextRxOhm: number) => void;
}

const DECK_W = 8.8;
const DECK_D = 4.6;
const DECK_H = 0.24;
const DECK_Y = DECK_H;

const METER_W = 3.45;
const METER_H = 4.45;
const METER_D = 0.72;
const METER_TILT_X = -0.46; // tilted back ~26.4 deg toward front camera

const DIAL_W = 3.12;
const DIAL_H = 1.88;
const PANEL_W = 3.12;
const PANEL_H = 2.08;

const CABLE_RADIUS = 0.026;
const BEAD_COUNT_PER_CABLE = 7;

interface ProbePose {
  tip: THREE.Vector3;
  handleDir: THREE.Vector3;
}

export class MultimeterOhmmeterScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: MultimeterSceneCallbacks;
  private config: MultimeterConfig;
  private telemetry: MultimeterTelemetry;

  // Dynamic 3D parts
  private meterTiltGroup!: THREE.Group;
  private needlePivot!: THREE.Group;
  private rangeKnobPivot!: THREE.Group;
  private zeroKnobPivot!: THREE.Group;
  private zeroGlowRingMat!: THREE.MeshStandardMaterial;

  // Resistor, diode & shorting pad
  private resistorVisualGroup!: THREE.Group;
  private diodeVisualGroup!: THREE.Group;
  private diodeCathodeBand!: THREE.Mesh;
  private resistorBandMats: THREE.MeshStandardMaterial[] = [];
  private shortGlowMat!: THREE.MeshStandardMaterial;

  // Probes & dynamic cables
  private redProbeGroup!: THREE.Group;
  private blackProbeGroup!: THREE.Group;
  private redJackAnchor!: THREE.Object3D;
  private blackJackAnchor!: THREE.Object3D;
  private redCableMesh: THREE.Mesh | null = null;
  private blackCableMesh: THREE.Mesh | null = null;
  private redCableCurve: THREE.CatmullRomCurve3 | null = null;
  private blackCableCurve: THREE.CatmullRomCurve3 | null = null;
  private redCableMat!: THREE.MeshStandardMaterial;
  private blackCableMat!: THREE.MeshStandardMaterial;
  private currentBeads: {
    mesh: THREE.Mesh;
    lane: 'black' | 'rx' | 'red';
    phase: number;
  }[] = [];

  // Internal cutaway assembly
  private internalGroup!: THREE.Group;
  private internalWiperMesh!: THREE.Mesh;
  private internalNeedlePivot!: THREE.Group;
  private internalBeads: { mesh: THREE.Mesh; phase: number }[] = [];
  private internalLoopCurve!: THREE.CurvePath<THREE.Vector3>;
  private internalScale = 0;

  // Label anchor objects
  private dialAnchor!: THREE.Object3D;
  private rangeAnchor!: THREE.Object3D;
  private zeroAnchor!: THREE.Object3D;
  private rxAnchor!: THREE.Object3D;
  private internalAnchor!: THREE.Object3D;

  // Interactive hit targets
  private rangeHitTargets: THREE.Object3D[] = [];
  private zeroHitTargets: THREE.Object3D[] = [];
  private resistorHitTargets: THREE.Object3D[] = [];
  private shortHitTargets: THREE.Object3D[] = [];

  // Smooth mechanical physics state
  private needleAngleRad: number;
  private needleVelRad = 0;
  private knobAngleRad: number;
  private zeroKnobRotRad = 0;

  // Probe animation interpolation
  private currentRedTip = new THREE.Vector3();
  private currentBlackTip = new THREE.Vector3();
  private currentRedDir = new THREE.Vector3(0.3, 0.85, 0.35).normalize();
  private currentBlackDir = new THREE.Vector3(-0.3, 0.85, 0.35).normalize();
  private lastCableRebuildKey = '';

  // Pointer interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownInsideCanvas = false;
  private pointerDownPos = new THREE.Vector2();
  private draggingZeroKnob = false;
  private dragStartX = 0;
  private dragStartZeroOffset = 0;

  // Lifecycle
  private rafId = 0;
  private lastTime = 0;
  private disposed = false;
  private disposableTextures: THREE.Texture[] = [];
  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];

  private readonly tmpWorldPos = new THREE.Vector3();
  private readonly tmpRedJackWorld = new THREE.Vector3();
  private readonly tmpBlackJackWorld = new THREE.Vector3();
  private readonly tmpRxLeft = new THREE.Vector3(1.55, DECK_Y + 0.56, -0.35);
  private readonly tmpRxRight = new THREE.Vector3(2.85, DECK_Y + 0.56, -0.35);
  private readonly tmpShortContact = new THREE.Vector3(2.2, DECK_Y + 0.28, 1.05);

  constructor(
    container: HTMLElement,
    initialConfig: MultimeterConfig,
    callbacks: MultimeterSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.telemetry = solveMultimeter(this.config);

    this.needleAngleRad = this.telemetry.pointerAngleRad;
    this.knobAngleRad = -THREE.MathUtils.degToRad(
      this.telemetry.rangeSpec.knobAngleDeg
    );

    this.stage = createStudioStage(container, {
      fov: 33,
      shadowExtent: 9,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      MULTIMETER_CAMERA_PRESETS,
      'front',
      {
        minDistance: 2.8,
        maxDistance: 18,
        minPolarAngle: 0.14,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 4.5,
      }
    );

    this.buildBench();
    this.buildMultimeter();
    this.buildTestStation();
    this.buildProbesAndCables();
    this.buildInternalCutaway();

    this.syncResistorBands(this.config.rxOhm);
    this.snapProbesToTarget();
    this.rebuildCables();

    this.bindEvents();
    this.callbacks.onTelemetry(this.telemetry);

    this.lastTime = performance.now();
    this.animate(this.lastTime);
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposableGeos.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.disposableMats.push(mat);
    return mat;
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.disposableTextures.push(tex);
    return tex;
  }

  private getMaxAnisotropy(): number {
    return this.stage.renderer.capabilities.getMaxAnisotropy();
  }

  private buildBench(): void {
    const aniso = this.getMaxAnisotropy();
    const benchGroup = new THREE.Group();

    // Matte dark-slate laboratory bench deck
    const deckMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2b3445',
        roughness: 0.72,
        metalness: 0.12,
      })
    );
    const deckMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(DECK_W, DECK_H, DECK_D)),
      deckMat
    );
    deckMesh.position.set(0, DECK_H / 2, 0);
    deckMesh.receiveShadow = true;
    deckMesh.castShadow = true;
    benchGroup.add(deckMesh);

    // Subtle brushed-aluminum edge trim along top surface
    const trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.35,
        metalness: 0.75,
      })
    );
    const topPlate = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(DECK_W - 0.14, 0.018, DECK_D - 0.14)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#e6ebf2',
          roughness: 0.85,
          metalness: 0.04,
        })
      )
    );
    topPlate.position.set(0, DECK_Y + 0.009, 0);
    topPlate.receiveShadow = true;
    benchGroup.add(topPlate);

    // Four rubber feet
    const footGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 0.06, 20));
    const footMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.9 })
    );
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const foot = new THREE.Mesh(footGeo, footMat);
        foot.position.set(sx * (DECK_W / 2 - 0.45), 0.03, sz * (DECK_D / 2 - 0.42));
        benchGroup.add(foot);
      }
    }

    // Front anodized base nameplate (ONLY title, strictly 1:1 aspect ratio)
    const npW = 3.8;
    const npH = 0.42;
    const npGroup = new THREE.Group();
    npGroup.position.set(0, 0.22, DECK_D / 2 + 0.12);
    npGroup.rotation.x = -0.34;

    const npBack = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(npW + 0.06, npH + 0.05, 0.05)),
      trimMat
    );
    npBack.castShadow = true;
    npGroup.add(npBack);

    const npTex = this.trackTex(createBaseNameplateTexture(npW, npH, aniso));
    const npFace = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(npW, npH)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: npTex,
          roughness: 0.38,
          metalness: 0.22,
        })
      )
    );
    npFace.position.z = 0.032; // cleanly separated from npBack (z = 0.025)
    npGroup.add(npFace);

    benchGroup.add(npGroup);
    this.stage.scene.add(benchGroup);
  }

  private buildMultimeter(): void {
    const aniso = this.getMaxAnisotropy();

    const meterRoot = new THREE.Group();
    meterRoot.position.set(-1.55, DECK_Y + 0.02, 0.25);
    this.stage.scene.add(meterRoot);

    // Rear angled support stand
    const standMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.65,
        metalness: 0.2,
      })
    );
    const standBase = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.1, 0.12, 2.15)),
      standMat
    );
    standBase.position.set(0, 0.06, -0.75);
    standBase.castShadow = true;
    standBase.receiveShadow = true;
    meterRoot.add(standBase);

    // Tilted MF-47 body group
    this.meterTiltGroup = new THREE.Group();
    this.meterTiltGroup.position.set(0, 2.02, -0.45);
    this.meterTiltGroup.rotation.x = METER_TILT_X;
    meterRoot.add(this.meterTiltGroup);

    // Outer bakelite charcoal housing
    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e2430',
        roughness: 0.42,
        metalness: 0.14,
      })
    );
    const bodyMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(METER_W, METER_H, METER_D)),
      bodyMat
    );
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    this.meterTiltGroup.add(bodyMesh);

    // Light metallic bezel trim around the upper dial window
    const bezelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.35,
        metalness: 0.5,
      })
    );
    const dialBezel = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(DIAL_W + 0.14, DIAL_H + 0.14, 0.05)),
      bezelMat
    );
    dialBezel.position.set(0, 1.08, METER_D / 2 + 0.005);
    this.meterTiltGroup.add(dialBezel);

    // 2K 1:1 non-uniform ohmmeter dial face
    const dialTex = this.trackTex(createOhmmeterDialTexture(DIAL_W, DIAL_H, aniso));
    const dialPlane = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(DIAL_W, DIAL_H)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: dialTex,
          roughness: 0.35,
          metalness: 0.02,
        })
      )
    );
    dialPlane.position.set(0, 1.08, METER_D / 2 + 0.036);
    this.meterTiltGroup.add(dialPlane);

    // Mechanical red pointer needle aligned to dial arc center (cy = 0.96 from top)
    const pivotLocalY = 1.08 + DIAL_H * (0.5 - 0.96);
    this.needlePivot = new THREE.Group();
    this.needlePivot.position.set(0, pivotLocalY, METER_D / 2 + 0.068);
    this.meterTiltGroup.add(this.needlePivot);

    const needleLen = Math.min(DIAL_W * 0.44, DIAL_H * 0.78) + 0.04;
    const needleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dc2626',
        roughness: 0.3,
        metalness: 0.15,
      })
    );
    // Slender tapered needle blade
    const needleShaft = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.022, needleLen, 0.012)),
      needleMat
    );
    needleShaft.position.set(0, needleLen * 0.5, 0);
    this.needlePivot.add(needleShaft);

    const needleTip = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.018, 0.11, 8)),
      needleMat
    );
    needleTip.position.set(0, needleLen + 0.04, 0);
    this.needlePivot.add(needleTip);

    // Counterweight tail
    const tailMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.028, 0.14, 0.012)),
      this.trackMat(
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 })
      )
    );
    tailMesh.position.set(0, -0.06, 0);
    this.needlePivot.add(tailMesh);

    // Metallic pivot cap
    const pivotCap = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.085, 0.095, 0.045, 24)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#334155',
          roughness: 0.3,
          metalness: 0.75,
        })
      )
    );
    pivotCap.rotation.x = Math.PI / 2;
    pivotCap.position.set(0, 0, 0.012);
    this.needlePivot.add(pivotCap);

    // Subtle protective acrylic window (non-blocking, depthWrite: false)
    const glassMesh = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(DIAL_W, DIAL_H)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          roughness: 0.08,
          metalness: 0.1,
          transparent: true,
          opacity: 0.1,
          depthWrite: false,
        })
      )
    );
    glassMesh.position.set(0, 1.08, METER_D / 2 + 0.098);
    this.meterTiltGroup.add(glassMesh);

    // Lower control panel face (1:1 aspect ratio)
    const panelTex = this.trackTex(
      createMeterControlPanelTexture(PANEL_W, PANEL_H, aniso)
    );
    const panelPlane = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(PANEL_W, PANEL_H)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: panelTex,
          roughness: 0.48,
          metalness: 0.08,
        })
      )
    );
    panelPlane.position.set(0, -1.04, METER_D / 2 + 0.02);
    this.meterTiltGroup.add(panelPlane);

    // --- 3D Rotary Range Switch (clickable to cycle ×1 / ×10 / ×100 / ×1k) ---
    this.rangeKnobPivot = new THREE.Group();
    this.rangeKnobPivot.position.set(-0.32, -1.04 + 0.08, METER_D / 2 + 0.03);
    this.meterTiltGroup.add(this.rangeKnobPivot);

    const knobBase = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.42, 0.47, 0.14, 32)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#0f172a',
          roughness: 0.38,
          metalness: 0.25,
        })
      )
    );
    knobBase.rotation.x = Math.PI / 2;
    knobBase.position.z = 0.07;
    knobBase.castShadow = true;
    this.rangeKnobPivot.add(knobBase);

    const knobBar = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.16, 0.72, 0.16)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#1e293b',
          roughness: 0.32,
          metalness: 0.22,
        })
      )
    );
    knobBar.position.set(0, 0.04, 0.18);
    knobBar.castShadow = true;
    this.rangeKnobPivot.add(knobBar);

    const knobStripe = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.045, 0.3, 0.02)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#34d399',
          emissive: '#059669',
          emissiveIntensity: 0.35,
          roughness: 0.25,
        })
      )
    );
    knobStripe.position.set(0, 0.2, 0.27);
    this.rangeKnobPivot.add(knobStripe);

    this.rangeHitTargets.push(knobBase, knobBar, knobStripe);

    // --- 3D Ohm Zero-Adjust Knob (Ω ADJ, draggable horizontally or clickable) ---
    const zeroBasePos = new THREE.Vector3(0.96, -1.04 + 0.28, METER_D / 2 + 0.03);

    // Amber indicator halo ring (glows when needsZeroing is true)
    this.zeroGlowRingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#f59e0b',
        emissiveIntensity: 0.0,
        roughness: 0.3,
        transparent: true,
        opacity: 0.25,
      })
    );
    const zeroHalo = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.28, 0.026, 12, 32)),
      this.zeroGlowRingMat
    );
    zeroHalo.position.copy(zeroBasePos).add(new THREE.Vector3(0, 0, 0.01));
    this.meterTiltGroup.add(zeroHalo);

    this.zeroKnobPivot = new THREE.Group();
    this.zeroKnobPivot.position.copy(zeroBasePos);
    this.meterTiltGroup.add(this.zeroKnobPivot);

    const zeroDrum = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.23, 0.25, 0.22, 28)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#334155',
          roughness: 0.35,
          metalness: 0.6,
        })
      )
    );
    zeroDrum.rotation.x = Math.PI / 2;
    zeroDrum.position.z = 0.11;
    zeroDrum.castShadow = true;
    this.zeroKnobPivot.add(zeroDrum);

    const zeroTick = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.036, 0.16, 0.02)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#fbbf24',
          emissive: '#d97706',
          emissiveIntensity: 0.35,
          roughness: 0.25,
        })
      )
    );
    zeroTick.position.set(0, 0.1, 0.23);
    this.zeroKnobPivot.add(zeroTick);

    this.zeroHitTargets.push(zeroDrum, zeroTick, zeroHalo);

    // --- Red (+) and Black (-) Banana Plug Jacks ---
    const buildJack = (x: number, color: string) => {
      const grp = new THREE.Group();
      grp.position.set(x, -1.04 - 0.74, METER_D / 2 + 0.025);

      const collar = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.14, 0.15, 0.08, 24)),
        this.trackMat(
          new THREE.MeshStandardMaterial({
            color,
            roughness: 0.35,
            metalness: 0.15,
          })
        )
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.z = 0.04;
      grp.add(collar);

      const plugBoot = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.075, 0.095, 0.28, 20)),
        this.trackMat(
          new THREE.MeshStandardMaterial({
            color,
            roughness: 0.45,
            metalness: 0.05,
          })
        )
      );
      plugBoot.rotation.x = Math.PI / 2;
      plugBoot.position.z = 0.18;
      plugBoot.castShadow = true;
      grp.add(plugBoot);

      const anchor = new THREE.Object3D();
      anchor.position.set(0, 0, 0.31);
      grp.add(anchor);

      this.meterTiltGroup.add(grp);
      return anchor;
    };

    this.redJackAnchor = buildJack(-0.98, '#dc2626');
    this.blackJackAnchor = buildJack(0.98, '#1e293b');

    // Label anchors (spaced cleanly so zero overlap in front view)
    this.dialAnchor = new THREE.Object3D();
    this.dialAnchor.position.set(0, 2.45, METER_D / 2 + 0.1);
    this.meterTiltGroup.add(this.dialAnchor);

    this.rangeAnchor = new THREE.Object3D();
    this.rangeAnchor.position.set(-1.32, -0.78, METER_D / 2 + 0.25);
    this.meterTiltGroup.add(this.rangeAnchor);

    this.zeroAnchor = new THREE.Object3D();
    this.zeroAnchor.position.set(1.52, -0.58, METER_D / 2 + 0.25);
    this.meterTiltGroup.add(this.zeroAnchor);
  }

  private buildTestStation(): void {
    const aniso = this.getMaxAnisotropy();

    // --- 1. Axial Resistor Test Stand (Rx) ---
    const rxGroup = new THREE.Group();
    rxGroup.position.set(2.2, DECK_Y + 0.02, -0.35);
    this.stage.scene.add(rxGroup);

    const cradleBase = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(2.35, 0.16, 0.92)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#334155',
          roughness: 0.55,
          metalness: 0.18,
        })
      )
    );
    cradleBase.position.y = 0.08;
    cradleBase.castShadow = true;
    cradleBase.receiveShadow = true;
    rxGroup.add(cradleBase);

    // Silkscreen label plate on front of resistor cradle
    const rxPlateW = 1.6;
    const rxPlateH = 0.26;
    const rxPlate = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(rxPlateW, rxPlateH)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: this.trackTex(
            createSilkscreenPlateTexture(rxPlateW, rxPlateH, '待测电阻台 Rx', '#1e293b', aniso)
          ),
          roughness: 0.45,
        })
      )
    );
    rxPlate.rotation.x = -Math.PI / 2;
    rxPlate.position.set(0, 0.165, 0.27);
    rxGroup.add(rxPlate);

    // Left and right brass binding posts
    const brassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d97706',
        roughness: 0.28,
        metalness: 0.82,
      })
    );
    const postGeo = this.trackGeo(new THREE.CylinderGeometry(0.08, 0.095, 0.46, 20));
    const leftPost = new THREE.Mesh(postGeo, brassMat);
    leftPost.position.set(-0.78, 0.36, 0);
    leftPost.castShadow = true;
    rxGroup.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, brassMat);
    rightPost.position.set(0.78, 0.36, 0);
    rightPost.castShadow = true;
    rxGroup.add(rightPost);

    // Axial lead wire through resistor
    const leadWire = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 1.56, 12)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#cbd5e1',
          roughness: 0.25,
          metalness: 0.88,
        })
      )
    );
    leadWire.rotation.z = Math.PI / 2;
    leadWire.position.set(0, 0.54, 0);
    rxGroup.add(leadWire);

    // Ceramic axial resistor body (clickable!)
    this.resistorVisualGroup = new THREE.Group();
    rxGroup.add(this.resistorVisualGroup);

    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e5c99f',
        roughness: 0.42,
        metalness: 0.05,
      })
    );
    const resCenter = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.155, 0.155, 0.86, 28)),
      bodyMat
    );
    resCenter.rotation.z = Math.PI / 2;
    resCenter.position.set(0, 0.54, 0);
    resCenter.castShadow = true;
    this.resistorVisualGroup.add(resCenter);

    const capGeo = this.trackGeo(new THREE.CylinderGeometry(0.185, 0.185, 0.16, 28));
    const capL = new THREE.Mesh(capGeo, bodyMat);
    capL.rotation.z = Math.PI / 2;
    capL.position.set(-0.38, 0.54, 0);
    this.resistorVisualGroup.add(capL);

    const capR = new THREE.Mesh(capGeo, bodyMat);
    capR.rotation.z = Math.PI / 2;
    capR.position.set(0.38, 0.54, 0);
    this.resistorVisualGroup.add(capR);

    // 4 dynamic EIA color bands
    const bandPositions = [-0.22, -0.07, 0.08, 0.25];
    this.resistorBandMats = [];
    for (const bx of bandPositions) {
      const mat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#1e293b',
          roughness: 0.35,
          metalness: 0.1,
        })
      );
      this.resistorBandMats.push(mat);
      const band = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.162, 0.162, 0.075, 28)),
        mat
      );
      band.rotation.z = Math.PI / 2;
      band.position.set(bx, 0.54, 0);
      this.resistorVisualGroup.add(band);
      this.resistorHitTargets.push(band);
    }

    // 3D Semiconductor Diode body (black epoxy cylinder + metallic silver cathode ring)
    this.diodeVisualGroup = new THREE.Group();
    this.diodeVisualGroup.visible = false;
    rxGroup.add(this.diodeVisualGroup);

    const diodeBody = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.175, 0.175, 0.88, 28)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#0f172a',
          roughness: 0.28,
          metalness: 0.18,
        })
      )
    );
    diodeBody.rotation.z = Math.PI / 2;
    diodeBody.position.set(0, 0.54, 0);
    diodeBody.castShadow = true;
    this.diodeVisualGroup.add(diodeBody);

    // Silver cathode (-) ring: left (-0.28) for forward (Black on right Anode), right (+0.28) for reverse
    this.diodeCathodeBand = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.182, 0.182, 0.15, 28)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#e2e8f0',
          roughness: 0.2,
          metalness: 0.85,
        })
      )
    );
    this.diodeCathodeBand.rotation.z = Math.PI / 2;
    this.diodeCathodeBand.position.set(-0.28, 0.54, 0);
    this.diodeVisualGroup.add(this.diodeCathodeBand);

    this.resistorHitTargets.push(resCenter, capL, capR, diodeBody, this.diodeCathodeBand, cradleBase);

    this.rxAnchor = new THREE.Object3D();
    this.rxAnchor.position.set(0, 1.15, 0);
    rxGroup.add(this.rxAnchor);

    // --- 2. Short-Circuit Contact Pad (clickable to toggle 短接调零) ---
    const shortGroup = new THREE.Group();
    shortGroup.position.set(2.2, DECK_Y + 0.02, 1.05);
    this.stage.scene.add(shortGroup);

    const shortBase = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.75, 0.12, 0.72)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#1e293b',
          roughness: 0.55,
          metalness: 0.15,
        })
      )
    );
    shortBase.position.y = 0.06;
    shortBase.castShadow = true;
    shortBase.receiveShadow = true;
    shortGroup.add(shortBase);

    const copperPad = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.24, 0.26, 0.06, 28)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#d97706',
          roughness: 0.25,
          metalness: 0.85,
        })
      )
    );
    copperPad.position.set(0, 0.15, -0.08);
    copperPad.castShadow = true;
    shortGroup.add(copperPad);

    this.shortGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#10b981',
        emissiveIntensity: 0,
        transparent: true,
        opacity: 0.0,
      })
    );
    const shortRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.28, 0.022, 10, 28)),
      this.shortGlowMat
    );
    shortRing.rotation.x = Math.PI / 2;
    shortRing.position.set(0, 0.17, -0.08);
    shortGroup.add(shortRing);

    const shortPlateW = 1.4;
    const shortPlateH = 0.22;
    const shortPlate = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(shortPlateW, shortPlateH)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: this.trackTex(
            createSilkscreenPlateTexture(shortPlateW, shortPlateH, '短接调零区', '#047857', aniso)
          ),
          roughness: 0.45,
        })
      )
    );
    shortPlate.rotation.x = -Math.PI / 2;
    shortPlate.position.set(0, 0.125, 0.22);
    shortGroup.add(shortPlate);

    this.shortHitTargets.push(shortBase, copperPad, shortPlate);
  }

  private buildProbesAndCables(): void {
    const buildProbe = (color: string) => {
      const grp = new THREE.Group();

      // Tapered stainless steel tip pointing to local (0, 0, 0)
      const tipMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#e2e8f0',
          roughness: 0.2,
          metalness: 0.9,
        })
      );
      const tipCone = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(0.026, 0.26, 16)),
        tipMat
      );
      tipCone.rotation.x = Math.PI;
      tipCone.position.y = 0.13;
      grp.add(tipCone);

      // Insulated grip handle extending along +Y
      const handleMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.42,
          metalness: 0.08,
        })
      );
      const guardRing = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.082, 0.068, 0.06, 20)),
        handleMat
      );
      guardRing.position.y = 0.29;
      grp.add(guardRing);

      const grip = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.058, 0.066, 0.72, 20)),
        handleMat
      );
      grip.position.y = 0.67;
      grip.castShadow = true;
      grp.add(grip);

      return grp;
    };

    this.redProbeGroup = buildProbe('#dc2626');
    this.blackProbeGroup = buildProbe('#1e293b');
    this.stage.scene.add(this.redProbeGroup, this.blackProbeGroup);

    this.redCableMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dc2626',
        roughness: 0.48,
        metalness: 0.05,
      })
    );
    this.blackCableMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.52,
        metalness: 0.08,
      })
    );

    // Current flow indicator beads (gold/amber glowing spheres showing "红进黑出")
    const beadGeo = this.trackGeo(new THREE.SphereGeometry(0.044, 14, 14));
    const beadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 0.85,
        roughness: 0.2,
      })
    );

    for (let i = 0; i < BEAD_COUNT_PER_CABLE; i++) {
      const mBlk = new THREE.Mesh(beadGeo, beadMat);
      this.stage.scene.add(mBlk);
      this.currentBeads.push({
        mesh: mBlk,
        lane: 'black',
        phase: i / BEAD_COUNT_PER_CABLE,
      });

      const mRed = new THREE.Mesh(beadGeo, beadMat);
      this.stage.scene.add(mRed);
      this.currentBeads.push({
        mesh: mRed,
        lane: 'red',
        phase: i / BEAD_COUNT_PER_CABLE,
      });
    }

    for (let i = 0; i < 3; i++) {
      const mRx = new THREE.Mesh(beadGeo, beadMat);
      this.stage.scene.add(mRx);
      this.currentBeads.push({
        mesh: mRx,
        lane: 'rx',
        phase: i / 3,
      });
    }
  }

  private buildInternalCutaway(): void {
    const aniso = this.getMaxAnisotropy();

    // Positioned cleanly on right-rear elevated glass stand so it never overlaps the meter or Rx
    this.internalGroup = new THREE.Group();
    this.internalGroup.position.set(2.15, 2.55, -1.68);
    this.internalGroup.rotation.x = -0.14;
    this.stage.scene.add(this.internalGroup);

    const boardW = 3.55;
    const boardH = 2.15;

    // Backing frame
    const frameMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.4,
        metalness: 0.45,
      })
    );
    const frameMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(boardW + 0.1, boardH + 0.1, 0.08)),
      frameMat
    );
    frameMesh.castShadow = true;
    this.internalGroup.add(frameMesh);

    // 1:1 schematic silkscreen front plate
    const schTex = this.trackTex(
      createInternalSchematicTexture(boardW, boardH, aniso)
    );
    const schPlane = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(boardW, boardH)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: schTex,
          roughness: 0.4,
          metalness: 0.04,
        })
      )
    );
    schPlane.position.z = 0.048;
    this.internalGroup.add(schPlane);

    // --- 1. 3D Microammeter Head G (left) ---
    const gGroup = new THREE.Group();
    gGroup.position.set(-0.92, 0.05, 0.14);
    this.internalGroup.add(gGroup);

    const gBody = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 28)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#f8fafc',
          roughness: 0.35,
          metalness: 0.1,
        })
      )
    );
    gBody.rotation.x = Math.PI / 2;
    gGroup.add(gBody);

    const gRim = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.28, 0.025, 10, 28)),
      frameMat
    );
    gRim.position.z = 0.07;
    gGroup.add(gRim);

    this.internalNeedlePivot = new THREE.Group();
    this.internalNeedlePivot.position.set(0, -0.1, 0.085);
    gGroup.add(this.internalNeedlePivot);

    const miniNeedle = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.018, 0.26, 0.01)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626' }))
    );
    miniNeedle.position.y = 0.13;
    this.internalNeedlePivot.add(miniNeedle);

    // --- 2. 3D Zero-Adjust Potentiometer R0 (center) ---
    const r0Group = new THREE.Group();
    r0Group.position.set(0.06, 0.05, 0.13);
    this.internalGroup.add(r0Group);

    const r0Track = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.68, 0.2, 0.12)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#0f766e',
          roughness: 0.45,
          metalness: 0.2,
        })
      )
    );
    r0Group.add(r0Track);

    this.internalWiperMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.11, 0.28, 0.16)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#fbbf24',
          roughness: 0.3,
          metalness: 0.5,
        })
      )
    );
    this.internalWiperMesh.position.set(0, 0.02, 0.02);
    r0Group.add(this.internalWiperMesh);

    // --- 3. 3D Internal Battery E (right: '-' on left, '+' gold nub on right toward black probe!) ---
    const batGroup = new THREE.Group();
    batGroup.position.set(1.04, 0.05, 0.15);
    this.internalGroup.add(batGroup);

    const batCyl = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.62, 24)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#1e3a8a',
          roughness: 0.35,
          metalness: 0.25,
        })
      )
    );
    batCyl.rotation.z = Math.PI / 2;
    batGroup.add(batCyl);

    // Gold positive cap on the RIGHT side (facing black probe '-' jack)
    const batPosBand = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.165, 0.165, 0.14, 24)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#dc2626',
          roughness: 0.3,
          metalness: 0.2,
        })
      )
    );
    batPosBand.rotation.z = Math.PI / 2;
    batPosBand.position.x = 0.24;
    batGroup.add(batPosBand);

    const batPosNub = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.08, 18)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#f59e0b',
          roughness: 0.2,
          metalness: 0.85,
        })
      )
    );
    batPosNub.rotation.z = Math.PI / 2;
    batPosNub.position.x = 0.34;
    batGroup.add(batPosNub);

    // --- Clean Internal Copper Bus Bars (Red jack -> G -> R0 -> E(-) | E(+) -> Black jack) ---
    const zWire = 0.13;
    const redJackPt = new THREE.Vector3(-1.42, -0.58, zWire);
    const leftTurn = new THREE.Vector3(-1.42, 0.05, zWire);
    const rightTurn = new THREE.Vector3(1.52, 0.05, zWire);
    const blackJackPt = new THREE.Vector3(1.52, -0.58, zWire);

    this.internalLoopCurve = new THREE.CurvePath<THREE.Vector3>();
    this.internalLoopCurve.add(new THREE.LineCurve3(redJackPt, leftTurn));
    this.internalLoopCurve.add(new THREE.LineCurve3(leftTurn, rightTurn));
    this.internalLoopCurve.add(new THREE.LineCurve3(rightTurn, blackJackPt));

    const wireMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#b45309',
        roughness: 0.3,
        metalness: 0.8,
      })
    );
    const busTube = new THREE.Mesh(
      this.trackGeo(new THREE.TubeGeometry(this.internalLoopCurve, 36, 0.02, 8, false)),
      wireMat
    );
    this.internalGroup.add(busTube);

    // Red (+) and Black (-) internal terminal dots
    const redDot = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.065, 16, 16)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.3 }))
    );
    redDot.position.copy(redJackPt);
    this.internalGroup.add(redDot);

    const blkDot = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.065, 16, 16)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3 }))
    );
    blkDot.position.copy(blackJackPt);
    this.internalGroup.add(blkDot);

    // Animated internal current beads (flowing Red jack -> G -> R0 -> E(-) -> E(+) -> Black jack)
    const iBeadGeo = this.trackGeo(new THREE.SphereGeometry(0.04, 12, 12));
    const iBeadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 0.9,
      })
    );
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(iBeadGeo, iBeadMat);
      this.internalGroup.add(m);
      this.internalBeads.push({ mesh: m, phase: i / 8 });
    }

    // Label anchor above cutaway board
    this.internalAnchor = new THREE.Object3D();
    this.internalAnchor.position.set(0, boardH / 2 + 0.3, 0.1);
    this.internalGroup.add(this.internalAnchor);

    // Start hidden unless enabled
    this.internalScale = this.config.showInternalCutaway ? 1 : 0;
    this.internalGroup.visible = this.config.showInternalCutaway;
    this.internalGroup.scale.setScalar(Math.max(0.001, this.internalScale));
  }

  private getTargetProbePoses(mode: ProbeConnectionMode): {
    red: ProbePose;
    black: ProbePose;
  } {
    if (mode === 'short') {
      // Both tips touch cleanly on top of the copper shorting pad
      return {
        red: {
          tip: new THREE.Vector3(2.18, DECK_Y + 0.21, 0.97),
          handleDir: new THREE.Vector3(-0.55, 0.72, 0.42).normalize(),
        },
        black: {
          tip: new THREE.Vector3(2.22, DECK_Y + 0.21, 0.97),
          handleDir: new THREE.Vector3(0.55, 0.72, 0.42).normalize(),
        },
      };
    }

    if (mode === 'measure') {
      // Red probe touches left Rx binding post, Black probe touches right Rx binding post
      return {
        red: {
          tip: new THREE.Vector3(1.42, DECK_Y + 0.61, -0.35),
          handleDir: new THREE.Vector3(-0.42, 0.78, 0.46).normalize(),
        },
        black: {
          tip: new THREE.Vector3(2.98, DECK_Y + 0.61, -0.35),
          handleDir: new THREE.Vector3(0.42, 0.78, 0.46).normalize(),
        },
      };
    }

    // 'open': probes rest apart on the front-right of the bench
    return {
      red: {
        tip: new THREE.Vector3(1.38, DECK_Y + 0.12, 1.72),
        handleDir: new THREE.Vector3(-0.32, 0.42, 0.85).normalize(),
      },
      black: {
        tip: new THREE.Vector3(3.02, DECK_Y + 0.12, 1.72),
        handleDir: new THREE.Vector3(0.32, 0.42, 0.85).normalize(),
      },
    };
  }

  private snapProbesToTarget(): void {
    const poses = this.getTargetProbePoses(this.config.connection);
    this.currentRedTip.copy(poses.red.tip);
    this.currentRedDir.copy(poses.red.handleDir);
    this.currentBlackTip.copy(poses.black.tip);
    this.currentBlackDir.copy(poses.black.handleDir);
    this.applyProbeTransforms();
  }

  private applyProbeTransforms(): void {
    const up = new THREE.Vector3(0, 1, 0);
    this.redProbeGroup.position.copy(this.currentRedTip);
    this.redProbeGroup.quaternion.setFromUnitVectors(up, this.currentRedDir);

    this.blackProbeGroup.position.copy(this.currentBlackTip);
    this.blackProbeGroup.quaternion.setFromUnitVectors(up, this.currentBlackDir);
  }

  private rebuildCables(): void {
    this.meterTiltGroup.updateMatrixWorld(true);
    this.redJackAnchor.getWorldPosition(this.tmpRedJackWorld);
    this.blackJackAnchor.getWorldPosition(this.tmpBlackJackWorld);

    // Tail of each probe handle (1.02 units along handleDir from tip)
    const redTail = this.currentRedTip
      .clone()
      .addScaledVector(this.currentRedDir, 1.02);
    const blackTail = this.currentBlackTip
      .clone()
      .addScaledVector(this.currentBlackDir, 1.02);

    // Zero-crossing channels:
    // Red cable stays in the outer-front-left lane (z = 1.92) -> sweeps up to red probe tail
    // Black cable stays in the inner-right lane (z = 1.48) -> sweeps up to black probe tail
    const redPts = [
      this.tmpRedJackWorld.clone(),
      new THREE.Vector3(this.tmpRedJackWorld.x - 0.15, DECK_Y + 0.14, 1.82),
      new THREE.Vector3(0.15, DECK_Y + 0.08, 1.96),
      new THREE.Vector3(
        Math.min(redTail.x - 0.25, 1.25),
        DECK_Y + 0.26,
        Math.max(redTail.z + 0.35, 1.55)
      ),
      redTail,
    ];

    const blackPts = [
      this.tmpBlackJackWorld.clone(),
      new THREE.Vector3(this.tmpBlackJackWorld.x + 0.25, DECK_Y + 0.16, 1.42),
      new THREE.Vector3(1.15, DECK_Y + 0.12, 1.46),
      new THREE.Vector3(
        Math.max(blackTail.x + 0.18, 2.55),
        DECK_Y + 0.32,
        Math.max(blackTail.z + 0.32, 1.25)
      ),
      blackTail,
    ];

    this.redCableCurve = new THREE.CatmullRomCurve3(redPts);
    this.blackCableCurve = new THREE.CatmullRomCurve3(blackPts);

    if (this.redCableMesh) {
      this.stage.scene.remove(this.redCableMesh);
      this.redCableMesh.geometry.dispose();
    }
    if (this.blackCableMesh) {
      this.stage.scene.remove(this.blackCableMesh);
      this.blackCableMesh.geometry.dispose();
    }

    this.redCableMesh = new THREE.Mesh(
      new THREE.TubeGeometry(this.redCableCurve, 44, CABLE_RADIUS, 10, false),
      this.redCableMat
    );
    this.redCableMesh.castShadow = true;
    this.stage.scene.add(this.redCableMesh);

    this.blackCableMesh = new THREE.Mesh(
      new THREE.TubeGeometry(this.blackCableCurve, 44, CABLE_RADIUS, 10, false),
      this.blackCableMat
    );
    this.blackCableMesh.castShadow = true;
    this.stage.scene.add(this.blackCableMesh);
  }

  private syncResistorBands(rxOhm: number): void {
    const isDiode =
      this.config.testComponent === 'diode-fwd' ||
      this.config.testComponent === 'diode-rev';
    if (this.resistorVisualGroup && this.diodeVisualGroup) {
      this.resistorVisualGroup.visible = !isDiode;
      this.diodeVisualGroup.visible = isDiode;
      if (isDiode && this.diodeCathodeBand) {
        // Black probe (+ internal) touches RIGHT post (+X); Red probe (-) touches LEFT post (-X)
        // Forward conduction: Anode on right, Silver Cathode (-) ring on LEFT (-0.28)
        // Reverse cutoff: Silver Cathode (-) ring on RIGHT (+0.28)
        this.diodeCathodeBand.position.x =
          this.config.testComponent === 'diode-fwd' ? -0.28 : 0.28;
      }
    }
    if (isDiode) return;

    // Match closest preset or compute standard EIA 3-sig-fig bands
    const preset = RESISTOR_PRESETS.find(
      (p) => Math.abs(p.resistanceOhm - rxOhm) < 0.5
    );
    if (preset) {
      preset.bands.forEach((hex, idx) => {
        if (this.resistorBandMats[idx]) {
          this.resistorBandMats[idx].color.set(hex);
        }
      });
      return;
    }

    const digitColors = [
      '#1e293b',
      '#8b4513',
      '#dc2626',
      '#ea580c',
      '#eab308',
      '#16a34a',
      '#2563eb',
      '#7c3aed',
      '#64748b',
      '#f8fafc',
    ];
    const clamped = Math.max(1, Math.min(99000, Math.round(rxOhm)));
    const exp = Math.max(0, Math.floor(Math.log10(clamped)) - 1);
    const sig = Math.round(clamped / Math.pow(10, exp));
    const d1 = Math.min(9, Math.floor(sig / 10));
    const d2 = Math.min(9, sig % 10);
    const mult = Math.min(5, exp);

    if (this.resistorBandMats.length >= 4) {
      this.resistorBandMats[0].color.set(digitColors[d1]);
      this.resistorBandMats[1].color.set(digitColors[d2]);
      this.resistorBandMats[2].color.set(digitColors[mult]);
      this.resistorBandMats[3].color.set('#eab308');
    }
  }

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInsideCanvas = true;
    this.pointerDownPos.set(e.clientX, e.clientY);
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    // Direct 3D drag on Ω ADJ zero-adjust knob
    if (this.raycaster.intersectObjects(this.zeroHitTargets, false).length > 0) {
      this.draggingZeroKnob = true;
      this.dragStartX = e.clientX;
      this.dragStartZeroOffset = this.config.zeroOffset;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'ew-resize';
      return;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.draggingZeroKnob) {
      const dx = e.clientX - this.dragStartX;
      const nextZero = Math.max(
        -0.24,
        Math.min(0.24, this.dragStartZeroOffset + dx * 0.0018)
      );
      this.callbacks.onZeroOffsetChange(Number(nextZero.toFixed(4)));
      return;
    }

    // Hover cursor feedback
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    ) {
      return;
    }
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const interactive = [
      ...this.rangeHitTargets,
      ...this.zeroHitTargets,
      ...this.resistorHitTargets,
      ...this.shortHitTargets,
    ];
    const hit = this.raycaster.intersectObjects(interactive, false).length > 0;
    this.stage.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.draggingZeroKnob) {
      this.draggingZeroKnob = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'grab';
      this.pointerDownInsideCanvas = false;
      return;
    }

    if (!this.pointerDownInsideCanvas) return;
    this.pointerDownInsideCanvas = false;

    const moved = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (moved > 6) return; // was an orbit drag, not a click

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    // 1. Click rotary switch -> cycle ×1 / ×10 / ×100 / ×1k
    if (this.raycaster.intersectObjects(this.rangeHitTargets, false).length > 0) {
      this.callbacks.onRangeClick(getNextRangeId(this.config.range));
      return;
    }

    // 2. Click shorting pad -> toggle 'short' mode
    if (this.raycaster.intersectObjects(this.shortHitTargets, false).length > 0) {
      const next: ProbeConnectionMode =
        this.config.connection === 'short' ? 'measure' : 'short';
      this.callbacks.onConnectionToggle(next);
      return;
    }

    // 3. Click resistor stand -> enter 'measure' or cycle standard Rx presets
    if (
      this.raycaster.intersectObjects(this.resistorHitTargets, false).length > 0
    ) {
      if (this.config.connection !== 'measure') {
        this.callbacks.onConnectionToggle('measure');
      } else {
        const curIdx = RESISTOR_PRESETS.findIndex(
          (p) => Math.abs(p.resistanceOhm - this.config.rxOhm) < 0.5
        );
        const nextPreset =
          RESISTOR_PRESETS[(curIdx + 1) % RESISTOR_PRESETS.length];
        this.callbacks.onResistorCycle(nextPreset.resistanceOhm);
      }
    }
  };

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  public updateConfig(nextConfig: MultimeterConfig): void {
    const rxChanged = Math.abs(nextConfig.rxOhm - this.config.rxOhm) > 0.01;
    this.config = { ...nextConfig };
    this.telemetry = solveMultimeter(this.config);
    if (rxChanged) {
      this.syncResistorBands(this.config.rxOhm);
    }
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setCameraPreset(presetId: MultimeterCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    // 1. Second-order damped spring dynamics for analog meter pointer
    const targetAngle = this.telemetry.pointerAngleRad;
    const omega = 13.5;
    const zeta = 0.72;
    const accel =
      omega * omega * (targetAngle - this.needleAngleRad) -
      2 * zeta * omega * this.needleVelRad;
    this.needleVelRad += accel * dt;
    this.needleAngleRad += this.needleVelRad * dt;
    // Rotate around +Z by -angle so negative angle points left (∞) and positive points right (0)
    this.needlePivot.rotation.z = -this.needleAngleRad;
    this.internalNeedlePivot.rotation.z = -this.needleAngleRad * 0.85;

    // 2. Smooth rotary range switch rotation
    const targetKnobRad = -THREE.MathUtils.degToRad(
      this.telemetry.rangeSpec.knobAngleDeg
    );
    this.knobAngleRad += (targetKnobRad - this.knobAngleRad) * Math.min(1, dt * 14);
    this.rangeKnobPivot.rotation.z = this.knobAngleRad;

    // 3. Zero-adjust knob rotation & needsZeroing amber pulse
    const targetZeroRot = -this.config.zeroOffset * 8.5;
    this.zeroKnobRotRad +=
      (targetZeroRot - this.zeroKnobRotRad) * Math.min(1, dt * 14);
    this.zeroKnobPivot.rotation.z = this.zeroKnobRotRad;

    if (this.telemetry.needsZeroing) {
      const pulse = 0.45 + 0.45 * Math.sin(now * 0.006);
      this.zeroGlowRingMat.emissiveIntensity = 0.4 + pulse * 0.7;
      this.zeroGlowRingMat.opacity = 0.55 + pulse * 0.35;
    } else {
      this.zeroGlowRingMat.emissiveIntensity = 0.0;
      this.zeroGlowRingMat.opacity = 0.16;
    }

    // Internal potentiometer R0 slider tracks zeroOffset
    this.internalWiperMesh.position.x = THREE.MathUtils.clamp(
      this.config.zeroOffset * 1.15,
      -0.25,
      0.25
    );

    // 4. Shorting pad subtle contact ring
    const isShort = this.config.connection === 'short';
    this.shortGlowMat.opacity = isShort ? 0.78 : 0.0;
    this.shortGlowMat.emissiveIntensity = isShort ? 0.65 : 0.0;

    // 5. Smooth probe movement & cable rebuild
    const poses = this.getTargetProbePoses(this.config.connection);
    const lerpAlpha = Math.min(1, dt * 9);
    this.currentRedTip.lerp(poses.red.tip, lerpAlpha);
    this.currentRedDir.lerp(poses.red.handleDir, lerpAlpha).normalize();
    this.currentBlackTip.lerp(poses.black.tip, lerpAlpha);
    this.currentBlackDir.lerp(poses.black.handleDir, lerpAlpha).normalize();
    this.applyProbeTransforms();

    const rebuildKey = `${this.currentRedTip.x.toFixed(3)},${this.currentRedTip.y.toFixed(3)},${this.currentBlackTip.x.toFixed(3)}`;
    if (rebuildKey !== this.lastCableRebuildKey) {
      this.lastCableRebuildKey = rebuildKey;
      this.rebuildCables();
    }

    // 6. Current flow indicator beads (Black probe OUT -> Rx -> Red probe IN: 红进黑出!)
    const flowSpeed =
      this.config.connection === 'open'
        ? 0
        : Math.max(0.12, this.telemetry.deflectionRatio * 0.68);
    const showFlow = flowSpeed > 0.01 && this.telemetry.deflectionRatio > 0.015;

    for (const b of this.currentBeads) {
      b.mesh.visible = showFlow;
      if (!showFlow) continue;
      b.phase = (b.phase + flowSpeed * dt) % 1;

      if (b.lane === 'black' && this.blackCableCurve) {
        // Flows from '-' jack (t = 0) OUT to black probe tip (t = 1)
        this.blackCableCurve.getPointAt(b.phase, b.mesh.position);
      } else if (b.lane === 'red' && this.redCableCurve) {
        // Flows from red probe tip (t = 1) BACK INTO '+' jack (t = 0)
        this.redCableCurve.getPointAt(1 - b.phase, b.mesh.position);
      } else if (b.lane === 'rx') {
        if (this.config.connection === 'measure') {
          // Flows right-to-left across Rx (from black probe on right post to red probe on left post)
          b.mesh.position.lerpVectors(this.tmpRxRight, this.tmpRxLeft, b.phase);
        } else {
          // Short circuit contact glow
          b.mesh.position.copy(this.tmpShortContact);
          b.mesh.visible = false;
        }
      }
    }

    // 7. Internal cutaway scale animation & internal current beads
    const targetScale = this.config.showInternalCutaway ? 1 : 0;
    this.internalScale +=
      (targetScale - this.internalScale) * Math.min(1, dt * 10);
    if (this.internalScale < 0.02 && !this.config.showInternalCutaway) {
      this.internalGroup.visible = false;
    } else {
      this.internalGroup.visible = true;
      this.internalGroup.scale.setScalar(Math.max(0.01, this.internalScale));
    }

    for (const ib of this.internalBeads) {
      ib.mesh.visible = this.internalGroup.visible && showFlow;
      if (!ib.mesh.visible) continue;
      ib.phase = (ib.phase + flowSpeed * dt * 0.85) % 1;
      // Inside meter: flows from Red jack (+) -> G -> R0 -> E(-) -> E(+) -> Black jack (-)
      this.internalLoopCurve.getPointAt(ib.phase, ib.mesh.position);
    }

    // 8. Update camera rig & render
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    // 9. Project 3D label anchors to 2D screen coordinates
    const project = (obj: THREE.Object3D, visible = true): ProjectedPoint => {
      if (!visible) return { x: -999, y: -999, visible: false };
      obj.getWorldPosition(this.tmpWorldPos);
      return projectWorldToScreen(
        this.tmpWorldPos,
        this.stage.camera,
        this.container
      );
    };

    this.callbacks.onLabels({
      dialLabel: project(this.dialAnchor),
      rangeLabel: project(this.rangeAnchor),
      zeroLabel: project(this.zeroAnchor),
      rxLabel: project(this.rxAnchor),
      internalLabel: project(
        this.internalAnchor,
        this.config.showInternalCutaway && this.internalScale > 0.6
      ),
    });
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);

    if (this.redCableMesh) this.redCableMesh.geometry.dispose();
    if (this.blackCableMesh) this.blackCableMesh.geometry.dispose();
    this.disposableGeos.forEach((g) => g.dispose());
    this.disposableMats.forEach((m) => m.dispose());
    this.disposableTextures.forEach((t) => t.dispose());

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
