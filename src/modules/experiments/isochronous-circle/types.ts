import { CameraPresetConfig } from '../../../core/types';

export type ExperimentMode = 'circle' | 'same-base';

export type IsochronousCameraPresetId = 'front' | 'release' | 'oblique';

export interface IsochronousConfig {
  mode: ExperimentMode;
  /** Circle radius R in meters (0.6 - 1.4 m) */
  radiusM: number;
  /** Common horizontal base d in meters (1.0 - 2.2 m) for same-base mode */
  baseM: number;
  /** Draggable middle track angle theta2 in degrees */
  middleAngleDeg: number;
  /** Gravitational acceleration (m/s^2) */
  gravity: 9.8 | 10;
}

export interface TrackTelemetry {
  id: 0 | 1 | 2;
  label: string;
  angleDeg: number;
  lengthM: number;
  accelMs2: number;
  arrivalTimeS: number;
  /** Current distance traveled along track (m) */
  distanceM: number;
  /** Normalized progress [0, 1] */
  progress: number;
  /** Instantaneous speed (m/s) */
  speedMs: number;
  /** True once time >= arrivalTimeS */
  arrived: boolean;
  /** True for the user-draggable middle track */
  draggable: boolean;
}

export interface IsochronousTelemetry {
  mode: ExperimentMode;
  timeS: number;
  durationS: number;
  playing: boolean;
  speed: number;
  /** Theoretical simultaneous time sqrt(4R/g) in circle mode, or min time sqrt(4d/g) in same-base mode */
  referenceTimeS: number;
  tracks: [TrackTelemetry, TrackTelemetry, TrackTelemetry];
}

export const CIRCLE_MIN_RADIUS_M = 0.6;
export const CIRCLE_MAX_RADIUS_M = 1.4;
export const SAME_BASE_MIN_M = 1.0;
export const SAME_BASE_MAX_M = 2.2;

export const CIRCLE_MIN_ANGLE_DEG = 12;
export const CIRCLE_MAX_ANGLE_DEG = 75;
export const SAME_BASE_MIN_ANGLE_DEG = 18;
export const SAME_BASE_MAX_ANGLE_DEG = 65;

export const FIXED_TRACK_1_ANGLE_DEG = 30;
export const FIXED_TRACK_3_ANGLE_DEG = 60;

export const INITIAL_ISOCHRONOUS_CONFIG: IsochronousConfig = {
  mode: 'circle',
  radiusM: 1.0,
  baseM: 1.6,
  middleAngleDeg: 45,
  gravity: 10,
};

export const ISOCHRONOUS_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 3.0, 11.4],
    target: [0, 2.7, 0],
  },
  {
    id: 'release',
    label: '释放点',
    position: [1.4, 5.1, 5.4],
    target: [0.1, 4.3, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [6.8, 4.6, 9.6],
    target: [0.2, 2.6, 0],
  },
];
