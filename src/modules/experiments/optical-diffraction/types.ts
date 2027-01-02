import { CameraPresetConfig } from '../../../core/types';

export type DiffractionMode = 'slit' | 'pinhole' | 'disc';

export type DiffractionCameraPresetId = 'oblique' | 'screen' | 'aperture';

export interface OpticalDiffractionConfig {
  mode: DiffractionMode;
  /** Monochromatic laser wavelength in nm (400 - 700 nm) */
  wavelengthNm: number;
  /** Aperture / obstacle characteristic size d in mm (slit width, pinhole diameter, or disc diameter) */
  apertureMm: number;
  /** Distance L from aperture carriage to viewing screen in meters (0.60 - 1.40 m) */
  screenDistanceM: number;
  /** Whether to render the translucent laser beam and diffracted light cone */
  showRays: boolean;
}

export interface OpticalDiffractionTelemetry {
  mode: DiffractionMode;
  wavelengthNm: number;
  apertureMm: number;
  screenDistanceM: number;
  /** Slit: central bright fringe width Δx₀ = 2 L λ / d (mm) */
  centralFringeWidthMm: number;
  /** Slit: secondary fringe spacing Δx = L λ / d (mm) */
  secondaryFringeWidthMm: number;
  /** Pinhole: Airy disc first dark ring radius r₁ = 1.22 L λ / d (mm) */
  airyRadiusMm: number;
  /** Disc: central Poisson spot first dark ring radius r₀ = 0.765 L λ / d (mm) */
  poissonSpotRadiusMm: number;
  /** Disc: geometric shadow radius on the screen (mm) */
  discShadowRadiusMm: number;
  /** Current viewing screen half-span in mm for reticle & SVG curve */
  screenHalfSpanMm: number;
  /** Exact spectral hex color */
  spectralHex: string;
  /** Chinese spectral color name */
  spectralName: string;
}

export const WAVELENGTH_MIN_NM = 400;
export const WAVELENGTH_MAX_NM = 700;

export const SCREEN_DISTANCE_MIN_M = 0.6;
export const SCREEN_DISTANCE_MAX_M = 1.4;

export const BENCH_LENGTH_M = 1.5;

export interface ApertureRange {
  minMm: number;
  maxMm: number;
  defaultMm: number;
  stepMm: number;
  label: string;
}

export const APERTURE_RANGES: Record<DiffractionMode, ApertureRange> = {
  slit: {
    minMm: 0.08,
    maxMm: 0.4,
    defaultMm: 0.16,
    stepMm: 0.01,
    label: '缝宽 d',
  },
  pinhole: {
    minMm: 0.15,
    maxMm: 0.6,
    defaultMm: 0.3,
    stepMm: 0.01,
    label: '孔径 d',
  },
  disc: {
    minMm: 0.3,
    maxMm: 1.0,
    defaultMm: 0.6,
    stepMm: 0.02,
    label: '盘径 d',
  },
};

export const INITIAL_OPTICAL_DIFFRACTION_CONFIG: OpticalDiffractionConfig = {
  mode: 'slit',
  wavelengthNm: 633,
  apertureMm: 0.16,
  screenDistanceM: 1.0,
  showRays: true,
};

export const DIFFRACTION_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'oblique',
    label: '三维全景',
    position: [-2.4, 3.6, 11.4],
    target: [0.0, 1.48, 0],
  },
  {
    id: 'screen',
    label: '正视光屏',
    position: [0.35, 2.0, 3.6],
    target: [4.45, 1.85, 0],
    minHorizontalHalfSpan: 1.55,
  },
  {
    id: 'aperture',
    label: '微距狭缝',
    position: [-1.1, 2.25, 4.15],
    target: [-1.45, 1.82, 0],
    minHorizontalHalfSpan: 1.2,
  },
];
