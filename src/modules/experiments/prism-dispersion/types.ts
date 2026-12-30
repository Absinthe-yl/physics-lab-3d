import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type PrismMode = 'dispersion' | 'tir';

export type PrismPresetId = 'front' | 'oblique' | 'top';

export interface PrismDispersionConfig {
  mode: PrismMode;
  /** Incidence angle i1 on first face in degrees (20° - 75° for dispersion; -20° to 20° for TIR) */
  incidenceDeg: number;
  /** Base refractive index n_red (1.45 - 1.70, violet is n_red + dispersionSpan) */
  baseIndex: number;
  /** Show surface normals at entry & exit points */
  showNormals: boolean;
}

export interface SpectralRayPath {
  color: string;
  label: string;
  n: number;
  criticalDeg: number;
  r1Deg: number;
  i2Deg: number;
  emergentDeg: number | null; // null if total internal reflection at 2nd face
  totalDeviationDeg: number | null;
  isTIR: boolean;
  points: Array<{ x: number; y: number }>;
}

export interface PrismDispersionTelemetry {
  mode: PrismMode;
  incidenceDeg: number;
  redN: number;
  violetN: number;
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
