import { CameraPresetConfig } from '../../../core/types';

export type DecayMode = 'alpha' | 'beta';

export type ScaleMode = 'schematic' | 'linear';

export type CloudChamberCameraPresetId = 'overview' | 'top' | 'origin' | 'side';

export interface CloudChamberParams {
  /** Decay mode: alpha (externally tangent) or beta (internally tangent) */
  mode: DecayMode;
  /** Visual radius scaling: schematic (readable 4:1 / 5:1) or linear (exact Z1/Z2 slider) */
  scaleMode: ScaleMode;
  /** Adjustable daughter-to-emitted charge ratio Z1 / |Z2| when in linear mode (2..12) */
  customChargeRatio: number;
  /** Magnetic field strength B / B0 (0.75..1.80) */
  bField: number;
}

export const DEFAULT_CLOUD_CHAMBER_PARAMS: CloudChamberParams = {
  mode: 'alpha',
  scaleMode: 'schematic',
  customChargeRatio: 4,
  bField: 1.0,
};

export const TIMELINE_DURATION = 6.0;
export const CHAMBER_RADIUS = 4.2;
export const DECAY_PLANE_Y = 1.25;

export interface DecayNuclideSpec {
  mode: DecayMode;
  modeLabel: string;
  tangentLabel: string;
  parentSymbol: string;
  daughterSymbol: string;
  lightSymbol: string;
  equation: string;
  essenceNote?: string;
  daughterCharge: number; // +Z_daughter in units of e
  lightCharge: number; // +2 for alpha, -1 for beta
  daughterMass: number; // mass number A
  lightMass: number;
  exactRadiusRatio: number; // |q_daughter / q_light|
  schematicRatio: number; // clean visual ratio for classroom legibility
}

export const DECAY_SPECS: Record<DecayMode, DecayNuclideSpec> = {
  alpha: {
    mode: 'alpha',
    modeLabel: 'α 衰变',
    tangentLabel: '外切圆',
    parentSymbol: '²³⁸₉₂U',
    daughterSymbol: '²³⁴₉₀Th',
    lightSymbol: '⁴₂He',
    equation: '²³⁸₉₂U → ²³⁴₉₀Th + ⁴₂He',
    daughterCharge: 90,
    lightCharge: 2,
    daughterMass: 234,
    lightMass: 4,
    exactRadiusRatio: 45,
    schematicRatio: 4,
  },
  beta: {
    mode: 'beta',
    modeLabel: 'β 衰变',
    tangentLabel: '内切圆',
    parentSymbol: '²³⁴₉₀Th',
    daughterSymbol: '²³⁴₉₁Pa',
    lightSymbol: '⁰₋₁e',
    equation: '²³⁴₉₀Th → ²³⁴₉₁Pa + ⁰₋₁e',
    essenceNote: '¹₀n → ¹₁H + ⁰₋₁e',
    daughterCharge: 91,
    lightCharge: -1,
    daughterMass: 234,
    lightMass: 0.00055,
    exactRadiusRatio: 91,
    schematicRatio: 5,
  },
};

export interface CloudChamberDerived {
  spec: DecayNuclideSpec;
  /** Visual radius ratio drawn in 3D */
  displayRatio: number;
  /** True theoretical radius ratio R_light / R_heavy */
  theoreticalRatio: number;
  /** 3D world radius of light particle (alpha or beta) */
  rLight: number;
  /** 3D world radius of heavy daughter nucleus */
  rHeavy: number;
  /** Circle center X for light particle (always > 0) */
  centerLightX: number;
  /** Circle center X for heavy daughter (alpha: < 0, beta: > 0) */
  centerHeavyX: number;
  /** Initial velocity Z direction (+1 or -1) for light particle */
  lightInitDirZ: number;
  /** Initial velocity Z direction (+1 or -1) for heavy daughter (always opposite to light) */
  heavyInitDirZ: number;
  /** Lorentz force initial X direction (+1 or -1) for light particle */
  lightForceDirX: number;
  /** Lorentz force initial X direction (+1 or -1) for heavy daughter */
  heavyForceDirX: number;
}

export interface ParticleState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  fx: number;
  fz: number;
  angleRad: number;
}

export interface CloudChamberSimState {
  t: number;
  decayed: boolean;
  decayFlash: number;
  progress: number;
  light: ParticleState;
  heavy: ParticleState;
}

export const CLOUD_CHAMBER_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'overview',
    label: '全景',
    position: [0.0, 9.2, 14.6],
    target: [0.0, 0.55, 0.2],
  },
  {
    id: 'top',
    label: '俯视双圆',
    position: [0.0, 14.4, 1.1],
    target: [0.45, 1.15, 0.0],
  },
  {
    id: 'origin',
    label: '衰变切点',
    position: [0.9, 4.1, 5.8],
    target: [0.35, 1.2, 0.0],
  },
  {
    id: 'side',
    label: '侧视磁场',
    position: [10.4, 3.8, 6.8],
    target: [0.0, 1.25, 0.0],
  },
];
