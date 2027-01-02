import { CameraPresetConfig } from '../../../core/types';

export type DecayCameraPresetId = 'overview' | 'axial' | 'capacitor' | 'decay';

export type TimeScaleMode = 'synced' | 'realtime';

export interface DecayExamParams {
  /** Launch angle theta (degrees) of alpha particle above centerline */
  thetaDeg: number;
  /** Magnetic field strength ratio B / B0 (1.0 = exact wall tangency R = d/4) */
  bRatio: number;
  /** Electric field strength ratio E / E0 (1.0 = exact upper plate tangency y_max = d/2) */
  eRatio: number;
  /** Time visualization mode: synced slows alpha 45x so both tangencies unfold together */
  timeMode: TimeScaleMode;
}

export const DEFAULT_DECAY_PARAMS: DecayExamParams = {
  thetaDeg: 53,
  bRatio: 1.0,
  eRatio: 1.0,
  timeMode: 'synced',
};

/** Physical nuclear constants for U-238 -> Th-234 + He-4 */
export const U238_MASS = 238;
export const U238_CHARGE = 92;
export const TH234_MASS = 234;
export const TH234_CHARGE = 90;
export const ALPHA_MASS = 4;
export const ALPHA_CHARGE = 2;
export const SPEED_RATIO_ALPHA_TO_TH = TH234_MASS / ALPHA_MASS; // 58.5

/** Apparatus dimensions in units of d (d = 1.0 dimensionless length unit) */
export const CYLINDER_LENGTH_D = 2.6;
export const CAPACITOR_LENGTH_D = 2.4;

export interface SolvedDecaySummary {
  thetaRad: number;
  sinTheta: number;
  cosTheta: number;
  cotTheta: number;

  /** Daughter Th-234 cyclotron radius R in units of d (0.25 at bRatio = 1) */
  thRadiusD: number;
  /** Daughter Th-234 max radial distance from axis 2R in units of d (0.50 = cylinder wall) */
  thMaxRadialD: number;
  /** Daughter Th-234 helix pitch per full turn in units of d */
  thPitchD: number;
  /** Daughter Th-234 dimensionless cyclotron angular frequency omega1 (1.0 * bRatio) */
  thOmega: number;
  /** Daughter Th-234 dimensionless speed v1 (0.25 / sinTheta) */
  thSpeed: number;
  /** Daughter status inside cylinder */
  thStatus: 'tangent' | 'inside' | 'hit-wall';
  /** Phase angle phi = omega1 * t when Th hits wall or reaches first tangent point (rad) */
  thKeyPhaseRad: number;
  /** Dimensionless time (in normalized progress units) when Th reaches tangent/wall point */
  tThKey: number;
  /** x coordinate (in units of d, negative) of Th first tangent/wall point */
  thKeyXD: number;
  /** y, z coordinates (in units of d) of Th first tangent/wall point */
  thKeyYD: number;
  thKeyZD: number;
  /** Total dimensionless time for Th to traverse cylinder or hit wall */
  thEndTime: number;

  /** Alpha particle peak height y_max in units of d (0.50 at eRatio = 1) */
  alphaPeakYD: number;
  /** Alpha particle status in capacitor */
  alphaStatus: 'tangent' | 'below' | 'hit-plate';
  /** Horizontal x (in units of d) where alpha reaches peak or hits upper plate */
  alphaKeyXD: number;
  /** Real dimensionless time (in omega1*t units) for alpha to reach top/plate */
  alphaKeyRealT: number;
  /** Real dimensionless time for alpha to exit capacitor or hit a plate */
  alphaEndRealT: number;
  /** Timeline progress time when alpha reaches top/plate */
  tAlphaKey: number;
  /** Total timeline duration (s-equivalent animation units) */
  totalDuration: number;
  /** Visual slow-down factor applied to alpha in synced mode */
  syncedAlphaFactor: number;
}

export interface DecaySimState {
  /** Timeline coordinate (0 .. totalDuration) */
  t: number;
  /** Has decay occurred (t > 0) */
  decayed: boolean;
  /** Brief flash intensity right after decay (0..1) */
  decayFlash: number;

  /** Daughter Th-234 position in units of d (x <= 0) */
  thX: number;
  thY: number;
  thZ: number;
  /** Daughter velocity vector (normalized direction & speed in d/unit-t) */
  thVx: number;
  thVy: number;
  thVz: number;
  /** Daughter Lorentz force direction unit vector */
  thFx: number;
  thFy: number;
  thFz: number;
  /** Current radial distance from cylinder axis sqrt(y^2 + z^2) in units of d */
  thRadialD: number;
  /** Current helix rotation phase (rad) */
  thPhaseRad: number;
  thActive: boolean;
  thPhaseLabel: string;
  thReachedKey: boolean;

  /** Alpha He-4 position in units of d (x >= 0, z = 0) */
  alphaX: number;
  alphaY: number;
  /** Alpha velocity vector (in d/unit-t, scaled for display) */
  alphaVx: number;
  alphaVy: number;
  alphaActive: boolean;
  alphaPhaseLabel: string;
  alphaReachedKey: boolean;
}

export const DECAY_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'overview',
    label: '全景',
    position: [-0.2, 4.4, 15.2],
    target: [-0.2, 2.95, 0],
    minHorizontalHalfSpan: 5.2,
  },
  {
    id: 'axial',
    label: '筒内截面',
    position: [-12.6, 3.35, 1.45],
    target: [-2.4, 3.15, -0.35],
    minHorizontalHalfSpan: 2.4,
  },
  {
    id: 'capacitor',
    label: '电场抛物',
    position: [3.8, 3.55, 8.6],
    target: [3.8, 3.15, 0],
    minHorizontalHalfSpan: 3.0,
  },
  {
    id: 'decay',
    label: '衰变交界',
    position: [0.1, 3.85, 6.0],
    target: [0.0, 3.15, 0],
    minHorizontalHalfSpan: 2.2,
  },
];
