import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  computeHohmannParams,
  EARTH_VIS_RADIUS,
  evaluateSatelliteState,
  getSimulationDuration,
  physicalToVisualRadius,
  visualToPhysicalRadius,
} from './physics';
import {
  createAtmosphereHaloTexture,
  createEarthTexture,
  createNameplateTexture,
  createOrbitalPedestalDialTexture,
  createSolarPanelTexture,
} from './textures';
import {
  GEO_REF_RATIO,
  LEO_REF_RATIO,
  SATELLITE_CAMERA_PRESETS,
  SatelliteCameraPresetId,
  SatelliteConfig,
  SatelliteTelemetry,
} from './types';

export interface SatelliteLabelAnchors {
  activeSat: ProjectedPoint;
  velVec: ProjectedPoint;
  gravVec: ProjectedPoint;
  leoRef: ProjectedPoint;
  geoRef: ProjectedPoint;
  perigee: ProjectedPoint;
  apogee: ProjectedPoint;
}

export interface SatelliteSceneCallbacks {
  onTelemetry: (telemetry: SatelliteTelemetry) => void;
  onLabels: (labels: SatelliteLabelAnchors) => void;
  onConfigPatch: (patch: Partial<SatelliteConfig>) => void;
  onSeekBurn?: (t: number) => void;
  onTogglePlay?: () => void;
}

const ORBIT_PLANE_Y = 1.68;
const PEDESTAL_HEIGHT = 0.42;
const PEDESTAL_RADIUS = 5.35;

interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  tipWorld: THREE.Vector3;
}

function createVectorArrow(color: number): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.35,
    metalness: 0.15,
    emissive: color,
    emissiveIntensity: 0.22,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 12);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.068, 0.2, 14);
  headGeo.translate(0, 0.1, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);
  return { group, shaft, head, tipWorld: new THREE.Vector3() };
}

function updateVectorArrow(
  arrow: VectorArrow3D,
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  length: number
): void {
  const clampedLen = Math.max(0.28, length);
  const shaftLen = Math.max(0.1, clampedLen - 0.2);

  arrow.group.position.copy(origin);
  const unitDir = dir.clone().normalize();
  arrow.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), unitDir);

  arrow.shaft.scale.set(1, shaftLen, 1);
  arrow.head.position.set(0, shaftLen, 0);
  arrow.tipWorld.copy(origin).addScaledVector(unitDir, clampedLen + 0.18);
}

interface SatelliteRig {
  root: THREE.Group;
  hitMesh: THREE.Mesh;
  plumeMesh?: THREE.Mesh;
  plumeMat?: THREE.MeshBasicMaterial;
}

function buildSatelliteModel(
  solarTex: THREE.CanvasTexture,
  accentColor: number,
  scale = 1,
  withThruster = false
): SatelliteRig {
  const root = new THREE.Group();

  // Golden MLI foil spacecraft bus
  const foilMat = new THREE.MeshStandardMaterial({
    color: 0xe3ac3e,
    roughness: 0.28,
    metalness: 0.78,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.3), foilMat);
  body.castShadow = true;
  root.add(body);

  // Accent telemetry collar
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.32,
    metalness: 0.35,
    emissive: accentColor,
    emissiveIntensity: 0.28,
  });
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.32), accentMat);
  collar.position.y = 0.06;
  root.add(collar);

  // Twin solar array panels
  const strutMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.35,
    metalness: 0.85,
  });
  const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.12, 10), strutMat);
  strut.rotation.z = Math.PI / 2;
  root.add(strut);

  const panelMat = new THREE.MeshStandardMaterial({
    map: solarTex,
    roughness: 0.25,
    metalness: 0.45,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.12,
  });
  const leftPanel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.016, 0.22), panelMat);
  leftPanel.position.set(-0.38, 0, 0);
  leftPanel.castShadow = true;
  const rightPanel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.016, 0.22), panelMat);
  rightPanel.position.set(0.38, 0, 0);
  rightPanel.castShadow = true;
  root.add(leftPanel, rightPanel);

  // High-gain dish antenna on top
  const dishMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.3,
    metalness: 0.4,
  });
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.025, 0.05, 16), dishMat);
  dish.position.set(0, 0.15, 0.03);
  root.add(dish);

  // Thruster nozzle & plume on rear (-Z in local heading where +Z is forward)
  let plumeMesh: THREE.Mesh | undefined;
  let plumeMat: THREE.MeshBasicMaterial | undefined;
  if (withThruster) {
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.058, 0.09, 14),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.8 })
    );
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 0, -0.18);
    root.add(nozzle);

    plumeMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const plumeGeo = new THREE.ConeGeometry(0.095, 0.65, 16);
    plumeGeo.rotateX(-Math.PI / 2);
    plumeGeo.translate(0, 0, -0.325);
    plumeMesh = new THREE.Mesh(plumeGeo, plumeMat);
    plumeMesh.position.set(0, 0, -0.2);
    root.add(plumeMesh);
  }

  // Invisible hit sphere for effortless mouse drag & click
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 12, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  root.add(hitMesh);

  root.scale.setScalar(scale);
  return { root, hitMesh, plumeMesh, plumeMat };
}

export class SatelliteScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: SatelliteSceneCallbacks;

  private config: SatelliteConfig;
  private playing = true;
  private speed = 0.5;
  private simTime = 0;

  private rafId = 0;
  private lastFrameMs = 0;
  private lastTelemetryEmitMs = 0;
  private disposed = false;

  // Scene objects
  private earthMesh!: THREE.Mesh;
  private earthMeridianRing!: THREE.Mesh;
  private activeSat!: SatelliteRig;
  private leoSat!: SatelliteRig;
  private geoSat!: SatelliteRig;

  // Orbital rings
  private circularGroup = new THREE.Group();
  private hohmannGroup = new THREE.Group();
  private activeOrbitRing!: THREE.Mesh;
  private dragGuideRing!: THREE.Mesh;
  private lastActiveRingR = -1;
  private hohmannLowRing!: THREE.Mesh;
  private hohmannHighRing!: THREE.Mesh;
  private hohmannTransferMesh: THREE.Mesh | null = null;
  private hohmannReturnLine: THREE.Line | null = null;
  private perigeeMarker!: THREE.Group;
  private perigeeHitMesh!: THREE.Mesh;
  private apogeeMarker!: THREE.Group;
  private apogeeHitMesh!: THREE.Mesh;

  // Vectors
  private velArrow!: VectorArrow3D;
  private gravArrow!: VectorArrow3D;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private orbitPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ORBIT_PLANE_Y);
  private planeHit = new THREE.Vector3();
  private draggingActive = false;
  private pointerDownInCanvas = false;
  private pointerDownPos = { x: 0, y: 0 };

  // Cached world positions for 2D labels
  private activePos = new THREE.Vector3();
  private leoPos = new THREE.Vector3();
  private geoPos = new THREE.Vector3();
  private perigeePos = new THREE.Vector3();
  private apogeePos = new THREE.Vector3();

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: SatelliteConfig,
    callbacks: SatelliteSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 35,
      shadowExtent: 9.5,
      gridSize: 72,
      gridDivisions: 72,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      SATELLITE_CAMERA_PRESETS,
      'iso',
      {
        minDistance: 5.5,
        maxDistance: 32,
        minPolarAngle: 0.08,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 5.8,
      }
    );

    this.buildPedestalAndEarth();
    this.buildOrbitsAndSatellites();
    this.rebuildHohmannGeometry();
    this.syncModeVisibility();

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => {
      if (this.disposed) return;
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.applyStateAt(0, true);
    this.lastFrameMs = performance.now();
    this.animate(this.lastFrameMs);
  }

  private buildPedestalAndEarth(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    // Sleek dark-slate circular laboratory pedestal
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.52,
      metalness: 0.28,
    });
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(PEDESTAL_RADIUS, PEDESTAL_RADIUS + 0.16, PEDESTAL_HEIGHT, 96),
      pedestalMat
    );
    pedestal.position.y = PEDESTAL_HEIGHT / 2;
    pedestal.receiveShadow = true;
    pedestal.castShadow = true;
    this.stage.scene.add(pedestal);

    // Metallic titanium trim ring
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.28,
      metalness: 0.82,
    });
    const trimRing = new THREE.Mesh(
      new THREE.TorusGeometry(PEDESTAL_RADIUS, 0.036, 16, 120),
      trimMat
    );
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = PEDESTAL_HEIGHT;
    this.stage.scene.add(trimRing);

    // Top radial scale dial
    const dialTex = createOrbitalPedestalDialTexture(PEDESTAL_RADIUS - 0.08, maxAniso);
    const dial = new THREE.Mesh(
      new THREE.CircleGeometry(PEDESTAL_RADIUS - 0.08, 96),
      new THREE.MeshStandardMaterial({
        map: dialTex,
        roughness: 0.65,
        metalness: 0.12,
      })
    );
    dial.rotation.x = -Math.PI / 2;
    dial.position.y = PEDESTAL_HEIGHT + 0.004;
    dial.receiveShadow = true;
    this.stage.scene.add(dial);

    // Dedicated 1:1 aspect ratio anodized nameplate on pedestal front (+Z)
    const plateW = 2.6;
    const plateH = 0.46;
    const plateGroup = new THREE.Group();
    plateGroup.position.set(0, 0.24, PEDESTAL_RADIUS + 0.14);
    plateGroup.rotation.x = -0.26;

    const plateBack = new THREE.Mesh(
      new THREE.BoxGeometry(plateW + 0.06, plateH + 0.06, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.65 })
    );
    plateGroup.add(plateBack);

    const plateTex = createNameplateTexture(plateW, plateH, maxAniso);
    const plateFace = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.42,
        metalness: 0.18,
      })
    );
    plateFace.position.z = 0.027;
    plateGroup.add(plateFace);
    this.stage.scene.add(plateGroup);

    // Precision central support pillar beneath Earth
    const pillarHeight = ORBIT_PLANE_Y - EARTH_VIS_RADIUS - PEDESTAL_HEIGHT + 0.06;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.26, Math.max(0.15, pillarHeight), 32),
      trimMat
    );
    pillar.position.y = PEDESTAL_HEIGHT + Math.max(0.15, pillarHeight) / 2;
    pillar.castShadow = true;
    this.stage.scene.add(pillar);

    // Earth globe assembly
    const earthGroup = new THREE.Group();
    earthGroup.position.set(0, ORBIT_PLANE_Y, 0);

    const earthTex = createEarthTexture(maxAniso);
    this.earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_VIS_RADIUS, 64, 48),
      new THREE.MeshStandardMaterial({
        map: earthTex,
        roughness: 0.5,
        metalness: 0.06,
      })
    );
    this.earthMesh.castShadow = true;
    earthGroup.add(this.earthMesh);

    // Subtle polar axis rod & pins
    const axisRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, EARTH_VIS_RADIUS * 2.38, 12),
      trimMat
    );
    earthGroup.add(axisRod);

    // Subtle meridian reference marker on Earth equator (tracks GEO synchronization)
    this.earthMeridianRing = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.55,
        roughness: 0.25,
      })
    );
    this.earthMeridianRing.position.set(EARTH_VIS_RADIUS + 0.01, 0, 0);
    this.earthMesh.add(this.earthMeridianRing);

    // Soft atmospheric Fresnel glow shell
    const atmosMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: {
        uColor: { value: new THREE.Color('#38bdf8') },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.6);
          gl_FragColor = vec4(uColor, fresnel * 0.58);
        }
      `,
    });
    const atmosMesh = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_VIS_RADIUS * 1.065, 48, 32),
      atmosMat
    );
    earthGroup.add(atmosMesh);

    // Soft outer atmospheric halo sprite
    const haloSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createAtmosphereHaloTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    haloSprite.scale.setScalar(EARTH_VIS_RADIUS * 2.55);
    earthGroup.add(haloSprite);

    this.stage.scene.add(earthGroup);
  }

  private createOrbitTorus(radius: number, color: number, tube = 0.016, opacity = 0.85): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(radius, tube, 12, 128),
      new THREE.MeshBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
      })
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = ORBIT_PLANE_Y;
    return mesh;
  }

  private buildOrbitsAndSatellites(): void {
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const solarTex = createSolarPanelTexture(maxAniso);

    // Circular comparison mode orbits
    const leoRing = this.createOrbitTorus(
      physicalToVisualRadius(LEO_REF_RATIO),
      0x10b981,
      0.015,
      0.72
    );
    const geoRing = this.createOrbitTorus(
      physicalToVisualRadius(GEO_REF_RATIO),
      0xf59e0b,
      0.016,
      0.75
    );
    this.activeOrbitRing = this.createOrbitTorus(1.0, 0x2563eb, 0.022, 0.95);
    this.dragGuideRing = this.createOrbitTorus(1.0, 0x38bdf8, 0.036, 0.42);
    this.dragGuideRing.visible = false;

    this.circularGroup.add(leoRing, geoRing, this.activeOrbitRing, this.dragGuideRing);

    // Reference satellites
    this.leoSat = buildSatelliteModel(solarTex, 0x10b981, 0.68, false);
    this.geoSat = buildSatelliteModel(solarTex, 0xf59e0b, 0.78, false);
    this.circularGroup.add(this.leoSat.root, this.geoSat.root);
    this.stage.scene.add(this.circularGroup);

    // Hohmann mode orbits & burn node markers
    this.hohmannLowRing = this.createOrbitTorus(1.0, 0x10b981, 0.018, 0.82);
    this.hohmannHighRing = this.createOrbitTorus(1.0, 0x2563eb, 0.018, 0.82);
    this.hohmannGroup.add(this.hohmannLowRing, this.hohmannHighRing);

    const makeBurnNode = (color: number) => {
      const group = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.55,
          roughness: 0.25,
        })
      );
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.19, 0.016, 10, 32),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75 })
      );
      ring.rotation.x = Math.PI / 2;
      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 12, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      group.add(core, ring, hitMesh);
      return { group, hitMesh };
    };

    const perigee = makeBurnNode(0xf97316);
    this.perigeeMarker = perigee.group;
    this.perigeeHitMesh = perigee.hitMesh;

    const apogee = makeBurnNode(0x3b82f6);
    this.apogeeMarker = apogee.group;
    this.apogeeHitMesh = apogee.hitMesh;

    this.hohmannGroup.add(this.perigeeMarker, this.apogeeMarker);
    this.stage.scene.add(this.hohmannGroup);

    // Active hero satellite (shared across both modes)
    this.activeSat = buildSatelliteModel(solarTex, 0x2563eb, 1.0, true);
    this.stage.scene.add(this.activeSat.root);

    // 3D velocity & gravitational force vector arrows
    this.velArrow = createVectorArrow(0x2563eb);
    this.gravArrow = createVectorArrow(0xe11d48);
    this.stage.scene.add(this.velArrow.group, this.gravArrow.group);
  }

  private rebuildHohmannGeometry(): void {
    const h = computeHohmannParams(this.config.hohmannR1, this.config.hohmannR2);
    const rVis1 = physicalToVisualRadius(h.r1);
    const rVis2 = physicalToVisualRadius(h.r2);

    this.hohmannLowRing.geometry.dispose();
    this.hohmannLowRing.geometry = new THREE.TorusGeometry(rVis1, 0.018, 12, 128);
    this.hohmannHighRing.geometry.dispose();
    this.hohmannHighRing.geometry = new THREE.TorusGeometry(rVis2, 0.018, 12, 128);

    this.perigeePos.set(rVis1, ORBIT_PLANE_Y, 0);
    this.apogeePos.set(-rVis2, ORBIT_PLANE_Y, 0);
    this.perigeeMarker.position.copy(this.perigeePos);
    this.apogeeMarker.position.copy(this.apogeePos);

    if (this.hohmannTransferMesh) {
      this.hohmannGroup.remove(this.hohmannTransferMesh);
      this.hohmannTransferMesh.geometry.dispose();
      (this.hohmannTransferMesh.material as THREE.Material).dispose();
      this.hohmannTransferMesh = null;
    }
    if (this.hohmannReturnLine) {
      this.hohmannGroup.remove(this.hohmannReturnLine);
      this.hohmannReturnLine.geometry.dispose();
      (this.hohmannReturnLine.material as THREE.Material).dispose();
      this.hohmannReturnLine = null;
    }

    const pRatio = h.aRatio * (1 - h.e * h.e);
    const transferPts: THREE.Vector3[] = [];
    const returnPts: THREE.Vector3[] = [];
    const steps = 96;

    for (let i = 0; i <= steps; i++) {
      const nu = (i / steps) * Math.PI;
      const rRatio = pRatio / (1 + h.e * Math.cos(nu));
      const rVis = physicalToVisualRadius(rRatio);
      transferPts.push(new THREE.Vector3(rVis * Math.cos(nu), ORBIT_PLANE_Y, -rVis * Math.sin(nu)));
    }
    for (let i = 0; i <= steps; i++) {
      const nu = Math.PI + (i / steps) * Math.PI;
      const rRatio = pRatio / (1 + h.e * Math.cos(nu));
      const rVis = physicalToVisualRadius(rRatio);
      returnPts.push(new THREE.Vector3(rVis * Math.cos(nu), ORBIT_PLANE_Y, -rVis * Math.sin(nu)));
    }

    const transferCurve = new THREE.CatmullRomCurve3(transferPts);
    this.hohmannTransferMesh = new THREE.Mesh(
      new THREE.TubeGeometry(transferCurve, 96, 0.024, 10, false),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    this.hohmannGroup.add(this.hohmannTransferMesh);

    const returnGeo = new THREE.BufferGeometry().setFromPoints(returnPts);
    const returnMat = new THREE.LineDashedMaterial({
      color: 0xf59e0b,
      dashSize: 0.16,
      gapSize: 0.14,
      transparent: true,
      opacity: 0.45,
    });
    this.hohmannReturnLine = new THREE.Line(returnGeo, returnMat);
    this.hohmannReturnLine.computeLineDistances();
    this.hohmannGroup.add(this.hohmannReturnLine);
  }

  private syncModeVisibility(): void {
    const isCircular = this.config.mode === 'circular';
    this.circularGroup.visible = isCircular;
    this.hohmannGroup.visible = !isCircular;
    this.earthMeridianRing.visible = isCircular;
  }

  private setPointerNdc(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownInCanvas = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };

    if (this.config.mode !== 'circular') return;
    this.setPointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.activeSat.hitMesh, false);
    if (hits.length > 0) {
      this.draggingActive = true;
      this.cameraRig.setEnabled(false);
      this.dragGuideRing.visible = true;
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      this.stage.renderer.domElement.setPointerCapture(e.pointerId);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.setPointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);

    if (this.draggingActive && this.config.mode === 'circular') {
      if (this.raycaster.ray.intersectPlane(this.orbitPlane, this.planeHit)) {
        const rVis = Math.hypot(this.planeHit.x, this.planeHit.z);
        const nextRRatio = Number(visualToPhysicalRadius(rVis).toFixed(2));
        if (Math.abs(nextRRatio - this.config.rRatio) >= 0.01) {
          this.config.rRatio = nextRRatio;
          this.applyStateAt(this.simTime, true);
          this.callbacks.onConfigPatch({ rRatio: nextRRatio });
        }
      }
      return;
    }

    // Hover cursor feedback
    if (this.config.mode === 'circular') {
      const hitSat = this.raycaster.intersectObject(this.activeSat.hitMesh, false);
      this.stage.renderer.domElement.style.cursor = hitSat.length > 0 ? 'grab' : 'default';
    } else {
      const targets = [this.activeSat.hitMesh, this.perigeeHitMesh, this.apogeeHitMesh];
      const hits = this.raycaster.intersectObjects(targets, false);
      this.stage.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'default';
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.draggingActive) {
      this.draggingActive = false;
      this.dragGuideRing.visible = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'default';
      if (this.stage.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.stage.renderer.domElement.releasePointerCapture(e.pointerId);
      }
      this.pointerDownInCanvas = false;
      return;
    }

    if (!this.pointerDownInCanvas) return;
    this.pointerDownInCanvas = false;

    const travel = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (travel >= 6) return;

    if (this.config.mode === 'hohmann') {
      this.setPointerNdc(e);
      this.raycaster.setFromCamera(this.pointerNdc, this.stage.camera);
      const hits = this.raycaster.intersectObjects(
        [this.perigeeHitMesh, this.apogeeHitMesh, this.activeSat.hitMesh],
        false
      );
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const state = evaluateSatelliteState(this.config, this.simTime);
        if (hitObj === this.perigeeHitMesh) {
          this.seekTime(state.telemetry.tBurn1);
          this.callbacks.onSeekBurn?.(state.telemetry.tBurn1);
        } else if (hitObj === this.apogeeHitMesh) {
          this.seekTime(state.telemetry.tBurn2);
          this.callbacks.onSeekBurn?.(state.telemetry.tBurn2);
        } else if (hitObj === this.activeSat.hitMesh) {
          // Clicking satellite jumps to the next burn node or toggles playback
          if (this.simTime < state.telemetry.tBurn1 - 0.15) {
            this.seekTime(state.telemetry.tBurn1);
            this.callbacks.onSeekBurn?.(state.telemetry.tBurn1);
          } else if (this.simTime < state.telemetry.tBurn2 - 0.15) {
            this.seekTime(state.telemetry.tBurn2);
            this.callbacks.onSeekBurn?.(state.telemetry.tBurn2);
          } else {
            this.callbacks.onTogglePlay?.();
          }
        }
      }
    }
  };

  private bindEvents(): void {
    const el = this.stage.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  public updateConfig(next: SatelliteConfig): void {
    const modeChanged = next.mode !== this.config.mode;
    const hohmannChanged =
      next.hohmannR1 !== this.config.hohmannR1 || next.hohmannR2 !== this.config.hohmannR2;
    this.config = { ...next };

    if (modeChanged) {
      this.simTime = 0;
      this.syncModeVisibility();
    }
    if (hohmannChanged || modeChanged) {
      this.rebuildHohmannGeometry();
    }
    this.applyStateAt(this.simTime, true);
  }

  public setPlayback(playing: boolean, speed: number): void {
    this.playing = playing;
    this.speed = speed;
  }

  public seekTime(t: number): void {
    const dur = getSimulationDuration(this.config);
    this.simTime = Math.max(0, Math.min(dur, t));
    this.applyStateAt(this.simTime, true);
  }

  public setCameraPreset(presetId: SatelliteCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private applyStateAt(t: number, forceEmit: boolean): void {
    const state = evaluateSatelliteState(this.config, t);
    const { activeRVis, activeAngle, tangentAngle, leoAngle, geoAngle, earthRotation } = state;

    // Earth axial spin (CCW viewed from North)
    this.earthMesh.rotation.y = earthRotation;

    // Active satellite position & orientation (local +Z faces along velocity tangent)
    this.activePos.set(
      activeRVis * Math.cos(activeAngle),
      ORBIT_PLANE_Y,
      -activeRVis * Math.sin(activeAngle)
    );
    this.activeSat.root.position.copy(this.activePos);
    const velDir = new THREE.Vector3(Math.cos(tangentAngle), 0, -Math.sin(tangentAngle));
    this.activeSat.root.lookAt(this.activePos.clone().add(velDir));

    // Thruster plume during Hohmann burns
    if (this.activeSat.plumeMesh && this.activeSat.plumeMat) {
      const intensity = state.burnIntensity;
      this.activeSat.plumeMesh.visible = intensity > 0.02;
      if (intensity > 0.02) {
        this.activeSat.plumeMat.opacity = 0.25 + 0.7 * intensity;
        const s = 0.55 + 0.85 * intensity;
        this.activeSat.plumeMesh.scale.set(0.8 + 0.35 * intensity, 0.8 + 0.35 * intensity, s);
      }
    }

    // Active orbit ring & reference satellites in circular mode
    if (this.config.mode === 'circular') {
      if (Math.abs(activeRVis - this.lastActiveRingR) > 0.002) {
        this.lastActiveRingR = activeRVis;
        this.activeOrbitRing.geometry.dispose();
        this.activeOrbitRing.geometry = new THREE.TorusGeometry(activeRVis, 0.022, 12, 128);
        this.dragGuideRing.geometry.dispose();
        this.dragGuideRing.geometry = new THREE.TorusGeometry(activeRVis, 0.042, 12, 128);
      }

      const leoR = physicalToVisualRadius(LEO_REF_RATIO);
      this.leoPos.set(leoR * Math.cos(leoAngle), ORBIT_PLANE_Y, -leoR * Math.sin(leoAngle));
      this.leoSat.root.position.copy(this.leoPos);
      this.leoSat.root.lookAt(
        this.leoPos.clone().add(new THREE.Vector3(-Math.sin(leoAngle), 0, -Math.cos(leoAngle)))
      );

      const geoR = physicalToVisualRadius(GEO_REF_RATIO);
      this.geoPos.set(geoR * Math.cos(geoAngle), ORBIT_PLANE_Y, -geoR * Math.sin(geoAngle));
      this.geoSat.root.position.copy(this.geoPos);
      this.geoSat.root.lookAt(
        this.geoPos.clone().add(new THREE.Vector3(-Math.sin(geoAngle), 0, -Math.cos(geoAngle)))
      );
    }

    // 3D Vector arrows
    this.velArrow.group.visible = this.config.showVectors;
    this.gravArrow.group.visible = this.config.showVectors;
    if (this.config.showVectors) {
      const velLen = 0.52 + (state.telemetry.speedKmS / 8.5) * 1.28;
      updateVectorArrow(this.velArrow, this.activePos, velDir, velLen);

      const toCenter = new THREE.Vector3(-this.activePos.x, 0, -this.activePos.z).normalize();
      const maxGravLen = Math.max(0.45, activeRVis - EARTH_VIS_RADIUS - 0.16);
      const rawGravLen = 0.42 + Math.pow(state.telemetry.accelMS2 / 9.82, 0.38) * 1.12;
      updateVectorArrow(this.gravArrow, this.activePos, toCenter, Math.min(rawGravLen, maxGravLen));
    }

    const now = performance.now();
    if (forceEmit || now - this.lastTelemetryEmitMs >= 50) {
      this.lastTelemetryEmitMs = now;
      this.callbacks.onTelemetry(state.telemetry);
    }
  }

  private emitLabels(): void {
    const cam = this.stage.camera;
    const el = this.container;
    const hidden: ProjectedPoint = { x: 0, y: 0, visible: false };
    const isCircular = this.config.mode === 'circular';

    const activeSat = projectWorldToScreen(
      this.activePos.clone().add(new THREE.Vector3(0, 0.42, 0)),
      cam,
      el
    );
    const velVec = this.config.showVectors
      ? projectWorldToScreen(this.velArrow.tipWorld, cam, el)
      : hidden;
    const gravVec = this.config.showVectors
      ? projectWorldToScreen(this.gravArrow.tipWorld, cam, el)
      : hidden;

    const leoRef = isCircular
      ? projectWorldToScreen(this.leoPos.clone().add(new THREE.Vector3(0, 0.34, 0)), cam, el)
      : hidden;
    const geoRef = isCircular
      ? projectWorldToScreen(this.geoPos.clone().add(new THREE.Vector3(0, 0.36, 0)), cam, el)
      : hidden;
    const perigee = !isCircular
      ? projectWorldToScreen(this.perigeePos.clone().add(new THREE.Vector3(0, 0.34, 0)), cam, el)
      : hidden;
    const apogee = !isCircular
      ? projectWorldToScreen(this.apogeePos.clone().add(new THREE.Vector3(0, 0.34, 0)), cam, el)
      : hidden;

    this.callbacks.onLabels({
      activeSat,
      velVec,
      gravVec,
      leoRef,
      geoRef,
      perigee,
      apogee,
    });
  }

  private animate = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing && !this.draggingActive) {
      const dur = getSimulationDuration(this.config);
      this.simTime += dt * this.speed;
      if (this.simTime >= dur) {
        this.simTime = this.simTime % dur;
      }
      this.applyStateAt(this.simTime, false);
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.emitLabels();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    const el = this.stage.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
