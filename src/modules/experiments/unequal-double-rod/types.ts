import { CameraPresetConfig } from '../../../core/types';

export type DoubleRodMode = 'no-force' | 'constant-force';
export type DoubleRodCameraPresetId = 'iso' | 'top' | 'front' | 'step';

export const DOUBLE_ROD_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'iso',
    label: '斜视',
    position: [0.3, 10.2, 15.4],
    target: [0, 0.55, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0, 16.4, 0.8],
    target: [0, 0.55, 0],
  },
  {
    id: 'front',
    label: '正视',
    position: [0, 3.0, 16.4],
    target: [0, 0.85, 0],
  },
  {
    id: 'step',
    label: '台阶',
    position: [-1.4, 5.4, 6.6],
    target: [-0.2, 0.65, 0],
  },
];

export interface DoubleRodConfig {
  mode: DoubleRodMode;
  /** Uniform magnetic field B (T), pointing vertically downward */
  magneticB: number;
  /** Left rail width L1 (m) */
  L1: number;
  /** Right rail width L2 (m) */
  L2: number;
  /** Mass of rod 1 (kg) */
  m1: number;
  /** Mass of rod 2 (kg) */
  m2: number;
  /** Resistance of rod 1 (ohm) */
  R1: number;
  /** Resistance of rod 2 (ohm) */
  R2: number;
  /** Initial rightward velocity of rod 1 in no-force mode (m/s) */
  v0: number;
  /** Constant rightward pulling force on rod 2 in constant-force mode (N) */
  pullForce: number;
  /** Show 3D velocity & Ampère force vectors */
  showVectors: boolean;
  /** Show 3D magnetic field arrows */
  showField: boolean;
}

export interface DoubleRodSnapshot {
  t: number;
  duration: number;
  tau: number;
  x1: number;
  x2: number;
  v1: number;
  v2: number;
  a1: number;
  a2: number;
  /** Induced EMF E1 = B L1 v1 (V) */
  emf1: number;
  /** Induced EMF E2 = B L2 v2 (V) */
  emf2: number;
  /** Loop EMF E = B(L1 v1 - L2 v2) (V) */
  emfNet: number;
  /** Clockwise loop current I (A); positive = rod1 -z, rod2 +z */
  currentA: number;
  /** Ampère force on rod 1 along +x (N) */
  ampere1N: number;
  /** Ampère force on rod 2 along +x (N) */
  ampere2N: number;
  /** External force on rod 2 along +x (N) */
  extForce2N: number;
  /** Cumulative charge passed q(t) (C) */
  chargeC: number;
  /** Cumulative Joule heat Q(t) (J) */
  heatJ: number;
  /** Kinetic energy of rod 1 + rod 2 (J) */
  kineticJ: number;
  /** Total momentum p1 + p2 (kg m/s) */
  totalMomentum: number;
  /** Weighted invariant m1 L2 v1 + m2 L1 v2 */
  weightedMomentum: number;
  /** Steady-state targets */
  v1Steady: number;
  v2Steady: number;
  a1Steady: number;
  a2Steady: number;
  iSteady: number;
  isSteady: boolean;
}

export const INITIAL_DOUBLE_ROD_CONFIG: DoubleRodConfig = {
  mode: 'no-force',
  magneticB: 1.0,
  L1: 1.0,
  L2: 0.5,
  m1: 1.0,
  m2: 1.0,
  R1: 0.5,
  R2: 0.5,
  v0: 5.0,
  pullForce: 2.5,
  showVectors: true,
  showField: true,
};
