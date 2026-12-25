import { CameraPresetConfig } from '../../../core/types';

export type MolecularCameraPresetId = 'front' | 'closeup' | 'angle';

export type ForceRegime = 'repulsive' | 'equilibrium' | 'attractive';

export interface MolecularConfig {
  /** Intermolecular separation r / r0, range [0.82, 2.50], equilibrium at 1.00 */
  rRatio: number;
  /** Toggle 3D sculpted force arrows (F斥, F引, F合) */
  showForces: boolean;
  /** Whether molecule B is freely oscillating in the Lennard-Jones potential well */
  freeOscillation: boolean;
}

export interface MolecularTelemetry {
  /** Normalized separation r / r0 */
  rRatio: number;
  /** Radial velocity of molecule B in units of r0 / s */
  velocity: number;
  /** Repulsive force magnitude F斥 in units of ε / r0 (outward +x) */
  fRepulsive: number;
  /** Attractive force magnitude F引 in units of ε / r0 (inward -x) */
  fAttractive: number;
  /** Net molecular force F合 = F斥 - F引 in units of ε / r0 (>0 repulsive, <0 attractive) */
  fNet: number;
  /** Molecular potential energy Ep in units of ε (min -1 at r = r0, 0 as r -> ∞) */
  ep: number;
  /** Kinetic energy Ek of molecule B in units of ε */
  ek: number;
  /** Total mechanical energy E = Ep + Ek in units of ε */
  eTotal: number;
  /** Current force regime */
  regime: ForceRegime;
  /** Whether free oscillation is actively running */
  isOscillating: boolean;
}

export const R_MIN = 0.82;
export const R_MAX = 2.5;
export const R_EQ = 1.0;

/** Separation where attractive net force reaches its maximum: (13/7)^(1/6) ≈ 1.1087 r0 */
export const R_PEAK_ATTRACTION = Math.pow(13 / 7, 1 / 6);

/** Separation where Ep(r) = 0: (1/2)^(1/6) ≈ 0.8909 r0 */
export const R_ZERO_EP = Math.pow(0.5, 1 / 6);

export const INITIAL_MOLECULAR_CONFIG: MolecularConfig = {
  rRatio: 1.0,
  showForces: true,
  freeOscillation: false,
};

export const MOLECULAR_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 3.0, 14.2],
    target: [0, 1.95, 0],
  },
  {
    id: 'closeup',
    label: '力场特写',
    position: [-1.4, 2.75, 7.6],
    target: [-1.4, 2.15, 0],
  },
  {
    id: 'angle',
    label: '斜视',
    position: [6.4, 5.1, 11.8],
    target: [0, 1.95, 0],
  },
];
