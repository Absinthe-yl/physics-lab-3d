import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  clampSeparation,
  evaluateMolecularState,
  stepVerletOscillation,
} from './physics';
import {
  createMolecularNameplateTexture,
  createTrackRulerTexture,
} from './textures';
import {
  MOLECULAR_CAMERA_PRESETS,
  MolecularCameraPresetId,
  MolecularConfig,
  MolecularTelemetry,
  R_EQ,
  R_MIN,
} from './types';

const R_WORLD_SCALE = 3.2; // 1.0 r0 = 3.2 world units
const X_ORIGIN = -4.0; // Molecule A fixed center at r = 0
const MOLECULE_Y = 2.25;
const BASE_W = 10.2;
const BASE_H = 0.42;
const BASE_D = 2.4;
const RAIL_Y = 0.58;
const RAIL_Z = 0.54;

export interface MolecularLabels {
  moleculeA: ProjectedPoint;
  moleculeB: ProjectedPoint;
  eqMarker: ProjectedPoint;
  fRepLabel: ProjectedPoint;
  fAttLabel: ProjectedPoint;
  fNetLabel: ProjectedPoint;
}

export interface MolecularSceneCallbacks {
  onTelemetry: (telemetry: MolecularTelemetry) => void;
  onLabels: (labels: MolecularLabels) => void;
  onSeparationChange: (rRatio: number, isOscillating: boolean) => void;
}

interface SculptedArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
}

function rToWorldX(r: number): number {
  return X_ORIGIN + r * R_WORLD_SCALE;
}

function worldXToR(x: number): number {
  return (x - X_ORIGIN) / R_WORLD_SCALE;
}

/** Smooth monotonic visual length mapping for forces spanning [0.01, 160] ε/r0 */
function mapForceLength(mag: number): number {
  if (mag < 0.025) return 0;
  return 0.3 + 1.55 * Math.tanh(Math.log1p(mag) / 2.25);
}

function createSculptedArrow(colorHex: number): SculptedArrow {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.16,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.042, 0.042, 1, 18);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);
  shaft.castShadow = true;

  const headGeo = new THREE.ConeGeometry(0.115, 0.3, 20);
  headGeo.translate(0, 0.15, 0);
  const head = new THREE.Mesh(headGeo, mat);
  head.castShadow = true;

  group.add(shaft, head);
  group.visible = false;

  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const norm = new THREE.Vector3();

  return {
    group,
    shaft,
    head,
    mat,
    setVector(origin, dir, length) {
      if (length < 0.08) {
        group.visible = false;
        return;
      }
      group.visible = true;
      group.position.copy(origin);
      norm.copy(dir).normalize();
      quat.setFromUnitVectors(up, norm);
      group.quaternion.copy(quat);

      const headLen = Math.min(0.3, length * 0.42);
      const shaftLen = Math.max(0.02, length - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.3, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

export class MolecularForceScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: MolecularConfig;
  private callbacks: MolecularSceneCallbacks;

  // Dynamic state (driven either by slider/drag or Verlet oscillation)
  private currentR: number;
  private velocity = 0;
  private isOscillating = false;

  // 3D apparatus references
  private moleculeBGroup = new THREE.Group();
  private moleculeBCoreMat!: THREE.MeshStandardMaterial;
  private moleculeBShellMat!: THREE.MeshPhysicalMaterial;
  private carriageCollarMat!: THREE.MeshStandardMaterial;
  private hitTargetMesh!: THREE.Mesh;

  // Equilibrium halo ring at r = r0
  private eqHaloTorusMat!: THREE.MeshStandardMaterial;
  private eqHaloDiscMat!: THREE.MeshBasicMaterial;
  private eqHaloGroup = new THREE.Group();

  // Coaxial field bridge between A and B
  private fieldBridgeMesh!: THREE.Mesh;
  private fieldBridgeMat!: THREE.MeshBasicMaterial;
  private fieldRings: THREE.Mesh[] = [];

  // 3D Sculpted Force Arrows on Molecule B
  private arrowRep!: SculptedArrow;
  private arrowAtt!: SculptedArrow;
  private arrowNet!: SculptedArrow;

  // Pointer & dragging state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private pointerDownOnCanvas = false;
  private isDragging = false;
  private isHovered = false;
  private dragOffsetX = 0;

  // Reusable math vectors (zero per-frame allocations)
  private readonly tmpHit = new THREE.Vector3();
  private readonly tmpOrigin = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpPosA = new THREE.Vector3();
  private readonly tmpPosB = new THREE.Vector3();
  private readonly tmpPosEq = new THREE.Vector3();
  private readonly tmpPosRep = new THREE.Vector3();
  private readonly tmpPosAtt = new THREE.Vector3();
  private readonly tmpPosNet = new THREE.Vector3();

  private readonly hiddenPoint: ProjectedPoint = { x: 0, y: 0, visible: false };
  private repLabelVisible = false;
  private attLabelVisible = false;
  private netLabelVisible = false;

  private rafId = 0;
  private lastTs = 0;
  private lastUiSyncTs = 0;
  private elapsed = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: MolecularConfig,
    callbacks: MolecularSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.currentR = clampSeparation(initialConfig.rRatio);
    this.isOscillating = initialConfig.freeOscillation;

    this.stage = createStudioStage(container, {
      fov: 32,
      shadowExtent: 11,
      gridSize: 84,
      gridDivisions: 84,
    });

    const anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      MOLECULAR_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.5,
        maxDistance: 26,
        minHorizontalHalfSpan: 5.5,
      }
    );

    this.buildTrackAndRuler(anisotropy);
    this.buildEquilibriumHalo();
    this.buildMoleculesAndBridge();
    this.buildForceArrows();

    this.bindEvents();
    this.syncVisuals(true);

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  private buildTrackAndRuler(anisotropy: number): void {
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.42,
      metalness: 0.35,
    });
    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.38,
      metalness: 0.52,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.18,
      metalness: 0.88,
    });

    // Main precision machined laboratory track base
    const baseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(BASE_W, BASE_H, BASE_D, 3, 0.04),
      baseMat
    );
    baseMesh.position.set(0, BASE_H / 2, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.stage.scene.add(baseMesh);

    // Subtle recessed centerline groove along top of base
    const grooveMesh = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.01, 0.08),
      darkAnodizedMat
    );
    grooveMesh.position.set(0, BASE_H + 0.002, 0);
    this.stage.scene.add(grooveMesh);

    // 4K calibrated r0 ruler mounted flush on front face of base (exact 1:1 aspect ratio)
    const rulerW = 9.4;
    const rulerH = 0.34;
    const rulerTex = createTrackRulerTexture(
      rulerW,
      rulerH,
      X_ORIGIN,
      R_WORLD_SCALE,
      anisotropy
    );
    const rulerPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(rulerW, rulerH),
      new THREE.MeshStandardMaterial({
        map: rulerTex,
        roughness: 0.45,
        metalness: 0.08,
      })
    );
    rulerPlane.position.set(0, BASE_H / 2 + 0.01, BASE_D / 2 + 0.006);
    this.stage.scene.add(rulerPlane);

    // Dedicated front angled nameplate plinth (below/forward of ruler, zero tick overlap)
    const plaqueW = 2.35;
    const plaqueH = 0.36;
    const plaqueGroup = new THREE.Group();
    plaqueGroup.position.set(0, 0.17, BASE_D / 2 + 0.28);
    plaqueGroup.rotation.x = -0.34;

    const plaqueHousing = new THREE.Mesh(
      new RoundedBoxGeometry(plaqueW + 0.08, plaqueH + 0.06, 0.09, 2, 0.015),
      darkAnodizedMat
    );
    plaqueHousing.castShadow = true;
    plaqueHousing.receiveShadow = true;
    plaqueGroup.add(plaqueHousing);

    const plaqueTex = createMolecularNameplateTexture(plaqueW, plaqueH, anisotropy);
    const plaqueFace = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.36,
        metalness: 0.14,
      })
    );
    plaqueFace.position.z = 0.047;
    plaqueGroup.add(plaqueFace);
    this.stage.scene.add(plaqueGroup);

    // Twin precision chrome guide rails
    const railLen = 9.2;
    const railGeo = new THREE.CylinderGeometry(0.055, 0.055, railLen, 20);
    railGeo.rotateZ(Math.PI / 2);

    for (const zSign of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, chromeMat);
      rail.position.set(0, RAIL_Y, zSign * RAIL_Z);
      rail.castShadow = true;
      this.stage.scene.add(rail);

      for (const xSign of [-1, 1]) {
        const block = new THREE.Mesh(
          new RoundedBoxGeometry(0.26, 0.32, 0.24, 2, 0.03),
          darkAnodizedMat
        );
        block.position.set(xSign * (railLen / 2 + 0.05), BASE_H + 0.16, zSign * RAIL_Z);
        block.castShadow = true;
        this.stage.scene.add(block);
      }
    }

    // Small emerald reference tick on top of base at r = 1.0 r0
    const eqTick = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.02, BASE_D * 0.68),
      new THREE.MeshStandardMaterial({
        color: '#059669',
        roughness: 0.3,
        metalness: 0.2,
      })
    );
    eqTick.position.set(rToWorldX(R_EQ), BASE_H + 0.008, 0);
    this.stage.scene.add(eqTick);
  }

  private buildEquilibriumHalo(): void {
    const xEq = rToWorldX(R_EQ);
    this.eqHaloGroup.position.set(xEq, MOLECULE_Y, 0);

    // Outer glowing emerald torus encircling the axis at r = r0
    const torusGeo = new THREE.TorusGeometry(1.18, 0.028, 16, 64);
    torusGeo.rotateY(Math.PI / 2);
    this.eqHaloTorusMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#059669',
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.85,
    });
    const torus = new THREE.Mesh(torusGeo, this.eqHaloTorusMat);
    this.eqHaloGroup.add(torus);

    // Inner translucent halo ring
    const ringGeo = new THREE.RingGeometry(0.98, 1.18, 64);
    ringGeo.rotateY(Math.PI / 2);
    this.eqHaloDiscMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(ringGeo, this.eqHaloDiscMat);
    this.eqHaloGroup.add(disc);

    // Subtle vertical drop indicator down to base at r0
    const dropGeo = new THREE.CylinderGeometry(0.01, 0.01, MOLECULE_Y - 1.18 - BASE_H, 8);
    const dropMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.42,
    });
    const dropLine = new THREE.Mesh(dropGeo, dropMat);
    dropLine.position.set(0, -1.18 - (MOLECULE_Y - 1.18 - BASE_H) / 2, 0);
    this.eqHaloGroup.add(dropLine);

    this.stage.scene.add(this.eqHaloGroup);
  }

  private buildMoleculesAndBridge(): void {
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.35,
      metalness: 0.62,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a64a',
      roughness: 0.26,
      metalness: 0.82,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.2,
      metalness: 0.86,
    });

    // === Fixed Left Molecule A at x = X_ORIGIN ===
    const groupA = new THREE.Group();
    groupA.position.set(X_ORIGIN, 0, 0);

    // Fixed clamping base straddling the rails
    const mountA = new THREE.Mesh(
      new RoundedBoxGeometry(0.72, 0.34, 1.48, 3, 0.04),
      darkMetalMat
    );
    mountA.position.set(0, RAIL_Y, 0);
    mountA.castShadow = true;
    groupA.add(mountA);

    const stemA = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.11, MOLECULE_Y - RAIL_Y - 0.52, 20),
      chromeMat
    );
    stemA.position.set(0, RAIL_Y + (MOLECULE_Y - RAIL_Y - 0.52) / 2, 0);
    stemA.castShadow = true;
    groupA.add(stemA);

    const collarA = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.14, 24),
      brassMat
    );
    collarA.position.set(0, RAIL_Y + 0.2, 0);
    groupA.add(collarA);

    // Molecule A solid core + translucent electron cloud shell
    const coreA = new THREE.Mesh(
      new THREE.SphereGeometry(0.54, 40, 32),
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.24,
        metalness: 0.32,
      })
    );
    coreA.position.set(0, MOLECULE_Y, 0);
    coreA.castShadow = true;
    groupA.add(coreA);

    const eqBandA = new THREE.Mesh(
      new THREE.TorusGeometry(0.545, 0.018, 12, 48),
      chromeMat
    );
    eqBandA.position.set(0, MOLECULE_Y, 0);
    eqBandA.rotation.x = Math.PI / 2;
    groupA.add(eqBandA);

    const shellA = new THREE.Mesh(
      new THREE.SphereGeometry(0.96, 36, 28),
      new THREE.MeshPhysicalMaterial({
        color: '#64748b',
        roughness: 0.12,
        metalness: 0.0,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      })
    );
    shellA.position.set(0, MOLECULE_Y, 0);
    groupA.add(shellA);

    this.stage.scene.add(groupA);

    // === Draggable Right Molecule B & Precision Linear Carriage ===
    const carriageBody = new THREE.Mesh(
      new RoundedBoxGeometry(0.78, 0.32, 1.52, 3, 0.045),
      new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        roughness: 0.3,
        metalness: 0.45,
      })
    );
    carriageBody.position.set(0, RAIL_Y, 0);
    carriageBody.castShadow = true;
    this.moleculeBGroup.add(carriageBody);

    // Linear bearing sleeves around twin rails
    const sleeveGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.86, 20);
    sleeveGeo.rotateZ(Math.PI / 2);
    for (const zSign of [-1, 1]) {
      const sleeve = new THREE.Mesh(sleeveGeo, darkMetalMat);
      sleeve.position.set(0, RAIL_Y, zSign * RAIL_Z);
      this.moleculeBGroup.add(sleeve);
    }

    // Front vernier pointer needle pointing straight to the 4K r0 ruler
    const pointerArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.05, 0.56),
      brassMat
    );
    pointerArm.position.set(0, RAIL_Y - 0.08, BASE_D / 2 - 0.22);
    this.moleculeBGroup.add(pointerArm);

    const pointerTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.2, 16),
      new THREE.MeshStandardMaterial({
        color: '#be123c',
        roughness: 0.3,
        metalness: 0.25,
      })
    );
    pointerTip.rotation.x = Math.PI;
    pointerTip.position.set(0, BASE_H + 0.02, BASE_D / 2 + 0.035);
    this.moleculeBGroup.add(pointerTip);

    // Stem + interactive collar
    const stemB = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.11, MOLECULE_Y - RAIL_Y - 0.52, 20),
      chromeMat
    );
    stemB.position.set(0, RAIL_Y + (MOLECULE_Y - RAIL_Y - 0.52) / 2, 0);
    stemB.castShadow = true;
    this.moleculeBGroup.add(stemB);

    this.carriageCollarMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.28,
      metalness: 0.45,
    });
    const collarB = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.15, 24),
      this.carriageCollarMat
    );
    collarB.position.set(0, RAIL_Y + 0.2, 0);
    this.moleculeBGroup.add(collarB);

    // Molecule B solid core + translucent electron cloud shell
    this.moleculeBCoreMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      emissive: '#0369a1',
      emissiveIntensity: 0.12,
      roughness: 0.22,
      metalness: 0.26,
    });
    const coreB = new THREE.Mesh(
      new THREE.SphereGeometry(0.54, 40, 32),
      this.moleculeBCoreMat
    );
    coreB.position.set(0, MOLECULE_Y, 0);
    coreB.castShadow = true;
    this.moleculeBGroup.add(coreB);

    const eqBandB = new THREE.Mesh(
      new THREE.TorusGeometry(0.545, 0.018, 12, 48),
      chromeMat
    );
    eqBandB.position.set(0, MOLECULE_Y, 0);
    eqBandB.rotation.x = Math.PI / 2;
    this.moleculeBGroup.add(eqBandB);

    this.moleculeBShellMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.1,
      metalness: 0.0,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const shellB = new THREE.Mesh(
      new THREE.SphereGeometry(0.96, 36, 28),
      this.moleculeBShellMat
    );
    shellB.position.set(0, MOLECULE_Y, 0);
    this.moleculeBGroup.add(shellB);

    // Generous invisible hitbox for direct 3D dragging of Molecule B
    this.hitTargetMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 2.75, 1.9),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitTargetMesh.position.set(0, 1.75, 0);
    this.moleculeBGroup.add(this.hitTargetMesh);

    this.stage.scene.add(this.moleculeBGroup);

    // === Coaxial Force-Field Interaction Bridge between A and B ===
    const bridgeGeo = new THREE.CylinderGeometry(0.11, 0.11, 1, 20, 1, true);
    bridgeGeo.rotateZ(Math.PI / 2);
    this.fieldBridgeMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.fieldBridgeMesh = new THREE.Mesh(bridgeGeo, this.fieldBridgeMat);
    this.fieldBridgeMesh.position.set(0, MOLECULE_Y, 0);
    this.stage.scene.add(this.fieldBridgeMesh);

    const ringGeo = new THREE.TorusGeometry(0.28, 0.014, 10, 32);
    ringGeo.rotateY(Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(ringGeo, this.fieldBridgeMat);
      ring.position.set(0, MOLECULE_Y, 0);
      this.fieldRings.push(ring);
      this.stage.scene.add(ring);
    }
  }

  private buildForceArrows(): void {
    this.arrowRep = createSculptedArrow(0xe11d48); // Crimson outward F斥
    this.arrowAtt = createSculptedArrow(0x2563eb); // Cobalt inward F引
    this.arrowNet = createSculptedArrow(0x059669); // Emerald/Amber net F合
    this.stage.scene.add(
      this.arrowRep.group,
      this.arrowAtt.group,
      this.arrowNet.group
    );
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
    const hits = this.raycaster.intersectObject(this.hitTargetMesh, false);
    if (hits.length === 0) return;

    this.isDragging = true;
    this.cameraRig.setEnabled(false);
    this.stage.renderer.domElement.style.cursor = 'grabbing';

    // Pause oscillation while user holds Molecule B
    this.velocity = 0;

    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpHit)) {
      this.dragOffsetX = rToWorldX(this.currentR) - this.tmpHit.x;
    } else {
      this.dragOffsetX = 0;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    if (this.isDragging) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.tmpHit)) {
        const targetWorldX = this.tmpHit.x + this.dragOffsetX;
        const nextR = clampSeparation(worldXToR(targetWorldX));
        this.currentR = nextR;
        this.config.rRatio = nextR;
        this.syncVisuals(true);
        this.callbacks.onSeparationChange(nextR, false);
      }
      return;
    }

    const hits = this.raycaster.intersectObject(this.hitTargetMesh, false);
    const hovered = hits.length > 0;
    if (hovered !== this.isHovered) {
      this.isHovered = hovered;
      this.stage.renderer.domElement.style.cursor = hovered ? 'grab' : 'default';
      this.updateHoverTint();
    }
  };

  private onPointerUp = (): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (!this.isDragging) return;
    this.isDragging = false;
    this.cameraRig.setEnabled(true);
    this.stage.renderer.domElement.style.cursor = this.isHovered ? 'grab' : 'default';
    this.updateHoverTint();

    // If freeOscillation mode is armed, releasing B away from r0 immediately oscillates!
    if (this.config.freeOscillation && Math.abs(this.currentR - R_EQ) > 0.012) {
      this.isOscillating = true;
      this.velocity = 0;
      this.callbacks.onSeparationChange(this.currentR, true);
    }
  };

  private onResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private updateHoverTint(): void {
    if (this.isDragging) {
      this.carriageCollarMat.color.set('#0369a1');
      this.moleculeBCoreMat.emissiveIntensity = 0.28;
    } else if (this.isHovered) {
      this.carriageCollarMat.color.set('#0ea5e9');
      this.moleculeBCoreMat.emissiveIntensity = 0.2;
    } else {
      this.carriageCollarMat.color.set('#0284c7');
      this.moleculeBCoreMat.emissiveIntensity = 0.12;
    }
  }

  public updateConfig(next: MolecularConfig): void {
    const prevOsc = this.config.freeOscillation;
    this.config = { ...next };

    if (!this.isDragging) {
      if (next.freeOscillation && !prevOsc) {
        // Starting free oscillation: if sitting right at equilibrium, nudge to 1.38 r0
        if (Math.abs(this.currentR - R_EQ) < 0.015 && Math.abs(this.velocity) < 0.01) {
          this.currentR = 1.38;
          this.config.rRatio = 1.38;
        }
        this.velocity = 0;
        this.isOscillating = true;
      } else if (!next.freeOscillation) {
        this.isOscillating = false;
        this.velocity = 0;
        this.currentR = clampSeparation(next.rRatio);
      } else if (!this.isOscillating) {
        this.currentR = clampSeparation(next.rRatio);
      }
    }

    this.syncVisuals(true);
  }

  public setSeparationImmediate(rRatio: number): void {
    this.isOscillating = false;
    this.config.freeOscillation = false;
    this.velocity = 0;
    this.currentR = clampSeparation(rRatio);
    this.config.rRatio = this.currentR;
    this.syncVisuals(true);
  }

  public setCameraPreset(presetId: MolecularCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private syncVisuals(emitTelemetry: boolean): void {
    const r = this.currentR;
    const xB = rToWorldX(r);
    this.moleculeBGroup.position.x = xB;

    const telemetry = evaluateMolecularState(r, this.velocity, this.isOscillating);

    // Subtle visual color shift on Molecule B shell & coaxial bridge by force regime
    if (telemetry.regime === 'repulsive') {
      const intensity = Math.min(1, (R_EQ - r) / (R_EQ - R_MIN));
      this.moleculeBShellMat.color.set('#fb7185').lerp(new THREE.Color('#38bdf8'), 1 - intensity * 0.85);
      this.moleculeBShellMat.opacity = 0.24 + intensity * 0.16;
      this.fieldBridgeMat.color.set('#e11d48');
      this.fieldBridgeMat.opacity = 0.18 + intensity * 0.34;
    } else if (telemetry.regime === 'equilibrium') {
      this.moleculeBShellMat.color.set('#34d399');
      this.moleculeBShellMat.opacity = 0.28;
      this.fieldBridgeMat.color.set('#10b981');
      this.fieldBridgeMat.opacity = 0.22;
    } else {
      const attStrength = Math.min(1, Math.abs(telemetry.fNet) / 2.7);
      this.moleculeBShellMat.color.set('#38bdf8');
      this.moleculeBShellMat.opacity = 0.24;
      this.fieldBridgeMat.color.set('#2563eb');
      this.fieldBridgeMat.opacity = 0.08 + attStrength * 0.26;
    }

    // Update coaxial force-field bridge spanning between A and B
    const span = Math.max(0.2, xB - X_ORIGIN - 1.02);
    const midX = (X_ORIGIN + xB) * 0.5;
    this.fieldBridgeMesh.position.x = midX;
    this.fieldBridgeMesh.scale.set(span, 1, 1);

    for (let i = 0; i < this.fieldRings.length; i++) {
      const frac = (i + 1) / (this.fieldRings.length + 1);
      const rx = THREE.MathUtils.lerp(X_ORIGIN + 0.65, xB - 0.65, frac);
      this.fieldRings[i].position.x = rx;
      const pulse = 1 + 0.08 * Math.sin(this.elapsed * 3.2 + i * 1.4);
      this.fieldRings[i].scale.setScalar(pulse);
    }

    // Update 3D Sculpted Force Arrows on Molecule B
    if (this.config.showForces) {
      const lenRep = mapForceLength(telemetry.fRepulsive);
      const lenAtt = mapForceLength(telemetry.fAttractive);
      const lenNet = mapForceLength(Math.abs(telemetry.fNet));

      // F斥: crimson outward (+x), slightly above center axis
      this.tmpOrigin.set(xB + 0.62, MOLECULE_Y + 0.2, 0);
      this.tmpDir.set(1, 0, 0);
      this.arrowRep.setVector(this.tmpOrigin, this.tmpDir, lenRep);
      this.repLabelVisible = lenRep >= 0.08;
      this.tmpPosRep.set(xB + 0.62 + lenRep + 0.34, MOLECULE_Y + 0.22, 0);

      // F引: cobalt inward (-x), slightly below center axis
      this.tmpOrigin.set(xB - 0.62, MOLECULE_Y - 0.2, 0);
      this.tmpDir.set(-1, 0, 0);
      this.arrowAtt.setVector(this.tmpOrigin, this.tmpDir, lenAtt);
      this.attLabelVisible = lenAtt >= 0.08;
      this.tmpPosAtt.set(xB - 0.62 - lenAtt - 0.34, MOLECULE_Y - 0.22, 0);

      // F合: emerald (attractive) / amber (repulsive), cleanly positioned above B
      if (lenNet >= 0.1 && telemetry.regime !== 'equilibrium') {
        const sign = telemetry.fNet > 0 ? 1 : -1;
        this.arrowNet.mat.color.set(sign > 0 ? '#d97706' : '#059669');
        this.tmpOrigin.set(xB, MOLECULE_Y + 1.08, 0);
        this.tmpDir.set(sign, 0, 0);
        this.arrowNet.setVector(this.tmpOrigin, this.tmpDir, lenNet);
        this.netLabelVisible = true;
        this.tmpPosNet.set(xB + sign * (lenNet * 0.5), MOLECULE_Y + 1.46, 0);
      } else {
        this.arrowNet.setVisible(false);
        this.netLabelVisible = false;
      }
    } else {
      this.arrowRep.setVisible(false);
      this.arrowAtt.setVisible(false);
      this.arrowNet.setVisible(false);
      this.repLabelVisible = false;
      this.attLabelVisible = false;
      this.netLabelVisible = false;
    }

    if (emitTelemetry) {
      this.callbacks.onTelemetry(telemetry);
    }
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const xB = rToWorldX(this.currentR);

    this.tmpPosA.set(X_ORIGIN, MOLECULE_Y + 1.24, 0);
    this.tmpPosB.set(xB, MOLECULE_Y - 1.18, 0.35);
    this.tmpPosEq.set(rToWorldX(R_EQ), MOLECULE_Y + 1.46, 0);

    // Hide equilibrium label when F合 label is right on top of it
    const eqTooCloseToNet =
      this.netLabelVisible && Math.abs(this.tmpPosNet.x - this.tmpPosEq.x) < 1.1;

    this.callbacks.onLabels({
      moleculeA: projectWorldToScreen(this.tmpPosA, cam, this.container),
      moleculeB: projectWorldToScreen(this.tmpPosB, cam, this.container),
      eqMarker: eqTooCloseToNet
        ? this.hiddenPoint
        : projectWorldToScreen(this.tmpPosEq, cam, this.container),
      fRepLabel: this.repLabelVisible
        ? projectWorldToScreen(this.tmpPosRep, cam, this.container)
        : this.hiddenPoint,
      fAttLabel: this.attLabelVisible
        ? projectWorldToScreen(this.tmpPosAtt, cam, this.container)
        : this.hiddenPoint,
      fNetLabel: this.netLabelVisible
        ? projectWorldToScreen(this.tmpPosNet, cam, this.container)
        : this.hiddenPoint,
    });
  }

  private animate = (ts: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.elapsed += dt;

    // Symplectic Lennard-Jones oscillation when released
    if (this.isOscillating && !this.isDragging) {
      const next = stepVerletOscillation(this.currentR, this.velocity, dt, 16);
      this.currentR = next.r;
      this.velocity = next.v;
      this.config.rRatio = next.r;

      const shouldEmitUi = ts - this.lastUiSyncTs >= 32; // ~30Hz React readout/SVG sync
      if (shouldEmitUi) {
        this.lastUiSyncTs = ts;
      }
      this.syncVisuals(shouldEmitUi);
    } else {
      // Gentle field-ring breathing animation
      for (let i = 0; i < this.fieldRings.length; i++) {
        const pulse = 1 + 0.06 * Math.sin(this.elapsed * 2.8 + i * 1.4);
        this.fieldRings[i].scale.setScalar(pulse);
      }
    }

    // Subtle equilibrium halo pulse when Molecule B is near r0
    const nearEq = Math.abs(this.currentR - R_EQ) < 0.04;
    const eqPulse = nearEq ? 0.55 + 0.25 * Math.sin(this.elapsed * 4.5) : 0.22;
    this.eqHaloTorusMat.emissiveIntensity = eqPulse;
    this.eqHaloDiscMat.opacity = nearEq ? 0.22 : 0.1;

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
