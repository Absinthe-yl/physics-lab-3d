import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  computeLivePressureKpa,
  computePressureAfterStrokes,
  evaluateGasPumpTelemetry,
} from './physics';
import {
  createBaseNameplateTexture,
  createPressureGaugeTexture,
  createPumpScaleTexture,
  pressureKpaToNeedleAngle,
} from './textures';
import {
  GAS_PUMP_CAMERA_PRESETS,
  GasPumpCameraPresetId,
  GasPumpConfig,
  GasPumpTelemetry,
  MAX_STROKES,
  StrokePhase,
} from './types';

export interface GasPumpLabels {
  vesselBadge: ProjectedPoint;
  pumpBadge: ProjectedPoint;
  k1Badge: ProjectedPoint;
  k2Badge: ProjectedPoint;
  handleBadge: ProjectedPoint;
}

export interface GasPumpSceneCallbacks {
  onTelemetry: (telemetry: GasPumpTelemetry) => void;
  onLabels: (labels: GasPumpLabels) => void;
}

interface MoleculeParticle {
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
}

interface ValveVisual {
  group: THREE.Group;
  flapperPivot: THREE.Group;
  statusRingMat: THREE.MeshStandardMaterial;
  arrowGroup: THREE.Group;
  currentAngle: number;
}

const VESSEL_X = -2.05;
const VESSEL_CENTER_Y = 2.42;
const PUMP_X = 1.95;
const PIPE_Y = 1.08;
const PIPE_VALVE_X = 0.35;
const PORT_VALVE_X = 2.86;
const PISTON_Y_MIN = 1.38;
const PISTON_Y_MAX = 3.38;
const PISTON_STROKE_H = PISTON_Y_MAX - PISTON_Y_MIN;
const ROD_LENGTH = 2.32;

const MAX_VESSEL_MOLECULES = 240;
const MAX_PUMP_MOLECULES = 56;
const FLOW_BEAD_COUNT = 16;

export class GasPumpScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: GasPumpSceneCallbacks;
  private maxAniso: number;

  private config: GasPumpConfig;
  private strokeCount = 0;
  private pistonNorm = 0;
  private strokeArmed = false;
  private strokePhase: StrokePhase = 'idle';
  private k1Open = false;
  private k2Open = false;

  // Smooth animated stroke playback
  private singleStrokeAnim: { active: boolean; elapsed: number; duration: number } = {
    active: false,
    elapsed: 0,
    duration: 1.35,
  };
  private isAutoPlaying = false;
  private autoPauseTimer = 0;

  // Smoothed gauge needle reading
  private displayedPressureKpa: number;

  // Direct 3D dragging state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane();
  private dragHitPoint = new THREE.Vector3();
  private pointerDownOnCanvas = false;
  private isDraggingHandle = false;
  private isHoveringHandle = false;
  private dragStartY = 0;
  private dragStartNorm = 0;
  private lastDragNorm = 0;

  // Dynamic 3D scene references
  private vesselSphere!: THREE.Mesh;
  private vesselTintMesh!: THREE.Mesh;
  private vesselTintMat!: THREE.MeshPhysicalMaterial;
  private vesselRiser!: THREE.Mesh;
  private vesselNeckGroup!: THREE.Group;
  private gaugeGroup!: THREE.Group;
  private gaugeFaceMat!: THREE.MeshStandardMaterial;
  private gaugeNeedlePivot!: THREE.Group;
  private currentVesselRadius = 1.08;

  private pumpGlassCylinder!: THREE.Mesh;
  private pumpTopFlange!: THREE.Mesh;
  private pumpTieRods: THREE.Mesh[] = [];
  private pumpScaleMesh!: THREE.Mesh;
  private pumpScaleMat!: THREE.MeshStandardMaterial;
  private pistonGroup!: THREE.Group;
  private pistonHeadMesh!: THREE.Mesh;
  private pistonRingTop!: THREE.Mesh;
  private pistonRingBot!: THREE.Mesh;
  private handleHitMesh!: THREE.Mesh;
  private handleGlowMat!: THREE.MeshStandardMaterial;
  private currentPumpRadius = 0.44;

  private pipeValve!: ValveVisual;
  private portValve!: ValveVisual;

  // Molecules & airflow InstancedMeshes
  private vesselMoleculesMesh!: THREE.InstancedMesh;
  private vesselMolecules: MoleculeParticle[] = [];
  private vesselMoleculeMat!: THREE.MeshStandardMaterial;

  private pumpMoleculesMesh!: THREE.InstancedMesh;
  private pumpMolecules: MoleculeParticle[] = [];

  private flowBeadsMesh!: THREE.InstancedMesh;
  private flowBeadMat!: THREE.MeshStandardMaterial;
  private flowPhase = 0;

  private dummy = new THREE.Object3D();
  private tempVec = new THREE.Vector3();
  private tempColor = new THREE.Color();

  private rafId = 0;
  private lastTime = 0;
  private lastTelemetryEmit = 0;
  private disposed = false;

  // Bound event listeners
  private onResizeBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;

  constructor(
    container: HTMLElement,
    initialConfig: GasPumpConfig,
    callbacks: GasPumpSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.displayedPressureKpa = initialConfig.p0Kpa;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 9,
    });
    this.maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      GAS_PUMP_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.4,
        maxDistance: 26,
        minHorizontalHalfSpan: 4.5,
      }
    );

    this.buildApparatus();
    this.initMolecules();
    this.applyGeometryScale();
    this.syncValveDirections();

    this.onResizeBound = () => {
      this.stage.resize();
      this.cameraRig.handleResize();
    };
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = (e) => this.handlePointerUp(e);

    window.addEventListener('resize', this.onResizeBound);
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);

    this.lastTime = performance.now();
    this.animate(this.lastTime);
  }

  private buildApparatus(): void {
    const scene = this.stage.scene;

    // Shared PBR materials
    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: '#2c3543',
      roughness: 0.42,
      metalness: 0.65,
    });
    const machinedAlumMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.28,
      metalness: 0.82,
    });
    const polishedSteelMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.16,
      metalness: 0.92,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a64a',
      roughness: 0.26,
      metalness: 0.86,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#c87544',
      roughness: 0.28,
      metalness: 0.85,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.85,
      metalness: 0.05,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#f8fdff',
      roughness: 0.06,
      metalness: 0.0,
      transmission: 0.88,
      transparent: true,
      opacity: 0.34,
      ior: 1.48,
      thickness: 0.22,
      depthWrite: false,
    });

    // 1. Machined Laboratory Base Platform
    const baseW = 7.8;
    const baseH = 0.26;
    const baseD = 3.1;
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, baseH, baseD),
      darkAnodizedMat
    );
    baseMesh.position.set(0.15, baseH / 2 + 0.04, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    scene.add(baseMesh);

    // Subtle metallic top trim slab
    const topTrim = new THREE.Mesh(
      new THREE.BoxGeometry(baseW - 0.16, 0.03, baseD - 0.16),
      machinedAlumMat
    );
    topTrim.position.set(0.15, baseH + 0.045, 0);
    topTrim.receiveShadow = true;
    scene.add(topTrim);

    // 4 Rubber Feet
    const footGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.05, 20);
    for (const fx of [-3.4, 3.7]) {
      for (const fz of [-1.25, 1.25]) {
        const foot = new THREE.Mesh(footGeo, rubberMat);
        foot.position.set(fx, 0.025, fz);
        scene.add(foot);
      }
    }

    // Front 1:1 Base Nameplate (ONLY displays '变质量气体打气抽气实验台')
    const plaqueW = 3.2;
    const plaqueH = 0.2;
    const plaqueTex = createBaseNameplateTexture(plaqueW, plaqueH, this.maxAniso);
    const plaqueMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.35,
        metalness: 0.25,
      })
    );
    plaqueMesh.position.set(0.15, baseH / 2 + 0.04, baseD / 2 + 0.006);
    scene.add(plaqueMesh);

    // 2. Left Side: Borosilicate Spherical Pressure Vessel (V)
    const vesselPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.62, 0.42, 32),
      darkAnodizedMat
    );
    vesselPedestal.position.set(VESSEL_X, 0.51, 0);
    vesselPedestal.castShadow = true;
    vesselPedestal.receiveShadow = true;
    scene.add(vesselPedestal);

    // Vertical brass riser from manifold block up to bottom of vessel
    this.vesselRiser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 1.0, 24),
      brassMat
    );
    this.vesselRiser.position.set(VESSEL_X, 1.0, 0);
    this.vesselRiser.castShadow = true;
    scene.add(this.vesselRiser);

    // Soft internal pressure tint sphere
    this.vesselTintMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.4,
      metalness: 0.0,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    this.vesselTintMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.965, 40, 32),
      this.vesselTintMat
    );
    this.vesselTintMesh.position.set(VESSEL_X, VESSEL_CENTER_Y, 0);
    scene.add(this.vesselTintMesh);

    // Outer Borosilicate Glass Vessel Sphere
    this.vesselSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, 48, 36),
      glassMat
    );
    this.vesselSphere.position.set(VESSEL_X, VESSEL_CENTER_Y, 0);
    this.vesselSphere.renderOrder = 3;
    scene.add(this.vesselSphere);

    // Equatorial machined support ring around vessel
    const vesselCollarBot = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.045, 16, 32),
      brassMat
    );
    vesselCollarBot.rotation.x = Math.PI / 2;
    vesselCollarBot.position.set(VESSEL_X, 0.72, 0);
    scene.add(vesselCollarBot);

    // Vessel top neck & Bourdon Pressure Gauge group (moves vertically with vessel radius)
    this.vesselNeckGroup = new THREE.Group();
    this.vesselNeckGroup.position.set(VESSEL_X, VESSEL_CENTER_Y + 1.08, 0);
    scene.add(this.vesselNeckGroup);

    const neckFlange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.24, 0.16, 28),
      brassMat
    );
    neckFlange.position.y = 0.04;
    neckFlange.castShadow = true;
    this.vesselNeckGroup.add(neckFlange);

    const gaugeStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.36, 20),
      brassMat
    );
    gaugeStem.position.y = 0.28;
    gaugeStem.castShadow = true;
    this.vesselNeckGroup.add(gaugeStem);

    // Analog Bourdon Pressure Gauge (radius 0.56)
    this.gaugeGroup = new THREE.Group();
    this.gaugeGroup.position.set(0, 0.88, 0);
    this.vesselNeckGroup.add(this.gaugeGroup);

    const gaugeR = 0.56;
    const gaugeBody = new THREE.Mesh(
      new THREE.CylinderGeometry(gaugeR + 0.05, gaugeR + 0.05, 0.2, 48),
      polishedSteelMat
    );
    gaugeBody.rotation.x = Math.PI / 2;
    gaugeBody.castShadow = true;
    this.gaugeGroup.add(gaugeBody);

    const gaugeBezel = new THREE.Mesh(
      new THREE.TorusGeometry(gaugeR + 0.015, 0.042, 16, 48),
      darkAnodizedMat
    );
    gaugeBezel.position.z = 0.095;
    this.gaugeGroup.add(gaugeBezel);

    // 1:1 2048x2048 Bourdon dial face
    const gaugeTex = createPressureGaugeTexture(this.config.p0Kpa, this.maxAniso);
    this.gaugeFaceMat = new THREE.MeshStandardMaterial({
      map: gaugeTex,
      roughness: 0.42,
      metalness: 0.02,
    });
    const gaugeFace = new THREE.Mesh(
      new THREE.CircleGeometry(gaugeR, 48),
      this.gaugeFaceMat
    );
    gaugeFace.position.z = 0.103;
    this.gaugeGroup.add(gaugeFace);

    // Live Swinging Needle Pivot
    this.gaugeNeedlePivot = new THREE.Group();
    this.gaugeNeedlePivot.position.set(0, 0, 0.116);
    this.gaugeGroup.add(this.gaugeNeedlePivot);

    const needleMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.35,
      metalness: 0.2,
    });
    const needleBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, gaugeR * 0.78, 0.012),
      needleMat
    );
    needleBlade.position.y = gaugeR * 0.31;
    this.gaugeNeedlePivot.add(needleBlade);

    const needleTail = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, gaugeR * 0.2, 0.012),
      darkAnodizedMat
    );
    needleTail.position.y = -gaugeR * 0.1;
    this.gaugeNeedlePivot.add(needleTail);

    const needleHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.024, 24),
      brassMat
    );
    needleHub.rotation.x = Math.PI / 2;
    needleHub.position.z = 0.008;
    this.gaugeNeedlePivot.add(needleHub);

    // Protective glass cover over gauge
    const gaugeGlass = new THREE.Mesh(
      new THREE.CircleGeometry(gaugeR, 48),
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.05,
        metalness: 0.0,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    gaugeGlass.position.z = 0.132;
    gaugeGlass.renderOrder = 4;
    this.gaugeGroup.add(gaugeGlass);

    // 3. Center: Copper Manifold Pipe & Two Brass One-Way Check Valves
    const pipeR = 0.072;
    const elbowX = -0.76;
    const lowerPipeY = 0.64;

    // Lower horizontal pipe from vessel manifold (-2.05, 0.64) to (-0.76, 0.64)
    const pipeLen1 = elbowX - VESSEL_X;
    const pipeSeg1 = new THREE.Mesh(
      new THREE.CylinderGeometry(pipeR, pipeR, pipeLen1, 20),
      copperMat
    );
    pipeSeg1.rotation.z = Math.PI / 2;
    pipeSeg1.position.set((VESSEL_X + elbowX) / 2, lowerPipeY, 0);
    pipeSeg1.castShadow = true;
    scene.add(pipeSeg1);

    // Elbow sphere 1
    const elbow1 = new THREE.Mesh(new THREE.SphereGeometry(pipeR * 1.18, 20, 16), brassMat);
    elbow1.position.set(elbowX, lowerPipeY, 0);
    scene.add(elbow1);

    // Vertical copper riser from (-0.76, 0.64) to (-0.76, 1.08)
    const pipeSeg2 = new THREE.Mesh(
      new THREE.CylinderGeometry(pipeR, pipeR, PIPE_Y - lowerPipeY, 20),
      copperMat
    );
    pipeSeg2.position.set(elbowX, (lowerPipeY + PIPE_Y) / 2, 0);
    pipeSeg2.castShadow = true;
    scene.add(pipeSeg2);

    // Elbow sphere 2
    const elbow2 = new THREE.Mesh(new THREE.SphereGeometry(pipeR * 1.18, 20, 16), brassMat);
    elbow2.position.set(elbowX, PIPE_Y, 0);
    scene.add(elbow2);

    // Main horizontal copper pipe from (-0.76, 1.08) to pump base (1.95, 1.08)
    const pipeSeg3LeftLen = PIPE_VALVE_X - 0.24 - elbowX;
    const pipeSeg3Left = new THREE.Mesh(
      new THREE.CylinderGeometry(pipeR, pipeR, pipeSeg3LeftLen, 20),
      copperMat
    );
    pipeSeg3Left.rotation.z = Math.PI / 2;
    pipeSeg3Left.position.set(elbowX + pipeSeg3LeftLen / 2, PIPE_Y, 0);
    pipeSeg3Left.castShadow = true;
    scene.add(pipeSeg3Left);

    const pipeSeg3RightLen = PUMP_X - (PIPE_VALVE_X + 0.24);
    const pipeSeg3Right = new THREE.Mesh(
      new THREE.CylinderGeometry(pipeR, pipeR, pipeSeg3RightLen, 20),
      copperMat
    );
    pipeSeg3Right.rotation.z = Math.PI / 2;
    pipeSeg3Right.position.set(PIPE_VALVE_X + 0.24 + pipeSeg3RightLen / 2, PIPE_Y, 0);
    pipeSeg3Right.castShadow = true;
    scene.add(pipeSeg3Right);

    // Side copper stub from pump base (1.95, 1.08) to external port valve (2.86, 1.08)
    const portStubLen = PORT_VALVE_X - 0.24 - PUMP_X;
    const portStub = new THREE.Mesh(
      new THREE.CylinderGeometry(pipeR, pipeR, portStubLen, 20),
      copperMat
    );
    portStub.rotation.z = Math.PI / 2;
    portStub.position.set(PUMP_X + portStubLen / 2, PIPE_Y, 0);
    portStub.castShadow = true;
    scene.add(portStub);

    // External brass intake/exhaust nozzle beyond port valve
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.08, 0.22, 24),
      brassMat
    );
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.set(PORT_VALVE_X + 0.34, PIPE_Y, 0);
    nozzle.castShadow = true;
    scene.add(nozzle);

    // Support post under pipe valve
    const valveStand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.06, PIPE_Y - 0.32, 16),
      darkAnodizedMat
    );
    valveStand.position.set(PIPE_VALVE_X, (PIPE_Y + 0.32) / 2 - 0.06, 0);
    scene.add(valveStand);

    // Build the two brass one-way check valves with cutaway glass & hinged flapper
    this.pipeValve = this.createCheckValve(PIPE_VALVE_X, PIPE_Y, brassMat, glassMat);
    this.portValve = this.createCheckValve(PORT_VALVE_X, PIPE_Y, brassMat, glassMat);

    // 4. Right Side: Vertical Glass Pump Cylinder (ΔV)
    const pumpPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.68, 0.94, 32),
      darkAnodizedMat
    );
    pumpPedestal.position.set(PUMP_X, 0.77, 0);
    pumpPedestal.castShadow = true;
    pumpPedestal.receiveShadow = true;
    scene.add(pumpPedestal);

    const pumpBottomFlange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.66, 0.12, 36),
      brassMat
    );
    pumpBottomFlange.position.set(PUMP_X, 1.24, 0);
    pumpBottomFlange.castShadow = true;
    scene.add(pumpBottomFlange);

    // Glass cylinder wall (unit radius 1 scaled dynamically in applyGeometryScale)
    const cylH = PISTON_Y_MAX - 1.24 + 0.28;
    this.pumpGlassCylinder = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.0, cylH, 40, 1, true),
      glassMat
    );
    this.pumpGlassCylinder.position.set(PUMP_X, 1.24 + cylH / 2, 0);
    this.pumpGlassCylinder.renderOrder = 3;
    scene.add(this.pumpGlassCylinder);

    // Top brass collar
    this.pumpTopFlange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.66, 0.14, 36),
      brassMat
    );
    this.pumpTopFlange.position.set(PUMP_X, 1.24 + cylH + 0.04, 0);
    this.pumpTopFlange.castShadow = true;
    scene.add(this.pumpTopFlange);

    // 4 stainless tie-rods around pump cylinder
    const tieRodGeo = new THREE.CylinderGeometry(0.024, 0.024, cylH + 0.16, 12);
    for (let i = 0; i < 4; i++) {
      const rod = new THREE.Mesh(tieRodGeo, polishedSteelMat);
      rod.position.set(PUMP_X, 1.24 + cylH / 2 + 0.02, 0);
      rod.castShadow = true;
      scene.add(rod);
      this.pumpTieRods.push(rod);
    }

    // Side 1:1 vertical graduated scale plaque (0 to ΔV L)
    const scaleW = 0.34;
    const scaleH = PISTON_STROKE_H + 0.22;
    const scaleTex = createPumpScaleTexture(
      scaleW,
      scaleH,
      this.config.pumpVolumeL,
      this.maxAniso
    );
    this.pumpScaleMat = new THREE.MeshStandardMaterial({
      map: scaleTex,
      roughness: 0.38,
      metalness: 0.08,
    });
    this.pumpScaleMesh = new THREE.Mesh(
      new THREE.BoxGeometry(scaleW, scaleH, 0.026),
      [
        machinedAlumMat,
        machinedAlumMat,
        machinedAlumMat,
        machinedAlumMat,
        this.pumpScaleMat,
        machinedAlumMat,
      ]
    );
    this.pumpScaleMesh.position.set(PUMP_X + 0.88, PISTON_Y_MIN + PISTON_STROKE_H / 2, 0.12);
    scene.add(this.pumpScaleMesh);

    // Piston & T-Shaped Handle Assembly
    this.pistonGroup = new THREE.Group();
    this.pistonGroup.position.set(PUMP_X, PISTON_Y_MIN, 0);
    scene.add(this.pistonGroup);

    this.pistonHeadMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.94, 0.94, 0.22, 36),
      machinedAlumMat
    );
    this.pistonHeadMesh.castShadow = true;
    this.pistonGroup.add(this.pistonHeadMesh);

    const oRingGeo = new THREE.TorusGeometry(0.94, 0.042, 12, 36);
    this.pistonRingTop = new THREE.Mesh(oRingGeo, rubberMat);
    this.pistonRingTop.rotation.x = Math.PI / 2;
    this.pistonRingTop.position.y = 0.06;
    this.pistonGroup.add(this.pistonRingTop);

    this.pistonRingBot = new THREE.Mesh(oRingGeo, rubberMat);
    this.pistonRingBot.rotation.x = Math.PI / 2;
    this.pistonRingBot.position.y = -0.06;
    this.pistonGroup.add(this.pistonRingBot);

    const pistonRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, ROD_LENGTH, 20),
      polishedSteelMat
    );
    pistonRod.position.y = ROD_LENGTH / 2 + 0.06;
    pistonRod.castShadow = true;
    this.pistonGroup.add(pistonRod);

    // T-Shaped Ergonomic Handle
    const handleY = ROD_LENGTH + 0.1;
    const handleCenter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.24, 24),
      darkAnodizedMat
    );
    handleCenter.position.y = handleY;
    handleCenter.castShadow = true;
    this.pistonGroup.add(handleCenter);

    const handleBarMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      roughness: 0.32,
      metalness: 0.15,
    });
    const handleBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 1.34, 28),
      handleBarMat
    );
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.y = handleY + 0.06;
    handleBar.castShadow = true;
    this.pistonGroup.add(handleBar);

    // End caps on T-handle
    const capGeo = new THREE.SphereGeometry(0.096, 20, 16);
    for (const sx of [-0.67, 0.67]) {
      const cap = new THREE.Mesh(capGeo, handleBarMat);
      cap.position.set(sx, handleY + 0.06, 0);
      this.pistonGroup.add(cap);
    }

    // Subtle interactive highlight ring around T-handle
    this.handleGlowMat = new THREE.MeshStandardMaterial({
      color: '#fb7185',
      emissive: '#f43f5e',
      emissiveIntensity: 0.18,
      roughness: 0.3,
      metalness: 0.4,
    });
    const handleRingL = new THREE.Mesh(
      new THREE.TorusGeometry(0.105, 0.018, 12, 24),
      this.handleGlowMat
    );
    handleRingL.rotation.y = Math.PI / 2;
    handleRingL.position.set(-0.36, handleY + 0.06, 0);
    this.pistonGroup.add(handleRingL);

    const handleRingR = handleRingL.clone();
    handleRingR.position.set(0.36, handleY + 0.06, 0);
    this.pistonGroup.add(handleRingR);

    // Generous invisible raycast hit-box covering handle + upper rod
    this.handleHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.95, 0.72),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.handleHitMesh.position.set(0, handleY, 0);
    this.pistonGroup.add(this.handleHitMesh);
  }

  private createCheckValve(
    x: number,
    y: number,
    brassMat: THREE.Material,
    glassMat: THREE.Material
  ): ValveVisual {
    const group = new THREE.Group();
    group.position.set(x, y, 0);
    this.stage.scene.add(group);

    // Left & right brass end collars
    const collarGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.09, 24);
    const leftCollar = new THREE.Mesh(collarGeo, brassMat);
    leftCollar.rotation.z = Math.PI / 2;
    leftCollar.position.x = -0.2;
    leftCollar.castShadow = true;
    group.add(leftCollar);

    const rightCollar = new THREE.Mesh(collarGeo, brassMat);
    rightCollar.rotation.z = Math.PI / 2;
    rightCollar.position.x = 0.2;
    rightCollar.castShadow = true;
    group.add(rightCollar);

    // Transparent glass valve inspection barrel
    const glassBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.155, 0.32, 28, 1, true),
      glassMat
    );
    glassBarrel.rotation.z = Math.PI / 2;
    glassBarrel.renderOrder = 3;
    group.add(glassBarrel);

    // Glowing status ring around valve
    const statusRingMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      emissive: '#10b981',
      emissiveIntensity: 0.0,
      roughness: 0.35,
      metalness: 0.5,
    });
    const statusRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.172, 0.022, 12, 28),
      statusRingMat
    );
    statusRing.rotation.y = Math.PI / 2;
    group.add(statusRing);

    // Directional group (rotated 0 for +X flow in evacuate, PI for -X flow in inflate)
    const arrowGroup = new THREE.Group();
    group.add(arrowGroup);

    // Hinged brass flapper disc inside valve
    const flapperPivot = new THREE.Group();
    flapperPivot.position.set(-0.02, 0.11, 0);
    arrowGroup.add(flapperPivot);

    const flapperDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.105, 0.022, 20),
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        roughness: 0.25,
        metalness: 0.8,
      })
    );
    flapperDisc.rotation.z = Math.PI / 2;
    flapperDisc.position.set(0.02, -0.11, 0);
    flapperPivot.add(flapperDisc);

    // Small directional flow chevron cone pointing along +X inside arrowGroup
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.12, 16),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.4,
        metalness: 0.5,
      })
    );
    cone.rotation.z = -Math.PI / 2;
    cone.position.set(0, 0.24, 0);
    arrowGroup.add(cone);

    return {
      group,
      flapperPivot,
      statusRingMat,
      arrowGroup,
      currentAngle: 0,
    };
  }

  private initMolecules(): void {
    const molGeo = new THREE.SphereGeometry(0.044, 12, 10);
    this.vesselMoleculeMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.22,
      metalness: 0.12,
    });

    this.vesselMoleculesMesh = new THREE.InstancedMesh(
      molGeo,
      this.vesselMoleculeMat,
      MAX_VESSEL_MOLECULES
    );
    this.stage.scene.add(this.vesselMoleculesMesh);

    for (let i = 0; i < MAX_VESSEL_MOLECULES; i++) {
      // Uniform random point inside unit sphere (r <= 0.84)
      let x = 0;
      let y = 0;
      let z = 0;
      do {
        x = (Math.random() * 2 - 1) * 0.84;
        y = (Math.random() * 2 - 1) * 0.84;
        z = (Math.random() * 2 - 1) * 0.84;
      } while (x * x + y * y + z * z > 0.84 * 0.84);

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 0.75 + Math.random() * 0.55;
      this.vesselMolecules.push({
        px: x,
        py: y,
        pz: z,
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.sin(phi) * Math.sin(theta) * speed,
        vz: Math.cos(phi) * speed,
      });
    }

    // Pump internal molecules
    const pumpMolMat = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      roughness: 0.25,
      metalness: 0.1,
    });
    this.pumpMoleculesMesh = new THREE.InstancedMesh(
      molGeo,
      pumpMolMat,
      MAX_PUMP_MOLECULES
    );
    this.stage.scene.add(this.pumpMoleculesMesh);

    for (let i = 0; i < MAX_PUMP_MOLECULES; i++) {
      const r = Math.sqrt(Math.random()) * 0.76;
      const a = Math.random() * Math.PI * 2;
      this.pumpMolecules.push({
        px: Math.cos(a) * r,
        py: Math.random(),
        pz: Math.sin(a) * r,
        vx: (Math.random() - 0.5) * 1.4,
        vy: (Math.random() - 0.5) * 1.4,
        vz: (Math.random() - 0.5) * 1.4,
      });
    }

    // Airflow indicator beads along pipe & port
    this.flowBeadMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    this.flowBeadsMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.042, 10, 8),
      this.flowBeadMat,
      FLOW_BEAD_COUNT
    );
    this.stage.scene.add(this.flowBeadsMesh);
  }

  private applyGeometryScale(): void {
    // Vessel radius scales with V^(1/3), centered at V = 2.0 L -> R = 1.08
    const rVessel = 1.08 * Math.cbrt(this.config.vesselVolumeL / 2.0);
    this.currentVesselRadius = rVessel;
    this.vesselSphere.scale.setScalar(rVessel);
    this.vesselTintMesh.scale.setScalar(rVessel);

    // Adjust riser between manifold y = 0.64 and vessel bottom y = VESSEL_CENTER_Y - rVessel
    const vesselBotY = VESSEL_CENTER_Y - rVessel;
    const riserH = Math.max(0.12, vesselBotY - 0.64 + 0.06);
    this.vesselRiser.scale.set(1, riserH, 1);
    this.vesselRiser.position.set(VESSEL_X, 0.64 + riserH / 2 - 0.02, 0);

    // Move top neck & Bourdon gauge onto top of sphere
    this.vesselNeckGroup.position.set(VESSEL_X, VESSEL_CENTER_Y + rVessel, 0);

    // Pump radius scales subtly with ΔV
    const rPump = 0.44 * Math.sqrt(0.55 + 0.45 * (this.config.pumpVolumeL / 0.5));
    this.currentPumpRadius = rPump;
    this.pumpGlassCylinder.scale.set(rPump, 1, rPump);
    this.pistonHeadMesh.scale.set(rPump, 1, rPump);
    this.pistonRingTop.scale.set(rPump, rPump, 1);
    this.pistonRingBot.scale.set(rPump, rPump, 1);

    const flangeScale = Math.max(0.88, rPump / 0.44);
    this.pumpTopFlange.scale.set(flangeScale, 1, flangeScale);

    const tieR = rPump + 0.13;
    this.pumpTieRods.forEach((rod, idx) => {
      const ang = (idx * Math.PI) / 2 + Math.PI / 4;
      rod.position.x = PUMP_X + Math.cos(ang) * tieR;
      rod.position.z = Math.sin(ang) * tieR;
    });

    this.pumpScaleMesh.position.x = PUMP_X + rPump + 0.42;

    // Refresh pump scale texture for new ΔV
    const oldScaleTex = this.pumpScaleMat.map;
    this.pumpScaleMat.map = createPumpScaleTexture(
      0.34,
      PISTON_STROKE_H + 0.22,
      this.config.pumpVolumeL,
      this.maxAniso
    );
    this.pumpScaleMat.needsUpdate = true;
    oldScaleTex?.dispose();

    // Refresh gauge dial texture for p0
    const oldGaugeTex = this.gaugeFaceMat.map;
    this.gaugeFaceMat.map = createPressureGaugeTexture(this.config.p0Kpa, this.maxAniso);
    this.gaugeFaceMat.needsUpdate = true;
    oldGaugeTex?.dispose();
  }

  private syncValveDirections(): void {
    // In inflate mode, air flows LEFT (-X: atmosphere -> port valve -> pump -> pipe valve -> vessel)
    // In evacuate mode, air flows RIGHT (+X: vessel -> pipe valve -> pump -> port valve -> atmosphere)
    const dirRotY = this.config.mode === 'inflate' ? Math.PI : 0;
    this.pipeValve.arrowGroup.rotation.y = dirRotY;
    this.portValve.arrowGroup.rotation.y = dirRotY;
  }

  public updateConfig(nextConfig: GasPumpConfig): void {
    const modeChanged = nextConfig.mode !== this.config.mode;
    const geomChanged =
      Math.abs(nextConfig.vesselVolumeL - this.config.vesselVolumeL) > 1e-4 ||
      Math.abs(nextConfig.pumpVolumeL - this.config.pumpVolumeL) > 1e-4 ||
      Math.abs(nextConfig.p0Kpa - this.config.p0Kpa) > 1e-4;

    this.config = { ...nextConfig };

    if (modeChanged) {
      this.strokeCount = 0;
      this.pistonNorm = 0;
      this.strokeArmed = false;
      this.strokePhase = 'idle';
      this.k1Open = false;
      this.k2Open = false;
      this.singleStrokeAnim.active = false;
      this.isAutoPlaying = false;
      this.syncValveDirections();
    }

    if (geomChanged) {
      this.applyGeometryScale();
    }

    this.vesselMoleculesMesh.visible = this.config.showMolecules;
    this.pumpMoleculesMesh.visible = this.config.showMolecules;
    this.emitTelemetry(true);
  }

  public triggerSingleStroke(): void {
    if (this.strokeCount >= MAX_STROKES) return;
    if (this.isDraggingHandle) return;
    this.isAutoPlaying = false;
    this.singleStrokeAnim.active = true;
    this.singleStrokeAnim.elapsed = 0;
    this.strokeArmed = false;
    this.pistonNorm = 0;
    this.emitTelemetry(true);
  }

  public toggleAutoPlay(): void {
    if (this.isAutoPlaying) {
      this.isAutoPlaying = false;
      this.emitTelemetry(true);
      return;
    }
    if (this.strokeCount >= MAX_STROKES) {
      this.strokeCount = 0;
      this.pistonNorm = 0;
      this.strokeArmed = false;
    }
    this.isAutoPlaying = true;
    this.autoPauseTimer = 0;
    if (!this.singleStrokeAnim.active) {
      this.singleStrokeAnim.active = true;
      this.singleStrokeAnim.elapsed = 0;
    }
    this.emitTelemetry(true);
  }

  public resetStrokes(): void {
    this.strokeCount = 0;
    this.pistonNorm = 0;
    this.strokeArmed = false;
    this.strokePhase = 'idle';
    this.k1Open = false;
    this.k2Open = false;
    this.singleStrokeAnim.active = false;
    this.isAutoPlaying = false;
    this.displayedPressureKpa = this.config.p0Kpa;
    this.emitTelemetry(true);
  }

  public setCameraPreset(presetId: GasPumpCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  // --- Direct 3D Mouse Dragging of the T-Shaped Pump Handle ---

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTestHandle(): boolean {
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.handleHitMesh, false);
    return hits.length > 0;
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.updatePointerNdc(e);

    if (this.hitTestHandle()) {
      this.isDraggingHandle = true;
      this.isAutoPlaying = false;
      this.singleStrokeAnim.active = false;
      this.cameraRig.setEnabled(false);

      // Vertical drag plane facing camera through pump axis
      const camDir = new THREE.Vector3();
      this.stage.camera.getWorldDirection(camDir);
      camDir.y = 0;
      if (camDir.lengthSq() < 1e-4) camDir.set(0, 0, 1);
      camDir.normalize();
      this.dragPlane.setFromNormalAndCoplanarPoint(
        camDir,
        new THREE.Vector3(PUMP_X, PISTON_Y_MIN + this.pistonNorm * PISTON_STROKE_H, 0)
      );

      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHitPoint)) {
        this.dragStartY = this.dragHitPoint.y;
        this.dragStartNorm = this.pistonNorm;
        this.lastDragNorm = this.pistonNorm;
      }

      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.emitTelemetry(true);
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    this.updatePointerNdc(e);

    if (this.isDraggingHandle && this.pointerDownOnCanvas) {
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHitPoint)) {
        const dy = this.dragHitPoint.y - this.dragStartY;
        const nextNorm = Math.max(0, Math.min(1, this.dragStartNorm + dy / PISTON_STROKE_H));
        const delta = nextNorm - this.lastDragNorm;
        this.pistonNorm = nextNorm;

        if (Math.abs(delta) > 0.002) {
          if (delta > 0) {
            this.strokePhase = 'pulling';
            this.k1Open = this.strokeCount < MAX_STROKES && !this.strokeArmed;
            this.k2Open = false;
          } else {
            this.strokePhase = 'pushing';
            this.k1Open = false;
            this.k2Open = this.strokeCount < MAX_STROKES && this.strokeArmed;
          }
          this.lastDragNorm = nextNorm;
        }

        // Arm stroke when pulled near top
        if (!this.strokeArmed && this.pistonNorm >= 0.86 && this.strokeCount < MAX_STROKES) {
          this.strokeArmed = true;
        }

        // Complete stroke when pushed back to bottom
        if (this.strokeArmed && this.pistonNorm <= 0.12 && this.strokeCount < MAX_STROKES) {
          this.strokeCount = Math.min(MAX_STROKES, this.strokeCount + 1);
          this.strokeArmed = false;
          this.k1Open = false;
          this.k2Open = false;
          this.emitTelemetry(true);
        }
      }
      return;
    }

    // Hover feedback when not dragging
    const hovering = this.hitTestHandle();
    if (hovering !== this.isHoveringHandle) {
      this.isHoveringHandle = hovering;
      this.stage.renderer.domElement.style.cursor = hovering ? 'grab' : '';
    }
  }

  private handlePointerUp(_e: PointerEvent): void {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (this.isDraggingHandle) {
      this.isDraggingHandle = false;
      this.strokePhase = 'idle';
      this.k1Open = false;
      this.k2Open = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = this.isHoveringHandle ? 'grab' : '';
      this.emitTelemetry(true);
    }
  }

  private stepPlayback(dt: number): void {
    if (this.isDraggingHandle) return;

    if (this.singleStrokeAnim.active) {
      this.singleStrokeAnim.elapsed += dt;
      const t = Math.min(1, this.singleStrokeAnim.elapsed / this.singleStrokeAnim.duration);

      if (t < 0.48) {
        // Phase 1: Pull up smoothly (0 -> 1)
        const u = t / 0.48;
        const ease = 0.5 - 0.5 * Math.cos(u * Math.PI);
        this.pistonNorm = ease;
        this.strokeArmed = false;
        this.strokePhase = 'pulling';
        this.k1Open = true;
        this.k2Open = false;
      } else if (t < 0.54) {
        // Brief top dead-center reversal pause
        this.pistonNorm = 1;
        this.strokeArmed = true;
        this.strokePhase = 'idle';
        this.k1Open = false;
        this.k2Open = false;
      } else {
        // Phase 2: Push down smoothly (1 -> 0)
        const u = (t - 0.54) / 0.46;
        const ease = 0.5 + 0.5 * Math.cos(u * Math.PI);
        this.pistonNorm = ease;
        this.strokeArmed = true;
        this.strokePhase = 'pushing';
        this.k1Open = false;
        this.k2Open = true;
      }

      if (t >= 1) {
        this.pistonNorm = 0;
        this.strokeArmed = false;
        this.strokePhase = 'idle';
        this.k1Open = false;
        this.k2Open = false;
        this.singleStrokeAnim.active = false;
        this.strokeCount = Math.min(MAX_STROKES, this.strokeCount + 1);
        this.autoPauseTimer = 0.35;

        if (this.strokeCount >= MAX_STROKES) {
          this.isAutoPlaying = false;
        }
        this.emitTelemetry(true);
      }
      return;
    }

    if (this.isAutoPlaying) {
      if (this.strokeCount >= MAX_STROKES) {
        this.isAutoPlaying = false;
        this.emitTelemetry(true);
        return;
      }
      this.autoPauseTimer -= dt;
      if (this.autoPauseTimer <= 0) {
        this.singleStrokeAnim.active = true;
        this.singleStrokeAnim.elapsed = 0;
      }
    }
  }

  private updateValveVisual(valve: ValveVisual, isOpen: boolean, dt: number): void {
    const targetAngle = isOpen ? 0.72 : 0;
    valve.currentAngle += (targetAngle - valve.currentAngle) * Math.min(1, dt * 14);
    valve.flapperPivot.rotation.z = valve.currentAngle;

    if (isOpen) {
      valve.statusRingMat.color.set('#10b981');
      valve.statusRingMat.emissive.set('#10b981');
      valve.statusRingMat.emissiveIntensity = 0.72;
    } else {
      valve.statusRingMat.color.set('#94a3b8');
      valve.statusRingMat.emissive.set('#0f172a');
      valve.statusRingMat.emissiveIntensity = 0.0;
    }
  }

  private updateMolecules(dt: number, livePressureKpa: number): void {
    if (!this.config.showMolecules) return;

    const ratio = livePressureKpa / this.config.p0Kpa;
    const activeVesselCount = Math.max(
      6,
      Math.min(MAX_VESSEL_MOLECULES, Math.round(56 * ratio))
    );

    // Subtle color shift by pressure density (sky -> emerald -> amber/coral)
    if (ratio < 0.92) {
      this.tempColor.set('#0ea5e9');
    } else if (ratio < 1.8) {
      this.tempColor.set('#0284c7').lerp(new THREE.Color('#059669'), (ratio - 0.92) / 0.88);
    } else {
      this.tempColor
        .set('#059669')
        .lerp(new THREE.Color('#ea580c'), Math.min(1, (ratio - 1.8) / 1.8));
    }
    this.vesselMoleculeMat.color.copy(this.tempColor);
    this.vesselTintMat.color.copy(this.tempColor);
    this.vesselTintMat.opacity = Math.max(0.05, Math.min(0.24, 0.05 + ratio * 0.055));

    const r = this.currentVesselRadius;
    const bound = 0.84;
    for (let i = 0; i < MAX_VESSEL_MOLECULES; i++) {
      const m = this.vesselMolecules[i];
      if (i < activeVesselCount) {
        m.px += m.vx * dt;
        m.py += m.vy * dt;
        m.pz += m.vz * dt;
        const distSq = m.px * m.px + m.py * m.py + m.pz * m.pz;
        if (distSq > bound * bound) {
          const dist = Math.sqrt(distSq);
          const nx = m.px / dist;
          const ny = m.py / dist;
          const nz = m.pz / dist;
          const dot = m.vx * nx + m.vy * ny + m.vz * nz;
          if (dot > 0) {
            m.vx -= 2 * dot * nx;
            m.vy -= 2 * dot * ny;
            m.vz -= 2 * dot * nz;
          }
          m.px = nx * bound;
          m.py = ny * bound;
          m.pz = nz * bound;
        }
        this.dummy.position.set(
          VESSEL_X + m.px * r,
          VESSEL_CENTER_Y + m.py * r,
          m.pz * r
        );
        this.dummy.scale.setScalar(1);
      } else {
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0);
      }
      this.dummy.updateMatrix();
      this.vesselMoleculesMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.vesselMoleculesMesh.instanceMatrix.needsUpdate = true;

    // Pump internal molecules confined between cylinder bottom and moving piston
    const chamberBot = 1.3;
    const chamberTop = PISTON_Y_MIN + this.pistonNorm * PISTON_STROKE_H - 0.12;
    const chamberH = Math.max(0.06, chamberTop - chamberBot);
    const activePumpCount =
      this.pistonNorm < 0.04
        ? 0
        : Math.max(
            6,
            Math.min(
              MAX_PUMP_MOLECULES,
              Math.round(
                (this.config.mode === 'inflate' ? 32 : 32 * ratio) *
                  Math.max(0.25, this.pistonNorm)
              )
            )
          );

    const pr = this.currentPumpRadius * 0.78;
    for (let i = 0; i < MAX_PUMP_MOLECULES; i++) {
      const m = this.pumpMolecules[i];
      if (i < activePumpCount) {
        m.px += m.vx * dt;
        m.py += m.vy * dt * 0.8;
        m.pz += m.vz * dt;

        const rSq = m.px * m.px + m.pz * m.pz;
        if (rSq > 0.82 * 0.82) {
          const d = Math.sqrt(rSq);
          const nx = m.px / d;
          const nz = m.pz / d;
          const dot = m.vx * nx + m.vz * nz;
          if (dot > 0) {
            m.vx -= 2 * dot * nx;
            m.vz -= 2 * dot * nz;
          }
          m.px = nx * 0.82;
          m.pz = nz * 0.82;
        }
        if (m.py < 0) {
          m.py = 0;
          m.vy = Math.abs(m.vy);
        } else if (m.py > 1) {
          m.py = 1;
          m.vy = -Math.abs(m.vy);
        }

        this.dummy.position.set(
          PUMP_X + m.px * pr,
          chamberBot + m.py * chamberH,
          m.pz * pr
        );
        this.dummy.scale.setScalar(0.86);
      } else {
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0);
      }
      this.dummy.updateMatrix();
      this.pumpMoleculesMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.pumpMoleculesMesh.instanceMatrix.needsUpdate = true;
  }

  private updateAirflowBeads(dt: number): void {
    const isInflate = this.config.mode === 'inflate';
    const pipeOpen = isInflate ? this.k2Open : this.k1Open;
    const portOpen = isInflate ? this.k1Open : this.k2Open;

    if (!pipeOpen && !portOpen) {
      this.flowBeadsMesh.visible = false;
      return;
    }

    this.flowBeadsMesh.visible = true;
    this.flowPhase = (this.flowPhase + dt * 1.85) % 1;

    const half = FLOW_BEAD_COUNT / 2;
    for (let i = 0; i < FLOW_BEAD_COUNT; i++) {
      const isPipeBead = i < half;
      const frac = ((i % half) / half + this.flowPhase) % 1;

      if (isPipeBead && pipeOpen) {
        // Pipe spans x from -0.76 to 1.95
        const u = isInflate ? 1 - frac : frac;
        const x = -0.76 + u * (PUMP_X - -0.76);
        this.dummy.position.set(x, PIPE_Y, 0.085);
        this.dummy.scale.setScalar(1);
      } else if (!isPipeBead && portOpen) {
        // Port spans x from 1.95 to 3.35
        const u = isInflate ? 1 - frac : frac;
        const x = PUMP_X + u * (3.35 - PUMP_X);
        this.dummy.position.set(x, PIPE_Y, 0.085);
        this.dummy.scale.setScalar(1);
      } else {
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0);
      }
      this.dummy.updateMatrix();
      this.flowBeadsMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.flowBeadsMesh.instanceMatrix.needsUpdate = true;
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const cont = this.container;
    const isInflate = this.config.mode === 'inflate';

    const vesselBadge = projectWorldToScreen(
      this.tempVec.set(VESSEL_X, VESSEL_CENTER_Y - this.currentVesselRadius - 0.16, 0.45),
      cam,
      cont
    );

    const pumpBadge = projectWorldToScreen(
      this.tempVec.set(PUMP_X + this.currentPumpRadius + 0.56, 3.68, 0.15),
      cam,
      cont
    );

    const pipeValvePt = projectWorldToScreen(
      this.tempVec.set(PIPE_VALVE_X, PIPE_Y + 0.52, 0.15),
      cam,
      cont
    );
    const portValvePt = projectWorldToScreen(
      this.tempVec.set(PORT_VALVE_X + 0.15, PIPE_Y + 0.52, 0.15),
      cam,
      cont
    );

    const handleY = PISTON_Y_MIN + this.pistonNorm * PISTON_STROKE_H + ROD_LENGTH + 0.52;
    const handleBadge = projectWorldToScreen(
      this.tempVec.set(PUMP_X, handleY, 0),
      cam,
      cont
    );

    this.callbacks.onLabels({
      vesselBadge,
      pumpBadge,
      k1Badge: isInflate ? portValvePt : pipeValvePt,
      k2Badge: isInflate ? pipeValvePt : portValvePt,
      handleBadge,
    });
  }

  private emitTelemetry(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryEmit < 55) return;
    this.lastTelemetryEmit = now;

    const telemetry = evaluateGasPumpTelemetry(
      this.config,
      this.strokeCount,
      this.pistonNorm,
      this.strokeArmed,
      this.strokePhase,
      this.k1Open,
      this.k2Open,
      this.isAutoPlaying,
      this.isDraggingHandle
    );
    this.callbacks.onTelemetry(telemetry);
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.stepPlayback(dt);

    // Update piston 3D height
    this.pistonGroup.position.y = PISTON_Y_MIN + this.pistonNorm * PISTON_STROKE_H;

    // Handle glow feedback on hover/drag
    const targetGlow = this.isDraggingHandle ? 0.9 : this.isHoveringHandle ? 0.55 : 0.14;
    this.handleGlowMat.emissiveIntensity +=
      (targetGlow - this.handleGlowMat.emissiveIntensity) * Math.min(1, dt * 12);

    // Live pressure & spring-damped Bourdon gauge needle
    const targetPressure = computeLivePressureKpa(
      this.config.mode,
      this.strokeCount,
      this.pistonNorm,
      this.strokeArmed,
      this.config.vesselVolumeL,
      this.config.pumpVolumeL,
      this.config.p0Kpa
    );
    this.displayedPressureKpa +=
      (targetPressure - this.displayedPressureKpa) * Math.min(1, dt * 12);
    this.gaugeNeedlePivot.rotation.z = pressureKpaToNeedleAngle(this.displayedPressureKpa);

    // Update valve flappers & glow rings
    const isInflate = this.config.mode === 'inflate';
    this.updateValveVisual(this.pipeValve, isInflate ? this.k2Open : this.k1Open, dt);
    this.updateValveVisual(this.portValve, isInflate ? this.k1Open : this.k2Open, dt);

    // Update bouncing gas molecules & airflow beads
    this.updateMolecules(dt, this.displayedPressureKpa);
    this.updateAirflowBeads(dt);

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();

    if (
      this.singleStrokeAnim.active ||
      this.isDraggingHandle ||
      Math.abs(this.displayedPressureKpa - targetPressure) > 0.15
    ) {
      this.emitTelemetry(false);
    }
  };

  public getExactPressure(): number {
    return computePressureAfterStrokes(
      this.config.mode,
      this.strokeCount,
      this.config.vesselVolumeL,
      this.config.pumpVolumeL,
      this.config.p0Kpa
    );
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    window.removeEventListener('resize', this.onResizeBound);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);

    this.gaugeFaceMat.map?.dispose();
    this.pumpScaleMat.map?.dispose();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
