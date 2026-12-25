import { CameraPresetConfig } from '../../../core/types';

export type CathodeMetalId = 'na' | 'k' | 'zn' | 'cs';

export interface CathodeMetalSpec {
  id: CathodeMetalId;
  name: string;
  symbol: string;
  workFunctionEv: number;
  /** Subtle metallic tint for the 3D cathode plate */
  metalColorHex: number;
}

export const CATHODE_METALS: CathodeMetalSpec[] = [
  { id: 'na', name: '钠', symbol: 'Na', workFunctionEv: 2.29, metalColorHex: 0xd8dee9 },
  { id: 'k', name: '钾', symbol: 'K', workFunctionEv: 2.25, metalColorHex: 0xcbd5e1 },
  { id: 'zn', name: '锌', symbol: 'Zn', workFunctionEv: 3.34, metalColorHex: 0x94a3b8 },
  { id: 'cs', name: '铯', symbol: 'Cs', workFunctionEv: 1.90, metalColorHex: 0xe5d3b3 },
];

export function getCathodeMetal(id: CathodeMetalId): CathodeMetalSpec {
  return CATHODE_METALS.find((m) => m.id === id) ?? CATHODE_METALS[0];
}

export const MIN_WAVELENGTH_NM = 250;
export const MAX_WAVELENGTH_NM = 700;
export const MIN_VOLTAGE_V = -4.0;
export const MAX_VOLTAGE_V = 4.0;
export const MAX_CURRENT_UA = 60;

export interface PhotoelectricConfig {
  wavelengthNm: number;
  voltageV: number;
  intensity: number; // 0.2 .. 1.0
  metalId: CathodeMetalId;
  lampOn: boolean;
  showEField: boolean;
}

export const INITIAL_PHOTOELECTRIC_CONFIG: PhotoelectricConfig = {
  wavelengthNm: 400,
  voltageV: 1.0,
  intensity: 0.7,
  metalId: 'na',
  lampOn: true,
  showEField: true,
};

export interface PhotoelectricTelemetry {
  wavelengthNm: number;
  frequency14Hz: number; // in 10^14 Hz
  photonEnergyEv: number;
  workFunctionEv: number;
  cutoffFreq14Hz: number; // in 10^14 Hz
  cutoffWavelengthNm: number;
  maxKineticEv: number;
  stoppingVoltageV: number;
  isEmitting: boolean;
  isStoppedByVoltage: boolean;
  currentUa: number;
  saturationCurrentUa: number;
  voltageV: number;
  spectralHex: string;
  spectralBandLabel: string;
}

export type PhotoelectricCameraPresetId = 'front' | 'tube' | 'oblique';

export const PHOTOELECTRIC_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.0, 2.55, 11.2],
    target: [0.0, 1.55, 0.0],
  },
  {
    id: 'tube',
    label: '光电管特写',
    position: [0.0, 2.35, 5.4],
    target: [0.0, 2.05, 0.0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [6.4, 4.6, 8.8],
    target: [-0.15, 1.5, 0.0],
  },
];
