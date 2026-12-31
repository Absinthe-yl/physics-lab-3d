import { CameraPresetConfig } from '../../../core/types';

export type ParallelogramMode = 'dual' | 'single' | 'rotate90';

export type ParallelogramCameraPresetId = 'front' | 'top' | 'close';

export interface ParallelogramConfig {
  mode: ParallelogramMode;
  /** Equivalent resultant force F合 along +Z (PO direction), in N */
  resultantN: number;
  /** Force magnitude of dynamometer b (F₂) in N */
  f2MagN: number;
  /** Direction angle of F₂ in degrees measured clockwise from +X toward +Z (0° = +X, 90° = +Z) */
  f2AngleDeg: number;
  /** Rotation angle φ in degrees for rotate90 mode (0° = +X, 90° = +Z) */
  phiDeg: number;
  /** Whether to show force arrows and dashed parallelogram on the paper */
  showVectors: boolean;
  /** Auto-play clockwise 90° rotation in rotate90 mode */
  isPlaying: boolean;
}

export interface Vec2XZ {
  x: number;
  z: number;
}

export interface ParallelogramTelemetry {
  mode: ParallelogramMode;
  /** Resultant force F合 (0, resultantN) */
  fResultantN: number;
  fResultantVec: Vec2XZ;
  /** Dynamometer a force F₁ */
  f1N: number;
  f1Vec: Vec2XZ;
  f1AngleDeg: number;
  /** Dynamometer b force F₂ */
  f2N: number;
  f2Vec: Vec2XZ;
  f2AngleDeg: number;
  /** Angle α between F₁ and F₂ in degrees (0°–180°) */
  angleBetweenDeg: number;
  /** Law-of-cosines verification value √(F₁² + F₂² + 2 F₁ F₂ cos α) */
  cosineCheckN: number;
  /** Rotation angle φ in rotate90 mode */
  phiDeg: number;
  /** Monotonic range of Fa during 0°–90° rotation for current F合 and F₂ */
  faStartN: number;
  faEndN: number;
  /** Whether any dynamometer is near its 5.0 N scale limit */
  nearLimit: boolean;
}

export const MIN_RESULTANT_N = 2.0;
export const MAX_RESULTANT_N = 4.5;
export const MIN_COMPONENT_N = 0.8;
export const MAX_DYNAMOMETER_N = 4.8;
export const DYNAMOMETER_RANGE_N = 5.0;

/**
 * Default state aligned with 2024 成都一诊 Q11 Fig. 1:
 * F合 = 3.40 N along +Z (PO), F₂ (b) = 2.00 N along +X (perpendicular to PO),
 * giving F₁ (a) = √(3.40² + 2.00²) ≈ 3.94 N.
 */
export const INITIAL_PARALLELOGRAM_CONFIG: ParallelogramConfig = {
  mode: 'dual',
  resultantN: 3.4,
  f2MagN: 2.0,
  f2AngleDeg: 0,
  phiDeg: 0,
  showVectors: true,
  isPlaying: false,
};

export const PARALLELOGRAM_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '斜俯',
    position: [0, 9.6, 9.8],
    target: [0, 0.15, 0.75],
  },
  {
    id: 'top',
    label: '正俯',
    position: [0, 11.4, 1.35],
    target: [0, 0.36, 0.5],
  },
  {
    id: 'close',
    label: '刻度特写',
    position: [0.35, 5.2, 4.9],
    target: [0, 0.38, 0.85],
  },
];
