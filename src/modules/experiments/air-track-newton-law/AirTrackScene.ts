import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  evaluateAirTrackFrame,
  solveAirTrackMetrics,
  TRACK_LENGTH_M,
} from './physics';
import { createAirTrackNameplateTexture, createTrackRulerTexture } from './textures';
import {
  AIR_TRACK_CAMERA_PRESETS,
  AirTrackCameraPresetId,
  AirTrackFrameState,
  AirTrackParams,
  AirTrackRunMetrics,
  DEFAULT_AIR_TRACK_PARAMS,
} from './types';

export interface AirTrackLabelAnchors {
  gliderTag: ProjectedPoint;
  gate1Tag: ProjectedPoint;
  gate2Tag: ProjectedPoint;
  hookTag: ProjectedPoint;
  distTag: ProjectedPoint;
}

interface AirTrackSceneCallbacks {
  onFrame: (frame: AirTrackFrameState, metrics: AirTrackRunMetrics) => void;
  onGateDrag: (gate: 1 | 2, posM: number) => void;
  onLabels: (anchors: AirTrackLabelAnchors) => void;
}

const WORLD_LEN = 8.4; // 1.20 m -> 7.0 world units per meter
const TRACK_Y = 1.65;

function meterToLocalX(m: number): number {
  return (m / TRACK_LENGTH_M - 0.5) * WORLD_LEN;
}

function localXToMeter(x: number): number {
  return ((x / WORLD_LEN) + 0.5) * TRACK_LENGTH_M;
}

export class AirTrackScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: AirTrackSceneCallbacks;

  private params: AirTrackParams = { ...DEFAULT_AIR_TRACK_PARAMS };
  private metrics: AirTrackRunMetrics = solveAirTrackMetrics(DEFAULT_AIR_TRACK_PARAMS);
  private currentTime = 0;
  private playing = false;

  // Tiltable track assembly
  private trackGroup = new THREE.Group();
  private gliderGroup = new THREE.Group();
  private shadeStripMesh!: THREE.Mesh;
  private gate1Group = new THREE.Group();
  private gate2Group = new THREE.Group();
  private gate1BeamMat!: THREE.MeshBasicMaterial;
  private gate2BeamMat!: THREE.MeshBasicMaterial;
  private gate1HitMesh!: THREE.Mesh;
  private gate2HitMesh!: THREE.Mesh;

  // Hanging weight & string
  private hookGroup = new THREE.Group();
  private hookStackMesh!: THREE.Mesh;
  private horizString!: THREE.Mesh;
  private vertString!: THREE.Mesh;
  private tensionArrow!: THREE.ArrowHelper;

  // Dragging photogates
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private draggingGate: null | 1 | 2 = null;

  private rafId = 0;
  private lastTs = 0;
  private disposed = false;
  private tmpV = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: AirTrackSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 36,
      background: '#eef2f7',
      fogNear: 28,
      fogFar: 90,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      AIR_TRACK_CAMERA_PRESETS,
      'front',
      {
        minDistance: 3.5,
        maxDistance: 22,
        maxPolarAngle: Math.PI * 0.495,
        minHorizontalHalfSpan: 5.2,
      }
    );

    this.buildBaseAndBench();
    this.buildTrackAssembly();
    this.buildHangingAssembly();
    this.applyParams(this.params);

    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.handleResize);

    this.lastTs = performance.now();
    this.animate(this.lastTs);
  }

  private buildBaseAndBench(): void {
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(10.8, 0.28, 3.0),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.08 })
    );
    bench.position.set(0.2, 0.14, 0);
    bench.receiveShadow = true;
    this.stage.scene.add(bench);

    // Support pillars under track
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.35,
      metalness: 0.55,
    });
    const leftPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.32, 20), pillarMat);
    leftPillar.position.set(-3.4, 0.94, 0);
    const rightPillar = leftPillar.clone();
    rightPillar.position.set(3.4, 0.94, 0);
    this.stage.scene.add(leftPillar, rightPillar);

    // 1:1 front nameplate (5.6 x 0.56 -> 10:1)
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const plateTex = createAirTrackNameplateTexture(maxAniso);
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 0.56),
      new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35 })
    );
    plate.position.set(0.2, 0.18, 1.52);
    plate.rotation.x = -0.15;
    this.stage.scene.add(plate);
  }

  private buildTrackAssembly(): void {
    this.trackGroup.position.set(0, TRACK_Y, 0);

    // Triangular aluminum air-track rail
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(WORLD_LEN, 0.32, 0.52),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.72 })
    );
    rail.castShadow = true;
    rail.receiveShadow = true;
    this.trackGroup.add(rail);

    // 4K 1:1 cm ruler strip on front face (8.4 x 0.28 -> 30:1 matching 3600 x 120)
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const rulerTex = createTrackRulerTexture(maxAniso);
    const ruler = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_LEN, 0.28),
      new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.35 })
    );
    ruler.position.set(0, 0, 0.265);
    this.trackGroup.add(ruler);

    // Pulley wheel at right end
    const pulley = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.1, 24),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.65 })
    );
    pulley.rotation.x = Math.PI / 2;
    pulley.position.set(WORLD_LEN / 2 + 0.16, 0.22, 0);
    this.trackGroup.add(pulley);

    // Glider carriage
    const gliderBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.26, 0.58),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.35 })
    );
    gliderBody.position.y = 0.29;
    gliderBody.castShadow = true;
    this.gliderGroup.add(gliderBody);

    // Black shade strip on top of glider (passes through photogate U-beam)
    this.shadeStripMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.38, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
    );
    this.shadeStripMesh.position.set(0, 0.56, 0);
    this.gliderGroup.add(this.shadeStripMesh);
    this.trackGroup.add(this.gliderGroup);

    // Photogates 1 & 2 (directly draggable along X)
    const buildGate = (isGate1: boolean): THREE.Group => {
      const g = new THREE.Group();
      const postMat = new THREE.MeshStandardMaterial({
        color: isGate1 ? 0x0f766e : 0x7c3aed,
        roughness: 0.35,
        metalness: 0.3,
      });
      const backArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.1), postMat);
      backArm.position.set(0, 0.45, -0.34);
      const frontArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.1), postMat);
      frontArm.position.set(0, 0.45, 0.34);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.78), postMat);
      topBar.position.set(0, 0.88, 0);

      const beamMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 10), beamMat);
      beam.rotation.x = Math.PI / 2;
      beam.position.set(0, 0.58, 0);

      if (isGate1) {
        this.gate1BeamMat = beamMat;
        this.gate1HitMesh = topBar;
      } else {
        this.gate2BeamMat = beamMat;
        this.gate2HitMesh = topBar;
      }

      g.add(backArm, frontArm, topBar, beam);
      this.trackGroup.add(g);
      return g;
    };

    this.gate1Group = buildGate(true);
    this.gate2Group = buildGate(false);

    // Tension vector arrow attached to glider
    this.tensionArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 0.36, 0.32),
      0.9,
      0xef4444,
      0.18,
      0.1
    );
    this.gliderGroup.add(this.tensionArrow);

    this.stage.scene.add(this.trackGroup);
  }

  private buildHangingAssembly(): void {
    const stringMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    this.horizString = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 8), stringMat);
    this.horizString.rotation.z = Math.PI / 2;
    this.trackGroup.add(this.horizString);

    this.vertString = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 8), stringMat);
    this.stage.scene.add(this.vertString);

    this.hookStackMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.32, 22),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.65 })
    );
    this.hookStackMesh.castShadow = true;
    this.hookGroup.add(this.hookStackMesh);
    this.stage.scene.add(this.hookGroup);
  }

  public applyParams(next: AirTrackParams): void {
    this.params = { ...next };
    this.metrics = solveAirTrackMetrics(this.params);

    // Track tilt angle (positive tiltDeg dips right side downward -> negative Z rotation)
    this.trackGroup.rotation.z = -(this.params.tiltDeg * Math.PI) / 180;

    // Gate positions
    this.gate1Group.position.x = meterToLocalX(this.params.gate1M);
    this.gate2Group.position.x = meterToLocalX(this.params.gate2M);

    // Shade strip width scale
    this.shadeStripMesh.scale.x = Math.max(0.5, this.params.stripWidthCm);

    // Hanging weight scale & visibility
    const showHook = this.params.mode === 'newton-law';
    this.hookGroup.visible = showHook;
    this.horizString.visible = showHook;
    this.vertString.visible = showHook;
    this.tensionArrow.visible = showHook;
    this.hookStackMesh.scale.y = 0.55 + this.params.hookMassKg * 4.2;

    this.applyFrame(evaluateAirTrackFrame(this.params, this.metrics, this.currentTime));
  }

  private applyFrame(frame: AirTrackFrameState): void {
    const gx = meterToLocalX(frame.xM);
    this.gliderGroup.position.x = gx;

    // Photogate beam indicator turns bright red when interrupted
    this.gate1BeamMat.color.setHex(frame.gate1Hit ? 0xef4444 : 0x22c55e);
    this.gate2BeamMat.color.setHex(frame.gate2Hit ? 0xef4444 : 0x22c55e);

    // Update strings & hanging weight
    if (this.params.mode === 'newton-law') {
      const pulleyX = WORLD_LEN / 2 + 0.16;
      const hLen = Math.max(0.05, pulleyX - (gx + 0.34));
      this.horizString.scale.set(1, hLen, 1);
      this.horizString.position.set(gx + 0.34 + hLen / 2, 0.34, 0);

      // World position of pulley rim
      const pulleyWorld = new THREE.Vector3(pulleyX + 0.15, 0.22, 0).applyMatrix4(
        this.trackGroup.matrixWorld
      );
      const dropDist = (frame.xM - 0.1) * 1.15;
      const hookY = Math.max(0.48, pulleyWorld.y - 0.45 - dropDist);
      this.hookGroup.position.set(pulleyWorld.x, hookY, 0);

      const vLen = Math.max(0.1, pulleyWorld.y - hookY);
      this.vertString.scale.set(1, vLen, 1);
      this.vertString.position.set(pulleyWorld.x, hookY + vLen / 2, 0);

      // Tension arrow length proportional to tensionN
      this.tensionArrow.setLength(Math.min(1.5, 0.38 + this.metrics.tensionN * 0.65), 0.18, 0.1);
    }

    this.callbacks.onFrame(frame, this.metrics);
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
    if (playing && this.currentTime >= this.metrics.durationS - 0.02) {
      this.currentTime = 0;
    }
  }

  public seek(t: number): void {
    this.currentTime = Math.max(0, Math.min(this.metrics.durationS, t));
    this.applyFrame(evaluateAirTrackFrame(this.params, this.metrics, this.currentTime));
  }

  public setCameraPreset(preset: AirTrackCameraPresetId): void {
    if (preset === 'gates' || preset === 'pulley') {
      const cfg = AIR_TRACK_CAMERA_PRESETS.find((p) => p.id === preset);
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
    if (this.raycaster.intersectObject(this.gate1HitMesh, true).length > 0) {
      this.draggingGate = 1;
      this.cameraRig.setEnabled(false);
    } else if (this.raycaster.intersectObject(this.gate2HitMesh, true).length > 0) {
      this.draggingGate = 2;
      this.cameraRig.setEnabled(false);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.draggingGate) return;
    this.setPointerFromEvent(e);
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    const hitPt = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) return;

    const rawM = localXToMeter(hitPt.x);
    if (this.draggingGate === 1) {
      const clamped = Math.max(0.18, Math.min(this.params.gate2M - 0.16, rawM));
      this.callbacks.onGateDrag(1, Number(clamped.toFixed(2)));
    } else {
      const clamped = Math.max(this.params.gate1M + 0.16, Math.min(1.04, rawM));
      this.callbacks.onGateDrag(2, Number(clamped.toFixed(2)));
    }
  };

  private onPointerUp = (): void => {
    if (this.draggingGate) {
      this.draggingGate = null;
      this.cameraRig.setEnabled(true);
    }
  };

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private updateLabels(): void {
    this.trackGroup.updateMatrixWorld(true);
    const projLocal = (lx: number, ly: number): ProjectedPoint => {
      this.tmpV.set(lx, ly, 0.25).applyMatrix4(this.trackGroup.matrixWorld);
      return projectWorldToScreen(this.tmpV, this.stage.camera, this.container);
    };
    const hide: ProjectedPoint = { x: -999, y: -999, visible: false };

    const g1x = meterToLocalX(this.params.gate1M);
    const g2x = meterToLocalX(this.params.gate2M);

    this.callbacks.onLabels({
      gliderTag: projLocal(this.gliderGroup.position.x, 1.05),
      gate1Tag: projLocal(g1x, 1.18),
      gate2Tag: projLocal(g2x, 1.18),
      hookTag:
        this.params.mode === 'newton-law'
          ? projectWorldToScreen(
              new THREE.Vector3(
                this.hookGroup.position.x + 0.55,
                this.hookGroup.position.y,
                0
              ),
              this.stage.camera,
              this.container
            )
          : hide,
      distTag: projLocal((g1x + g2x) / 2, -0.42),
    });
  }

  private animate = (ts: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min((ts - this.lastTs) / 1000, 0.05);
    this.lastTs = ts;

    if (this.playing) {
      this.currentTime = Math.min(this.metrics.durationS, this.currentTime + dt);
      const frame = evaluateAirTrackFrame(this.params, this.metrics, this.currentTime);
      this.applyFrame(frame);
      if (frame.finished) {
        this.playing = false;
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
