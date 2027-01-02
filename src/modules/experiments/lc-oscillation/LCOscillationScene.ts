import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  evaluateLCState,
  getVisualPeriodSeconds,
  wrapPhaseFrac,
} from './physics';
import {
  createBaseNameplateTexture,
  createBreadboardDeckTexture,
  createChargeBadgeTexture,
  createSilkscreenLabelTexture,
} from './textures';
import {
  LC_CAMERA_PRESETS,
  LCCameraPresetId,
  LCConfig,
  LCTelemetry,
} from './types';

export interface LCLabels {
  capacitorLabel: ProjectedPoint;
  inductorLabel: ProjectedPoint;
  switchLabel: ProjectedPoint;
}

export interface LCSceneCallbacks {
  onTelemetry: (telemetry: LCTelemetry) => void;
  onSwitchToggle: (closed: boolean) => void;
  onLabels: (labels: LCLabels) => void;
}

type InstrumentId = 'capacitor' | 'inductor' | 'switch';

interface InstrumentRig {
  id: InstrumentId;
  group: THREE.Group;
  defaultPos: { x: number; z: number };
  halfW: number;
  halfD: number;
  hitTargets: THREE.Object3D[];
}

interface WireStream {
  mesh: THREE.Mesh;
  curve: THREE.Curve<THREE.Vector3>;
  beads: THREE.Mesh[];
  beadPhases: number[];
}

const DECK_W = 9.4;
const DECK_D = 5.2;
const DECK_H = 0.24;
const DECK_Y = DECK_H;
const DECK_MARGIN = 0.24;

const DEFAULT_POS: Record<InstrumentId, { x: number; z: number }> = {
  capacitor: { x: -2.65, z: -0.25 },
  inductor: { x: 2.65, z: -0.25 },
  switch: { x: 0.0, z: 1.52 },
};

const WIRE_RADIUS = 0.025;
const BEAD_RADIUS = 0.038;
const LANE_Y = DECK_Y + 0.088;

const LOCAL_TERMINALS = {
  capTop: new THREE.Vector3(0.0, DECK_Y + 0.24, -0.56),
  capBot: new THREE.Vector3(0.0, DECK_Y + 0.24, 0.56),
  indTop: new THREE.Vector3(0.0, DECK_Y + 0.24, -0.56),
  indBot: new THREE.Vector3(0.0, DECK_Y + 0.24, 0.56),
  swLeft: new THREE.Vector3(-0.56, DECK_Y + 0.24, 0.0),
  swRight: new THREE.Vector3(0.56, DECK_Y + 0.24, 0.0),
};

class SolenoidHelixCurve extends THREE.Curve<THREE.Vector3> {
  private length: number;
  private radius: number;
  private turns: number;

  constructor(length: number, radius: number, turns: number) {
    super();
    this.length = length;
    this.radius = radius;
    this.turns = turns;
  }

  public getPoint(t: number, optionalTarget = new THREE.Vector3()): THREE.Vector3 {
    const x = (t - 0.5) * this.length;
    const angle = t * this.turns * Math.PI * 2;
    const y = Math.cos(angle) * this.radius;
    const z = Math.sin(angle) * this.radius;
    return optionalTarget.set(x, y, z);
  }
}

function createOrthogonalRoundedCurve(
  rawPoints: THREE.Vector3[],
  cornerRadius = 0.16
): THREE.CurvePath<THREE.Vector3> | null {
  const pts: THREE.Vector3[] = [];
  for (const p of rawPoints) {
    if (pts.length === 0 || pts[pts.length - 1].distanceToSquared(p) > 1e-6) {
      pts.push(p.clone());
    }
  }
  if (pts.length < 2) return null;

  const path = new THREE.CurvePath<THREE.Vector3>();
  if (pts.length === 2) {
    path.add(new THREE.LineCurve3(pts[0], pts[1]));
    return path;
  }

  let cursor = pts[0].clone();
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const vIn = new THREE.Vector3().subVectors(curr, prev);
    const vOut = new THREE.Vector3().subVectors(next, curr);
    const lenIn = vIn.length();
    const lenOut = vOut.length();
    if (lenIn < 1e-4 || lenOut < 1e-4) continue;

    vIn.divideScalar(lenIn);
    vOut.divideScalar(lenOut);

    if (vIn.dot(vOut) > 0.998) continue;

    const r = Math.min(cornerRadius, lenIn * 0.42, lenOut * 0.42);
    const pStart = curr.clone().addScaledVector(vIn, -r);
    const pEnd = curr.clone().addScaledVector(vOut, r);

    if (cursor.distanceToSquared(pStart) > 1e-6) {
      path.add(new THREE.LineCurve3(cursor, pStart));
    }
    path.add(new THREE.QuadraticBezierCurve3(pStart, curr.clone(), pEnd));
    cursor = pEnd;
  }

  const last = pts[pts.length - 1];
  if (cursor.distanceToSquared(last) > 1e-6) {
    path.add(new THREE.LineCurve3(cursor, last));
  }

  return path.curves.length > 0 ? path : null;
}

export class LCOscillationScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: LCSceneCallbacks;
  private anisotropy: number;

  private config: LCConfig;
  private playing = true;
  private speed = 1;
  private phaseFrac = 0;

  private instruments = {} as Record<InstrumentId, InstrumentRig>;

  // Capacitor dynamic visuals
  private upperPlateMat!: THREE.MeshStandardMaterial;
  private lowerPlateMat!: THREE.MeshStandardMaterial;
  private upperTrimMat!: THREE.MeshStandardMaterial;
  private lowerTrimMat!: THREE.MeshStandardMaterial;
  private upperBadges: THREE.Sprite[] = [];
  private lowerBadges: THREE.Sprite[] = [];
  private posBadgeTex!: THREE.CanvasTexture;
  private negBadgeTex!: THREE.CanvasTexture;
  private eFieldArrows: THREE.Group[] = [];
  private eFieldMat!: THREE.MeshStandardMaterial;

  // Inductor dynamic visuals
  private coilCopperMat!: THREE.MeshStandardMaterial;
  private bFieldArrows: THREE.Group[] = [];
  private bFieldMat!: THREE.MeshStandardMaterial;
  private bFluxRings: THREE.Mesh[] = [];
  private bFluxRingMat!: THREE.MeshStandardMaterial;

  // Knife switch dynamic visuals
  private switchBladePivot = new THREE.Group();
  private switchBladeAngle = 0;
  private switchHitTargets: THREE.Object3D[] = [];

  // Dynamic wires & animated current beads
  private wiresGroup = new THREE.Group();
  private wireStreams: WireStream[] = [];
  private wireMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.42,
    metalness: 0.25,
  });
  private beadGeo = new THREE.SphereGeometry(BEAD_RADIUS, 14, 12);
  private posBeadMat = new THREE.MeshStandardMaterial({
    color: '#3b82f6',
    emissive: '#2563eb',
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.1,
  });
  private negBeadMat = new THREE.MeshStandardMaterial({
    color: '#f43f5e',
    emissive: '#e11d48',
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.1,
  });

  // Live world terminals & floating label anchors
  private terminals = {
    capTop: new THREE.Vector3(),
    capBot: new THREE.Vector3(),
    indTop: new THREE.Vector3(),
    indBot: new THREE.Vector3(),
    swLeft: new THREE.Vector3(),
    swRight: new THREE.Vector3(),
  };

  private labelAnchors = {
    capacitor: new THREE.Vector3(),
    inductor: new THREE.Vector3(),
    switch: new THREE.Vector3(),
  };

  // Dragging & click safety
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private deckDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DECK_Y);
  private dragHitPoint = new THREE.Vector3();
  private pointerDownOnCanvas = false;
  private pointerDownPos = { x: 0, y: 0 };
  private draggingId: InstrumentId | null = null;
  private dragOffset = { x: 0, z: 0 };
  private dragMoved = false;
  private dragHighlightRing!: THREE.Mesh;

  // Animation loop & resource tracking
  private rafId = 0;
  private lastFrameMs = 0;
  private telemetryAccum = 0;
  private disposableTextures: THREE.Texture[] = [];
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialConfig: LCConfig,
    callbacks: LCSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      fov: 34,
      shadowExtent: 9.5,
    });
    this.anisotropy = Math.min(16, this.stage.renderer.capabilities.getMaxAnisotropy());

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      LC_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.4,
        maxDistance: 22,
        minHorizontalHalfSpan: 5.2,
      }
    );

    this.posBadgeTex = createChargeBadgeTexture('+', this.anisotropy);
    this.negBadgeTex = createChargeBadgeTexture('−', this.anisotropy);
    this.disposableTextures.push(this.posBadgeTex, this.negBadgeTex);

    this.buildWorkbench();
    this.buildCapacitor();
    this.buildInductor();
    this.buildSwitch();
    this.buildDragHighlight();

    this.stage.scene.add(this.wiresGroup);
    this.updateTerminalsAndAnchors();
    this.rebuildWires();

    this.applyVisualState(evaluateLCState(this.config, this.phaseFrac), 0);

    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  private buildWorkbench(): void {
    const deckGroup = new THREE.Group();

    const deckTex = createBreadboardDeckTexture(DECK_W, DECK_D, this.anisotropy);
    this.disposableTextures.push(deckTex);

    const sideMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.55,
      metalness: 0.15,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.62,
      metalness: 0.04,
    });

    const deckGeo = new THREE.BoxGeometry(DECK_W, DECK_H, DECK_D);
    const deckMesh = new THREE.Mesh(deckGeo, [
      sideMat,
      sideMat,
      topMat,
      sideMat,
      sideMat,
      sideMat,
    ]);
    deckMesh.position.y = DECK_H / 2;
    deckMesh.receiveShadow = true;
    deckMesh.castShadow = true;
    deckGroup.add(deckMesh);

    // Subtle dark aluminum trim frame around the deck
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.45,
      metalness: 0.5,
    });
    const trimH = 0.05;
    const frontTrim = new THREE.Mesh(
      new THREE.BoxGeometry(DECK_W + 0.06, trimH, 0.05),
      trimMat
    );
    frontTrim.position.set(0, trimH / 2 + 0.005, DECK_D / 2 + 0.01);
    deckGroup.add(frontTrim);

    // Angled front anodized nameplate (strict 1:1 aspect ratio, title ONLY)
    const plateW = 2.6;
    const plateH = 0.34;
    const plateTex = createBaseNameplateTexture(plateW, plateH, this.anisotropy);
    this.disposableTextures.push(plateTex);

    const plateHolder = new THREE.Group();
    plateHolder.position.set(0, 0.16, DECK_D / 2 + 0.11);
    plateHolder.rotation.x = -0.36;

    const plateBack = new THREE.Mesh(
      new RoundedBoxGeometry(plateW + 0.08, plateH + 0.06, 0.06, 3, 0.015),
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.42,
        metalness: 0.55,
      })
    );
    plateBack.castShadow = true;
    plateHolder.add(plateBack);

    const plateFace = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.34,
        metalness: 0.18,
      })
    );
    plateFace.position.z = 0.032;
    plateHolder.add(plateFace);
    deckGroup.add(plateHolder);

    this.stage.scene.add(deckGroup);
  }

  private createBindingPost(
    localPos: THREE.Vector3,
    capColor = '#d97706'
  ): THREE.Group {
    const g = new THREE.Group();
    g.position.copy(localPos);

    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a14a',
      roughness: 0.28,
      metalness: 0.85,
    });
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.075, 0.12, 16),
      brassMat
    );
    collar.position.y = -0.06;
    collar.castShadow = true;
    g.add(collar);

    const knob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.072, 0.085, 18),
      new THREE.MeshStandardMaterial({
        color: capColor,
        roughness: 0.38,
        metalness: 0.15,
      })
    );
    knob.position.y = 0.02;
    knob.castShadow = true;
    g.add(knob);

    return g;
  }

  private buildCapacitor(): void {
    const group = new THREE.Group();
    const pos = DEFAULT_POS.capacitor;
    group.position.set(pos.x, 0, pos.z);

    const baseW = 1.96;
    const baseH = 0.16;
    const baseD = 1.38;

    const baseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(baseW, baseH, baseD, 4, 0.025),
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.48,
        metalness: 0.22,
      })
    );
    baseMesh.position.y = DECK_Y + baseH / 2;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    // Silkscreen front label
    const lblW = 0.84;
    const lblH = 0.21;
    const lblTex = createSilkscreenLabelTexture(
      '电容 C',
      lblW,
      lblH,
      '#be123c',
      this.anisotropy
    );
    this.disposableTextures.push(lblTex);
    const lblMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(lblW, lblH),
      new THREE.MeshStandardMaterial({ map: lblTex, roughness: 0.45 })
    );
    lblMesh.rotation.x = -Math.PI / 2;
    lblMesh.position.set(-0.46, DECK_Y + baseH + 0.004, baseD / 2 - 0.16);
    group.add(lblMesh);

    // Acrylic support posts holding upper & lower horizontal plates
    const acrylicMat = new THREE.MeshPhysicalMaterial({
      color: '#e2e8f0',
      roughness: 0.12,
      metalness: 0.0,
      transmission: 0.62,
      transparent: true,
      opacity: 0.78,
    });
    const postXs = [-0.74, 0.74];
    const postZs = [-0.36, 0.36];
    for (const px of postXs) {
      for (const pz of postZs) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.036, 1.38, 12),
          acrylicMat
        );
        post.position.set(px, DECK_Y + baseH + 0.69, pz);
        post.castShadow = true;
        group.add(post);
      }
    }

    // Horizontal parallel plates (upper & lower)
    const plateW = 1.44;
    const plateT = 0.065;
    const plateD = 0.88;
    const lowerY = DECK_Y + 0.56;
    const upperY = DECK_Y + 1.5;

    this.upperPlateMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      emissive: '#e11d48',
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.78,
    });
    this.lowerPlateMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      emissive: '#2563eb',
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.78,
    });

    const upperPlate = new THREE.Mesh(
      new RoundedBoxGeometry(plateW, plateT, plateD, 3, 0.015),
      this.upperPlateMat
    );
    upperPlate.position.set(0, upperY, 0);
    upperPlate.castShadow = true;
    upperPlate.receiveShadow = true;
    group.add(upperPlate);

    const lowerPlate = new THREE.Mesh(
      new RoundedBoxGeometry(plateW, plateT, plateD, 3, 0.015),
      this.lowerPlateMat
    );
    lowerPlate.position.set(0, lowerY, 0);
    lowerPlate.castShadow = true;
    lowerPlate.receiveShadow = true;
    group.add(lowerPlate);

    // Glowing front polarity edge strips on both plates
    this.upperTrimMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      emissive: '#e11d48',
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    this.lowerTrimMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      emissive: '#2563eb',
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });

    const upperTrim = new THREE.Mesh(
      new THREE.BoxGeometry(plateW - 0.04, plateT * 0.72, 0.022),
      this.upperTrimMat
    );
    upperTrim.position.set(0, upperY, plateD / 2 + 0.008);
    group.add(upperTrim);

    const lowerTrim = new THREE.Mesh(
      new THREE.BoxGeometry(plateW - 0.04, plateT * 0.72, 0.022),
      this.lowerTrimMat
    );
    lowerTrim.position.set(0, lowerY, plateD / 2 + 0.008);
    group.add(lowerTrim);

    // Charge polarity badge sprites on front edges
    const badgeXs = [-0.46, 0, 0.46];
    for (const bx of badgeXs) {
      const upSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.posBadgeTex,
          transparent: true,
          depthTest: false,
        })
      );
      upSprite.scale.set(0.22, 0.22, 1);
      upSprite.position.set(bx, upperY + 0.14, plateD / 2 + 0.06);
      group.add(upSprite);
      this.upperBadges.push(upSprite);

      const lowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.negBadgeTex,
          transparent: true,
          depthTest: false,
        })
      );
      lowSprite.scale.set(0.22, 0.22, 1);
      lowSprite.position.set(bx, lowerY - 0.14, plateD / 2 + 0.06);
      group.add(lowSprite);
      this.lowerBadges.push(lowSprite);
    }

    // Internal vertical electric field arrows between the plates
    this.eFieldMat = new THREE.MeshStandardMaterial({
      color: '#f43f5e',
      emissive: '#e11d48',
      emissiveIntensity: 0.55,
      roughness: 0.3,
      transparent: true,
      opacity: 0.9,
    });
    const midY = (upperY + lowerY) / 2;
    const arrowXs = [-0.42, 0, 0.42];
    const arrowZs = [-0.18, 0.18];
    for (const ax of arrowXs) {
      for (const az of arrowZs) {
        const arrowGroup = new THREE.Group();
        arrowGroup.position.set(ax, midY, az);

        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.017, 0.017, 0.54, 10),
          this.eFieldMat
        );
        shaft.position.y = -0.08;
        arrowGroup.add(shaft);

        const head = new THREE.Mesh(
          new THREE.ConeGeometry(0.052, 0.18, 12),
          this.eFieldMat
        );
        head.position.y = 0.27;
        arrowGroup.add(head);

        group.add(arrowGroup);
        this.eFieldArrows.push(arrowGroup);
      }
    }

    // Copper bus leads connecting plates to back (capTop) and front (capBot) terminals
    const busMat = new THREE.MeshStandardMaterial({
      color: '#d97736',
      roughness: 0.28,
      metalness: 0.85,
    });
    const topLeadCurve = createOrthogonalRoundedCurve(
      [
        new THREE.Vector3(0, upperY, -plateD / 2),
        new THREE.Vector3(0, upperY, -0.56),
        LOCAL_TERMINALS.capTop.clone(),
      ],
      0.08
    );
    if (topLeadCurve) {
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(topLeadCurve, 28, 0.02, 8, false),
        busMat
      );
      group.add(mesh);
    }

    const botLeadCurve = createOrthogonalRoundedCurve(
      [
        new THREE.Vector3(0, lowerY, plateD / 2),
        new THREE.Vector3(0, lowerY, 0.56),
        LOCAL_TERMINALS.capBot.clone(),
      ],
      0.08
    );
    if (botLeadCurve) {
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(botLeadCurve, 24, 0.02, 8, false),
        busMat
      );
      group.add(mesh);
    }

    // Binding posts
    group.add(this.createBindingPost(LOCAL_TERMINALS.capTop, '#dc2626'));
    group.add(this.createBindingPost(LOCAL_TERMINALS.capBot, '#2563eb'));

    this.stage.scene.add(group);
    this.instruments.capacitor = {
      id: 'capacitor',
      group,
      defaultPos: { ...pos },
      halfW: baseW / 2 + 0.08,
      halfD: baseD / 2 + 0.08,
      hitTargets: [baseMesh, upperPlate, lowerPlate],
    };
  }

  private buildInductor(): void {
    const group = new THREE.Group();
    const pos = DEFAULT_POS.inductor;
    group.position.set(pos.x, 0, pos.z);

    const baseW = 2.16;
    const baseH = 0.16;
    const baseD = 1.38;

    const baseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(baseW, baseH, baseD, 4, 0.025),
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.48,
        metalness: 0.22,
      })
    );
    baseMesh.position.y = DECK_Y + baseH / 2;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    // Silkscreen front label
    const lblW = 0.84;
    const lblH = 0.21;
    const lblTex = createSilkscreenLabelTexture(
      '电感 L',
      lblW,
      lblH,
      '#1d4ed8',
      this.anisotropy
    );
    this.disposableTextures.push(lblTex);
    const lblMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(lblW, lblH),
      new THREE.MeshStandardMaterial({ map: lblTex, roughness: 0.45 })
    );
    lblMesh.rotation.x = -Math.PI / 2;
    lblMesh.position.set(-0.54, DECK_Y + baseH + 0.004, baseD / 2 - 0.16);
    group.add(lblMesh);

    const coilCenterY = DECK_Y + 0.96;
    const coilLen = 1.56;
    const bobbinRadius = 0.39;

    // Two dark acrylic end-flanges supporting the hollow glass bobbin
    const flangeMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.38,
      metalness: 0.35,
    });
    for (const side of [-1, 1]) {
      const stand = new THREE.Mesh(
        new RoundedBoxGeometry(0.1, 0.82, 0.56, 3, 0.015),
        flangeMat
      );
      stand.position.set(side * (coilLen / 2 + 0.07), DECK_Y + baseH + 0.41, 0);
      stand.castShadow = true;
      group.add(stand);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(bobbinRadius + 0.05, 0.04, 12, 32),
        flangeMat
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.set(side * (coilLen / 2 + 0.04), coilCenterY, 0);
      group.add(ring);
    }

    // Hollow transparent glass core cylinder so internal B-field arrows are crystal clear
    const glassCore = new THREE.Mesh(
      new THREE.CylinderGeometry(bobbinRadius, bobbinRadius, coilLen, 32, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: '#e0f2fe',
        roughness: 0.12,
        metalness: 0.0,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    glassCore.rotation.z = Math.PI / 2;
    glassCore.position.y = coilCenterY;
    group.add(glassCore);

    // Helical copper wire coil (13 clean spaced turns)
    this.coilCopperMat = new THREE.MeshStandardMaterial({
      color: '#d97736',
      emissive: '#b45309',
      emissiveIntensity: 0.08,
      roughness: 0.24,
      metalness: 0.86,
    });
    const helixCurve = new SolenoidHelixCurve(coilLen - 0.06, bobbinRadius + 0.055, 13);
    const coilMesh = new THREE.Mesh(
      new THREE.TubeGeometry(helixCurve, 280, 0.026, 10, false),
      this.coilCopperMat
    );
    coilMesh.position.y = coilCenterY;
    coilMesh.castShadow = true;
    group.add(coilMesh);

    // Internal axial magnetic field arrows (B) inside the solenoid core
    this.bFieldMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.72,
      roughness: 0.22,
      transparent: true,
      opacity: 0.92,
    });

    const bOffsets: [number, number][] = [
      [0, 0],
      [0.14, 0.1],
      [-0.14, -0.1],
      [0.14, -0.1],
      [-0.14, 0.1],
    ];
    for (const [dy, dz] of bOffsets) {
      const arrow = new THREE.Group();
      arrow.position.set(0, coilCenterY + dy, dz);

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.017, 0.017, 1.18, 10),
        this.bFieldMat
      );
      shaft.rotation.z = -Math.PI / 2;
      shaft.position.x = -0.1;
      arrow.add(shaft);

      const head = new THREE.Mesh(
        new THREE.ConeGeometry(0.052, 0.22, 12),
        this.bFieldMat
      );
      head.rotation.z = -Math.PI / 2;
      head.position.x = 0.58;
      arrow.add(head);

      group.add(arrow);
      this.bFieldArrows.push(arrow);
    }

    // Subtle breathing magnetic flux glow rings inside the core
    this.bFluxRingMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.45,
      roughness: 0.2,
    });
    for (const rx of [-0.42, 0, 0.42]) {
      const fluxRing = new THREE.Mesh(
        new THREE.TorusGeometry(bobbinRadius * 0.76, 0.014, 10, 32),
        this.bFluxRingMat
      );
      fluxRing.rotation.y = Math.PI / 2;
      fluxRing.position.set(rx, coilCenterY, 0);
      group.add(fluxRing);
      this.bFluxRings.push(fluxRing);
    }

    // Copper leads from coil ends to back (indTop) and front (indBot) terminals
    const leadMat = new THREE.MeshStandardMaterial({
      color: '#d97736',
      roughness: 0.28,
      metalness: 0.85,
    });
    const backLead = createOrthogonalRoundedCurve(
      [
        new THREE.Vector3(-coilLen / 2 + 0.04, coilCenterY - bobbinRadius, 0),
        new THREE.Vector3(-coilLen / 2 + 0.04, DECK_Y + 0.26, -0.56),
        LOCAL_TERMINALS.indTop.clone(),
      ],
      0.08
    );
    if (backLead) {
      group.add(
        new THREE.Mesh(new THREE.TubeGeometry(backLead, 24, 0.02, 8, false), leadMat)
      );
    }
    const frontLead = createOrthogonalRoundedCurve(
      [
        new THREE.Vector3(coilLen / 2 - 0.04, coilCenterY - bobbinRadius, 0),
        new THREE.Vector3(coilLen / 2 - 0.04, DECK_Y + 0.26, 0.56),
        LOCAL_TERMINALS.indBot.clone(),
      ],
      0.08
    );
    if (frontLead) {
      group.add(
        new THREE.Mesh(new THREE.TubeGeometry(frontLead, 24, 0.02, 8, false), leadMat)
      );
    }

    group.add(this.createBindingPost(LOCAL_TERMINALS.indTop, '#d97706'));
    group.add(this.createBindingPost(LOCAL_TERMINALS.indBot, '#d97706'));

    this.stage.scene.add(group);
    this.instruments.inductor = {
      id: 'inductor',
      group,
      defaultPos: { ...pos },
      halfW: baseW / 2 + 0.08,
      halfD: baseD / 2 + 0.08,
      hitTargets: [baseMesh, coilMesh],
    };
  }

  private buildSwitch(): void {
    const group = new THREE.Group();
    const pos = DEFAULT_POS.switch;
    group.position.set(pos.x, 0, pos.z);

    const baseW = 1.62;
    const baseH = 0.16;
    const baseD = 0.94;

    const baseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(baseW, baseH, baseD, 4, 0.025),
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.48,
        metalness: 0.22,
      })
    );
    baseMesh.position.y = DECK_Y + baseH / 2;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    // Silkscreen label
    const lblW = 0.72;
    const lblH = 0.18;
    const lblTex = createSilkscreenLabelTexture(
      '开关 S',
      lblW,
      lblH,
      '#0f172a',
      this.anisotropy
    );
    this.disposableTextures.push(lblTex);
    const lblMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(lblW, lblH),
      new THREE.MeshStandardMaterial({ map: lblTex, roughness: 0.45 })
    );
    lblMesh.rotation.x = -Math.PI / 2;
    lblMesh.position.set(0, DECK_Y + baseH + 0.004, baseD / 2 - 0.15);
    group.add(lblMesh);

    // Left jaw clip & right hinge
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a14a',
      roughness: 0.26,
      metalness: 0.88,
    });
    const jawLeft = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.22, 0.12),
      brassMat
    );
    jawLeft.position.set(-0.34, DECK_Y + baseH + 0.11, 0);
    jawLeft.castShadow = true;
    group.add(jawLeft);

    const hingeRight = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.22, 0.12),
      brassMat
    );
    hingeRight.position.set(0.34, DECK_Y + baseH + 0.11, 0);
    hingeRight.castShadow = true;
    group.add(hingeRight);

    // Knife blade pivot at right hinge
    this.switchBladePivot.position.set(0.34, DECK_Y + baseH + 0.18, 0);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.04, 0.07),
      brassMat
    );
    blade.position.set(-0.36, 0, 0);
    blade.castShadow = true;
    this.switchBladePivot.add(blade);

    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.042, 0.28, 14),
      new THREE.MeshStandardMaterial({
        color: '#dc2626',
        roughness: 0.34,
        metalness: 0.08,
      })
    );
    handle.rotation.z = Math.PI / 2;
    handle.position.set(-0.84, 0.02, 0);
    handle.castShadow = true;
    this.switchBladePivot.add(handle);
    group.add(this.switchBladePivot);

    // Binding posts
    group.add(this.createBindingPost(LOCAL_TERMINALS.swLeft, '#475569'));
    group.add(this.createBindingPost(LOCAL_TERMINALS.swRight, '#475569'));

    this.switchHitTargets = [blade, handle, jawLeft, hingeRight];

    this.stage.scene.add(group);
    this.instruments.switch = {
      id: 'switch',
      group,
      defaultPos: { ...pos },
      halfW: baseW / 2 + 0.08,
      halfD: baseD / 2 + 0.08,
      hitTargets: [baseMesh, blade, handle, jawLeft, hingeRight],
    };
  }

  private buildDragHighlight(): void {
    this.dragHighlightRing = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: '#3b82f6',
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    this.dragHighlightRing.rotation.x = -Math.PI / 2;
    this.dragHighlightRing.position.y = DECK_Y + 0.006;
    this.dragHighlightRing.visible = false;
    this.stage.scene.add(this.dragHighlightRing);
  }

  private updateTerminalsAndAnchors(): void {
    const capPos = this.instruments.capacitor.group.position;
    const indPos = this.instruments.inductor.group.position;
    const swPos = this.instruments.switch.group.position;

    this.terminals.capTop.copy(LOCAL_TERMINALS.capTop).add(capPos);
    this.terminals.capBot.copy(LOCAL_TERMINALS.capBot).add(capPos);
    this.terminals.indTop.copy(LOCAL_TERMINALS.indTop).add(indPos);
    this.terminals.indBot.copy(LOCAL_TERMINALS.indBot).add(indPos);
    this.terminals.swLeft.copy(LOCAL_TERMINALS.swLeft).add(swPos);
    this.terminals.swRight.copy(LOCAL_TERMINALS.swRight).add(swPos);

    this.labelAnchors.capacitor.set(capPos.x, DECK_Y + 1.88, capPos.z);
    this.labelAnchors.inductor.set(indPos.x, DECK_Y + 1.68, indPos.z);
    this.labelAnchors.switch.set(swPos.x, DECK_Y + 0.68, swPos.z + 0.56);
  }

  private clearWires(): void {
    for (const stream of this.wireStreams) {
      stream.mesh.geometry.dispose();
    }
    this.wireStreams = [];
    while (this.wiresGroup.children.length > 0) {
      this.wiresGroup.remove(this.wiresGroup.children[0]);
    }
  }

  private addWireStream(rawPoints: THREE.Vector3[], beadCount: number): void {
    const curve = createOrthogonalRoundedCurve(rawPoints, 0.18);
    if (!curve) return;

    const length = curve.getLength();
    const tubularSegments = Math.max(24, Math.min(120, Math.round(length * 16)));
    const tubeGeo = new THREE.TubeGeometry(curve, tubularSegments, WIRE_RADIUS, 10, false);
    const mesh = new THREE.Mesh(tubeGeo, this.wireMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.wiresGroup.add(mesh);

    const beads: THREE.Mesh[] = [];
    const beadPhases: number[] = [];
    for (let i = 0; i < beadCount; i++) {
      const bead = new THREE.Mesh(this.beadGeo, this.posBeadMat);
      bead.castShadow = false;
      this.wiresGroup.add(bead);
      beads.push(bead);
      beadPhases.push(i / beadCount);
    }

    this.wireStreams.push({ mesh, curve, beads, beadPhases });
  }

  /**
   * Builds a strictly zero-crossing rectangular orthogonal loop connecting C, L, and S.
   * All 3 segments are oriented in the positive (clockwise) current direction:
   *   1. capTop -> indTop (top rail)
   *   2. indBot -> swRight (bottom-right rail)
   *   3. swLeft -> capBot (bottom-left rail)
   */
  private rebuildWires(): void {
    this.clearWires();

    const { capTop, capBot, indTop, indBot, swLeft, swRight } = this.terminals;
    const minDeckZ = -DECK_D / 2 + 0.18;
    const maxDeckZ = DECK_D / 2 - 0.18;

    // Top rail: runs behind both C and L with clean 90° rounded bends
    const topLaneZ = Math.max(minDeckZ, Math.min(capTop.z, indTop.z) - 0.56);
    this.addWireStream(
      [
        capTop.clone(),
        new THREE.Vector3(capTop.x, LANE_Y, capTop.z - 0.08),
        new THREE.Vector3(capTop.x, LANE_Y, topLaneZ),
        new THREE.Vector3(indTop.x, LANE_Y, topLaneZ),
        new THREE.Vector3(indTop.x, LANE_Y, indTop.z - 0.08),
        indTop.clone(),
      ],
      10
    );

    // Bottom-right rail: indBot -> swRight
    const rightTurnZ =
      swRight.z > indBot.z + 0.16
        ? swRight.z
        : Math.min(maxDeckZ, Math.max(indBot.z, swRight.z) + 0.42);
    this.addWireStream(
      [
        indBot.clone(),
        new THREE.Vector3(indBot.x, LANE_Y, indBot.z + 0.08),
        new THREE.Vector3(indBot.x, LANE_Y, rightTurnZ),
        new THREE.Vector3(swRight.x + 0.08, LANE_Y, rightTurnZ),
        new THREE.Vector3(swRight.x + 0.08, LANE_Y, swRight.z),
        swRight.clone(),
      ],
      7
    );

    // Bottom-left rail: swLeft -> capBot
    const leftTurnZ =
      swLeft.z > capBot.z + 0.16
        ? swLeft.z
        : Math.min(maxDeckZ, Math.max(capBot.z, swLeft.z) + 0.42);
    this.addWireStream(
      [
        swLeft.clone(),
        new THREE.Vector3(swLeft.x - 0.08, LANE_Y, swLeft.z),
        new THREE.Vector3(swLeft.x - 0.08, LANE_Y, leftTurnZ),
        new THREE.Vector3(capBot.x, LANE_Y, leftTurnZ),
        new THREE.Vector3(capBot.x, LANE_Y, capBot.z + 0.08),
        capBot.clone(),
      ],
      7
    );
  }

  private applyVisualState(state: LCTelemetry, dt: number): void {
    const cosP = Math.cos(state.phaseRad); // +1 when upper plate is +, -1 when lower plate is +
    const sinP = Math.sin(state.phaseRad); // +1 when clockwise current is max
    const absU = Math.abs(cosP);
    const absI = Math.abs(sinP);

    // 1. Capacitor plate polarity glow & badges
    const upperPos = cosP >= 0;
    const crimson = new THREE.Color('#e11d48');
    const cobalt = new THREE.Color('#2563eb');
    const neutral = new THREE.Color('#94a3b8');

    const upperColor = neutral.clone().lerp(upperPos ? crimson : cobalt, absU);
    const lowerColor = neutral.clone().lerp(upperPos ? cobalt : crimson, absU);

    this.upperPlateMat.emissive.copy(upperColor);
    this.upperPlateMat.emissiveIntensity = 0.08 + absU * 0.42;
    this.lowerPlateMat.emissive.copy(lowerColor);
    this.lowerPlateMat.emissiveIntensity = 0.08 + absU * 0.42;

    this.upperTrimMat.color.copy(upperColor);
    this.upperTrimMat.emissive.copy(upperColor);
    this.upperTrimMat.emissiveIntensity = 0.15 + absU * 0.95;

    this.lowerTrimMat.color.copy(lowerColor);
    this.lowerTrimMat.emissive.copy(lowerColor);
    this.lowerTrimMat.emissiveIntensity = 0.15 + absU * 0.95;

    const badgeOpacity = absU < 0.05 ? 0 : Math.min(1, absU * 1.15);
    const badgeScale = 0.16 + 0.07 * absU;
    for (const sp of this.upperBadges) {
      const mat = sp.material as THREE.SpriteMaterial;
      const desiredMap = upperPos ? this.posBadgeTex : this.negBadgeTex;
      if (mat.map !== desiredMap) {
        mat.map = desiredMap;
        mat.needsUpdate = true;
      }
      mat.opacity = badgeOpacity;
      sp.visible = badgeOpacity > 0.02;
      sp.scale.set(badgeScale, badgeScale, 1);
    }
    for (const sp of this.lowerBadges) {
      const mat = sp.material as THREE.SpriteMaterial;
      const desiredMap = upperPos ? this.negBadgeTex : this.posBadgeTex;
      if (mat.map !== desiredMap) {
        mat.map = desiredMap;
        mat.needsUpdate = true;
      }
      mat.opacity = badgeOpacity;
      sp.visible = badgeOpacity > 0.02;
      sp.scale.set(badgeScale, badgeScale, 1);
    }

    // 2. Internal vertical electric field arrows (E)
    const showE = absU > 0.04;
    this.eFieldMat.opacity = absU * 0.92;
    this.eFieldMat.emissiveIntensity = 0.25 + absU * 0.65;
    const eScaleY = 0.28 + 0.72 * absU;
    const eScaleXZ = 0.65 + 0.35 * absU;
    for (const arrow of this.eFieldArrows) {
      arrow.visible = showE;
      // Default arrow points +Y (upward). When upper plate is +, E points -Y (downward).
      arrow.rotation.z = upperPos ? Math.PI : 0;
      arrow.scale.set(eScaleXZ, eScaleY, eScaleXZ);
    }

    // 3. Inductor magnetic field arrows (B) & breathing flux rings
    const activeCurrentFrac = this.config.switchClosed ? absI : 0;
    const showB = activeCurrentFrac > 0.04;
    this.coilCopperMat.emissiveIntensity = 0.06 + activeCurrentFrac * 0.32;
    this.bFieldMat.opacity = activeCurrentFrac * 0.94;
    this.bFieldMat.emissiveIntensity = 0.25 + activeCurrentFrac * 0.75;
    const bScaleX = 0.32 + 0.68 * activeCurrentFrac;
    const bScaleYZ = 0.68 + 0.32 * activeCurrentFrac;
    const forwardI = sinP >= 0;
    for (const arrow of this.bFieldArrows) {
      arrow.visible = showB;
      // Flip cleanly along X axis when current reverses
      arrow.rotation.y = forwardI ? 0 : Math.PI;
      arrow.scale.set(bScaleX, bScaleYZ, bScaleYZ);
    }

    this.bFluxRingMat.opacity = activeCurrentFrac * 0.5;
    const ringScale = 0.78 + 0.26 * activeCurrentFrac;
    for (const ring of this.bFluxRings) {
      ring.visible = showB;
      ring.scale.set(ringScale, ringScale, ringScale);
    }

    // 4. Knife switch blade smooth animation
    const targetBladeAngle = this.config.switchClosed ? 0 : -0.68;
    const lerpK = dt > 0 ? Math.min(1, dt * 14) : 1;
    this.switchBladeAngle += (targetBladeAngle - this.switchBladeAngle) * lerpK;
    this.switchBladePivot.rotation.z = this.switchBladeAngle;

    // 5. Current beads along orthogonal loop
    const effectiveSin = this.config.switchClosed ? sinP : 0;
    const showBeads = Math.abs(effectiveSin) > 0.035;
    const beadMat = effectiveSin >= 0 ? this.posBeadMat : this.negBeadMat;
    const beadScale = 0.55 + 0.55 * Math.abs(effectiveSin);
    const beadSpeed = effectiveSin * 0.58 * this.speed;

    for (const stream of this.wireStreams) {
      for (let i = 0; i < stream.beads.length; i++) {
        if (this.playing && this.config.switchClosed && dt > 0) {
          stream.beadPhases[i] =
            ((stream.beadPhases[i] + beadSpeed * dt) % 1 + 1) % 1;
        }
        const bead = stream.beads[i];
        bead.visible = showBeads;
        if (showBeads) {
          if (bead.material !== beadMat) bead.material = beadMat;
          bead.scale.setScalar(beadScale);
          stream.curve.getPointAt(stream.beadPhases[i], bead.position);
        }
      }
    }
  }

  private animate = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing && this.config.switchClosed) {
      const visualPeriodS = getVisualPeriodSeconds(this.config);
      this.phaseFrac = wrapPhaseFrac(
        this.phaseFrac + (dt * this.speed) / visualPeriodS
      );
    }

    const telemetry = evaluateLCState(this.config, this.phaseFrac);
    this.applyVisualState(telemetry, dt);
    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    // 60fps imperative DOM label projections
    this.callbacks.onLabels({
      capacitorLabel: projectWorldToScreen(
        this.labelAnchors.capacitor,
        this.stage.camera,
        this.container
      ),
      inductorLabel: projectWorldToScreen(
        this.labelAnchors.inductor,
        this.stage.camera,
        this.container
      ),
      switchLabel: projectWorldToScreen(
        this.labelAnchors.switch,
        this.stage.camera,
        this.container
      ),
    });

    // ~30Hz React telemetry updates
    this.telemetryAccum += dt;
    if (this.telemetryAccum >= 0.032) {
      this.telemetryAccum = 0;
      this.callbacks.onTelemetry(telemetry);
    }
  };

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitTestInstrument(e: PointerEvent): InstrumentId | null {
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    const ids: InstrumentId[] = ['capacitor', 'inductor', 'switch'];
    for (const id of ids) {
      const hits = this.raycaster.intersectObjects(
        this.instruments[id].hitTargets,
        true
      );
      if (hits.length > 0) return id;
    }
    return null;
  }

  private clampAndResolveDrag(
    id: InstrumentId,
    rawX: number,
    rawZ: number
  ): { x: number; z: number } {
    const rig = this.instruments[id];
    let x = THREE.MathUtils.clamp(
      rawX,
      -DECK_W / 2 + rig.halfW + DECK_MARGIN,
      DECK_W / 2 - rig.halfW - DECK_MARGIN
    );
    let z = THREE.MathUtils.clamp(
      rawZ,
      -DECK_D / 2 + rig.halfD + DECK_MARGIN,
      DECK_D / 2 - rig.halfD - DECK_MARGIN
    );

    // Simple AABB non-overlap push-out against the other components
    const others: InstrumentId[] = (
      ['capacitor', 'inductor', 'switch'] as InstrumentId[]
    ).filter((k) => k !== id);

    for (const otherId of others) {
      const other = this.instruments[otherId];
      const ox = other.group.position.x;
      const oz = other.group.position.z;
      const minDx = rig.halfW + other.halfW + 0.14;
      const minDz = rig.halfD + other.halfD + 0.14;
      const dx = x - ox;
      const dz = z - oz;
      if (Math.abs(dx) < minDx && Math.abs(dz) < minDz) {
        const pushX = minDx - Math.abs(dx);
        const pushZ = minDz - Math.abs(dz);
        if (pushX < pushZ) {
          x += dx >= 0 ? pushX : -pushX;
        } else {
          z += dz >= 0 ? pushZ : -pushZ;
        }
      }
    }

    x = THREE.MathUtils.clamp(
      x,
      -DECK_W / 2 + rig.halfW + DECK_MARGIN,
      DECK_W / 2 - rig.halfW - DECK_MARGIN
    );
    z = THREE.MathUtils.clamp(
      z,
      -DECK_D / 2 + rig.halfD + DECK_MARGIN,
      DECK_D / 2 - rig.halfD - DECK_MARGIN
    );

    return { x, z };
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownOnCanvas = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.dragMoved = false;

    const hitId = this.hitTestInstrument(e);
    if (!hitId) return;

    if (this.raycaster.ray.intersectPlane(this.deckDragPlane, this.dragHitPoint)) {
      const rig = this.instruments[hitId];
      this.draggingId = hitId;
      this.dragOffset = {
        x: rig.group.position.x - this.dragHitPoint.x,
        z: rig.group.position.z - this.dragHitPoint.z,
      };
      this.cameraRig.setEnabled(false);

      this.dragHighlightRing.scale.set(rig.halfW * 2.08, rig.halfD * 2.08, 1);
      this.dragHighlightRing.position.set(
        rig.group.position.x,
        DECK_Y + 0.008,
        rig.group.position.z
      );
      this.dragHighlightRing.visible = true;
      this.stage.renderer.domElement.style.cursor = 'grabbing';
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.draggingId) {
      const dxPx = e.clientX - this.pointerDownPos.x;
      const dyPx = e.clientY - this.pointerDownPos.y;
      if (dxPx * dxPx + dyPx * dyPx > 25) {
        this.dragMoved = true;
      }

      this.updatePointerNDC(e);
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.deckDragPlane, this.dragHitPoint)) {
        const next = this.clampAndResolveDrag(
          this.draggingId,
          this.dragHitPoint.x + this.dragOffset.x,
          this.dragHitPoint.z + this.dragOffset.z
        );
        const rig = this.instruments[this.draggingId];
        rig.group.position.x = next.x;
        rig.group.position.z = next.z;
        this.dragHighlightRing.position.set(next.x, DECK_Y + 0.008, next.z);

        this.updateTerminalsAndAnchors();
        this.rebuildWires();
      }
      return;
    }

    const hoverId = this.hitTestInstrument(e);
    this.stage.renderer.domElement.style.cursor = hoverId ? 'grab' : 'default';
  };

  private onPointerUp = (e: PointerEvent): void => {
    const wasOnCanvas = this.pointerDownOnCanvas;
    this.pointerDownOnCanvas = false;

    const finishedDragId = this.draggingId;
    if (this.draggingId) {
      this.draggingId = null;
      this.dragHighlightRing.visible = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = 'default';
    }

    // Click (not drag) on switch toggles switch state
    if (wasOnCanvas && !this.dragMoved && finishedDragId === 'switch') {
      this.updatePointerNDC(e);
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
      const swHits = this.raycaster.intersectObjects(this.switchHitTargets, true);
      if (swHits.length > 0 || finishedDragId === 'switch') {
        const nextClosed = !this.config.switchClosed;
        this.config.switchClosed = nextClosed;
        this.callbacks.onSwitchToggle(nextClosed);
        this.callbacks.onTelemetry(evaluateLCState(this.config, this.phaseFrac));
      }
    }
  };

  private onResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private bindEvents(): void {
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  public updateConfig(next: LCConfig): void {
    this.config = { ...next };
    const telemetry = evaluateLCState(this.config, this.phaseFrac);
    this.applyVisualState(telemetry, 0);
    this.callbacks.onTelemetry(telemetry);
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public setPhaseFrac(frac: number): void {
    this.phaseFrac = wrapPhaseFrac(frac);
    const telemetry = evaluateLCState(this.config, this.phaseFrac);
    this.applyVisualState(telemetry, 0);
    this.callbacks.onTelemetry(telemetry);
  }

  public setCameraPreset(presetId: LCCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  public resetInstrumentPositions(): void {
    (['capacitor', 'inductor', 'switch'] as InstrumentId[]).forEach((id) => {
      const rig = this.instruments[id];
      rig.group.position.set(rig.defaultPos.x, 0, rig.defaultPos.z);
    });
    this.updateTerminalsAndAnchors();
    this.rebuildWires();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);

    this.clearWires();
    this.beadGeo.dispose();
    this.wireMat.dispose();
    this.posBeadMat.dispose();
    this.negBeadMat.dispose();
    for (const tex of this.disposableTextures) {
      tex.dispose();
    }

    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
