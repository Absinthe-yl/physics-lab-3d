import { CameraPresetConfig } from '../../../core/types';

export type HallCameraPresetId = 'front' | 'carrier' | 'top';

export type CarrierType = 'electron' | 'positive';

export type MagneticDir = 'down' | 'up';

export interface HallEffectConfig {
  /** Charge carrier type: 'electron' (-e) or 'positive' (+q) */
  carrierType: CarrierType;
  /** Magnetic field magnitude B (T), 0 .. 1.0 */
  magneticFieldT: number;
  /** Magnetic field direction: 'down' (-Y) or 'up' (+Y) */
  magneticDir: MagneticDir;
  /** Conventional current I (A) flowing along +X, 0 .. 5.0 */
  currentA: number;
  /** Hall slab vertical thickness d (mm) along B, 1.0 .. 4.0 */
  thicknessMm: number;
  /** Show 3D Lorentz & Hall electric force vectors on the hero carrier */
  showForces: boolean;
}

export interface HallEffectTelemetry {
  /** Signed Hall voltage U_MN = phi_M (front +Z) - phi_N (back -Z) in mV */
  uHallMv: number;
  /** Signed Hall voltage U_MN in V */
  uHallV: number;
  /** Absolute Hall voltage |U_H| in mV */
  absUHallMv: number;
  /** Carrier drift speed v = I / (n q b d) in m/s */
  driftSpeedMs: number;
  /** Drift direction along X: -1 for electrons, +1 for positive ions */
  driftDirX: -1 | 1;
  /** Lorentz force direction along Z: -1 (back N) or +1 (front M) */
  lorentzDirZ: -1 | 1;
  /** Balancing Hall electric force direction along Z (opposite to lorentzDirZ) */
  electricDirZ: -1 | 1;
  /** Hall electric field magnitude E_H = |U_H| / b in V/m */
  hallFieldVm: number;
  /** Lorentz force magnitude F_B = q v B in 10^-19 N */
  lorentzForce1e19N: number;
  /** Front face M (+Z) accumulated charge sign */
  frontSign: '+' | '-' | '0';
  /** Back face N (-Z) accumulated charge sign */
  backSign: '+' | '-' | '0';
  /** Cross-sectional area S = b * d in mm^2 */
  crossSectionMm2: number;
  /** Hall coefficient R_H = 1 / (n q) in 10^-5 m^3/C (signed) */
  hallCoeff1e5: number;
  /** Normalized field strength 0..1 for visual scaling */
  fieldStrengthRatio: number;
}

export const ELEMENTARY_CHARGE_C = 1.6e-19;
/** Semiconductor Hall slab carrier density n = 2.5 x 10^23 m^-3 */
export const CARRIER_DENSITY_M3 = 2.5e23;
/** Fixed slab width b (front-to-back along Z) in mm */
export const HALL_SLAB_WIDTH_MM = 10.0;
/** Fixed slab length a (left-to-right along X) in mm */
export const HALL_SLAB_LENGTH_MM = 30.0;

export const HALL_MIN_B_T = 0;
export const HALL_MAX_B_T = 1.0;
export const HALL_MIN_I_A = 0;
export const HALL_MAX_I_A = 5.0;
export const HALL_MIN_D_MM = 1.0;
export const HALL_MAX_D_MM = 4.0;

export const INITIAL_HALL_CONFIG: HallEffectConfig = {
  carrierType: 'electron',
  magneticFieldT: 0.5,
  magneticDir: 'down',
  currentA: 2.0,
  thicknessMm: 2.0,
  showForces: true,
};

export const HALL_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.55, 5.2, 11.4],
    target: [0.35, 2.25, 0],
  },
  {
    id: 'carrier',
    label: '载流子特写',
    position: [-0.35, 3.85, 5.1],
    target: [-0.35, 2.45, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [-0.1, 11.8, 1.35],
    target: [0.25, 2.3, 0],
  },
];
