import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  APEX_X,
  APEX_Y,
  BALL_X_D,
  BALL_Y_D,
  evaluateTroughLaunch,
  PHI_B,
  PHI_D,
  R_M,
  T_AB,
  T_C,
  T_D,
  T_TOTAL,
} from './solver';
import {
  createTroughLaunchNameplateTexture,
  NAMEPLATE_WORLD_HEIGHT,
  NAMEPLATE_WORLD_WIDTH,
} from './textures';
import {
  TROUGH_LAUNCH_CAMERA_PRESETS,
  TroughLaunchCameraPresetId,
  TroughLaunchState,
} from './types';

export interface TroughLaunchLabelAnchors {
  aTag: ProjectedPoint;
  bTag: ProjectedPoint;
  cTag: ProjectedPoint;
  dTag: ProjectedPoint;
  oTag: ProjectedPoint;
  angleTag: ProjectedPoint;
  ballSpeedTag: ProjectedPoint;
  boardSpeedTag: ProjectedPoint;
  relTag: ProjectedPoint;
  heightTag: ProjectedPoint;
  apexTag: ProjectedPoint;
}

interface TroughLaunchSceneCallbacks {
  onStateChange: (state: TroughLaunchState) => void;
  onLabels: (anchors: TroughLaunchLabelAnchors) => void;
}

const BENCH_TOP_Y = 0.42;
const BASE_THICKNESS = 0.24;
/** Arc center's fixed world y. The board bottom rests exactly on the bench top. */
const Y_O = BENCH_TOP_Y + R_M + BASE_THICKNESS;
const BOARD_DEPTH = 0.76;
const FRONT_Z = BOARD_DEPTH / 2;
const BALL_RADIUS = 0.075;
const BALL_Z = FRONT_Z + 0.048;
const TOWER_THICKNESS = 0.34;
const BOARD_RIGHT_X = 2.25;
const BOARD_BOTTOM_Y = -(R_M + BASE_THICKNESS);
const D_X = R_M * Math.SQRT1_2;
const D_Y = -R_M * Math.SQRT1_2;
const PATH_SAMPLES = 480;

function makeDashedLine(
  points: THREE.Vector3[],
  color: number,
  opacity: number,
  dashSize = 0.1,
  gapSize = 0.075
): THREE.Line {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineDashedMaterial({
    color,
    transparent: true,
    opacity,
    dashSize,
    gapSize,
  });
  const line = new THREE.Line(geometry, material);
  line.computeLineDistances();
  return line;
}

export class TroughLaunchScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: TroughLaunchSceneCallbacks;

  private playing = false;
  private speed = 0.25;
  private currentTime = 0;
  private showVectors = true;
  private rafId = 0;
  private lastTs = 0;
  private disposed = false;
  private pulse = 0;

  private boardGroup = new THREE.Group();
  private ball = new THREE.Mesh();
  private ballVelArrow!: THREE.ArrowHelper;
  private boardVelArrow!: THREE.ArrowHelper;
  private relVelArrow!: THREE.ArrowHelper;

  private ringA!: THREE.Mesh;
  private ringB!: THREE.Mesh;
  private ringC!: THREE.Mesh;
  private ringD!: THREE.Mesh;
  private apexRing!: THREE.Mesh;

  private ghostLine!: THREE.Line;
  private traveledLine!: THREE.Line;
  private guideGroup = new THREE.Group();

  private tmpV = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: TroughLaunchSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      fov: 34,
      background: '#eef2f7',
      fogNear: 36,
      fogFar: 96,
    });

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      TROUGH_LAUNCH_CAMERA_PRESETS,
      'front',
      {
        minDistance: 4.0,
        maxDistance: 30,
        maxPolarAngle: Math.PI * 0.495,
        minHorizontalHalfSpan: 4.5,
      }
    );

    window.addEventListener('resize', this.handleResize);

    this.buildBenchAndNameplate();
    this.buildBoard();
    this.buildBall();
    this.buildTrajectory();
    this.buildGuidesAndMarkers();
    this.buildVectors();

    this.setCameraPreset('front', true);
    this.applyState(evaluateTroughLaunch(0), 0, false);

    this.lastTs = performance.now();
    this.animate(this.lastTs);
  }

  private buildBenchAndNameplate(): void {
    const benchMat = new THREE.MeshStandardMaterial({
      color: 0xd7e0eb,
      roughness: 0.5,
      metalness: 0.2,
    });
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(8.3, BENCH_TOP_Y, 1.45),
      benchMat
    );
    bench.position.set(-1.0, BENCH_TOP_Y / 2, 0);
    bench.receiveShadow = true;
    bench.castShadow = true;
    this.stage.scene.add(bench);

    // A slim darker front trim makes the sliding surface read as a lab bench.
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(8.3, 0.045, 0.025),
      new THREE.MeshStandardMaterial({ color: 0x8fa0b3, roughness: 0.35, metalness: 0.35 })
    );
    trim.position.set(-1.0, 0.06, 0.732);
    this.stage.scene.add(trim);

    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();
    const plateTex = createTroughLaunchNameplateTexture(maxAniso);
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(NAMEPLATE_WORLD_WIDTH, NAMEPLATE_WORLD_HEIGHT),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.42,
        metalness: 0.04,
        side: THREE.DoubleSide,
      })
    );
    plate.position.set(-1.0, 0.275, 0.765);
    plate.rotation.x = -0.08;
    this.stage.scene.add(plate);
  }

  private buildBoard(): void {
    const leftX = -R_M - TOWER_THICKNESS;
    const rightTopY = D_Y;
    const shape = new THREE.Shape();
    shape.moveTo(leftX, BOARD_BOTTOM_Y);
    shape.lineTo(BOARD_RIGHT_X, BOARD_BOTTOM_Y);
    shape.lineTo(BOARD_RIGHT_X, rightTopY);
    shape.lineTo(D_X, rightTopY);
    // Trace D → C → B clockwise around the lower semicircle.
    shape.absarc(0, 0, R_M, -Math.PI / 4, -Math.PI, true);
    shape.lineTo(-R_M, R_M);
    shape.lineTo(leftX, R_M);
    shape.closePath();

    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: BOARD_DEPTH,
      bevelEnabled: false,
      curveSegments: 96,
      steps: 1,
    });
    geometry.translate(0, 0, -BOARD_DEPTH / 2);

    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xe2e9f2,
      roughness: 0.36,
      metalness: 0.28,
    });
    const sideMat = new THREE.MeshStandardMaterial({
      color: 0xa7b7ca,
      roughness: 0.3,
      metalness: 0.42,
    });
    const board = new THREE.Mesh(geometry, [faceMat, sideMat]);
    board.castShadow = true;
    board.receiveShadow = true;
    this.boardGroup.add(board);

    // Crisp outline on the front cross-section.
    const frontPts = shape.getPoints(180).map(
      (p) => new THREE.Vector3(p.x, p.y, FRONT_Z + 0.004)
    );
    const outline = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(frontPts),
      new THREE.LineBasicMaterial({
        color: 0x5f7187,
        transparent: true,
        opacity: 0.55,
      })
    );
    this.boardGroup.add(outline);

    // A precision anodized inlay marks the BCD circular guide.
    const arcPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 80; i += 1) {
      const phi = PHI_B + ((PHI_D - PHI_B) * i) / 80;
      arcPts.push(
        new THREE.Vector3(R_M * Math.sin(phi), -R_M * Math.cos(phi), FRONT_Z + 0.012)
      );
    }
    const arcCurve = new THREE.CatmullRomCurve3(arcPts, false, 'centripetal');
    const inlay = new THREE.Mesh(
      new THREE.TubeGeometry(arcCurve, 128, 0.018, 8, false),
      new THREE.MeshStandardMaterial({
        color: 0x526579,
        roughness: 0.22,
        metalness: 0.86,
      })
    );
    inlay.castShadow = false;
    this.boardGroup.add(inlay);

    // Dashed radii OB and OD make the 135° central angle explicit.
    const radiusZ = FRONT_Z + 0.015;
    this.boardGroup.add(
      makeDashedLine(
        [
          new THREE.Vector3(0, 0, radiusZ),
          new THREE.Vector3(-R_M, 0, radiusZ),
        ],
        0x64748b,
        0.7,
        0.08,
        0.06
      )
    );
    this.boardGroup.add(
      makeDashedLine(
        [
          new THREE.Vector3(0, 0, radiusZ),
          new THREE.Vector3(D_X, D_Y, radiusZ),
        ],
        0x64748b,
        0.7,
        0.08,
        0.06
      )
    );

    const ringGeometry = new THREE.RingGeometry(0.125, 0.163, 48);
    const makeRing = (x: number, y: number, color: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(
        ringGeometry,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      mesh.position.set(x, y, FRONT_Z + 0.03);
      this.boardGroup.add(mesh);
      return mesh;
    };
    this.ringA = makeRing(-R_M, R_M, 0x64748b);
    this.ringB = makeRing(-R_M, 0, 0x0284c7);
    this.ringC = makeRing(0, -R_M, 0x0284c7);
    this.ringD = makeRing(D_X, D_Y, 0xf59e0b);

    this.boardGroup.position.set(0, Y_O, 0);
    this.stage.scene.add(this.boardGroup);
  }

  private buildBall(): void {
    const geometry = new THREE.SphereGeometry(BALL_RADIUS, 40, 28);
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xc2410c,
      roughness: 0.2,
      metalness: 0.52,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
    });
    this.ball = new THREE.Mesh(geometry, material);
    this.ball.castShadow = true;
    this.ball.receiveShadow = true;
    this.ball.position.set(-R_M, Y_O + R_M, BALL_Z);
    this.stage.scene.add(this.ball);
  }

  private buildTrajectory(): void {
    const points: THREE.Vector3[] = [];
    const colors: number[] = [];
    const c = new THREE.Color();

    for (let i = 0; i <= PATH_SAMPLES; i += 1) {
      const t = (T_TOTAL * i) / PATH_SAMPLES;
      const st = evaluateTroughLaunch(t);
      points.push(
        new THREE.Vector3(
          st.ballX,
          Y_O + st.ballY,
          BALL_Z - 0.025
        )
      );
      if (t < T_AB) c.setHex(0x94a3b8);
      else if (t <= T_D) c.setHex(0x0284c7);
      else c.setHex(0xf59e0b);
      colors.push(c.r, c.g, c.b);
    }

    const makeGeometry = (): THREE.BufferGeometry => {
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      geometry.setAttribute(
        'color',
        new THREE.Float32BufferAttribute(colors, 3)
      );
      return geometry;
    };

    this.ghostLine = new THREE.Line(
      makeGeometry(),
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.2,
      })
    );
    this.stage.scene.add(this.ghostLine);

    this.traveledLine = new THREE.Line(
      makeGeometry(),
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
      })
    );
    this.traveledLine.geometry.setDrawRange(0, 1);
    this.stage.scene.add(this.traveledLine);
  }

  private buildGuidesAndMarkers(): void {
    const dWorldX = BALL_X_D;
    const dWorldY = Y_O + BALL_Y_D;
    const apexWorldX = APEX_X;
    const apexWorldY = Y_O + APEX_Y;
    const guideZ = BALL_Z - 0.04;

    this.guideGroup.add(
      makeDashedLine(
        [
          new THREE.Vector3(dWorldX, dWorldY, guideZ),
          new THREE.Vector3(apexWorldX, dWorldY, guideZ),
        ],
        0x94a3b8,
        0.42,
        0.08,
        0.07
      )
    );
    this.guideGroup.add(
      makeDashedLine(
        [
          new THREE.Vector3(apexWorldX, dWorldY, guideZ),
          new THREE.Vector3(apexWorldX, apexWorldY, guideZ),
        ],
        0x94a3b8,
        0.42,
        0.08,
        0.07
      )
    );
    this.stage.scene.add(this.guideGroup);

    this.apexRing = new THREE.Mesh(
      new THREE.RingGeometry(0.125, 0.17, 48),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.apexRing.position.set(apexWorldX, apexWorldY, BALL_Z + 0.01);
    this.stage.scene.add(this.apexRing);
  }

  private buildVectors(): void {
    this.ballVelArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(),
      0.8,
      0x059669,
      0.18,
      0.11
    );
    this.boardVelArrow = new THREE.ArrowHelper(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(),
      0.8,
      0xe11d48,
      0.18,
      0.11
    );
    this.relVelArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 1, 0).normalize(),
      new THREE.Vector3(),
      0.92,
      0xf97316,
      0.2,
      0.12
    );
    this.stage.scene.add(this.ballVelArrow, this.boardVelArrow, this.relVelArrow);
  }

  private applyState(state: TroughLaunchState, dt = 0, notify = true): void {
    this.pulse += dt;
    this.boardGroup.position.x = state.boardX;
    this.ball.position.set(state.ballX, Y_O + state.ballY, BALL_Z);

    // Ball velocity vector (ground frame)
    const ballSpeedUnit = state.ballSpeedUnit;
    this.ballVelArrow.visible = this.showVectors && ballSpeedUnit > 0.025;
    if (this.ballVelArrow.visible) {
      this.ballVelArrow.position.set(
        state.ballX,
        Y_O + state.ballY,
        BALL_Z + 0.06
      );
      this.ballVelArrow.setDirection(
        new THREE.Vector3(state.vx, state.vy, 0).normalize()
      );
      this.ballVelArrow.setLength(
        Math.min(1.3, 0.28 + ballSpeedUnit * 0.48),
        0.18,
        0.11
      );
    }

    // Board recoil velocity vector (ground frame)
    this.boardVelArrow.visible = this.showVectors && state.boardSpeedUnit > 0.025;
    if (this.boardVelArrow.visible) {
      this.boardVelArrow.position.set(
        state.boardX + 0.3,
        Y_O - 1.02,
        FRONT_Z + 0.1
      );
      this.boardVelArrow.setDirection(
        new THREE.Vector3(Math.sign(state.boardVx), 0, 0)
      );
      this.boardVelArrow.setLength(
        Math.min(1.35, 0.28 + state.boardSpeedUnit * 0.42),
        0.18,
        0.11
      );
    }

    // Relative velocity at the D launch instant: tangent at 45°.
    const showRelative = state.t >= T_D - 0.05 && state.t <= T_D + 0.24;
    this.relVelArrow.visible = this.showVectors && showRelative;
    if (this.relVelArrow.visible) {
      this.relVelArrow.position.set(
        BALL_X_D,
        Y_O + BALL_Y_D,
        BALL_Z + 0.02
      );
    }

    const pulseScale = 1 + 0.055 * Math.sin(this.pulse * 9.5);
    this.setRingState(this.ringA, Math.abs(state.t) < 0.03, pulseScale);
    this.setRingState(
      this.ringB,
      Math.abs(state.t - T_AB) < 0.026,
      pulseScale
    );
    this.setRingState(
      this.ringC,
      Math.abs(state.t - T_C) < 0.026,
      pulseScale
    );
    this.setRingState(
      this.ringD,
      Math.abs(state.t - T_D) < 0.026,
      pulseScale
    );

    const apexMat = this.apexRing.material as THREE.MeshBasicMaterial;
    apexMat.opacity = state.atApex ? 0.95 : state.t >= T_D ? 0.55 : 0.24;
    this.apexRing.scale.setScalar(state.atApex ? pulseScale : 1);

    const drawCount = Math.max(
      1,
      Math.min(
        PATH_SAMPLES + 1,
        Math.floor((state.t / T_TOTAL) * PATH_SAMPLES) + 1
      )
    );
    this.traveledLine.geometry.setDrawRange(0, drawCount);

    this.ghostLine.visible = true;
    this.guideGroup.visible = true;

    if (notify) {
      this.callbacks.onStateChange(state);
    }
  }

  private setRingState(
    ring: THREE.Mesh,
    active: boolean,
    pulseScale: number
  ): void {
    const mat = ring.material as THREE.MeshBasicMaterial;
    mat.opacity = active ? 0.92 : 0;
    ring.scale.setScalar(active ? pulseScale : 1);
  }

  private updateLabels(): void {
    const cam = this.stage.camera;
    const st = evaluateTroughLaunch(this.currentTime);
    const bx = st.boardX;
    const hide: ProjectedPoint = { x: -999, y: -999, visible: false };
    const proj = (x: number, y: number, z = BALL_Z + 0.04): ProjectedPoint => {
      this.tmpV.set(x, y, z);
      return projectWorldToScreen(this.tmpV, cam, this.container);
    };

    const showRelative = st.t >= T_D - 0.05 && st.t <= T_D + 0.24;
    const showHeight = st.t >= T_D + 0.16;
    const showApex = st.t >= T_TOTAL - 0.03;

    this.callbacks.onLabels({
      aTag: proj(bx - R_M - 0.17, Y_O + R_M + 0.16),
      bTag: proj(bx - R_M - 0.18, Y_O + 0.08),
      cTag: proj(bx - 0.32, Y_O - R_M - 0.16),
      dTag: proj(bx + D_X + 0.19, Y_O + D_Y + 0.2),
      oTag: proj(bx + 0.11, Y_O + 0.15),
      angleTag: proj(bx - 0.27, Y_O - 0.36),
      ballSpeedTag:
        st.ballSpeedUnit > 0.025
          ? proj(st.ballX + 0.16, Y_O + st.ballY + 0.27)
          : hide,
      boardSpeedTag:
        st.boardSpeedUnit > 0.025
          ? proj(bx - 0.12, Y_O - 0.95, FRONT_Z + 0.12)
          : hide,
      relTag: showRelative
        ? proj(BALL_X_D + 0.99, Y_O + BALL_Y_D + 1.03, BALL_Z + 0.07)
        : hide,
      heightTag: showHeight
        ? proj(
            APEX_X + 0.37,
            Y_O + (BALL_Y_D + APEX_Y) / 2,
            BALL_Z + 0.05
          )
        : hide,
      apexTag: showApex
        ? proj(APEX_X + 0.15, Y_O + APEX_Y + 0.58, BALL_Z + 0.05)
        : hide,
    });
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
    if (playing && this.currentTime >= T_TOTAL - 0.02) {
      this.currentTime = 0;
      this.applyState(evaluateTroughLaunch(0), 0, true);
    }
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public seek(t: number): void {
    this.currentTime = Math.max(0, Math.min(T_TOTAL, t));
    this.applyState(evaluateTroughLaunch(this.currentTime), 0, true);
  }

  public setShowVectors(show: boolean): void {
    this.showVectors = show;
    this.applyState(evaluateTroughLaunch(this.currentTime), 0, true);
  }

  public setCameraPreset(preset: TroughLaunchCameraPresetId, instant = false): void {
    const found = TROUGH_LAUNCH_CAMERA_PRESETS.find((p) => p.id === preset);
    if (!found) return;
    if (instant) {
      this.stage.camera.position.set(...found.position);
      this.cameraRig.controls.target.set(...found.target);
      this.cameraRig.controls.update();
    } else {
      this.cameraRig.goToPreset(preset);
    }
  }

  private handleResize = (): void => {
    this.stage.resize();
    this.cameraRig.handleResize();
  };

  private animate = (ts: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min((ts - this.lastTs) / 1000, 0.05);
    this.lastTs = ts;

    if (this.playing) {
      this.currentTime = Math.min(T_TOTAL, this.currentTime + dt * this.speed);
      const state = evaluateTroughLaunch(this.currentTime);
      this.applyState(state, dt, true);
      if (this.currentTime >= T_TOTAL - 1e-4) {
        this.playing = false;
      }
    } else {
      this.pulse += dt;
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
