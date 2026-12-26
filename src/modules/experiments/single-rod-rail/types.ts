import { CameraPresetConfig } from '../../../core/types';

export type SingleRodMode = 'resistor' | 'capacitor-force' | 'capacitor-discharge';
export type SingleRodCameraPresetId = 'iso' | 'top' | 'front' | 'left-end';

export const SINGLE_ROD_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'iso',
    label: '斜视',
    position: [0.6, 8.8, 13.6],
    target: [0, 0.55, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0, 15.2, 0.7],
    target: [0, 0.55, 0],
  },
  {
    id: 'front',
    label: '正视',
    position: [0, 2.8, 14.8],
    target: [0, 0.85, 0],
  },
  {
    id: 'left-end',
    label: '电路端',
    position: [-8.2, 4.6, 6.2],
    target: [-5.2, 0.85, 0],
  },
];

export const SINGLE_ROD_MODE_LABELS: Record<SingleRodMode, string> = {
  resistor: '单棒 + 电阻',
  'capacitor-force': '单棒 + 电容 (恒力)',
  'capacitor-discharge': '单棒 + 电容 (放电)',
};

export interface SingleRodConfig {
  mode: SingleRodMode;
  /** Uniform vertical downward magnetic field B (T) */
  magneticB: number;
  /** Parallel rail width L (m) */
  railWidth: number;
  /** Conducting rod mass m (kg) */
  rodMass: number;
  /** Loop resistance R (ohm) in resistor mode */
  resistance: number;
  /** Initial rightward velocity v0 (m/s) in resistor mode */
  v0: number;
  /** Capacitance C (F) in capacitor modes */
  capacitance: number;
  /** Constant rightward pulling force F (N) in capacitor-force mode */
  pullForce: number;
  /** Pre-charged capacitor voltage E (V) in capacitor-discharge mode */
  sourceVoltage: number;
  /** Show 3D velocity & force vectors */
  showVectors: boolean;
  /** Show 3D magnetic field arrows */
  showField: boolean;
}

export interface SingleRodSnapshot {
  mode: SingleRodMode;
  t: number;
  duration: number;
  /** Characteristic time constant tau (s); 0 for constant-acceleration mode */
  tau: number;
  /** Rod displacement x(t) (m) */
  x: number;
  /** Rod velocity v(t) (m/s) */
  v: number;
  /** Rod acceleration a(t) (m/s^2) */
  a: number;
  /** Induced EMF E_ind = B L v (V) */
  emf: number;
  /**
   * Signed loop current I (A).
   * Positive (+): counter-clockwise viewed from above (rod +z -> -z, Ampère force leftward -x).
   * Negative (-): clockwise viewed from above (rod -z -> +z, Ampère force rightward +x).
   */
  currentA: number;
  /** Ampère force along +x (N): F_A = -B L I */
  ampereN: number;
  /** External rightward force F (N) */
  extForceN: number;
  /** Capacitor voltage U_C (V); 0 in resistor mode */
  capVoltageV: number;
  /**
   * Charge metric q (C):
   * - resistor: cumulative charge passed q(t)
   * - capacitor-force: charge stored on capacitor C U_C(t)
   * - capacitor-discharge: charge discharged Delta q(t) = C (E - U_C(t))
   */
  chargeC: number;
  /** Remaining charge on capacitor Q_C = C U_C (C) */
  capChargeC: number;
  /** Rod kinetic energy E_k = 0.5 m v^2 (J) */
  kineticJ: number;
  /** Capacitor electrostatic energy E_C = 0.5 C U_C^2 (J) */
  capEnergyJ: number;
  /** Cumulative Joule heat Q (J) */
  heatJ: number;
  /** External force work W_F = F x (J) */
  workExtJ: number;
  /** Analytical reference targets */
  xMax: number;
  qMax: number;
  vSteady: number;
  aConst: number;
  iConst: number;
}

export const INITIAL_SINGLE_ROD_CONFIG: SingleRodConfig = {
  mode: 'resistor',
  magneticB: 1.0,
  railWidth: 1.0,
  rodMass: 0.5,
  resistance: 2.0,
  v0: 4.0,
  capacitance: 0.5,
  pullForce: 4.0,
  sourceVoltage: 6.0,
  showVectors: true,
  showField: true,
};
