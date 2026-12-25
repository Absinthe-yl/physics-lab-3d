import { CameraPresetConfig } from '../../../core/types';

export type LightMode = 'monochromatic' | 'white';

export type NewtonsRingsCameraPresetId = 'top' | 'oblique' | 'side';

export interface NewtonsRingsConfig {
  /** Monochromatic wavelength in nm (400 - 700 nm) */
  wavelengthNm: number;
  /** Plano-convex lens curvature radius R in meters (0.8 - 3.0 m) */
  curvatureRadiusM: number;
  /** Central air-gap lift e0 in nm (0 - 1500 nm) controlled by dragging the upper lens */
  airGapNm: number;
  /** Single wavelength vs white-light rainbow Newton rings */
  lightMode: LightMode;
  /** Medium refractive index n (1.00 = air, 1.33 = water) */
  refractiveIndex: number;
  /** Whether to display incident/reflected light beams */
  showRays: boolean;
}

export interface NewtonsRingsTelemetry {
  wavelengthNm: number;
  curvatureRadiusM: number;
  airGapNm: number;
  refractiveIndex: number;
  /** Standard contact dark ring radii r_k = sqrt(k R lambda / n) in mm for k = 1, 2, 3 */
  darkRadiiMm: [number, number, number];
  /** Live center relative intensity I(0) in [0, 1] */
  centerIntensity: number;
  /** Center spot classification */
  centerState: '暗斑' | '亮斑' | '过渡';
  /** Number of fringes shifted inward due to air-gap lift e0 */
  shiftedFringes: number;
  /** Exact spectral hex color for monochromatic wavelength */
  spectralHex: string;
  /** Chinese color name for current wavelength */
  spectralName: string;
}

export const WAVELENGTH_MIN_NM = 400;
export const WAVELENGTH_MAX_NM = 700;
export const CURVATURE_MIN_M = 0.8;
export const CURVATURE_MAX_M = 3.0;
export const AIR_GAP_MIN_NM = 0;
export const AIR_GAP_MAX_NM = 1500;
/** Physical radius of the circular optical interference aperture in mm */
export const OPTICAL_APERTURE_RADIUS_MM = 3.5;

export const INITIAL_NEWTONS_RINGS_CONFIG: NewtonsRingsConfig = {
  wavelengthNm: 589,
  curvatureRadiusM: 1.5,
  airGapNm: 0,
  lightMode: 'monochromatic',
  refractiveIndex: 1.0,
  showRays: true,
};

export const NEWTONS_RINGS_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'top',
    label: '俯视环纹',
    position: [0, 8.6, 0.35],
    target: [0, 0.72, 0],
  },
  {
    id: 'oblique',
    label: '三维斜视',
    position: [6.2, 5.8, 7.2],
    target: [-0.2, 1.9, 0],
  },
  {
    id: 'side',
    label: '侧面光路',
    position: [0.25, 2.05, 8.6],
    target: [-0.35, 1.85, 0],
  },
];
