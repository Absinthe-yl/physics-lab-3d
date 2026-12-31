import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  DIR_FG,
  DIR_IN,
  evaluateHeartPrism,
  PRISM_R,
  PRISM_THICKNESS,
  PT_A,
  PT_B,
  PT_C,
  PT_D,
  PT_E,
  PT_EXIT,
  PT_F,
  PT_G,
  PT_LASER,
  PT_O1,
  PT_O2,
  T_TOTAL,
} from './solver';
import { createHeartPrismNameplateTexture } from './textures';
import {
  HEART_PRISM_CAMERA_PRESETS,
  HeartPrismCameraPresetId,
  HeartPrismPoint2D,
  HeartPrismState,
} from './types';

export interface HeartPrismLabelAnchors {
  aTag: ProjectedPoint;
  bTag: ProjectedPoint;
  cTag: ProjectedPoint;
  dTag: ProjectedPoint;
  o1Tag: ProjectedPoint;
  o2Tag: ProjectedPoint;
  eTag: ProjectedPoint;
  fTag: ProjectedPoint;
  gTag: ProjectedPoint;
  angle45Tag: ProjectedPoint;
  angle30Tag: ProjectedPoint;
  angle60Tag: ProjectedPoint;
  angle90Tag: ProjectedPoint;
}

interface HeartPrismSceneCallbacks {
  onStateChange: (state: HeartPrismState) => void;
  onLabels: (anchors: HeartPrismLabelAnchors) => void;
}

function makeTubeBetween(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radius: number,
  color: number,
  emissive: number
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = Math.max(dir.length(), 1e-4);
  const geom = new THREE.CylinderGeometry(radius, radius, len, 16);
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.05,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.copy(p1).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return mesh;
}

function updateBeamSegment(
  mesh: THREE.Mesh,
  start: HeartPrismPoint2D,
  end: HeartPrismPoint2D,
  progress: number,
  z = 0
): void {
  if (progress <= 0.002) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  const x2 = start.x + (end.x - start.x) * progress;
  const y2 = start.y + (end.y - start.y) * progress;
  const p1 = new THREE.Vector3(start.x, start.y, z);
  const p2 = new THREE.Vector3(x2, y2, z);
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = Math.max(dir.length(), 1e-4);
  mesh.position.copy(p1).addScaledVector(dir, 0.5);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
}

function createDashedLine(
  a: THREE.Vector3,
  b: THREE.Vector3,
  color: number,
  dashSize = 0.14,
  gapSize = 0.1
): THREE.Line {
  const geom = new THREE.BufferGeometry().setFromPoints([a, b]);
  const mat = new THREE.LineDashedMaterial({
    color,
    dashSize,
    gapSize,
    transparent: true,
    opacity: 0.85,
  });
  const line = new THREE.Line(geom, mat);
  line.computeLineDistances();
  return line;
}

function createAngleArc(
  center: HeartPrismPoint2D,
  radius: number,
  startRad: number,
  endRad: number,
  color: number,
  z: number
): THREE.Line {
  const pts: THREE.Vector3[] = [];
  const segs = 28;
  for (let i = 0; i <= segs; i++) {
    const a = startRad + ((endRad - startRad) * i) / segs;
    pts.push(new THREE.Vector3(center.x + Math.cos(a) * radius, center.y + Math.sin(a) * radius, z));
  }
  const geom = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.92 });
  return new THREE.Line(geom, mat);
}

export class HeartPrismScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: HeartPrismSceneCallbacks;

  private playing = false;
  private speed = 1;
  private currentTime = T_TOTAL;
  private showGeometry = true;
  private rafId = 0;
  private lastTs = 0;
  private disposed = false;

  // Dynamic ray meshes (unit-height cylinders scaled along Y)
  private beamIn!: THREE.Mesh;
  private beamEF!: THREE.Mesh;
  private beamFG!: THREE.Mesh;
  private beamOut!: THREE.Mesh;
  private photonMesh!: THREE.Mesh;
  private photonGlow!: THREE.Mesh;

  // Geometry overlays (normals, angle arcs, chord aO1)
  private geometryGroup = new THREE.Group();
  private tirHighlightRing!: THREE.Mesh;
  private exitHighlightRing!: THREE.Mesh;

  // Scratch vectors
  private tmpV = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: HeartPrismSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 38,
      background: '#eef2f7',
      fogNear: 28,
      fogFar: 75,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      HEART_PRISM_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.5,
        maxDistance: 26,
        maxPolarAngle: Math.PI * 0.495,
        minHorizontalHalfSpan: 4.8,
      }
    );

    window.addEventListener('resize', this.handleResize);

    this.buildPedestalAndBench();
    this.buildHeartGlassWorkpiece();
    this.buildLaserEmitter();
    this.buildRayMeshes();
    this.buildGeometryOverlays();

    this.setCameraPreset('front', true);
    this.applyState(evaluateHeartPrism(this.currentTime));

    this.lastTs = performance.now();
    this.animate(this.lastTs);
  }

  private buildPedestalAndBench(): void {
    // Sleek optical bench platform
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.45,
      metalness: 0.12,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.36, 3.2), baseMat);
    base.position.set(0, 0.18, 0);
    base.receiveShadow = true;
    base.castShadow = true;
    this.stage.scene.add(base);

    // Subtle brushed aluminum trim collar supporting tip b
    const cradleMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.32,
      metalness: 0.55,
    });
    const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 0.32, 32), cradleMat);
    cradle.position.set(0, 0.5, 0);
    cradle.castShadow = true;
    cradle.receiveShadow = true;
    this.stage.scene.add(cradle);

    // Engraved 1:1 front nameplate (6.2 x 0.62, 10:1 matching 2000 x 200 canvas)
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const plateTex = createHeartPrismNameplateTexture(maxAniso);
    const plateMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.35,
      metalness: 0.08,
    });
    const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 0.62), plateMat);
    plateMesh.position.set(0, 0.2, 1.62);
    plateMesh.rotation.x = -0.14;
    this.stage.scene.add(plateMesh);
  }

  private buildHeartGlassWorkpiece(): void {
    // Build exact heart cross-section Shape:
    // b -> a (straight line) -> left semicircle a-e-d -> right semicircle d-c -> c -> b (straight line)
    const shape = new THREE.Shape();
    shape.moveTo(PT_B.x, PT_B.y);
    shape.lineTo(PT_A.x, PT_A.y);
    // Left semicircle centered at O1, radius PRISM_R, from π down to 0 (clockwise in standard XY = upper arc)
    shape.absarc(PT_O1.x, PT_O1.y, PRISM_R, Math.PI, 0, true);
    // Right semicircle centered at O2, radius PRISM_R, from π down to 0 (clockwise = upper arc)
    shape.absarc(PT_O2.x, PT_O2.y, PRISM_R, Math.PI, 0, true);
    shape.lineTo(PT_B.x, PT_B.y);

    const extrudeGeom = new THREE.ExtrudeGeometry(shape, {
      depth: PRISM_THICKNESS,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.03,
      bevelSegments: 4,
      curveSegments: 64,
    });
    extrudeGeom.translate(0, 0, -PRISM_THICKNESS / 2);

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      transmission: 0.82,
      opacity: 1,
      transparent: true,
      roughness: 0.08,
      metalness: 0.02,
      ior: 1.414,
      thickness: 1.2,
      reflectivity: 0.5,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      depthWrite: false,
    });

    const prismMesh = new THREE.Mesh(extrudeGeom, glassMat);
    prismMesh.renderOrder = 2;
    this.stage.scene.add(prismMesh);

    // Crisp glass edge outline on front & back faces for textbook clarity
    const pts = shape.getPoints(96);
    const frontPts = pts.map((p) => new THREE.Vector3(p.x, p.y, PRISM_THICKNESS / 2 + 0.04));
    const backPts = pts.map((p) => new THREE.Vector3(p.x, p.y, -PRISM_THICKNESS / 2 - 0.04));
    const outlineMat = new THREE.LineBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.55,
    });
    this.stage.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(frontPts), outlineMat));
    this.stage.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(backPts), outlineMat));

    // Small vertex marker dots at O1, O2, e, f, g on front face
    const zFront = PRISM_THICKNESS / 2 + 0.05;
    const addDot = (pt: HeartPrismPoint2D, color: number, radius = 0.065) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 18, 18),
        new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.1 })
      );
      m.position.set(pt.x, pt.y, zFront);
      this.stage.scene.add(m);
    };
    addDot(PT_O1, 0x334155, 0.055);
    addDot(PT_O2, 0x334155, 0.055);
    addDot(PT_E, 0xef4444, 0.075);
    addDot(PT_F, 0xf59e0b, 0.08);
    addDot(PT_G, 0x10b981, 0.075);
  }

  private buildLaserEmitter(): void {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.32,
      metalness: 0.65,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.72, 24), bodyMat);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.14, 24), ringMat);
    nozzle.position.y = 0.4;
    group.add(barrel, nozzle);

    // Orient barrel along DIR_IN
    const dir3 = new THREE.Vector3(DIR_IN.x, DIR_IN.y, 0).normalize();
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir3);
    group.position.set(
      PT_LASER.x - dir3.x * 0.4,
      PT_LASER.y - dir3.y * 0.4,
      0
    );
    this.stage.scene.add(group);
  }

  private buildRayMeshes(): void {
    const makeUnitBeam = (color: number, emissive: number, radius = 0.048) => {
      const geom = new THREE.CylinderGeometry(radius, radius, 1, 16);
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive,
        emissiveIntensity: 1.15,
        roughness: 0.15,
        metalness: 0.05,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.renderOrder = 3;
      this.stage.scene.add(mesh);
      return mesh;
    };

    this.beamIn = makeUnitBeam(0xef4444, 0xdc2626, 0.046);
    this.beamEF = makeUnitBeam(0xf97316, 0xea580c, 0.052);
    this.beamFG = makeUnitBeam(0xf59e0b, 0xd97706, 0.052);
    this.beamOut = makeUnitBeam(0x10b981, 0x059669, 0.046);

    // Moving photon pulse sphere
    this.photonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 20, 20),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfef08a,
        emissiveIntensity: 1.6,
        roughness: 0.1,
      })
    );
    this.photonMesh.renderOrder = 5;
    this.stage.scene.add(this.photonMesh);

    this.photonGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 18, 18),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
    );
    this.photonGlow.renderOrder = 4;
    this.stage.scene.add(this.photonGlow);

    // Critical-point highlight rings at f (TIR) and g (90° exit)
    const ringGeom = new THREE.RingGeometry(0.14, 0.21, 32);
    this.tirHighlightRing = new THREE.Mesh(
      ringGeom,
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.tirHighlightRing.position.set(PT_F.x, PT_F.y, PRISM_THICKNESS / 2 + 0.06);
    this.stage.scene.add(this.tirHighlightRing);

    this.exitHighlightRing = new THREE.Mesh(
      ringGeom,
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.exitHighlightRing.position.set(PT_G.x, PT_G.y, PRISM_THICKNESS / 2 + 0.06);
    this.stage.scene.add(this.exitHighlightRing);
  }

  private buildGeometryOverlays(): void {
    const z = PRISM_THICKNESS / 2 + 0.055;

    // 1. Horizontal diameter a - O1 - d - O2 - c (dashed slate)
    this.geometryGroup.add(
      createDashedLine(new THREE.Vector3(PT_A.x, PT_A.y, z), new THREE.Vector3(PT_C.x, PT_C.y, z), 0x64748b)
    );

    // 2. Normal at e: radius O1 -> e extended outward by 1.05 units
    const nE = new THREE.Vector2(PT_E.x - PT_O1.x, PT_E.y - PT_O1.y).normalize();
    this.geometryGroup.add(
      createDashedLine(
        new THREE.Vector3(PT_O1.x, PT_O1.y, z),
        new THREE.Vector3(PT_E.x + nE.x * 1.15, PT_E.y + nE.y * 1.15, z),
        0x2563eb
      )
    );

    // 3. Normal at f (perpendicular to ab): inward direction (√3/2, 0.5)
    const nF = new THREE.Vector2(Math.sqrt(3) / 2, 0.5);
    this.geometryGroup.add(
      createDashedLine(
        new THREE.Vector3(PT_F.x - nF.x * 0.9, PT_F.y - nF.y * 0.9, z),
        new THREE.Vector3(PT_F.x + nF.x * 1.2, PT_F.y + nF.y * 1.2, z),
        0xd97706
      )
    );

    // 4. Angle arcs:
    // θ1 = 60° at O1 between aO1 (180°) and O1e (120°)
    this.geometryGroup.add(
      createAngleArc(PT_O1, 0.44, (120 * Math.PI) / 180, Math.PI, 0x475569, z)
    );
    // Incident angle 45° at e: between outward normal (120°) and reverse incident ray (75°)
    this.geometryGroup.add(
      createAngleArc(PT_E, 0.55, (75 * Math.PI) / 180, (120 * Math.PI) / 180, 0xef4444, z)
    );
    // Refraction angle 30° at e: between inward normal (-60°) and refracted ray (-90°)
    this.geometryGroup.add(
      createAngleArc(PT_E, 0.62, (-90 * Math.PI) / 180, (-60 * Math.PI) / 180, 0x2563eb, z)
    );
    // TIR incidence angle 60° at f: between inward normal (+30°) and reverse e->f ray (+90°)
    this.geometryGroup.add(
      createAngleArc(PT_F, 0.52, (30 * Math.PI) / 180, (90 * Math.PI) / 180, 0xd97706, z)
    );
    // TIR reflection angle 60° at f: between inward normal (+30°) and reflected ray f->g (-30°)
    this.geometryGroup.add(
      createAngleArc(PT_F, 0.44, (-30 * Math.PI) / 180, (30 * Math.PI) / 180, 0xf59e0b, z)
    );

    // Right-angle square marker at g (perpendicular to bc)
    const tBC = new THREE.Vector2(0.5, Math.sqrt(3) / 2); // along bc toward c
    const nBCIn = new THREE.Vector2(-DIR_FG.x, -DIR_FG.y); // into glass
    const s = 0.24;
    const pA = new THREE.Vector3(PT_G.x + tBC.x * s, PT_G.y + tBC.y * s, z);
    const pB = new THREE.Vector3(
      PT_G.x + (tBC.x + nBCIn.x) * s,
      PT_G.y + (tBC.y + nBCIn.y) * s,
      z
    );
    const pC = new THREE.Vector3(PT_G.x + nBCIn.x * s, PT_G.y + nBCIn.y * s, z);
    this.geometryGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([pA, pB, pC]),
        new THREE.LineBasicMaterial({ color: 0x059669 })
      )
    );

    // Subtle arrow ticks on ray midpoints (static visual guide when beam is visible)
    const arrowDir = new THREE.Vector3(PT_F.x - PT_E.x, PT_F.y - PT_E.y, 0).normalize();
    const midEF = new THREE.Vector3(PT_E.x, (PT_E.y + PT_F.y) / 2, z);
    this.geometryGroup.add(
      makeTubeBetween(
        midEF.clone().add(new THREE.Vector3(-0.08, 0.14, 0)),
        midEF.clone().addScaledVector(arrowDir, 0.05),
        0.015,
        0xea580c,
        0xea580c
      )
    );

    this.stage.scene.add(this.geometryGroup);
  }

  private applyState(state: HeartPrismState): void {
    updateBeamSegment(this.beamIn, PT_LASER, PT_E, state.segInProgress);
    updateBeamSegment(this.beamEF, PT_E, PT_F, state.segEFProgress);
    updateBeamSegment(this.beamFG, PT_F, PT_G, state.segFGProgress);
    updateBeamSegment(this.beamOut, PT_G, PT_EXIT, state.segOutProgress);

    this.photonMesh.position.set(state.pulsePos.x, state.pulsePos.y, 0);
    this.photonGlow.position.set(state.pulsePos.x, state.pulsePos.y, 0);

    const pulseScale = 1 + 0.15 * Math.sin(performance.now() * 0.008);
    this.photonGlow.scale.setScalar(pulseScale);

    this.tirHighlightRing.visible = state.reachedF;
    this.exitHighlightRing.visible = state.reachedG;

    this.callbacks.onStateChange(state);
  }

  private updateLabels(): void {
    const cam = this.stage.camera;
    const z = PRISM_THICKNESS / 2 + 0.08;

    const proj = (x: number, y: number, zOff = z): ProjectedPoint => {
      this.tmpV.set(x, y, zOff);
      return projectWorldToScreen(this.tmpV, cam, this.container);
    };

    const st = evaluateHeartPrism(this.currentTime);
    const hide: ProjectedPoint = { x: -999, y: -999, visible: false };

    this.callbacks.onLabels({
      aTag: proj(PT_A.x - 0.34, PT_A.y),
      bTag: proj(PT_B.x, PT_B.y - 0.32),
      cTag: proj(PT_C.x + 0.34, PT_C.y),
      dTag: proj(PT_D.x, PT_D.y - 0.28),
      o1Tag: proj(PT_O1.x + 0.18, PT_O1.y - 0.26),
      o2Tag: proj(PT_O2.x, PT_O2.y - 0.26),
      eTag: proj(PT_E.x - 0.32, PT_E.y + 0.22),
      fTag: st.reachedF ? proj(PT_F.x - 0.36, PT_F.y - 0.12) : hide,
      gTag: st.reachedG ? proj(PT_G.x + 0.36, PT_G.y - 0.16) : hide,
      angle45Tag: this.showGeometry && st.reachedE ? proj(PT_E.x - 0.08, PT_E.y + 0.85) : hide,
      angle30Tag: this.showGeometry && st.reachedE ? proj(PT_E.x + 0.22, PT_E.y - 0.78) : hide,
      angle60Tag: this.showGeometry && st.reachedF ? proj(PT_F.x + 0.42, PT_F.y + 0.56) : hide,
      angle90Tag: this.showGeometry && st.reachedG ? proj(PT_G.x - 0.5, PT_G.y + 0.18) : hide,
    });
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
    if (playing && this.currentTime >= T_TOTAL - 0.02) {
      this.currentTime = 0;
    }
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public seek(t: number): void {
    this.currentTime = Math.max(0, Math.min(T_TOTAL, t));
    this.applyState(evaluateHeartPrism(this.currentTime));
  }

  public setShowGeometry(show: boolean): void {
    this.showGeometry = show;
    this.geometryGroup.visible = show;
  }

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  public setCameraPreset(preset: HeartPrismCameraPresetId, instant = false): void {
    const found = HEART_PRISM_CAMERA_PRESETS.find((p) => p.id === preset);
    if (!found) return;
    if (instant || preset === 'entry' || preset === 'tir') {
      this.stage.camera.position.set(...found.position);
      this.cameraRig.controls.target.set(...found.target);
      this.cameraRig.controls.update();
    } else {
      this.cameraRig.goToPreset(preset);
    }
  }

  private animate = (ts: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min((ts - this.lastTs) / 1000, 0.05);
    this.lastTs = ts;

    if (this.playing) {
      this.currentTime = Math.min(T_TOTAL, this.currentTime + dt * this.speed);
      this.applyState(evaluateHeartPrism(this.currentTime));
      if (this.currentTime >= T_TOTAL - 1e-4) {
        this.playing = false;
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.updateLabels();
  };

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('resize', this.handleResize);
    cancelAnimationFrame(this.rafId);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
