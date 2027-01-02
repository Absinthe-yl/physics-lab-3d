import { CameraPresetConfig } from '../../../core/types';

export type TroughLaunchCameraPresetId = 'front' | 'perspective' | 'trough' | 'apex';

export const TROUGH_LAUNCH_CAMERA_PRESETS: CameraPresetConfig[] = [
  { id: 'front', label: '正视全程', position: [-0.45, 2.35, 9.8], target: [-0.45, 1.48, 0], minHorizontalHalfSpan: 4.8 },
  { id: 'perspective', label: '立体斜视', position: [4.75, 4.05, 9.2], target: [-0.6, 1.42, 0], minHorizontalHalfSpan: 4.8 },
  { id: 'trough', label: '圆弧凹坑', position: [1.18, 2.2, 5.4], target: [-0.92, 1.2, 0], minHorizontalHalfSpan: 2.3 },
  { id: 'apex', label: '斜抛顶点', position: [1.78, 2.78, 5.45], target: [-0.55, 1.95, 0], minHorizontalHalfSpan: 2.4 },
];

export type TroughLaunchStageId = 'free-fall' | 'arc-down' | 'arc-up' | 'projectile' | 'apex';

export interface TroughLaunchState {
  /** Animation time in seconds at the normalized demonstration scale */
  t: number;
  stage: TroughLaunchStageId;
  stageLabel: string;
  /** Ball's angular position on arc BCD: B = -π/2, C = 0, D = π/4 */
  phi: number;
  /** Board arc-center x relative to its initial position, +x right */
  boardX: number;
  /** Ball position relative to the arc center's initial position, +y up */
  ballX: number;
  ballY: number;
  /** Ball ground-frame velocity, +x right, +y up */
  vx: number;
  vy: number;
  boardVx: number;
  relativeVx: number;
  relativeVy: number;
  ballSpeed: number;
  boardSpeed: number;
  relativeSpeed: number;
  /** Ball speed divided by √(gR) */
  ballSpeedUnit: number;
  /** Board speed divided by √(gR) */
  boardSpeedUnit: number;
  /** Ball height above D after leaving the board, in units of R */
  heightAboveD: number;
  atC: boolean;
  atD: boolean;
  atApex: boolean;
}
