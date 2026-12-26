import { CameraPresetConfig } from '../../../core/types';

export type KeplerSimMode = 'combined' | 'magnetic-only';

export type KeplerCameraPresetId = 'overview' | 'top' | 'arc' | 'ellipse';

export interface KeplerFieldParams {
  mode: KeplerSimMode;
}

export const DEFAULT_KEPLER_PARAMS: KeplerFieldParams = {
  mode: 'combined',
};

export const SQRT3 = Math.sqrt(3);

// World mapping constants (1 y₀ = 1.0 world unit)
export const WORLD_SCALE = 1.0;
export const PHYS_X_MIN = -8.0;
export const PHYS_X_MAX = 2.4;
export const PHYS_Y_MIN = -4.8;
export const PHYS_Y_MAX = 4.4;
export const PLATE_W = PHYS_X_MAX - PHYS_X_MIN; // 10.4
export const PLATE_D = PHYS_Y_MAX - PHYS_Y_MIN; // 9.2
export const PHYS_CX = (PHYS_X_MIN + PHYS_X_MAX) / 2; // -2.8
export const PHYS_CY = (PHYS_Y_MIN + PHYS_Y_MAX) / 2; // -0.2
export const STAGE_TOP_Y = 0.52;
export const PARTICLE_Y = STAGE_TOP_Y + 0.16;

export const KEPLER_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'overview',
    label: '标准斜视',
    position: [1.2, 13.6, 14.4],
    target: [-0.2, 0.15, 0.75],
  },
  {
    id: 'top',
    label: '俯视平面',
    position: [-0.2, 20.4, 0.55],
    target: [-0.2, 0.52, 0.2],
  },
  {
    id: 'arc',
    label: '磁场圆弧',
    position: [2.8, 6.2, 6.2],
    target: [2.0, 0.55, -0.2],
  },
  {
    id: 'ellipse',
    label: '椭圆远点',
    position: [-3.4, 7.6, 8.2],
    target: [-1.8, 0.55, 0.6],
  },
];

export type KeplerPhase = 'arc' | 'ellipse' | 'straight';

export interface KeplerSimState {
  t: number;
  mode: KeplerSimMode;
  phase: KeplerPhase;
  phaseLabel: string;
  /** Position in dimensionless physics coordinates (units of y₀) */
  x: number;
  y: number;
  /** Velocity in dimensionless units (units of v₀ = kq / (By₀²)) */
  vx: number;
  vy: number;
  speed: number;
  /** Distance from O₁(-√3, 0) in units of y₀ */
  r: number;
  /** Lorentz force magnitude and components (units of kq² / y₀²) */
  fBx: number;
  fBy: number;
  fB: number;
  /** Coulomb force magnitude and components (units of kq² / y₀²) */
  fEx: number;
  fEy: number;
  fE: number;
  /** Eccentric anomaly E in [0, π] during ellipse phase, 0 otherwise */
  eccentricAnomaly: number;
  /** Whether particle has reached apogee A (combined mode) */
  atApogee: boolean;
  /** Progress along arc MN in [0, 1] */
  arcProgress: number;
  /** Progress along post-N path in [0, 1] */
  postProgress: number;
}

export interface KeplerSummary {
  mode: KeplerSimMode;
  /** Radius of arc MN in units of y₀ */
  radiusR: number;
  /** Speed on arc MN */
  vArc: number;
  /** Time spent on arc MN */
  tArc: number;
  /** Time spent after leaving N */
  tPost: number;
  /** Total simulation duration */
  totalDuration: number;
  /** Ellipse semi-major axis a, semi-minor axis b, focal distance c, eccentricity e */
  a: number;
  b: number;
  c: number;
  e: number;
  /** Key landmark coordinates in physics (x, y) */
  M: [number, number];
  N: [number, number];
  O1: [number, number];
  C: [number, number];
  A: [number, number];
  /** Unit velocity vector at N and A */
  uPerigee: [number, number];
  uPerp: [number, number];
  /** Apogee speed */
  vApogee: number;
}
