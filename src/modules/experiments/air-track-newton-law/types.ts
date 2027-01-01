import { CameraPresetConfig } from '../../../core/types';

export type AirTrackMode = 'newton-law' | 'leveling';

export type AirTrackCameraPresetId = 'front' | 'perspective' | 'gates' | 'pulley';

export const AIR_TRACK_CAMERA_PRESETS: CameraPresetConfig[] = [
  { id: 'front', label: '正视气轨', position: [1.75, 3.1, 13.4], target: [1.75, 1.45, 0] },
  { id: 'perspective', label: '立体斜视', position: [7.2, 5.4, 10.6], target: [1.1, 1.4, 0] },
  { id: 'gates', label: '光电门特写', position: [0.0, 2.5, 5.0], target: [0.0, 1.9, 0] },
  { id: 'pulley', label: '滑轮与钩码', position: [4.6, 2.5, 4.8], target: [4.2, 1.35, 0] },
];

export interface AirTrackParams {
  mode: AirTrackMode;
  /** Glider mass M (kg) */
  gliderMassKg: number;
  /** Hanging hook mass m (kg) */
  hookMassKg: number;
  /** Track tilt angle in degrees (+ tilts down to the right) */
  tiltDeg: number;
  /** Shade strip width d (cm) */
  stripWidthCm: number;
  /** Photogate 1 & 2 positions along the 1.20 m track (m) */
  gate1M: number;
  gate2M: number;
}

export const DEFAULT_AIR_TRACK_PARAMS: AirTrackParams = {
  mode: 'newton-law',
  gliderMassKg: 0.25,
  hookMassKg: 0.04,
  tiltDeg: 0,
  stripWidthCm: 1.0,
  gate1M: 0.32,
  gate2M: 0.84,
};

export interface AirTrackRunMetrics {
  /** Exact acceleration a (m/s^2) */
  aTrue: number;
  /** Ideal approximate acceleration mg / M (m/s^2) */
  aIdeal: number;
  /** True string tension T (N) */
  tensionN: number;
  /** Hanging weight mg (N) */
  hookWeightN: number;
  /** Tension relative error (mg - T) / mg * 100% */
  tensionErrorPct: number;
  /** Photogate velocities v1, v2 (m/s) */
  v1: number;
  v2: number;
  /** Photogate blocking times dt1, dt2 (ms) */
  dt1Ms: number;
  dt2Ms: number;
  /** Total travel duration (s) */
  durationS: number;
}

export interface AirTrackFrameState {
  t: number;
  xM: number;
  vMs: number;
  gate1Hit: boolean;
  gate2Hit: boolean;
  gate1Passed: boolean;
  gate2Passed: boolean;
  finished: boolean;
}

export interface AirTrackDataPoint {
  fN: number;
  aMs2: number;
  mKg: number;
}
