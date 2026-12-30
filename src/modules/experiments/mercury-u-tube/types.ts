import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type MercuryUTubePresetId = 'front' | 'oblique' | 'meniscus';

export interface MercuryUTubeConfig {
  /** Gas temperature T in K (240 - 420 K, initial 300 K) */
  temperatureK: number;
  /** Extra mercury added to right open arm in cm (-10 to +24 cm) */
  addedHgCm: number;
  /** Tilt angle θ from vertical in degrees (0° - 60°) */
  tiltDeg: number;
}

export interface MercuryUTubeTelemetry {
  temperatureK: number;
  tiltDeg: number;
  addedHgCm: number;
  gasLengthCm: number;
  leftHgHeightCm: number;
  rightHgHeightCm: number;
  /** Δh = rightHgHeight - leftHgHeight (cm along tube) */
  deltaHCm: number;
  /** Effective vertical height difference Δh cosθ (cm) */
  effectiveDeltaHCm: number;
  gasPressureCmHg: number;
  gasPressureKpa: number;
}

export interface MercuryUTubeLabels {
  gasChamber: ProjectedPoint;
  deltaH: ProjectedPoint;
  tiltHandle: ProjectedPoint;
}

export const ATM_CMHG = 76.0;
export const TUBE_ARM_HEIGHT_CM = 44.0;
export const INIT_GAS_LEN_CM = 20.0;
export const INIT_TEMP_K = 300.0;

export const INITIAL_MERCURY_UTUBE_CONFIG: MercuryUTubeConfig = {
  temperatureK: 300,
  addedHgCm: 10,
  tiltDeg: 0,
};

export const MERCURY_UTUBE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 2.35, 9.6],
    target: [0, 2.25, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [5.2, 4.1, 8.2],
    target: [0, 2.2, 0],
  },
  {
    id: 'meniscus',
    label: '液面特写',
    position: [0.2, 2.55, 5.2],
    target: [0.0, 2.45, 0],
  },
];
