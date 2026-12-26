import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { CloudChamberPhysics } from './physics';
import { createBaseNameplateTexture, createChamberFloorTexture } from './textures';
import {
  CHAMBER_RADIUS,
  CLOUD_CHAMBER_CAMERA_PRESETS,
  CloudChamberCameraPresetId,
  CloudChamberParams,
  CloudChamberSimState,
  DECAY_PLANE_Y,
  TIMELINE_DURATION,
} from './types';

const TUBE_SEGMENTS = 180;
const TUBE_RADIAL = 10;

export interface CloudChamberLabelAnchors {
  decayHint: ProjectedPoint;
  lightTag: ProjectedPoint;
  heavyTag: ProjectedPoint;
  radiusLightTag: ProjectedPoint;
  radiusHeavyTag: ProjectedPoint;
  fieldBTag: ProjectedPoint;
}

export interface CloudChamberCallbacks {
  onStateChange: (state: CloudChamberSimState) => void;
  onLabels: (anchors: CloudChamberLabelAnchors) => void;
  onTriggerDecay: () => void;
}

interface VectorArrow {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  setVector: (origin: THREE.Vector3, dir: THREE.Vector3, length: number) => void;
  setVisible: (v: boolean) => void;
}

function createVectorArrow(
  colorHex: number,
  emissiveHex = 0x000000,
  emissiveIntensity = 0.25,
  opacity = 1
): VectorArrow {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: emissiveHex,
    emissiveIntensity,
    roughness: 0.3,
    metalness: 0.12,
    transparent: opacity < 1,
    opacity,
  });

  const shaftGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 12);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);

  const headGeo = new THREE.ConeGeometry(0.088, 0.24, 14);
  headGeo.translate(0, 0.12, 0);
  const head = new THREE.Mesh(headGeo, mat);

  group.add(shaft, head);
  group.visible = false;

  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const normDir = new THREE.Vector3();

  return {
    group,
    shaft,
    head,
    setVector(origin, dir, length) {
      if (length < 0.08) {
        group.visible = false;
        return;
      }
      group.visible = true;
      group.position.copy(origin);
      normDir.copy(dir).normalize();
      quat.setFromUnitVectors(up, normDir);
      group.quaternion.copy(quat);

      const headLen = Math.min(0.24, length * 0.45);
      const shaftLen = Math.max(0.02, length - headLen);
      shaft.scale.set(1, shaftLen, 1);
      head.position.set(0, shaftLen, 0);
      head.scale.set(1, headLen / 0.24, 1);
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}

export class CloudChamberScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: CloudChamberCallbacks;
  private anisotropy: number;

  private physics: CloudChamberPhysics;
  private currentTime = 0;
  private playing = false;
  private speed = 1.0;
  private showVectors = true;

  // Static apparatus (chamber, base, nameplate) vs dynamic tracks
  private staticGroup = new THREE.Group();
  private dynamicGroup = new THREE.Group();
  private staticGeos: THREE.BufferGeometry[] = [];
  private staticMats: THREE.Material[] = [];
  private staticTexs: THREE.Texture[] = [];
  private dynGeos: THREE.BufferGeometry[] = [];
  private dynMats: THREE.Material[] = [];

  // Dynamic elements
  private parentNucleusGroup!: THREE.Group;
  private parentHaloRing!: THREE.Mesh;
  private parentHitMesh!: THREE.Mesh;
  private decayFlashRing!: THREE.Mesh;
  private tangentPin!: THREE.Mesh;

  private lightSphere!: THREE.Mesh;
  private heavySphere!: THREE.Mesh;
  private lightTubeGeo!: THREE.TubeGeometry;
  private heavyTubeGeo!: THREE.TubeGeometry;

  private lightCenterMarker!: THREE.Mesh;
  private heavyCenterMarker!: THREE.Mesh;
  private lightRadiusLine!: THREE.Line;
  private heavyRadiusLine!: THREE.Line;
  private helperGroup!: THREE.Group;

  private fieldArrowsGroup!: THREE.Group;

  // Vector arrows
  private arrowLightV!: VectorArrow;
  private arrowLightF!: VectorArrow;
  private arrowHeavyV!: VectorArrow;
  private arrowHeavyF!: VectorArrow;

  // Interaction & raycasting
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private pointerDownOnCanvas = false;
  private hoveringNucleus = false;

  // Loop
  private rafId = 0;
  private lastFrameTs = 0;
  private lastTelemetryTs = 0;
  private elapsedIdle = 0;
  private disposed = false;

  // Reusable vectors
  private tmpV1 = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpV3 = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialParams: CloudChamberParams,
    callbacks: CloudChamberCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.physics = new CloudChamberPhysics(initialParams);

    this.stage = createStudioStage(container, {
      fov: 32,
      shadowExtent: 12,
      gridSize: 84,
      gridDivisions: 84,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      CLOUD_CHAMBER_CAMERA_PRESETS,
      'overview',
      {
        minDistance: 3.5,
        maxDistance: 28,
        minPolarAngle: 0.06,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 5.8,
      }
    );

    this.stage.scene.add(this.staticGroup);
    this.stage.scene.add(this.dynamicGroup);

    this.buildStaticApparatus();
    this.buildDynamicTracks();
    this.bindEvents();

    this.applyStateAtTime(0, true);
    this.lastFrameTs = performance.now();
    this.animate(this.lastFrameTs);
  }

  private trackStaticGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.staticGeos.push(g);
    return g;
  }

  private trackStaticMat<T extends THREE.Material>(m: T): T {
    this.staticMats.push(m);
    return m;
  }

  private trackStaticTex<T extends THREE.Texture>(t: T): T {
    this.staticTexs.push(t);
    return t;
  }

  private trackDynGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.dynGeos.push(g);
    return g;
  }

  private trackDynMat<T extends THREE.Material>(m: T): T {
    this.dynMats.push(m);
    return m;
  }

  private clearDynamic(): void {
    this.dynamicGroup.clear();
    this.dynGeos.forEach((g) => g.dispose());
    this.dynMats.forEach((m) => m.dispose());
    this.dynGeos = [];
    this.dynMats = [];
  }

  private buildStaticApparatus(): void {
    const brushedMetalMat = this.trackStaticMat(
      new THREE.MeshStandardMaterial({
        color: '#d9dde4',
        roughness: 0.34,
        metalness: 0.62,
      })
    );
    const darkAnodizedMat = this.trackStaticMat(
      new THREE.MeshStandardMaterial({
        color: '#252e3c',
        roughness: 0.45,
        metalness: 0.42,
      })
    );
    const plinthAlabasterMat = this.trackStaticMat(
      new THREE.MeshStandardMaterial({
        color: '#e6e2d8',
        roughness: 0.68,
        metalness: 0.06,
      })
    );
    const copperCoilMat = this.trackStaticMat(
      new THREE.MeshStandardMaterial({
        color: '#b4693a',
        roughness: 0.32,
        metalness: 0.78,
      })
    );

    // 1. Machined Studio Base Plinth (cylindrical stepped pedestal + front nameplate housing)
    const lowerBase = new THREE.Mesh(
      this.trackStaticGeo(new THREE.CylinderGeometry(4.85, 5.02, 0.36, 72)),
      plinthAlabasterMat
    );
    lowerBase.position.y = 0.22;
    lowerBase.castShadow = true;
    lowerBase.receiveShadow = true;
    this.staticGroup.add(lowerBase);

    const upperBaseRing = new THREE.Mesh(
      this.trackStaticGeo(new THREE.CylinderGeometry(4.52, 4.68, 0.22, 72)),
      darkAnodizedMat
    );
    upperBaseRing.position.y = 0.49;
    upperBaseRing.castShadow = true;
    upperBaseRing.receiveShadow = true;
    this.staticGroup.add(upperBaseRing);

    // 4 rubber feet under base
    const footGeo = this.trackStaticGeo(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 20));
    const footMat = this.trackStaticMat(
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85, metalness: 0.05 })
    );
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(Math.cos(ang) * 4.35, 0.04, Math.sin(ang) * 4.35);
      this.staticGroup.add(foot);
    }

    // 2. Front Angled 3D Engraved Nameplate (1:1 aspect ratio, ONLY "磁场云室衰变演示仪")
    const plateW = 3.8;
    const plateH = 0.44;
    const plateHousing = new THREE.Mesh(
      this.trackStaticGeo(new THREE.BoxGeometry(plateW + 0.14, plateH + 0.1, 0.28)),
      darkAnodizedMat
    );
    plateHousing.position.set(0, 0.3, 4.92);
    plateHousing.rotation.x = -0.26;
    plateHousing.castShadow = true;
    this.staticGroup.add(plateHousing);

    const plateTex = this.trackStaticTex(
      createBaseNameplateTexture(plateW, plateH, this.anisotropy)
    );
    const plateMat = this.trackStaticMat(
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.42,
        metalness: 0.18,
      })
    );
    const plateFace = new THREE.Mesh(
      this.trackStaticGeo(new THREE.PlaneGeometry(plateW, plateH)),
      plateMat
    );
    plateFace.position.set(0, 0.3 + Math.sin(0.26) * 0.145, 4.92 + Math.cos(0.26) * 0.145);
    plateFace.rotation.x = -0.26;
    this.staticGroup.add(plateFace);

    // 3. Dark Velvet Calibrated Chamber Floor (2048x2048 1:1 texture)
    const floorTex = this.trackStaticTex(createChamberFloorTexture(this.anisotropy));
    const chamberFloor = new THREE.Mesh(
      this.trackStaticGeo(new THREE.CircleGeometry(CHAMBER_RADIUS, 96)),
      this.trackStaticMat(
        new THREE.MeshStandardMaterial({
          map: floorTex,
          roughness: 0.86,
          metalness: 0.05,
        })
      )
    );
    chamberFloor.rotation.x = -Math.PI / 2;
    chamberFloor.position.y = 0.605;
    chamberFloor.receiveShadow = true;
    this.staticGroup.add(chamberFloor);

    // Subtle stem from chamber floor origin O up to decay plane
    const originStem = new THREE.Mesh(
      this.trackStaticGeo(new THREE.CylinderGeometry(0.022, 0.022, DECAY_PLANE_Y - 0.61, 12)),
      this.trackStaticMat(
        new THREE.MeshStandardMaterial({
          color: '#fbbf24',
          emissive: '#d97706',
          emissiveIntensity: 0.35,
          roughness: 0.35,
          metalness: 0.5,
          transparent: true,
          opacity: 0.65,
        })
      )
    );
    originStem.position.y = (0.61 + DECAY_PLANE_Y) / 2;
    this.staticGroup.add(originStem);

    // 4. Cylindrical Borosilicate Glass Wilson Cloud Chamber Wall
    const chamberH = 2.0;
    const glassWall = new THREE.Mesh(
      this.trackStaticGeo(
        new THREE.CylinderGeometry(CHAMBER_RADIUS + 0.05, CHAMBER_RADIUS + 0.05, chamberH, 80, 1, true)
      ),
      this.trackStaticMat(
        new THREE.MeshPhysicalMaterial({
          color: '#e0f2fe',
          roughness: 0.08,
          metalness: 0.05,
          transparent: true,
          opacity: 0.17,
          depthWrite: false,
          side: THREE.DoubleSide,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        })
      )
    );
    glassWall.position.y = 0.6 + chamberH / 2;
    this.staticGroup.add(glassWall);

    // Bottom & Top Machined Retaining Flange Rings
    const lowerFlange = new THREE.Mesh(
      this.trackStaticGeo(new THREE.TorusGeometry(CHAMBER_RADIUS + 0.08, 0.09, 16, 80)),
      brushedMetalMat
    );
    lowerFlange.rotation.x = Math.PI / 2;
    lowerFlange.position.y = 0.62;
    this.staticGroup.add(lowerFlange);

    const upperFlange = new THREE.Mesh(
      this.trackStaticGeo(new THREE.TorusGeometry(CHAMBER_RADIUS + 0.08, 0.085, 16, 80)),
      brushedMetalMat
    );
    upperFlange.rotation.x = Math.PI / 2;
    upperFlange.position.y = 0.6 + chamberH;
    this.staticGroup.add(upperFlange);

    // External Helmholtz magnetic coil accent rings (copper)
    const coilLower = new THREE.Mesh(
      this.trackStaticGeo(new THREE.TorusGeometry(CHAMBER_RADIUS + 0.24, 0.055, 14, 80)),
      copperCoilMat
    );
    coilLower.rotation.x = Math.PI / 2;
    coilLower.position.y = 0.92;
    this.staticGroup.add(coilLower);

    const coilUpper = new THREE.Mesh(
      this.trackStaticGeo(new THREE.TorusGeometry(CHAMBER_RADIUS + 0.24, 0.055, 14, 80)),
      copperCoilMat
    );
    coilUpper.rotation.x = Math.PI / 2;
    coilUpper.position.y = 2.28;
    this.staticGroup.add(coilUpper);

    // 4 vertical brass/aluminum support posts holding the upper flange & Helmholtz coils
    const postGeo = this.trackStaticGeo(new THREE.CylinderGeometry(0.055, 0.055, chamberH + 0.08, 16));
    const boltGeo = this.trackStaticGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.07, 6));
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const rPost = CHAMBER_RADIUS + 0.24;
      const post = new THREE.Mesh(postGeo, brushedMetalMat);
      post.position.set(Math.cos(ang) * rPost, 0.6 + chamberH / 2, Math.sin(ang) * rPost);
      post.castShadow = true;
      this.staticGroup.add(post);

      const capBolt = new THREE.Mesh(boltGeo, darkAnodizedMat);
      capBolt.position.set(Math.cos(ang) * rPost, 0.64 + chamberH, Math.sin(ang) * rPost);
      this.staticGroup.add(capBolt);
    }

    // 5. Uniform Vertical Downward Magnetic Field B Arrows (sky blue)
    this.fieldArrowsGroup = new THREE.Group();
    const bMat = this.trackStaticMat(
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#0369a1',
        emissiveIntensity: 0.2,
        roughness: 0.35,
        metalness: 0.1,
        transparent: true,
        opacity: 0.58,
      })
    );
    const bShaftGeo = this.trackStaticGeo(new THREE.CylinderGeometry(0.024, 0.024, 1.55, 10));
    const bHeadGeo = this.trackStaticGeo(new THREE.ConeGeometry(0.075, 0.22, 12));

    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4 + Math.PI / 8;
      const rB = 3.55;
      const arrow = new THREE.Group();
      const shaft = new THREE.Mesh(bShaftGeo, bMat);
      shaft.position.y = 0.11;
      const head = new THREE.Mesh(bHeadGeo, bMat);
      head.rotation.x = Math.PI; // point downward (-Y)
      head.position.y = -0.76;
      arrow.add(shaft, head);
      arrow.position.set(Math.cos(ang) * rB, 1.88, Math.sin(ang) * rB);
      this.fieldArrowsGroup.add(arrow);
    }
    this.staticGroup.add(this.fieldArrowsGroup);
  }

  private buildDynamicTracks(): void {
    this.clearDynamic();
    const { derived, params } = this.physics;
    const isAlpha = params.mode === 'alpha';

    // Color semantics:
    // Light emitted particle: vivid blue for alpha (+2e), luminous cyan-violet for beta (-e)
    // Heavy daughter nucleus: warm rose-crimson
    const lightColor = isAlpha ? 0x38bdf8 : 0x22d3ee;
    const lightEmissive = isAlpha ? 0x0284c7 : 0x0891b2;
    const heavyColor = 0xfb7185;
    const heavyEmissive = 0xe11d48;

    // 1. Clickable Parent Nucleus Cluster at (0, DECAY_PLANE_Y, 0)
    this.parentNucleusGroup = new THREE.Group();
    this.parentNucleusGroup.position.set(0, DECAY_PLANE_Y, 0);

    const protonMat = this.trackDynMat(
      new THREE.MeshStandardMaterial({
        color: '#f43f5e',
        emissive: '#be123c',
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.15,
      })
    );
    const neutronMat = this.trackDynMat(
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        emissive: '#475569',
        emissiveIntensity: 0.28,
        roughness: 0.32,
        metalness: 0.2,
      })
    );
    const nucleonGeo = this.trackDynGeo(new THREE.SphereGeometry(0.115, 16, 16));

    // Compact spherical cluster of 14 nucleons
    const offsets: [number, number, number, boolean][] = [
      [0, 0, 0, true],
      [0.12, 0.06, 0.05, false],
      [-0.12, 0.05, 0.06, true],
      [0.04, -0.12, 0.07, false],
      [-0.05, 0.12, -0.05, false],
      [0.1, -0.05, -0.1, true],
      [-0.1, -0.08, -0.08, false],
      [0.02, 0.08, 0.13, true],
      [-0.03, -0.04, -0.14, true],
      [0.14, -0.02, 0.01, false],
      [-0.14, 0.01, -0.02, true],
      [0.06, 0.12, -0.06, true],
      [-0.07, -0.11, 0.06, false],
      [0.0, 0.0, -0.13, false],
    ];
    offsets.forEach(([ox, oy, oz, isProton]) => {
      const m = new THREE.Mesh(nucleonGeo, isProton ? protonMat : neutronMat);
      m.position.set(ox, oy, oz);
      this.parentNucleusGroup.add(m);
    });

    // Soft pulsing clickable ring around parent nucleus
    this.parentHaloRing = new THREE.Mesh(
      this.trackDynGeo(new THREE.TorusGeometry(0.36, 0.022, 12, 48)),
      this.trackDynMat(
        new THREE.MeshStandardMaterial({
          color: '#34d399',
          emissive: '#10b981',
          emissiveIntensity: 0.75,
          roughness: 0.2,
          transparent: true,
          opacity: 0.85,
        })
      )
    );
    this.parentHaloRing.rotation.x = Math.PI / 2;
    this.parentNucleusGroup.add(this.parentHaloRing);

    // Invisible generous hitbox for easy clicking
    this.parentHitMesh = new THREE.Mesh(
      this.trackDynGeo(new THREE.SphereGeometry(0.54, 16, 16)),
      this.trackDynMat(
        new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      )
    );
    this.parentNucleusGroup.add(this.parentHitMesh);
    this.dynamicGroup.add(this.parentNucleusGroup);

    // 2. Expanding Decay Flash Ring + Tangent Origin Pin
    this.decayFlashRing = new THREE.Mesh(
      this.trackDynGeo(new THREE.RingGeometry(0.18, 0.34, 48)),
      this.trackDynMat(
        new THREE.MeshBasicMaterial({
          color: '#fde047',
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      )
    );
    this.decayFlashRing.rotation.x = -Math.PI / 2;
    this.decayFlashRing.position.set(0, DECAY_PLANE_Y + 0.01, 0);
    this.dynamicGroup.add(this.decayFlashRing);

    this.tangentPin = new THREE.Mesh(
      this.trackDynGeo(new THREE.SphereGeometry(0.068, 16, 16)),
      this.trackDynMat(
        new THREE.MeshStandardMaterial({
          color: '#fbbf24',
          emissive: '#f59e0b',
          emissiveIntensity: 0.65,
          roughness: 0.25,
        })
      )
    );
    this.tangentPin.position.set(0, DECAY_PLANE_Y, 0);
    this.tangentPin.visible = false;
    this.dynamicGroup.add(this.tangentPin);

    // 3. Full-Circle Ghost Reference Rings (dashed subtle guides)
    const lightPts2D = this.physics.buildCirclePoints('light', TUBE_SEGMENTS);
    const heavyPts2D = this.physics.buildCirclePoints('heavy', TUBE_SEGMENTS);

    const lightVecs = lightPts2D.map((p) => new THREE.Vector3(p.x, DECAY_PLANE_Y, p.z));
    const heavyVecs = heavyPts2D.map((p) => new THREE.Vector3(p.x, DECAY_PLANE_Y, p.z));

    const makeGhostRing = (pts: THREE.Vector3[], colorHex: number) => {
      const geo = this.trackDynGeo(new THREE.BufferGeometry().setFromPoints(pts));
      const mat = this.trackDynMat(
        new THREE.LineDashedMaterial({
          color: colorHex,
          dashSize: 0.14,
          gapSize: 0.1,
          transparent: true,
          opacity: 0.34,
        })
      );
      const line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      return line;
    };

    this.dynamicGroup.add(makeGhostRing(lightVecs, lightColor));
    this.dynamicGroup.add(makeGhostRing(heavyVecs, heavyColor));

    // 4. Glowing 3D Cloud-Chamber Tube Trails (animated via drawRange)
    const lightCurve = new THREE.CatmullRomCurve3(lightVecs, false);
    this.lightTubeGeo = this.trackDynGeo(
      new THREE.TubeGeometry(lightCurve, TUBE_SEGMENTS, 0.044, TUBE_RADIAL, false)
    );
    const lightTubeMesh = new THREE.Mesh(
      this.lightTubeGeo,
      this.trackDynMat(
        new THREE.MeshStandardMaterial({
          color: lightColor,
          emissive: lightEmissive,
          emissiveIntensity: 0.85,
          roughness: 0.22,
          metalness: 0.05,
        })
      )
    );
    this.dynamicGroup.add(lightTubeMesh);

    const heavyCurve = new THREE.CatmullRomCurve3(heavyVecs, false);
    this.heavyTubeGeo = this.trackDynGeo(
      new THREE.TubeGeometry(heavyCurve, TUBE_SEGMENTS, 0.052, TUBE_RADIAL, false)
    );
    const heavyTubeMesh = new THREE.Mesh(
      this.heavyTubeGeo,
      this.trackDynMat(
        new THREE.MeshStandardMaterial({
          color: heavyColor,
          emissive: heavyEmissive,
          emissiveIntensity: 0.85,
          roughness: 0.22,
          metalness: 0.05,
        })
      )
    );
    this.dynamicGroup.add(heavyTubeMesh);

    // 5. Moving Particle Spheres
    this.lightSphere = new THREE.Mesh(
      this.trackDynGeo(new THREE.SphereGeometry(isAlpha ? 0.135 : 0.105, 22, 22)),
      this.trackDynMat(
        new THREE.MeshStandardMaterial({
          color: '#e0f2fe',
          emissive: lightColor,
          emissiveIntensity: 1.0,
          roughness: 0.18,
        })
      )
    );
    this.lightSphere.visible = false;
    this.dynamicGroup.add(this.lightSphere);

    this.heavySphere = new THREE.Mesh(
      this.trackDynGeo(new THREE.SphereGeometry(0.185, 24, 24)),
      this.trackDynMat(
        new THREE.MeshStandardMaterial({
          color: '#ffe4e6',
          emissive: heavyEmissive,
          emissiveIntensity: 0.9,
          roughness: 0.2,
        })
      )
    );
    this.heavySphere.visible = false;
    this.dynamicGroup.add(this.heavySphere);

    // 6. Helper Geometry (circle centers O1, O2 + dynamic radius lines)
    this.helperGroup = new THREE.Group();

    const centerGeo = this.trackDynGeo(new THREE.SphereGeometry(0.055, 14, 14));
    this.lightCenterMarker = new THREE.Mesh(
      centerGeo,
      this.trackDynMat(
        new THREE.MeshStandardMaterial({
          color: lightColor,
          emissive: lightEmissive,
          emissiveIntensity: 0.6,
        })
      )
    );
    this.lightCenterMarker.position.set(derived.centerLightX, DECAY_PLANE_Y, 0);
    this.helperGroup.add(this.lightCenterMarker);

    this.heavyCenterMarker = new THREE.Mesh(
      centerGeo,
      this.trackDynMat(
        new THREE.MeshStandardMaterial({
          color: heavyColor,
          emissive: heavyEmissive,
          emissiveIntensity: 0.6,
        })
      )
    );
    this.heavyCenterMarker.position.set(derived.centerHeavyX, DECAY_PLANE_Y, 0);
    this.helperGroup.add(this.heavyCenterMarker);

    const makeRadiusLine = (colorHex: number) => {
      const geo = this.trackDynGeo(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, DECAY_PLANE_Y, 0),
          new THREE.Vector3(0, DECAY_PLANE_Y, 0),
        ])
      );
      const mat = this.trackDynMat(
        new THREE.LineBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.72,
        })
      );
      return new THREE.Line(geo, mat);
    };

    this.lightRadiusLine = makeRadiusLine(lightColor);
    this.heavyRadiusLine = makeRadiusLine(heavyColor);
    this.helperGroup.add(this.lightRadiusLine, this.heavyRadiusLine);
    this.dynamicGroup.add(this.helperGroup);

    // 7. Sculpted 3D Velocity (emerald) & Lorentz Force (amber-orange) Vector Arrows
    this.arrowLightV = createVectorArrow(0x10b981, 0x059669, 0.35);
    this.arrowLightF = createVectorArrow(0xf97316, 0xea580c, 0.35);
    this.arrowHeavyV = createVectorArrow(0x10b981, 0x059669, 0.35);
    this.arrowHeavyF = createVectorArrow(0xf97316, 0xea580c, 0.35);
    this.dynamicGroup.add(
      this.arrowLightV.group,
      this.arrowLightF.group,
      this.arrowHeavyV.group,
      this.arrowHeavyF.group
    );
  }

  private applyStateAtTime(t: number, forceTelemetry = false): void {
    this.currentTime = Math.max(0, Math.min(TIMELINE_DURATION, t));
    const state = this.physics.sample(this.currentTime);
    const { derived } = this.physics;

    // Parent nucleus vs decayed products
    this.parentNucleusGroup.visible = !state.decayed;
    this.tangentPin.visible = state.decayed;
    this.lightSphere.visible = state.decayed;
    this.heavySphere.visible = state.decayed;

    // Flash ring
    if (state.decayFlash > 0.01) {
      this.decayFlashRing.visible = true;
      const scale = 1 + (1 - state.decayFlash) * 4.5;
      this.decayFlashRing.scale.set(scale, scale, 1);
      (this.decayFlashRing.material as THREE.MeshBasicMaterial).opacity = state.decayFlash * 0.78;
    } else {
      this.decayFlashRing.visible = false;
    }

    // Update tube draw ranges
    const segCount = Math.floor(state.progress * TUBE_SEGMENTS);
    const indexCount = segCount * TUBE_RADIAL * 6;
    this.lightTubeGeo.setDrawRange(0, indexCount);
    this.heavyTubeGeo.setDrawRange(0, indexCount);

    // Particle positions
    this.lightSphere.position.set(state.light.x, DECAY_PLANE_Y, state.light.z);
    this.heavySphere.position.set(state.heavy.x, DECAY_PLANE_Y, state.heavy.z);

    // Helper geometry & vectors
    const showHelpers = state.decayed && this.showVectors;
    this.helperGroup.visible = showHelpers;

    if (showHelpers) {
      // Update radius lines
      const lPosAttr = this.lightRadiusLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      lPosAttr.setXYZ(0, derived.centerLightX, DECAY_PLANE_Y, 0);
      lPosAttr.setXYZ(1, state.light.x, DECAY_PLANE_Y, state.light.z);
      lPosAttr.needsUpdate = true;

      const hPosAttr = this.heavyRadiusLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      hPosAttr.setXYZ(0, derived.centerHeavyX, DECAY_PLANE_Y, 0);
      hPosAttr.setXYZ(1, state.heavy.x, DECAY_PLANE_Y, state.heavy.z);
      hPosAttr.needsUpdate = true;

      // Light particle vectors
      this.tmpV1.set(state.light.x, DECAY_PLANE_Y, state.light.z);
      this.tmpV2.set(state.light.vx, 0, state.light.vz);
      this.arrowLightV.setVector(this.tmpV1, this.tmpV2, 0.92);

      this.tmpV3.set(state.light.fx, 0, state.light.fz);
      this.arrowLightF.setVector(this.tmpV1, this.tmpV3, Math.min(0.82, derived.rLight * 0.65));

      // Heavy daughter vectors
      this.tmpV1.set(state.heavy.x, DECAY_PLANE_Y, state.heavy.z);
      this.tmpV2.set(state.heavy.vx, 0, state.heavy.vz);
      this.arrowHeavyV.setVector(this.tmpV1, this.tmpV2, 0.66);

      this.tmpV3.set(state.heavy.fx, 0, state.heavy.fz);
      this.arrowHeavyF.setVector(
        this.tmpV1,
        this.tmpV3,
        Math.max(0.28, Math.min(0.62, derived.rHeavy * 0.85))
      );
    } else {
      this.arrowLightV.setVisible(false);
      this.arrowLightF.setVisible(false);
      this.arrowHeavyV.setVisible(false);
      this.arrowHeavyF.setVisible(false);
    }

    const now = performance.now();
    if (forceTelemetry || now - this.lastTelemetryTs > 32) {
      this.lastTelemetryTs = now;
      this.callbacks.onStateChange(state);
    }
  }

  private updateLabels(): void {
    const state = this.physics.sample(this.currentTime);
    const { derived } = this.physics;
    const cam = this.stage.camera;
    const el = this.container;
    const hidden: ProjectedPoint = { x: 0, y: 0, visible: false };

    // 1. Click-to-decay hint above parent nucleus
    const decayHint = !state.decayed
      ? projectWorldToScreen(this.tmpV1.set(0, DECAY_PLANE_Y + 0.68, 0), cam, el)
      : hidden;

    // 2. Particle tags
    const lightTag = state.decayed
      ? projectWorldToScreen(
          this.tmpV1.set(state.light.x, DECAY_PLANE_Y + 0.42, state.light.z),
          cam,
          el
        )
      : hidden;

    const heavyTag = state.decayed
      ? projectWorldToScreen(
          this.tmpV1.set(state.heavy.x, DECAY_PLANE_Y + 0.46, state.heavy.z),
          cam,
          el
        )
      : hidden;

    // 3. Radius tags at midpoint of each radius when vectors enabled
    const radiusLightTag =
      state.decayed && this.showVectors
        ? projectWorldToScreen(
            this.tmpV1.set(
              (derived.centerLightX + state.light.x) * 0.5,
              DECAY_PLANE_Y + 0.18,
              state.light.z * 0.5
            ),
            cam,
            el
          )
        : hidden;

    const radiusHeavyTag =
      state.decayed && this.showVectors && derived.rHeavy >= 0.24
        ? projectWorldToScreen(
            this.tmpV1.set(
              (derived.centerHeavyX + state.heavy.x) * 0.5,
              DECAY_PLANE_Y - 0.16,
              state.heavy.z * 0.5
            ),
            cam,
            el
          )
        : hidden;

    // 4. Magnetic field B label on right rim
    const fieldBTag = projectWorldToScreen(this.tmpV1.set(-3.55, 2.78, -1.48), cam, el);

    this.callbacks.onLabels({
      decayHint,
      lightTag,
      heavyTag,
      radiusLightTag,
      radiusHeavyTag,
      fieldBTag,
    });
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTestParentNucleus(): boolean {
    if (this.currentTime > 1e-4 || !this.parentHitMesh) return false;
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.parentHitMesh, false);
    return hits.length > 0;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownOnCanvas = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updatePointerNDC(e);
    const hit = this.hitTestParentNucleus();
    if (hit !== this.hoveringNucleus) {
      this.hoveringNucleus = hit;
      this.stage.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownOnCanvas) return;
    this.pointerDownOnCanvas = false;

    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) return;

    this.updatePointerNDC(e);
    if (this.hitTestParentNucleus()) {
      this.hoveringNucleus = false;
      this.stage.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onTriggerDecay();
    }
  };

  private onResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  private animate = (ts: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTs) / 1000));
    this.lastFrameTs = ts;
    this.elapsedIdle += dt;

    // Gentle breathing animation on un-decayed parent nucleus
    if (this.parentNucleusGroup && this.parentNucleusGroup.visible) {
      const pulse = 1 + Math.sin(this.elapsedIdle * 3.4) * 0.06;
      const hoverBoost = this.hoveringNucleus ? 1.14 : 1.0;
      this.parentNucleusGroup.scale.setScalar(hoverBoost);
      this.parentNucleusGroup.rotation.y += dt * 0.55;
      this.parentHaloRing.scale.setScalar(pulse);
    }

    if (this.playing) {
      const nextT = this.currentTime + dt * this.speed;
      if (nextT >= TIMELINE_DURATION) {
        this.playing = false;
        this.applyStateAtTime(TIMELINE_DURATION, true);
      } else {
        this.applyStateAtTime(nextT, false);
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.updateLabels();
  };

  // --- Public API ---

  public updateParams(nextParams: CloudChamberParams): void {
    this.physics = new CloudChamberPhysics(nextParams);
    this.buildDynamicTracks();
    this.applyStateAtTime(this.currentTime, true);
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public setShowVectors(show: boolean): void {
    this.showVectors = show;
    this.applyStateAtTime(this.currentTime, true);
  }

  public seek(t: number): void {
    this.applyStateAtTime(t, true);
  }

  public setCameraPreset(presetId: CloudChamberCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public getPhysics(): CloudChamberPhysics {
    return this.physics;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.clearDynamic();
    this.staticGroup.clear();
    this.staticGeos.forEach((g) => g.dispose());
    this.staticMats.forEach((m) => m.dispose());
    this.staticTexs.forEach((t) => t.dispose());

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
