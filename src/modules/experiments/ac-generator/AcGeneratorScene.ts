import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { evaluateAcGenerator } from './physics';
import {
  createGalvanometerDialTexture,
  createGeneratorNameplateTexture,
  createPoleFaceTexture,
} from './textures';
import {
  AC_GENERATOR_CAMERA_PRESETS,
  AcGeneratorCameraPresetId,
  AcGeneratorConfig,
  AcGeneratorTelemetry,
  GALVANOMETER_MAX_SCALE_A,
} from './types';

export interface AcGeneratorLabels {
  neutralPlane: ProjectedPoint;
  fieldB: ProjectedPoint;
  armAB: ProjectedPoint;
  armCD: ProjectedPoint;
  slipRings: ProjectedPoint;
}

export interface AcGeneratorCallbacks {
  onTelemetry: (telemetry: AcGeneratorTelemetry) => void;
  onLabels: (labels: AcGeneratorLabels) => void;
  onPlayingChange: (playing: boolean) => void;
}

const AXIS_Y = 2.35;
const COIL_CENTER_Z = -0.55;
const COIL_R = 0.9;
const COIL_Z_FRONT = 0.3;
const COIL_Z_BACK = -1.4;
const TWO_PI = Math.PI * 2;
const GALV_MAX_ANGLE_RAD = (52 * Math.PI) / 180;

function buildArrowMesh(
  shaftLength: number,
  shaftRadius: number,
  headLength: number,
  headRadius: number,
  color: string,
  opacity = 1
): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.32,
    metalness: 0.15,
    transparent: opacity < 1,
    opacity,
  });

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(shaftRadius, shaftRadius, shaftLength, 16),
    mat
  );
  shaft.position.y = shaftLength * 0.5;
  group.add(shaft);

  const head = new THREE.Mesh(
    new THREE.ConeGeometry(headRadius, headLength, 20),
    mat
  );
  head.position.y = shaftLength + headLength * 0.5;
  group.add(head);

  return group;
}

export class AcGeneratorScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: AcGeneratorCallbacks;

  private config: AcGeneratorConfig;
  private thetaRad = 0;
  private playing = true;
  private speed = 0.5;

  private rafId = 0;
  private lastTime = 0;
  private disposed = false;

  // Dynamic 3D references
  private rotorGroup!: THREE.Group;
  private neutralPlaneGroup!: THREE.Group;
  private neutralPlaneMat!: THREE.MeshPhysicalMaterial;
  private neutralBorderMat!: THREE.LineBasicMaterial;
  private fieldLinesGroup!: THREE.Group;
  private vectorsGroup!: THREE.Group;
  private currentArrowAB!: THREE.Group;
  private currentArrowCD!: THREE.Group;
  private velocityArrowAB!: THREE.Group;
  private velocityArrowCD!: THREE.Group;
  private needlePivot!: THREE.Group;

  // 3D anchor points for DOM pills
  private anchorAB = new THREE.Object3D();
  private anchorCD = new THREE.Object3D();
  private readonly anchorNeutral = new THREE.Vector3(0, AXIS_Y + 1.46, COIL_CENTER_Z);
  private readonly anchorFieldB = new THREE.Vector3(-1.05, AXIS_Y + 0.92, COIL_CENTER_Z + 0.55);
  private readonly anchorSlipRings = new THREE.Vector3(1.05, 1.02, 1.15);
  private readonly tempVec = new THREE.Vector3();

  // Direct 3D dragging state (coil or crank handle)
  private draggableTargets: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -COIL_CENTER_Z);
  private dragHitPoint = new THREE.Vector3();
  private isDraggingRotor = false;
  private pointerDownOnCanvas = false;
  private dragStartPointerAngle = 0;
  private dragStartTheta = 0;
  private wasPlayingBeforeDrag = false;

  constructor(
    container: HTMLElement,
    initialConfig: AcGeneratorConfig,
    callbacks: AcGeneratorCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 35,
      shadowExtent: 9.5,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      AC_GENERATOR_CAMERA_PRESETS,
      'angle',
      {
        minDistance: 4.0,
        maxDistance: 24,
        minHorizontalHalfSpan: 4.4,
      }
    );

    this.buildApparatus();
    this.bindEvents();
    this.applyVisualState();
    this.emitTelemetry();

    this.lastTime = performance.now();
    this.animate(this.lastTime);
  }

  private buildApparatus(): void {
    const { scene, renderer } = this.stage;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const darkSlateMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.48,
      metalness: 0.25,
    });
    const satinAlumMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.32,
      metalness: 0.62,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.24,
      metalness: 0.82,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a13e',
      roughness: 0.24,
      metalness: 0.86,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#c86d2a',
      roughness: 0.26,
      metalness: 0.84,
    });
    const graphiteMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.72,
      metalness: 0.15,
    });
    const insulatorMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.55,
      metalness: 0.08,
    });

    // 1. Stepped Laboratory Instrument Base
    const baseW = 8.4;
    const baseH = 0.34;
    const baseD = 5.4;
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, baseH, baseD),
      darkSlateMat
    );
    baseMesh.position.set(0, baseH / 2, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    scene.add(baseMesh);

    const topPlate = new THREE.Mesh(
      new THREE.BoxGeometry(baseW - 0.24, 0.04, baseD - 0.24),
      satinAlumMat
    );
    topPlate.position.set(0, baseH + 0.02, 0);
    topPlate.receiveShadow = true;
    scene.add(topPlate);

    // 1:1 Front Nameplate Plaque (ONLY title: 交变电流演示仪)
    const plateW = 2.4;
    const plateH = 0.28;
    const plateTex = createGeneratorNameplateTexture(plateW, plateH, maxAniso);
    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.38,
        metalness: 0.2,
      })
    );
    plateMesh.position.set(0, baseH * 0.5, baseD / 2 + 0.008);
    scene.add(plateMesh);

    // 2. Left Crimson N Pole & Right Cobalt S Pole
    const poleW = 1.25;
    const poleH = 2.35;
    const poleD = 2.25;
    const poleX = 2.35;

    const buildMagnetPole = (pole: 'N' | 'S', xPos: number) => {
      const isN = pole === 'N';
      const bodyColor = isN ? '#b91c1c' : '#1d4ed8';
      const bodyMat = new THREE.MeshStandardMaterial({
        color: bodyColor,
        roughness: 0.36,
        metalness: 0.28,
      });

      const frontTex = createPoleFaceTexture(pole, poleW, poleH, maxAniso);
      const frontMat = new THREE.MeshStandardMaterial({
        map: frontTex,
        roughness: 0.34,
        metalness: 0.22,
      });

      // BoxGeometry material order: +X, -X, +Y, -Y, +Z (front), -Z
      const mats = [bodyMat, bodyMat, bodyMat, bodyMat, frontMat, bodyMat];
      const magnet = new THREE.Mesh(new THREE.BoxGeometry(poleW, poleH, poleD), mats);
      magnet.position.set(xPos, AXIS_Y, COIL_CENTER_Z);
      magnet.castShadow = true;
      magnet.receiveShadow = true;
      scene.add(magnet);

      // Insulated pedestal supporting magnet
      const pedH = AXIS_Y - poleH / 2 - (baseH + 0.04);
      const pedestal = new THREE.Mesh(
        new THREE.BoxGeometry(poleW * 0.86, pedH, poleD * 0.84),
        darkSlateMat
      );
      pedestal.position.set(xPos, baseH + 0.04 + pedH / 2, COIL_CENTER_Z);
      pedestal.castShadow = true;
      pedestal.receiveShadow = true;
      scene.add(pedestal);
    };

    buildMagnetPole('N', -poleX);
    buildMagnetPole('S', poleX);

    // 3. Uniform Magnetic Field Lines (B: N -> S along +X)
    this.fieldLinesGroup = new THREE.Group();
    const yOffsets = [-0.66, 0, 0.66];
    const zOffsets = [-0.55, 0.55];
    for (const dy of yOffsets) {
      for (const dz of zOffsets) {
        const arrow = buildArrowMesh(2.85, 0.022, 0.24, 0.072, '#0ea5e9', 0.52);
        // Default arrow points +Y; rotate -90° around Z to point +X
        arrow.rotation.z = -Math.PI / 2;
        arrow.position.set(-1.55, AXIS_Y + dy, COIL_CENTER_Z + dz);
        this.fieldLinesGroup.add(arrow);
      }
    }
    scene.add(this.fieldLinesGroup);

    // 4. Translucent Glowing Neutral Plane (中性面, x = 0, perpendicular to B)
    this.neutralPlaneGroup = new THREE.Group();
    this.neutralPlaneGroup.position.set(0, AXIS_Y, COIL_CENTER_Z);

    const npW = 2.45; // along Z
    const npH = 2.55; // along Y
    const npGeo = new THREE.PlaneGeometry(npW, npH);
    this.neutralPlaneMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.12,
      transparent: true,
      opacity: 0.13,
      roughness: 0.2,
      metalness: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const npSheet = new THREE.Mesh(npGeo, this.neutralPlaneMat);
    npSheet.rotation.y = Math.PI / 2;
    this.neutralPlaneGroup.add(npSheet);

    const npBorderGeo = new THREE.EdgesGeometry(npGeo);
    this.neutralBorderMat = new THREE.LineBasicMaterial({
      color: '#0284c7',
      transparent: true,
      opacity: 0.45,
    });
    const npBorder = new THREE.LineSegments(npBorderGeo, this.neutralBorderMat);
    npBorder.rotation.y = Math.PI / 2;
    this.neutralPlaneGroup.add(npBorder);
    scene.add(this.neutralPlaneGroup);

    // 5. Stationary Front & Rear Bearing Pillars
    const buildBearingPillar = (zPos: number) => {
      const pillarH = AXIS_Y - (baseH + 0.04);
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, pillarH, 0.26),
        darkSlateMat
      );
      pillar.position.set(0, baseH + 0.04 + pillarH / 2, zPos);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      scene.add(pillar);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.3, 24),
        satinAlumMat
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, AXIS_Y, zPos);
      collar.castShadow = true;
      scene.add(collar);
    };

    buildBearingPillar(-1.95);
    buildBearingPillar(1.52);

    // 6. Rotating Rotor Group (Shaft + Multi-turn Copper Coil + Slip Rings + Crank Handle + Vectors)
    this.rotorGroup = new THREE.Group();
    this.rotorGroup.position.set(0, AXIS_Y, 0);
    scene.add(this.rotorGroup);

    // Central shaft along Z from z = -2.05 to z = +1.82
    const shaftLen = 3.87;
    const shaftMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, shaftLen, 24),
      steelMat
    );
    shaftMesh.rotation.x = Math.PI / 2;
    shaftMesh.position.z = -2.05 + shaftLen / 2;
    shaftMesh.castShadow = true;
    this.rotorGroup.add(shaftMesh);

    // Multi-turn rectangular copper coil (3 tightly stacked wraps)
    const wireR = 0.042;
    const coilLenZ = COIL_Z_FRONT - COIL_Z_BACK;
    for (let turn = -1; turn <= 1; turn++) {
      const xOff = turn * 0.078;
      const rOff = COIL_R + (turn === 0 ? 0.015 : 0);

      // Arm ab (bottom at θ = 0, y = -rOff)
      const abBar = new THREE.Mesh(
        new THREE.CylinderGeometry(wireR, wireR, coilLenZ, 16),
        copperMat
      );
      abBar.rotation.x = Math.PI / 2;
      abBar.position.set(xOff, -rOff, COIL_CENTER_Z);
      abBar.castShadow = true;
      this.rotorGroup.add(abBar);

      // Arm cd (top at θ = 0, y = +rOff)
      const cdBar = new THREE.Mesh(
        new THREE.CylinderGeometry(wireR, wireR, coilLenZ, 16),
        copperMat
      );
      cdBar.rotation.x = Math.PI / 2;
      cdBar.position.set(xOff, rOff, COIL_CENTER_Z);
      cdBar.castShadow = true;
      this.rotorGroup.add(cdBar);

      // Arm bc (back end at z = COIL_Z_BACK)
      const bcBar = new THREE.Mesh(
        new THREE.CylinderGeometry(wireR, wireR, rOff * 2, 16),
        copperMat
      );
      bcBar.position.set(xOff, 0, COIL_Z_BACK);
      bcBar.castShadow = true;
      this.rotorGroup.add(bcBar);

      // Front split arms (from a and d inward toward shaft)
      const halfSpan = rOff - 0.14;
      const frontBottom = new THREE.Mesh(
        new THREE.CylinderGeometry(wireR, wireR, halfSpan, 16),
        copperMat
      );
      frontBottom.position.set(xOff, -(0.14 + halfSpan / 2), COIL_Z_FRONT);
      this.rotorGroup.add(frontBottom);

      const frontTop = new THREE.Mesh(
        new THREE.CylinderGeometry(wireR, wireR, halfSpan, 16),
        copperMat
      );
      frontTop.position.set(xOff, 0.14 + halfSpan / 2, COIL_Z_FRONT);
      this.rotorGroup.add(frontTop);
    }

    // Insulated coil frame crossbar clips
    const clipGeo = new THREE.BoxGeometry(0.28, 0.14, 0.12);
    for (const ySign of [-1, 1]) {
      for (const zClip of [COIL_Z_BACK + 0.25, COIL_Z_FRONT - 0.25]) {
        const clip = new THREE.Mesh(clipGeo, insulatorMat);
        clip.position.set(0, ySign * COIL_R, zClip);
        this.rotorGroup.add(clip);
      }
    }

    // Twin Brass Slip Rings (滑环) at z = 0.78 (Ring 1 <- d) and z = 1.18 (Ring 2 <- a)
    const ring1Z = 0.78;
    const ring2Z = 1.18;
    const ringOuterR = 0.28;
    const ringInnerR = 0.16;

    const buildSlipRing = (zPos: number) => {
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(ringInnerR, ringInnerR, 0.24, 24),
        insulatorMat
      );
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.z = zPos;
      this.rotorGroup.add(sleeve);

      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(ringOuterR, ringOuterR, 0.16, 32),
        brassMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.z = zPos;
      ring.castShadow = true;
      this.rotorGroup.add(ring);
    };

    buildSlipRing(ring1Z);
    buildSlipRing(ring2Z);

    // Copper leads from coil front to Ring 1 (top / d) and Ring 2 (bottom / a)
    const lead1Curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.18, COIL_Z_FRONT),
      new THREE.Vector3(0, 0.22, 0.54),
      new THREE.Vector3(0, ringOuterR - 0.03, ring1Z),
    ]);
    this.rotorGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(lead1Curve, 16, 0.028, 12, false), copperMat)
    );

    const lead2Curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.18, COIL_Z_FRONT),
      new THREE.Vector3(0, -0.11, ring1Z),
      new THREE.Vector3(0, -ringOuterR + 0.03, ring2Z),
    ]);
    this.rotorGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(lead2Curve, 20, 0.028, 12, false), copperMat)
    );

    // Manual Crank Handle (手摇柄) at front of shaft (z = +1.78)
    const crankArmLen = 0.62;
    const crankHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.14, 24),
      brassMat
    );
    crankHub.rotation.x = Math.PI / 2;
    crankHub.position.z = 1.78;
    this.rotorGroup.add(crankHub);

    const crankArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, crankArmLen, 0.08),
      brassMat
    );
    crankArm.position.set(0, crankArmLen / 2, 1.78);
    crankArm.castShadow = true;
    this.rotorGroup.add(crankArm);

    const crankGrip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.42, 24),
      darkSlateMat
    );
    crankGrip.rotation.x = Math.PI / 2;
    crankGrip.position.set(0, crankArmLen - 0.04, 1.98);
    crankGrip.castShadow = true;
    this.rotorGroup.add(crankGrip);

    // Invisible generous drag hitboxes for both the copper coil and crank handle
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const coilHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, COIL_R * 2 + 0.35, coilLenZ + 0.25),
      hitMat
    );
    coilHitbox.position.set(0, 0, COIL_CENTER_Z);
    this.rotorGroup.add(coilHitbox);
    this.draggableTargets.push(coilHitbox);

    const crankHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, crankArmLen + 0.35, 0.65),
      hitMat
    );
    crankHitbox.position.set(0, crankArmLen * 0.5, 1.92);
    this.rotorGroup.add(crankHitbox);
    this.draggableTargets.push(crankHitbox);

    // 7. Toggleable 3D Current Arrows (I) & Velocity Arrows (v) inside rotorGroup
    this.vectorsGroup = new THREE.Group();
    this.rotorGroup.add(this.vectorsGroup);

    // Current arrow along ab (at y = -COIL_R, pointing along Z)
    this.currentArrowAB = buildArrowMesh(0.85, 0.036, 0.26, 0.1, '#f59e0b');
    this.currentArrowAB.position.set(0, -COIL_R - 0.14, COIL_CENTER_Z);
    this.vectorsGroup.add(this.currentArrowAB);

    // Current arrow along cd (at y = +COIL_R, pointing along Z)
    this.currentArrowCD = buildArrowMesh(0.85, 0.036, 0.26, 0.1, '#f59e0b');
    this.currentArrowCD.position.set(0, COIL_R + 0.14, COIL_CENTER_Z);
    this.vectorsGroup.add(this.currentArrowCD);

    // Velocity arrow v on ab (tangent in local -X direction for clockwise rotation)
    this.velocityArrowAB = buildArrowMesh(0.62, 0.028, 0.22, 0.08, '#10b981');
    this.velocityArrowAB.rotation.z = Math.PI / 2; // +Y rotated +90° around Z => -X
    this.velocityArrowAB.position.set(-0.08, -COIL_R, COIL_CENTER_Z);
    this.vectorsGroup.add(this.velocityArrowAB);

    // Velocity arrow v on cd (tangent in local +X direction for clockwise rotation)
    this.velocityArrowCD = buildArrowMesh(0.62, 0.028, 0.22, 0.08, '#10b981');
    this.velocityArrowCD.rotation.z = -Math.PI / 2; // +Y rotated -90° around Z => +X
    this.velocityArrowCD.position.set(0.08, COIL_R, COIL_CENTER_Z);
    this.vectorsGroup.add(this.velocityArrowCD);

    // 3D DOM pill anchors attached to rotorGroup
    this.anchorAB.position.set(0, -COIL_R - 0.26, COIL_CENTER_Z - 0.15);
    this.anchorCD.position.set(0, COIL_R + 0.26, COIL_CENTER_Z - 0.15);
    this.rotorGroup.add(this.anchorAB);
    this.rotorGroup.add(this.anchorCD);

    // 8. Stationary Carbon Brushes (电刷) pressing on Ring 1 & Ring 2
    const brushTerminals: THREE.Vector3[] = [];
    const buildCarbonBrush = (zPos: number, terminalColor: string) => {
      // Carbon block pressing against +X side of slip ring
      const carbon = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.14, 0.12),
        graphiteMat
      );
      carbon.position.set(ringOuterR + 0.1, AXIS_Y, zPos);
      scene.add(carbon);

      // Brass brush holder sleeve
      const holder = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.18, 0.16),
        brassMat
      );
      holder.position.set(ringOuterR + 0.34, AXIS_Y, zPos);
      scene.add(holder);

      // Vertical insulated support post down to base
      const postH = AXIS_Y - (baseH + 0.04);
      const postX = ringOuterR + 0.44;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.065, postH, 16),
        insulatorMat
      );
      post.position.set(postX, baseH + 0.04 + postH / 2, zPos);
      post.castShadow = true;
      scene.add(post);

      // Binding post terminal at bottom of post
      const term = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.14, 16),
        new THREE.MeshStandardMaterial({ color: terminalColor, roughness: 0.35 })
      );
      term.position.set(postX + 0.12, baseH + 0.11, zPos);
      scene.add(term);

      brushTerminals.push(new THREE.Vector3(postX + 0.12, baseH + 0.15, zPos));
    };

    buildCarbonBrush(ring1Z, '#dc2626'); // Red (+) from Ring 1
    buildCarbonBrush(ring2Z, '#2563eb'); // Blue (-) from Ring 2

    // 9. External Center-Zero Analog Galvanometer (灵敏电流计 G)
    const galvGroup = new THREE.Group();
    galvGroup.position.set(2.55, baseH + 0.04, 1.55);
    galvGroup.rotation.y = -0.24;
    scene.add(galvGroup);

    const caseW = 1.78;
    const caseH = 1.46;
    const caseD = 0.88;
    const galvCase = new THREE.Mesh(
      new THREE.BoxGeometry(caseW, caseH, caseD),
      darkSlateMat
    );
    galvCase.position.set(0, caseH / 2, 0);
    galvCase.castShadow = true;
    galvCase.receiveShadow = true;
    galvGroup.add(galvCase);

    // Dial face (strictly 1:1 aspect ratio)
    const dialW = 1.54;
    const dialH = 1.12;
    const dialTex = createGalvanometerDialTexture(
      dialW,
      dialH,
      GALVANOMETER_MAX_SCALE_A,
      maxAniso
    );
    const dialMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(dialW, dialH),
      new THREE.MeshStandardMaterial({
        map: dialTex,
        roughness: 0.42,
        metalness: 0.02,
      })
    );
    dialMesh.position.set(0, caseH * 0.56, caseD / 2 + 0.008);
    galvGroup.add(dialMesh);

    // Live oscillating crimson needle pivoted at exact dial arc center (cy = 0.78 * height)
    this.needlePivot = new THREE.Group();
    this.needlePivot.position.set(
      0,
      caseH * 0.56 - dialH * 0.28,
      caseD / 2 + 0.022
    );
    galvGroup.add(this.needlePivot);

    const needleLen = dialH * 0.56;
    const needleMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.3,
      metalness: 0.2,
    });
    const needleBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, needleLen, 0.012),
      needleMat
    );
    needleBody.position.y = needleLen * 0.44;
    this.needlePivot.add(needleBody);

    const needleCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.03, 20),
      darkSlateMat
    );
    needleCap.rotation.x = Math.PI / 2;
    this.needlePivot.add(needleCap);

    // Galvanometer front binding posts (+ right red, - left blue)
    const galvPosLocal = new THREE.Vector3(0.52, 0.14, caseD / 2 + 0.08);
    const galvNegLocal = new THREE.Vector3(-0.52, 0.14, caseD / 2 + 0.08);

    const buildGalvPost = (pos: THREE.Vector3, color: string) => {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.068, 0.16, 18),
        new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.2 })
      );
      post.rotation.x = Math.PI / 2;
      post.position.copy(pos);
      galvGroup.add(post);
    };
    buildGalvPost(galvPosLocal, '#dc2626');
    buildGalvPost(galvNegLocal, '#2563eb');

    galvGroup.updateMatrixWorld(true);
    const galvPosWorld = galvPosLocal.clone().applyMatrix4(galvGroup.matrixWorld);
    const galvNegWorld = galvNegLocal.clone().applyMatrix4(galvGroup.matrixWorld);

    // Insulated curved cables lying neatly on the aluminum top plate
    const deckWireY = baseH + 0.075;
    const redWireCurve = new THREE.CatmullRomCurve3([
      brushTerminals[0],
      new THREE.Vector3(1.35, deckWireY, 0.74),
      new THREE.Vector3(2.55, deckWireY, 0.78),
      new THREE.Vector3(3.56, deckWireY, 1.32),
      new THREE.Vector3(3.5, deckWireY, 1.98),
      new THREE.Vector3(3.16, deckWireY + 0.02, 2.2),
      galvPosWorld,
    ]);
    scene.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(redWireCurve, 44, 0.03, 12, false),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 })
      )
    );

    const blueWireCurve = new THREE.CatmullRomCurve3([
      brushTerminals[1],
      new THREE.Vector3(1.16, deckWireY, 1.34),
      new THREE.Vector3(1.46, deckWireY, 1.88),
      new THREE.Vector3(1.74, deckWireY + 0.02, 2.04),
      galvNegWorld,
    ]);
    scene.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(blueWireCurve, 32, 0.03, 12, false),
        new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.55 })
      )
    );
  }

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private getPointerAxisAngle(): number | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hit = this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHitPoint);
    if (!hit) return null;
    // Clockwise angle around Z-axis (matches rotorGroup.rotation.z = -thetaRad)
    return Math.atan2(this.dragHitPoint.x, this.dragHitPoint.y - AXIS_Y);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hits = this.raycaster.intersectObjects(this.draggableTargets, false);
    if (hits.length === 0) return;

    const startAngle = this.getPointerAxisAngle();
    if (startAngle === null) return;

    this.isDraggingRotor = true;
    this.wasPlayingBeforeDrag = this.playing;
    if (this.playing) {
      this.playing = false;
      this.callbacks.onPlayingChange(false);
    }
    this.dragStartPointerAngle = startAngle;
    this.dragStartTheta = this.thetaRad;
    this.cameraRig.setEnabled(false);
    this.stage.renderer.domElement.style.cursor = 'grabbing';
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isDraggingRotor) {
      this.updatePointerNdc(e);
      const currAngle = this.getPointerAxisAngle();
      if (currAngle === null) return;
      let delta = currAngle - this.dragStartPointerAngle;
      if (delta > Math.PI) delta -= TWO_PI;
      if (delta < -Math.PI) delta += TWO_PI;
      this.thetaRad = ((this.dragStartTheta + delta) % TWO_PI + TWO_PI) % TWO_PI;
      this.applyVisualState();
      this.emitTelemetry();
      return;
    }

    // Hover cursor feedback over draggable coil / crank
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    if (
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom
    ) {
      this.updatePointerNdc(e);
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      const hits = this.raycaster.intersectObjects(this.draggableTargets, false);
      this.stage.renderer.domElement.style.cursor = hits.length > 0 ? 'grab' : '';
    }
  };

  private handlePointerUp = (): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (this.isDraggingRotor) {
      this.isDraggingRotor = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = '';
      if (this.wasPlayingBeforeDrag) {
        this.wasPlayingBeforeDrag = false;
      }
    }
  };

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private applyVisualState(): void {
    const tel = evaluateAcGenerator(this.config, this.thetaRad);

    // 1. Rotate coil + shaft + slip rings + crank clockwise around +Z
    this.rotorGroup.rotation.z = -tel.thetaRad;

    // 2. Neutral plane visibility & crossing highlight pulse
    this.neutralPlaneGroup.visible = this.config.showNeutralPlane;
    if (this.config.showNeutralPlane) {
      const proximity = Math.pow(Math.abs(Math.cos(tel.thetaRad)), 6);
      this.neutralPlaneMat.opacity = 0.1 + proximity * 0.24;
      this.neutralPlaneMat.emissiveIntensity = 0.08 + proximity * 0.55;
      this.neutralPlaneMat.color.set(tel.atNeutralPlane ? '#10b981' : '#38bdf8');
      this.neutralPlaneMat.emissive.set(tel.atNeutralPlane ? '#059669' : '#0284c7');
      this.neutralBorderMat.color.set(tel.atNeutralPlane ? '#059669' : '#0284c7');
      this.neutralBorderMat.opacity = 0.35 + proximity * 0.55;
    }

    // 3. Magnetic field lines & current/velocity vector arrows
    this.fieldLinesGroup.visible = this.config.showVectors;
    this.vectorsGroup.visible = this.config.showVectors;

    if (this.config.showVectors) {
      const sinTheta = Math.sin(tel.thetaRad);
      const mag = Math.abs(sinTheta);
      const showCurrent = mag > 0.06;

      this.currentArrowAB.visible = showCurrent;
      this.currentArrowCD.visible = showCurrent;

      if (showCurrent) {
        const scale = 0.38 + 0.72 * mag;
        const dirSign = sinTheta >= 0 ? 1 : -1;

        // When sinTheta > 0: ab flows a -> b (-Z), cd flows c -> d (+Z)
        // Default arrow points +Y: rotation.x = -PI/2 points -Z; rotation.x = +PI/2 points +Z
        this.currentArrowAB.rotation.x = dirSign > 0 ? -Math.PI / 2 : Math.PI / 2;
        this.currentArrowAB.position.z =
          COIL_CENTER_Z + (dirSign > 0 ? 0.48 * scale : -0.48 * scale);
        this.currentArrowAB.scale.set(1, scale, 1);

        this.currentArrowCD.rotation.x = dirSign > 0 ? Math.PI / 2 : -Math.PI / 2;
        this.currentArrowCD.position.z =
          COIL_CENTER_Z + (dirSign > 0 ? -0.48 * scale : 0.48 * scale);
        this.currentArrowCD.scale.set(1, scale, 1);
      }

      // Scale velocity arrows slightly with omega
      const vScale = Math.min(1.35, Math.max(0.65, this.config.omega / (2 * Math.PI)));
      this.velocityArrowAB.scale.set(1, vScale, 1);
      this.velocityArrowCD.scale.set(1, vScale, 1);
    }

    // 4. Center-zero analog galvanometer live oscillating needle
    const clampedI = Math.max(
      -GALVANOMETER_MAX_SCALE_A,
      Math.min(GALVANOMETER_MAX_SCALE_A, tel.current)
    );
    this.needlePivot.rotation.z =
      -(clampedI / GALVANOMETER_MAX_SCALE_A) * GALV_MAX_ANGLE_RAD;
  }

  private emitTelemetry(): void {
    this.callbacks.onTelemetry(evaluateAcGenerator(this.config, this.thetaRad));
  }

  private updateLabels(): void {
    const { camera } = this.stage;
    this.rotorGroup.updateMatrixWorld(true);

    const abWorld = this.anchorAB.getWorldPosition(this.tempVec).clone();
    const cdWorld = this.anchorCD.getWorldPosition(this.tempVec).clone();

    const labels: AcGeneratorLabels = {
      neutralPlane: this.config.showNeutralPlane
        ? projectWorldToScreen(this.anchorNeutral, camera, this.container)
        : { x: 0, y: 0, visible: false },
      fieldB: this.config.showVectors
        ? projectWorldToScreen(this.anchorFieldB, camera, this.container)
        : { x: 0, y: 0, visible: false },
      armAB: projectWorldToScreen(abWorld, camera, this.container),
      armCD: projectWorldToScreen(cdWorld, camera, this.container),
      slipRings: projectWorldToScreen(this.anchorSlipRings, camera, this.container),
    };
    this.callbacks.onLabels(labels);
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.playing && !this.isDraggingRotor) {
      this.thetaRad = (this.thetaRad + this.config.omega * dt * this.speed) % TWO_PI;
      this.applyVisualState();
      this.emitTelemetry();
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.updateLabels();
  };

  public updateConfig(config: AcGeneratorConfig): void {
    this.config = { ...config };
    this.applyVisualState();
    this.emitTelemetry();
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public seekTime(t: number): void {
    const safeOmega = Math.max(0.1, this.config.omega);
    this.thetaRad = (((t * safeOmega) % TWO_PI) + TWO_PI) % TWO_PI;
    this.applyVisualState();
    this.emitTelemetry();
  }

  public setAngleDeg(deg: number): void {
    this.thetaRad = ((((deg * Math.PI) / 180) % TWO_PI) + TWO_PI) % TWO_PI;
    this.applyVisualState();
    this.emitTelemetry();
  }

  public restart(): void {
    this.thetaRad = 0;
    this.applyVisualState();
    this.emitTelemetry();
  }

  public setCameraPreset(presetId: AcGeneratorCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
