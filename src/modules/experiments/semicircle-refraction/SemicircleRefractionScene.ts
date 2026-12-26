import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  clampIncidentAngleDeg,
  solveSemicircleRefraction,
} from './physics';
import {
  createNameplateTexture,
  createOpticalDialTexture,
} from './textures';
import {
  R_DISC,
  R_GLASS,
  RaySolution,
  SEMICIRCLE_CAMERA_PRESETS,
  SemicircleCameraPresetId,
  SemicircleRefractionConfig,
  SemicircleRefractionTelemetry,
} from './types';

const DISC_Y = 0.48;
const GLASS_H = 0.56;
const BEAM_Y = DISC_Y + GLASS_H * 0.5;
const R_TRACK = 3.5;
const R_EMITTER_TIP = 3.04;
const R_RAY_LEN = R_DISC - 0.06;

const UP_AXIS = new THREE.Vector3(0, 1, 0);

interface BeamChannelMeshes {
  group: THREE.Group;
  incCore: THREE.Mesh;
  incGlow: THREE.Mesh;
  reflCore: THREE.Mesh;
  reflGlow: THREE.Mesh;
  refrCore: THREE.Mesh;
  refrGlow: THREE.Mesh;
  incCoreMat: THREE.MeshBasicMaterial;
  incGlowMat: THREE.MeshBasicMaterial;
  reflCoreMat: THREE.MeshBasicMaterial;
  reflGlowMat: THREE.MeshBasicMaterial;
  refrCoreMat: THREE.MeshBasicMaterial;
  refrGlowMat: THREE.MeshBasicMaterial;
}

export interface SemicircleRefractionLabels {
  incidentLabel: ProjectedPoint;
  reflectedLabel: ProjectedPoint;
  refractedLabel: ProjectedPoint;
  criticalLabel: ProjectedPoint;
}

export interface SemicircleRefractionCallbacks {
  onTelemetry: (telemetry: SemicircleRefractionTelemetry) => void;
  onLabels: (labels: SemicircleRefractionLabels) => void;
  onConfigDrag: (patch: Partial<SemicircleRefractionConfig>) => void;
}

function createBeamChannel(hexColor: string, coreHex: string): BeamChannelMeshes {
  const group = new THREE.Group();
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 16, 1, false);

  const incCoreMat = new THREE.MeshBasicMaterial({
    color: coreHex,
    transparent: true,
    opacity: 0.96,
    toneMapped: false,
  });
  const incGlowMat = new THREE.MeshBasicMaterial({
    color: hexColor,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    toneMapped: false,
  });

  const reflCoreMat = new THREE.MeshBasicMaterial({
    color: coreHex,
    transparent: true,
    opacity: 0.5,
    toneMapped: false,
  });
  const reflGlowMat = new THREE.MeshBasicMaterial({
    color: hexColor,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    toneMapped: false,
  });

  const refrCoreMat = new THREE.MeshBasicMaterial({
    color: coreHex,
    transparent: true,
    opacity: 0.9,
    toneMapped: false,
  });
  const refrGlowMat = new THREE.MeshBasicMaterial({
    color: hexColor,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    toneMapped: false,
  });

  const incCore = new THREE.Mesh(unitCyl, incCoreMat);
  const incGlow = new THREE.Mesh(unitCyl, incGlowMat);
  const reflCore = new THREE.Mesh(unitCyl, reflCoreMat);
  const reflGlow = new THREE.Mesh(unitCyl, reflGlowMat);
  const refrCore = new THREE.Mesh(unitCyl, refrCoreMat);
  const refrGlow = new THREE.Mesh(unitCyl, refrGlowMat);

  group.add(incGlow, incCore, reflGlow, reflCore, refrGlow, refrCore);

  return {
    group,
    incCore,
    incGlow,
    reflCore,
    reflGlow,
    refrCore,
    refrGlow,
    incCoreMat,
    incGlowMat,
    reflCoreMat,
    reflGlowMat,
    refrCoreMat,
    refrGlowMat,
  };
}

function positionBeamCylinder(
  mesh: THREE.Mesh,
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number
): void {
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = dir.length();
  if (len < 1e-5) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  mesh.position.copy(start).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(UP_AXIS, dir.normalize());
  mesh.scale.set(radius, len, radius);
}

/**
 * Builds a flat arc ribbon in XZ plane at y = 0.
 * Angles are measured from +X counter-clockwise in standard math,
 * so we convert our dial angle (measured from -Z or +Z) carefully.
 */
function buildDialArcGeometry(
  innerR: number,
  outerR: number,
  startAngleFromX: number,
  sweepAngle: number,
  segments = 48
): THREE.BufferGeometry {
  const safeSweep = Math.max(0.005, Math.abs(sweepAngle));
  const segs = Math.max(8, Math.round((safeSweep / (Math.PI / 2)) * segments));
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = startAngleFromX + t * sweepAngle;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // In XZ plane: x = r * cos(a), z = r * sin(a)
    positions.push(innerR * ca, 0, innerR * sa);
    positions.push(outerR * ca, 0, outerR * sa);
  }

  for (let i = 0; i < segs; i++) {
    const base = i * 2;
    indices.push(base, base + 1, base + 2);
    indices.push(base + 1, base + 3, base + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class SemicircleRefractionScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private config: SemicircleRefractionConfig;
  private callbacks: SemicircleRefractionCallbacks;

  // Draggable laser pointer assembly
  private laserAssembly = new THREE.Group();
  private laserHitbox!: THREE.Mesh;
  private laserHoverHaloMat!: THREE.MeshBasicMaterial;
  private laserEmitterMat!: THREE.MeshStandardMaterial;
  private laserCollarMat!: THREE.MeshStandardMaterial;

  // Beam channels (primary red, dual-mode red & violet)
  private primaryBeam!: BeamChannelMeshes;
  private dualRedBeam!: BeamChannelMeshes;
  private dualVioletBeam!: BeamChannelMeshes;

  // Center impact halo ring at origin O
  private impactHaloMesh!: THREE.Mesh;
  private impactHaloMat!: THREE.MeshBasicMaterial;
  private impactCoreMesh!: THREE.Mesh;
  private impactCoreMat!: THREE.MeshBasicMaterial;

  // Dynamic dial markers (critical angle C arc & radial lines, angle i/i'/r arcs)
  private criticalArcMesh!: THREE.Mesh;
  private criticalLineMesh!: THREE.Mesh;
  private criticalRedLineMesh!: THREE.Mesh;
  private criticalVioletLineMesh!: THREE.Mesh;
  private incArcMesh!: THREE.Mesh;
  private reflArcMesh!: THREE.Mesh;
  private refrArcMesh!: THREE.Mesh;

  // Pointer drag state (strict pointerDownOnCanvas guard)
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BEAM_Y);
  private dragHitPoint = new THREE.Vector3();
  private pointerDownOnCanvas = false;
  private isDraggingLaser = false;
  private isHoveringLaser = false;
  private activePointerId: number | null = null;

  // Animation loop
  private rafId = 0;
  private elapsed = 0;
  private lastTs = 0;
  private resizeObserver: ResizeObserver;

  // Reusable projection anchor vectors
  private tmpIncAnchor = new THREE.Vector3();
  private tmpReflAnchor = new THREE.Vector3();
  private tmpRefrAnchor = new THREE.Vector3();
  private tmpCritAnchor = new THREE.Vector3();
  private lastTelemetry: SemicircleRefractionTelemetry;

  constructor(
    container: HTMLElement,
    initialConfig: SemicircleRefractionConfig,
    callbacks: SemicircleRefractionCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.lastTelemetry = solveSemicircleRefraction(this.config);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 10,
    });

    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      SEMICIRCLE_CAMERA_PRESETS,
      'oblique',
      {
        minDistance: 3.4,
        maxDistance: 22,
        minPolarAngle: 0.04,
        maxPolarAngle: Math.PI * 0.485,
        minHorizontalHalfSpan: 4.1,
      }
    );

    this.buildApparatus(maxAniso);
    this.applyConfigToScene(true);

    this.bindPointerEvents();
    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.lastTs = performance.now();
    this.animate(this.lastTs);
  }

  private buildApparatus(maxAniso: number): void {
    const { scene } = this.stage;

    const anodizedDark = new THREE.MeshStandardMaterial({
      color: '#252c38',
      roughness: 0.36,
      metalness: 0.65,
    });
    const brushedAluminum = new THREE.MeshStandardMaterial({
      color: '#cfd6e0',
      roughness: 0.28,
      metalness: 0.72,
    });
    const satinSteel = new THREE.MeshStandardMaterial({
      color: '#9aa5b4',
      roughness: 0.24,
      metalness: 0.82,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#1e242e',
      roughness: 0.88,
      metalness: 0.05,
    });

    // 1. Machined circular pedestal base + front nameplate housing
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(R_DISC + 0.16, R_DISC + 0.26, 0.34, 72),
      brushedAluminum
    );
    pedestal.position.set(0, 0.06 + 0.17, 0);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    // 4 rubber feet under pedestal
    const footGeo = new THREE.CylinderGeometry(0.24, 0.26, 0.06, 20);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      const foot = new THREE.Mesh(footGeo, rubberMat);
      foot.position.set(Math.cos(a) * 2.65, 0.03, Math.sin(a) * 2.65);
      foot.castShadow = true;
      scene.add(foot);
    }

    // Front anodized nameplate block strictly at +Z edge (clears optical disc & track)
    const blockW = 2.66;
    const blockH = 0.36;
    const blockD = 0.65;
    const plaqueBlock = new THREE.Mesh(
      new RoundedBoxGeometry(blockW, blockH, blockD, 3, 0.04),
      anodizedDark
    );
    plaqueBlock.position.set(0, 0.06 + blockH / 2, R_DISC + 0.18);
    plaqueBlock.castShadow = true;
    plaqueBlock.receiveShadow = true;
    scene.add(plaqueBlock);

    // Strict 1:1 aspect ratio front nameplate plaque (ONLY apparatus title)
    const plaqueW = 2.42;
    const plaqueH = 0.28;
    const plaqueTex = createNameplateTexture(plaqueW, plaqueH, maxAniso);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.36,
        metalness: 0.25,
      })
    );
    plaque.position.set(0, 0.06 + blockH / 2, R_DISC + 0.18 + blockD / 2 + 0.005);
    scene.add(plaque);

    // 2. Optical Protractor Disc (光具盘) with 2K 1:1 graduated dial
    const discRim = new THREE.Mesh(
      new THREE.CylinderGeometry(R_DISC + 0.08, R_DISC + 0.11, 0.09, 96),
      anodizedDark
    );
    discRim.position.set(0, DISC_Y - 0.06, 0);
    discRim.castShadow = true;
    discRim.receiveShadow = true;
    scene.add(discRim);

    const dialTex = createOpticalDialTexture(maxAniso);
    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(R_DISC, 128),
      new THREE.MeshStandardMaterial({
        map: dialTex,
        roughness: 0.62,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      })
    );
    dialFace.rotation.x = -Math.PI / 2;
    dialFace.position.set(0, DISC_Y, 0);
    dialFace.receiveShadow = true;
    scene.add(dialFace);

    // 3. Circular Laser Guide Track Rail around optical disc
    const trackRing = new THREE.Mesh(
      new THREE.TorusGeometry(R_TRACK, 0.055, 16, 120),
      satinSteel
    );
    trackRing.rotation.x = Math.PI / 2;
    trackRing.position.set(0, DISC_Y - 0.04, 0);
    trackRing.castShadow = true;
    scene.add(trackRing);

    // 4 radial struts anchoring the circular track to the pedestal
    const strutGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.38, 12);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + Math.PI / 6;
      const strut = new THREE.Mesh(strutGeo, anodizedDark);
      strut.rotation.z = Math.PI / 2;
      strut.rotation.y = -a;
      const rMid = (R_DISC + 0.1 + R_TRACK) / 2;
      strut.position.set(Math.cos(a) * rMid, DISC_Y - 0.06, Math.sin(a) * rMid);
      scene.add(strut);
    }

    // 4. Semicircular Optical Glass Block (centered strictly at O, flat face on X, curved side in -Z)
    const semiShape = new THREE.Shape();
    semiShape.absarc(0, 0, R_GLASS, 0, Math.PI, false);
    semiShape.closePath();

    const glassGeo = new THREE.ExtrudeGeometry(semiShape, {
      depth: GLASS_H,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 3,
      curveSegments: 72,
    });

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#cbeaff',
      roughness: 0.04,
      metalness: 0.02,
      transparent: true,
      opacity: 0.36,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const glassBlock = new THREE.Mesh(glassGeo, glassMat);
    glassBlock.rotation.x = -Math.PI / 2;
    glassBlock.position.set(0, DISC_Y + 0.014, 0);
    scene.add(glassBlock);

    // Crisp polished glass top & bottom edge outlines so boundaries read effortlessly
    const edgeMat = new THREE.LineBasicMaterial({
      color: '#0284c7',
      transparent: true,
      opacity: 0.52,
    });
    const edgePts: THREE.Vector3[] = [];
    const arcSegs = 64;
    for (let i = 0; i <= arcSegs; i++) {
      const a = (i / arcSegs) * Math.PI;
      edgePts.push(new THREE.Vector3(Math.cos(a) * R_GLASS, 0, -Math.sin(a) * R_GLASS));
    }
    edgePts.push(new THREE.Vector3(R_GLASS, 0, 0));
    const outlineGeo = new THREE.BufferGeometry().setFromPoints(edgePts);
    const topOutline = new THREE.Line(outlineGeo, edgeMat);
    topOutline.position.y = DISC_Y + GLASS_H + 0.026;
    const bottomOutline = new THREE.Line(outlineGeo, edgeMat);
    bottomOutline.position.y = DISC_Y + 0.008;
    scene.add(topOutline, bottomOutline);

    // Subtle frosted-cyan vertical corner posts at (-R_GLASS, 0) and (+R_GLASS, 0)
    const cornerPostGeo = new THREE.CylinderGeometry(0.012, 0.012, GLASS_H, 10);
    const cornerMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.55,
    });
    [-R_GLASS, R_GLASS].forEach((cx) => {
      const post = new THREE.Mesh(cornerPostGeo, cornerMat);
      post.position.set(cx, DISC_Y + GLASS_H / 2 + 0.014, 0);
      scene.add(post);
    });

    // 5. Dynamic Critical-Angle C Arc & Radial Markers on Dial Surface
    this.criticalArcMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: '#e11d48',
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.criticalArcMesh.position.y = DISC_Y + 0.006;
    scene.add(this.criticalArcMesh);

    const makeRadialMarker = (color: string, thickness: number, opacity: number) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(thickness, 0.008, R_DISC * 0.94),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthWrite: false,
        })
      );
      mesh.position.y = DISC_Y + 0.008;
      scene.add(mesh);
      return mesh;
    };

    this.criticalLineMesh = makeRadialMarker('#e11d48', 0.026, 0.85);
    this.criticalRedLineMesh = makeRadialMarker('#ef4444', 0.022, 0.78);
    this.criticalVioletLineMesh = makeRadialMarker('#7c3aed', 0.022, 0.82);

    // 6. Dynamic Angle Arcs (i, i', r) on Dial Surface
    this.incArcMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.incArcMesh.position.y = DISC_Y + 0.009;
    scene.add(this.incArcMesh);

    this.reflArcMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.reflArcMesh.position.y = DISC_Y + 0.009;
    scene.add(this.reflArcMesh);

    this.refrArcMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: '#0284c7',
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.refrArcMesh.position.y = DISC_Y + 0.009;
    scene.add(this.refrArcMesh);

    // 7. Directly 3D-Draggable Laser Pointer Assembly (glides along circular track)
    this.laserCollarMat = new THREE.MeshStandardMaterial({
      color: '#cfa34e',
      roughness: 0.26,
      metalness: 0.84,
      emissive: new THREE.Color('#000000'),
    });

    // Track carriage saddle
    const carriageBase = new THREE.Mesh(
      new RoundedBoxGeometry(0.36, 0.22, 0.42, 3, 0.03),
      anodizedDark
    );
    carriageBase.position.set(0, -0.32, 0);
    carriageBase.castShadow = true;
    this.laserAssembly.add(carriageBase);

    // Vertical stem from carriage to laser barrel
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.075, 0.3, 18),
      satinSteel
    );
    stem.position.set(0, -0.15, 0);
    stem.castShadow = true;
    this.laserAssembly.add(stem);

    // Main laser pointer barrel (oriented along +Z in local space -> points toward O via lookAt)
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.13, 0.88, 28),
      anodizedDark
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, 0.02);
    barrel.castShadow = true;
    this.laserAssembly.add(barrel);

    // Brass focus collar + knurled grip ring
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.132, 0.14, 28),
      this.laserCollarMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0, 0.34);
    this.laserAssembly.add(collar);

    const rearCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.11, 0.12, 24),
      satinSteel
    );
    rearCap.rotation.x = Math.PI / 2;
    rearCap.position.set(0, 0, -0.44);
    this.laserAssembly.add(rearCap);

    // Glowing laser emitter lens at +Z tip
    this.laserEmitterMat = new THREE.MeshStandardMaterial({
      color: '#ff3b30',
      emissive: new THREE.Color('#ef4444'),
      emissiveIntensity: 2.2,
      roughness: 0.1,
      metalness: 0.1,
    });
    const emitterLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.04, 24),
      this.laserEmitterMat
    );
    emitterLens.rotation.x = Math.PI / 2;
    emitterLens.position.set(0, 0, 0.46);
    this.laserAssembly.add(emitterLens);

    // Interactive hover/grab halo ring around laser pointer
    this.laserHoverHaloMat = new THREE.MeshBasicMaterial({
      color: '#3b82f6',
      transparent: true,
      opacity: 0,
    });
    const hoverHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.02, 12, 40),
      this.laserHoverHaloMat
    );
    hoverHalo.position.set(0, 0, 0.08);
    this.laserAssembly.add(hoverHalo);

    // Generous invisible hitbox for effortless mouse/touch grabbing
    this.laserHitbox = new THREE.Mesh(
      new THREE.SphereGeometry(0.58, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.laserHitbox.position.set(0, -0.06, 0.02);
    this.laserAssembly.add(this.laserHitbox);

    scene.add(this.laserAssembly);

    // 8. Glowing 3D Laser Beam Channels
    this.primaryBeam = createBeamChannel('#ef4444', '#fff1f2');
    this.dualRedBeam = createBeamChannel('#ef4444', '#ffe4e6');
    this.dualVioletBeam = createBeamChannel('#8b5cf6', '#f3e8ff');
    scene.add(this.primaryBeam.group, this.dualRedBeam.group, this.dualVioletBeam.group);

    // 9. Subtle Glowing Hit-Spot & Halo Ring at Origin O on Flat Interface
    this.impactHaloMat = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.impactHaloMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.055, 0.125, 36),
      this.impactHaloMat
    );
    this.impactHaloMesh.position.set(0, BEAM_Y, 0.004);
    scene.add(this.impactHaloMesh);

    this.impactCoreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    this.impactCoreMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 20, 20),
      this.impactCoreMat
    );
    this.impactCoreMesh.position.set(0, BEAM_Y, 0);
    scene.add(this.impactCoreMesh);
  }

  public updateConfig(next: SemicircleRefractionConfig): void {
    this.config = { ...next };
    this.applyConfigToScene(true);
  }

  private positionRadialLine(mesh: THREE.Mesh, angleRad: number): void {
    const len = R_DISC * 0.94;
    const sinA = Math.sin(angleRad);
    const cosA = Math.cos(angleRad);
    // Pointing into (-X, -Z) incident quadrant on the glass side
    mesh.position.set((-sinA * len) / 2, DISC_Y + 0.008, (-cosA * len) / 2);
    mesh.rotation.y = angleRad;
  }

  private updateBeamChannelGeometry(
    channel: BeamChannelMeshes,
    sol: RaySolution,
    yOffset: number
  ): void {
    const y = BEAM_Y + yOffset;
    const iRad = THREE.MathUtils.degToRad(sol.incidentAngleDeg);
    const origin = new THREE.Vector3(0, y, 0);

    const isGlassToAir = this.config.mode === 'glass-to-air';
    const zIncSign = isGlassToAir ? -1 : 1;
    const zRefrSign = isGlassToAir ? 1 : -1;

    // Incident beam: from laser emitter tip to O
    const incStart = new THREE.Vector3(
      -Math.sin(iRad) * R_EMITTER_TIP,
      y,
      zIncSign * Math.cos(iRad) * R_EMITTER_TIP
    );
    positionBeamCylinder(channel.incCore, incStart, origin, 0.017);
    positionBeamCylinder(channel.incGlow, incStart, origin, 0.048);

    // Reflected beam: from O to disc edge, brightness driven by Fresnel R
    const reflEnd = new THREE.Vector3(
      Math.sin(iRad) * R_RAY_LEN,
      y,
      zIncSign * Math.cos(iRad) * R_RAY_LEN
    );
    // Perceptual boost so weak 4% reflection is still faintly visible like in a dark lab,
    // while rising sharply to 100% brilliance near/above critical angle C
    const rVis = Math.pow(sol.reflectanceR, 0.42);
    channel.reflCoreMat.opacity = 0.14 + 0.86 * rVis;
    channel.reflGlowMat.opacity = 0.04 + 0.36 * rVis;
    const reflCoreR = 0.01 + 0.008 * rVis;
    const reflGlowR = 0.022 + 0.03 * rVis;
    positionBeamCylinder(channel.reflCore, origin, reflEnd, reflCoreR);
    positionBeamCylinder(channel.reflGlow, origin, reflEnd, reflGlowR);

    // Refracted beam: disappears completely on TIR
    if (sol.isTIR || sol.refractedAngleDeg === null) {
      channel.refrCore.visible = false;
      channel.refrGlow.visible = false;
    } else {
      const rRad = THREE.MathUtils.degToRad(sol.refractedAngleDeg);
      const refrEnd = new THREE.Vector3(
        Math.sin(rRad) * R_RAY_LEN,
        y,
        zRefrSign * Math.cos(rRad) * R_RAY_LEN
      );
      const tVis = Math.pow(sol.transmittanceT, 0.45);
      channel.refrCoreMat.opacity = 0.12 + 0.86 * tVis;
      channel.refrGlowMat.opacity = 0.04 + 0.32 * tVis;
      const refrCoreR = 0.01 + 0.008 * tVis;
      const refrGlowR = 0.022 + 0.026 * tVis;
      positionBeamCylinder(channel.refrCore, origin, refrEnd, refrCoreR);
      positionBeamCylinder(channel.refrGlow, origin, refrEnd, refrGlowR);
    }
  }

  private replaceGeometry(mesh: THREE.Mesh, nextGeo: THREE.BufferGeometry): void {
    mesh.geometry.dispose();
    mesh.geometry = nextGeo;
  }

  private applyConfigToScene(emitTelemetry: boolean): void {
    const telemetry = solveSemicircleRefraction(this.config);
    this.lastTelemetry = telemetry;

    const isGlassToAir = this.config.mode === 'glass-to-air';
    const iRad = THREE.MathUtils.degToRad(this.config.incidentAngleDeg);
    const zIncSign = isGlassToAir ? -1 : 1;

    // 1. Position and aim draggable laser pointer strictly along radius toward O
    const lx = -Math.sin(iRad) * R_TRACK;
    const lz = zIncSign * Math.cos(iRad) * R_TRACK;
    this.laserAssembly.position.set(lx, BEAM_Y, lz);
    this.laserAssembly.lookAt(0, BEAM_Y, 0);

    // Emitter color tint (crimson-red in single mode, warm-magenta blend in dual-color mode)
    const emitterHex = this.config.dualColor ? '#d946ef' : '#ef4444';
    this.laserEmitterMat.color.set(emitterHex);
    this.laserEmitterMat.emissive.set(emitterHex);
    this.impactHaloMat.color.set(emitterHex);

    // 2. Update 3D laser beam channels
    this.primaryBeam.group.visible = !this.config.dualColor;
    this.dualRedBeam.group.visible = this.config.dualColor;
    this.dualVioletBeam.group.visible = this.config.dualColor;

    if (this.config.dualColor) {
      this.updateBeamChannelGeometry(this.dualRedBeam, telemetry.red, 0.024);
      this.updateBeamChannelGeometry(this.dualVioletBeam, telemetry.violet, -0.024);
    } else {
      this.updateBeamChannelGeometry(this.primaryBeam, telemetry.primary, 0);
    }

    // 3. Critical-angle C arc & radial marker lines on dial (visible in glass-to-air mode)
    const critRad = THREE.MathUtils.degToRad(telemetry.primary.criticalAngleDeg);
    this.criticalArcMesh.visible = isGlassToAir;
    this.criticalLineMesh.visible = isGlassToAir && !this.config.dualColor;
    this.criticalRedLineMesh.visible = isGlassToAir && this.config.dualColor;
    this.criticalVioletLineMesh.visible = isGlassToAir && this.config.dualColor;

    if (isGlassToAir) {
      // -Z axis is at angle -PI/2 in XZ (x = cos a, z = sin a).
      // Sweeping into (-X, -Z) decreases angle from -PI/2 to -PI/2 - critRad.
      this.replaceGeometry(
        this.criticalArcMesh,
        buildDialArcGeometry(R_DISC * 0.72, R_DISC * 0.77, -Math.PI / 2, -critRad)
      );
      this.positionRadialLine(this.criticalLineMesh, critRad);

      if (this.config.dualColor) {
        this.positionRadialLine(
          this.criticalRedLineMesh,
          THREE.MathUtils.degToRad(telemetry.red.criticalAngleDeg)
        );
        this.positionRadialLine(
          this.criticalVioletLineMesh,
          THREE.MathUtils.degToRad(telemetry.violet.criticalAngleDeg)
        );
      }
    }

    // 4. Live angle arcs i, i', r on dial surface
    if (iRad > 0.02) {
      this.incArcMesh.visible = true;
      this.reflArcMesh.visible = true;
      if (isGlassToAir) {
        // Normal -Z is -PI/2; incident in (-X,-Z) sweeps -iRad; reflected in (+X,-Z) sweeps +iRad
        this.replaceGeometry(
          this.incArcMesh,
          buildDialArcGeometry(0.86, 1.02, -Math.PI / 2, -iRad)
        );
        this.replaceGeometry(
          this.reflArcMesh,
          buildDialArcGeometry(0.86, 1.02, -Math.PI / 2, iRad)
        );
      } else {
        // Normal +Z is +PI/2; incident in (-X,+Z) sweeps +iRad; reflected in (+X,+Z) sweeps -iRad
        this.replaceGeometry(
          this.incArcMesh,
          buildDialArcGeometry(0.86, 1.02, Math.PI / 2, iRad)
        );
        this.replaceGeometry(
          this.reflArcMesh,
          buildDialArcGeometry(0.86, 1.02, Math.PI / 2, -iRad)
        );
      }
    } else {
      this.incArcMesh.visible = false;
      this.reflArcMesh.visible = false;
    }

    const activeRefrDeg = this.config.dualColor
      ? telemetry.red.refractedAngleDeg
      : telemetry.primary.refractedAngleDeg;
    if (activeRefrDeg !== null && activeRefrDeg > 1.2) {
      const rRad = THREE.MathUtils.degToRad(activeRefrDeg);
      this.refrArcMesh.visible = true;
      if (isGlassToAir) {
        // Refracted ray in (+X, +Z), normal +Z is +PI/2, sweeps -rRad toward +X
        this.replaceGeometry(
          this.refrArcMesh,
          buildDialArcGeometry(0.92, 1.08, Math.PI / 2, -rRad)
        );
      } else {
        // Refracted ray in (+X, -Z), normal -Z is -PI/2, sweeps +rRad toward +X
        this.replaceGeometry(
          this.refrArcMesh,
          buildDialArcGeometry(0.92, 1.08, -Math.PI / 2, rRad)
        );
      }
    } else {
      this.refrArcMesh.visible = false;
    }

    if (emitTelemetry) {
      this.callbacks.onTelemetry(telemetry);
    }
  }

  public setCameraPreset(presetId: SemicircleCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTestLaser(e: PointerEvent): boolean {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.laserHitbox, false);
    return hits.length > 0;
  }

  private setHoverVisual(active: boolean): void {
    this.isHoveringLaser = active;
    this.laserHoverHaloMat.opacity = this.isDraggingLaser ? 0.9 : active ? 0.5 : 0;
    this.laserCollarMat.emissive.set(
      this.isDraggingLaser ? '#3b2806' : active ? '#1e1404' : '#000000'
    );
    this.stage.renderer.domElement.style.cursor = this.isDraggingLaser
      ? 'grabbing'
      : active
        ? 'grab'
        : 'default';
  }

  private updateAngleFromPointer(e: PointerEvent): void {
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    if (!this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHitPoint)) {
      return;
    }

    const hx = this.dragHitPoint.x;
    const hz = this.dragHitPoint.z;
    const isGlassToAir = this.config.mode === 'glass-to-air';

    const ax = Math.max(0, -hx);
    const az = isGlassToAir ? Math.max(0.001, -hz) : Math.max(0.001, hz);
    const nextAngle = clampIncidentAngleDeg(THREE.MathUtils.radToDeg(Math.atan2(ax, az)));

    if (Math.abs(nextAngle - this.config.incidentAngleDeg) >= 0.05) {
      this.config.incidentAngleDeg = nextAngle;
      this.applyConfigToScene(true);
      this.callbacks.onConfigDrag({ incidentAngleDeg: nextAngle });
    }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;

    if (this.hitTestLaser(e)) {
      this.isDraggingLaser = true;
      this.activePointerId = e.pointerId;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
      this.setHoverVisual(true);
      this.updateAngleFromPointer(e);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isDraggingLaser && e.pointerId === this.activePointerId) {
      this.updateAngleFromPointer(e);
      return;
    }

    if (!this.pointerDownOnCanvas) {
      const hit = this.hitTestLaser(e);
      if (hit !== this.isHoveringLaser) {
        this.setHoverVisual(hit);
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    if (this.isDraggingLaser && e.pointerId === this.activePointerId) {
      this.isDraggingLaser = false;
      this.activePointerId = null;
      this.cameraRig.setEnabled(true);
      try {
        this.stage.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture already ended
      }
      this.setHoverVisual(this.hitTestLaser(e));
    }
  };

  private bindPointerEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  private emitProjectedLabels(): void {
    const isGlassToAir = this.config.mode === 'glass-to-air';
    const zIncSign = isGlassToAir ? -1 : 1;
    const zRefrSign = isGlassToAir ? 1 : -1;

    const iRad = THREE.MathUtils.degToRad(Math.max(8, this.config.incidentAngleDeg));
    const halfI = iRad * 0.5;
    const rLabel = 1.48;

    this.tmpIncAnchor.set(
      -Math.sin(halfI) * rLabel,
      BEAM_Y + 0.14,
      zIncSign * Math.cos(halfI) * rLabel
    );
    this.tmpReflAnchor.set(
      Math.sin(halfI) * rLabel,
      BEAM_Y + 0.14,
      zIncSign * Math.cos(halfI) * rLabel
    );

    const activeRefrDeg = this.config.dualColor
      ? (this.lastTelemetry.red.refractedAngleDeg ?? this.lastTelemetry.violet.refractedAngleDeg)
      : this.lastTelemetry.primary.refractedAngleDeg;

    let refractedLabel: ProjectedPoint = { x: 0, y: 0, visible: false };
    if (activeRefrDeg !== null) {
      const halfR = THREE.MathUtils.degToRad(Math.max(8, activeRefrDeg)) * 0.5;
      this.tmpRefrAnchor.set(
        Math.sin(halfR) * 1.56,
        BEAM_Y + 0.14,
        zRefrSign * Math.cos(halfR) * 1.56
      );
      refractedLabel = projectWorldToScreen(
        this.tmpRefrAnchor,
        this.stage.camera,
        this.container
      );
    } else if (isGlassToAir) {
      // Show "全反射" badge cleanly on the air side near O
      this.tmpRefrAnchor.set(0.95, BEAM_Y + 0.12, 0.95);
      refractedLabel = projectWorldToScreen(
        this.tmpRefrAnchor,
        this.stage.camera,
        this.container
      );
    }

    let criticalLabel: ProjectedPoint = { x: 0, y: 0, visible: false };
    if (isGlassToAir) {
      const critRad = THREE.MathUtils.degToRad(this.lastTelemetry.primary.criticalAngleDeg);
      this.tmpCritAnchor.set(
        -Math.sin(critRad) * (R_DISC * 0.88),
        DISC_Y + 0.16,
        -Math.cos(critRad) * (R_DISC * 0.88)
      );
      criticalLabel = projectWorldToScreen(
        this.tmpCritAnchor,
        this.stage.camera,
        this.container
      );
    }

    this.callbacks.onLabels({
      incidentLabel: projectWorldToScreen(
        this.tmpIncAnchor,
        this.stage.camera,
        this.container
      ),
      reflectedLabel: projectWorldToScreen(
        this.tmpReflAnchor,
        this.stage.camera,
        this.container
      ),
      refractedLabel,
      criticalLabel,
    });
  }

  private animate = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.elapsed += dt;

    // Subtle breathing glow on origin O impact halo
    const pulse = 1 + 0.08 * Math.sin(this.elapsed * 4.2);
    this.impactHaloMesh.scale.set(pulse, pulse, 1);

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitProjectedLabels();
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
