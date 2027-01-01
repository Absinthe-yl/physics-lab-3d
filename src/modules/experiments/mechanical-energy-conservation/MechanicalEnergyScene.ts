import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  evaluateMechanicalEnergy,
  getMechanicalEnergyPhaseLabel,
  timeFromHeight,
} from './physics';
import {
  createBaseNameplateTexture,
  createBobCylinderTexture,
  createTimerFaceTexture,
  createVerticalMeterRulerTexture,
  PaperTapeTextureController,
} from './textures';
import {
  MAX_FALL_H,
  ME_CAMERA_PRESETS,
  MechanicalEnergyCameraId,
  MechanicalEnergyConfig,
  MechanicalEnergyLabels,
  MechanicalEnergyState,
  MechanicalEnergyTelemetry,
  TICK_PERIOD_T,
} from './types';

const WORLD_PER_METER = 4.0;
const X_AXIS = 0.42;
const Z_AXIS = 0.14;
const Y_RULER_ZERO = 4.5; // 0 cm mark aligns with bob center at release
const BOB_R = 0.21;
const BOB_H = 0.46;
const Y_STRIKE = 5.14;
const TAPE_LENGTH_M = 1.26;
const TAPE_W = 0.24;
const TAPE_O_OFFSET_M = (Y_STRIKE - (Y_RULER_ZERO + BOB_H / 2 + 0.05)) / WORLD_PER_METER;

const HIDDEN_PT: ProjectedPoint = { x: 0, y: 0, visible: false };

function heightToWorldY(h: number): number {
  return Y_RULER_ZERO - h * WORLD_PER_METER;
}

function worldYToHeight(worldY: number): number {
  return (Y_RULER_ZERO - worldY) / WORLD_PER_METER;
}

/** Crisp 3D vector arrow with cylindrical shaft and conical head. */
class VectorArrow3D {
  public readonly group = new THREE.Group();
  private readonly shaft: THREE.Mesh;
  private readonly head: THREE.Mesh;
  public readonly tipWorld = new THREE.Vector3();

  constructor(colorHex: string) {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.32,
      metalness: 0.14,
      emissive: colorHex,
      emissiveIntensity: 0.12,
    });
    this.shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 1, 14),
      mat
    );
    this.shaft.position.y = 0.5;
    this.head = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.2, 16), mat);
    this.group.add(this.shaft, this.head);
    this.group.visible = false;
  }

  public setVertical(
    originX: number,
    originY: number,
    originZ: number,
    signedLength: number
  ): boolean {
    const absLen = Math.abs(signedLength);
    if (absLen < 0.08) {
      this.group.visible = false;
      return false;
    }
    const clampedLen = Math.min(absLen, 2.0);
    const headLen = Math.min(0.2, clampedLen * 0.42);
    const shaftLen = Math.max(0.02, clampedLen - headLen);
    const dir = signedLength >= 0 ? 1 : -1;

    this.group.visible = true;
    this.group.position.set(originX, originY, originZ);
    this.group.rotation.z = dir >= 0 ? 0 : Math.PI;

    this.shaft.scale.set(1, shaftLen, 1);
    this.shaft.position.y = shaftLen * 0.5;
    this.head.scale.set(1, headLen / 0.2, 1);
    this.head.position.y = shaftLen + headLen * 0.5;

    this.tipWorld.set(originX, originY + dir * (clampedLen + 0.16), originZ);
    return true;
  }

  public dispose(): void {
    this.shaft.geometry.dispose();
    this.head.geometry.dispose();
    (this.shaft.material as THREE.Material).dispose();
  }
}

export interface MechanicalEnergySceneCallbacks {
  onTelemetry: (telemetry: MechanicalEnergyTelemetry) => void;
  onLabels: (labels: MechanicalEnergyLabels) => void;
}

export function buildInitialMETelemetry(
  config: MechanicalEnergyConfig
): MechanicalEnergyTelemetry {
  const state = evaluateMechanicalEnergy(config, 0);
  return {
    ...state,
    playing: true,
    speed: 0.25,
    isDragging: false,
    phaseLabel: getMechanicalEnergyPhaseLabel(config, state),
  };
}

export class MechanicalEnergyScene {
  private readonly stage: StudioStage;
  private readonly cameraRig: CameraRig;
  private readonly callbacks: MechanicalEnergySceneCallbacks;

  private config: MechanicalEnergyConfig;
  private simTime = 0;
  private playing = true;
  private speed = 0.25;
  private rafId = 0;
  private lastFrameMs = 0;
  private lastTelemetryMs = 0;
  private holdEndTimer = 0;
  private lastDrawnTickCount = -1;
  private lastDrawnEffectiveG = -1;
  private lastDrawnIsSpark = true;

  // Dynamic apparatus elements
  private bobGroup!: THREE.Group;
  private bobBodyMesh!: THREE.Mesh;
  private bobTexture: THREE.CanvasTexture | null = null;
  private tapeMesh!: THREE.Mesh;
  private tapeController!: PaperTapeTextureController;

  private timerFacePlate!: THREE.Mesh;
  private timerFaceTexture: THREE.CanvasTexture | null = null;
  private timerLedMat!: THREE.MeshStandardMaterial;
  private sparkGlowMat!: THREE.MeshStandardMaterial;

  private vernierGroup!: THREE.Group;
  private vernierHandleMesh!: THREE.Mesh;
  private vernierSliderMesh!: THREE.Mesh;

  // 3D Force & Velocity vectors
  private arrowMg!: VectorArrow3D;
  private arrowDrag!: VectorArrow3D;
  private arrowVel!: VectorArrow3D;

  // Direct 3D drag state
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly dragPlane = new THREE.Plane();
  private readonly dragHit = new THREE.Vector3();
  private pointerDownInsideCanvas = false;
  private isDragging = false;
  private dragOffsetY = 0;

  private readonly resizeObserver: ResizeObserver;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: MechanicalEnergyConfig,
    callbacks: MechanicalEnergySceneCallbacks
  ) {
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 34,
      shadowExtent: 9,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      ME_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.5,
        maxDistance: 24,
        minPolarAngle: 0.18,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 2.6,
      }
    );

    this.buildApparatus();
    const initState = evaluateMechanicalEnergy(this.config, 0);
    this.applyStateToScene(initState);

    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.lastFrameMs = performance.now();
    this.emitTelemetry(initState);
    this.loop(this.lastFrameMs);
  }

  private buildApparatus(): void {
    const { scene, renderer } = this.stage;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // 1. Heavy Cast-Iron Base Plate
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#1e2532',
      roughness: 0.44,
      metalness: 0.56,
    });
    const baseW = 4.5;
    const baseH = 0.4;
    const baseD = 2.4;
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, baseH, baseD),
      baseMat
    );
    baseMesh.position.set(0.25, baseH / 2, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    scene.add(baseMesh);

    // Engraved Front Nameplate (strict 1:1 world aspect ratio, title ONLY)
    const npW = 3.2;
    const npH = 0.3;
    const npTex = createBaseNameplateTexture(npW, npH, maxAniso);
    const npMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: npTex,
        roughness: 0.34,
        metalness: 0.2,
      })
    );
    npMesh.position.set(0.25, baseH / 2, baseD / 2 + 0.008);
    scene.add(npMesh);

    // 2. Buffer Sponge Pad under Plumb Line (prevents hard impact)
    const spongeMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.92,
      metalness: 0.02,
    });
    const spongeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.14, 0.86),
      spongeMat
    );
    spongeMesh.position.set(X_AXIS, baseH + 0.072, Z_AXIS);
    spongeMesh.castShadow = true;
    spongeMesh.receiveShadow = true;
    scene.add(spongeMesh);

    // Soft top rubber rim on sponge
    const spongeRim = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, 0.02, 0.82),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 })
    );
    spongeRim.position.set(X_AXIS, baseH + 0.154, Z_AXIS);
    scene.add(spongeRim);

    // 3. Heavy Iron Stand Vertical Rod & Top Clamp
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.24,
      metalness: 0.86,
    });
    const clampMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.38,
      metalness: 0.62,
    });

    const rodX = -1.25;
    const rodZ = -0.22;
    const rodH = 5.68;
    const rodMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, rodH, 24),
      steelMat
    );
    rodMesh.position.set(rodX, baseH + rodH / 2, rodZ);
    rodMesh.castShadow = true;
    scene.add(rodMesh);

    // Base collar around vertical rod
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.19, 0.16, 24),
      clampMat
    );
    collar.position.set(rodX, baseH + 0.08, rodZ);
    scene.add(collar);

    // Bosshead clamp & horizontal arm at y = 5.24
    const clampY = 5.24;
    const bosshead = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.32, 0.32),
      clampMat
    );
    bosshead.position.set(rodX, clampY, rodZ);
    bosshead.castShadow = true;
    scene.add(bosshead);

    // Tightening thumbscrew
    const screw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.24, 16),
      steelMat
    );
    screw.rotation.z = Math.PI / 2;
    screw.position.set(rodX - 0.24, clampY, rodZ);
    scene.add(screw);

    // Horizontal support arm reaching ticker timer
    const armLen = 1.1;
    const armMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, armLen, 18),
      steelMat
    );
    armMesh.rotation.z = Math.PI / 2;
    armMesh.position.set(rodX + armLen / 2, clampY, rodZ);
    armMesh.castShadow = true;
    scene.add(armMesh);

    // 4. Ticker Timer Housing (offset slightly left of the tape slot so dots remain unobstructed)
    const timerW = 0.86;
    const timerH = 0.78;
    const timerD = 0.56;
    const timerX = X_AXIS - 0.48;
    const timerY = 5.22;
    const timerZ = Z_AXIS - 0.18;

    const timerBody = new THREE.Mesh(
      new THREE.BoxGeometry(timerW, timerH, timerD),
      new THREE.MeshStandardMaterial({
        color: '#263142',
        roughness: 0.38,
        metalness: 0.48,
      })
    );
    timerBody.position.set(timerX, timerY, timerZ);
    timerBody.castShadow = true;
    timerBody.receiveShadow = true;
    scene.add(timerBody);

    // Front face label on timer housing (strict 1:1 aspect ratio)
    const faceW = 0.76;
    const faceH = 0.68;
    this.timerFaceTexture = createTimerFaceTexture(
      this.config.timerType === 'spark',
      faceW,
      faceH,
      maxAniso
    );
    this.timerFacePlate = new THREE.Mesh(
      new THREE.PlaneGeometry(faceW, faceH),
      new THREE.MeshStandardMaterial({
        map: this.timerFaceTexture,
        roughness: 0.35,
        metalness: 0.15,
      })
    );
    this.timerFacePlate.position.set(timerX, timerY, timerZ + timerD / 2 + 0.006);
    scene.add(this.timerFacePlate);

    // Status LED on timer front
    this.timerLedMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#22c55e',
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    const ledMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 14, 14),
      this.timerLedMat
    );
    ledMesh.position.set(timerX + 0.28, timerY + 0.24, timerZ + timerD / 2 + 0.014);
    scene.add(ledMesh);

    // Vertical Paper Guide Slot Assembly at X_AXIS (限位孔支架)
    const slotBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.74, 0.14),
      clampMat
    );
    slotBack.position.set(X_AXIS, timerY, Z_AXIS - 0.11);
    slotBack.castShadow = true;
    scene.add(slotBack);

    // Left & right chrome guide rails framing the paper tape
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.74, 0.09),
        steelMat
      );
      rail.position.set(X_AXIS + side * 0.165, timerY, Z_AXIS + 0.002);
      scene.add(rail);
    }

    // Strike pin indicator bar at Y_STRIKE
    this.sparkGlowMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 0.4,
      roughness: 0.25,
    });
    const strikePin = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.07),
      this.sparkGlowMat
    );
    strikePin.position.set(X_AXIS - 0.18, Y_STRIKE, Z_AXIS + 0.035);
    scene.add(strikePin);

    // 5. Dynamic Paper Tape passing vertically through the guide slot
    const tapeWorldH = TAPE_LENGTH_M * WORLD_PER_METER;
    this.tapeController = new PaperTapeTextureController(
      TAPE_W,
      tapeWorldH,
      TAPE_LENGTH_M,
      TAPE_O_OFFSET_M,
      maxAniso
    );
    this.tapeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(TAPE_W, tapeWorldH),
      new THREE.MeshStandardMaterial({
        map: this.tapeController.texture,
        roughness: 0.86,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    );
    this.tapeMesh.position.set(X_AXIS, Y_RULER_ZERO, Z_AXIS + 0.015);
    scene.add(this.tapeMesh);

    // 6. High-Density Cylindrical Metal Bob (重锤)
    this.bobGroup = new THREE.Group();
    this.bobGroup.position.set(X_AXIS, Y_RULER_ZERO, Z_AXIS);

    this.bobTexture = createBobCylinderTexture(
      this.config.massKg,
      BOB_R,
      BOB_H,
      maxAniso
    );
    const bobCapMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.3,
      metalness: 0.78,
    });
    const bobSideMat = new THREE.MeshStandardMaterial({
      map: this.bobTexture,
      roughness: 0.28,
      metalness: 0.62,
    });
    // CylinderGeometry material groups: [side, topCap, bottomCap]
    this.bobBodyMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(BOB_R, BOB_R, BOB_H, 36),
      [bobSideMat, bobCapMat, bobCapMat]
    );
    this.bobBodyMesh.castShadow = true;
    this.bobBodyMesh.receiveShadow = true;
    this.bobGroup.add(this.bobBodyMesh);

    // Top paper-tape clip on the bob
    const clipMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.1, 0.08),
      steelMat
    );
    clipMesh.position.set(0, BOB_H / 2 + 0.05, 0.01);
    this.bobGroup.add(clipMesh);

    // Small rubber cushion tip at bottom of bob
    const tipMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.13, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.75 })
    );
    tipMesh.position.set(0, -BOB_H / 2 - 0.02, 0);
    this.bobGroup.add(tipMesh);

    scene.add(this.bobGroup);

    // 7. 4K High-Resolution Vertical 0–100 cm Millimeter Ruler
    const rulerTopMargin = 0.24;
    const rulerBottomMargin = 0.08;
    const rulerWorldH = 1.0 * WORLD_PER_METER + rulerTopMargin + rulerBottomMargin; // 4.32
    const rulerWorldW = 0.48;
    const rulerX = 1.52;
    const rulerCenterY =
      Y_RULER_ZERO - 1.0 * WORLD_PER_METER - rulerBottomMargin + rulerWorldH / 2; // 2.58

    const rulerBody = new THREE.Mesh(
      new THREE.BoxGeometry(rulerWorldW, rulerWorldH, 0.06),
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.35,
        metalness: 0.45,
      })
    );
    rulerBody.position.set(rulerX, rulerCenterY, Z_AXIS);
    rulerBody.castShadow = true;
    rulerBody.receiveShadow = true;
    scene.add(rulerBody);

    const rulerTex = createVerticalMeterRulerTexture(
      rulerWorldW,
      rulerWorldH,
      rulerTopMargin,
      rulerBottomMargin,
      maxAniso
    );
    const rulerFace = new THREE.Mesh(
      new THREE.PlaneGeometry(rulerWorldW, rulerWorldH),
      new THREE.MeshStandardMaterial({
        map: rulerTex,
        roughness: 0.32,
        metalness: 0.08,
      })
    );
    rulerFace.position.set(rulerX, rulerCenterY, Z_AXIS + 0.034);
    scene.add(rulerFace);

    // Ruler mounting bracket to base
    const rulerFoot = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.14, 0.36),
      clampMat
    );
    rulerFoot.position.set(rulerX, baseH + 0.07, Z_AXIS);
    scene.add(rulerFoot);

    // 8. Draggable Red Vernier Pointer (测量游标指针)
    this.vernierGroup = new THREE.Group();
    this.vernierGroup.position.set(rulerX, Y_RULER_ZERO, Z_AXIS);

    const redMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.28,
      metalness: 0.25,
      emissive: '#b91c1c',
      emissiveIntensity: 0.1,
    });

    // Carriage wrapping ruler
    this.vernierSliderMesh = new THREE.Mesh(
      new THREE.BoxGeometry(rulerWorldW + 0.1, 0.1, 0.12),
      redMat
    );
    this.vernierSliderMesh.position.set(0, 0, 0.01);
    this.vernierSliderMesh.castShadow = true;
    this.vernierGroup.add(this.vernierSliderMesh);

    // Sharp horizontal pointer needle pointing left toward bob center
    const needleLen = rulerX - rulerWorldW / 2 - (X_AXIS + BOB_R + 0.08);
    const needle = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.32, needleLen), 0.032, 0.032),
      redMat
    );
    needle.position.set(
      -(rulerWorldW / 2 + Math.max(0.32, needleLen) / 2),
      0,
      0.042
    );
    this.vernierGroup.add(needle);

    // Ergonomic circular grab handle on the right edge of the ruler
    this.vernierHandleMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.16, 20),
      redMat
    );
    this.vernierHandleMesh.rotation.z = Math.PI / 2;
    this.vernierHandleMesh.position.set(rulerWorldW / 2 + 0.14, 0, 0.015);
    this.vernierHandleMesh.castShadow = true;
    this.vernierGroup.add(this.vernierHandleMesh);

    scene.add(this.vernierGroup);

    // 9. 3D Force & Velocity Vectors
    this.arrowMg = new VectorArrow3D('#1e293b');
    this.arrowDrag = new VectorArrow3D('#e11d48');
    this.arrowVel = new VectorArrow3D('#0284c7');
    scene.add(this.arrowMg.group, this.arrowDrag.group, this.arrowVel.group);
  }

  private refreshBobTexture(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    this.bobTexture?.dispose();
    this.bobTexture = createBobCylinderTexture(
      this.config.massKg,
      BOB_R,
      BOB_H,
      maxAniso
    );
    const mats = this.bobBodyMesh.material as THREE.MeshStandardMaterial[];
    mats[0].map = this.bobTexture;
    mats[0].needsUpdate = true;
  }

  private refreshTimerFaceTexture(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    this.timerFaceTexture?.dispose();
    this.timerFaceTexture = createTimerFaceTexture(
      this.config.timerType === 'spark',
      0.76,
      0.68,
      maxAniso
    );
    const mat = this.timerFacePlate.material as THREE.MeshStandardMaterial;
    mat.map = this.timerFaceTexture;
    mat.needsUpdate = true;
  }

  private applyStateToScene(state: MechanicalEnergyState): void {
    const bobY = heightToWorldY(state.h);
    this.bobGroup.position.y = bobY;
    this.vernierGroup.position.y = bobY;

    // Tape moves downward rigidly with the bob top clip
    const tapeWorldH = TAPE_LENGTH_M * WORLD_PER_METER;
    const clipY = bobY + BOB_H / 2 + 0.05;
    this.tapeMesh.position.y = clipY + tapeWorldH / 2;

    // Redraw paper tape dots only when tick count or parameters change
    const tickCount = Math.floor((state.t + 1e-5) / TICK_PERIOD_T);
    const isSpark = this.config.timerType === 'spark';
    if (
      tickCount !== this.lastDrawnTickCount ||
      Math.abs(state.effectiveG - this.lastDrawnEffectiveG) > 1e-4 ||
      isSpark !== this.lastDrawnIsSpark
    ) {
      this.tapeController.redraw(
        state.t,
        state.effectiveG,
        state.countingPoints,
        isSpark
      );
      this.lastDrawnTickCount = tickCount;
      this.lastDrawnEffectiveG = state.effectiveG;
      this.lastDrawnIsSpark = isSpark;
    }

    // Subtle spark / timer indicator pulse while running
    const pulse =
      this.playing && !state.hasLanded
        ? 0.45 + 0.55 * Math.abs(Math.sin(state.t * Math.PI * 50))
        : 0.25;
    this.sparkGlowMat.color.set(isSpark ? '#38bdf8' : '#f59e0b');
    this.sparkGlowMat.emissive.set(isSpark ? '#38bdf8' : '#f59e0b');
    this.sparkGlowMat.emissiveIntensity = pulse;
    this.timerLedMat.emissiveIntensity = this.playing ? 0.9 : 0.3;

    // 3D Force & Velocity Vectors (cleanly offset on opposite sides of the bob)
    const mgLen = Math.max(0.55, Math.min(1.45, state.gravityN * 0.42));
    const showMg = this.arrowMg.setVertical(
      X_AXIS - 0.36,
      bobY,
      Z_AXIS + 0.08,
      -mgLen
    );

    const dragLen = state.dragN > 0.005 ? Math.max(0.24, Math.min(0.95, state.dragN * 2.4)) : 0;
    const showDrag = this.arrowDrag.setVertical(
      X_AXIS - 0.58,
      bobY,
      Z_AXIS + 0.08,
      dragLen
    );

    const velLen = state.v > 0.08 ? Math.min(1.75, state.v * 0.36) : 0;
    const showVel = this.arrowVel.setVertical(
      X_AXIS + 0.36,
      bobY,
      Z_AXIS + 0.08,
      -velLen
    );

    // Project 3D Floating DOM Labels with well-separated anchors
    const { camera, renderer } = this.stage;
    const dom = renderer.domElement;

    const mgPos = this.arrowMg.tipWorld.clone().add(new THREE.Vector3(-0.24, 0.08, 0));
    mgPos.y = Math.max(1.42, mgPos.y);
    const dragPos = this.arrowDrag.tipWorld.clone().add(new THREE.Vector3(-0.34, 0.14, 0));
    dragPos.y = Math.max(mgPos.y + 0.48, dragPos.y);
    const velPos = this.arrowVel.tipWorld.clone().add(new THREE.Vector3(0.24, 0.08, 0));
    velPos.y = Math.max(1.42, velPos.y);

    const labels: MechanicalEnergyLabels = {
      mg: showMg
        ? projectWorldToScreen(mgPos, camera, dom)
        : HIDDEN_PT,
      drag: showDrag
        ? projectWorldToScreen(dragPos, camera, dom)
        : HIDDEN_PT,
      vel: showVel
        ? projectWorldToScreen(velPos, camera, dom)
        : HIDDEN_PT,
      vernier: projectWorldToScreen(
        new THREE.Vector3(2.26, bobY, Z_AXIS + 0.06),
        camera,
        dom
      ),
      timerBadge: projectWorldToScreen(
        new THREE.Vector3(X_AXIS - 0.48, 5.76, Z_AXIS + 0.12),
        camera,
        dom
      ),
    };

    this.callbacks.onLabels(labels);
  }

  private getDraggableMeshes(): THREE.Object3D[] {
    return [this.bobBodyMesh, this.vernierHandleMesh, this.vernierSliderMesh];
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInsideCanvas = true;
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hits = this.raycaster.intersectObjects(this.getDraggableMeshes(), false);
    if (hits.length === 0) return;

    this.isDragging = true;
    this.playing = false;
    this.cameraRig.setEnabled(false);

    const camDir = new THREE.Vector3();
    this.stage.camera.getWorldDirection(camDir);
    camDir.y = 0;
    if (camDir.lengthSq() < 1e-4) camDir.set(0, 0, -1);
    camDir.normalize();
    this.dragPlane.setFromNormalAndCoplanarPoint(
      camDir,
      new THREE.Vector3(X_AXIS, 0, Z_AXIS)
    );

    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHit)) {
      this.dragOffsetY = this.bobGroup.position.y - this.dragHit.y;
    } else {
      this.dragOffsetY = 0;
    }

    this.stage.renderer.domElement.style.cursor = 'grabbing';
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    if (!this.isDragging) {
      const hits = this.raycaster.intersectObjects(this.getDraggableMeshes(), false);
      this.stage.renderer.domElement.style.cursor =
        hits.length > 0 ? 'grab' : 'default';
      return;
    }

    if (!this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHit)) return;
    const targetWorldY = this.dragHit.y + this.dragOffsetY;
    const clampedH = Math.max(0, Math.min(MAX_FALL_H, worldYToHeight(targetWorldY)));
    this.simTime = timeFromHeight(this.config, clampedH);

    const state = evaluateMechanicalEnergy(this.config, this.simTime);
    this.applyStateToScene(state);
    this.emitTelemetry(state);
  };

  private handlePointerUp = (): void => {
    if (!this.pointerDownInsideCanvas) return;
    this.pointerDownInsideCanvas = false;

    if (!this.isDragging) return;
    this.isDragging = false;
    this.cameraRig.setEnabled(true);
    this.stage.renderer.domElement.style.cursor = 'grab';

    const state = evaluateMechanicalEnergy(this.config, this.simTime);
    this.emitTelemetry(state);
  };

  // --- Public Control API ---
  public updateConfig(next: MechanicalEnergyConfig): void {
    const massChanged = Math.abs(next.massKg - this.config.massKg) > 1e-4;
    const timerChanged = next.timerType !== this.config.timerType;
    this.config = { ...next };

    if (massChanged) {
      this.refreshBobTexture();
    }
    if (timerChanged) {
      this.refreshTimerFaceTexture();
    }

    const state = evaluateMechanicalEnergy(this.config, this.simTime);
    this.simTime = state.t;
    this.applyStateToScene(state);
    this.emitTelemetry(state);
  }

  public setCameraPreset(presetId: MechanicalEnergyCameraId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public togglePlay(): void {
    const state = evaluateMechanicalEnergy(this.config, this.simTime);
    if (!this.playing && state.hasLanded) {
      this.simTime = 0;
      this.holdEndTimer = 0;
    }
    this.playing = !this.playing;
    this.emitTelemetry(evaluateMechanicalEnergy(this.config, this.simTime));
  }

  public seek(t: number): void {
    this.holdEndTimer = 0;
    const state = evaluateMechanicalEnergy(this.config, t);
    this.simTime = state.t;
    this.applyStateToScene(state);
    this.emitTelemetry(state);
  }

  public jumpToCountingPoint(pointIndex: number): void {
    const state = evaluateMechanicalEnergy(this.config, this.simTime);
    const pt = state.countingPoints[pointIndex];
    if (!pt) return;
    this.playing = false;
    this.holdEndTimer = 0;
    this.simTime = pt.t;
    const nextState = evaluateMechanicalEnergy(this.config, this.simTime);
    this.applyStateToScene(nextState);
    this.emitTelemetry(nextState);
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
    this.emitTelemetry(evaluateMechanicalEnergy(this.config, this.simTime));
  }

  public restart(): void {
    this.simTime = 0;
    this.holdEndTimer = 0;
    this.playing = true;
    const state = evaluateMechanicalEnergy(this.config, 0);
    this.applyStateToScene(state);
    this.emitTelemetry(state);
  }

  private emitTelemetry(state: MechanicalEnergyState): void {
    this.callbacks.onTelemetry({
      ...state,
      playing: this.playing,
      speed: this.speed,
      isDragging: this.isDragging,
      phaseLabel: getMechanicalEnergyPhaseLabel(this.config, state),
    });
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing && !this.isDragging) {
      const probe = evaluateMechanicalEnergy(this.config, this.simTime);
      if (this.simTime < probe.duration) {
        this.simTime = Math.min(probe.duration, this.simTime + dt * this.speed);
        this.holdEndTimer = 0;
      } else {
        // Brief pause on cushion pad so student sees final ΔEp vs ΔEk before looping
        this.holdEndTimer += dt;
        if (this.holdEndTimer >= 1.15) {
          this.simTime = 0;
          this.holdEndTimer = 0;
        }
      }
    }

    const state = evaluateMechanicalEnergy(this.config, this.simTime);
    this.cameraRig.update(dt);
    this.applyStateToScene(state);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    if (nowMs - this.lastTelemetryMs >= 33) {
      this.lastTelemetryMs = nowMs;
      this.emitTelemetry(state);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);

    this.bobTexture?.dispose();
    this.timerFaceTexture?.dispose();
    this.tapeController.dispose();
    this.arrowMg.dispose();
    this.arrowDrag.dispose();
    this.arrowVel.dispose();

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
