import { CameraPresetConfig } from '../../../core/types';

export type ConstraintMode = 'string' | 'rod' | 'track';

export type VerticalCircleCameraPresetId = 'front' | 'iso' | 'top';

export interface VerticalCircleConfig {
  mode: ConstraintMode;
  radiusM: number;
  massKg: number;
  v0: number;
  releaseAngleDeg: number;
  fieldRatio: number; // qE / mg in [0, 1.0]
  showVectors: boolean;
}

export interface VerticalCircleSample {
  time: number;
  x: number; // physics meters, pivot at (0, 0)
  y: number; // physics meters, bottom at (0, -R)
  vx: number;
  vy: number;
  speed: number;
  angleRad: number; // 0 at bottom, pi at top
  angleDeg: number;
  tensionN: number; // signed: >0 inward (tension/outer rail), <0 outward (support/inner rail)
  onCircle: boolean;
  detached: boolean;
  energyK: number;
  energyP: number;
}

export interface VerticalCircleSimulation {
  duration: number;
  dt: number;
  samples: VerticalCircleSample[];
  gEff: number;
  eqAngleRad: number;
  eqAngleDeg: number;
  vTopCritical: number;
  vBottomCritical: number;
  deltaF: number; // 6 m gEff when full circle is completed, else actual max-min tension
  completesCircle: boolean;
  hasDetached: boolean;
  detachTime: number | null;
  detachAngleDeg: number | null;
  detachX: number | null;
  detachY: number | null;
}

export interface VerticalCircleTelemetry {
  time: number;
  duration: number;
  angleDeg: number;
  speed: number;
  vTopCritical: number;
  vBottomCritical: number;
  tensionN: number;
  deltaF: number;
  onCircle: boolean;
  detached: boolean;
  detachAngleDeg: number | null;
  energyK: number;
  energyP: number;
  gEff: number;
  eqAngleDeg: number;
  completesCircle: boolean;
}

export const GRAVITY_G = 9.8;

export const RADIUS_MIN_M = 0.6;
export const RADIUS_MAX_M = 1.5;
export const MASS_MIN_KG = 0.2;
export const MASS_MAX_KG = 2.0;
export const SPEED_MIN_MS = 1.0;
export const SPEED_MAX_MS = 12.0;
export const FIELD_RATIO_MIN = 0.0;
export const FIELD_RATIO_MAX = 1.0;

export const INITIAL_VERTICAL_CIRCLE_CONFIG: VerticalCircleConfig = {
  mode: 'string',
  radiusM: 1.0,
  massKg: 0.5,
  v0: 7.2,
  releaseAngleDeg: 0,
  fieldRatio: 0,
  showVectors: true,
};

export const VERTICAL_CIRCLE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 2.55, 9.6],
    target: [0, 2.25, 0],
  },
  {
    id: 'iso',
    label: '立体',
    position: [5.4, 4.1, 7.9],
    target: [0, 2.15, 0],
  },
  {
    id: 'top',
    label: '顶视',
    position: [0.4, 9.2, 3.8],
    target: [0, 2.2, 0],
  },
];

export const CONSTRAINT_MODE_LABELS: Record<ConstraintMode, string> = {
  string: '轻绳',
  rod: '轻杆',
  track: '双轨',
};
