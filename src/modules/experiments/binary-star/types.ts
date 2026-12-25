import { CameraPresetConfig } from '../../../core/types';

export type BinaryStarCameraPresetId = 'oblique' | 'top' | 'com';

export interface BinaryStarConfig {
  /** Star A mass m1 (solar masses) */
  m1: number;
  /** Star B mass m2 (solar masses) */
  m2: number;
  /** Fixed separation between Star A and Star B, L (AU) */
  separationL: number;
  /** Whether orbital animation is running */
  playing: boolean;
  /** Playback speed multiplier */
  timeScale: 0.5 | 1 | 2;
  /** Show 3D sculpted mutual gravity F and tangent velocity v1, v2 vectors */
  showVectors: boolean;
}

export interface BinaryStarTelemetry {
  /** Mass ratio k = m1 / m2 */
  massRatio: number;
  /** Total mass M = m1 + m2 (M☉) */
  totalMass: number;
  /** Orbital radius of Star A around O, r1 (AU) */
  r1: number;
  /** Orbital radius of Star B around O, r2 (AU) */
  r2: number;
  /** Identical angular velocity ω (rad/yr) */
  omega: number;
  /** Identical orbital period T = 2π / ω (yr) */
  period: number;
  /** Linear speed of Star A, v1 = ω r1 (AU/yr) */
  v1: number;
  /** Linear speed of Star B, v2 = ω r2 (AU/yr) */
  v2: number;
  /** Centripetal acceleration of Star A, a1 = ω² r1 (AU/yr²) */
  a1: number;
  /** Centripetal acceleration of Star B, a2 = ω² r2 (AU/yr²) */
  a2: number;
  /** Mutual gravitational force magnitude F = G m1 m2 / L² (M☉ AU/yr²) */
  forceF: number;
  /** Product m1 * r1 (M☉ AU) */
  m1r1: number;
  /** Product m2 * r2 (M☉ AU) */
  m2r2: number;
  /** Formula check value ω²L³ / G (M☉), strictly equals m1 + m2 */
  totalMassFromLaw: number;
}

export const MIN_MASS = 0.5;
export const MAX_MASS = 4.0;
export const MIN_MASS_RATIO = 0.25;
export const MAX_MASS_RATIO = 4.0;
export const MIN_SEPARATION_L = 2.0;
export const MAX_SEPARATION_L = 6.0;

/**
 * Exact astronomical gravitational constant in (AU, M☉, yr) units:
 * G = 4π² AU³ / (M☉ yr²), yielding Kepler's third law T² = L³ / (m1 + m2).
 */
export const G_ASTRO = 4 * Math.PI * Math.PI;

export const INITIAL_BINARY_STAR_CONFIG: BinaryStarConfig = {
  m1: 2.0,
  m2: 1.0,
  separationL: 4.0,
  playing: true,
  timeScale: 1,
  showVectors: true,
};

export const BINARY_STAR_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'oblique',
    label: '斜视全景',
    position: [0, 9.6, 15.8],
    target: [0, 0.35, 0],
  },
  {
    id: 'top',
    label: '俯视轨道',
    position: [0, 16.5, 0.01],
    target: [0, 0.85, 0],
  },
  {
    id: 'com',
    label: '质心特写',
    position: [3.2, 4.4, 6.2],
    target: [0, 1.05, 0],
  },
];
