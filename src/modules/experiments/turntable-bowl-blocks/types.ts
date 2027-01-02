import { CameraPresetConfig } from '../../../core/types';

export type TurntableCameraPresetId = 'overview' | 'corotate' | 'top';

export const GRAVITY_G = 10;
export const DEFAULT_MASS_KG = 0.5;
export const DEFAULT_BOWL_RADIUS_M = 0.4;

export const OMEGA_MIN = 0;
export const OMEGA_MAX = 5.5;
export const ECCENTRIC_RATIO_MIN = 1.8;
export const ECCENTRIC_RATIO_MAX = 3.5;
export const THETA_MIN_DEG = 40;
export const THETA_MAX_DEG = 100;
export const MU_MIN = 0.3;
export const MU_MAX = 1.8;

export interface TurntableBowlConfig {
  /** Angular speed of turntable around OO' (rad/s) */
  omega: number;
  /** Eccentric distance ratio d / R */
  eccentricRatio: number;
  /** Central angle θ between O₁甲 and O₁乙 (degrees) */
  thetaDeg: number;
  /** Static friction coefficient μ between blocks and bowl wall */
  mu: number;
  /** Hemispherical bowl radius R (m) */
  bowlRadiusM: number;
  /** Mass of each block m (kg) */
  massKg: number;
  /** Whether to render 3D force vector arrows */
  showVectors: boolean;
}

export type FrictionDirectionTag =
  | '沿壁向上内'
  | '为零'
  | '沿壁向下内'
  | '沿壁向上外';

export interface BlockForceState {
  /** Radius of circular motion around OO' (m) */
  radiusM: number;
  /** Normal force N from bowl wall toward O₁ (N) */
  normalN: number;
  /** Signed static friction along local tangent (N). For 甲: + up-inward. For 乙: + down-inward, - up-outward. */
  frictionSignedN: number;
  /** Magnitude |f| (N) */
  frictionMagN: number;
  /** Ratio f / mg (signed) */
  frictionOverMg: number;
  /** Maximum available static friction μN (N) */
  maxStaticFrictionN: number;
  /** Required centripetal force mω²r (N) */
  centripetalN: number;
  /** Human-readable direction label */
  directionLabel: FrictionDirectionTag;
  /** Whether the block loses static equilibrium (slips or lifts off) */
  slipping: boolean;
  /** Whether normal force drops to <= 0 (lift-off) */
  liftedOff: boolean;
}

export interface TurntableBowlTelemetry {
  omega: number;
  /** Exact zero-friction critical angular speed ω₀ for outer block 乙 (rad/s) */
  omegaZeroYi: number;
  /** Distance d from OO' to O₁ (m) */
  eccentricDistanceM: number;
  /** Half angle α = θ / 2 (degrees) */
  alphaDeg: number;
  /** Whether ω is within tolerance of ω₀ */
  atCriticalZeroYi: boolean;
  /** Inner block 甲 telemetry */
  blockJia: BlockForceState;
  /** Outer block 乙 telemetry */
  blockYi: BlockForceState;
  /** Critical slip angular speed for 甲 (rad/s, null if already slips at ω = 0) */
  omegaSlipJia: number | null;
  /** Critical high-speed outward slip angular speed for 乙 (rad/s, null if self-locked) */
  omegaSlipYiHigh: number | null;
  /** Lift-off angular speed for 甲 where N甲 = 0 (rad/s) */
  omegaLiftJia: number;
}

export interface FrictionCurveSample {
  omega: number;
  fJiaOverMg: number;
  fYiOverMg: number;
}

export function computeInitialOmegaZero(): number {
  const R = DEFAULT_BOWL_RADIUS_M;
  const d = 2.5 * R;
  const alpha = (30 * Math.PI) / 180;
  const rYi = d + R * Math.sin(alpha);
  return Math.sqrt((GRAVITY_G * Math.tan(alpha)) / rYi);
}

export const INITIAL_TURNTABLE_CONFIG: TurntableBowlConfig = {
  omega: 1.8,
  eccentricRatio: 2.5,
  thetaDeg: 60,
  mu: 1.35,
  bowlRadiusM: DEFAULT_BOWL_RADIUS_M,
  massKg: DEFAULT_MASS_KG,
  showVectors: true,
};

export const TURNTABLE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'corotate',
    label: '随转正视碗面',
    position: [2.0, 1.55, 5.2],
    target: [2.0, 1.12, 0],
    minHorizontalHalfSpan: 2.6,
  },
  {
    id: 'overview',
    label: '三维全景',
    position: [0.6, 5.8, 11.4],
    target: [0.55, 0.55, 0],
    minHorizontalHalfSpan: 4.5,
  },
  {
    id: 'top',
    label: '俯视轨迹',
    position: [0.0, 10.8, 0.01],
    target: [0.0, 0.45, 0],
    minHorizontalHalfSpan: 4.2,
  },
];
