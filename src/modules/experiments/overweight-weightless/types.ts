import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type OverweightScenarioId =
  | 'elevator-up'
  | 'elevator-down'
  | 'free-fall'
  | 'manual';

export type WeightStateLabel = '超重' | '失重' | '完全失重' | '平衡';

export type OverweightCameraPresetId = 'front' | 'cabin' | 'iso';

export interface OverweightConfig {
  scenario: OverweightScenarioId;
  /** Object mass placed on the platform scale (kg) */
  massKg: number;
  /** Acceleration magnitude used in elevator-up / elevator-down phases (m/s²) */
  aMag: number;
  /** Direct vertical acceleration in manual mode (-9.8 to +6.0 m/s²) */
  manualA: number;
  /** Toggle 3D force and motion vector arrows */
  showVectors: boolean;
}

export interface OverweightState {
  time: number;
  duration: number;
  /** Physical height y (m) */
  y: number;
  /** Normalized shaft height in [0, 1] */
  normalizedY: number;
  /** Vertical velocity vy (m/s, positive upward) */
  vy: number;
  /** Vertical acceleration ay (m/s², positive upward) */
  ay: number;
  /** True weight mg (N) */
  mg: number;
  /** Apparent weight / support force FN (N) */
  Fn: number;
  /** Scale reading in kg equivalent (FN / g) */
  apparentMassKg: number;
  /** Companion spring dynamometer tension (N) for 0.5 kg bob */
  springTensionN: number;
  /** Weight state classification */
  stateLabel: WeightStateLabel;
  /** Current motion phase description */
  phaseLabel: string;
  /** Whether the hoisting cable is snapped (free-fall mode) */
  cableSnapped: boolean;
}

export interface OverweightTelemetry extends OverweightState {
  playing: boolean;
  speed: number;
  isDraggingCabin: boolean;
  isDraggingWeight: boolean;
}

export interface OverweightLabels {
  mg: ProjectedPoint;
  fn: ProjectedPoint;
  v: ProjectedPoint;
  a: ProjectedPoint;
  springT: ProjectedPoint;
}

export const GRAVITY_G = 9.8;
export const SPRING_BOB_MASS_KG = 0.5;
export const MIN_MASS_KG = 1.0;
export const MAX_MASS_KG = 10.0;
export const MIN_AMAG = 0.5;
export const MAX_AMAG = 6.0;
export const MIN_MANUAL_A = -9.8;
export const MAX_MANUAL_A = 6.0;

export const INITIAL_OVERWEIGHT_CONFIG: OverweightConfig = {
  scenario: 'elevator-up',
  massKg: 5.0,
  aMag: 2.5,
  manualA: 2.5,
  showVectors: true,
};

export const SCENARIO_OPTIONS: { id: OverweightScenarioId; label: string }[] = [
  { id: 'elevator-up', label: '电梯上升' },
  { id: 'elevator-down', label: '电梯下降' },
  { id: 'free-fall', label: '断绳失重' },
  { id: 'manual', label: '手动调 a' },
];

export const OVERWEIGHT_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 4.65, 18.2],
    target: [0, 4.15, 0],
  },
  {
    id: 'cabin',
    label: '轿厢近景',
    position: [0.35, 2.55, 5.25],
    target: [0.05, 2.35, 0],
  },
  {
    id: 'iso',
    label: '斜视',
    position: [9.4, 6.8, 15.2],
    target: [0, 4.15, 0],
  },
];
