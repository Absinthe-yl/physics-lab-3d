import { CameraPresetConfig } from '../../../core/types';

export type TroughCameraPresetId = 'overview' | 'bLine' | 'topRim' | 'side';

export type TroughSubMode = 'q1' | 'q2' | 'q3';

export interface TroughExamParams {
  mode: TroughSubMode;
}

export const DEFAULT_TROUGH_PARAMS: TroughExamParams = {
  mode: 'q3',
};

/** Exact dimensionless physics constants (t0 = 1, g = 1) */
export const H_PHYS = 40; // H = 40 g t0^2
export const OMEGA0_EXACT = 3.708149354602744; // 2 * K(1/sqrt(2)) so A1 -> B1 takes exactly 1.000000 t0
export const V_B_LAND_EXACT = Math.sqrt(247) / 2; // 7.858116822750856 g t0

export interface CollisionEvent {
  index: number; // 1..5
  t: number; // 1, 3, 5, 7, 9
  y: number; // 0.25, 3.25, 9.25, 18.25, 30.25 (in g t0^2)
  vyABefore: number;
  vyBBefore: number;
  vyAAfter: number;
  vyBAfter: number;
}

export interface GLineCrossingEvent {
  index: number; // 1..5
  t: number; // 0.5, 1.5, 2.5, 3.5, 4.5
  y: number; // 0.25 * t^2
  vy: number; // 0.5 * t
}

export interface SolvedTroughSummary {
  mode: TroughSubMode;
  totalDuration: number;
  hasBallB: boolean;
  eyRatioLabel: string;
  aVerticalLabel: string;
  collisions: CollisionEvent[];
  gCrossings: GLineCrossingEvent[];
  tLandA: number;
  tLandB: number;
  vBLand: number;
}

export interface TroughSimState {
  t: number;
  mode: TroughSubMode;

  /** Ball A (+q) horizontal angle phi in [-pi/2, +pi/2] (-pi/2 = A, 0 = G, +pi/2 = B) */
  phiA: number;
  /** Angular velocity d(phi)/dt in rad / t0 */
  omegaA: number;
  /** Downward depth below top rim A1G1B1 (in g t0^2 units, 0..40) */
  yA: number;
  /** Downward vertical velocity of A (in g t0 units) */
  vyA: number;
  /** Whether ball A has landed on the ground */
  landedA: boolean;

  /** Ball B (neutral) downward depth (in g t0^2 units, -0.25..40) */
  hasBallB: boolean;
  yB: number;
  vyB: number;
  landedB: boolean;

  /** Number of collisions completed so far (0..5 in q3) */
  collisionsDone: number;
  /** Number of G1G2 crossings completed so far */
  gCrossingsDone: number;
  /** Active collision pulse index (1..5) if near a collision instant, else 0 */
  activeCollisionIndex: number;
  /** Pulse intensity 0..1 for active collision flash */
  collisionFlash: number;
  /** Brief phase description */
  phaseLabel: string;
}

export const TROUGH_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'overview',
    label: '全景',
    position: [3.2, 4.9, 11.4],
    target: [0.0, 3.15, 0.0],
  },
  {
    id: 'bLine',
    label: 'B₁B₂ 碰撞',
    position: [5.4, 3.6, 5.8],
    target: [1.1, 3.15, 0.4],
  },
  {
    id: 'topRim',
    label: '俯视半圆',
    position: [0.0, 11.6, 5.2],
    target: [0.0, 4.8, -0.15],
  },
  {
    id: 'side',
    label: '正视轨迹',
    position: [0.0, 3.55, 11.8],
    target: [0.0, 3.25, 0.0],
  },
];
