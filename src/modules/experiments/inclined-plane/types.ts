import { CameraPresetConfig } from '../../../core/types';

export type InclineMode = 'fixed' | 'accelerating';

export type InclineRegime =
  | 'static'          // 静止 (tanθ < μ)
  | 'critical-rest'   // 临界平衡 (tanθ ≈ μ 或 光滑斜面 a斜 = -g tanθ 相对静止)
  | 'sliding-down'    // 加速下滑
  | 'sliding-up'      // 相对上滑 (向左大加速度推动)
  | 'critical-detach' // 临界脱离 (N = 0, a斜 ≈ g cotθ)
  | 'detached';       // 脱离斜面 (N = 0, 自由下落相对分离)

export interface InclinedPlaneConfig {
  mode: InclineMode;
  /** Incline angle in degrees (5° to 60°) */
  thetaDeg: number;
  /** Coefficient of friction (0.0 to 1.0) */
  mu: number;
  /** Block mass in kg (0.5 to 5.0) */
  massKg: number;
  /**
   * Horizontal acceleration of the wedge in 'accelerating' mode (m/s²).
   * Positive (+): rightward (pulls away from left-facing slope, reduces N, detaches at a >= g cotθ).
   * Negative (-): leftward (pushes into left-facing slope, increases N, relative rest on smooth slope at a = -g tanθ).
   */
  aWedge: number;
  /** Starting position of the block along the incline from bottom hinge (m) */
  startPosM: number;
  /** Toggle 3D force decomposition vectors */
  showForces: boolean;
}

export interface InclineInstantState {
  t: number;
  /** Position along the rail from bottom hinge (m), clamped to rail bounds when in contact */
  posAlongM: number;
  /** Normal separation distance off the incline surface (m, > 0 when detached) */
  normalSepM: number;
  /** Signed velocity along the incline (m/s, positive = upward, negative = downward) */
  velAlong: number;
  /** Speed magnitude in wedge frame (m/s) */
  speedRel: number;
  /** Signed acceleration along the incline in wedge frame (m/s², negative = downward) */
  accelAlong: number;
  /** Normal acceleration relative to incline (m/s², > 0 when detaching) */
  accelNormalRel: number;
  /** Gravitational force mg (N) */
  weightN: number;
  /** Gravity parallel component mg sinθ (N) */
  gxN: number;
  /** Gravity perpendicular component mg cosθ (N) */
  gyN: number;
  /** Normal force N (N, >= 0) */
  normalN: number;
  /** Signed friction force along the rail (N, positive = upward, negative = downward) */
  frictionSignedN: number;
  /** Magnitude of friction force (N) */
  frictionMagN: number;
  /** Max static friction fmax = μ N (N) */
  fMaxN: number;
  /** Critical friction angle θ临 = arctan(μ) in degrees */
  thetaCritDeg: number;
  /** tan(θ) */
  tanTheta: number;
  /** Critical rightward detachment acceleration a临 = g cotθ (m/s²) */
  aDetachCrit: number;
  /** Critical leftward relative-rest acceleration on smooth incline a静 = g tanθ (m/s²) */
  aRestCrit: number;
  /** Whether the block has detached (N = 0) */
  isDetached: boolean;
  /** Whether the block has hit a rail stopper or floor */
  hitStop: boolean;
  /** Current physical regime */
  regime: InclineRegime;
  /** Visual horizontal offset of the wedge on the linear track (world units) */
  wedgeVisualOffsetX: number;
}

export const GRAVITY = 10.0; // m/s² (standard Chinese high-school physics)
export const RAIL_LENGTH_M = 5.0; // Active rail span in meters (500 cm)
export const BLOCK_MIN_POS_M = 0.55;
export const BLOCK_MAX_POS_M = 4.45;
export const SIMULATION_DURATION_S = 3.0;

export const INITIAL_INCLINED_PLANE_CONFIG: InclinedPlaneConfig = {
  mode: 'fixed',
  thetaDeg: 30,
  mu: 0.35,
  massKg: 2.0,
  aWedge: 8.0,
  startPosM: 3.8,
  showForces: true,
};

export type InclinedPlaneCameraPresetId = 'front' | 'iso' | 'top';

export const INCLINED_PLANE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.2, 2.35, 11.4],
    target: [0.1, 1.85, 0],
  },
  {
    id: 'iso',
    label: '等轴',
    position: [6.8, 5.2, 9.4],
    target: [0.0, 1.7, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0.1, 10.6, 3.2],
    target: [0.1, 1.3, 0],
  },
];
