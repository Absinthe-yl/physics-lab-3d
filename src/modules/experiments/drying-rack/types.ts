import { CameraPresetConfig } from '../../../core/types';

export type DryingRackCameraPresetId = 'front' | 'knot' | 'angle';

export type KnotMode = 'slip' | 'fixed';

export interface DryingRackConfig {
  /** Knot type: 'slip' (活结, smooth hook, T1 = T2) or 'fixed' (死结, locked lengths) */
  knotMode: KnotMode;
  /** Horizontal distance between the two vertical poles d (m) */
  spanM: number;
  /** Total rope length L (m), strictly > spanM */
  ropeLengthM: number;
  /** Left tie ring A height hA (m) */
  leftHeightM: number;
  /** Right tie ring B height hB (m) */
  rightHeightM: number;
  /** Left rope segment fraction in fixed-knot mode (0.25 .. 0.75, default 0.5) */
  fixedRatio: number;
  /** Hanging garment mass m (kg) */
  massKg: number;
  /** Gravity acceleration g (m/s^2) */
  gravity: 9.8 | 10;
  /** Toggle 3D force vectors, parallelogram resultant, and angle arcs */
  showForces: boolean;
}

export interface DryingRackTelemetry {
  /** Hook equilibrium position in meters (X centered at 0, Y above floor) */
  hookX: number;
  hookY: number;
  /** Pole X coordinates (-d/2, +d/2) */
  leftX: number;
  rightX: number;
  /** Actual clamped ring heights (safe against exceeding rope length) */
  leftY: number;
  rightY: number;
  /** Left & right rope segment lengths (m) */
  leftLenM: number;
  rightLenM: number;
  /** Angles between left/right rope segments and the VERTICAL plumb line (degrees) */
  theta1Deg: number;
  theta2Deg: number;
  /** Tensions in left & right rope segments (N) */
  t1N: number;
  t2N: number;
  /** Hanging garment weight G = mg (N) */
  weightN: number;
  /** Horizontal tension components (N) */
  t1xN: number;
  t2xN: number;
  /** Vertical tension components (N) */
  t1yN: number;
  t2yN: number;
  /** Extension intersection point on right pole line (geometry proof: AC = L) */
  proofPointY: number;
  /** Whether geometry is valid (not taut/collinear) */
  valid: boolean;
}

export const INITIAL_DRYING_RACK_CONFIG: DryingRackConfig = {
  knotMode: 'slip',
  spanM: 1.8,
  ropeLengthM: 2.6,
  leftHeightM: 2.25,
  rightHeightM: 2.25,
  fixedRatio: 0.5,
  massKg: 2.0,
  gravity: 10,
  showForces: true,
};

export const RACK_MIN_SPAN_M = 0.8;
export const RACK_MAX_SPAN_M = 2.4;
export const RACK_MIN_HEIGHT_M = 1.7;
export const RACK_MAX_HEIGHT_M = 2.65;
export const RACK_POLE_HEIGHT_M = 2.8;

export const DRYING_RACK_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 4.35, 16.4],
    target: [0, 3.55, 0],
  },
  {
    id: 'knot',
    label: '节点特写',
    position: [0, 4.3, 6.8],
    target: [0, 3.9, 0],
  },
  {
    id: 'angle',
    label: '三维斜视',
    position: [6.8, 5.2, 13.6],
    target: [0, 3.7, 0],
  },
];
