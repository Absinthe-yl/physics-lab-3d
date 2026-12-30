import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type LightColorPreset = 'red' | 'green' | 'violet' | 'white';

export type DoubleSlitPresetId = 'oblique' | 'screen' | 'side';

export interface DoubleSlitConfig {
  lightPreset: LightColorPreset;
  /** Wavelength λ in nm (420 - 700 nm) */
  wavelengthNm: number;
  /** Double-slit separation d in mm (0.15 - 0.45 mm) */
  slitSepMm: number;
  /** Distance L from double slit to screen in m (0.60 - 1.40 m) */
  screenDistM: number;
  /** Single-slit misalignment angle relative to double slit (0° = parallel, >15° blurs fringes!) */
  slitMisalignDeg: number;
  /** Measurement head reticle crosshair position x in mm (-12 to +12 mm) */
  reticleXMm: number;
}

export interface DoubleSlitTelemetry {
  lightPreset: LightColorPreset;
  wavelengthNm: number;
  slitSepMm: number;
  screenDistM: number;
  slitMisalignDeg: number;
  fringeContrast: number;
  reticleXMm: number;
  /** Fringe spacing Δx = (L / d) λ in mm */
  fringeSpacingMm: number;
  /** Theoretical 5 Δx (from 1st to 6th bright fringe) in mm */
  fiveFringesMm: number;
}

export interface DoubleSlitLabels {
  slit: ProjectedPoint;
  screen: ProjectedPoint;
  distance: ProjectedPoint;
}

export const INITIAL_DOUBLE_SLIT_CONFIG: DoubleSlitConfig = {
  lightPreset: 'red',
  wavelengthNm: 650,
  slitSepMm: 0.25,
  screenDistM: 1.0,
  slitMisalignDeg: 0,
  reticleXMm: 0,
};

export const DOUBLE_SLIT_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'oblique',
    label: '立体视角',
    position: [-2.4, 3.4, 9.2],
    target: [0.4, 1.95, 0],
  },
  {
    id: 'screen',
    label: '测量头正视',
    position: [-0.95, 2.05, 0.0],
    target: [2.2, 2.05, 0],
  },
  {
    id: 'side',
    label: '侧面正视',
    position: [0.2, 2.1, 10.6],
    target: [0.2, 1.95, 0],
  },
];
