import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type ExperimentMode = 'cyclotron' | 'mass-spec';

export type CyclotronParticleId = 'proton' | 'deuteron' | 'alpha';

export interface ParticleSpecies {
  id: CyclotronParticleId;
  symbol: string;
  name: string;
  massNumber: number; // A (in proton mass units)
  chargeNumber: number; // Z (in elementary charge units)
  colorHex: string;
}

export const CYCLOTRON_PARTICLES: ParticleSpecies[] = [
  {
    id: 'proton',
    symbol: '¹H⁺',
    name: '质子',
    massNumber: 1,
    chargeNumber: 1,
    colorHex: '#f43f5e',
  },
  {
    id: 'deuteron',
    symbol: '²H⁺',
    name: '氘核',
    massNumber: 2,
    chargeNumber: 1,
    colorHex: '#f59e0b',
  },
  {
    id: 'alpha',
    symbol: '⁴He²⁺',
    name: 'α粒子',
    massNumber: 4,
    chargeNumber: 2,
    colorHex: '#3b82f6',
  },
];

export interface MassSpecIon {
  id: string;
  symbol: string;
  name: string;
  massNumber: number; // A
  chargeNumber: number; // Z
  colorHex: string;
}

export const MASS_SPEC_IONS: MassSpecIon[] = [
  {
    id: 'H1',
    symbol: '¹H⁺',
    name: '氕离子',
    massNumber: 1,
    chargeNumber: 1,
    colorHex: '#38bdf8',
  },
  {
    id: 'H2',
    symbol: '²H⁺',
    name: '氘离子',
    massNumber: 2,
    chargeNumber: 1,
    colorHex: '#34d399',
  },
  {
    id: 'He4',
    symbol: '⁴He⁺',
    name: '氦离子',
    massNumber: 4,
    chargeNumber: 1,
    colorHex: '#fb923c',
  },
];

export const CYCLOTRON_MIN_B = 0.5;
export const CYCLOTRON_MAX_B = 1.5;
export const CYCLOTRON_MIN_U_KV = 100;
export const CYCLOTRON_MAX_U_KV = 500;
export const CYCLOTRON_MIN_R_M = 0.12;
export const CYCLOTRON_MAX_R_M = 0.26;

export const MASS_SPEC_MIN_E_KVM = 20;
export const MASS_SPEC_MAX_E_KVM = 100;
export const MASS_SPEC_MIN_B1 = 0.1;
export const MASS_SPEC_MAX_B1 = 0.5;
export const MASS_SPEC_MIN_B2 = 0.06;
export const MASS_SPEC_MAX_B2 = 0.25;
export const MASS_SPEC_SCREEN_MAX_CM = 25;

export interface CyclotronMassSpecConfig {
  mode: ExperimentMode;
  // Cyclotron parameters
  particleId: CyclotronParticleId;
  cyclotronB: number; // Tesla
  cyclotronUKv: number; // kV
  cyclotronRM: number; // meters
  // Mass spectrometer parameters
  selectorEKvm: number; // kV/m
  selectorB1: number; // Tesla
  deflectB2: number; // Tesla
  probePosCm: number; // Interactive probe cursor on fluorescent screen (cm)
  showStrayBeams: boolean; // Show non-selected velocity particles deflecting in selector
  // Shared
  isPlaying: boolean;
  speedScale: number;
}

export const INITIAL_CONFIG: CyclotronMassSpecConfig = {
  mode: 'cyclotron',
  particleId: 'proton',
  cyclotronB: 1.0,
  cyclotronUKv: 200,
  cyclotronRM: 0.2,
  selectorEKvm: 50,
  selectorB1: 0.25,
  deflectB2: 0.12,
  probePosCm: 6.96,
  showStrayBeams: true,
  isPlaying: true,
  speedScale: 1.0,
};

export interface CyclotronOrbitStep {
  n: number; // 1-based acceleration count
  radiusM: number;
  centerZM: number; // Center Z in meters relative to D-box center
  startZM: number;
  endZM: number;
  side: 'right' | 'left'; // Which D-box this semicircle is in
  energyMev: number;
}

export interface CyclotronTelemetry {
  particle: ParticleSpecies;
  periodNs: number;
  frequencyMhz: number;
  maxEnergyMev: number;
  maxSpeedC: number; // Fraction of speed of light c
  totalAccelerations: number;
  currentStep: number;
  currentRadiusM: number;
  currentEnergyMev: number;
  electricDir: 1 | -1; // +1 toward +X (right), -1 toward -X (left)
  steps: CyclotronOrbitStep[];
  extracted: boolean;
}

export interface MassSpecIonResult {
  ion: MassSpecIon;
  radiusCm: number;
  diameterCm: number;
  inRange: boolean;
  specificChargeRatio: number; // (m/q) in units of (m_p / e)
}

export interface MassSpecTelemetry {
  selectedVelocityKms: number; // km/s (= 10^3 m/s)
  selectedVelocityMs: number; // m/s
  ions: MassSpecIonResult[];
  probePosCm: number;
  probeMassChargeUnit: number; // inferred (m/q) in units of (m_p / e)
  matchedIonSymbol: string | null;
}

export interface CombinedTelemetry {
  cyclotron: CyclotronTelemetry;
  massSpec: MassSpecTelemetry;
}

export type CameraPresetId = 'overview' | 'top' | 'closeup';

export const CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'overview',
    label: '默认视角',
    position: [0.6, 8.2, 10.6],
    target: [0, 0.9, -0.1],
  },
  {
    id: 'top',
    label: '俯视轨迹',
    position: [0, 13.4, 0.8],
    target: [0, 0.8, -0.1],
  },
  {
    id: 'closeup',
    label: '细节特写',
    position: [3.2, 4.4, 5.4],
    target: [0.2, 1.05, 0.0],
  },
];

export interface ProjectedLabels {
  mode: ExperimentMode;
  // Cyclotron labels
  cycFieldB: ProjectedPoint;
  cycFieldE: ProjectedPoint;
  cycRadius: ProjectedPoint;
  cycExit: ProjectedPoint;
  // Mass spectrometer labels
  msSelector: ProjectedPoint;
  msFieldB2: ProjectedPoint;
  msProbe: ProjectedPoint;
  msSpot0: ProjectedPoint;
  msSpot1: ProjectedPoint;
  msSpot2: ProjectedPoint;
}
