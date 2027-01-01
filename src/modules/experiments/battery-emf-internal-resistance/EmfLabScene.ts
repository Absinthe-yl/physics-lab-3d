import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import { solveEmfCircuit } from './physics';
import { createAnalogMeterDialTexture, createEmfNameplateTexture } from './textures';
import {
  DEFAULT_EMF_PARAMS,
  EMF_CAMERA_PRESETS,
  EmfCameraPresetId,
  EmfLabParams,
  EmfTelemetry,
} from './types';

export interface EmfLabelAnchors {
  batteryTag: ProjectedPoint;
  switchTag: ProjectedPoint;
  ammeterTag: ProjectedPoint;
  voltmeterTag: ProjectedPoint;
  rheostatTag: ProjectedPoint;
}

interface EmfSceneCallbacks {
  onTelemetry: (telemetry: EmfTelemetry) => void;
  onWiperDrag: (wiperPos: number) => void;
  onSwitchToggle: () => void;
  onLabels: (anchors: EmfLabelAnchors) => void;
}

type InstrumentId = 'battery' | 'switch' | 'ammeter' | 'voltmeter' | 'rheostat';

interface DraggableInstrument {
  id: InstrumentId;
  group: THREE.Group;
  halfW: number;
  halfD: number;
  hitMeshes: THREE.Object3D[];
}

interface WirePathEntry {
  mesh: THREE.Mesh;
  curve: THREE.CurvePath<THREE.Vector3>;
  beads: THREE.Mesh[];
  currentScale: number;
}

const DECK_W = 10.6;
const DECK_D = 5.8;
const DECK_Y = 0.24;
const WIPER_X_MIN = -1.05;
const WIPER_X_MAX = 1.05;

function createOrthogonalRoundedCurve(
  rawPoints: THREE.Vector3[],
  cornerRadius = 0.14
): THREE.CurvePath<THREE.Vector3> | null {
  const pts: THREE.Vector3[] = [];
  for (const p of rawPoints) {
    if (pts.length === 0 || pts[pts.length - 1].distanceToSquared(p) > 1e-5) {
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
    const d1 = new THREE.Vector3().subVectors(curr, prev);
    const d2 = new THREE.Vector3().subVectors(next, curr);
    const l1 = d1.length();
    const l2 = d2.length();
    if (l1 < 1e-4 || l2 < 1e-4) continue;
    const r = Math.min(cornerRadius, l1 * 0.42, l2 * 0.42);
    const pStart = curr.clone().addScaledVector(d1.normalize(), -r);
    const pEnd = curr.clone().addScaledVector(d2.normalize(), r);
    if (cursor.distanceToSquared(pStart) > 1e-6) {
      path.add(new THREE.LineCurve3(cursor, pStart));
    }
    path.add(new THREE.QuadraticBezierCurve3(pStart, curr.clone(), pEnd));
    cursor = pEnd;
  }
  if (cursor.distanceToSquared(pts[pts.length - 1]) > 1e-6) {
    path.add(new THREE.LineCurve3(cursor, pts[pts.length - 1].clone()));
  }
  return path.curves.length > 0 ? path : null;
}

export class EmfLabScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: EmfSceneCallbacks;

  private params: EmfLabParams = { ...DEFAULT_EMF_PARAMS };
  private telemetry: EmfTelemetry = solveEmfCircuit(DEFAULT_EMF_PARAMS);

  private instruments: Record<InstrumentId, DraggableInstrument>;
  private wireGroup = new THREE.Group();
  private wireEntries: WirePathEntry[] = [];
  private beadPhase = 0;

  // Interactive parts
  private wiperMesh!: THREE.Mesh;
  private switchBladeGroup!: THREE.Group;
  private switchHitMesh!: THREE.Mesh;
  private ammeterNeedle!: THREE.Mesh;
  private voltmeterNeedle!: THREE.Mesh;

  // Dragging state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DECK_Y);
  private dragMode: 'none' | 'wiper' | 'instrument' = 'none';
  private activeInstrumentId: InstrumentId | null = null;
  private dragOffset = new THREE.Vector3();

  private rafId = 0;
  private lastTs = 0;
  private disposed = false;
  private tmpV = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: EmfSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 36,
      background: '#eef2f7',
      fogNear: 28,
      fogFar: 85,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      EMF_CAMERA_PRESETS,
      'overview',
      {
        minDistance: 3.8,
        maxDistance: 22,
        maxPolarAngle: Math.PI * 0.48,
        minHorizontalHalfSpan: 5.5,
      }
    );

    this.buildDeck();
    this.instruments = {
      battery: this.buildBatteryRig(-3.6, -1.45),
      switch: this.buildSwitchRig(-3.6, 1.35),
      ammeter: this.buildMeterRig('ammeter', 'A', 3, '#2563eb', 0.1, -1.45),
      voltmeter: this.buildMeterRig('voltmeter', 'V', 3, '#dc2626', 3.4, -1.45),
      rheostat: this.buildRheostatRig(0.6, 1.35),
    };

    this.stage.scene.add(this.wireGroup);
    this.rebuildWires();
    this.applyParams(this.params);

    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.handleResize);

    this.lastTs = performance.now();
    this.animate(this.lastTs);
  }

  private buildDeck(): void {
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(DECK_W, DECK_Y, DECK_D),
      new THREE.MeshStandardMaterial({ color: 0xe8edf4, roughness: 0.55, metalness: 0.06 })
    );
    deck.position.set(0, DECK_Y / 2, 0);
    deck.receiveShadow = true;
    this.stage.scene.add(deck);

    // 1:1 front nameplate (5.4 x 0.54 -> 10:1)
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const plateTex = createEmfNameplateTexture(maxAniso);
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(5.4, 0.54),
      new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35, metalness: 0.08 })
    );
    plate.position.set(0, 0.14, DECK_D / 2 + 0.03);
    plate.rotation.x = -0.18;
    this.stage.scene.add(plate);
  }

  private buildBatteryRig(x: number, z: number): DraggableInstrument {
    const group = new THREE.Group();
    group.position.set(x, DECK_Y, z);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.16, 1.15),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.2 })
    );
    base.position.y = 0.08;
    base.castShadow = true;
    group.add(base);

    // Dry cell cylinder
    const cell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 1.1, 24),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.32, metalness: 0.4 })
    );
    cell.rotation.z = Math.PI / 2;
    cell.position.set(0, 0.48, 0);
    cell.castShadow = true;
    group.add(cell);

    // Positive & Negative binding posts
    const posPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.24, 16),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.25 })
    );
    posPost.position.set(0.65, 0.26, 0.35);
    const negPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.24, 16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 })
    );
    negPost.position.set(-0.65, 0.26, 0.35);
    group.add(posPost, negPost);

    this.stage.scene.add(group);
    return { id: 'battery', group, halfW: 0.95, halfD: 0.65, hitMeshes: [base, cell] };
  }

  private buildSwitchRig(x: number, z: number): DraggableInstrument {
    const group = new THREE.Group();
    group.position.set(x, DECK_Y, z);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.16, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
    );
    base.position.y = 0.08;
    base.castShadow = true;
    group.add(base);

    const postL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.24, 14),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.7, roughness: 0.25 })
    );
    postL.position.set(-0.45, 0.24, 0);
    const postR = postL.clone();
    postR.position.set(0.45, 0.24, 0);
    group.add(postL, postR);

    this.switchBladeGroup = new THREE.Group();
    this.switchBladeGroup.position.set(-0.45, 0.32, 0);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.05, 0.09),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.75, roughness: 0.22 })
    );
    blade.position.x = 0.45;
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.07, 0.22, 16),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 })
    );
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0.98, 0.06, 0);
    this.switchHitMesh = handle;
    this.switchBladeGroup.add(blade, handle);
    group.add(this.switchBladeGroup);

    this.stage.scene.add(group);
    return { id: 'switch', group, halfW: 0.75, halfD: 0.52, hitMeshes: [base] };
  }

  private buildMeterRig(
    id: 'ammeter' | 'voltmeter',
    symbol: 'A' | 'V',
    maxVal: number,
    accent: string,
    x: number,
    z: number
  ): DraggableInstrument {
    const group = new THREE.Group();
    group.position.set(x, DECK_Y, z);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.12, 1.05),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.18 })
    );
    body.position.y = 0.56;
    body.castShadow = true;
    group.add(body);

    // 4:3 front dial face (1.24 x 0.93 matching 1024 x 768)
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const dialTex = createAnalogMeterDialTexture(symbol, maxVal, accent, maxAniso);
    const dial = new THREE.Mesh(
      new THREE.PlaneGeometry(1.24, 0.93),
      new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.25 })
    );
    dial.position.set(0, 0.6, 0.535);
    group.add(dial);

    // Pivot needle
    const needle = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.54, 0.015),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.2 })
    );
    needle.geometry.translate(0, 0.27, 0);
    needle.position.set(0, 0.26, 0.55);
    group.add(needle);

    if (id === 'ammeter') this.ammeterNeedle = needle;
    else this.voltmeterNeedle = needle;

    // Binding posts at bottom front
    const posPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.18, 14),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.25 })
    );
    posPost.position.set(-0.42, 0.12, 0.6);
    const negPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.18, 14),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 })
    );
    negPost.position.set(0.42, 0.12, 0.6);
    group.add(posPost, negPost);

    this.stage.scene.add(group);
    return { id, group, halfW: 0.85, halfD: 0.65, hitMeshes: [body, dial] };
  }

  private buildRheostatRig(x: number, z: number): DraggableInstrument {
    const group = new THREE.Group();
    group.position.set(x, DECK_Y, z);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(2.7, 0.16, 0.92),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.25 })
    );
    base.position.y = 0.08;
    base.castShadow = true;
    group.add(base);

    // Ceramic coil tube
    const coil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 2.2, 24),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.38, metalness: 0.48 })
    );
    coil.rotation.z = Math.PI / 2;
    coil.position.set(0, 0.44, 0);
    coil.castShadow = true;
    group.add(coil);

    // Upper metal slide rod
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.038, 2.4, 14),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.85 })
    );
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, 0.84, 0);
    group.add(rod);

    // Draggable wiper knob
    this.wiperMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.28, 0.44),
      new THREE.MeshStandardMaterial({
        color: 0x2563eb,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.22,
        roughness: 0.28,
      })
    );
    this.wiperMesh.position.set(0, 0.84, 0);
    this.wiperMesh.castShadow = true;
    group.add(this.wiperMesh);

    this.stage.scene.add(group);
    return { id: 'rheostat', group, halfW: 1.45, halfD: 0.58, hitMeshes: [base, coil] };
  }

  private getTerminalWorld(inst: InstrumentId, lx: number, ly: number, lz: number): THREE.Vector3 {
    const g = this.instruments[inst].group;
    return new THREE.Vector3(g.position.x + lx, DECK_Y + ly, g.position.z + lz);
  }

  private addWire(pts: THREE.Vector3[], color: number, currentScale: number): void {
    const curve = createOrthogonalRoundedCurve(pts, 0.14);
    if (!curve) return;
    const geom = new THREE.TubeGeometry(curve, 36, 0.024, 10, false);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.15 });
    const mesh = new THREE.Mesh(geom, mat);
    this.wireGroup.add(mesh);

    const beads: THREE.Mesh[] = [];
    const beadGeom = new THREE.SphereGeometry(0.036, 10, 10);
    const beadMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 1.2,
    });
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(beadGeom, beadMat);
      this.wireGroup.add(b);
      beads.push(b);
    }
    this.wireEntries.push({ mesh, curve, beads, currentScale });
  }

  private rebuildWires(): void {
    // Dispose old wires
    while (this.wireGroup.children.length > 0) {
      const c = this.wireGroup.children[0] as THREE.Mesh;
      this.wireGroup.remove(c);
      c.geometry?.dispose();
    }
    this.wireEntries = [];

    const batPos = this.getTerminalWorld('battery', 0.65, 0.28, 0.35);
    const batNeg = this.getTerminalWorld('battery', -0.65, 0.28, 0.35);
    const swL = this.getTerminalWorld('switch', -0.45, 0.26, 0);
    const swR = this.getTerminalWorld('switch', 0.45, 0.26, 0);
    const amPos = this.getTerminalWorld('ammeter', -0.42, 0.14, 0.6);
    const amNeg = this.getTerminalWorld('ammeter', 0.42, 0.14, 0.6);
    const vmPos = this.getTerminalWorld('voltmeter', -0.42, 0.14, 0.6);
    const vmNeg = this.getTerminalWorld('voltmeter', 0.42, 0.14, 0.6);
    const rhL = this.getTerminalWorld('rheostat', -1.2, 0.2, 0.35);
    const rhTop = this.getTerminalWorld('rheostat', 1.2, 0.84, 0);

    const laneMainY = DECK_Y + 0.08;
    const laneVoltY = DECK_Y + 0.15;
    const midZ = 0.02;

    // Show/hide voltmeter depending on ammeter-box mode
    this.instruments.voltmeter.group.visible = this.params.mode !== 'ammeter-box';

    // Main loop: batPos -> amPos -> amNeg -> rhTop -> rhL -> swR -> swL -> batNeg
    this.addWire(
      [
        batPos,
        new THREE.Vector3(batPos.x, laneMainY, midZ - 0.28),
        new THREE.Vector3(amPos.x, laneMainY, midZ - 0.28),
        amPos,
      ],
      0xdc2626,
      1.0
    );

    this.addWire(
      [
        amNeg,
        new THREE.Vector3(amNeg.x, laneMainY, midZ + 0.18),
        new THREE.Vector3(rhTop.x, laneMainY, midZ + 0.18),
        rhTop,
      ],
      0x2563eb,
      1.0
    );

    this.addWire(
      [
        rhL,
        new THREE.Vector3(rhL.x, laneMainY, Math.max(rhL.z, swR.z) + 0.42),
        new THREE.Vector3(swR.x, laneMainY, Math.max(rhL.z, swR.z) + 0.42),
        swR,
      ],
      0x2563eb,
      1.0
    );

    this.addWire(
      [
        swL,
        new THREE.Vector3(Math.min(swL.x, batNeg.x) - 0.42, laneMainY, swL.z),
        new THREE.Vector3(Math.min(swL.x, batNeg.x) - 0.42, laneMainY, batNeg.z),
        batNeg,
      ],
      0x0f172a,
      1.0
    );

    // Voltmeter parallel tap (layered at laneVoltY so zero crossing with main loop)
    if (this.params.mode === 'volt-ammeter-ext') {
      // Across battery + switch (between batPos and swR)
      this.addWire(
        [
          batPos,
          new THREE.Vector3(batPos.x, laneVoltY, midZ - 0.52),
          new THREE.Vector3(vmPos.x, laneVoltY, midZ - 0.52),
          vmPos,
        ],
        0xf59e0b,
        0.35
      );
      this.addWire(
        [
          vmNeg,
          new THREE.Vector3(vmNeg.x + 0.48, laneVoltY, vmNeg.z),
          new THREE.Vector3(vmNeg.x + 0.48, laneVoltY, DECK_D / 2 - 0.35),
          new THREE.Vector3(swR.x, laneVoltY, DECK_D / 2 - 0.35),
          swR,
        ],
        0xf59e0b,
        0.35
      );
    } else if (this.params.mode === 'volt-ammeter-int') {
      // Across rheostat (between rhTop and rhL)
      this.addWire(
        [
          rhTop,
          new THREE.Vector3(rhTop.x, laneVoltY, midZ - 0.12),
          new THREE.Vector3(vmPos.x, laneVoltY, midZ - 0.12),
          vmPos,
        ],
        0xf59e0b,
        0.2
      );
      this.addWire(
        [
          vmNeg,
          new THREE.Vector3(vmNeg.x + 0.45, laneVoltY, vmNeg.z),
          new THREE.Vector3(vmNeg.x + 0.45, laneVoltY, DECK_D / 2 - 0.35),
          new THREE.Vector3(rhL.x, laneVoltY, DECK_D / 2 - 0.35),
          rhL,
        ],
        0xf59e0b,
        0.2
      );
    }
  }

  public applyParams(next: EmfLabParams): void {
    const modeChanged = next.mode !== this.params.mode;
    this.params = { ...next };
    this.telemetry = solveEmfCircuit(this.params);

    if (modeChanged) {
      this.rebuildWires();
    }

    // Update wiper position
    this.wiperMesh.position.x =
      WIPER_X_MIN + (WIPER_X_MAX - WIPER_X_MIN) * this.params.wiperPos;

    // Update switch blade angle
    this.switchBladeGroup.rotation.z = this.params.switchClosed ? 0 : 0.62;

    // Update meter needles (exact dial arc 1.18π to 1.82π -> ±0.32π = ±1.0053 rad)
    const halfSpanRad = 0.32 * Math.PI;
    const iFrac = Math.min(1, this.telemetry.iMeasured / 3.0);
    const uFrac = Math.min(1, this.telemetry.uMeasured / 3.0);
    this.ammeterNeedle.rotation.z = halfSpanRad - iFrac * (2 * halfSpanRad);
    this.voltmeterNeedle.rotation.z = halfSpanRad - uFrac * (2 * halfSpanRad);

    this.callbacks.onTelemetry(this.telemetry);
  }

  public setCameraPreset(preset: EmfCameraPresetId): void {
    if (preset === 'meters' || preset === 'rheostat') {
      const cfg = EMF_CAMERA_PRESETS.find((p) => p.id === preset);
      if (cfg) {
        this.stage.camera.position.set(...cfg.position);
        this.cameraRig.controls.target.set(...cfg.target);
        this.cameraRig.controls.update();
      }
    } else {
      this.cameraRig.goToPreset(preset);
    }
  }

  private setPointerFromEvent(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.setPointerFromEvent(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    // 1. Check switch click
    if (this.raycaster.intersectObject(this.switchHitMesh, true).length > 0) {
      this.callbacks.onSwitchToggle();
      return;
    }

    // 2. Check rheostat wiper drag
    if (this.raycaster.intersectObject(this.wiperMesh, true).length > 0) {
      this.dragMode = 'wiper';
      this.cameraRig.setEnabled(false);
      return;
    }

    // 3. Check draggable instrument bases
    const ids: InstrumentId[] = ['battery', 'switch', 'ammeter', 'voltmeter', 'rheostat'];
    for (const id of ids) {
      const rig = this.instruments[id];
      if (!rig.group.visible) continue;
      if (this.raycaster.intersectObjects(rig.hitMeshes, true).length > 0) {
        const hitPt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
          this.dragMode = 'instrument';
          this.activeInstrumentId = id;
          this.dragOffset.set(rig.group.position.x - hitPt.x, 0, rig.group.position.z - hitPt.z);
          this.cameraRig.setEnabled(false);
        }
        return;
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.dragMode === 'none') return;
    this.setPointerFromEvent(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);

    const hitPt = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) return;

    if (this.dragMode === 'wiper') {
      const rhX = this.instruments.rheostat.group.position.x;
      const localX = Math.max(WIPER_X_MIN, Math.min(WIPER_X_MAX, hitPt.x - rhX));
      const pos = (localX - WIPER_X_MIN) / (WIPER_X_MAX - WIPER_X_MIN);
      this.callbacks.onWiperDrag(Number(pos.toFixed(3)));
    } else if (this.dragMode === 'instrument' && this.activeInstrumentId) {
      const rig = this.instruments[this.activeInstrumentId];
      const nx = Math.max(
        -DECK_W / 2 + rig.halfW + 0.2,
        Math.min(DECK_W / 2 - rig.halfW - 0.2, hitPt.x + this.dragOffset.x)
      );
      const nz = Math.max(
        -DECK_D / 2 + rig.halfD + 0.2,
        Math.min(DECK_D / 2 - rig.halfD - 0.2, hitPt.z + this.dragOffset.z)
      );
      rig.group.position.set(nx, DECK_Y, nz);
      this.rebuildWires();
    }
  };

  private onPointerUp = (): void => {
    if (this.dragMode !== 'none') {
      this.dragMode = 'none';
      this.activeInstrumentId = null;
      this.cameraRig.setEnabled(true);
    }
  };

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private updateLabels(): void {
    const proj = (inst: InstrumentId, dy: number): ProjectedPoint => {
      const g = this.instruments[inst].group;
      if (!g.visible) return { x: -999, y: -999, visible: false };
      this.tmpV.set(g.position.x, DECK_Y + dy, g.position.z);
      return projectWorldToScreen(this.tmpV, this.stage.camera, this.container);
    };

    this.callbacks.onLabels({
      batteryTag: proj('battery', 1.05),
      switchTag: proj('switch', 0.8),
      ammeterTag: proj('ammeter', 1.42),
      voltmeterTag: proj('voltmeter', 1.42),
      rheostatTag: proj('rheostat', 1.25),
    });
  }

  private animate = (ts: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min((ts - this.lastTs) / 1000, 0.05);
    this.lastTs = ts;

    // Animate current flow beads
    const flowing = this.params.switchClosed && this.telemetry.iTrue > 0.02;
    if (flowing) {
      this.beadPhase = (this.beadPhase + dt * (0.28 + this.telemetry.iTrue * 0.22)) % 1;
    }
    for (const entry of this.wireEntries) {
      const active = flowing && entry.currentScale > 0;
      for (let i = 0; i < entry.beads.length; i++) {
        const b = entry.beads[i];
        b.visible = active;
        if (active) {
          const u = (this.beadPhase * entry.currentScale + i / entry.beads.length) % 1;
          const pt = entry.curve.getPointAt(u);
          if (pt) b.position.copy(pt);
        }
      }
    }

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
    this.updateLabels();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.handleResize);
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
