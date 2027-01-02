import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type WaveExperimentMode = 'interference' | 'doppler';

export type WaveInterferencePresetId = 'oblique' | 'top' | 'detail';

export type InterferenceStateKind = 'constructive' | 'destructive' | 'intermediate';

export interface WaveInterferenceConfig {
  mode: WaveExperimentMode;
  // --- Interference mode parameters ---
  /** Wavelength λ in m (0.6 - 2.4 m) */
  wavelengthM: number;
  /** Wave speed v in m/s (0.6 - 2.4 m/s) */
  waveSpeedMs: number;
  /** Distance between S1 and S2 in m (1.6 - 5.2 m) */
  sourceSeparationM: number;
  /** Phase difference Δφ: 0 (in-phase) or Math.PI (anti-phase) */
  phaseDiffRad: 0 | 3.141592653589793;
  /** Show constructive (solid) & destructive (dashed) hyperbolic lines */
  showNodalLines: boolean;
  /** Draggable probe P coordinates on water surface (m) */
  probeX: number;
  probeZ: number;
  // --- Doppler mode parameters ---
  /** Source speed ratio vs / v (0.0 - 1.0) */
  dopplerRatio: number;
  /** Source emitted frequency f0 in Hz (1.0 - 3.5 Hz) */
  dopplerFreqHz: number;
  /** Wave propagation speed v in m/s (1.2 - 2.4 m/s) */
  dopplerWaveSpeedMs: number;
  /** Draggable observer A (front, right) x position in m */
  observerAX: number;
  /** Draggable observer B (rear, left) x position in m */
  observerBX: number;
}

export interface WaveInterferenceTelemetry {
  mode: WaveExperimentMode;
  timeS: number;
  durationS: number;
  playing: boolean;
  speed: number;
  // Interference readouts
  r1M: number;
  r2M: number;
  pathDiffM: number;
  halfWaveMultiple: number;
  amplitudeRatio: number;
  probeYM: number;
  stateKind: InterferenceStateKind;
  stateLabel: string;
  frequencyHz: number;
  // Doppler readouts
  sourceXM: number;
  sourceSpeedMs: number;
  waveSpeedMs: number;
  f0Hz: number;
  fAHz: number | null; // null when vs >= v (sonic barrier)
  fBHz: number;
  lambda0M: number;
  lambdaAM: number;
  lambdaBM: number;
  isSonicBarrier: boolean;
  observerAX: number;
  observerBX: number;
  observerARelative: 'approaching' | 'receding';
  observerBRelative: 'approaching' | 'receding';
}

export interface WaveInterferenceLabels {
  s1: ProjectedPoint;
  s2: ProjectedPoint;
  probeP: ProjectedPoint;
  r1Mid: ProjectedPoint;
  r2Mid: ProjectedPoint;
  dopplerSource: ProjectedPoint;
  observerA: ProjectedPoint;
  observerB: ProjectedPoint;
}

export const POOL_HALF_X = 3.9;
export const POOL_HALF_Z = 2.3;
export const DOPPLER_TRACK_HALF_X = 4.1;
export const SIMULATION_DURATION_S = 10.0;

export const INITIAL_WAVE_INTERFERENCE_CONFIG: WaveInterferenceConfig = {
  mode: 'interference',
  wavelengthM: 1.2,
  waveSpeedMs: 1.2,
  sourceSeparationM: 3.0,
  phaseDiffRad: 0,
  showNodalLines: true,
  // Start at a genuine constructive point: with d = 3.0 m, λ = 1.2 m and
  // z = 1.3 m, x ≈ 0.826 m gives Δr = λ exactly.
  probeX: 0.826,
  probeZ: 1.3,
  dopplerRatio: 0.45,
  dopplerFreqHz: 2.0,
  dopplerWaveSpeedMs: 1.6,
  observerAX: 2.8,
  observerBX: -2.8,
};

export const WAVE_INTERFERENCE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'oblique',
    label: '斜视',
    position: [0, 7.6, 10.6],
    target: [0, 0.35, 0.35],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0, 12.2, 2.2],
    target: [0, 0.3, 0.15],
  },
  {
    id: 'detail',
    label: '近景',
    position: [4.2, 4.1, 6.2],
    target: [0.3, 0.55, 0.2],
  },
];
