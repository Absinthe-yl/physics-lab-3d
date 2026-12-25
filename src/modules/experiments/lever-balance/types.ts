import { CameraPresetConfig } from '../../../core/types';

export type LeverCameraPresetId = 'front' | 'ruler' | 'pivot' | 'top';

export const LEVER_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 4.75, 16.4],
    target: [0, 3.15, 0],
  },
  {
    id: 'ruler',
    label: '刻度',
    position: [0, 5.3, 10.6],
    target: [0, 5.15, 0],
  },
  {
    id: 'pivot',
    label: '支点',
    position: [0.2, 5.6, 5.6],
    target: [0, 5.45, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0, 15.8, 7.6],
    target: [0, 3.0, 0],
  },
];

export interface LeverConfig {
  leftCount: number;       // 0..5
  leftDistCm: number;      // 2.5..25.0 cm
  rightCount: number;      // 0..5
  rightDistCm: number;     // 2.5..25.0 cm
  leftNutMm: number;       // 0..12 mm
  rightNutMm: number;      // 0..12 mm
  gravity: 9.8 | 10;       // m/s^2
  showVectors: boolean;
}

export interface LeverTelemetry {
  thetaRad: number;
  thetaDeg: number;
  omegaRad: number;
  leftForceN: number;
  rightForceN: number;
  leftArmCm: number;       // true perpendicular arm d1 * cos(theta)
  rightArmCm: number;      // true perpendicular arm d2 * cos(theta)
  leftTorqueNcm: number;   // F1 * L1
  rightTorqueNcm: number;  // F2 * L2
  nutTorqueNcm: number;
  status: 'balanced' | 'left-down' | 'right-down' | 'unleveled';
}

export interface ExperimentRecord {
  id: number;
  leftForceN: number;
  leftDistCm: number;
  leftTorqueNcm: number;
  rightForceN: number;
  rightDistCm: number;
  rightTorqueNcm: number;
  thetaDeg: number;
  balanced: boolean;
}

export const WEIGHT_MASS_KG = 0.05; // 50 g per slotted weight
export const MAX_WEIGHTS_PER_SIDE = 5;
export const MIN_DIST_CM = 2.5;
export const MAX_DIST_CM = 25.0;
export const MAX_NUT_MM = 12;
export const MAX_TILT_DEG = 16;
export const MAX_TILT_RAD = (MAX_TILT_DEG * Math.PI) / 180;
