import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { evaluateCapacitorState } from './physics';
import {
  createCapacitorNameplateTexture,
  createElectrometerDialTexture,
  createPowerBoxTexture,
} from './textures';
import {
  CAPACITOR_CAMERA_PRESETS,
  CapacitorDynamicsConfig,
  CapacitorDynamicsLabels,
  CapacitorDynamicsTelemetry,
  CapacitorPresetId,
} from './types';

export interface CapacitorDynamicsCallbacks {
  onTelemetry: (t: CapacitorDynamicsTelemetry) => void;
  onLabels: (labels: CapacitorDynamicsLabels) => void;
  onConfigChange: (patch: Partial<CapacitorDynamicsConfig>) => void;
}

const PLATE_W = 2.2;
const PLATE_D = 1.5;
const PLATE_THICK = 0.09;
const BOTTOM_PLATE_Y = 1.1;
const CM_TO_WORLD = 0.62; // 2.0 cm -> 1.24 world units
const EM_X = 4.25;
const EM_Y = 1.95;

export class CapacitorDynamicsScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: CapacitorDynamicsCallbacks;

  private config: CapacitorDynamicsConfig;
  private telemetry: CapacitorDynamicsTelemetry;
  private rafId = 0;
  private lastTs = 0;

  // Interactive 3D assemblies
  private topPlateGroup = new THREE.Group();
  private topPlateHit!: THREE.Mesh;
  private topHandleRing!: THREE.Mesh;

  private dielectricGroup = new THREE.Group();
  private dielectricHit!: THREE.Mesh;
  private dielectricRing!: THREE.Mesh;

  private switchBladeGroup = new THREE.Group();
  private switchHit!: THREE.Mesh;

  private electrometerNeedle!: THREE.Group;
  private needleAngleCurrent = 0;

  // Oil droplet dynamics
  private dropletMesh!: THREE.Mesh;
  private dropletY = BOTTOM_PLATE_Y + 0.62;
  private dropletVy = 0;
  private feArrowGroup = new THREE.Group();
  private feShaft!: THREE.Mesh;
  private feHead!: THREE.Mesh;
  private mgArrowGroup = new THREE.Group();

  // Dynamic field lines & flexible top wire
  private fieldLinesGroup = new THREE.Group();
  private topLeadWire!: THREE.Mesh;

  // Pointer & drag state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private dragMode: 'none' | 'plate' | 'dielectric' = 'none';
  private pointerDownInCanvas = false;
  private pointerDownPos = { x: 0, y: 0 };
  private hoverTarget: 'none' | 'plate' | 'dielectric' | 'switch' = 'none';

  // Projected label anchors
  private topPlateAnchor = new THREE.Vector3();
  private dielectricAnchor = new THREE.Vector3();
  private switchAnchor = new THREE.Vector3();
  private dropletAnchor = new THREE.Vector3();
  private electrometerAnchor = new THREE.Vector3();

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: CapacitorDynamicsConfig,
    callbacks: CapacitorDynamicsCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.telemetry = evaluateCapacitorState(this.config);

    this.stage = createStudioStage(container, {
      fov: 32,
      shadowExtent: 9,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      CAPACITOR_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.6,
        maxDistance: 22,
        minHorizontalHalfSpan: 4.8,
      }
    );

    this.buildApparatus();
    this.syncGeometryToState();
    this.bindPointerEvents();

    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.lastTs = performance.now();
    this.animate(this.lastTs);
  }

  private buildApparatus(): void {
    const { scene, renderer } = this.stage;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const baseMat = new THREE.MeshStandardMaterial({
      color: '#eae7df',
      roughness: 0.48,
      metalness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#2b323d',
      roughness: 0.4,
      metalness: 0.45,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#d8e0ea',
      roughness: 0.22,
      metalness: 0.85,
    });
    const plateMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.26,
      metalness: 0.82,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#d4844e',
      roughness: 0.3,
      metalness: 0.78,
    });

    // 1. Bench plinth & nameplate (widened cleanly so dielectric slab never overlaps electrometer)
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.24, 2.8), baseMat);
    plinth.position.set(0.45, 0.18, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(10.95, 0.08, 2.92), trimMat);
    trim.position.set(0.45, 0.06, 0);
    scene.add(trim);

    const npW = 2.5;
    const npH = 0.22;
    const npTex = createCapacitorNameplateTexture(npW, npH, maxAniso);
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(npW, npH),
      new THREE.MeshStandardMaterial({ map: npTex, roughness: 0.35, metalness: 0.3 })
    );
    nameplate.position.set(0.45, 0.18, 1.406);
    scene.add(nameplate);

    // 2. Left DC Power Supply (100 V)
    const pwrW = 1.25;
    const pwrH = 0.92;
    const pwrD = 0.95;
    const pwrBox = new THREE.Mesh(
      new THREE.BoxGeometry(pwrW, pwrH, pwrD),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.35 })
    );
    pwrBox.position.set(-3.45, 0.3 + pwrH / 2, 0);
    pwrBox.castShadow = true;
    scene.add(pwrBox);

    const pwrFront = new THREE.Mesh(
      new THREE.PlaneGeometry(pwrW * 0.9, pwrH * 0.85),
      new THREE.MeshStandardMaterial({
        map: createPowerBoxTexture(pwrW * 0.9, pwrH * 0.85, maxAniso),
        roughness: 0.35,
      })
    );
    pwrFront.position.set(-3.45, 0.3 + pwrH / 2, pwrD / 2 + 0.005);
    scene.add(pwrFront);

    // 3. Clickable Knife Switch between Power Supply and Top Plate
    const swBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.56), trimMat);
    swBase.position.set(-2.15, 0.37, 0.55);
    swBase.castShadow = true;
    scene.add(swBase);

    const postGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.22, 16);
    const postL = new THREE.Mesh(postGeo, copperMat);
    postL.position.set(-2.45, 0.52, 0.55);
    const postR = new THREE.Mesh(postGeo, copperMat);
    postR.position.set(-1.85, 0.52, 0.55);
    scene.add(postL, postR);

    this.switchBladeGroup.position.set(-2.45, 0.58, 0.55);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.045, 0.07), copperMat);
    blade.position.x = 0.32;
    const swKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.18, 16),
      new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.32 })
    );
    swKnob.rotation.z = Math.PI / 2;
    swKnob.position.x = 0.7;
    this.switchBladeGroup.add(blade, swKnob);
    scene.add(this.switchBladeGroup);

    this.switchHit = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.75, 0.85),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.switchHit.position.set(-2.15, 0.65, 0.55);
    scene.add(this.switchHit);

    // 4. Bottom Fixed Capacitor Plate (grounded)
    const botStand = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.76, 20), trimMat);
    botStand.position.set(0, 0.68, 0);
    botStand.castShadow = true;
    scene.add(botStand);

    const botPlate = new THREE.Mesh(
      new THREE.BoxGeometry(PLATE_W, PLATE_THICK, PLATE_D),
      plateMat
    );
    botPlate.position.set(0, BOTTOM_PLATE_Y, 0);
    botPlate.castShadow = true;
    botPlate.receiveShadow = true;
    scene.add(botPlate);

    // 5. Top Movable Capacitor Plate (direct 3D vertical + horizontal drag)
    const topPlate = new THREE.Mesh(
      new THREE.BoxGeometry(PLATE_W, PLATE_THICK, PLATE_D),
      plateMat
    );
    topPlate.castShadow = true;
    topPlate.receiveShadow = true;
    this.topPlateGroup.add(topPlate);

    const handleStem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 16), chromeMat);
    handleStem.position.set(0, 0.21, 0);
    const handleKnob = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 24, 18),
      new THREE.MeshStandardMaterial({
        color: '#e11d48',
        roughness: 0.24,
        metalness: 0.25,
        emissive: '#9f1239',
        emissiveIntensity: 0.18,
      })
    );
    handleKnob.position.set(0, 0.42, 0);
    handleKnob.castShadow = true;
    this.topHandleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.21, 0.018, 12, 32),
      new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.4 })
    );
    this.topHandleRing.position.set(0, 0.42, 0);
    this.topPlateGroup.add(handleStem, handleKnob, this.topHandleRing);

    this.topPlateHit = new THREE.Mesh(
      new THREE.BoxGeometry(PLATE_W + 0.2, 0.72, PLATE_D + 0.2),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.topPlateHit.position.set(0, 0.22, 0);
    this.topPlateGroup.add(this.topPlateHit);
    scene.add(this.topPlateGroup);

    // 6. Transparent Glass Dielectric Slab (direct 3D horizontal slide)
    const slabMesh = new THREE.Mesh(
      new THREE.BoxGeometry(PLATE_W * 0.94, 0.42, PLATE_D * 0.88),
      new THREE.MeshPhysicalMaterial({
        color: '#60a5fa',
        roughness: 0.12,
        metalness: 0.05,
        transmission: 0.55,
        transparent: true,
        opacity: 0.62,
      })
    );
    slabMesh.castShadow = false;
    this.dielectricGroup.add(slabMesh);

    const slabGrip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.46, 16),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.3, metalness: 0.4 })
    );
    slabGrip.position.set(PLATE_W * 0.47 + 0.14, 0, 0);
    this.dielectricGroup.add(slabGrip);

    this.dielectricRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.016, 12, 28),
      new THREE.MeshBasicMaterial({ color: '#0284c7', transparent: true, opacity: 0.45 })
    );
    this.dielectricRing.rotation.y = Math.PI / 2;
    this.dielectricRing.position.set(PLATE_W * 0.47 + 0.14, 0, 0);
    this.dielectricGroup.add(this.dielectricRing);

    this.dielectricHit = new THREE.Mesh(
      new THREE.BoxGeometry(PLATE_W + 0.5, 0.68, PLATE_D),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.dielectricGroup.add(this.dielectricHit);
    scene.add(this.dielectricGroup);

    // 7. Precision 2K Electrometer on Right (with brass top binding post for seamless wire connection)
    const emX = EM_X;
    const emY = EM_Y;
    const emStand = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 1.0, 20), trimMat);
    emStand.position.set(emX, 0.8, 0);
    scene.add(emStand);

    const emCase = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.24, 48), trimMat);
    emCase.rotation.x = Math.PI / 2;
    emCase.position.set(emX, emY, 0);
    emCase.castShadow = true;
    scene.add(emCase);

    const emTopPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.16, 16), copperMat);
    emTopPost.position.set(emX, emY + 0.9, 0);
    scene.add(emTopPost);

    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.79, 48),
      new THREE.MeshStandardMaterial({
        map: createElectrometerDialTexture(maxAniso),
        roughness: 0.35,
      })
    );
    dialFace.position.set(emX, emY, 0.125);
    scene.add(dialFace);

    this.electrometerNeedle = new THREE.Group();
    this.electrometerNeedle.position.set(emX, emY, 0.145);
    const needleBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.64, 0.015),
      new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.3 })
    );
    needleBar.position.y = 0.24;
    const needleHub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 20), chromeMat);
    needleHub.rotation.x = Math.PI / 2;
    this.electrometerNeedle.add(needleBar, needleHub);
    scene.add(this.electrometerNeedle);

    // 8. Levitating Charged Oil Droplet + qE / mg Force Arrows
    this.dropletMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 28, 22),
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        roughness: 0.2,
        metalness: 0.35,
        emissive: '#d97706',
        emissiveIntensity: 0.28,
      })
    );
    this.dropletMesh.castShadow = true;
    scene.add(this.dropletMesh);

    const feMat = new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.3 });
    this.feShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 12), feMat);
    this.feHead = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.14, 14), feMat);
    this.feArrowGroup.add(this.feShaft, this.feHead);
    scene.add(this.feArrowGroup);

    const mgMat = new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.3 });
    const mgShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 12), mgMat);
    mgShaft.position.y = -0.18;
    const mgHead = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.14, 14), mgMat);
    mgHead.rotation.z = Math.PI;
    mgHead.position.y = -0.43;
    this.mgArrowGroup.add(mgShaft, mgHead);
    scene.add(this.mgArrowGroup);

    // 9. Clean orthogonal zero-crossing connecting wires
    const wireMatRed = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 });
    const wireMatDark = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 });

    const makeWire = (pts: THREE.Vector3[], mat: THREE.Material) => {
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.12);
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.022, 8, false), mat);
      scene.add(mesh);
      return mesh;
    };

    // Power(+) -> Switch left post
    makeWire(
      [
        new THREE.Vector3(-2.82, 0.85, 0.25),
        new THREE.Vector3(-2.62, 0.85, 0.55),
        new THREE.Vector3(-2.45, 0.56, 0.55),
      ],
      wireMatRed
    );

    // Power(-) -> Bottom plate ground -> Electrometer case ground (clean rear floor channel, zero crossing)
    makeWire(
      [
        new THREE.Vector3(-3.45, 0.4, -0.48),
        new THREE.Vector3(-3.45, 0.34, -0.95),
        new THREE.Vector3(0, 0.34, -0.95),
        new THREE.Vector3(0, 0.45, -0.12),
      ],
      wireMatDark
    );
    makeWire(
      [
        new THREE.Vector3(0, 0.34, -0.95),
        new THREE.Vector3(EM_X, 0.34, -0.95),
        new THREE.Vector3(EM_X, 0.45, -0.1),
      ],
      wireMatDark
    );

    // Dynamic top lead wire (Switch right post -> Top Plate -> Electrometer top terminal)
    this.topLeadWire = new THREE.Mesh(new THREE.BufferGeometry(), wireMatRed);
    scene.add(this.topLeadWire);

    scene.add(this.fieldLinesGroup);
  }

  private rebuildFieldLines(topY: number, offsetX: number): void {
    while (this.fieldLinesGroup.children.length > 0) {
      const ch = this.fieldLinesGroup.children[0];
      this.fieldLinesGroup.remove(ch);
      if ((ch as THREE.Mesh).geometry) (ch as THREE.Mesh).geometry.dispose();
      const m = (ch as THREE.Mesh).material;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else if (m) m.dispose();
    }

    if (!this.config.showFieldAndForces) return;

    const overlapMinX = Math.max(-PLATE_W / 2, offsetX - PLATE_W / 2) + 0.18;
    const overlapMaxX = Math.min(PLATE_W / 2, offsetX + PLATE_W / 2) - 0.18;
    const overlapW = Math.max(0.2, overlapMaxX - overlapMinX);

    // Number of visible field lines scales directly with field intensity E / E0!
    const ratio = this.telemetry.dropletForceRatio;
    const countX = Math.max(3, Math.min(11, Math.round(5 * ratio * (overlapW / PLATE_W))));
    const gapH = Math.max(0.2, topY - BOTTOM_PLATE_Y - PLATE_THICK);
    const midY = (topY + BOTTOM_PLATE_Y) / 2;

    const lineMat = new THREE.MeshBasicMaterial({
      color: '#2563eb',
      transparent: true,
      opacity: Math.min(0.72, Math.max(0.2, 0.36 * ratio)),
    });

    const shaftGeo = new THREE.CylinderGeometry(0.009, 0.009, gapH * 0.86, 8);
    const headGeo = new THREE.ConeGeometry(0.032, 0.09, 10);

    for (let i = 0; i < countX; i++) {
      const frac = countX === 1 ? 0.5 : i / (countX - 1);
      const x = overlapMinX + frac * overlapW;
      for (const z of [-0.36, 0.36]) {
        const shaft = new THREE.Mesh(shaftGeo.clone(), lineMat.clone());
        shaft.position.set(x, midY, z);
        const head = new THREE.Mesh(headGeo.clone(), lineMat.clone());
        head.rotation.z = Math.PI; // E points downward (+ top to - bottom)
        head.position.set(x, BOTTOM_PLATE_Y + 0.16, z);
        this.fieldLinesGroup.add(shaft, head);
      }
    }
    shaftGeo.dispose();
    headGeo.dispose();
    lineMat.dispose();
  }

  private syncGeometryToState(): void {
    this.telemetry = evaluateCapacitorState(this.config);

    const gapWorld = this.config.spacingCm * CM_TO_WORLD;
    const topY = BOTTOM_PLATE_Y + gapWorld;
    // Offset top plate leftward/rightward when overlapRatio < 1
    const offsetX = (1 - this.config.overlapRatio) * PLATE_W;

    this.topPlateGroup.position.set(offsetX, topY, 0);

    // Position dielectric slab between plates (slides in from right, clears electrometer at EM_X = 4.25)
    const midY = (BOTTOM_PLATE_Y + topY) / 2;
    const slabX = (1 - this.config.dielectricInsertion) * (PLATE_W * 0.98) + offsetX * 0.35;
    this.dielectricGroup.position.set(slabX, midY, 0);

    // Knife switch blade angle
    this.switchBladeGroup.rotation.z =
      this.config.circuitMode === 'U_const' ? 0 : Math.PI * 0.32;

    // Update top flexible copper lead wire (Switch -> Top Plate -> Electrometer top brass binding post)
    const leadPts = [
      new THREE.Vector3(-1.85, 0.58, 0.55),
      new THREE.Vector3(-1.62, topY + 0.04, 0.55),
      new THREE.Vector3(offsetX - PLATE_W * 0.36, topY + 0.04, 0.35),
      new THREE.Vector3(offsetX + PLATE_W * 0.36, topY + 0.04, 0.15),
      new THREE.Vector3(EM_X - 0.85, Math.max(topY + 0.15, EM_Y + 0.98), 0.04),
      new THREE.Vector3(EM_X, EM_Y + 0.92, 0),
    ];
    this.topLeadWire.geometry.dispose();
    const leadCurve = new THREE.CatmullRomCurve3(leadPts, false, 'catmullrom', 0.2);
    this.topLeadWire.geometry = new THREE.TubeGeometry(leadCurve, 48, 0.022, 8, false);

    // Rebuild electric field lines
    this.rebuildFieldLines(topY, offsetX);

    // Update anchors
    this.topPlateAnchor.set(offsetX, topY + 0.72, 0);
    this.dielectricAnchor.set(slabX, midY + 0.48, 0.2);
    this.switchAnchor.set(-2.15, 1.02, 0.55);
    this.electrometerAnchor.set(EM_X, EM_Y + 1.24, 0);
  }

  private updateDropletAndNeedle(dt: number): void {
    const gapWorld = this.config.spacingCm * CM_TO_WORLD;
    const topY = BOTTOM_PLATE_Y + gapWorld;
    const minY = BOTTOM_PLATE_Y + 0.22;
    const maxY = topY - 0.22;

    // Vertical dynamics of charged oil droplet: a ∝ (qE/mg - 1)
    const netAccel = (this.telemetry.dropletForceRatio - 1) * 2.6;
    if (Math.abs(netAccel) < 0.06) {
      // Gently damp back to equilibrium hover
      this.dropletVy *= Math.exp(-5.0 * dt);
    } else {
      this.dropletVy += netAccel * dt;
      this.dropletVy *= Math.exp(-1.2 * dt);
    }
    this.dropletY += this.dropletVy * dt;
    if (this.dropletY < minY) {
      this.dropletY = minY;
      this.dropletVy = 0;
    } else if (this.dropletY > maxY) {
      this.dropletY = maxY;
      this.dropletVy = 0;
    }

    const offsetX = (1 - this.config.overlapRatio) * PLATE_W;
    const dropletX = Math.max(-0.6, Math.min(0.6, offsetX * 0.5));
    this.dropletMesh.position.set(dropletX, this.dropletY, 0);

    // Droplet force arrows (auto-clamp downward mg arrow scale near bottom plate so it never clips)
    const showF = this.config.showFieldAndForces;
    this.feArrowGroup.visible = showF;
    this.mgArrowGroup.visible = showF;
    if (showF) {
      const spaceAbove = Math.max(0.12, topY - PLATE_THICK / 2 - (this.dropletY + 0.11));
      const feLen = Math.min(spaceAbove, Math.min(0.95, Math.max(0.16, 0.43 * this.telemetry.dropletForceRatio)));
      const shaftLen = Math.max(0.05, feLen - 0.14);
      this.feArrowGroup.position.set(dropletX, this.dropletY + 0.11, 0);
      this.feShaft.scale.set(1, shaftLen, 1);
      this.feShaft.position.y = shaftLen / 2;
      this.feHead.position.y = shaftLen + 0.07;

      const spaceBelow = Math.max(0.08, this.dropletY - 0.11 - (BOTTOM_PLATE_Y + PLATE_THICK / 2));
      const mgScale = Math.min(1, spaceBelow / 0.52);
      this.mgArrowGroup.position.set(dropletX, this.dropletY - 0.11, 0);
      this.mgArrowGroup.scale.set(1, Math.max(0.28, mgScale), 1);
    }

    this.dropletAnchor.set(dropletX + 0.55, this.dropletY, 0.15);

    // Smooth electrometer needle angle (0..250 V -> +120°..-120° in Z rotation)
    const clampedV = Math.max(0, Math.min(250, this.telemetry.voltageV));
    const targetDeg = 120 - (clampedV / 250) * 240;
    const targetRad = (targetDeg * Math.PI) / 180;
    this.needleAngleCurrent += (targetRad - this.needleAngleCurrent) * Math.min(1, dt * 10);
    this.electrometerNeedle.rotation.z = this.needleAngleCurrent;

    // Hover ring feedback
    (this.topHandleRing.material as THREE.MeshBasicMaterial).opacity =
      this.dragMode === 'plate' ? 0.9 : this.hoverTarget === 'plate' ? 0.72 : 0.35;
    (this.dielectricRing.material as THREE.MeshBasicMaterial).opacity =
      this.dragMode === 'dielectric' ? 0.9 : this.hoverTarget === 'dielectric' ? 0.75 : 0.4;
  }

  private bindPointerEvents(): void {
    const dom = this.stage.renderer.domElement;

    const updatePointer = (ev: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      this.pointerDownInCanvas = true;
      this.pointerDownPos = { x: ev.clientX, y: ev.clientY };
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);

      if (this.raycaster.intersectObject(this.topPlateHit, false).length > 0) {
        this.dragMode = 'plate';
        this.cameraRig.setEnabled(false);
        dom.style.cursor = 'grabbing';
        dom.setPointerCapture(ev.pointerId);
        return;
      }
      if (this.raycaster.intersectObject(this.dielectricHit, false).length > 0) {
        this.dragMode = 'dielectric';
        this.cameraRig.setEnabled(false);
        dom.style.cursor = 'grabbing';
        dom.setPointerCapture(ev.pointerId);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);

      if (this.dragMode === 'plate') {
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, pt)) {
          const nextSpacing = Math.max(
            1.2,
            Math.min(3.6, Math.round(((pt.y - BOTTOM_PLATE_Y) / CM_TO_WORLD) * 20) / 20)
          );
          const nextOverlap = Math.max(
            0.45,
            Math.min(1.0, Math.round((1 - Math.max(0, pt.x) / PLATE_W) * 20) / 20)
          );
          if (
            Math.abs(nextSpacing - this.config.spacingCm) > 0.01 ||
            Math.abs(nextOverlap - this.config.overlapRatio) > 0.01
          ) {
            this.config.spacingCm = nextSpacing;
            this.config.overlapRatio = nextOverlap;
            this.syncGeometryToState();
            this.callbacks.onConfigChange({
              spacingCm: nextSpacing,
              overlapRatio: nextOverlap,
            });
            this.callbacks.onTelemetry(this.telemetry);
          }
        }
        return;
      }

      if (this.dragMode === 'dielectric') {
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, pt)) {
          const rawIns = 1 - pt.x / (PLATE_W * 0.98);
          const nextIns = Math.max(0, Math.min(1, Math.round(rawIns * 20) / 20));
          if (Math.abs(nextIns - this.config.dielectricInsertion) > 0.01) {
            this.config.dielectricInsertion = nextIns;
            this.syncGeometryToState();
            this.callbacks.onConfigChange({ dielectricInsertion: nextIns });
            this.callbacks.onTelemetry(this.telemetry);
          }
        }
        return;
      }

      // Hover detection
      if (this.raycaster.intersectObject(this.topPlateHit, false).length > 0) {
        this.hoverTarget = 'plate';
        dom.style.cursor = 'grab';
      } else if (this.raycaster.intersectObject(this.dielectricHit, false).length > 0) {
        this.hoverTarget = 'dielectric';
        dom.style.cursor = 'grab';
      } else if (this.raycaster.intersectObject(this.switchHit, false).length > 0) {
        this.hoverTarget = 'switch';
        dom.style.cursor = 'pointer';
      } else {
        this.hoverTarget = 'none';
        dom.style.cursor = '';
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!this.pointerDownInCanvas) return;
      this.pointerDownInCanvas = false;

      if (this.dragMode !== 'none') {
        this.dragMode = 'none';
        this.cameraRig.setEnabled(true);
        dom.style.cursor = '';
        if (dom.hasPointerCapture(ev.pointerId)) {
          dom.releasePointerCapture(ev.pointerId);
        }
        return;
      }

      // Click on knife switch (with small movement threshold)
      const moved = Math.hypot(
        ev.clientX - this.pointerDownPos.x,
        ev.clientY - this.pointerDownPos.y
      );
      if (moved < 6) {
        updatePointer(ev);
        this.raycaster.setFromCamera(this.pointer, this.stage.camera);
        if (this.raycaster.intersectObject(this.switchHit, false).length > 0) {
          const nextMode =
            this.config.circuitMode === 'U_const' ? 'Q_const' : 'U_const';
          const lockedQ =
            nextMode === 'Q_const'
              ? this.telemetry.chargeNc
              : this.config.lockedChargeNc;
          this.config.circuitMode = nextMode;
          this.config.lockedChargeNc = lockedQ;
          this.syncGeometryToState();
          this.callbacks.onConfigChange({
            circuitMode: nextMode,
            lockedChargeNc: lockedQ,
          });
          this.callbacks.onTelemetry(this.telemetry);
        }
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    this.unbindPointer = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }

  private unbindPointer: () => void = () => {};

  private animate = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    this.updateDropletAndNeedle(dt);
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    const { camera } = this.stage;
    this.callbacks.onLabels({
      topPlate: projectWorldToScreen(this.topPlateAnchor, camera, this.container),
      dielectric: projectWorldToScreen(this.dielectricAnchor, camera, this.container),
      switchBadge: projectWorldToScreen(this.switchAnchor, camera, this.container),
      droplet: projectWorldToScreen(this.dropletAnchor, camera, this.container),
      electrometer: projectWorldToScreen(this.electrometerAnchor, camera, this.container),
    });
  };

  public updateConfig(next: CapacitorDynamicsConfig): void {
    this.config = { ...next };
    this.syncGeometryToState();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public resetDroplet(): void {
    const gapWorld = this.config.spacingCm * CM_TO_WORLD;
    this.dropletY = BOTTOM_PLATE_Y + gapWorld * 0.5;
    this.dropletVy = 0;
  }

  public setCameraPreset(presetId: CapacitorPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.unbindPointer();
    this.resizeObserver.disconnect();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
