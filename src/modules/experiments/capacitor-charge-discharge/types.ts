import { CameraPresetConfig } from '../../../core/types';

export type SwitchPosition = 'charge' | 'off' | 'discharge';

export interface CapacitorConfig {
  /** DC power supply EMF E (V) */
  emfV: number;
  /** Current-limiting resistance R (kΩ) */
  resistanceKOhm: number;
  /** Capacitance C (mF, i.e. 1000 μF) */
  capacitanceMF: number;
  /** SPDT switch state: 1 = charge, off = open, 2 = discharge */
  switchPos: SwitchPosition;
  /** Playback speed multiplier */
  speed: number;
  /** Whether to show animated current flow particles */
  showCurrentBeads: boolean;
}

export interface WaveformSample {
  /** Simulation time t (s) */
  t: number;
  /** Signed current I (mA): positive = charging, negative = discharging */
  iMa: number;
  /** Capacitor voltage Uc (V) */
  uC: number;
  /** Switch state at sample time */
  switchPos: SwitchPosition;
}

export interface CapacitorTelemetry {
  /** Elapsed simulation time (s) */
  timeS: number;
  /** Current SPDT switch position */
  switchPos: SwitchPosition;
  /** Signed instantaneous current I (mA) */
  iMa: number;
  /** Instantaneous capacitor voltage Uc (V) */
  uC: number;
  /** Instantaneous stored charge Q = C Uc (mC) */
  qMc: number;
  /** Time constant τ = R C (s) */
  tauS: number;
  /** Peak possible current E / R (mA) */
  iMaxMa: number;
  /** Max possible charge C E (mC) */
  qMaxMc: number;
  /** Integrated positive I-t area of current/latest charge phase (mC) */
  chargeAreaMc: number;
  /** Integrated negative |I|-t area of current/latest discharge phase (mC) */
  dischargeAreaMc: number;
  /** Capacitance inferred from I-t area integral Q / ΔU (mF), null if ΔU too small */
  measuredCapMF: number | null;
  /** Current auto-scaled bidirectional ammeter full-scale range ±max (mA) */
  ammeterMaxMa: number;
  /** Current auto-scaled voltmeter full-scale range (V) */
  voltmeterMaxV: number;
  /** Recorded waveform samples for I-t and U-t charts */
  samples: WaveformSample[];
  /** Visible time window start (s) */
  windowStartS: number;
  /** Visible time window end (s) */
  windowEndS: number;
}

export type CapacitorCameraPresetId = 'front' | 'top' | 'capacitor';

export const CAPACITOR_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.0, 6.6, 11.2],
    target: [0.0, 0.25, 0.15],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0.0, 11.8, 1.85],
    target: [0.0, 0.2, 0.05],
  },
  {
    id: 'capacitor',
    label: '电容器',
    position: [3.2, 2.75, 4.75],
    target: [3.15, 0.78, 1.15],
  },
];

export const INITIAL_CAPACITOR_CONFIG: CapacitorConfig = {
  emfV: 6.0,
  resistanceKOhm: 1.0,
  capacitanceMF: 2.0,
  switchPos: 'charge',
  speed: 1.0,
  showCurrentBeads: true,
};
