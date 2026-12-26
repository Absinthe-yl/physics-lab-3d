import { CameraPresetConfig } from '../../../core/types';

export type EnergyLevelN = 1 | 2 | 3 | 4 | 5 | 6;

export type ExcitationMode = 'photon' | 'electron';

export type SpectralSeries =
  | 'lyman'
  | 'balmer'
  | 'paschen'
  | 'brackett'
  | 'pfund'
  | 'ionization';

export interface LevelInfo {
  n: EnergyLevelN;
  energyEv: number;
  kineticEv: number;
  potentialEv: number;
  radiusNm: number;
  radiusRatio: number;
  speedRatio: number;
  periodRatio: number;
  visualRadius: number;
  angularSpeed: number;
  stateLabel: string;
}

export interface TransitionInfo {
  fromN: EnergyLevelN;
  toN: EnergyLevelN | 'inf';
  direction: 'emission' | 'absorption' | 'ionization';
  deltaE: number;
  wavelengthNm: number;
  series: SpectralSeries;
  seriesName: string;
  lineName: string;
  colorHex: string;
  colorName: string;
  isVisible: boolean;
  isUV: boolean;
  isIR: boolean;
}

export type ExcitationOutcome =
  | 'absorbed'
  | 'ionized'
  | 'rejected'
  | 'excited'
  | 'elastic';

export interface ExcitationResult {
  mode: ExcitationMode;
  inputEv: number;
  startN: EnergyLevelN;
  outcome: ExcitationOutcome;
  targetN: EnergyLevelN | 'inf';
  deltaE: number;
  remainingEk: number;
  headline: string;
  detail: string;
  transition: TransitionInfo | null;
}

export type BohrCameraPresetId = 'overview' | 'top' | 'side';

export const BOHR_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'overview',
    label: '全景',
    position: [0, 8.6, 13.8],
    target: [0, 1.35, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0, 15.6, 0.9],
    target: [0, 1.5, 0],
  },
  {
    id: 'side',
    label: '侧视',
    position: [0, 2.35, 13.6],
    target: [0, 1.45, 0],
  },
];

export interface BohrSimState {
  currentN: EnergyLevelN;
  ionized: boolean;
  hoveredN: EnergyLevelN | null;
  draggingElectron: boolean;
  dragTargetN: EnergyLevelN | null;
  lastTransition: TransitionInfo | null;
  lastExcitation: ExcitationResult | null;
  photonInFlight: boolean;
  photonLabel: string;
  photonColor: string;
}
