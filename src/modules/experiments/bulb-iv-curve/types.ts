import { CameraPresetConfig } from '../../../core/types';

export type BulbWiringMode = 'divider' | 'limiter';

export interface BulbIvConfig {
  wiringMode: BulbWiringMode;
  /** Sliding rheostat wiper position s in [0, 1] (0 = left, 1 = right) */
  wiperPos: number;
  /** Power supply EMF E (V) */
  emfV: number;
  /** Power supply internal resistance r (Ω) */
  internalROhm: number;
  /** Sliding rheostat total resistance Rp (Ω) */
  rpOhm: number;
  /** Bulb cold filament resistance R冷 (Ω) at U = 0 */
  rColdOhm: number;
  /** Show flowing current direction beads */
  showCurrentBeads: boolean;
}

export interface IvDataPoint {
  uV: number;
  iA: number;
  rOhm: number;
}

export interface BulbIvTelemetry {
  wiringMode: BulbWiringMode;
  /** Bulb voltage U (V) */
  voltageV: number;
  /** Bulb current I (A) */
  currentA: number;
  /** Static filament resistance R = U / I (Ω) */
  resistanceOhm: number;
  /** Instantaneous electrical power P = U I (W) */
  powerW: number;
  /** Estimated tungsten filament temperature (°C) */
  filamentTempC: number;
  /** Total current drawn from power supply (A) */
  sourceCurrentA: number;
  /** Current through left rheostat branch in divider mode (A) */
  leftBranchCurrentA: number;
  /** Active series resistance in limiter mode or R1 in divider mode (Ω) */
  rheostatActiveOhm: number;
  /** Minimum reachable bulb voltage in limiter mode at s = 0 (V) */
  limiterMinVoltageV: number;
  /** Maximum reachable bulb voltage in current mode at s = 1 (V) */
  maxVoltageV: number;
  /** Normalized glow intensity in [0, 1.2] relative to rated 3.8 V */
  glowRatio: number;
  /** Analog meter full-scale ranges */
  ammeterMaxA: number;
  voltmeterMaxV: number;
}

export type BulbCameraPresetId = 'front' | 'top' | 'bulb';

export const BULB_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.0, 6.4, 10.8],
    target: [0.0, 0.35, 0.08],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0.0, 11.4, 1.8],
    target: [0.0, 0.2, 0.05],
  },
  {
    id: 'bulb',
    label: '灯丝',
    position: [3.05, 2.3, 4.35],
    target: [3.05, 0.92, 1.45],
  },
];

export const RATED_BULB_U = 3.8;
export const RATED_BULB_I = 0.3;
export const RATED_BULB_R = RATED_BULB_U / RATED_BULB_I; // ~12.667 Ω

export const INITIAL_BULB_IV_CONFIG: BulbIvConfig = {
  wiringMode: 'divider',
  wiperPos: 0.68,
  emfV: 4.5,
  internalROhm: 0.2,
  rpOhm: 10.0,
  rColdOhm: 2.5,
  showCurrentBeads: true,
};
