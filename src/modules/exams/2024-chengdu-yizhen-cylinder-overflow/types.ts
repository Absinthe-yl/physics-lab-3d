import { CameraPresetConfig } from '../../../core/types';

export type OverflowCameraPresetId = 'overview' | 'valves' | 'beaker' | 'piston';

export type OverflowPhaseId = 'init' | 'drop' | 'heat-rise' | 'overflow';

/** Physical constants from the exam problem */
export const H_CYL_CM = 220;
export const H0_CM = 20;
export const H1_INIT_CM = 90;
export const H2_INIT_CM = 110;
export const P0_KPA = 100;
export const RHO_G_KPA_PER_CM = 0.5;
export const T0_K = 300;
export const TOTAL_DURATION_S = 10.0;

/** Key timeline moments (seconds) */
export const T_INIT = 0.0;
export const T_PHASE2_START = 1.5;
export const T_PHASE2_END = 4.0;
export const T_REACH_TOP = 6.5;
export const T_PEAK_TEMP = 8.25;
export const T_ALL_DRAINED = 10.0;

/** Verified analytical answers */
export const ANS_PB0_KPA = 110;
export const ANS_DELTA_H_CM = 10;
export const ANS_X_PEAK_CM = 10;
export const ANS_TM_K = 661.5;

export interface OverflowSimState {
  /** Timeline time in [0, 10.0] s */
  t: number;
  phase: OverflowPhaseId;
  phaseLabel: string;
  /** Valve states */
  k1Open: boolean;
  k2Open: boolean;
  /** Gas A length (cm) */
  hA: number;
  /** Remaining liquid column height inside cylinder (cm) */
  x: number;
  /** Gas B length (cm) */
  hB: number;
  /** Liquid height drained into catch beaker (equivalent cylinder cm, 0..20) */
  drained: number;
  /** Gas A pressure (kPa) */
  pA: number;
  /** Gas B pressure (kPa) */
  pB: number;
  /** Gas B temperature (K) */
  tB: number;
  /** Normalized overflow stream intensity [0, 1] during Phase 3b */
  overflowRate: number;
  /** Normalized bottom heater glow [0, 1] */
  heaterPower: number;
  /** True when near exact peak temperature Tm = 661.5 K */
  atPeakTemp: boolean;
}

export const OVERFLOW_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'overview',
    label: '全景',
    position: [0.55, 4.4, 13.8],
    target: [0.55, 3.85, 0],
  },
  {
    id: 'valves',
    label: '双阀视角',
    position: [4.6, 4.6, 10.2],
    target: [0.8, 3.9, 0],
  },
  {
    id: 'beaker',
    label: 'K₁ 溢出',
    position: [2.4, 6.2, 7.6],
    target: [1.35, 5.4, 0],
  },
  {
    id: 'piston',
    label: '活塞液柱',
    position: [-2.2, 4.4, 7.8],
    target: [0.0, 4.1, 0],
  },
];
