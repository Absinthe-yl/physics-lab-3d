import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  buildSimulation,
  BulletRampSimulation,
  sampleSimulation,
} from './physics';
import {
  createBaseNameplateTexture,
  createMassPlaqueTexture,
  createTrackRulerTexture,
  createWoodGrainTexture,
} from './textures';
import {
  BULLET_RAMP_CAMERA_PRESETS,
  BulletBlockRampConfig,
  BulletBlockRampTelemetry,
  BulletRampCameraPresetId,
} from './types';

export interface BulletRampLabels {
  body1: ProjectedPoint;
  body2: ProjectedPoint;
  metric: ProjectedPoint;
}

export interface BulletBlockRampSceneCallbacks {
  onTelemetry: (telemetry: BulletBlockRampTelemetry) => void;
  onLabels: (labels: BulletRampLabels) => void;
  onPlayingChange: (playing: boolean) => void;
  onObjectClick: () => void;
}

const WORLD_SCALE = 2.7; // world units per meter
const TRACK_MIN_M = -0.9;
const TRACK_MAX_M = 2.7;
const TRACK_LEN_WORLD = (TRACK_MAX_M - TRACK_MIN_M) * WORLD_SCALE;
const TRACK_CENTER_M = (TRACK_MIN_M + TRACK_MAX_M) / 2;
const TRACK_TOP_Y = 0.56;

const BLOCK_HEIGHT = 0.88;
const BLOCK_DEPTH = 0.88;
const BULLET_LEN = 0.34;
const SLIDER_W = 0.34;
const SLIDER_H = 0.22;
const SLIDER_D = 0.52;

function physToWorldX(xM: number): number {
  return (xM - TRACK_CENTER_M) * WORLD_SCALE;
}

class SleekArrow {
  public readonly group = new THREE.Group();
  private shaft: THREE.Mesh;
  private head: THREE.Mesh;

  constructor(color: string) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.32,
      metalness: 0.15,
      emissive: color,
      emissiveIntensity: 0.15,
    });
    const shaftGeo = new THREE.CylinderGeometry(0.024, 0.024, 1, 16);
    shaftGeo.rotateZ(-Math.PI / 2);
    shaftGeo.translate(0.5, 0, 0);
    this.shaft = new THREE.Mesh(shaftGeo, mat);

    const headGeo = new THREE.ConeGeometry(0.068, 0.18, 20);
    headGeo.rotateZ(-Math.PI / 2);
    headGeo.translate(0.09, 0, 0);
    this.head = new THREE.Mesh(headGeo, mat);

    this.group.add(this.shaft, this.head);
    this.group.visible = false;
  }

  public setVector(origin: THREE.Vector3, vx: number, vy: number, scale: number, visible: boolean): void {
    const mag = Math.hypot(vx, vy);
    if (!visible || mag < 0.06) {
      this.group.visible = false;
      return;
    }
    const len = Math.min(2.1, Math.max(0.28, mag * scale));
    const shaftLen = Math.max(0.08, len - 0.18);
    this.group.visible = true;
    this.group.position.copy(origin);
    this.group.rotation.set(0, 0, Math.atan2(vy, vx));
    this.shaft.scale.set(shaftLen, 1, 1);
    this.head.position.set(shaftLen, 0, 0);
  }
}

export class BulletBlockRampScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: BulletBlockRampSceneCallbacks;

  private config: BulletBlockRampConfig;
  private sim: BulletRampSimulation;
  private time = 0;
  private playing = false;
  private playbackSpeed = 0.25;

  // Mode 1: Bullet & Wooden Block
  private bulletModeGroup = new THREE.Group();
  private bulletGroup = new THREE.Group();
  private blockGroup = new THREE.Group();
  private blockShellMesh!: THREE.Mesh;
  private blockWireframe!: THREE.LineSegments;
  private blockSledMesh!: THREE.Mesh;
  private blockPlaqueMesh!: THREE.Mesh;
  private tunnelMesh!: THREE.Mesh;
  private tunnelGlowRing!: THREE.Mesh;
  private bulletTipGlow!: THREE.Mesh;

  // Mode 2: Slider & Smooth Curved Ramp
  private rampModeGroup = new THREE.Group();
  private rampGroup = new THREE.Group();
  private rampMesh!: THREE.Mesh;
  private rampInnerTrack!: THREE.Mesh;
  private rampPlaqueMesh!: THREE.Mesh;
  private sliderGroup = new THREE.Group();
  private heightGuideLine!: THREE.Line;
  private hMaxGuideLine!: THREE.Line;

  // Shared velocity arrows
  private arrow1 = new SleekArrow('#e11d48');
  private arrow2 = new SleekArrow('#2563eb');

  // Interaction
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private pointerDownOnCanvas = false;
  private pointerDownClient = { x: 0, y: 0 };

  private rafId = 0;
  private lastFrameTime = performance.now();
  private lastEmitTime = 0;
  private disposed = false;

  private _label1Pos = new THREE.Vector3();
  private _label2Pos = new THREE.Vector3();
  private _labelMetricPos = new THREE.Vector3();
  private _arrowOrigin = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialConfig: BulletBlockRampConfig,
    callbacks: BulletBlockRampSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.sim = buildSimulation(this.config);

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 32,
      shadowExtent: 9.5,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      BULLET_RAMP_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.2,
        maxDistance: 24,
        minHorizontalHalfSpan: 5.5,
      }
    );

    this.buildAirTrackBench();
    this.buildBulletModeMeshes();
    this.buildRampModeMeshes();

    this.stage.scene.add(this.bulletModeGroup);
    this.stage.scene.add(this.rampModeGroup);
    this.stage.scene.add(this.arrow1.group, this.arrow2.group);

    this.applyModeVisibility();
    this.updateSceneFromTime(0, true);

    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.animate();
  }

  private buildAirTrackBench(): void {
    const anisotropy = this.stage.renderer.capabilities.getMaxAnisotropy();
    const benchGroup = new THREE.Group();

    // Support feet
    const footMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.45,
      metalness: 0.55,
    });
    const footGeo = new THREE.BoxGeometry(0.45, 0.12, 1.5);
    [-TRACK_LEN_WORLD * 0.43, 0, TRACK_LEN_WORLD * 0.43].forEach((fx) => {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.06, 0);
      foot.castShadow = true;
      foot.receiveShadow = true;
      benchGroup.add(foot);
    });

    // Main bench body
    const bodyH = 0.38;
    const bodyD = 1.42;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.35,
      metalness: 0.32,
    });
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(TRACK_LEN_WORLD, bodyH, bodyD),
      bodyMat
    );
    body.position.set(0, 0.12 + bodyH / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    benchGroup.add(body);

    // Brushed aluminum air-track top rail
    const railH = 0.06;
    const railMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.65,
    });
    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(TRACK_LEN_WORLD + 0.06, railH, 1.18),
      railMat
    );
    topRail.position.set(0, 0.12 + bodyH + railH / 2, 0);
    topRail.receiveShadow = true;
    benchGroup.add(topRail);

    // Subtle precision center groove along the air track
    const grooveMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.35,
      metalness: 0.5,
    });
    const groove = new THREE.Mesh(
      new THREE.BoxGeometry(TRACK_LEN_WORLD - 0.2, 0.008, 0.09),
      grooveMat
    );
    groove.position.set(0, TRACK_TOP_Y + 0.002, 0);
    benchGroup.add(groove);

    // 4K Front Ruler Strip (exact 1:1 world aspect ratio)
    const rulerW = TRACK_LEN_WORLD;
    const rulerH = 0.34;
    const rulerTex = createTrackRulerTexture(
      rulerW,
      rulerH,
      TRACK_MIN_M,
      TRACK_MAX_M,
      anisotropy
    );
    const rulerPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(rulerW, rulerH),
      new THREE.MeshStandardMaterial({
        map: rulerTex,
        roughness: 0.45,
        metalness: 0.05,
      })
    );
    rulerPlane.position.set(0, 0.12 + bodyH / 2, bodyD / 2 + 0.004);
    benchGroup.add(rulerPlane);

    // Dedicated 3D Anodized Nameplate Plaque (exact 1:1 world aspect ratio)
    const plaqueW = 2.4;
    const plaqueH = 0.3;
    const plaqueTex = createBaseNameplateTexture(plaqueW, plaqueH, anisotropy);
    const plaqueMats = [
      new THREE.MeshStandardMaterial({ color: '#1e2530', roughness: 0.4, metalness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: '#1e2530', roughness: 0.4, metalness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: '#1e2530', roughness: 0.4, metalness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: '#1e2530', roughness: 0.4, metalness: 0.5 }),
      new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.32, metalness: 0.25 }),
      new THREE.MeshStandardMaterial({ color: '#1e2530', roughness: 0.4, metalness: 0.5 }),
    ];
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(plaqueW, plaqueH, 0.036), plaqueMats);
    plaque.position.set(0, 0.12 + bodyH / 2, bodyD / 2 + 0.02);
    plaque.castShadow = true;
    benchGroup.add(plaque);

    // End bumpers
    const bumperGeo = new THREE.BoxGeometry(0.08, 0.22, 1.18);
    const bumperMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.4,
      metalness: 0.5,
    });
    [-TRACK_LEN_WORLD / 2 - 0.02, TRACK_LEN_WORLD / 2 + 0.02].forEach((bx) => {
      const bumper = new THREE.Mesh(bumperGeo, bumperMat);
      bumper.position.set(bx, TRACK_TOP_Y + 0.07, 0);
      bumper.castShadow = true;
      benchGroup.add(bumper);
    });

    this.stage.scene.add(benchGroup);
  }

  private buildBulletModeMeshes(): void {
    // 1) Bullet (aerodynamic copper/brass projectile pointing +X, nose tip at local x = 0)
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.2,
      metalness: 0.85,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: '#be123c',
      roughness: 0.28,
      metalness: 0.45,
    });

    const bodyLen = BULLET_LEN * 0.64;
    const noseLen = BULLET_LEN * 0.36;
    const rad = 0.064;

    const cylGeo = new THREE.CylinderGeometry(rad, rad * 0.96, bodyLen, 24);
    cylGeo.rotateZ(-Math.PI / 2);
    const cyl = new THREE.Mesh(cylGeo, brassMat);
    cyl.position.x = -noseLen - bodyLen / 2;
    cyl.castShadow = true;

    const coneGeo = new THREE.ConeGeometry(rad, noseLen, 24);
    coneGeo.rotateZ(-Math.PI / 2);
    const nose = new THREE.Mesh(coneGeo, brassMat);
    nose.position.x = -noseLen / 2;
    nose.castShadow = true;

    const bandGeo = new THREE.CylinderGeometry(rad + 0.004, rad + 0.004, 0.045, 24);
    bandGeo.rotateZ(-Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.x = -noseLen - bodyLen * 0.45;

    // Subtle friction heat halo around bullet tip during penetration
    this.bulletTipGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 20, 20),
      new THREE.MeshBasicMaterial({
        color: '#f97316',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    this.bulletTipGlow.position.set(-0.04, 0, 0);

    this.bulletGroup.add(cyl, nose, band, this.bulletTipGlow);
    this.bulletModeGroup.add(this.bulletGroup);

    // 2) Translucent Wooden Block + Air-Track Sled + Internal Glowing Tunnel
    this.rebuildWoodenBlockGeometry();
    this.bulletModeGroup.add(this.blockGroup);
  }

  private rebuildWoodenBlockGeometry(): void {
    // Dispose old children
    while (this.blockGroup.children.length > 0) {
      const child = this.blockGroup.children[0];
      this.blockGroup.remove(child);
    }

    const anisotropy = this.stage.renderer.capabilities.getMaxAnisotropy();
    const blockW = Math.max(0.45, this.config.blockLengthM * WORLD_SCALE);

    // Low-friction anodized sled beneath wooden block
    const sledH = 0.07;
    this.blockSledMesh = new THREE.Mesh(
      new THREE.BoxGeometry(blockW + 0.08, sledH, BLOCK_DEPTH + 0.06),
      new THREE.MeshStandardMaterial({
        color: '#475569',
        roughness: 0.32,
        metalness: 0.6,
      })
    );
    this.blockSledMesh.position.set(0, -BLOCK_HEIGHT / 2 - sledH / 2, 0);
    this.blockSledMesh.castShadow = true;
    this.blockSledMesh.receiveShadow = true;
    this.blockGroup.add(this.blockSledMesh);

    // Translucent wooden block shell so internal penetration tunnel & bullet are visible
    const woodTex = createWoodGrainTexture(blockW, BLOCK_HEIGHT, anisotropy);
    const boxGeo = new THREE.BoxGeometry(blockW, BLOCK_HEIGHT, BLOCK_DEPTH);
    this.blockShellMesh = new THREE.Mesh(
      boxGeo,
      new THREE.MeshPhysicalMaterial({
        map: woodTex,
        color: '#f3d8b0',
        transparent: true,
        opacity: 0.52,
        roughness: 0.38,
        metalness: 0.02,
        depthWrite: false,
      })
    );
    this.blockShellMesh.castShadow = false;
    this.blockGroup.add(this.blockShellMesh);

    // Crisp outer edges for architectural clarity
    this.blockWireframe = new THREE.LineSegments(
      new THREE.EdgesGeometry(boxGeo),
      new THREE.LineBasicMaterial({
        color: '#926030',
        transparent: true,
        opacity: 0.55,
      })
    );
    this.blockGroup.add(this.blockWireframe);

    // Mass plaque on top-front corner of wooden block (1:1 aspect ratio)
    const pW = 0.36;
    const pH = 0.22;
    const pTex = createMassPlaqueTexture(pW, pH, 'M', '#2563eb', anisotropy);
    this.blockPlaqueMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(pW, pH),
      new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.35 })
    );
    this.blockPlaqueMesh.position.set(blockW * 0.26, BLOCK_HEIGHT * 0.28, BLOCK_DEPTH / 2 + 0.005);
    this.blockGroup.add(this.blockPlaqueMesh);

    // Internal glowing penetration tunnel (unit length along +X, scaled dynamically)
    const tunnelGeo = new THREE.CylinderGeometry(0.068, 0.068, 1, 20);
    tunnelGeo.rotateZ(-Math.PI / 2);
    tunnelGeo.translate(0.5, 0, 0);
    this.tunnelMesh = new THREE.Mesh(
      tunnelGeo,
      new THREE.MeshStandardMaterial({
        color: '#ea580c',
        emissive: '#f97316',
        emissiveIntensity: 0.85,
        roughness: 0.3,
        transparent: true,
        opacity: 0.88,
      })
    );
    this.tunnelMesh.position.set(-blockW / 2, 0, 0);
    this.tunnelMesh.visible = false;
    this.blockGroup.add(this.tunnelMesh);

    // Entry impact ring on left face
    this.tunnelGlowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.065, 0.115, 24),
      new THREE.MeshBasicMaterial({
        color: '#ea580c',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.tunnelGlowRing.rotation.y = Math.PI / 2;
    this.tunnelGlowRing.position.set(-blockW / 2 - 0.004, 0, 0);
    this.tunnelGlowRing.visible = false;
    this.blockGroup.add(this.tunnelGlowRing);
  }

  private buildRampModeMeshes(): void {
    // 1) Sliding Block (m)
    const sliderMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      roughness: 0.26,
      metalness: 0.25,
    });
    const sliderBody = new THREE.Mesh(
      new THREE.BoxGeometry(SLIDER_W, SLIDER_H, SLIDER_D),
      sliderMat
    );
    sliderBody.castShadow = true;
    sliderBody.receiveShadow = true;

    const topCap = new THREE.Mesh(
      new THREE.BoxGeometry(SLIDER_W * 0.86, 0.025, SLIDER_D * 0.84),
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        roughness: 0.25,
        metalness: 0.4,
      })
    );
    topCap.position.y = SLIDER_H / 2 + 0.01;

    this.sliderGroup.add(sliderBody, topCap);
    this.rampModeGroup.add(this.sliderGroup);

    // 2) Smooth Quarter-Circle Curved Ramp Carriage (M)
    this.rebuildRampGeometry();
    this.rampModeGroup.add(this.rampGroup);

    // 3) Subtle vertical height reference line & h_max marker
    const hGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1, 0),
    ]);
    this.heightGuideLine = new THREE.Line(
      hGeo,
      new THREE.LineDashedMaterial({
        color: '#059669',
        dashSize: 0.08,
        gapSize: 0.06,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.heightGuideLine.visible = false;
    this.rampModeGroup.add(this.heightGuideLine);

    const hMaxGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.35, 0, 0),
      new THREE.Vector3(0.35, 0, 0),
    ]);
    this.hMaxGuideLine = new THREE.Line(
      hMaxGeo,
      new THREE.LineDashedMaterial({
        color: '#059669',
        dashSize: 0.07,
        gapSize: 0.05,
        transparent: true,
        opacity: 0.45,
      })
    );
    this.rampModeGroup.add(this.hMaxGuideLine);
  }

  private rebuildRampGeometry(): void {
    while (this.rampGroup.children.length > 0) {
      this.rampGroup.remove(this.rampGroup.children[0]);
    }

    const anisotropy = this.stage.renderer.capabilities.getMaxAnisotropy();
    const R = this.config.rampRadiusM * WORLD_SCALE;
    const baseThick = 0.08;
    const backWall = 0.24;
    const depth = 0.96;

    // Exact concave quarter-circle profile:
    // Entry point at (0, baseThick), curving up to (R, baseThick + R)
    // Center of curvature at (0, baseThick + R)
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(R + backWall, 0);
    shape.lineTo(R + backWall, baseThick + R);
    shape.lineTo(R, baseThick + R);

    const arcSegs = 40;
    for (let i = 0; i <= arcSegs; i++) {
      const phi = (Math.PI / 2) * (1 - i / arcSegs); // from pi/2 down to 0
      const x = R * Math.sin(phi);
      const y = baseThick + R * (1 - Math.cos(phi));
      shape.lineTo(x, y);
    }
    shape.lineTo(0, 0);

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    extrudeGeo.translate(0, 0, -depth / 2);

    this.rampMesh = new THREE.Mesh(
      extrudeGeo,
      new THREE.MeshStandardMaterial({
        color: '#dbe7f5',
        roughness: 0.24,
        metalness: 0.36,
      })
    );
    this.rampMesh.castShadow = true;
    this.rampMesh.receiveShadow = true;
    this.rampGroup.add(this.rampMesh);

    // Polished gleaming inner track ribbon along the concave quarter-circle
    const curvePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 32; i++) {
      const phi = (i / 32) * (Math.PI / 2);
      curvePts.push(new THREE.Vector3(R * Math.sin(phi), baseThick + R * (1 - Math.cos(phi)), 0));
    }
    const ribbonGeo = new THREE.BufferGeometry();
    const verts: number[] = [];
    const halfD = depth * 0.42;
    for (let i = 0; i < curvePts.length - 1; i++) {
      const a = curvePts[i];
      const b = curvePts[i + 1];
      verts.push(
        a.x, a.y + 0.003, -halfD,
        b.x, b.y + 0.003, -halfD,
        b.x, b.y + 0.003, halfD,
        a.x, a.y + 0.003, -halfD,
        b.x, b.y + 0.003, halfD,
        a.x, a.y + 0.003, halfD
      );
    }
    ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    ribbonGeo.computeVertexNormals();
    this.rampInnerTrack = new THREE.Mesh(
      ribbonGeo,
      new THREE.MeshStandardMaterial({
        color: '#eff6ff',
        roughness: 0.12,
        metalness: 0.78,
        side: THREE.DoubleSide,
      })
    );
    this.rampGroup.add(this.rampInnerTrack);

    // Mass plaque M on the front-right side face of the curved ramp (1:1 aspect ratio)
    const pW = 0.4;
    const pH = 0.24;
    const pTex = createMassPlaqueTexture(pW, pH, 'M', '#2563eb', anisotropy);
    this.rampPlaqueMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(pW, pH),
      new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.3 })
    );
    this.rampPlaqueMesh.position.set(R * 0.78, baseThick + R * 0.24, depth / 2 + 0.02);
    this.rampGroup.add(this.rampPlaqueMesh);
  }

  private applyModeVisibility(): void {
    const isBullet = this.config.mode === 'bullet';
    this.bulletModeGroup.visible = isBullet;
    this.rampModeGroup.visible = !isBullet;
  }

  public updateConfig(nextConfig: BulletBlockRampConfig): void {
    const modeChanged = nextConfig.mode !== this.config.mode;
    const blockLenChanged = Math.abs(nextConfig.blockLengthM - this.config.blockLengthM) > 1e-4;
    const rampRChanged = Math.abs(nextConfig.rampRadiusM - this.config.rampRadiusM) > 1e-4;

    this.config = { ...nextConfig };
    this.sim = buildSimulation(this.config);

    if (blockLenChanged) {
      this.rebuildWoodenBlockGeometry();
    }
    if (rampRChanged) {
      this.rebuildRampGeometry();
    }
    if (modeChanged) {
      this.applyModeVisibility();
      this.time = 0;
      this.playing = false;
      this.callbacks.onPlayingChange(false);
    } else if (this.time > this.sim.duration) {
      this.time = this.sim.duration;
    }

    this.updateSceneFromTime(this.time, true);
  }

  public setPlaying(playing: boolean): void {
    if (playing && this.time >= this.sim.duration - 1e-4) {
      this.time = 0;
    }
    this.playing = playing;
    this.callbacks.onPlayingChange(playing);
  }

  public togglePlay(): void {
    this.setPlaying(!this.playing);
  }

  public seek(t: number): void {
    this.time = Math.max(0, Math.min(this.sim.duration, t));
    this.updateSceneFromTime(this.time, true);
  }

  public restart(autoPlay = true): void {
    this.time = 0;
    this.playing = autoPlay;
    this.callbacks.onPlayingChange(autoPlay);
    this.updateSceneFromTime(0, true);
  }

  public setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = speed;
  }

  public setCameraPreset(presetId: BulletRampCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private updateSceneFromTime(t: number, forceEmit: boolean): void {
    const tel = sampleSimulation(this.sim, t);

    if (tel.mode === 'bullet') {
      const blockW = Math.max(0.45, this.config.blockLengthM * WORLD_SCALE);
      const blockCenterY = TRACK_TOP_Y + 0.07 + BLOCK_HEIGHT / 2;
      const blockLeftWorldX = physToWorldX(tel.x2);

      this.blockGroup.position.set(blockLeftWorldX + blockW / 2, blockCenterY, 0);

      // Bullet nose tip sits at physToWorldX(tel.x1)
      const bulletNoseX = physToWorldX(tel.x1);
      this.bulletGroup.position.set(bulletNoseX, blockCenterY, 0);

      // Penetration tunnel inside translucent block
      const tunnelLen = tel.xRel * WORLD_SCALE;
      if (tunnelLen > 0.008) {
        this.tunnelMesh.visible = true;
        this.tunnelMesh.scale.set(Math.min(blockW, tunnelLen), 1, 1);
        this.tunnelGlowRing.visible = true;
      } else {
        this.tunnelMesh.visible = false;
        this.tunnelGlowRing.visible = false;
      }

      // Tip thermal glow active during penetration
      const glowMat = this.bulletTipGlow.material as THREE.MeshBasicMaterial;
      glowMat.opacity = tel.phase === 'interact' ? 0.55 : 0;

      // Velocity arrows
      const vScale = 0.14;
      this._arrowOrigin.set(bulletNoseX - BULLET_LEN * 0.5, blockCenterY + 0.34, 0.08);
      this.arrow1.setVector(this._arrowOrigin, tel.v1x, 0, vScale, this.config.showVectors);

      this._arrowOrigin.set(blockLeftWorldX + blockW / 2, blockCenterY + BLOCK_HEIGHT / 2 + 0.18, 0.08);
      this.arrow2.setVector(this._arrowOrigin, tel.v2, 0, vScale, this.config.showVectors);

      // Projected label anchors
      this._label1Pos.set(bulletNoseX - 0.15, blockCenterY + 0.62, 0);
      this._label2Pos.set(blockLeftWorldX + blockW / 2, blockCenterY + BLOCK_HEIGHT / 2 + 0.52, 0);
      this._labelMetricPos.set(
        blockLeftWorldX + Math.min(blockW, Math.max(0.18, tunnelLen * 0.5)),
        blockCenterY - BLOCK_HEIGHT / 2 - 0.28,
        0.3
      );
    } else {
      const baseTopY = TRACK_TOP_Y + 0.08;
      const rampX = physToWorldX(tel.x2);
      const R = this.config.rampRadiusM * WORLD_SCALE;

      this.rampGroup.position.set(rampX, TRACK_TOP_Y, 0);

      // Slider contact point on track or concave arc
      const contactX = physToWorldX(tel.x1);
      const contactY = baseTopY + tel.y1 * WORLD_SCALE;
      const phi = tel.phiRad;
      const nx = -Math.sin(phi);
      const ny = Math.cos(phi);

      const sliderCenterX = contactX + nx * (SLIDER_H / 2);
      const sliderCenterY = contactY + ny * (SLIDER_H / 2);

      this.sliderGroup.position.set(sliderCenterX, sliderCenterY, 0);
      this.sliderGroup.rotation.set(0, 0, phi);

      // Height guide line when elevated
      if (tel.heightM > 0.02) {
        this.heightGuideLine.visible = true;
        const pos = this.heightGuideLine.geometry.attributes.position as THREE.BufferAttribute;
        pos.setXYZ(0, contactX, baseTopY, 0.52);
        pos.setXYZ(1, contactX, contactY, 0.52);
        pos.needsUpdate = true;
        this.heightGuideLine.computeLineDistances();
      } else {
        this.heightGuideLine.visible = false;
      }

      // h_max reference horizontal line on the ramp
      const hMaxY = baseTopY + Math.min(tel.hMaxM, this.config.rampRadiusM + 0.55) * WORLD_SCALE;
      this.hMaxGuideLine.position.set(rampX + R * 0.85, hMaxY, 0.52);
      this.hMaxGuideLine.computeLineDistances();

      // Velocity arrows
      const vScale = 0.28;
      this._arrowOrigin.set(sliderCenterX, sliderCenterY + 0.24, 0.12);
      this.arrow1.setVector(this._arrowOrigin, tel.v1x, tel.v1y, vScale, this.config.showVectors);

      this._arrowOrigin.set(rampX + R * 0.65, baseTopY + R * 0.35, 0.56);
      this.arrow2.setVector(this._arrowOrigin, tel.v2, 0, vScale, this.config.showVectors);

      // Projected label anchors
      this._label1Pos.set(sliderCenterX, sliderCenterY + 0.52, 0);
      this._label2Pos.set(rampX + R * 0.65, baseTopY + R + 0.32, 0);
      this._labelMetricPos.set(contactX + 0.38, (baseTopY + contactY) * 0.5, 0.52);
    }

    const now = performance.now();
    if (forceEmit || now - this.lastEmitTime > 32) {
      this.lastEmitTime = now;
      this.callbacks.onTelemetry(tel);
    }

    this.emitLabels(tel);
  }

  private emitLabels(tel: BulletBlockRampTelemetry): void {
    const cam = this.stage.camera;
    const body1 = projectWorldToScreen(this._label1Pos, cam, this.container);
    const body2 = projectWorldToScreen(this._label2Pos, cam, this.container);
    const showMetric =
      tel.mode === 'bullet' ? tel.xRel > 0.01 : tel.heightM > 0.03;
    const metric = showMetric
      ? projectWorldToScreen(this._labelMetricPos, cam, this.container)
      : { x: 0, y: 0, visible: false };

    this.callbacks.onLabels({ body1, body2, metric });
  }

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  private updateNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastInteractive(e: PointerEvent): boolean {
    this.updateNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    const activeTargets =
      this.config.mode === 'bullet'
        ? [this.bulletGroup, this.blockGroup]
        : [this.sliderGroup, this.rampGroup];
    return this.raycaster.intersectObjects(activeTargets, true).length > 0;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownOnCanvas = true;
    this.pointerDownClient = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.pointerDownOnCanvas) return;
    const hit = this.raycastInteractive(e);
    this.stage.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    const dx = e.clientX - this.pointerDownClient.x;
    const dy = e.clientY - this.pointerDownClient.y;
    if (Math.hypot(dx, dy) > 6) return;

    if (this.raycastInteractive(e)) {
      this.callbacks.onObjectClick();
    }
  };

  private onResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.playing) {
      this.time += dt * this.playbackSpeed;
      if (this.time >= this.sim.duration) {
        this.time = this.sim.duration;
        this.playing = false;
        this.callbacks.onPlayingChange(false);
        this.updateSceneFromTime(this.time, true);
      } else {
        this.updateSceneFromTime(this.time, false);
      }
    } else {
      this.emitLabels(sampleSimulation(this.sim, this.time));
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
