import { CameraPresetConfig } from '../../../core/types';

export type DynamicEqMode = 'triangle' | 'circle';

export type DynamicEqCameraPresetId = 'front' | 'closeup' | 'angle';

export interface DynamicEqConfig {
  /** 'triangle' (相似三角形：光滑半球+定滑轮) or 'circle' (动态圆/拉密定理：定夹角双绳旋转) */
  mode: DynamicEqMode;
  /** Polar angle θ (deg) from vertical +Y on the hemisphere (12° .. 72°) */
  thetaDeg: number;
  /** Hemisphere effective track radius R (m) */
  radiusM: number;
  /** Pulley height H = OC above sphere center C (m), strictly > R */
  pulleyHeightM: number;
  /** Rotation angle φ (deg) in dynamic-circle mode (0° .. 75°, clamped < alpha - 8°) */
  phiDeg: number;
  /** Fixed included angle α (deg) between cords OM and ON (75° .. 150°) */
  alphaDeg: number;
  /** Ball mass m (kg) */
  massKg: number;
  /** Gravity acceleration g (m/s^2) */
  gravity: 9.8 | 10;
  /** Toggle 3D force arrows & auxiliary geometry */
  showForces: boolean;
}

export interface TriangleSolution {
  /** Polar angle θ (deg) */
  thetaDeg: number;
  /** Hemisphere radius R (m) */
  R: number;
  /** Pulley height OC = H (m) */
  H: number;
  /** Cord length OB = L (m) */
  L: number;
  /** Weight G = mg (N) */
  weightN: number;
  /** Support normal force N = mg * (R / H) (N) — strictly constant! */
  supportN: number;
  /** Cord tension T = mg * (L / H) (N) — linearly proportional to L */
  tensionT: number;
  /** Ball center position relative to sphere center C (m) */
  ballX: number;
  ballY: number;
  /** Unit direction of support force N (radially outward along CB) */
  normalDir: [number, number];
  /** Unit direction of tension T (along BO toward pulley O) */
  tensionDir: [number, number];
}

export interface CircleSolution {
  /** Rotation angle φ (deg) */
  phiDeg: number;
  /** Fixed included angle α (deg) between F1 and F2 */
  alphaDeg: number;
  /** Angle β = α - φ (deg) between cord F1 and vertical +Y */
  betaDeg: number;
  /** Weight G = mg (N) */
  weightN: number;
  /** Left cord tension F1 = mg * sin(φ) / sin(α) (N) — increases monotonically */
  f1N: number;
  /** Right cord tension F2 = mg * sin(α - φ) / sin(α) (N) — peaks when α - φ = 90° */
  f2N: number;
  /** Auxiliary circumcircle diameter D = mg / sin(α) (N) */
  diameterN: number;
  /** True when F2 is within 2.5° of the circumcircle diameter peak (α - φ ≈ 90°) */
  isNearPeak: boolean;
  /** Unit direction of F1 (left cord OM, at angle α - φ left of +Y) */
  f1Dir: [number, number];
  /** Unit direction of F2 (right cord ON, at angle φ right of +Y) */
  f2Dir: [number, number];
}

export interface DynamicEqTelemetry {
  mode: DynamicEqMode;
  weightN: number;
  triangle: TriangleSolution;
  circle: CircleSolution;
}

export const TRIANGLE_MIN_THETA = 12;
export const TRIANGLE_MAX_THETA = 72;
export const CIRCLE_MIN_PHI = 0;
export const CIRCLE_MAX_PHI = 75;
export const CIRCLE_MIN_ALPHA = 75;
export const CIRCLE_MAX_ALPHA = 150;

export const INITIAL_DYNAMIC_EQ_CONFIG: DynamicEqConfig = {
  mode: 'triangle',
  thetaDeg: 50,
  radiusM: 1.2,
  pulleyHeightM: 2.0,
  phiDeg: 24,
  alphaDeg: 120,
  massKg: 2.0,
  gravity: 10,
  showForces: true,
};

export const DYNAMIC_EQ_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 3.85, 15.6],
    target: [0, 2.85, 0],
  },
  {
    id: 'closeup',
    label: '受力特写',
    position: [1.1, 3.6, 6.9],
    target: [0.55, 3.25, 0],
  },
  {
    id: 'angle',
    label: '斜视',
    position: [6.4, 5.2, 12.2],
    target: [0, 3.2, 0],
  },
];
