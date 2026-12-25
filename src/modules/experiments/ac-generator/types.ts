import { CameraPresetConfig } from '../../../core/types';

export type AcGeneratorCameraPresetId = 'angle' | 'front' | 'end';

export interface AcGeneratorConfig {
  /** Number of coil turns N */
  turnsN: number;
  /** Uniform magnetic flux density B (T) */
  fieldB: number;
  /** Coil area S (m²) */
  areaS: number;
  /** Angular velocity ω (rad/s) */
  omega: number;
  /** Total circuit resistance R (Ω) */
  resistanceR: number;
  /** Show 3D current arrows (I), velocity arrows (v), and magnetic field lines (B) */
  showVectors: boolean;
  /** Show translucent Neutral Plane (中性面) reference sheet */
  showNeutralPlane: boolean;
}

export interface AcGeneratorTelemetry {
  /** Elapsed simulation time t (s), wrapped in [0, 2T] for timeline display */
  time: number;
  /** Period T = 2π / ω (s) */
  period: number;
  /** Frequency f = ω / (2π) (Hz) */
  frequency: number;
  /** Continuous phase angle θ = ωt (rad) */
  thetaRad: number;
  /** Wrapped angle in [0, 360) degrees */
  thetaDeg: number;
  /** Maximum magnetic flux per turn Φ_m = B S (Wb) */
  phiMax: number;
  /** Instantaneous magnetic flux Φ(t) = B S cos(θ) (Wb) */
  phi: number;
  /** Peak EMF E_m = N B S ω (V) */
  emfMax: number;
  /** Effective (RMS) EMF E = E_m / √2 (V) */
  emfEff: number;
  /** Instantaneous EMF e(t) = E_m sin(θ) (V) */
  emf: number;
  /** Peak current I_m = E_m / R (A) */
  currentMax: number;
  /** Effective (RMS) current I = I_m / √2 (A) */
  currentEff: number;
  /** Instantaneous current i(t) = e(t) / R (A) */
  current: number;
  /** True when coil is crossing Neutral Plane (θ ≈ 0° or 180°) */
  atNeutralPlane: boolean;
  /** True when coil is parallel to B (θ ≈ 90° or 270°) */
  atParallelPlane: boolean;
  /** Current direction: 1 (a→b→c→d), -1 (d→c→b→a), 0 (neutral plane reversal) */
  currentDir: 1 | -1 | 0;
}

export const INITIAL_AC_GENERATOR_CONFIG: AcGeneratorConfig = {
  turnsN: 50,
  fieldB: 0.5,
  areaS: 0.04,
  omega: 2 * Math.PI,
  resistanceR: 2.0,
  showVectors: true,
  showNeutralPlane: true,
};

/** Full-scale deflection of the center-zero analog galvanometer (±6 A) */
export const GALVANOMETER_MAX_SCALE_A = 6;

export const AC_GENERATOR_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'angle',
    label: '三维斜视',
    position: [5.4, 4.9, 9.8],
    target: [0.35, 2.0, 0.15],
  },
  {
    id: 'front',
    label: '正视线圈',
    position: [0.25, 2.65, 10.6],
    target: [0.25, 2.05, 0.0],
  },
  {
    id: 'end',
    label: '端面看角度',
    position: [0.0, 2.35, 6.2],
    target: [0.0, 2.35, -0.55],
  },
];
