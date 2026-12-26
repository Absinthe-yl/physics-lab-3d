import { CameraPresetConfig } from '../../../core/types';

export type StartupMode = 'const-accel' | 'const-power';

export type LocomotiveStage = 'uniform-accel' | 'const-power-accel' | 'cruising';

export type LocomotiveCameraPresetId = 'front' | 'iso' | 'bogie' | 'top';

export interface LocomotiveConfig {
  mode: StartupMode;
  /** Locomotive mass m (kg), default 2000 kg (2 t) */
  massKg: number;
  /** Rated power P_rated (kW), default 60 kW */
  ratedPowerKw: number;
  /** Constant resistance f (N), default 2000 N */
  resistanceN: number;
  /** Target constant acceleration a0 (m/s^2) in Stage 1, default 1.0 m/s^2 */
  targetAccel: number;
  /** Show 3D traction & resistance force vectors */
  showForces: boolean;
}

export const INITIAL_LOCOMOTIVE_CONFIG: LocomotiveConfig = {
  mode: 'const-accel',
  massKg: 2000,
  ratedPowerKw: 60,
  resistanceN: 2000,
  targetAccel: 1.0,
  showForces: true,
};

export interface TrajectorySample {
  t: number;
  v: number;
  x: number;
  F: number;
  P: number;
  a: number;
  stage: LocomotiveStage;
}

export interface LocomotiveSolution {
  samples: TrajectorySample[];
  dt: number;
  duration: number;
  /** Maximum cruising speed v_m = P_rated / f (m/s) */
  vm: number;
  /** End speed of uniform acceleration stage v_1 = P_rated / (f + m a_0) (m/s) */
  v1: number;
  /** Duration of uniform acceleration stage t_1 = v_1 / a_0 (s) */
  t1: number;
  /** Displacement during uniform acceleration stage x_1 = 0.5 a_0 t_1^2 (m) */
  x1: number;
  /** Constant traction during Stage 1 F_1 = f + m a_0 (N) */
  f1: number;
  /** Maximum traction force reached in this mode (N) */
  maxForceN: number;
}

export interface LocomotiveTelemetry {
  t: number;
  duration: number;
  v: number;
  x: number;
  F: number;
  f: number;
  P: number;
  pKw: number;
  a: number;
  vm: number;
  v1: number;
  t1: number;
  x1: number;
  stage: LocomotiveStage;
  stageLabel: string;
  playing: boolean;
}

export const LOCOMOTIVE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.0, 2.3, 11.4],
    target: [0.0, 1.05, 0.0],
  },
  {
    id: 'iso',
    label: '斜视',
    position: [6.8, 3.6, 9.2],
    target: [0.15, 0.95, 0.0],
  },
  {
    id: 'bogie',
    label: '轮轨',
    position: [2.3, 1.35, 5.2],
    target: [0.25, 0.72, 0.0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0.0, 11.2, 2.6],
    target: [0.0, 0.6, 0.0],
  },
];
