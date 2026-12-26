import { CameraPresetConfig } from '../../../core/types';

export type IncidenceMode = 'glass-to-air' | 'air-to-glass';

export type SemicircleCameraPresetId = 'oblique' | 'top' | 'center';

export interface MaterialPreset {
  id: string;
  label: string;
  shortName: string;
  n: number;
}

export interface SemicircleRefractionConfig {
  /** Incidence direction: glass-to-air (can TIR) vs air-to-glass (never TIR) */
  mode: IncidenceMode;
  /** Glass refractive index n in [1.25, 2.42] */
  refractiveIndex: number;
  /** Incident angle i in degrees [0, 85] */
  incidentAngleDeg: number;
  /** Simultaneous red + violet beam dispersion comparison */
  dualColor: boolean;
}

export interface RaySolution {
  n: number;
  criticalAngleDeg: number;
  incidentAngleDeg: number;
  reflectedAngleDeg: number;
  /** Refracted angle r in degrees, or null when Total Internal Reflection occurs */
  refractedAngleDeg: number | null;
  isTIR: boolean;
  /** Unpolarized Fresnel reflectance R = (Rs + Rp) / 2 in [0, 1] */
  reflectanceR: number;
  /** Fresnel transmittance T = 1 - R in [0, 1] */
  transmittanceT: number;
}

export interface SemicircleRefractionTelemetry {
  mode: IncidenceMode;
  dualColor: boolean;
  primary: RaySolution;
  red: RaySolution;
  violet: RaySolution;
  materialName: string;
}

export const R_DISC = 3.2;
export const R_GLASS = 1.85;
export const N_MIN = 1.25;
export const N_MAX = 2.42;
export const ANGLE_MIN_DEG = 0;
export const ANGLE_MAX_DEG = 85;
export const DISPERSION_DELTA_N = 0.04;

export const MATERIAL_PRESETS: MaterialPreset[] = [
  { id: 'water', label: '水 (1.33)', shortName: '水', n: 1.33 },
  { id: 'sqrt2', label: '√2 玻璃 (1.41)', shortName: '√2 玻璃', n: 1.414 },
  { id: 'crown', label: '冕牌玻璃 (1.50)', shortName: '冕牌玻璃', n: 1.5 },
  { id: 'flint', label: '火石玻璃 (1.65)', shortName: '火石玻璃', n: 1.65 },
  { id: 'diamond', label: '金刚石 (2.42)', shortName: '金刚石', n: 2.42 },
];

export const INITIAL_SEMICIRCLE_CONFIG: SemicircleRefractionConfig = {
  mode: 'glass-to-air',
  refractiveIndex: 1.5,
  incidentAngleDeg: 32,
  dualColor: false,
};

export const SEMICIRCLE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'oblique',
    label: '斜视',
    position: [0, 6.2, 7.2],
    target: [0, 0.45, 0.15],
  },
  {
    id: 'top',
    label: '俯视光具盘',
    position: [0, 9.4, 0.35],
    target: [0, 0.48, 0],
  },
  {
    id: 'center',
    label: '圆心特写',
    position: [0, 3.1, 4.1],
    target: [0, 0.56, 0],
  },
];
