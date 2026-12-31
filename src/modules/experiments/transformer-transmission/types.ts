import { CameraPresetConfig } from '../../../core/types';

export type TransformerMode = 'transmission' | 'single';

export type TransformerCameraPresetId = 'overview' | 'front' | 'lines' | 'load';

export interface TransformerConfig {
  mode: TransformerMode;
  // Transmission mode parameters
  sourceVoltageV: number; // U₁ (V), e.g. 220 V
  stepUpRatio: number; // k₁ = n₂ / n₁ (1 to 10)
  stepDownRatio: number; // k₂ = n₃ / n₄ (1 to 10)
  lineResistanceOhm: number; // R线 (Ω), e.g. 20 Ω
  loadRheostatOhm: number; // R滑 (Ω), 10 to 100 Ω
  userBulbs: [boolean, boolean, boolean, boolean]; // 4 parallel user lamps

  // Single transformer dynamic analysis parameters
  singleSourceV: number; // U₁ (V), e.g. 220 V
  singleN1: number; // n₁ turns, e.g. 400
  singleN2: number; // n₂ turns, e.g. 200
  singleRheostatOhm: number; // R滑 (Ω), 10 to 100 Ω
  singleBulbs: [boolean, boolean, boolean]; // 3 parallel lamps

  // Visual toggles
  showCurrentDots: boolean;
}

export interface TransmissionTelemetry {
  mode: 'transmission';
  u1V: number;
  u2V: number;
  u3V: number;
  u4V: number;
  deltaUV: number;
  i1A: number;
  iLineA: number;
  i4A: number;
  p1W: number;
  pLossW: number;
  pUserW: number;
  efficiencyPct: number;
  rUserOhm: number;
  activeBulbCount: number;
  bulbBrightness: number; // 0 to 1.4 normalized around rated 220 V
  lossHeatFactor: number; // 0 to 1 normalized line heating intensity
}

export interface SingleTransformerTelemetry {
  mode: 'single';
  u1V: number;
  u2V: number;
  i1A: number;
  i2A: number;
  p1W: number;
  p2W: number;
  rTotalOhm: number;
  turnsRatio: number; // n₂ / n₁
  activeBulbCount: number;
  bulbBrightness: number; // 0 to 1.4 normalized around rated 110 V
}

export type TransformerTelemetry = TransmissionTelemetry | SingleTransformerTelemetry;

export const LAMP_RESISTANCE_TRANSMISSION_OHM = 40;
export const LAMP_RESISTANCE_SINGLE_OHM = 55;
export const RATED_USER_VOLTAGE_V = 220;
export const RATED_SINGLE_LAMP_V = 110;

export const INITIAL_TRANSFORMER_CONFIG: TransformerConfig = {
  mode: 'transmission',
  sourceVoltageV: 220,
  stepUpRatio: 5,
  stepDownRatio: 5,
  lineResistanceOhm: 20,
  loadRheostatOhm: 40,
  userBulbs: [true, true, false, false],

  singleSourceV: 220,
  singleN1: 400,
  singleN2: 200,
  singleRheostatOhm: 40,
  singleBulbs: [true, true, false],

  showCurrentDots: true,
};

export const TRANSFORMER_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'overview',
    label: '全景',
    position: [0, 6.2, 14.8],
    target: [0, 1.25, 0],
  },
  {
    id: 'front',
    label: '正视',
    position: [0, 2.7, 15.6],
    target: [0, 1.25, 0],
  },
  {
    id: 'lines',
    label: '输电线',
    position: [0, 4.1, 8.6],
    target: [0, 1.75, 0],
  },
  {
    id: 'load',
    label: '用户负载',
    position: [7.2, 4.4, 7.6],
    target: [4.6, 0.85, 0.1],
  },
];
