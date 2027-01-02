import { CameraPresetConfig } from '../../../core/types';

export type ParallelGlassMode = 'ray' | 'pins';

export type ParallelGlassCameraPresetId = 'oblique' | 'top' | 'detail';

export interface MaterialPreset {
  id: string;
  label: string;
  shortName: string;
  n: number;
}

export interface ParallelGlassConfig {
  /** 'ray' for laser beam + lateral shift Δx; 'pins' for 4-pin sighting method */
  mode: ParallelGlassMode;
  /** Glass refractive index n in [1.33, 1.80] */
  refractiveIndex: number;
  /** Glass slab thickness d in cm [2.0, 6.0] */
  thicknessCm: number;
  /** Incident angle i in degrees [0, 75] */
  incidentAngleDeg: number;
  /** Classic Gaokao error: drawn lower boundary bb' shifted outward */
  boundaryShiftError: boolean;
}

export interface Vec2 {
  x: number;
  z: number;
}

export interface ParallelGlassTelemetry {
  mode: ParallelGlassMode;
  refractiveIndex: number;
  thicknessCm: number;
  incidentAngleDeg: number;
  refractedAngleDeg: number;
  exitAngleDeg: number;
  criticalAngleDeg: number;
  sinI: number;
  sinR: number;
  /** Horizontal shift along interface bb' in cm: d tan r */
  interfaceShiftCm: number;
  /** Exact perpendicular lateral shift in cm: d sin(i - r) / cos r */
  lateralShiftCm: number;
  materialName: string;
  /** Error analysis when boundary bb' is drawn shifted outward */
  boundaryShiftError: boolean;
  errorShiftCm: number;
  measuredRefractedDeg: number;
  measuredSinR: number;
  measuredN: number;
}

export const N_MIN = 1.33;
export const N_MAX = 1.8;
export const D_MIN_CM = 2.0;
export const D_MAX_CM = 6.0;
export const ANGLE_MIN_DEG = 0;
export const ANGLE_MAX_DEG = 75;

/** World-space scale: 1 cm = 0.55 world units */
export const CM_TO_WORLD = 0.55;
/** Outward misdrawn boundary shift for Gaokao error demo (cm) */
export const ERROR_BOUNDARY_SHIFT_CM = 0.72;

/** Board & paper world dimensions */
export const BOARD_W = 11.4;
export const BOARD_D = 9.0;
export const BOARD_H = 0.42;
export const PAPER_W = 10.2;
export const PAPER_D = 7.8;
export const PAPER_Y = BOARD_H + 0.006;

/** Rectangular glass slab fixed width & height in world units */
export const GLASS_W = 7.6;
export const GLASS_H = 0.88;
/** Incidence point O x-coordinate (slightly left so refracted ray centers nicely) */
export const ORIGIN_X = -0.9;
/** Orbit radius of directly draggable laser / P₁ handle around O */
export const HANDLE_RADIUS = 2.2;

export const MATERIAL_PRESETS: MaterialPreset[] = [
  { id: 'water', label: '水 1.33', shortName: '水', n: 1.33 },
  { id: 'crown', label: '冕牌玻璃 1.50', shortName: '冕牌玻璃', n: 1.5 },
  { id: 'flint', label: '火石玻璃 1.65', shortName: '火石玻璃', n: 1.65 },
];

export const INITIAL_PARALLEL_GLASS_CONFIG: ParallelGlassConfig = {
  mode: 'ray',
  refractiveIndex: 1.5,
  thicknessCm: 4.0,
  incidentAngleDeg: 45,
  boundaryShiftError: false,
};

export const PARALLEL_GLASS_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'oblique',
    label: '斜视实验台',
    position: [0.2, 9.2, 11.4],
    target: [0.1, 0.2, 0.45],
    minHorizontalHalfSpan: 6.4,
  },
  {
    id: 'top',
    label: '俯视图纸',
    position: [0.1, 11.8, 0.35],
    target: [0.1, 0.45, 0.05],
    minHorizontalHalfSpan: 5.6,
  },
  {
    id: 'detail',
    label: '侧移特写',
    position: [1.5, 4.2, 5.4],
    target: [0.6, 0.55, 0.9],
    minHorizontalHalfSpan: 3.8,
  },
];
