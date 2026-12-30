import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type WaveDirection = 1 | -1;

export type TransverseWavePresetId = 'front' | 'oblique' | 'probe';

export interface TransverseWaveConfig {
  /** Amplitude in cm (20 - 80 cm) */
  amplitudeCm: number;
  /** Wavelength in m (2.0 - 6.0 m) */
  wavelengthM: number;
  /** Period in s (1.0 - 4.0 s) */
  periodS: number;
  /** +1 for +x (right), -1 for -x (left) */
  direction: WaveDirection;
  /** Selected observation particle position xP in m (0 - 8 m) */
  probeXM: number;
  /** Show velocity & acceleration 3D arrows on particle P */
  showVectors: boolean;
  /** Show ±A amplitude envelope guides */
  showEnvelope: boolean;
}

export interface TransverseWaveTelemetry {
  timeS: number;
  durationS: number;
  playing: boolean;
  speed: number;
  waveSpeedMs: number;
  frequencyHz: number;
  probeXM: number;
  probeYCm: number;
  probeVyMs: number;
  probeAyMs2: number;
  /** '向上' | '向下' | '极值瞬停' */
  motionTrend: string;
  /** '上坡' | '下坡' | '波峰' | '波谷' */
  slopeState: string;
  phaseRad: number;
}

export interface TransverseWaveLabels {
  probe: ProjectedPoint;
  velocity: ProjectedPoint;
  acceleration: ProjectedPoint;
  directionBadge: ProjectedPoint;
}

export const WAVE_LENGTH_DOMAIN_M = 8.0;
export const WAVE_DURATION_S = 8.0;

export const INITIAL_TRANSVERSE_WAVE_CONFIG: TransverseWaveConfig = {
  amplitudeCm: 50,
  wavelengthM: 4.0,
  periodS: 2.0,
  direction: 1,
  probeXM: 2.5,
  showVectors: true,
  showEnvelope: true,
};

export const TRANSVERSE_WAVE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 2.35, 11.4],
    target: [0, 1.95, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [6.8, 4.4, 9.2],
    target: [0, 1.85, 0],
  },
  {
    id: 'probe',
    label: '质点特写',
    position: [-1.1, 2.7, 5.2],
    target: [-1.5, 2.1, 0],
  },
];
