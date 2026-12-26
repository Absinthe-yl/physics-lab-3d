import { CameraPresetConfig } from '../../../core/types';

export type CircuitMode = 'cutoff' | 'turnon';

export type FlashOutcome = 'flash' | 'smooth' | 'drop';

export type SelfInductionPhase =
  | 'open-before'
  | 'charging'
  | 'steady'
  | 'cutoff-decay';

export interface SelfInductionConfig {
  mode: CircuitMode;
  emfV: number;
  inductanceH: number;
  coilResistanceOhm: number;
  bulbResistanceOhm: number;
  showCurrentDots: boolean;
}

export interface SelfInductionTelemetry {
  timeS: number;
  durationS: number;
  switchClosed: boolean;
  phase: SelfInductionPhase;
  phaseLabel: string;
  /** Inductor branch current i_L (A), always >= 0 in steady direction */
  iInductorA: number;
  /** Bulb current i_灯 (A); in cutoff mode turns NEGATIVE after switch opens */
  iBulbA: number;
  /** Branch B bulb current (A) in turn-on comparison mode */
  iBulbBA: number;
  /** Steady-state inductor current I_L (A) */
  iSteadyCoilA: number;
  /** Steady-state bulb current I_灯0 (A) */
  iSteadyBulbA: number;
  /** Instantaneous bulb power P_灯 = i_灯² R_灯 (W) */
  bulbPowerW: number;
  /** Instantaneous Bulb B power (W) in turn-on mode */
  bulbBPowerW: number;
  /** Steady-state bulb power P_0 (W) */
  steadyBulbPowerW: number;
  /** Relative brightness P_灯 / P_0 (> 1 means flashing brighter than steady!) */
  brightnessRatio: number;
  /** Relative brightness for Bulb B in turn-on mode */
  bulbBBrightnessRatio: number;
  /** Self-induced EMF E_L = -L di_L/dt (V) */
  selfEmfV: number;
  /** Cut-off flash classification based on R_L vs R_灯 */
  flashOutcome: FlashOutcome;
}

export interface CurrentCurveSample {
  t: number;
  iL: number;
  iBulb: number;
  iBulbB: number;
}

export type SelfInductionCameraPresetId = 'front' | 'top' | 'bulb';

export const SELF_INDUCTION_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.0, 5.4, 7.6],
    target: [0.0, 0.45, 0.05],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0.0, 9.2, 1.35],
    target: [0.0, 0.25, 0.0],
  },
  {
    id: 'bulb',
    label: '近景',
    position: [1.65, 2.55, 3.85],
    target: [0.05, 0.65, -0.35],
  },
];

export const INITIAL_SELF_INDUCTION_CONFIG: SelfInductionConfig = {
  mode: 'cutoff',
  emfV: 6.0,
  inductanceH: 2.0,
  coilResistanceOhm: 4.0,
  bulbResistanceOhm: 12.0,
  showCurrentDots: true,
};
