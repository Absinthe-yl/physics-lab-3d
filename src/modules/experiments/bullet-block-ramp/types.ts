import { CameraPresetConfig } from '../../../core/types';

export type ExperimentMode = 'bullet' | 'ramp';

export type BulletRampCameraPresetId = 'front' | 'perspective' | 'closeup' | 'top';

export interface BulletBlockRampConfig {
  mode: ExperimentMode;
  /** Bullet or slider mass m (kg) */
  bulletMassKg: number;
  /** Wooden block or curved ramp mass M (kg) */
  blockMassKg: number;
  /** Initial velocity v0 in bullet mode (m/s) */
  bulletV0: number;
  /** Wooden block length d (m) */
  blockLengthM: number;
  /** Constant friction force f (N) */
  frictionN: number;
  /** Initial velocity v0 in ramp mode (m/s) */
  rampV0: number;
  /** Quarter-circle ramp radius R (m) */
  rampRadiusM: number;
  /** Gravitational acceleration g (m/s^2) */
  gravity: 10 | 9.8;
  /** Toggle 3D velocity vector arrows */
  showVectors: boolean;
}

export interface VelocityCurveSample {
  t: number;
  v1x: number;
  v2: number;
}

export type MotionPhase = 'approach' | 'interact' | 'flight' | 'post';

export type MotionOutcome = 'embed' | 'pierce' | 'climb' | 'overtop';

export interface BulletBlockRampTelemetry {
  mode: ExperimentMode;
  time: number;
  duration: number;
  phase: MotionPhase;
  phaseLabel: string;
  outcome: MotionOutcome;

  /** Bullet / slider velocity components (m/s) */
  v1: number;
  v1x: number;
  v1y: number;
  /** Wooden block / curved ramp horizontal velocity (m/s) */
  v2: number;
  /** Common horizontal velocity v_共 = m v0 / (m + M) */
  vCommon: number;

  /** Physical positions along track (m) */
  x1: number;
  y1: number;
  x2: number;
  /** Relative penetration depth (bullet) or horizontal displacement on ramp */
  xRel: number;
  /** Required penetration depth for common speed (bullet mode) */
  xNeed: number;
  /** Arc angle phi on quarter-circle ramp (rad) */
  phiRad: number;
  /** Current slider height (m) */
  heightM: number;
  /** Theoretical max height h_max = M v0^2 / (2 g (m + M)) */
  hMaxM: number;

  /** Horizontal momentum (kg m/s) */
  p1: number;
  p2: number;
  pTotal: number;
  p0: number;

  /** Energies (J) */
  ek1: number;
  ek2: number;
  qHeat: number;
  ep: number;
  eTotal: number;

  /** Key timestamps (s) */
  tHit: number;
  tKey: number;
  tEnd: number;

  /** Final post-interaction horizontal velocities */
  v1Out: number;
  v2Out: number;

  /** Precomputed curve samples for live v-t graph */
  curveSamples: VelocityCurveSample[];
}

export const INITIAL_BULLET_RAMP_CONFIG: BulletBlockRampConfig = {
  mode: 'bullet',
  bulletMassKg: 0.2,
  blockMassKg: 0.8,
  bulletV0: 10,
  blockLengthM: 0.6,
  frictionN: 16,
  rampV0: 4.0,
  rampRadiusM: 0.8,
  gravity: 10,
  showVectors: true,
};

export const BULLET_RAMP_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [-0.2, 2.0, 7.6],
    target: [-0.2, 1.05, 0],
    minHorizontalHalfSpan: 3.6,
  },
  {
    id: 'perspective',
    label: '斜视',
    position: [5.4, 3.8, 7.8],
    target: [0.0, 1.0, 0],
    minHorizontalHalfSpan: 3.8,
  },
  {
    id: 'closeup',
    label: '近景',
    position: [-0.8, 1.85, 5.0],
    target: [-0.4, 1.05, 0],
    minHorizontalHalfSpan: 2.2,
  },
  {
    id: 'top',
    label: '俯视',
    position: [0, 10.2, 2.2],
    target: [0, 0.7, 0],
    minHorizontalHalfSpan: 4.0,
  },
];
