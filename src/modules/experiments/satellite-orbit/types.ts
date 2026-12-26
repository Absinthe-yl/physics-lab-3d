import { CameraPresetConfig } from '../../../core/types';

export type SatelliteMode = 'circular' | 'hohmann';

export type SatelliteCameraPresetId = 'iso' | 'top' | 'side';

export interface SatelliteConfig {
  mode: SatelliteMode;
  /** Active satellite orbital radius in circular mode (units of R地, 1.05..6.62) */
  rRatio: number;
  /** Low circular orbit radius in Hohmann mode (units of R地, 1.10..2.00) */
  hohmannR1: number;
  /** High circular orbit radius in Hohmann mode (units of R地, 2.40..6.62) */
  hohmannR2: number;
  /** Show 3D velocity & gravitational force vectors on active satellite */
  showVectors: boolean;
}

export interface SatelliteTelemetry {
  t: number;
  duration: number;
  rKm: number;
  altitudeKm: number;
  rRatio: number;
  speedKmS: number;
  periodMin: number;
  periodHour: number;
  accelMS2: number;
  omegaDegPerH: number;
  stageLabel: string;
  deltaV1: number;
  deltaV2: number;
  ekNorm: number;
  epNorm: number;
  eTotalNorm: number;
  /** Additional Hohmann reference speeds (km/s) */
  v1Circular: number;
  vPerigee: number;
  vApogee: number;
  v2Circular: number;
  transferHalfMin: number;
  burnPhase: 'none' | 'perigee' | 'apogee';
  tBurn1: number;
  tBurn2: number;
}

export const MIN_R_RATIO = 1.05;
export const MAX_R_RATIO = 6.62;
export const LEO_REF_RATIO = 1.08;
export const GEO_REF_RATIO = 6.62;

export const MIN_HOHMANN_R1 = 1.1;
export const MAX_HOHMANN_R1 = 2.0;
export const MIN_HOHMANN_R2 = 2.4;
export const MAX_HOHMANN_R2 = 6.62;

export const INITIAL_SATELLITE_CONFIG: SatelliteConfig = {
  mode: 'circular',
  rRatio: 2.2,
  hohmannR1: 1.2,
  hohmannR2: 3.8,
  showVectors: true,
};

export const SATELLITE_MODE_LABELS: Record<SatelliteMode, string> = {
  circular: '多轨道对比',
  hohmann: '霍曼变轨',
};

export const SATELLITE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'iso',
    label: '标准视角',
    position: [0.0, 10.6, 16.0],
    target: [0, 0.55, 0],
  },
  {
    id: 'top',
    label: '俯视轨道',
    position: [0.0, 15.8, 0.85],
    target: [0, 1.25, 0],
  },
  {
    id: 'side',
    label: '平视赤道',
    position: [12.4, 3.2, 6.2],
    target: [0, 1.35, 0],
  },
];
