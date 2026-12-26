import { CameraPresetConfig } from '../../../core/types';

export type BrickClampingCameraPresetId = 'front' | 'center' | 'angle';

export type BrickCount = 6 | 7 | 8;

export type ClampingSlipRegime = 'held' | 'inner-slip' | 'all-slip';

export interface BrickClampingConfig {
  /** Number of identical bricks (6, 7, or 8) */
  brickCount: BrickCount;
  /** Horizontal symmetric clamping force F (N) */
  clampForceN: number;
  /** Mass of a single brick m (kg) */
  massKg: number;
  /** Gravity acceleration g (m/s^2) */
  gravity: 9.8 | 10;
  /** Friction coefficient between wooden boards and outer bricks */
  muBoard: number;
  /** Friction coefficient between adjacent bricks */
  muBrick: number;
  /** Currently inspected brick index (1..brickCount), or null */
  selectedBrick: number | null;
  /** Show 3D force arrows & labels */
  showForces: boolean;
}

export interface SeamFrictionInfo {
  /** Seam index: 0 = left board-brick1, k = brick k to k+1, N = brick N-right board */
  index: number;
  /** Compact high-school label, e.g. f₀₁, f₁₂, ..., f₈板 */
  label: string;
  /** Static equilibrium friction required when held stationary (N) */
  equilibriumN: number;
  /** Ratio equilibriumN / (mg) */
  equilibriumMgRatio: number;
  /** Actual current friction magnitude in current regime (N) */
  actualN: number;
  /** Maximum static friction capacity at this seam (N) */
  maxStaticN: number;
  /** Whether this seam is at the exact center (even N: 1 seam; odd N: 2 symmetric seams around center brick) */
  isCenter: boolean;
  /** Whether this seam is an outer board-brick contact */
  isBoardContact: boolean;
  /** Whether this seam is currently slipping */
  isSlipping: boolean;
}

export interface BrickForceBreakdown {
  /** 1-based brick index */
  brickIndex: number;
  /** Downward weight mg (N) */
  weightN: number;
  /** Signed vertical friction on left face (+ upward, - downward) (N) */
  leftFrictionN: number;
  /** Signed vertical friction on right face (+ upward, - downward) (N) */
  rightFrictionN: number;
  /** Horizontal normal force on each face (= F) (N) */
  normalForceN: number;
  /** Downward acceleration of this brick (m/s^2) */
  accelDown: number;
  /** Whether this brick is currently sliding */
  isSliding: boolean;
}

export interface BrickClampingTelemetry {
  /** Single brick weight mg (N) */
  unitWeightN: number;
  /** Total stack weight Nmg (N) */
  totalWeightN: number;
  /** Whole-stack threshold F₁ = Nmg / (2μ₁) (N) */
  fWholeMinN: number;
  /** Inner (N-2)-brick threshold F₂ = (N-2)mg / (2μ₂) (N) */
  fInnerMinN: number;
  /** Overall minimum clamping force Fmin = max(F₁, F₂) (N) */
  fMinN: number;
  /** Which threshold governs Fmin */
  governingLimit: 'inner' | 'whole' | 'equal';
  /** Current physical slip regime */
  regime: ClampingSlipRegime;
  /** Downward acceleration of outer 2 bricks (m/s^2) */
  outerAccelDown: number;
  /** Downward acceleration of inner (N-2) bricks (m/s^2) */
  innerAccelDown: number;
  /** Exact seam-by-seam friction list (length N + 1) */
  seams: SeamFrictionInfo[];
  /** Selected brick force breakdown (if a brick is selected) */
  selectedForces: BrickForceBreakdown | null;
}

export const INITIAL_BRICK_CLAMPING_CONFIG: BrickClampingConfig = {
  brickCount: 8,
  clampForceN: 16,
  massKg: 0.1,
  gravity: 10,
  muBoard: 0.5,
  muBrick: 0.2,
  selectedBrick: null,
  showForces: true,
};

export const BRICK_CLAMPING_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 2.85, 11.4],
    target: [0, 2.15, 0],
  },
  {
    id: 'center',
    label: '中心缝特写',
    position: [0, 2.65, 5.4],
    target: [0, 2.35, 0],
  },
  {
    id: 'angle',
    label: '三维斜视',
    position: [5.4, 4.1, 9.6],
    target: [0, 2.15, 0],
  },
];
