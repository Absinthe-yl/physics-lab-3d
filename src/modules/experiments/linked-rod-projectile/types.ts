import { CameraPresetConfig } from '../../../core/types';

export type ExperimentMode = 'rod' | 'incline';

export type LinkedRodCameraPresetId = 'front' | 'detail' | 'angle';

export interface LinkedRodProjectileConfig {
  mode: ExperimentMode;
  /** Rigid rod length L (m), default 2.0 */
  rodLengthM: number;
  /** Angle theta between rod and vertical wall (degrees, 15..75), default 37 */
  rodThetaDeg: number;
  /** Horizontal floor slider B speed v2 (m/s, 0.5..5.0), default 2.0 */
  sliderSpeedV2: number;
  /** Inclined plane angle theta (degrees, 20..55), default 37 */
  inclineThetaDeg: number;
  /** Horizontal launch velocity v0 (m/s, 2.0..8.0), default 4.0 */
  launchSpeedV0: number;
  /** Gravitational acceleration g (m/s^2), default 10 */
  gravity: 10 | 9.8;
  /** Show 3D velocity decomposition arrows, rectangles, and angle arcs */
  showVectors: boolean;
}

export interface RodTelemetry {
  thetaDeg: number;
  thetaRad: number;
  /** Top slider A height yA = L cos(theta) (m) */
  yAM: number;
  /** Bottom slider B horizontal distance xB = L sin(theta) (m) */
  xBM: number;
  /** Bottom slider B speed v2 (m/s) */
  v2: number;
  /** Top slider A downward speed v1 = v2 tan(theta) (m/s) */
  v1: number;
  /** Common velocity projection along the rigid rod: vRod = v1 cos(theta) = v2 sin(theta) (m/s) */
  vRodA: number;
  vRodB: number;
  /** Perpendicular velocity components at A and B (m/s) */
  vPerpA: number;
  vPerpB: number;
  /** Playback duration for sweeping theta from 15 deg to 75 deg at constant v2 (s) */
  durationS: number;
  /** Current equivalent playback time (s) */
  timeS: number;
}

export interface InclineTelemetry {
  thetaDeg: number;
  thetaRad: number;
  v0: number;
  gravity: number;
  /** Exact landing time t_land = 2 v0 tan(theta) / g (s) */
  tLandS: number;
  /** Exact horizontal landing range x_land = 2 v0^2 tan(theta) / g (m) */
  xLandM: number;
  /** Exact vertical drop y_land = 2 v0^2 tan^2(theta) / g (m) */
  yLandM: number;
  /** Distance along the incline s_land = x_land / cos(theta) (m) */
  sLandM: number;
  /** Impact velocity angle alpha below horizontal: tan(alpha) = 2 tan(theta) (degrees) */
  alphaLandDeg: number;
  tanTheta: number;
  tanAlphaLand: number;
  /** Impact speed v = v0 sqrt(1 + 4 tan^2(theta)) (m/s) */
  vLand: number;
  /** Current playback time t in [0, tLandS] (s) */
  timeS: number;
  /** Current ball position (m) */
  xM: number;
  yM: number;
  /** Current ball velocity components (m/s) */
  vx: number;
  vy: number;
  speed: number;
  /** Current velocity angle below horizontal (degrees) */
  alphaCurDeg: number;
  landed: boolean;
}

export interface LinkedRodProjectileTelemetry {
  mode: ExperimentMode;
  rod: RodTelemetry;
  incline: InclineTelemetry;
  timeS: number;
  durationS: number;
  playing: boolean;
}

export const ROD_MIN_THETA_DEG = 15;
export const ROD_MAX_THETA_DEG = 75;
export const INCLINE_MIN_THETA_DEG = 20;
export const INCLINE_MAX_THETA_DEG = 55;

export const INITIAL_LINKED_ROD_CONFIG: LinkedRodProjectileConfig = {
  mode: 'rod',
  rodLengthM: 2.0,
  rodThetaDeg: 37,
  sliderSpeedV2: 2.0,
  inclineThetaDeg: 37,
  launchSpeedV0: 4.0,
  gravity: 10,
  showVectors: true,
};

export const LINKED_ROD_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 3.6, 14.8],
    target: [0, 2.9, 0],
  },
  {
    id: 'detail',
    label: '节点特写',
    position: [-0.8, 3.4, 8.2],
    target: [-0.6, 2.8, 0],
  },
  {
    id: 'angle',
    label: '三维斜视',
    position: [6.4, 5.1, 12.8],
    target: [0, 2.85, 0],
  },
];
