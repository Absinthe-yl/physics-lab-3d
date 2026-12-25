import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  clampProbePosition,
  computeFieldLines,
  evaluateField,
  potentialToSurfaceHeight,
} from './physics';
import {
  createDualChargeNameplateTexture,
  createOpticalBenchTexture,
} from './textures';
import {
  DUAL_CHARGE_CAMERA_PRESETS,
  DualChargeCameraPresetId,
  DualChargeConfig,
  DualChargeTelemetry,
  FIELD_X_LIMIT_M,
  FIELD_Y_LIMIT_M,
} from './types';

const SCALE = 1.65; // 1 physical meter = 1.65 world units
const TABLE_Y = 0.50;
const FIELD_Y = 1.68;

const BENCH_W = 11.4;
const BENCH_D = 7.9;
const BENCH_H = 0.44;
const PLATE_W = 10.8;
const PLATE_D = 7.4;

export interface DualChargeLabels {
  leftCharge: ProjectedPoint;
  rightCharge: ProjectedPoint;
  probeBadge: ProjectedPoint;
  fieldVecLabel: ProjectedPoint;
}

export interface DualChargeCallbacks {
  onTelemetry: (telemetry: DualChargeTelemetry) => void;
  onLabels: (labels: DualChargeLabels) => void;
  onProbeDrag: (probeX: number, probeY: number) => void;
}

interface SculptedArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
}

function createSculptedArrow(colorHex: number): SculptedArrow {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.16,
    roughness: 0.28,
    metalness: 0.18,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.042, 0.042, 1, 16);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);
  shaft.castShadow = true;

  const headGeo = new THREE.ConeGeometry(0.115, 0.30, 18);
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
    setVector(origin, dir, length) {
      if (length < 0.12) {
        group.visible = false;
        return;
      }
      group.visible = true;
      group.position.copy(origin);
      norm.copy(dir).normalize();
      quat.setFromUnitVectors(up, norm);
      group.quaternion.copy(quat);

      const headLen = Math.min(0.30, length * 0.42);
      const shaftLen = Math.max(0.02, length - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.30, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

function physToWorldX(xM: number): number {
  return xM * SCALE;
}

function physToWorldZ(yM: number): number {
  return -yM * SCALE;
}

export class DualChargeScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: DualChargeConfig;
  private callbacks: DualChargeCallbacks;

  // Source charges
  private leftChargeGroup = new THREE.Group();
  private rightChargeGroup = new THREE.Group();
  private rightChargeSphereMat!: THREE.MeshPhysicalMaterial;
  private rightChargeHaloMat!: THREE.MeshBasicMaterial;

  // Potential surface phi(x, y)
  private potentialGroup = new THREE.Group();
  private potentialGeo!: THREE.PlaneGeometry;
  private potentialMesh!: THREE.Mesh;
  private potentialWire!: THREE.Mesh;

  // Field lines
  private fieldLinesGroup = new THREE.Group();
  private fieldTubeMat!: THREE.MeshStandardMaterial;
  private fieldChevronMat!: THREE.MeshStandardMaterial;
  private chevronGeo!: THREE.ConeGeometry;

  // Directly draggable test charge +q & sculpted E vector
  private probeGroup = new THREE.Group();
  private probeSphereMat!: THREE.MeshPhysicalMaterial;
  private probeHitMesh!: THREE.Mesh;
  private probeDropLine!: THREE.Mesh;
  private probeTableRing!: THREE.Mesh;
  private probePhiPin!: THREE.Mesh;
  private probePhiBead!: THREE.Mesh;
  private fieldArrow!: SculptedArrow;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FIELD_Y);
  private dragHitPoint = new THREE.Vector3();
  private pointerDownOnCanvas = false;
  private isDraggingProbe = false;
  private isHoveringProbe = false;

  // Reusable vectors & loop state
  private tmpV1 = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private upVec = new THREE.Vector3(0, 1, 0);
  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private disposed = false;

  // Track last rebuilt field geometry params to avoid unnecessary rebuilds during probe drag
  private builtMode: DualChargeConfig['mode'] | null = null;
  private builtHalfSpacing = -1;

  constructor(
    container: HTMLElement,
    initialConfig: DualChargeConfig,
    callbacks: DualChargeCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 35,
      shadowExtent: 12,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      DUAL_CHARGE_CAMERA_PRESETS,
      'iso',
      {
        minDistance: 5.0,
        maxDistance: 28,
        minPolarAngle: 0.05,
        maxPolarAngle: Math.PI * 0.47,
        minHorizontalHalfSpan: 6.4,
      }
    );

    this.buildOpticalBench();
    this.buildSourceCharges();
    this.buildPotentialSurface();
    this.buildFieldLinesContainer();
    this.buildProbeAndVectors();

    this.rebuildFieldAndPotential();
    this.syncProbeAndTelemetry(true);
    this.bindEvents();
    this.animate();
  }

  private buildOpticalBench(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    // Sleek anodized aluminum optical bench chassis
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#dce3ec',
      roughness: 0.38,
      metalness: 0.28,
    });
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(BENCH_W, BENCH_H, BENCH_D, 4, 0.08),
      bodyMat
    );
    body.position.set(0, TABLE_Y - BENCH_H / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    this.stage.scene.add(body);

    // Subtle dark rubberized laboratory isolation feet
    const footMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.72,
      metalness: 0.15,
    });
    const footGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.07, 20);
    const fx = BENCH_W / 2 - 0.65;
    const fz = BENCH_D / 2 - 0.55;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const foot = new THREE.Mesh(footGeo, footMat);
        foot.position.set(sx * fx, 0.035, sz * fz);
        foot.castShadow = true;
        foot.receiveShadow = true;
        this.stage.scene.add(foot);
      }
    }

    // Calibrated coordinate top plate (exact 1:1 texture aspect ratio)
    const benchTex = createOpticalBenchTexture(PLATE_W, PLATE_D, SCALE, maxAniso);
    const plateMat = new THREE.MeshStandardMaterial({
      map: benchTex,
      roughness: 0.52,
      metalness: 0.06,
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(PLATE_W, PLATE_D), plateMat);
    plate.rotation.x = -Math.PI / 2;
    plate.position.set(0, TABLE_Y + 0.004, 0);
    plate.receiveShadow = true;
    this.stage.scene.add(plate);

    // Dedicated front anodized engraved nameplate (ONLY title, exact 1:1 aspect ratio)
    const plaqueW = 3.1;
    const plaqueH = 0.32;
    const plaqueTex = createDualChargeNameplateTexture(plaqueW, plaqueH, maxAniso);
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.34,
      metalness: 0.25,
    });
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(plaqueW, plaqueH), plaqueMat);
    plaque.position.set(0, TABLE_Y - BENCH_H * 0.5, BENCH_D / 2 + 0.006);
    this.stage.scene.add(plaque);
  }

  private createChargeAssembly(
    isLeft: boolean
  ): {
    group: THREE.Group;
    sphereMat: THREE.MeshPhysicalMaterial;
    haloMat: THREE.MeshBasicMaterial;
  } {
    const group = new THREE.Group();
    const pillarH = FIELD_Y - TABLE_Y - 0.22;

    // Brass base flange on table
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.24, 0.08, 24),
      new THREE.MeshStandardMaterial({
        color: '#b48a46',
        roughness: 0.3,
        metalness: 0.78,
      })
    );
    flange.position.y = TABLE_Y + 0.04;
    flange.castShadow = true;
    group.add(flange);

    // Clear insulated acrylic/glass laboratory standoff column
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.068, pillarH, 20),
      new THREE.MeshPhysicalMaterial({
        color: '#e2e8f0',
        roughness: 0.12,
        metalness: 0.0,
        transmission: 0.65,
        transparent: true,
        opacity: 0.72,
      })
    );
    pillar.position.y = TABLE_Y + 0.08 + pillarH / 2;
    pillar.castShadow = true;
    group.add(pillar);

    // Glowing point charge sphere
    const baseColor = isLeft ? 0xe11d48 : 0x2563eb;
    const sphereMat = new THREE.MeshPhysicalMaterial({
      color: baseColor,
      emissive: baseColor,
      emissiveIntensity: 0.34,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 24), sphereMat);
    sphere.position.y = FIELD_Y;
    sphere.castShadow = true;
    group.add(sphere);

    // Soft translucent glow halo
    const haloMat = new THREE.MeshBasicMaterial({
      color: baseColor,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), haloMat);
    halo.position.y = FIELD_Y;
    group.add(halo);

    return { group, sphereMat, haloMat };
  }

  private buildSourceCharges(): void {
    const left = this.createChargeAssembly(true);
    this.leftChargeGroup = left.group;

    const right = this.createChargeAssembly(false);
    this.rightChargeGroup = right.group;
    this.rightChargeSphereMat = right.sphereMat;
    this.rightChargeHaloMat = right.haloMat;

    this.stage.scene.add(this.leftChargeGroup, this.rightChargeGroup);
  }

  private buildPotentialSurface(): void {
    const w = FIELD_X_LIMIT_M * 2 * SCALE;
    const d = FIELD_Y_LIMIT_M * 2 * SCALE;
    this.potentialGeo = new THREE.PlaneGeometry(w, d, 108, 74);
    this.potentialGeo.rotateX(-Math.PI / 2);

    const vertCount = this.potentialGeo.attributes.position.count;
    const colors = new Float32Array(vertCount * 3);
    this.potentialGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const surfMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.05,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.potentialMesh = new THREE.Mesh(this.potentialGeo, surfMat);
    this.potentialMesh.position.y = FIELD_Y;

    // Subtle elevation mesh grid for crisp 3D depth perception of peaks, valleys & saddle
    const wireMat = new THREE.MeshBasicMaterial({
      color: '#334155',
      wireframe: true,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
    });
    this.potentialWire = new THREE.Mesh(this.potentialGeo, wireMat);
    this.potentialWire.position.y = FIELD_Y + 0.004;

    this.potentialGroup.add(this.potentialMesh, this.potentialWire);
    this.stage.scene.add(this.potentialGroup);
  }

  private buildFieldLinesContainer(): void {
    this.fieldTubeMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.35,
      metalness: 0.2,
      transparent: true,
      opacity: 0.72,
    });
    this.fieldChevronMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.3,
      metalness: 0.25,
    });
    this.chevronGeo = new THREE.ConeGeometry(0.068, 0.19, 10);
    this.stage.scene.add(this.fieldLinesGroup);
  }

  private buildProbeAndVectors(): void {
    // Directly 3D-draggable test charge +q (emerald glowing probe sphere)
    this.probeSphereMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.36,
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.9,
    });
    const probeSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.175, 28, 22),
      this.probeSphereMat
    );
    probeSphere.castShadow = true;
    this.probeGroup.add(probeSphere);

    const probeHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 22, 16),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      })
    );
    this.probeGroup.add(probeHalo);

    // Generous invisible hitbox for effortless mouse/touch grabbing
    this.probeHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.54, 14, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.probeGroup.add(this.probeHitMesh);

    this.stage.scene.add(this.probeGroup);

    // Vertical drop-line & ground projection ring on optical bench
    const dropGeo = new THREE.CylinderGeometry(0.016, 0.016, FIELD_Y - TABLE_Y, 8);
    dropGeo.translate(0, (FIELD_Y - TABLE_Y) / 2, 0);
    this.probeDropLine = new THREE.Mesh(
      dropGeo,
      new THREE.MeshBasicMaterial({
        color: 0x059669,
        transparent: true,
        opacity: 0.45,
      })
    );
    this.stage.scene.add(this.probeDropLine);

    this.probeTableRing = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.22, 28),
      new THREE.MeshBasicMaterial({
        color: 0x059669,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    this.probeTableRing.rotation.x = -Math.PI / 2;
    this.stage.scene.add(this.probeTableRing);

    // Vertical pin & bead connecting probe to its live height on the 3D potential surface
    const pinGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 8);
    pinGeo.translate(0, 0.5, 0);
    this.probePhiPin = new THREE.Mesh(
      pinGeo,
      new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.42,
      })
    );
    this.probePhiBead = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x10b981,
        emissiveIntensity: 0.45,
        roughness: 0.25,
      })
    );
    this.stage.scene.add(this.probePhiPin, this.probePhiBead);

    // Sculpted 3D electric field / force vector arrow E at test charge +q
    this.fieldArrow = createSculptedArrow(0x059669);
    this.stage.scene.add(this.fieldArrow.group);
  }

  private clearFieldLines(): void {
    while (this.fieldLinesGroup.children.length > 0) {
      const child = this.fieldLinesGroup.children.pop()!;
      if (child instanceof THREE.Mesh && child.geometry !== this.chevronGeo) {
        child.geometry.dispose();
      }
    }
  }

  private rebuildFieldAndPotential(): void {
    const { mode, halfSpacing } = this.config;

    // Position source charges & update right charge polarity color
    const xW = physToWorldX(halfSpacing);
    this.leftChargeGroup.position.set(-xW, 0, 0);
    this.rightChargeGroup.position.set(xW, 0, 0);

    const rightHex = mode === 'opposite' ? 0x2563eb : 0xe11d48;
    this.rightChargeSphereMat.color.setHex(rightHex);
    this.rightChargeSphereMat.emissive.setHex(rightHex);
    this.rightChargeHaloMat.color.setHex(rightHex);

    // Skip heavy geometry rebuild if mode & halfSpacing didn't change
    if (this.builtMode === mode && Math.abs(this.builtHalfSpacing - halfSpacing) < 1e-5) {
      this.potentialGroup.visible = this.config.showPotential;
      this.fieldLinesGroup.visible = this.config.showFieldLines;
      return;
    }
    this.builtMode = mode;
    this.builtHalfSpacing = halfSpacing;

    // 1. Update 3D Electric Potential Surface phi(x, y) heights & vertex colors
    const posAttr = this.potentialGeo.attributes.position as THREE.BufferAttribute;
    const colAttr = this.potentialGeo.attributes.color as THREE.BufferAttribute;
    const cWarmHigh = new THREE.Color('#e11d48');
    const cWarmMid = new THREE.Color('#fb7185');
    const cZero = new THREE.Color('#f8fafc');
    const cCoolMid = new THREE.Color('#60a5fa');
    const cCoolLow = new THREE.Color('#1d4ed8');
    const tmpCol = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const px = vx / SCALE;
      const py = -vz / SCALE;

      const tel = evaluateField(px, py, halfSpacing, mode);
      const h = potentialToSurfaceHeight(tel.phi);
      posAttr.setY(i, h);

      const t = Math.tanh(tel.phi / 15.0);
      if (t >= 0) {
        if (t < 0.45) {
          tmpCol.lerpColors(cZero, cWarmMid, t / 0.45);
        } else {
          tmpCol.lerpColors(cWarmMid, cWarmHigh, (t - 0.45) / 0.55);
        }
      } else {
        const at = -t;
        if (at < 0.45) {
          tmpCol.lerpColors(cZero, cCoolMid, at / 0.45);
        } else {
          tmpCol.lerpColors(cCoolMid, cCoolLow, (at - 0.45) / 0.55);
        }
      }
      colAttr.setXYZ(i, tmpCol.r, tmpCol.g, tmpCol.b);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    this.potentialGeo.computeVertexNormals();
    this.potentialGroup.visible = this.config.showPotential;

    // 2. Rebuild 3D RK4 electric field lines & direction chevrons
    this.clearFieldLines();
    const lines = computeFieldLines(halfSpacing, mode);
    const dirVec = new THREE.Vector3();
    const quat = new THREE.Quaternion();

    for (const line of lines) {
      if (line.points.length < 2) continue;
      const curvePts = line.points.map(
        (p) => new THREE.Vector3(physToWorldX(p.x), FIELD_Y, physToWorldZ(p.y))
      );
      const curve = new THREE.CatmullRomCurve3(curvePts);
      const tubularSegments = Math.min(72, Math.max(12, Math.round(curvePts.length * 0.7)));
      const tubeGeo = new THREE.TubeGeometry(curve, tubularSegments, 0.02, 6, false);
      const tubeMesh = new THREE.Mesh(tubeGeo, this.fieldTubeMat);
      this.fieldLinesGroup.add(tubeMesh);

      for (const chev of line.chevrons) {
        const cone = new THREE.Mesh(this.chevronGeo, this.fieldChevronMat);
        cone.position.set(physToWorldX(chev.x), FIELD_Y, physToWorldZ(chev.y));
        dirVec.set(chev.dx, 0, -chev.dy).normalize();
        quat.setFromUnitVectors(this.upVec, dirVec);
        cone.quaternion.copy(quat);
        this.fieldLinesGroup.add(cone);
      }
    }
    this.fieldLinesGroup.visible = this.config.showFieldLines;
  }

  private syncProbeAndTelemetry(emitTelemetry: boolean): void {
    const { halfSpacing, mode, showPotential } = this.config;
    const clamped = clampProbePosition(this.config.probeX, this.config.probeY, halfSpacing);
    this.config.probeX = clamped.x;
    this.config.probeY = clamped.y;

    const tel = evaluateField(clamped.x, clamped.y, halfSpacing, mode);

    const pxW = physToWorldX(clamped.x);
    const pzW = physToWorldZ(clamped.y);
    this.probeGroup.position.set(pxW, FIELD_Y, pzW);

    // Ground projection line & ring on optical bench
    this.probeDropLine.position.set(pxW, TABLE_Y, pzW);
    this.probeTableRing.position.set(pxW, TABLE_Y + 0.012, pzW);

    // Potential surface indicator pin & bead
    const phiH = potentialToSurfaceHeight(tel.phi);
    const showPin = showPotential && Math.abs(phiH) > 0.06;
    this.probePhiPin.visible = showPin;
    this.probePhiBead.visible = showPotential;
    this.probePhiBead.position.set(pxW, FIELD_Y + phiH, pzW);
    if (showPin) {
      const yMin = Math.min(FIELD_Y, FIELD_Y + phiH);
      this.probePhiPin.position.set(pxW, yMin, pzW);
      this.probePhiPin.scale.set(1, Math.abs(phiH), 1);
    }

    // Sculpted 3D Electric Field Vector Arrow E (logarithmic scaling so arrow is readable everywhere)
    if (tel.eMag > 0.08) {
      const arrowLen = Math.min(2.35, 0.42 + 0.56 * Math.log1p(tel.eMag * 0.35));
      this.tmpV1.set(pxW, FIELD_Y, pzW);
      this.tmpV2.set(tel.ex, 0, -tel.ey).normalize();
      this.fieldArrow.setVector(this.tmpV1, this.tmpV2, arrowLen);
    } else {
      this.fieldArrow.setVisible(false);
    }

    if (emitTelemetry) {
      this.callbacks.onTelemetry(tel);
    }
  }

  private emitProjectedLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const xW = physToWorldX(this.config.halfSpacing);

    const leftCharge = projectWorldToScreen(
      this.tmpV1.set(-xW, FIELD_Y + 0.48, 0),
      cam,
      el
    );
    const rightCharge = projectWorldToScreen(
      this.tmpV1.set(xW, FIELD_Y + 0.48, 0),
      cam,
      el
    );

    const pxW = physToWorldX(this.config.probeX);
    const pzW = physToWorldZ(this.config.probeY);
    const probeBadge = projectWorldToScreen(
      this.tmpV1.set(pxW, FIELD_Y + 0.42, pzW),
      cam,
      el
    );

    const tel = evaluateField(
      this.config.probeX,
      this.config.probeY,
      this.config.halfSpacing,
      this.config.mode
    );
    let fieldVecLabel: ProjectedPoint = { x: 0, y: 0, visible: false };
    if (tel.eMag > 0.08) {
      const arrowLen = Math.min(2.35, 0.42 + 0.56 * Math.log1p(tel.eMag * 0.35));
      const invM = 1 / tel.eMag;
      fieldVecLabel = projectWorldToScreen(
        this.tmpV1.set(
          pxW + tel.ex * invM * (arrowLen + 0.26),
          FIELD_Y + 0.08,
          pzW - tel.ey * invM * (arrowLen + 0.26)
        ),
        cam,
        el
      );
    }

    this.callbacks.onLabels({
      leftCharge,
      rightCharge,
      probeBadge,
      fieldVecLabel,
    });
  }

  public updateConfig(next: DualChargeConfig): void {
    this.config = { ...next };
    this.rebuildFieldAndPotential();
    this.syncProbeAndTelemetry(true);
  }

  public setCameraPreset(presetId: DualChargeCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private updateHoverVisuals(): void {
    const active = this.isDraggingProbe || this.isHoveringProbe;
    this.probeSphereMat.emissiveIntensity = active ? 0.68 : 0.36;
    const dom = this.stage.renderer.domElement;
    if (this.isDraggingProbe) {
      dom.style.cursor = 'grabbing';
    } else if (this.isHoveringProbe) {
      dom.style.cursor = 'grab';
    } else {
      dom.style.cursor = 'default';
    }
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitProbe(e: PointerEvent): boolean {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.probeHitMesh, false);
    return hits.length > 0;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    if (this.hitProbe(e)) {
      this.isDraggingProbe = true;
      this.cameraRig.setEnabled(false);
      this.updateHoverVisuals();
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isDraggingProbe && this.pointerDownOnCanvas) {
      this.updatePointerNDC(e);
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHitPoint)) {
        const rawX = this.dragHitPoint.x / SCALE;
        const rawY = -this.dragHitPoint.z / SCALE;
        const clamped = clampProbePosition(rawX, rawY, this.config.halfSpacing);
        this.config.probeX = clamped.x;
        this.config.probeY = clamped.y;
        this.syncProbeAndTelemetry(true);
        this.callbacks.onProbeDrag(clamped.x, clamped.y);
      }
      return;
    }

    // Hover feedback
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;
    const hit = inside && this.hitProbe(e);
    if (hit !== this.isHoveringProbe) {
      this.isHoveringProbe = hit;
      this.updateHoverVisuals();
    }
  };

  private handlePointerUp = (): void => {
    this.pointerDownOnCanvas = false;
    if (this.isDraggingProbe) {
      this.isDraggingProbe = false;
      this.cameraRig.setEnabled(true);
      this.updateHoverVisuals();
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
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsed += dt;

    // Gentle breathing pulse on probe halo
    const pulse = 1 + 0.06 * Math.sin(this.elapsed * 3.2);
    this.probeGroup.children[1]?.scale.setScalar(pulse);

    this.cameraRig.update(dt);
    this.emitProjectedLabels();
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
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

    this.clearFieldLines();
    this.chevronGeo.dispose();
    this.fieldTubeMat.dispose();
    this.fieldChevronMat.dispose();
    this.potentialGeo.dispose();

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
