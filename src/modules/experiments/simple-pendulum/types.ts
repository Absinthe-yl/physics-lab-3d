import { CameraPresetConfig } from '../../../core/types';

export type SimplePendulumCameraPresetId = 'front' | 'protractor' | 'angle';

export const MIN_STRING_LENGTH_M = 0.3;
export const MAX_STRING_LENGTH_M = 1.0;
export const BOB_RADIUS_M = 0.02; // R = 2.0 cm
export const MIN_RELEASE_ANGLE_DEG = 2;
export const MAX_RELEASE_ANGLE_DEG = 15;
export const RULER_MAX_LENGTH_M = 1.2;

export interface SimplePendulumConfig {
  /** Pendulum wire length l (m), from suspension point O to top of bob */
  stringLengthM: number;
  /** Bob radius R (m), fixed at 0.020 m (2.0 cm) */
  bobRadiusM: number;
  /** Bob mass m (kg) */
  bobMassKg: number;
  /** True gravitational acceleration g (m/s^2) */
  gravity: number;
  /** Release angle theta_0 (degrees, 2..15) */
  releaseAngleDeg: number;
  /** Toggle 3D sculpted force vectors (mg, T, F回) */
  showForces: boolean;
  /** Exam error-analysis toggle: omit bob radius R on horizontal axis (plot T^2 vs l) */
  omitRadiusError: boolean;
}

export interface PendulumDataPoint {
  id: number;
  stringLengthM: number;
  effectiveLengthM: number;
  periodS: number;
  periodSqS2: number;
  measuredG: number;
  cycleCount: number;
}

export interface SimplePendulumTelemetry {
  /** Current swing angle theta (rad), positive to the right */
  thetaRad: number;
  /** Current swing angle theta (deg) */
  thetaDeg: number;
  /** Current angular velocity omega (rad/s) */
  omegaRadS: number;
  /** Effective pendulum length L = l + R (m) */
  effectiveLengthM: number;
  /** Whether pendulum is currently swinging */
  isSwinging: boolean;
  /** Whether user is currently grabbing/dragging the bob in 3D */
  isDragging: boolean;
  /** Whether photogate stopwatch is actively timing full cycles */
  isMeasuring: boolean;
  /** Number of completed full oscillations N since timing began */
  cycleCount: number;
  /** Total elapsed time across N completed cycles (s) */
  completedElapsedS: number;
  /** Live stopwatch time since first lowest-point crossing (s) */
  liveStopwatchS: number;
  /** Measured period T = t / N (s), null before first full cycle completes */
  measuredPeriodS: number | null;
  /** Theoretical small-angle period T_0 = 2π√(L / g) (s) */
  theoreticalPeriodS: number;
  /** Measured g = 4π²L / T² using effective length L (m/s²) */
  measuredG: number | null;
  /** Gravity magnitude mg (N) */
  mgN: number;
  /** String tension magnitude T = mg cosθ + mLω² (N) */
  tensionN: number;
  /** Tangential restoring force magnitude F回 = mg |sinθ| (N) */
  restoringN: number;
  /** Photogate optical flash intensity (0..1) */
  photogateFlash: number;
}

export const INITIAL_SIMPLE_PENDULUM_CONFIG: SimplePendulumConfig = {
  stringLengthM: 0.7,
  bobRadiusM: BOB_RADIUS_M,
  bobMassKg: 0.05,
  gravity: 9.8,
  releaseAngleDeg: 10,
  showForces: true,
  omitRadiusError: false,
};

export const SIMPLE_PENDULUM_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 2.48, 9.8],
    target: [-0.28, 2.38, 0],
  },
  {
    id: 'protractor',
    label: '悬点量角',
    position: [0.05, 4.18, 4.25],
    target: [0, 3.92, 0],
  },
  {
    id: 'angle',
    label: '斜视',
    position: [5.4, 3.65, 8.2],
    target: [-0.2, 2.35, 0],
  },
];
