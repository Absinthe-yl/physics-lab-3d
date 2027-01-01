import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { evaluateOilFilm } from './physics';
import {
  createGridPlateTexture,
  createOilFilmNameplateTexture,
  createWaterSurfaceTexture,
  GridPlateTextureHandle,
  WaterSurfaceTextureHandle,
} from './textures';
import {
  ExperimentStep,
  OIL_FILM_CAMERA_PRESETS,
  OilFilmCameraPresetId,
  OilFilmConfig,
  OilFilmTelemetry,
} from './types';

// Spatial layout constants (1 cm = 0.22 world units -> 20 cm tray = 4.40 units)
const BASE_W = 10.6;
const BASE_H = 0.28;
const BASE_D = 6.2;

const TRAY_X = -1.25;
const TRAY_Z = 0.0;
const TRAY_INNER = 4.4;
const TRAY_WALL_T = 0.16;
const TRAY_WALL_H = 0.42;
const WATER_TOP_Y = BASE_H + 0.27;
const SURFACE_Y = BASE_H + 0.282; // 0.012 above water top (zero z-fighting)
const TRAY_RIM_Y = BASE_H + TRAY_WALL_H;

const PLATE_REST_X = 3.35;
const PLATE_REST_Y = BASE_H + 0.16;
const PLATE_COVER_Y = TRAY_RIM_Y + 0.04;

export interface OilFilmLabels {
  dropper: ProjectedPoint;
  film: ProjectedPoint;
  plate: ProjectedPoint;
  micro: ProjectedPoint;
}

export interface OilFilmSceneCallbacks {
  onTelemetry: (telemetry: OilFilmTelemetry) => void;
  onLabels: (labels: OilFilmLabels) => void;
  onStepChange: (step: ExperimentStep) => void;
}

export class OilFilmMoleculeScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: OilFilmConfig;
  private callbacks: OilFilmSceneCallbacks;
  private telemetry: OilFilmTelemetry;

  // Dynamic textures
  private waterTex!: WaterSurfaceTextureHandle;
  private gridTex!: GridPlateTextureHandle;

  // Animated apparatus groups
  private dropperArmGroup = new THREE.Group();
  private dropperBulbMesh!: THREE.Mesh;
  private dropperBulbMat!: THREE.MeshStandardMaterial;
  private dropperHitMesh!: THREE.Mesh;
  private fallingDropMesh!: THREE.Mesh;

  private plateGroup = new THREE.Group();
  private plateFrameMat!: THREE.MeshStandardMaterial;
  private plateHitMesh!: THREE.Mesh;

  private microGroup = new THREE.Group();
  private microScale = 0;

  // Continuous animation states
  private powderAlpha = 1;
  private filmRadiusCm = 0;
  private targetFilmRadiusCm = 0;
  private dropAnimActive = false;
  private dropAnimProgress = 0; // 0 -> 1 fall
  private rippleProgress = 0; // 0 -> 1 after splash
  private plateProgress = 0; // 0 = on stand, 1 = over tray
  private targetPlateProgress = 0;
  private armSwingAngle = 0; // swings back slightly when plate covers tray
  private lastGridOverlayShown = false;
  private lastRenderedRadius = -1;
  private lastRenderedPowder = -1;
  private lastRenderedThick = false;
  private lastRenderedRipple = -1;
  private lastGridRadius = -1;

  // Pointer & dragging state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -PLATE_COVER_Y);
  private pointerDownOnCanvas = false;
  private isDraggingPlate = false;
  private dragStartX = 0;
  private dragOffsetX = 0;
  private dragMoved = false;
  private hoverTarget: 'none' | 'dropper' | 'plate' = 'none';

  // Reusable vectors
  private readonly tmpHit = new THREE.Vector3();
  private readonly tmpDropperPos = new THREE.Vector3();
  private readonly tmpFilmPos = new THREE.Vector3();
  private readonly tmpPlatePos = new THREE.Vector3();
  private readonly tmpMicroPos = new THREE.Vector3();
  private readonly hiddenPt: ProjectedPoint = { x: 0, y: 0, visible: false };

  private rafId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: OilFilmConfig,
    callbacks: OilFilmSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.telemetry = evaluateOilFilm(this.config);

    this.stage = createStudioStage(container, {
      fov: 34,
      shadowExtent: 11,
      gridSize: 84,
      gridDivisions: 84,
    });

    const anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      OIL_FILM_CAMERA_PRESETS,
      'overview',
      {
        minDistance: 4.0,
        maxDistance: 26,
        minHorizontalHalfSpan: 5.8,
      }
    );

    this.waterTex = createWaterSurfaceTexture(anisotropy);
    this.gridTex = createGridPlateTexture(anisotropy);

    this.buildBaseAndNameplate(anisotropy);
    this.buildWaterTray();
    this.buildDropperStand();
    this.buildPlateRestAndGlassPlate();
    this.buildMicroMonolayerModel();

    this.applyStepTargets(this.config.step, true);
    this.redrawTextures(true);
    this.callbacks.onTelemetry(this.telemetry);

    this.bindEvents();
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  private buildBaseAndNameplate(anisotropy: number): void {
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#d8e0ea',
      roughness: 0.48,
      metalness: 0.22,
    });
    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.36,
      metalness: 0.52,
    });

    const baseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(BASE_W, BASE_H, BASE_D, 3, 0.045),
      baseMat
    );
    baseMesh.position.set(0.55, BASE_H / 2, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.stage.scene.add(baseMesh);

    // Front angled nameplate plaque (1:1 aspect ratio, title only)
    const plaqueW = 3.5;
    const plaqueH = 0.38;
    const plaqueGroup = new THREE.Group();
    plaqueGroup.position.set(0.55, 0.16, BASE_D / 2 + 0.28);
    plaqueGroup.rotation.x = -0.42;

    const plaqueHousing = new THREE.Mesh(
      new RoundedBoxGeometry(plaqueW + 0.08, plaqueH + 0.06, 0.09, 2, 0.015),
      darkAnodizedMat
    );
    plaqueHousing.castShadow = true;
    plaqueHousing.receiveShadow = true;
    plaqueGroup.add(plaqueHousing);

    const plaqueTex = createOilFilmNameplateTexture(plaqueW, plaqueH, anisotropy);
    const plaqueFace = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.35,
        metalness: 0.14,
      })
    );
    plaqueFace.position.z = 0.048;
    plaqueGroup.add(plaqueFace);
    this.stage.scene.add(plaqueGroup);
  }

  private buildWaterTray(): void {
    const trayGroup = new THREE.Group();
    trayGroup.position.set(TRAY_X, 0, TRAY_Z);

    const outerSpan = TRAY_INNER + TRAY_WALL_T * 2;
    const acrylicMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.22,
      metalness: 0.08,
    });
    const darkLinerMat = new THREE.MeshStandardMaterial({
      color: '#1e3a52',
      roughness: 0.55,
      metalness: 0.12,
    });

    // Bottom tray base
    const bottomMesh = new THREE.Mesh(
      new RoundedBoxGeometry(outerSpan, 0.07, outerSpan, 2, 0.02),
      acrylicMat
    );
    bottomMesh.position.set(0, BASE_H + 0.035, 0);
    bottomMesh.castShadow = true;
    bottomMesh.receiveShadow = true;
    trayGroup.add(bottomMesh);

    // High-contrast dark-slate inner liner (real lab trick so white talcum powder stands out!)
    const linerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(TRAY_INNER - 0.02, TRAY_INNER - 0.02),
      darkLinerMat
    );
    linerMesh.rotation.x = -Math.PI / 2;
    linerMesh.position.set(0, BASE_H + 0.074, 0);
    linerMesh.receiveShadow = true;
    trayGroup.add(linerMesh);

    // 4 clean perimeter walls
    const wallY = BASE_H + TRAY_WALL_H / 2;
    const halfOffset = TRAY_INNER / 2 + TRAY_WALL_T / 2;

    const fbGeo = new RoundedBoxGeometry(outerSpan, TRAY_WALL_H, TRAY_WALL_T, 2, 0.02);
    for (const zSign of [-1, 1]) {
      const w = new THREE.Mesh(fbGeo, acrylicMat);
      w.position.set(0, wallY, zSign * halfOffset);
      w.castShadow = true;
      w.receiveShadow = true;
      trayGroup.add(w);
    }

    const lrGeo = new RoundedBoxGeometry(TRAY_WALL_T, TRAY_WALL_H, TRAY_INNER, 2, 0.02);
    for (const xSign of [-1, 1]) {
      const w = new THREE.Mesh(lrGeo, acrylicMat);
      w.position.set(xSign * halfOffset, wallY, 0);
      w.castShadow = true;
      w.receiveShadow = true;
      trayGroup.add(w);
    }

    // Clear water body
    const waterDepth = WATER_TOP_Y - (BASE_H + 0.078);
    const waterMesh = new THREE.Mesh(
      new THREE.BoxGeometry(TRAY_INNER - 0.015, waterDepth, TRAY_INNER - 0.015),
      new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        roughness: 0.08,
        metalness: 0.0,
        transmission: 0.62,
        thickness: 0.3,
        ior: 1.333,
        transparent: true,
        opacity: 0.62,
      })
    );
    waterMesh.position.set(0, BASE_H + 0.078 + waterDepth / 2, 0);
    trayGroup.add(waterMesh);

    // Dynamic water-surface plane (white talcum powder + carved oil film + ripples)
    const surfacePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(TRAY_INNER - 0.01, TRAY_INNER - 0.01),
      new THREE.MeshStandardMaterial({
        map: this.waterTex.texture,
        transparent: true,
        roughness: 0.45,
        metalness: 0.04,
        depthWrite: false,
      })
    );
    surfacePlane.rotation.x = -Math.PI / 2;
    surfacePlane.position.set(0, SURFACE_Y, 0);
    trayGroup.add(surfacePlane);

    this.stage.scene.add(trayGroup);
  }

  private buildDropperStand(): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.85,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.35,
      metalness: 0.58,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#f0f9ff',
      roughness: 0.06,
      metalness: 0.0,
      transmission: 0.78,
      ior: 1.48,
      transparent: true,
      opacity: 0.75,
    });
    const oleicLiquidMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.18,
      metalness: 0.05,
      transparent: true,
      opacity: 0.85,
    });

    const poleX = TRAY_X - 2.65;
    const poleZ = -2.05;

    // Retort stand collar & vertical stainless rod
    const baseCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.16, 24),
      darkMetalMat
    );
    baseCollar.position.set(poleX, BASE_H + 0.08, poleZ);
    baseCollar.castShadow = true;
    this.stage.scene.add(baseCollar);

    const poleH = 2.95;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, poleH, 20),
      steelMat
    );
    pole.position.set(poleX, BASE_H + poleH / 2, poleZ);
    pole.castShadow = true;
    this.stage.scene.add(pole);

    // Swinging clamp arm pivoted on the vertical pole
    this.dropperArmGroup.position.set(poleX, BASE_H + 2.38, poleZ);

    const clampBoss = new THREE.Mesh(
      new RoundedBoxGeometry(0.28, 0.26, 0.28, 2, 0.03),
      darkMetalMat
    );
    clampBoss.castShadow = true;
    this.dropperArmGroup.add(clampBoss);

    // Diagonal arm reaching from (poleX, poleZ) to tray center (TRAY_X, TRAY_Z)
    const dx = TRAY_X - poleX;
    const dz = TRAY_Z - poleZ;
    const armLen = Math.hypot(dx, dz);
    const armYaw = Math.atan2(dx, dz);

    const armHolder = new THREE.Group();
    armHolder.rotation.y = armYaw;

    const armRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, armLen, 16),
      steelMat
    );
    armRod.rotation.x = Math.PI / 2;
    armRod.position.set(0, 0, armLen / 2);
    armRod.castShadow = true;
    armHolder.add(armRod);

    // Dropper clamp ring & glass pipette at arm tip (0, 0, armLen)
    const dropperGroup = new THREE.Group();
    dropperGroup.position.set(0, 0, armLen);

    const clampRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.028, 12, 24),
      darkMetalMat
    );
    clampRing.rotation.x = Math.PI / 2;
    dropperGroup.add(clampRing);

    // Glass tube body
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.085, 0.62, 20),
      glassMat
    );
    tube.position.set(0, -0.18, 0);
    dropperGroup.add(tube);

    // Tapered glass nozzle tip
    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.022, 0.34, 20),
      glassMat
    );
    tip.position.set(0, -0.66, 0);
    dropperGroup.add(tip);

    // Oleic acid alcohol solution meniscus inside the glass pipette
    const liquidCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.02, 0.42, 16),
      oleicLiquidMat
    );
    liquidCol.position.set(0, -0.56, 0);
    dropperGroup.add(liquidCol);

    // Squeezable coral-red rubber bulb on top
    this.dropperBulbMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      emissive: '#991b1b',
      emissiveIntensity: 0.08,
      roughness: 0.55,
      metalness: 0.02,
    });
    this.dropperBulbMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 24, 20),
      this.dropperBulbMat
    );
    this.dropperBulbMesh.scale.set(0.88, 1.48, 0.88);
    this.dropperBulbMesh.position.set(0, 0.31, 0);
    this.dropperBulbMesh.castShadow = true;
    dropperGroup.add(this.dropperBulbMesh);

    const bulbCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.08, 20),
      this.dropperBulbMat
    );
    bulbCollar.position.set(0, 0.14, 0);
    dropperGroup.add(bulbCollar);

    // Generous invisible hitbox for direct clicking of the dropper
    this.dropperHitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 1.5, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.dropperHitMesh.position.set(0, -0.15, 0);
    dropperGroup.add(this.dropperHitMesh);

    armHolder.add(dropperGroup);
    this.dropperArmGroup.add(armHolder);
    this.stage.scene.add(this.dropperArmGroup);

    // Falling amber oleic-acid droplet (hidden except during drop fall)
    this.fallingDropMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 20, 16),
      new THREE.MeshPhysicalMaterial({
        color: '#f59e0b',
        roughness: 0.06,
        metalness: 0.0,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.92,
      })
    );
    this.fallingDropMesh.scale.set(0.86, 1.28, 0.86);
    this.fallingDropMesh.visible = false;
    this.stage.scene.add(this.fallingDropMesh);
  }

  private buildPlateRestAndGlassPlate(): void {
    const restMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.38,
      metalness: 0.65,
    });
    const padMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.72,
      metalness: 0.08,
    });

    // 4 low precision corner standoffs on the right side of the base for resting the glass plate
    const standHalf = TRAY_INNER / 2 - 0.35;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.14, 0.11, 18),
          restMat
        );
        post.position.set(
          PLATE_REST_X + sx * standHalf,
          BASE_H + 0.055,
          TRAY_Z + sz * standHalf
        );
        post.castShadow = true;
        this.stage.scene.add(post);

        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.12, 0.025, 18),
          padMat
        );
        pad.position.set(
          PLATE_REST_X + sx * standHalf,
          BASE_H + 0.12,
          TRAY_Z + sz * standHalf
        );
        this.stage.scene.add(pad);
      }
    }

    // Draggable Transparent Coordinate Glass Plate (20 cm x 20 cm = 4.4 x 4.4 world units)
    this.plateFrameMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.28,
      metalness: 0.72,
    });
    const frameThick = 0.09;
    const frameH = 0.055;
    const outerFrame = TRAY_INNER + frameThick * 2;

    const fbBar = new RoundedBoxGeometry(outerFrame, frameH, frameThick, 2, 0.012);
    for (const zSign of [-1, 1]) {
      const bar = new THREE.Mesh(fbBar, this.plateFrameMat);
      bar.position.set(0, 0, zSign * (TRAY_INNER / 2 + frameThick / 2));
      bar.castShadow = true;
      this.plateGroup.add(bar);
    }

    const lrBar = new RoundedBoxGeometry(frameThick, frameH, TRAY_INNER, 2, 0.012);
    for (const xSign of [-1, 1]) {
      const bar = new THREE.Mesh(lrBar, this.plateFrameMat);
      bar.position.set(xSign * (TRAY_INNER / 2 + frameThick / 2), 0, 0);
      bar.castShadow = true;
      this.plateGroup.add(bar);
    }

    // Subtle handle tab on right edge of glass plate frame
    const handleTab = new THREE.Mesh(
      new RoundedBoxGeometry(0.24, 0.075, 0.92, 2, 0.02),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        roughness: 0.3,
        metalness: 0.35,
      })
    );
    handleTab.position.set(TRAY_INNER / 2 + frameThick + 0.1, 0.01, 0);
    handleTab.castShadow = true;
    this.plateGroup.add(handleTab);

    // Clear glass substrate
    const glassPane = new THREE.Mesh(
      new THREE.BoxGeometry(TRAY_INNER, 0.024, TRAY_INNER),
      new THREE.MeshPhysicalMaterial({
        color: '#f0f9ff',
        roughness: 0.06,
        metalness: 0.0,
        transparent: true,
        opacity: 0.22,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    this.plateGroup.add(glassPane);

    // High-res 1:1 coordinate grid + traced outline + half-cell highlights plane
    const gridPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(TRAY_INNER, TRAY_INNER),
      new THREE.MeshBasicMaterial({
        map: this.gridTex.texture,
        transparent: true,
        depthWrite: false,
      })
    );
    gridPlane.rotation.x = -Math.PI / 2;
    gridPlane.position.y = 0.016; // cleanly above glassPane top (0.012)
    this.plateGroup.add(gridPlane);

    // Invisible hitbox for direct dragging/clicking of the glass plate
    this.plateHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(outerFrame + 0.35, 0.35, outerFrame + 0.2),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.plateHitMesh.position.y = 0.08;
    this.plateGroup.add(this.plateHitMesh);

    this.plateGroup.position.set(PLATE_REST_X, PLATE_REST_Y, TRAY_Z);
    this.stage.scene.add(this.plateGroup);
  }

  /**
   * 3D Microscopic Single-Molecule Layer Cutaway Model:
   * Hexagonal close-packed single layer of spherical oleic acid molecules on water,
   * visually explaining the idealization d = V纯 / S.
   */
  private buildMicroMonolayerModel(): void {
    this.microGroup.position.set(TRAY_X - 0.65, SURFACE_Y + 0.56, 0.68);

    const lensR = 0.96;

    // Leader stem connecting water oil film up to the magnified cutaway lens
    const stemMat = new THREE.MeshBasicMaterial({
      color: '#0284c7',
      transparent: true,
      opacity: 0.55,
    });
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.52, 10),
      stemMat
    );
    stem.position.set(0, -0.28, 0);
    this.microGroup.add(stem);

    // Small target ring on the oil film surface directly underneath
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.19, 32),
      new THREE.MeshBasicMaterial({
        color: '#0284c7',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      })
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.set(0, -0.54, 0);
    this.microGroup.add(baseRing);

    // Precision brushed metallic circular bezel
    const bezel = new THREE.Mesh(
      new THREE.TorusGeometry(lensR, 0.042, 16, 64),
      new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.22,
        metalness: 0.82,
      })
    );
    bezel.rotation.x = Math.PI / 2;
    bezel.castShadow = true;
    this.microGroup.add(bezel);

    // Translucent water-substrate disc inside bezel
    const waterDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(lensR - 0.02, lensR - 0.02, 0.04, 48),
      new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        roughness: 0.12,
        metalness: 0.0,
        transparent: true,
        opacity: 0.45,
      })
    );
    waterDisc.position.set(0, -0.02, 0);
    this.microGroup.add(waterDisc);

    // Hexagonal close-packed single-molecule layer (InstancedMesh)
    const molR = 0.095;
    const spacing = molR * 2.02;
    const positions: [number, number][] = [];
    for (let row = -5; row <= 5; row++) {
      for (let col = -5; col <= 5; col++) {
        const x = (col + (row % 2 !== 0 ? 0.5 : 0)) * spacing;
        const z = row * spacing * (Math.sqrt(3) / 2);
        if (Math.hypot(x, z) <= lensR - molR - 0.06) {
          positions.push([x, z]);
        }
      }
    }

    const bodyGeo = new THREE.SphereGeometry(molR, 20, 16);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.24,
      metalness: 0.12,
    });
    const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, positions.length);
    bodyInst.castShadow = true;

    const headGeo = new THREE.SphereGeometry(molR * 0.42, 14, 12);
    const headMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      roughness: 0.3,
      metalness: 0.1,
    });
    const headInst = new THREE.InstancedMesh(headGeo, headMat, positions.length);

    const dummy = new THREE.Object3D();
    positions.forEach(([x, z], i) => {
      dummy.position.set(x, molR + 0.02, z);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 0.015, z);
      dummy.updateMatrix();
      headInst.setMatrixAt(i, dummy.matrix);
    });
    bodyInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    this.microGroup.add(bodyInst, headInst);

    // Emerald thickness caliper bracket showing exact monolayer height d = 2 * molR
    const caliperMat = new THREE.MeshStandardMaterial({
      color: '#059669',
      emissive: '#047857',
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    const calX = lensR + 0.14;
    const calH = molR * 2.05;
    const calStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, calH, 10),
      caliperMat
    );
    calStem.position.set(calX, 0.02 + calH / 2, 0);
    this.microGroup.add(calStem);

    for (const yOff of [0.02, 0.02 + calH]) {
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.022, 0.022),
        caliperMat
      );
      cap.position.set(calX - 0.04, yOff, 0);
      this.microGroup.add(cap);
    }

    this.microGroup.scale.setScalar(0.001);
    this.microGroup.visible = false;
    this.stage.scene.add(this.microGroup);
  }

  private applyStepTargets(step: ExperimentStep, immediate: boolean): void {
    this.powderAlpha = 1;

    if (step === 1) {
      this.dropAnimActive = false;
      this.fallingDropMesh.visible = false;
      this.targetFilmRadiusCm = 0;
      this.targetPlateProgress = 0;
      if (immediate) {
        this.filmRadiusCm = 0;
        this.plateProgress = 0;
        this.rippleProgress = 0;
      }
    } else if (step === 2) {
      this.targetPlateProgress = 0;
      this.filmRadiusCm = 0;
      this.targetFilmRadiusCm = 0;
      this.dropAnimActive = true;
      this.dropAnimProgress = 0;
      this.rippleProgress = 0;
      this.fallingDropMesh.visible = true;
      this.fallingDropMesh.position.set(TRAY_X, BASE_H + 1.56, TRAY_Z);
    } else if (step === 3) {
      this.dropAnimActive = false;
      this.fallingDropMesh.visible = false;
      this.targetFilmRadiusCm = this.telemetry.meanRadiusCm;
      this.targetPlateProgress = 0;
      if (immediate) {
        this.filmRadiusCm = this.telemetry.meanRadiusCm;
        this.plateProgress = 0;
      }
    } else {
      // Step 4 or 5: oil film spread + glass plate covering tray
      this.dropAnimActive = false;
      this.fallingDropMesh.visible = false;
      this.targetFilmRadiusCm = this.telemetry.meanRadiusCm;
      this.targetPlateProgress = 1;
      if (immediate) {
        this.filmRadiusCm = this.telemetry.meanRadiusCm;
        this.plateProgress = 1;
      } else if (this.filmRadiusCm < 0.5) {
        // Ensure oil film expands quickly if jumped directly from step 1
        this.filmRadiusCm = this.telemetry.meanRadiusCm * 0.25;
      }
    }
  }

  public updateConfig(next: OilFilmConfig): void {
    const prevStep = this.config.step;
    const prevPreset = this.config.errorPreset;
    const prevConc = this.config.concentrationDenom;
    const prevDrops = this.config.dropsPerMl;

    this.config = { ...next };
    this.telemetry = evaluateOilFilm(this.config);

    if (next.step !== prevStep) {
      this.applyStepTargets(next.step, false);
    } else if (
      next.errorPreset !== prevPreset ||
      next.concentrationDenom !== prevConc ||
      next.dropsPerMl !== prevDrops
    ) {
      if (next.step >= 3) {
        this.targetFilmRadiusCm = this.telemetry.meanRadiusCm;
      }
    }

    this.redrawTextures(true);
    this.callbacks.onTelemetry(this.telemetry);
  }

  public triggerDrop(): void {
    this.config.step = 2;
    this.applyStepTargets(2, false);
    this.callbacks.onStepChange(2);
  }

  public setCameraPreset(presetId: OilFilmCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private redrawTextures(force = false): void {
    const thick = this.config.errorPreset === 'thick-powder';
    const waterChanged =
      force ||
      Math.abs(this.filmRadiusCm - this.lastRenderedRadius) > 0.015 ||
      Math.abs(this.powderAlpha - this.lastRenderedPowder) > 0.01 ||
      thick !== this.lastRenderedThick ||
      Math.abs(this.rippleProgress - this.lastRenderedRipple) > 0.01;

    if (waterChanged) {
      this.waterTex.redraw({
        powderAlpha: this.powderAlpha,
        thickPowder: thick,
        filmRadiusCm: this.filmRadiusCm,
        rippleProgress: this.rippleProgress,
      });
      this.lastRenderedRadius = this.filmRadiusCm;
      this.lastRenderedPowder = this.powderAlpha;
      this.lastRenderedThick = thick;
      this.lastRenderedRipple = this.rippleProgress;
    }

    const showOverlay = this.plateProgress > 0.88 && this.filmRadiusCm > 1.0;
    if (
      force ||
      showOverlay !== this.lastGridOverlayShown ||
      Math.abs(this.telemetry.meanRadiusCm - this.lastGridRadius) > 0.01
    ) {
      this.gridTex.redraw({
        showCountOverlay: showOverlay,
        meanRadiusCm: this.telemetry.meanRadiusCm,
        grid: this.telemetry.grid,
      });
      this.lastGridOverlayShown = showOverlay;
      this.lastGridRadius = this.telemetry.meanRadiusCm;
    }
  }

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    // 1. Check direct click on dropper
    const dropperHits = this.raycaster.intersectObject(this.dropperHitMesh, false);
    if (dropperHits.length > 0) {
      this.triggerDrop();
      return;
    }

    // 2. Check direct grab/click on transparent coordinate glass plate
    const plateHits = this.raycaster.intersectObject(this.plateHitMesh, false);
    if (plateHits.length > 0) {
      this.isDraggingPlate = true;
      this.dragMoved = false;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';

      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpHit)) {
        this.dragStartX = this.tmpHit.x;
        this.dragOffsetX = this.plateGroup.position.x - this.tmpHit.x;
      } else {
        this.dragStartX = this.plateGroup.position.x;
        this.dragOffsetX = 0;
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    if (this.isDraggingPlate) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpHit)) {
        if (Math.abs(this.tmpHit.x - this.dragStartX) > 0.14) {
          this.dragMoved = true;
        }
        const rawX = this.tmpHit.x + this.dragOffsetX;
        const clampedX = THREE.MathUtils.clamp(rawX, TRAY_X, PLATE_REST_X);
        this.plateProgress = (PLATE_REST_X - clampedX) / (PLATE_REST_X - TRAY_X);
        this.targetPlateProgress = this.plateProgress;
        this.updatePlateTransform();
        this.redrawTextures(false);
      }
      return;
    }

    const dropperHits = this.raycaster.intersectObject(this.dropperHitMesh, false);
    const plateHits = this.raycaster.intersectObject(this.plateHitMesh, false);
    const nextHover: 'none' | 'dropper' | 'plate' =
      dropperHits.length > 0 ? 'dropper' : plateHits.length > 0 ? 'plate' : 'none';

    if (nextHover !== this.hoverTarget) {
      this.hoverTarget = nextHover;
      this.stage.renderer.domElement.style.cursor =
        nextHover === 'dropper'
          ? 'pointer'
          : nextHover === 'plate'
            ? 'grab'
            : 'default';
      this.dropperBulbMat.emissiveIntensity = nextHover === 'dropper' ? 0.34 : 0.08;
      this.plateFrameMat.color.set(nextHover === 'plate' ? '#38bdf8' : '#94a3b8');
    }
  };

  private onPointerUp = (): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (!this.isDraggingPlate) return;
    this.isDraggingPlate = false;
    this.cameraRig.setEnabled(true);
    this.stage.renderer.domElement.style.cursor =
      this.hoverTarget === 'plate' ? 'grab' : 'default';

    // Click without drag toggles glass plate cover state; drag snaps past midpoint
    const shouldCover = this.dragMoved
      ? this.plateProgress >= 0.45
      : this.plateProgress < 0.5;

    if (shouldCover) {
      this.targetPlateProgress = 1;
      if (this.config.step < 4) {
        this.config.step = 4;
        this.targetFilmRadiusCm = this.telemetry.meanRadiusCm;
        if (this.filmRadiusCm < 0.5) {
          this.filmRadiusCm = this.telemetry.meanRadiusCm * 0.35;
        }
        this.callbacks.onStepChange(4);
      }
    } else {
      this.targetPlateProgress = 0;
      if (this.config.step >= 4) {
        this.config.step = 3;
        this.callbacks.onStepChange(3);
      }
    }
  };

  private onResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private updatePlateTransform(): void {
    const t = THREE.MathUtils.clamp(this.plateProgress, 0, 1);
    const x = THREE.MathUtils.lerp(PLATE_REST_X, TRAY_X, t);
    // Smooth parabolic arc lift so glass plate clears tray walls gracefully
    const arcLift = Math.sin(t * Math.PI) * 0.48;
    const baseY = THREE.MathUtils.lerp(PLATE_REST_Y, PLATE_COVER_Y, t);
    this.plateGroup.position.set(x, baseY + arcLift, TRAY_Z);
  }

  private emitLabels(): void {
    const { camera } = this.stage;
    const dom = this.container;

    // 1. Dropper prompt (visible in steps 1-2)
    let dropperPt = this.hiddenPt;
    if (this.config.step <= 2) {
      this.tmpDropperPos.set(TRAY_X, BASE_H + 3.05, TRAY_Z);
      dropperPt = projectWorldToScreen(this.tmpDropperPos, camera, dom);
    }

    // 2. Oil film area badge (visible in steps 3-5 once film has expanded)
    let filmPt = this.hiddenPt;
    if (this.config.step >= 3 && this.filmRadiusCm > 2.0) {
      this.tmpFilmPos.set(TRAY_X - 1.15, SURFACE_Y + 0.32, -1.75);
      filmPt = projectWorldToScreen(this.tmpFilmPos, camera, dom);
    }

    // 3. Coordinate glass plate badge (follows plate; offset to front-right)
    this.tmpPlatePos.set(
      this.plateGroup.position.x + 0.45,
      this.plateGroup.position.y + 0.36,
      1.68
    );
    const platePt = projectWorldToScreen(this.tmpPlatePos, camera, dom);

    // 4. Microscopic single-molecule layer callout
    let microPt = this.hiddenPt;
    if (this.microScale > 0.35) {
      this.tmpMicroPos.set(
        this.microGroup.position.x,
        this.microGroup.position.y + 0.56,
        this.microGroup.position.z
      );
      microPt = projectWorldToScreen(this.tmpMicroPos, camera, dom);
    }

    this.callbacks.onLabels({
      dropper: dropperPt,
      film: filmPt,
      plate: platePt,
      micro: microPt,
    });
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.elapsed += dt;

    // 1. Droplet fall animation (step 2 -> auto-advances to step 3 on water impact)
    if (this.dropAnimActive) {
      this.dropAnimProgress = Math.min(1, this.dropAnimProgress + dt * 1.45);
      // Squeeze bulb subtly during first 35% of drop animation
      const squeeze = Math.sin(Math.min(1, this.dropAnimProgress / 0.35) * Math.PI);
      this.dropperBulbMesh.scale.set(
        0.88 - squeeze * 0.14,
        1.48 - squeeze * 0.08,
        0.88 - squeeze * 0.14
      );

      // Accelerate droplet under gravity from pipette tip down to water surface
      const fallT = Math.max(0, (this.dropAnimProgress - 0.18) / 0.82);
      const dropY = THREE.MathUtils.lerp(BASE_H + 1.54, SURFACE_Y + 0.04, fallT * fallT);
      this.fallingDropMesh.position.set(TRAY_X, dropY, TRAY_Z);

      if (this.dropAnimProgress >= 1) {
        this.dropAnimActive = false;
        this.fallingDropMesh.visible = false;
        this.dropperBulbMesh.scale.set(0.88, 1.48, 0.88);
        this.rippleProgress = 0.02;
        this.config.step = 3;
        this.targetFilmRadiusCm = this.telemetry.meanRadiusCm;
        this.callbacks.onStepChange(3);
      }
    }

    // 2. Ripple decay animation
    if (this.rippleProgress > 0 && this.rippleProgress < 1) {
      this.rippleProgress = Math.min(1, this.rippleProgress + dt * 0.85);
      if (this.rippleProgress >= 1) this.rippleProgress = 0;
    }

    // 3. Smooth organic oil film expansion / retraction
    const radiusDiff = this.targetFilmRadiusCm - this.filmRadiusCm;
    if (Math.abs(radiusDiff) > 0.005) {
      this.filmRadiusCm += radiusDiff * Math.min(1, dt * 3.4);
    } else {
      this.filmRadiusCm = this.targetFilmRadiusCm;
    }

    // 4. Smooth glass plate glide (when not being actively dragged)
    if (!this.isDraggingPlate) {
      const pDiff = this.targetPlateProgress - this.plateProgress;
      if (Math.abs(pDiff) > 0.002) {
        this.plateProgress += pDiff * Math.min(1, dt * 5.2);
      } else {
        this.plateProgress = this.targetPlateProgress;
      }
      this.updatePlateTransform();
    }

    // 5. Gently swing dropper clamp arm aside when glass plate covers tray
    const targetArmYaw = this.plateProgress > 0.25 ? -0.48 : 0;
    this.armSwingAngle += (targetArmYaw - this.armSwingAngle) * Math.min(1, dt * 5.0);
    this.dropperArmGroup.rotation.y = this.armSwingAngle;

    // 6. Smooth 3D microscopic monolayer cutaway reveal
    const targetMicro = this.config.showMicroModel ? 1 : 0;
    this.microScale += (targetMicro - this.microScale) * Math.min(1, dt * 7.5);
    if (this.microScale > 0.01) {
      this.microGroup.visible = true;
      this.microGroup.scale.setScalar(this.microScale);
      // Very gentle floating breathing motion
      this.microGroup.position.y = SURFACE_Y + 0.56 + Math.sin(this.elapsed * 2.0) * 0.018;
    } else {
      this.microGroup.visible = false;
    }

    this.redrawTextures(false);
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.waterTex.dispose();
    this.gridTex.dispose();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
