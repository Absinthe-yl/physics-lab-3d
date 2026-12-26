import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type ProjectileMode = 'horizontal' | 'vertical-up';

export type ProjectileCameraPresetId = 'front' | 'iso' | 'side';

export interface ProjectileConfig {
  mode: ProjectileMode;
  /** Horizontal launch height H (m), range 1.0 - 5.0 */
  heightM: number;
  /** Horizontal initial speed v0 (m/s), range 1.0 - 8.0 */
  v0Horizontal: number;
  /** Vertical-up initial speed v0 (m/s), range 2.0 - 12.0 */
  v0Vertical: number;
  /** Gravitational acceleration g (m/s^2) */
  g: number;
  /** Toggle stroboscopic ghost spheres */
  showStrobe: boolean;
  /** Stroboscopic interval in seconds */
  strobeIntervalS: number;
  /** Toggle velocity backward extension line & x/2 midpoint marker */
  showBackwardExt: boolean;
  /** Toggle X/Y independent component reference spheres */
  showProjections: boolean;
  /** Toggle 3D velocity vectors v, vx, vy */
  showVectors: boolean;
}

export const INITIAL_PROJECTILE_CONFIG: ProjectileConfig = {
  mode: 'horizontal',
  heightM: 3.2,
  v0Horizontal: 4.0,
  v0Vertical: 8.0,
  g: 9.8,
  showStrobe: true,
  strobeIntervalS: 0.1,
  showBackwardExt: true,
  showProjections: true,
  showVectors: true,
};

export interface StrobePoint {
  t: number;
  xM: number;
  yM: number;
  vx: number;
  vy: number;
  speed: number;
}

export interface HorizontalSnapshot {
  t: number;
  tLand: number;
  rangeM: number;
  xM: number;
  yM: number;
  dropM: number;
  vx: number;
  vy: number;
  speed: number;
  alphaDeg: number;
  betaDeg: number;
  tanAlpha: number;
  tanBeta: number;
  tanRatio: number;
  xMidM: number;
  landed: boolean;
}

export type VerticalPhase = 'rising' | 'apex' | 'falling' | 'landed';

export interface VerticalUpSnapshot {
  t: number;
  tUp: number;
  tTotal: number;
  hMaxM: number;
  yM: number;
  vy: number;
  speed: number;
  phase: VerticalPhase;
  symmetricTimeS: number;
  symmetricVy: number;
  transitDeltaTS: number;
}

export interface ProjectileTelemetry {
  mode: ProjectileMode;
  timeS: number;
  durationS: number;
  playing: boolean;
  horizontal: HorizontalSnapshot;
  vertical: VerticalUpSnapshot;
}

export interface ProjectileLabels {
  hLauncher: ProjectedPoint;
  v0Tip: ProjectedPoint;
  ballV: ProjectedPoint;
  xMid: ProjectedPoint;
  landingX: ProjectedPoint;
  vUpTip: ProjectedPoint;
  vUpBall: ProjectedPoint;
  vUpApex: ProjectedPoint;
  vUpSym: ProjectedPoint;
}

export const PROJECTILE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.0, 3.45, 15.2],
    target: [0.0, 3.05, 0.0],
  },
  {
    id: 'iso',
    label: '斜视',
    position: [7.6, 5.4, 11.4],
    target: [0.0, 3.0, 0.0],
  },
  {
    id: 'side',
    label: '侧视',
    position: [-10.8, 3.7, 6.2],
    target: [-0.2, 3.05, 0.0],
  },
];
