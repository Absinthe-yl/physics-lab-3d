import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  evaluateFrameBounce,
  FIELD_HEIGHT_M,
  FIELD_WIDTH_M,
  FRAME_L_M,
  T3_BOUNCE,
  T_TOTAL,
} from './solver';
import {
  createFrameBounceNameplateTexture,
  createMagneticFieldBackdropTexture,
} from './textures';
import {
  FRAME_BOUNCE_CAMERA_PRESETS,
  FrameBounceCameraPresetId,
  FrameBounceState,
} from './types';

export interface FrameBounceLabelAnchors {
  mTag: ProjectedPoint;
  nTag: ProjectedPoint;
  pTag: ProjectedPoint;
  qTag: ProjectedPoint;
  fieldBTag: ProjectedPoint;
  frameTag: ProjectedPoint;
  velTag: ProjectedPoint;
  forceTag: ProjectedPoint;
  bounceTag: ProjectedPoint;
}

interface FrameBounceSceneCallbacks {
  onStateChange: (state: FrameBounceState) => void;
  onLabels: (anchors: FrameBounceLabelAnchors) => void;
}

const SCALE = 1.65;
const X_OFFSET_M = 2.6;
const Y_GROUND = 0.32;

function toWorldX(xMeters: number): number {
  return (xMeters - X_OFFSET_M) * SCALE;
}

function toWorldY(yMeters: number): number {
  return Y_GROUND + yMeters * SCALE;
}

export class FrameBounceScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: FrameBounceSceneCallbacks;

  private playing = false;
  private speed = 0.5;
  private currentTime = 0;
  private showVectors = true;
  private rafId = 0;
  private lastTs = 0;
  private disposed = false;

  // Dynamic 3D objects
  private frameGroup = new THREE.Group();
  private frameBars: THREE.Mesh[] = [];
  private currentDots: THREE.Mesh[] = [];
  private currentPhase = 0;

  private velArrow!: THREE.ArrowHelper;
  private ampereArrow!: THREE.ArrowHelper;
  private gravityArrow!: THREE.ArrowHelper;
  private bounceRing!: THREE.Mesh;

  private tmpV = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: FrameBounceSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 38,
      background: '#eef2f7',
      fogNear: 34,
      fogFar: 90,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      FRAME_BOUNCE_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.5,
        maxDistance: 30,
        maxPolarAngle: Math.PI * 0.495,
        minHorizontalHalfSpan: 5.5,
      }
    );

    window.addEventListener('resize', this.handleResize);

    this.buildGroundAndNameplate();
    this.buildMagneticFieldRegion();
    this.buildTrajectoryPath();
    this.buildWireFrame();
    this.buildVectorsAndMarkers();

    this.setCameraPreset('front', true);
    this.applyState(evaluateFrameBounce(this.currentTime));

    this.lastTs = performance.now();
    this.animate(this.lastTs);
  }

  private buildGroundAndNameplate(): void {
    // Sleek laboratory ground floor slab
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.55,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.32, 3.2), floorMat);
    floor.position.set(0.2, 0.16, 0);
    floor.receiveShadow = true;
    this.stage.scene.add(floor);

    // Subtle ground surface accent strip under PQ
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(FIELD_WIDTH_M * SCALE, 0.03, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.25 })
    );
    strip.position.set(toWorldX(FIELD_WIDTH_M / 2), Y_GROUND - 0.01, 0);
    this.stage.scene.add(strip);

    // 1:1 front nameplate (7.4 x 0.74 -> 10:1 matching 2000 x 200)
    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const plateTex = createFrameBounceNameplateTexture(maxAniso);
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(7.4, 0.74),
      new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35, metalness: 0.08 })
    );
    plate.position.set(0.2, 0.2, 1.62);
    plate.rotation.x = -0.12;
    this.stage.scene.add(plate);
  }

  private buildMagneticFieldRegion(): void {
    const w = FIELD_WIDTH_M * SCALE;
    const h = FIELD_HEIGHT_M * SCALE;
    const cx = toWorldX(FIELD_WIDTH_M / 2);
    const cy = toWorldY(FIELD_HEIGHT_M / 2);

    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const fieldTex = createMagneticFieldBackdropTexture(maxAniso);
    const backPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: fieldTex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    backPlane.position.set(cx, cy, -0.35);
    this.stage.scene.add(backPlane);

    // Translucent 3D magnetic field chamber box
    const boxGeom = new THREE.BoxGeometry(w, h, 0.7);
    const boxMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.1,
      roughness: 0.2,
      metalness: 0,
      depthWrite: false,
    });
    const chamber = new THREE.Mesh(boxGeom, boxMat);
    chamber.position.set(cx, cy, 0);
    this.stage.scene.add(chamber);

    // Crisp dashed vertical guide along MQ up to initial frame position
    const guideGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(toWorldX(0), toWorldY(FIELD_HEIGHT_M), 0),
      new THREE.Vector3(toWorldX(0), toWorldY(FIELD_HEIGHT_M + 1.35), 0),
    ]);
    const guideMat = new THREE.LineDashedMaterial({
      color: 0x64748b,
      dashSize: 0.12,
      gapSize: 0.09,
    });
    const guide = new THREE.Line(guideGeom, guideMat);
    guide.computeLineDistances();
    this.stage.scene.add(guide);
  }

  private buildTrajectoryPath(): void {
    // Full center-of-mass trajectory curve with color coding per stage
    const pts: THREE.Vector3[] = [];
    const colors: number[] = [];
    const c = new THREE.Color();
    const samples = 240;

    for (let i = 0; i <= samples; i++) {
      const t = (T_TOTAL * i) / samples;
      const st = evaluateFrameBounce(t);
      pts.push(new THREE.Vector3(toWorldX(st.xc), toWorldY(st.yc), -0.08));

      if (st.stage === 'uniform-enter') c.setHex(0xef4444);
      else if (st.stage === 'exit-right') c.setHex(0xf59e0b);
      else if (st.stage === 'inside-fall' || st.stage === 'inside-rise' || st.stage === 'ground-bounce')
        c.setHex(0x2563eb);
      else c.setHex(0x64748b);
      colors.push(c.r, c.g, c.b);
    }

    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
    });
    this.stage.scene.add(new THREE.Line(geom, mat));

    // Bounce impact ring on PQ at x_c = 3.95 m (cd touches ground at x ∈ [3.7, 4.2])
    this.bounceRing = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.25, 32),
      new THREE.MeshBasicMaterial({
        color: 0xe11d48,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.bounceRing.rotation.x = -Math.PI / 2;
    this.bounceRing.position.set(toWorldX(3.95), Y_GROUND + 0.02, 0);
    this.stage.scene.add(this.bounceRing);
  }

  private buildWireFrame(): void {
    const L = FRAME_L_M * SCALE;
    const half = L / 2;
    const r = 0.042;

    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.26,
      metalness: 0.78,
    });

    const makeBar = (len: number, horiz: boolean, x: number, y: number) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 16), copperMat.clone());
      if (horiz) mesh.rotation.z = Math.PI / 2;
      mesh.position.set(x, y, 0);
      mesh.castShadow = true;
      this.frameBars.push(mesh);
      this.frameGroup.add(mesh);
    };

    // ab (top), cd (bottom), ad (left), bc (right)
    makeBar(L + r * 1.4, true, 0, half);
    makeBar(L + r * 1.4, true, 0, -half);
    makeBar(L + r * 1.4, false, -half, 0);
    makeBar(L + r * 1.4, false, half, 0);

    // 12 glowing induced current carrier beads circulating along the perimeter
    const dotGeom = new THREE.SphereGeometry(0.055, 14, 14);
    const dotMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 1.5,
      roughness: 0.1,
    });
    for (let i = 0; i < 12; i++) {
      const dot = new THREE.Mesh(dotGeom, dotMat);
      dot.visible = false;
      this.currentDots.push(dot);
      this.frameGroup.add(dot);
    }

    this.stage.scene.add(this.frameGroup);
  }

  private buildVectorsAndMarkers(): void {
    this.velArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(),
      1,
      0x10b981,
      0.22,
      0.13
    );
    this.ampereArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(),
      1,
      0xef4444,
      0.24,
      0.14
    );
    this.gravityArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(),
      0.85,
      0x475569,
      0.2,
      0.12
    );
    this.stage.scene.add(this.velArrow, this.ampereArrow, this.gravityArrow);
  }

  private updateCurrentBeads(state: FrameBounceState, dt: number): void {
    const active = state.currentDir !== 0 && state.currentA > 0.2;
    if (active) {
      this.currentPhase =
        (this.currentPhase + dt * state.currentDir * (0.35 + state.currentA * 0.04) + 1) % 1;
    }

    const L = FRAME_L_M * SCALE;
    const half = L / 2;
    for (let i = 0; i < this.currentDots.length; i++) {
      const dot = this.currentDots[i];
      dot.visible = active;
      if (!active) continue;
      // Perimeter parameter s in [0, 4): 0-1 bottom d->c, 1-2 right c->b, 2-3 top b->a, 3-4 left a->d (CCW)
      const s = ((this.currentPhase + i / this.currentDots.length) % 1) * 4;
      let px = 0;
      let py = 0;
      if (s < 1) {
        px = -half + s * L;
        py = -half;
      } else if (s < 2) {
        px = half;
        py = -half + (s - 1) * L;
      } else if (s < 3) {
        px = half - (s - 2) * L;
        py = half;
      } else {
        px = -half;
        py = half - (s - 3) * L;
      }
      dot.position.set(px, py, 0.05);
    }

    // Subtle copper heat glow when current is flowing
    const glow = active ? Math.min(1, state.currentA / 20) * 0.75 : 0;
    for (const bar of this.frameBars) {
      const mat = bar.material as THREE.MeshStandardMaterial;
      mat.emissive.setHex(active ? 0xf59e0b : 0x000000);
      mat.emissiveIntensity = glow;
    }
  }

  private applyState(state: FrameBounceState, dt = 0): void {
    const cx = toWorldX(state.xc);
    const cy = toWorldY(state.yc);
    this.frameGroup.position.set(cx, cy, 0);

    this.updateCurrentBeads(state, dt);

    // Vectors
    const center = new THREE.Vector3(cx, cy, 0.08);
    const speedMag = Math.hypot(state.vx, state.vy);
    this.velArrow.visible = this.showVectors && speedMag > 0.1;
    if (this.velArrow.visible) {
      this.velArrow.position.copy(center);
      this.velArrow.setDirection(new THREE.Vector3(state.vx, state.vy, 0).normalize());
      this.velArrow.setLength(Math.min(1.65, 0.35 + speedMag * 0.14), 0.22, 0.13);
    }

    const faMag = Math.hypot(state.fax, state.fay);
    this.ampereArrow.visible = this.showVectors && faMag > 0.2;
    if (this.ampereArrow.visible) {
      this.ampereArrow.position.copy(center);
      this.ampereArrow.setDirection(new THREE.Vector3(state.fax, state.fay, 0).normalize());
      this.ampereArrow.setLength(Math.min(1.5, 0.38 + faMag * 0.09), 0.24, 0.14);
    }

    this.gravityArrow.visible = this.showVectors;
    this.gravityArrow.position.copy(center);

    // Highlight bounce ring once reached
    const ringMat = this.bounceRing.material as THREE.MeshBasicMaterial;
    ringMat.opacity = state.t >= T3_BOUNCE - 0.01 ? 0.92 : 0.28;

    this.callbacks.onStateChange(state);
  }

  private updateLabels(): void {
    const cam = this.stage.camera;
    const st = evaluateFrameBounce(this.currentTime);
    const hide: ProjectedPoint = { x: -999, y: -999, visible: false };

    const proj = (x: number, y: number, z = 0.12): ProjectedPoint => {
      this.tmpV.set(x, y, z);
      return projectWorldToScreen(this.tmpV, cam, this.container);
    };

    const cx = toWorldX(st.xc);
    const cy = toWorldY(st.yc);
    const faMag = Math.hypot(st.fax, st.fay);

    this.callbacks.onLabels({
      mTag: proj(toWorldX(0) - 0.28, toWorldY(FIELD_HEIGHT_M) + 0.18),
      nTag: proj(toWorldX(FIELD_WIDTH_M) + 0.28, toWorldY(FIELD_HEIGHT_M) + 0.18),
      pTag: proj(toWorldX(FIELD_WIDTH_M) + 0.28, Y_GROUND + 0.16),
      qTag: proj(toWorldX(0) - 0.28, Y_GROUND + 0.16),
      fieldBTag: proj(toWorldX(1.15), toWorldY(1.45), -0.2),
      frameTag: proj(cx, cy + 1.05),
      velTag: this.showVectors
        ? proj(cx + (st.vx >= 0 ? 1.55 : -1.55), cy + (st.vy >= 0 ? 0.85 : -0.85))
        : hide,
      forceTag:
        this.showVectors && faMag > 0.2
          ? proj(cx + (st.fax < 0 ? -1.55 : 0.1), cy + (st.fay > 0 ? 1.65 : -0.95))
          : hide,
      bounceTag:
        st.t >= T3_BOUNCE - 0.02
          ? proj(toWorldX(3.95), Y_GROUND - 0.24)
          : hide,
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
    this.applyState(evaluateFrameBounce(this.currentTime));
  }

  public setShowVectors(show: boolean): void {
    this.showVectors = show;
    this.applyState(evaluateFrameBounce(this.currentTime));
  }

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  public setCameraPreset(preset: FrameBounceCameraPresetId, instant = false): void {
    const found = FRAME_BOUNCE_CAMERA_PRESETS.find((p) => p.id === preset);
    if (!found) return;
    if (instant || preset === 'bounce' || preset === 'exit') {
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
      this.applyState(evaluateFrameBounce(this.currentTime), dt);
      if (this.currentTime >= T_TOTAL - 1e-4) {
        this.playing = false;
      }
    } else {
      // Keep current beads gently animated when paused inside a current-carrying stage
      this.updateCurrentBeads(evaluateFrameBounce(this.currentTime), dt * 0.4);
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
