import { CameraPresetConfig } from '../../../core/types';

export type HeartPrismCameraPresetId = 'front' | 'perspective' | 'entry' | 'tir';

export const HEART_PRISM_CAMERA_PRESETS: CameraPresetConfig[] = [
  { id: 'front', label: '正视截面', position: [0, 4.35, 16.6], target: [0, 3.35, 0] },
  { id: 'perspective', label: '立体俯视', position: [7.6, 8.2, 13.2], target: [0, 3.25, 0] },
  { id: 'entry', label: '入射点 e', position: [-1.95, 6.72, 5.4], target: [-1.95, 6.57, 0] },
  { id: 'tir', label: '全反射 f', position: [-1.18, 4.21, 6.2], target: [-1.08, 4.06, 0] },
];

export type HeartPrismStageId = 'air-in' | 'e-refract' | 'ef-travel' | 'f-tir' | 'fg-travel' | 'g-exit';

export interface HeartPrismPoint2D {
  x: number;
  y: number;
}

export interface HeartPrismState {
  /** Animation timeline seconds in [0, 5.0] */
  t: number;
  stage: HeartPrismStageId;
  stageLabel: string;
  /** Current photon pulse world position */
  pulsePos: HeartPrismPoint2D;
  /** Normalized progress along each ray segment [0, 1] */
  segInProgress: number;
  segEFProgress: number;
  segFGProgress: number;
  segOutProgress: number;
  /** Cumulative optical path inside glass in units of R */
  glassPathR: number;
  /** Cumulative time inside glass in units of R/c */
  glassTimeRC: number;
  /** Whether photon has reached e / f / g */
  reachedE: boolean;
  reachedF: boolean;
  reachedG: boolean;
}
