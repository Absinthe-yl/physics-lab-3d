import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type PrismMode = 'dispersion' | 'tir90' | 'tir180';

export type PrismPresetId = 'front' | 'oblique' | 'top';

export interface PrismDispersionConfig {
  mode: PrismMode;
  /** Prism apex angle A in degrees (45° - 75°, used in dispersion mode) */
  apexDeg: number;
  /** Incidence angle i1 on first face in degrees */
  incidenceDeg: number;
  /** Base refractive index n_red (1.45 - 1.70) */
  baseIndex: number;
  /** Show surface normals */
  showNormals: boolean;
}

export interface SpectralRayPath {
  color: string;
  label: string;
  n: number;
  speedInGlass108: number;
  criticalDeg: number;
  r1Deg: number;
  i2Deg: number;
  emergentDeg: number | null;
  totalDeviationDeg: number | null;
  isTIR: boolean;
  points: Array<{ x: number; y: number }>;
}

export interface PrismDispersionTelemetry {
  mode: PrismMode;
  apexDeg: number;
  incidenceDeg: number;
  redN: number;
  violetN: number;
  redSpeed108: number;
  violetSpeed108: number;
  redDeviationDeg: number | null;
  violetDeviationDeg: number | null;
  angularSpreadDeg: number;
  redCriticalDeg: number;
  violetCriticalDeg: number;
  anyTIR: boolean;
}

export interface PrismDispersionLabels {
  emitter: ProjectedPoint;
  entry: ProjectedPoint;
  spectrum: ProjectedPoint;
}

export const INITIAL_PRISM_CONFIG: PrismDispersionConfig = {
  mode: 'dispersion',
  apexDeg: 60,
  incidenceDeg: 48,
  baseIndex: 1.52,
  showNormals: true,
};

export const PRISM_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.2, 2.35, 11.2],
    target: [0.2, 2.05, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [5.6, 4.3, 9.4],
    target: [0.2, 2.05, 0],
  },
  {
    id: 'top',
    label: '俯视光路',
    position: [0.2, 8.8, 3.2],
    target: [0.2, 2.0, 0],
  },
];
