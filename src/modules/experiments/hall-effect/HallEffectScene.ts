import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { solveHallEffect } from './physics';
import {
  createChargeSignTexture,
  createHallNameplateTexture,
  createTerminalPlaqueTexture,
  createVoltmeterDisplay,
  VoltmeterDisplayHandle,
} from './textures';
import {
  HALL_CAMERA_PRESETS,
  HallCameraPresetId,
  HallEffectConfig,
  HallEffectTelemetry,
} from './types';

export interface HallEffectLabels {
  currentLabel: ProjectedPoint;
  magneticLabel: ProjectedPoint;
  frontFaceLabel: ProjectedPoint;
  backFaceLabel: ProjectedPoint;
  lorentzLabel: ProjectedPoint;
  electricLabel: ProjectedPoint;
  velocityLabel: ProjectedPoint;
}

export interface HallEffectSceneCallbacks {
  onTelemetry: (telemetry: HallEffectTelemetry) => void;
  onLabels: (labels: HallEffectLabels) => void;
  onToggleForces: () => void;
}

interface CarrierParticle {
  mesh: THREE.Mesh;
  u: number; // 0..1 progress along drift direction
  laneY: number; // -0.36..0.36 fraction of slab height
  laneZ: number; // -0.38..0.38 fraction of slab depth
  speedJitter: number;
}

interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setLength: (len: number) => void;
}

const SLAB_X = -0.85;
const SLAB_Y = 2.4;
const SLAB_Z = 0;
const SLAB_W = 4.5; // length a along X
const SLAB_D = 2.05; // width b along Z
const NUM_CARRIERS = 34;

function computeSlabHeightWorld(thicknessMm: number): number {
  return 0.36 + thicknessMm * 0.28;
}

function createVectorArrow(colorHex: string, radius = 0.042): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.25,
    roughness: 0.28,
    metalness: 0.15,
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 16), mat);
  shaft.position.y = 0.5;
  group.add(shaft);

  const head = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.55, 0.28, 18), mat);
  head.position.y = 1.14;
  group.add(head);

  const setLength = (len: number) => {
    const clamped = Math.max(0, len);
    if (clamped < 0.06) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const headLen = Math.min(0.28, clamped * 0.42);
    const shaftLen = Math.max(0.02, clamped - headLen);
    shaft.scale.set(1, shaftLen, 1);
    shaft.position.y = shaftLen / 2;
    head.scale.set(1, headLen / 0.28, 1);
    head.position.y = shaftLen + headLen / 2;
  };

  return { group, shaft, head, setLength };
}

export class HallEffectScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: HallEffectSceneCallbacks;

  private config: HallEffectConfig;
  private telemetry: HallEffectTelemetry;

  // Dynamic apparatus refs
  private slabMesh!: THREE.Mesh;
  private slabWireframe!: THREE.LineSegments;
  private leftElectrode!: THREE.Mesh;
  private rightElectrode!: THREE.Mesh;
  private leftPillar!: THREE.Mesh;
  private rightPillar!: THREE.Mesh;
  private leftPlaque!: THREE.Mesh;
  private rightPlaque!: THREE.Mesh;

  private frontGlowMesh!: THREE.Mesh;
  private backGlowMesh!: THREE.Mesh;
  private frontChargeMeshes: THREE.Mesh[] = [];
  private backChargeMeshes: THREE.Mesh[] = [];
  private plusTexture!: THREE.CanvasTexture;
  private minusTexture!: THREE.CanvasTexture;

  private bArrowsGroup!: THREE.Group;
  private bArrows: THREE.Group[] = [];
  private eFieldArrowsGroup!: THREE.Group;
  private eFieldArrows: VectorArrow3D[] = [];
  private currentArrow!: VectorArrow3D;

  private carriers: CarrierParticle[] = [];
  private carrierMat!: THREE.MeshStandardMaterial;
  private heroGroup!: THREE.Group;
  private heroSphere!: THREE.Mesh;
  private heroHalo!: THREE.Mesh;
  private velocityArrow!: VectorArrow3D;
  private lorentzArrow!: VectorArrow3D;
  private electricArrow!: VectorArrow3D;

  private voltmeterDisplay!: VoltmeterDisplayHandle;
  private lastVoltmeterKey = '';

  // Buildup transient state (0 -> 1 over ~1.45s whenever carrier/field flips)
  private buildup = 1.0;
  private pulseTimer = 0;
  private animTime = 0;

  // Raycast & safe click guard
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private clickTargets: THREE.Object3D[] = [];
  private pointerDownOnCanvas = false;
  private pointerDownPos = { x: 0, y: 0 };

  private rafId = 0;
  private lastTime = performance.now();
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: HallEffectConfig,
    callbacks: HallEffectSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.telemetry = solveHallEffect(this.config);
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 9.5,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      HALL_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.6,
        maxDistance: 24,
        minPolarAngle: 0.08,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 5.4,
      }
    );

    this.buildApparatus();
    this.buildup = 0.05;
    this.syncVisuals(true);
    this.callbacks.onTelemetry(this.telemetry);

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.animate();
  }

  private buildApparatus(): void {
    const anisotropy = this.stage.renderer.capabilities.getMaxAnisotropy();
    const { scene } = this.stage;

    // 1. Anodized dark-slate lab pedestal
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: '#202836',
      roughness: 0.42,
      metalness: 0.55,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.3,
      metalness: 0.72,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.9,
      metalness: 0.05,
    });

    const baseW = 9.4;
    const baseH = 0.36;
    const baseD = 4.1;
    const baseX = 0.35;

    const pedestal = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, baseH, baseD),
      pedestalMat
    );
    pedestal.position.set(baseX, 0.08 + baseH / 2, 0);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const topPlate = new THREE.Mesh(
      new THREE.BoxGeometry(baseW - 0.16, 0.04, baseD - 0.16),
      trimMat
    );
    topPlate.position.set(baseX, 0.08 + baseH + 0.02, 0);
    topPlate.receiveShadow = true;
    scene.add(topPlate);

    // 4 rubber feet
    const footGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.08, 20);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const foot = new THREE.Mesh(footGeo, rubberMat);
        foot.position.set(baseX + sx * (baseW / 2 - 0.45), 0.04, sz * (baseD / 2 - 0.42));
        foot.castShadow = true;
        scene.add(foot);
      }
    }

    // Dedicated front 3D Nameplate (exact 1:1 pixel-to-world aspect ratio, ONLY title)
    const npW = 2.55;
    const npH = 0.32;
    const npTex = createHallNameplateTexture(npW, npH, anisotropy);
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({
        map: npTex,
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    nameplate.position.set(baseX, 0.08 + baseH / 2, baseD / 2 + 0.006);
    scene.add(nameplate);

    // 2. Insulated aluminum support pillars under electrodes
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.32,
      metalness: 0.72,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.55,
      metalness: 0.25,
    });
    const leftX = SLAB_X - SLAB_W / 2 - 0.17;
    const rightX = SLAB_X + SLAB_W / 2 + 0.17;

    this.leftPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 1, 24), pillarMat);
    this.leftPillar.castShadow = true;
    scene.add(this.leftPillar);

    this.rightPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 1, 24), pillarMat);
    this.rightPillar.castShadow = true;
    scene.add(this.rightPillar);

    // Pillar base flanges
    const flangeGeo = new THREE.CylinderGeometry(0.28, 0.31, 0.1, 24);
    for (const px of [leftX, rightX]) {
      const flange = new THREE.Mesh(flangeGeo, collarMat);
      flange.position.set(px, 0.53, SLAB_Z);
      flange.castShadow = true;
      scene.add(flange);
    }

    // 3. Crystal-clear translucent Hall conductor slab
    const slabMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.1,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.slabMesh = new THREE.Mesh(new THREE.BoxGeometry(SLAB_W, 1, SLAB_D), slabMat);
    this.slabMesh.position.set(SLAB_X, SLAB_Y, SLAB_Z);
    scene.add(this.slabMesh);
    this.clickTargets.push(this.slabMesh);

    const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(SLAB_W, 1, SLAB_D));
    this.slabWireframe = new THREE.LineSegments(
      edgeGeo,
      new THREE.LineBasicMaterial({
        color: '#0284c7',
        transparent: true,
        opacity: 0.58,
      })
    );
    this.slabWireframe.position.set(SLAB_X, SLAB_Y, SLAB_Z);
    scene.add(this.slabWireframe);

    // 4. Left & Right Copper Current Electrodes (I flows +X)
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.28,
      metalness: 0.82,
    });
    const electrodeGeo = new THREE.BoxGeometry(0.34, 1, SLAB_D + 0.14);
    this.leftElectrode = new THREE.Mesh(electrodeGeo, copperMat);
    this.leftElectrode.position.set(leftX, SLAB_Y, SLAB_Z);
    this.leftElectrode.castShadow = true;
    scene.add(this.leftElectrode);

    this.rightElectrode = new THREE.Mesh(electrodeGeo, copperMat);
    this.rightElectrode.position.set(rightX, SLAB_Y, SLAB_Z);
    this.rightElectrode.castShadow = true;
    scene.add(this.rightElectrode);

    // Electrode plaques (I+ / I-) with 1:1 aspect ratio
    const eqW = 0.3;
    const eqH = 0.26;
    this.leftPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(eqW, eqH),
      new THREE.MeshStandardMaterial({
        map: createTerminalPlaqueTexture('I+', '#f59e0b', eqW, eqH, anisotropy),
        roughness: 0.35,
      })
    );
    this.leftPlaque.position.set(leftX, SLAB_Y, SLAB_D / 2 + 0.08);
    scene.add(this.leftPlaque);

    this.rightPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(eqW, eqH),
      new THREE.MeshStandardMaterial({
        map: createTerminalPlaqueTexture('I-', '#64748b', eqW, eqH, anisotropy),
        roughness: 0.35,
      })
    );
    this.rightPlaque.position.set(rightX, SLAB_Y, SLAB_D / 2 + 0.08);
    scene.add(this.rightPlaque);

    // Conventional current direction arrow I (+X) above left-side entry
    this.currentArrow = createVectorArrow('#d97706', 0.044);
    this.currentArrow.group.rotation.z = -Math.PI / 2;
    this.currentArrow.group.position.set(SLAB_X - SLAB_W / 2 - 0.1, SLAB_Y + 1.05, SLAB_Z + SLAB_D / 2 + 0.15);
    scene.add(this.currentArrow.group);

    // 5. Vertical Magnetic Field Array (B) & open magnetic pole frames
    const poleFrameMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.35,
      metalness: 0.72,
    });
    const buildOpenFrame = (yPos: number) => {
      const grp = new THREE.Group();
      const fw = SLAB_W + 0.6;
      const fd = SLAB_D + 0.5;
      const bar = 0.07;
      const frontBar = new THREE.Mesh(new THREE.BoxGeometry(fw, bar, bar), poleFrameMat);
      frontBar.position.z = fd / 2;
      const backBar = new THREE.Mesh(new THREE.BoxGeometry(fw, bar, bar), poleFrameMat);
      backBar.position.z = -fd / 2;
      const lBar = new THREE.Mesh(new THREE.BoxGeometry(bar, bar, fd), poleFrameMat);
      lBar.position.x = -fw / 2;
      const rBar = new THREE.Mesh(new THREE.BoxGeometry(bar, bar, fd), poleFrameMat);
      rBar.position.x = fw / 2;
      grp.add(frontBar, backBar, lBar, rBar);
      grp.position.set(SLAB_X, yPos, SLAB_Z);
      return grp;
    };
    scene.add(buildOpenFrame(4.12));
    scene.add(buildOpenFrame(0.88));

    this.bArrowsGroup = new THREE.Group();
    const bMat = new THREE.MeshStandardMaterial({
      color: '#059669',
      emissive: '#059669',
      emissiveIntensity: 0.18,
      roughness: 0.3,
      metalness: 0.2,
      transparent: true,
      opacity: 0.78,
    });
    const bShaftGeo = new THREE.CylinderGeometry(0.026, 0.026, 2.55, 12);
    const bHeadGeo = new THREE.ConeGeometry(0.085, 0.26, 16);

    const bCols = [-1.5, -0.5, 0.5, 1.5];
    const bRows = [-0.55, 0.55];
    for (const bx of bCols) {
      for (const bz of bRows) {
        const arr = new THREE.Group();
        const shaft = new THREE.Mesh(bShaftGeo, bMat);
        const head = new THREE.Mesh(bHeadGeo, bMat);
        head.position.y = 1.4;
        arr.add(shaft, head);
        arr.position.set(SLAB_X + bx, SLAB_Y + 0.06, SLAB_Z + bz);
        this.bArrowsGroup.add(arr);
        this.bArrows.push(arr);
      }
    }
    scene.add(this.bArrowsGroup);

    // 6. Front (M) & Back (N) Surface Charge Accumulation Layers
    this.plusTexture = createChargeSignTexture('+', anisotropy);
    this.minusTexture = createChargeSignTexture('-', anisotropy);

    const glowGeo = new THREE.PlaneGeometry(SLAB_W - 0.08, 1);
    this.frontGlowMesh = new THREE.Mesh(
      glowGeo,
      new THREE.MeshBasicMaterial({
        color: '#e11d48',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.frontGlowMesh.position.set(SLAB_X, SLAB_Y, SLAB_Z + SLAB_D / 2 + 0.008);
    scene.add(this.frontGlowMesh);

    this.backGlowMesh = new THREE.Mesh(
      glowGeo,
      new THREE.MeshBasicMaterial({
        color: '#2563eb',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.backGlowMesh.position.set(SLAB_X, SLAB_Y, SLAB_Z - SLAB_D / 2 - 0.008);
    scene.add(this.backGlowMesh);

    const badgeGeo = new THREE.PlaneGeometry(0.24, 0.24);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 5; col++) {
        const fx = SLAB_X + (col - 2) * 0.82;
        const fMesh = new THREE.Mesh(
          badgeGeo,
          new THREE.MeshBasicMaterial({
            map: this.plusTexture,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        );
        fMesh.userData = { row, col, fx };
        scene.add(fMesh);
        this.frontChargeMeshes.push(fMesh);

        const bMesh = new THREE.Mesh(
          badgeGeo,
          new THREE.MeshBasicMaterial({
            map: this.minusTexture,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        );
        bMesh.userData = { row, col, fx };
        scene.add(bMesh);
        this.backChargeMeshes.push(bMesh);
      }
    }

    // 7. Transverse Hall Electric Field arrows (E_H) across slab width b
    this.eFieldArrowsGroup = new THREE.Group();
    for (const ex of [-1.45, 0, 1.45]) {
      const eArr = createVectorArrow('#7c3aed', 0.024);
      eArr.group.position.set(SLAB_X + ex, SLAB_Y, SLAB_Z);
      this.eFieldArrowsGroup.add(eArr.group);
      this.eFieldArrows.push(eArr);
    }
    scene.add(this.eFieldArrowsGroup);

    // 8. Front (M) & Back (N) Brass Probe Clips + Insulated Wires + Digital Voltmeter
    this.buildProbesAndVoltmeter(anisotropy);

    // 9. Animated 3D Charge Carriers
    this.carrierMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      emissive: '#3b82f6',
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.1,
    });
    const carrierGeo = new THREE.SphereGeometry(0.088, 18, 18);
    for (let i = 0; i < NUM_CARRIERS; i++) {
      const mesh = new THREE.Mesh(carrierGeo, this.carrierMat);
      scene.add(mesh);
      this.clickTargets.push(mesh);
      this.carriers.push({
        mesh,
        u: (i + (i % 3) * 0.17) / NUM_CARRIERS,
        laneY: (((i * 7) % 5) / 4 - 0.5) * 0.68,
        laneZ: (((i * 11) % 7) / 6 - 0.5) * 0.76,
        speedJitter: 0.88 + ((i * 13) % 7) * 0.04,
      });
    }

    // 10. Highlighted Hero Carrier + Force Vectors (F洛, F电, v)
    this.heroGroup = new THREE.Group();
    this.heroGroup.position.set(SLAB_X, SLAB_Y, SLAB_Z);
    scene.add(this.heroGroup);

    this.heroSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 24, 24),
      this.carrierMat
    );
    this.heroGroup.add(this.heroSphere);
    this.clickTargets.push(this.heroSphere);

    this.heroHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.022, 12, 36),
      new THREE.MeshBasicMaterial({
        color: '#0f172a',
        transparent: true,
        opacity: 0.45,
      })
    );
    this.heroHalo.rotation.x = Math.PI / 2;
    this.heroGroup.add(this.heroHalo);

    this.velocityArrow = createVectorArrow('#f59e0b', 0.036);
    this.lorentzArrow = createVectorArrow('#059669', 0.044);
    this.electricArrow = createVectorArrow('#e11d48', 0.044);
    this.heroGroup.add(
      this.velocityArrow.group,
      this.lorentzArrow.group,
      this.electricArrow.group
    );
  }

  private buildProbesAndVoltmeter(anisotropy: number): void {
    const { scene } = this.stage;
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.25,
      metalness: 0.88,
    });
    const redInsulatorMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      roughness: 0.4,
      metalness: 0.1,
    });
    const blueInsulatorMat = new THREE.MeshStandardMaterial({
      color: '#1e3a8a',
      roughness: 0.4,
      metalness: 0.1,
    });

    // Front probe pin M (+Z)
    const frontPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.34, 16),
      brassMat
    );
    frontPin.rotation.x = Math.PI / 2;
    frontPin.position.set(SLAB_X, SLAB_Y, SLAB_Z + SLAB_D / 2 + 0.16);
    scene.add(frontPin);

    const frontCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.22, 16),
      redInsulatorMat
    );
    frontCap.rotation.x = Math.PI / 2;
    frontCap.position.set(SLAB_X, SLAB_Y, SLAB_Z + SLAB_D / 2 + 0.36);
    scene.add(frontCap);

    // Back probe pin N (-Z)
    const backPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.34, 16),
      brassMat
    );
    backPin.rotation.x = Math.PI / 2;
    backPin.position.set(SLAB_X, SLAB_Y, SLAB_Z - SLAB_D / 2 - 0.16);
    scene.add(backPin);

    const backCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.22, 16),
      blueInsulatorMat
    );
    backCap.rotation.x = Math.PI / 2;
    backCap.position.set(SLAB_X, SLAB_Y, SLAB_Z - SLAB_D / 2 - 0.36);
    scene.add(backCap);

    // Benchtop Digital Hall Voltmeter on right side of pedestal
    const meterGroup = new THREE.Group();
    meterGroup.position.set(3.45, 0.48, -0.05);
    meterGroup.rotation.y = -0.24;
    scene.add(meterGroup);

    const bodyW = 2.45;
    const bodyH = 1.9;
    const bodyD = 1.25;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.38,
      metalness: 0.12,
    });
    const bezelMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.35,
      metalness: 0.3,
    });

    const meterBody = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW, bodyH, bodyD),
      bodyMat
    );
    meterBody.position.y = bodyH / 2;
    meterBody.castShadow = true;
    meterBody.receiveShadow = true;
    meterGroup.add(meterBody);

    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW - 0.2, bodyH - 0.46, 0.06),
      bezelMat
    );
    bezel.position.set(0, bodyH / 2 + 0.12, bodyD / 2 + 0.01);
    meterGroup.add(bezel);

    // Live 2K LCD screen with exact 1:1 aspect ratio
    const screenW = 2.04;
    const screenH = 1.24;
    this.voltmeterDisplay = createVoltmeterDisplay(screenW, screenH, anisotropy);
    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(screenW, screenH),
      new THREE.MeshBasicMaterial({ map: this.voltmeterDisplay.texture })
    );
    screenMesh.position.set(0, bodyH / 2 + 0.12, bodyD / 2 + 0.045);
    meterGroup.add(screenMesh);

    // Two binding posts at bottom-front of voltmeter (+ M red, COM N blue-slate)
    const postGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.14, 16);
    const postPlus = new THREE.Mesh(postGeo, redInsulatorMat);
    postPlus.rotation.x = Math.PI / 2;
    postPlus.position.set(-0.52, 0.22, bodyD / 2 + 0.07);
    meterGroup.add(postPlus);

    const postCom = new THREE.Mesh(postGeo, blueInsulatorMat);
    postCom.rotation.x = Math.PI / 2;
    postCom.position.set(0.52, 0.22, bodyD / 2 + 0.07);
    meterGroup.add(postCom);

    // Compute world positions of the two binding posts for curved probe wires
    meterGroup.updateMatrixWorld(true);
    const plusWorld = new THREE.Vector3(-0.52, 0.22, bodyD / 2 + 0.12).applyMatrix4(
      meterGroup.matrixWorld
    );
    const comWorld = new THREE.Vector3(0.52, 0.22, bodyD / 2 + 0.12).applyMatrix4(
      meterGroup.matrixWorld
    );

    const frontWireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(SLAB_X, SLAB_Y, SLAB_Z + SLAB_D / 2 + 0.45),
      new THREE.Vector3(SLAB_X + 0.55, 1.35, SLAB_Z + SLAB_D / 2 + 0.72),
      new THREE.Vector3(1.45, 0.64, 1.48),
      plusWorld,
    ]);
    const frontWire = new THREE.Mesh(
      new THREE.TubeGeometry(frontWireCurve, 36, 0.032, 10, false),
      redInsulatorMat
    );
    frontWire.castShadow = true;
    scene.add(frontWire);

    const backWireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(SLAB_X, SLAB_Y, SLAB_Z - SLAB_D / 2 - 0.45),
      new THREE.Vector3(SLAB_X + 0.8, 1.25, SLAB_Z - SLAB_D / 2 - 0.75),
      new THREE.Vector3(2.15, 0.62, -1.35),
      new THREE.Vector3(3.85, 0.62, 0.25),
      comWorld,
    ]);
    const backWire = new THREE.Mesh(
      new THREE.TubeGeometry(backWireCurve, 44, 0.032, 10, false),
      blueInsulatorMat
    );
    backWire.castShadow = true;
    scene.add(backWire);
  }

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownOnCanvas = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hits = this.raycaster.intersectObjects(this.clickTargets, false);
    this.stage.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) return;

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hits = this.raycaster.intersectObjects(this.clickTargets, false);
    if (hits.length > 0) {
      this.pulseTimer = 0.55;
      this.callbacks.onToggleForces();
    }
  };

  public updateConfig(next: HallEffectConfig): void {
    const polarityFlipped =
      next.carrierType !== this.config.carrierType ||
      next.magneticDir !== this.config.magneticDir;
    this.config = { ...next };
    this.telemetry = solveHallEffect(this.config);

    if (polarityFlipped) {
      this.buildup = 0.04;
    }

    this.syncVisuals(true);
    this.callbacks.onTelemetry(this.telemetry);
  }

  public replayBuildup(): void {
    this.buildup = 0.02;
    this.lastVoltmeterKey = '';
  }

  public setCameraPreset(presetId: HallCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private syncVisuals(forceDisplay = false): void {
    const slabH = computeSlabHeightWorld(this.config.thicknessMm);

    // Update slab & electrode vertical thickness
    this.slabMesh.scale.set(1, slabH, 1);
    this.slabWireframe.scale.set(1, slabH, 1);
    this.leftElectrode.scale.set(1, slabH + 0.16, 1);
    this.rightElectrode.scale.set(1, slabH + 0.16, 1);

    // Update pillar heights to connect flush from topPlate (y = 0.48) to electrode bottom
    const electrodeBottom = SLAB_Y - (slabH + 0.16) / 2;
    const pillarH = Math.max(0.2, electrodeBottom - 0.48);
    const leftX = SLAB_X - SLAB_W / 2 - 0.17;
    const rightX = SLAB_X + SLAB_W / 2 + 0.17;
    this.leftPillar.scale.set(1, pillarH, 1);
    this.leftPillar.position.set(leftX, 0.48 + pillarH / 2, SLAB_Z);
    this.rightPillar.scale.set(1, pillarH, 1);
    this.rightPillar.position.set(rightX, 0.48 + pillarH / 2, SLAB_Z);

    this.leftPlaque.position.y = SLAB_Y;
    this.rightPlaque.position.y = SLAB_Y;

    // Update carrier color (electron = cobalt blue, positive ion = crimson rose)
    const isElectron = this.config.carrierType === 'electron';
    this.carrierMat.color.set(isElectron ? '#2563eb' : '#e11d48');
    this.carrierMat.emissive.set(isElectron ? '#3b82f6' : '#f43f5e');

    // Update conventional current I arrow
    const iLen = this.config.currentA > 0.05 ? 0.55 + (this.config.currentA / 5.0) * 0.95 : 0;
    this.currentArrow.setLength(iLen);
    this.currentArrow.group.position.y = SLAB_Y + slabH / 2 + 0.36;

    // Update magnetic field arrows (down = -Y => rotation.z = PI; up = +Y => rotation.z = 0)
    const bVisible = this.config.magneticFieldT > 0.01;
    this.bArrowsGroup.visible = bVisible;
    const bScale = 0.72 + (this.config.magneticFieldT / 1.0) * 0.34;
    for (const arr of this.bArrows) {
      arr.rotation.z = this.config.magneticDir === 'down' ? Math.PI : 0;
      arr.scale.set(1, bScale, 1);
    }

    // Update surface charge textures & glow colors
    this.frontGlowMesh.scale.set(1, slabH - 0.04, 1);
    this.backGlowMesh.scale.set(1, slabH - 0.04, 1);

    const hasCharge = this.telemetry.frontSign !== '0';
    const frontIsPos = this.telemetry.frontSign === '+';
    const frontMat = this.frontGlowMesh.material as THREE.MeshBasicMaterial;
    const backMat = this.backGlowMesh.material as THREE.MeshBasicMaterial;
    frontMat.color.set(frontIsPos ? '#e11d48' : '#2563eb');
    backMat.color.set(frontIsPos ? '#2563eb' : '#e11d48');

    const chargeOpacity = hasCharge
      ? this.buildup * Math.min(0.95, 0.25 + (this.telemetry.absUHallMv / 28) * 0.7)
      : 0;
    frontMat.opacity = chargeOpacity * 0.24;
    backMat.opacity = chargeOpacity * 0.24;

    const rowSpan = Math.min(0.24, slabH * 0.28);
    for (let i = 0; i < this.frontChargeMeshes.length; i++) {
      const fm = this.frontChargeMeshes[i];
      const bm = this.backChargeMeshes[i];
      const { row, fx } = fm.userData as { row: number; fx: number };
      const yOffset = (row === 0 ? -1 : 1) * rowSpan;

      fm.position.set(fx, SLAB_Y + yOffset, SLAB_Z + SLAB_D / 2 + 0.018);
      bm.position.set(fx, SLAB_Y + yOffset, SLAB_Z - SLAB_D / 2 - 0.018);

      const fMat = fm.material as THREE.MeshBasicMaterial;
      const bMat = bm.material as THREE.MeshBasicMaterial;
      fMat.map = frontIsPos ? this.plusTexture : this.minusTexture;
      bMat.map = frontIsPos ? this.minusTexture : this.plusTexture;
      fMat.opacity = chargeOpacity;
      bMat.opacity = chargeOpacity;
      fm.visible = chargeOpacity > 0.02;
      bm.visible = chargeOpacity > 0.02;
    }

    // Update transverse Hall electric field arrows E_H (point from + face to - face)
    const eLen = hasCharge
      ? this.buildup * Math.min(1.42, 0.45 + (this.telemetry.hallFieldVm / 3.0) * 0.95)
      : 0;
    // If front (+Z) is '+', E_H points toward -Z (rotation.x = -PI/2). If back (-Z) is '+', E_H points +Z (rotation.x = +PI/2).
    const eRotX = frontIsPos ? -Math.PI / 2 : Math.PI / 2;
    const eStartZ = frontIsPos ? SLAB_Z + eLen / 2 : SLAB_Z - eLen / 2;
    for (const eArr of this.eFieldArrows) {
      eArr.setLength(eLen);
      eArr.group.rotation.set(eRotX, 0, 0);
      eArr.group.position.z = eStartZ;
    }

    // Update hero carrier force vectors
    const showHeroVectors = this.config.showForces && this.config.currentA > 0.05;
    this.heroHalo.visible = this.config.showForces;

    const vLen = showHeroVectors ? 0.52 + Math.min(0.65, this.telemetry.driftSpeedMs * 0.14) : 0;
    this.velocityArrow.setLength(vLen);
    this.velocityArrow.group.rotation.set(
      0,
      0,
      this.telemetry.driftDirX > 0 ? -Math.PI / 2 : Math.PI / 2
    );

    const hasForce = showHeroVectors && this.config.magneticFieldT > 0.01;
    const fLen = hasForce
      ? 0.55 + Math.min(0.85, this.telemetry.lorentzForce1e19N * 0.22)
      : 0;

    // Lorentz force F_B along lorentzDirZ (+Z => rotX = +PI/2, -Z => rotX = -PI/2)
    this.lorentzArrow.setLength(fLen);
    this.lorentzArrow.group.rotation.set(
      this.telemetry.lorentzDirZ > 0 ? Math.PI / 2 : -Math.PI / 2,
      0,
      0
    );

    // Balancing electric force F_E grows with buildup until |F_E| === |F_B|
    this.electricArrow.setLength(fLen * this.buildup);
    this.electricArrow.group.rotation.set(
      this.telemetry.electricDirZ > 0 ? Math.PI / 2 : -Math.PI / 2,
      0,
      0
    );

    // Update digital voltmeter texture when value changes
    const displayKey = `${this.telemetry.uHallMv.toFixed(2)}_${this.config.carrierType}_${this.buildup.toFixed(2)}`;
    if (forceDisplay || displayKey !== this.lastVoltmeterKey) {
      this.lastVoltmeterKey = displayKey;
      this.voltmeterDisplay.update(this.telemetry, this.config, this.buildup);
    }
  }

  private updateCarriers(dt: number): void {
    const slabH = computeSlabHeightWorld(this.config.thicknessMm);
    const driftSpeedVisual =
      this.config.currentA > 0.02
        ? 0.16 + Math.min(0.68, this.telemetry.driftSpeedMs * 0.11)
        : 0;
    const dirX = this.telemetry.driftDirX;
    const lorZ = this.telemetry.lorentzDirZ;
    const hasB = this.config.magneticFieldT > 0.01 && this.config.currentA > 0.02;

    // During transient buildup (buildup < 1), carriers visibly curve toward lorZ;
    // once steady-state balance (qE_H = qvB) is reached, they glide straight!
    const curveStrength = hasB
      ? (1 - this.buildup * 0.92) * Math.min(1, this.config.magneticFieldT * 1.45) * 0.72
      : 0;

    const halfW = SLAB_W / 2 - 0.18;
    const halfD = SLAB_D / 2 - 0.16;

    for (const c of this.carriers) {
      if (driftSpeedVisual > 0) {
        c.u = (c.u + dt * driftSpeedVisual * c.speedJitter) % 1;
      }
      const xLocal = dirX > 0 ? -halfW + c.u * (halfW * 2) : halfW - c.u * (halfW * 2);
      const yLocal = c.laneY * (slabH - 0.16);
      const zCurve = lorZ * curveStrength * Math.pow(c.u, 1.55);
      const zLocal = Math.max(-halfD, Math.min(halfD, c.laneZ * (SLAB_D - 0.24) + zCurve));

      c.mesh.position.set(SLAB_X + xLocal, SLAB_Y + yLocal, SLAB_Z + zLocal);
    }

    // Hero carrier subtle breathing & click-pulse feedback
    if (this.pulseTimer > 0) {
      this.pulseTimer = Math.max(0, this.pulseTimer - dt);
    }
    const pulseScale = 1 + Math.sin(this.pulseTimer * Math.PI * 3.5) * 0.22 * (this.pulseTimer / 0.55);
    this.heroSphere.scale.setScalar(pulseScale);
    const haloScale = 1 + Math.sin(this.animTime * 3.2) * 0.07;
    this.heroHalo.scale.setScalar(haloScale);
  }

  private emitProjectedLabels(): void {
    const { camera } = this.stage;
    const slabH = computeSlabHeightWorld(this.config.thicknessMm);
    const showForces =
      this.config.showForces &&
      this.config.currentA > 0.05 &&
      this.config.magneticFieldT > 0.01;

    const iPos = new THREE.Vector3(
      SLAB_X - SLAB_W / 2 + 0.5,
      SLAB_Y + slabH / 2 + 0.62,
      SLAB_Z + SLAB_D / 2 + 0.15
    );
    const bPos = new THREE.Vector3(
      SLAB_X + 1.5,
      this.config.magneticDir === 'down' ? 4.35 : 4.42,
      SLAB_Z - 0.55
    );
    const frontPos = new THREE.Vector3(
      SLAB_X,
      SLAB_Y - slabH / 2 - 0.26,
      SLAB_Z + SLAB_D / 2 + 0.42
    );
    const backPos = new THREE.Vector3(
      SLAB_X,
      SLAB_Y + slabH / 2 + 0.26,
      SLAB_Z - SLAB_D / 2 - 0.42
    );

    const fLen = 0.55 + Math.min(0.85, this.telemetry.lorentzForce1e19N * 0.22);
    const vLen = 0.52 + Math.min(0.65, this.telemetry.driftSpeedMs * 0.14);

    const lorPos = new THREE.Vector3(
      SLAB_X,
      SLAB_Y + 0.2,
      SLAB_Z + this.telemetry.lorentzDirZ * (fLen + 0.22)
    );
    const elecPos = new THREE.Vector3(
      SLAB_X,
      SLAB_Y + 0.2,
      SLAB_Z + this.telemetry.electricDirZ * (fLen * this.buildup + 0.22)
    );
    const velPos = new THREE.Vector3(
      SLAB_X + this.telemetry.driftDirX * (vLen + 0.22),
      SLAB_Y + 0.2,
      SLAB_Z
    );

    const hidden: ProjectedPoint = { x: 0, y: 0, visible: false };

    this.callbacks.onLabels({
      currentLabel:
        this.config.currentA > 0.05
          ? projectWorldToScreen(iPos, camera, this.container)
          : hidden,
      magneticLabel:
        this.config.magneticFieldT > 0.01
          ? projectWorldToScreen(bPos, camera, this.container)
          : hidden,
      frontFaceLabel: projectWorldToScreen(frontPos, camera, this.container),
      backFaceLabel: projectWorldToScreen(backPos, camera, this.container),
      lorentzLabel: showForces
        ? projectWorldToScreen(lorPos, camera, this.container)
        : hidden,
      electricLabel:
        showForces && this.buildup > 0.18
          ? projectWorldToScreen(elecPos, camera, this.container)
          : hidden,
      velocityLabel:
        this.config.showForces && this.config.currentA > 0.05
          ? projectWorldToScreen(velPos, camera, this.container)
          : hidden,
    });
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.animTime += dt;

    // Smooth transient buildup (0 -> 1 over ~1.4s)
    if (this.buildup < 1) {
      this.buildup = Math.min(1, this.buildup + dt * 0.72);
      this.syncVisuals(false);
    }

    this.updateCarriers(dt);
    this.cameraRig.update(dt);
    this.emitProjectedLabels();
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
