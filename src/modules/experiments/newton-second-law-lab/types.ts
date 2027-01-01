import { CameraPresetConfig } from '../../../core/types';

export type NewtonLabCameraPresetId = 'front' | 'oblique' | 'tape';

export type BalanceRegime = 'balanced' | 'under' | 'over';

export type ExamPresetId = 'standard' | 'under' | 'over' | 'heavy';

export interface NewtonLabConfig {
  /** Cart + top weights mass M (kg) */
  cartMassKg: number;
  /** Hanging slotted weights + pan mass m (kg) */
  hangerMassKg: number;
  /** Kinetic friction coefficient μ between cart/tape and wooden board */
  mu: number;
  /** Board inclination angle θ (deg), 0 to 16 */
  tiltDeg: number;
  /** Gravitational acceleration g (m/s²) */
  gravity: 9.8 | 10;
  /** Toggle 3D force and acceleration vectors */
  showVectors: boolean;
}

export interface TapeDotPoint {
  index: number;
  timeS: number;
  posM: number;
  /** Segment length x_k = s_k - s_{k-1} (m), 0 for index 0 */
  segM: number;
  stamped: boolean;
}

export interface NewtonLabTelemetry {
  /** Current simulation time t (s) */
  time: number;
  /** Total valid simulation duration before cart reaches end of track (s) */
  duration: number;
  /** Exact true acceleration a (m/s²) */
  accel: number;
  /** Ideal acceleration assuming T = mg and balanced friction: a = mg / M (m/s²) */
  idealAccel: number;
  /** Exact string tension T (N) */
  tensionN: number;
  /** Apparent pulling force F = mg (N) */
  mgN: number;
  /** Friction force along board f (N) */
  frictionN: number;
  /** Gravity component of cart along board Mg sinθ (N) */
  cartSlopeN: number;
  /** Relative error (mg - T) / mg as percentage (0-100) */
  tensionErrorPct: number;
  /** Exact friction compensation angle arctan(μ) in degrees */
  balanceDeg: number;
  /** Balance regime classification */
  balanceRegime: BalanceRegime;
  /** Human-readable balance label */
  balanceLabel: string;
  /** True when m / M >= 0.25 (violates m ≪ M) */
  heavyHanger: boolean;
  /** Cart displacement along board x(t) (m) */
  dispM: number;
  /** Cart speed v(t) (m/s) */
  velMs: number;
  /** Counting points 0..5 with T = 0.10 s (50 Hz, 5 intervals) */
  countingDots: TapeDotPoint[];
  /** Constant adjacent segment difference Δx = aT² (cm) */
  deltaXCm: number;
  /** Acceleration computed from 逐差法 ((x₃+x₄)-(x₁+x₂)) / (4T²) */
  tapeAccel: number;
  /** True when cart has reached the end stop */
  finished: boolean;
}

export interface ExamPresetItem {
  id: ExamPresetId;
  label: string;
  shortDesc: string;
  patch: Partial<NewtonLabConfig>;
}

export const TRACK_TRAVEL_M = 0.80;
export const TICKER_FREQ_HZ = 50;
export const COUNTING_INTERVAL_S = 0.10; // 5 intervals at 50 Hz

export const CART_MASS_MIN = 0.20;
export const CART_MASS_MAX = 1.00;
export const HANGER_MASS_MIN = 0.01;
export const HANGER_MASS_MAX = 0.50;
export const MU_MIN = 0.05;
export const MU_MAX = 0.30;
export const TILT_MIN_DEG = 0;
export const TILT_MAX_DEG = 16;

export function getExactBalanceDeg(mu: number): number {
  return Number(((Math.atan(mu) * 180) / Math.PI).toFixed(2));
}

export const INITIAL_NEWTON_LAB_CONFIG: NewtonLabConfig = {
  cartMassKg: 0.50,
  hangerMassKg: 0.05,
  mu: 0.15,
  tiltDeg: getExactBalanceDeg(0.15), // 8.53°
  gravity: 9.8,
  showVectors: true,
};

export const EXAM_PRESETS: ExamPresetItem[] = [
  {
    id: 'standard',
    label: '标准平衡',
    shortDesc: 'm ≪ M 且过原点直线',
    patch: {
      cartMassKg: 0.50,
      hangerMassKg: 0.05,
      mu: 0.15,
      tiltDeg: getExactBalanceDeg(0.15),
    },
  },
  {
    id: 'under',
    label: '未平衡阻力',
    shortDesc: 'θ = 0° 出现横轴截距',
    patch: {
      cartMassKg: 0.50,
      hangerMassKg: 0.12,
      mu: 0.15,
      tiltDeg: 0,
    },
  },
  {
    id: 'over',
    label: '平衡过度',
    shortDesc: '倾角过大 出现纵轴截距',
    patch: {
      cartMassKg: 0.50,
      hangerMassKg: 0.05,
      mu: 0.15,
      tiltDeg: 13.5,
    },
  },
  {
    id: 'heavy',
    label: '槽码过重',
    shortDesc: 'm 接近 M 末端向下弯曲',
    patch: {
      cartMassKg: 0.30,
      hangerMassKg: 0.28,
      mu: 0.15,
      tiltDeg: getExactBalanceDeg(0.15),
    },
  },
];

export const NEWTON_LAB_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [-0.2, 3.25, 13.8],
    target: [-0.2, 2.55, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [5.4, 5.2, 11.4],
    target: [-0.15, 2.6, 0],
  },
  {
    id: 'tape',
    label: '纸带特写',
    position: [-1.4, 6.2, 4.6],
    target: [-1.4, 4.1, 0],
  },
];
