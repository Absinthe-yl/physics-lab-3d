import { CameraPresetConfig } from '../../../core/types';

export type BlockPlankCameraPresetId = 'front' | 'oblique' | 'top';

export type MotionRegime = 'static' | 'together' | 'slipping';

export interface BlockPlankConfig {
  /** Upper block A mass m (kg) */
  blockMassKg: number;
  /** Lower plank B mass M (kg) */
  plankMassKg: number;
  /** Plank B length L (m) */
  plankLengthM: number;
  /** Friction coefficient between A and B (μ₁) */
  mu1: number;
  /** Friction coefficient between B and ground (μ₂) */
  mu2: number;
  /** Horizontal pulling force F applied to lower plank B (N) */
  forceN: number;
  /** Gravitational acceleration g (m/s²) */
  gravity: 10 | 9.8;
  /** Toggle 3D force vectors (F, f_AB, f_BA, f_ground) */
  showForces: boolean;
}

export interface BlockPlankTelemetry {
  regime: MotionRegime;
  regimeLabel: string;
  /** Threshold force to initiate motion F₁ = μ₂(M + m)g (N) */
  f1N: number;
  /** Critical force where relative slipping begins F₂ = (μ₁ + μ₂)(M + m)g (N) */
  f2N: number;
  /** Maximum acceleration of A: a_Amax = μ₁g (m/s²) */
  aAMax: number;
  /** Acceleration of block A (m/s²) */
  aA: number;
  /** Acceleration of plank B (m/s²) */
  aB: number;
  /** Friction force on A from B (N, rightward) */
  fAB: number;
  /** Ground friction force on B (N, leftward) */
  fGround: number;
  /** Current simulation time (s) */
  time: number;
  /** Total valid simulation duration before A slips off or B reaches track end (s) */
  duration: number;
  /** Displacement of block A from initial position (m) */
  xADisp: number;
  /** Displacement of plank B from initial position (m) */
  xBDisp: number;
  /** Velocity of block A (m/s) */
  vA: number;
  /** Velocity of plank B (m/s) */
  vB: number;
  /** Relative displacement x_rel = x_B - x_A (m) */
  xRel: number;
  /** Maximum available relative sliding distance before A reaches B's rear edge (m) */
  lAvail: number;
  /** Frictional heat generated Q = μ₁ m g x_rel (J) */
  heatQ: number;
  /** True when block A has reached the rear edge of plank B */
  slippedOff: boolean;
}

export const TRACK_LENGTH_M = 6.0;
export const BLOCK_LENGTH_M = 0.44;
export const PLANK_START_LEFT_M = 0.25;
export const FORCE_MIN_N = 0;
export const FORCE_MAX_N = 10;

export const INITIAL_BLOCK_PLANK_CONFIG: BlockPlankConfig = {
  blockMassKg: 1.5,
  plankMassKg: 0.5,
  plankLengthM: 2.4,
  mu1: 0.2,
  mu2: 0.0,
  forceN: 6.0,
  gravity: 10,
  showForces: true,
};

export const BLOCK_PLANK_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 2.65, 13.0],
    target: [0, 0.55, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [5.2, 3.85, 10.8],
    target: [0.2, 0.58, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0, 11.4, 2.8],
    target: [0, 0.45, 0],
  },
];
