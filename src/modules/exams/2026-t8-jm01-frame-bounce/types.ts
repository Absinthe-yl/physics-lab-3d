import { CameraPresetConfig } from '../../../core/types';

export type FrameBounceCameraPresetId = 'front' | 'perspective' | 'bounce' | 'exit';

export const FRAME_BOUNCE_CAMERA_PRESETS: CameraPresetConfig[] = [
  { id: 'front', label: '正视全程', position: [0.2, 4.2, 18.2], target: [0.2, 2.95, 0] },
  { id: 'perspective', label: '立体斜视', position: [8.8, 8.0, 15.2], target: [0.4, 2.85, 0] },
  { id: 'bounce', label: '触地反弹', position: [2.15, 2.1, 6.2], target: [2.23, 1.1, 0] },
  { id: 'exit', label: '穿出 NP', position: [2.89, 2.8, 6.6], target: [2.89, 2.0, 0] },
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
