import { CameraPresetConfig } from '../../../core/types';

export type LCCameraPresetId = 'front' | 'top' | 'capacitor' | 'inductor';

export interface LCConfig {
  /** Inductance L in mH (10 - 100 mH) */
  inductanceMH: number;
  /** Capacitance C in μF (10 - 100 μF) */
  capacitanceUF: number;
  /** Initial charging voltage U₀ in V (2 - 10 V) */
  initialVoltageV: number;
  /** Knife switch state */
  switchClosed: boolean;
}

export const INITIAL_LC_CONFIG: LCConfig = {
  inductanceMH: 40,
  capacitanceUF: 40,
  initialVoltageV: 6.0,
  switchClosed: true,
};

export type LCQuarterKey = '0' | 'T/4' | 'T/2' | '3T/4';

export interface LCTelemetry {
  /** Phase angle ωt in [0, 2π) */
  phaseRad: number;
  /** Normalized phase t / T in [0, 1) */
  phaseFrac: number;
  /** Current time within one period in ms */
  timeMs: number;
  /** Natural period T in ms */
  periodMs: number;
  /** Natural frequency f in Hz */
  freqHz: number;
  /** Angular frequency ω in rad/s */
  omegaRadS: number;

  /** Instantaneous charge q on upper plate in μC */
  qUC: number;
  /** Charge amplitude Qm in μC */
  qMaxUC: number;
  /** Instantaneous capacitor voltage u in V */
  uV: number;
  /** Instantaneous current i in mA (+ clockwise discharge) */
  iMa: number;
  /** Current amplitude Im in mA */
  iMaxMa: number;

  /** Electric field energy EE in μJ */
  eElectricUJ: number;
  /** Magnetic field energy EB in μJ */
  eMagneticUJ: number;
  /** Conserved total energy Em in μJ */
  eTotalUJ: number;
  /** Normalized EE / Em in [0, 1] */
  eElectricRatio: number;
  /** Normalized EB / Em in [0, 1] */
  eMagneticRatio: number;

  /** Current process label */
  phaseTitle: string;
  /** Concise physical trend cue */
  phaseDetail: string;
  /** Highlighted critical quarter key if near a quarter-period node */
  activeQuarter: LCQuarterKey | null;
}

export const LC_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [-0.85, 5.8, 10.4],
    target: [-0.85, 0.65, 0.15],
    minHorizontalHalfSpan: 5.6,
  },
  {
    id: 'top',
    label: '俯视',
    position: [0.0, 10.6, 2.2],
    target: [0.0, 0.3, 0.2],
    minHorizontalHalfSpan: 5.4,
  },
  {
    id: 'capacitor',
    label: '电容特写',
    position: [-2.75, 2.45, 4.3],
    target: [-2.75, 0.95, -0.15],
    minHorizontalHalfSpan: 2.3,
  },
  {
    id: 'inductor',
    label: '电感特写',
    position: [2.75, 2.45, 4.3],
    target: [2.75, 0.92, -0.15],
    minHorizontalHalfSpan: 2.3,
  },
];
