import { CameraPresetConfig } from '../../../core/types';

export type FrameBounceCameraPresetId = 'front' | 'perspective' | 'bounce' | 'exit';

export const FRAME_BOUNCE_CAMERA_PRESETS: CameraPresetConfig[] = [
  { id: 'front', label: '正视全程', position: [0.35, 4.35, 20.6], target: [0.35, 3.05, 0], minHorizontalHalfSpan: 6.4 },
  { id: 'perspective', label: '立体斜视', position: [9.2, 8.2, 16.4], target: [0.4, 2.95, 0], minHorizontalHalfSpan: 6.2 },
  { id: 'bounce', label: '反弹特写', position: [2.15, 2.1, 6.2], target: [2.23, 1.1, 0], minHorizontalHalfSpan: 2.4 },
  { id: 'exit', label: '穿出特写', position: [2.89, 2.8, 6.6], target: [2.89, 2.0, 0], minHorizontalHalfSpan: 2.4 },
];

export type FrameBounceStageId =
  | 'above-fall'
  | 'uniform-enter'
  | 'inside-fall'
  | 'ground-bounce'
  | 'inside-rise'
  | 'exit-right'
  | 'outside-fly';

export interface FrameBounceState {
  t: number;
  stage: FrameBounceStageId;
  stageLabel: string;
  /** Bottom-left corner d in meters (Q = (0, 0)) */
  xd: number;
  yd: number;
  /** Center of frame in meters */
  xc: number;
  yc: number;
  /** Velocity components (m/s), +x right, +y up */
  vx: number;
  vy: number;
  /** Induced current magnitude (A) and direction: +1 CCW (entry), -1 CW (exit), 0 none */
  currentA: number;
  currentDir: -1 | 0 | 1;
  /** Ampere force components (N) */
  fax: number;
  fay: number;
  /** Cumulative charge passed during entry (C) */
  entryChargeC: number;
  /** Cumulative Joule heat (J) */
  jouleHeatJ: number;
  /** True right around t = 0.925 s bounce */
  isBouncing: boolean;
}
