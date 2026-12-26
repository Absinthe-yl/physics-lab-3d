import { CameraPresetConfig } from '../../../core/types';

export type InclinedConveyorCameraPresetId = 'front' | 'block' | 'angle';

export interface InclinedConveyorConfig {
  /** Conveyor incline angle θ in degrees (15°–38°, default 30°) */
  angleDeg: number;
  /** Upward conveyor belt speed v_belt in m/s (1.0–4.0, default 2.0) */
  beltSpeed: number;
  /** Block initial velocity along incline v₀ in m/s (-1.0–+1.0, default -1.0) */
  initialVelocity: number;
  /** Kinetic/static friction coefficient μ (0.30–1.00, default √3 / 2.5 ≈ 0.693) */
  mu: number;
  /** Block mass m in kg (0.5–3.0, default 1.0) */
  massKg: number;
  /** Gravitational acceleration g in m/s² */
  gravity: 10 | 9.8;
  /** Show 3D force vectors (mg, N, f) */
  showForces: boolean;
}

export type ConveyorMotionPhase =
  | 'decel_down'
  | 'accel_up'
  | 'synced'
  | 'sliding_down'
  | 'uniform_slip';

export interface ConveyorSummary {
  /** Incline angle in radians */
  thetaRad: number;
  /** Kinetic friction magnitude f_k = μ m g cosθ (N) */
  kineticFrictionN: number;
  /** Gravity component along incline m g sinθ (N) */
  gravityAlongN: number;
  /** Normal force N = m g cosθ (N) */
  normalForceN: number;
  /** Net acceleration while slipping a = g(μ cosθ - sinθ) (m/s²) */
  slipAccel: number;
  /** Whether μ > tanθ (upward net acceleration while slipping) */
  canAccelerateUp: boolean;
  /** Time when velocity passes 0 if v₀ < 0 and a > 0 (null otherwise) */
  tTurn: number | null;
  /** Time when block reaches v_belt (null if never syncs before exit) */
  tSync: number | null;
  /** Total simulation duration (s) */
  totalDuration: number;
  /** Final relative scratch length at totalDuration (m) */
  maxScratchM: number;
  /** Initial block coordinate along belt from lower roller (m) */
  s0: number;
}

export interface ConveyorSimulationState {
  /** Current simulation time t (s) */
  t: number;
  /** Block position coordinate s along belt from lower roller (m) */
  s: number;
  /** Block displacement Δx = s(t) - s₀ along incline (m) */
  blockDispM: number;
  /** Belt travel distance x_belt = v_belt * t (m) */
  beltTravelM: number;
  /** Relative slip distance (total chalk scratch length) x_rel (m) */
  scratchLenM: number;
  /** Scratch tail coordinate on belt (m, closer to lower roller) */
  scratchStartM: number;
  /** Scratch head coordinate on belt (m, closer to upper roller) */
  scratchEndM: number;
  /** Block velocity v(t) along incline (m/s, positive = upward) */
  velocity: number;
  /** Current acceleration a(t) along incline (m/s²) */
  acceleration: number;
  /** Current friction force along incline (N, positive = upward) */
  frictionN: number;
  /** Normal force N = m g cosθ (N) */
  normalForceN: number;
  /** Weight mg (N) */
  weightN: number;
  /** Whether block is currently slipping relative to belt */
  isSlipping: boolean;
  /** Motion phase identifier */
  phase: ConveyorMotionPhase;
  /** Thermal heat generated Q = f_k * x_rel (J) */
  heatJ: number;
  /** Gravitational potential energy change ΔE_p = m g Δx sinθ (J) */
  deltaEpJ: number;
  /** Kinetic energy change ΔE_k = 0.5 m (v² - v₀²) (J) */
  deltaEkJ: number;
  /** Extra work done by conveyor motor W_motor = Q + ΔE_p + ΔE_k (J) */
  motorWorkJ: number;
}

export const CONVEYOR_BELT_LENGTH_M = 9.0;
export const CONVEYOR_START_S_M = 2.2;
export const CONVEYOR_MIN_S_M = 0.42;
export const CONVEYOR_MAX_S_M = 8.55;

export const DEFAULT_MU = Math.sqrt(3) / 2.5; // ≈ 0.69282 -> exact a = 1.0 m/s² at θ = 30°, g = 10

export const INITIAL_INCLINED_CONVEYOR_CONFIG: InclinedConveyorConfig = {
  angleDeg: 30,
  beltSpeed: 2.0,
  initialVelocity: -1.0,
  mu: DEFAULT_MU,
  massKg: 1.0,
  gravity: 10,
  showForces: true,
};

export const INCLINED_CONVEYOR_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.1, 3.65, 13.6],
    target: [0.0, 3.15, 0.0],
  },
  {
    id: 'block',
    label: '物块特写',
    position: [-1.1, 3.55, 6.4],
    target: [-0.4, 2.95, 0.0],
  },
  {
    id: 'angle',
    label: '三维斜视',
    position: [6.8, 5.4, 11.4],
    target: [0.0, 3.1, 0.0],
  },
];
