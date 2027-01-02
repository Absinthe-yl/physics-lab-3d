import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type GasProcessMode = 'cycle' | 'isothermal' | 'isobaric' | 'isochoric';

export type GasGraphKind = 'pv' | 'pt' | 'vt';

export type GasCyclePresetId = 'front' | 'oblique' | 'gauge';

export type CycleStageId = 'AB' | 'BC' | 'CD' | 'DA' | 'SINGLE';

export interface IdealGasCycleConfig {
  processMode: GasProcessMode;
  /** High pressure pB = pC in atm (1.6 - 3.2 atm) for cycle mode */
  pHighAtm: number;
  /** Expanded volume VC = VD in L (1.6 - 3.0 L) for cycle mode */
  vMaxL: number;
  /** Controlled volume V in L (0.9 - 2.8 L) for isothermal / isobaric modes */
  singleVolumeL: number;
  /** Controlled temperature T in K (250 - 900 K) for isochoric mode */
  singleTempK: number;
  /** Show bouncing microscopic gas molecules */
  showMolecules: boolean;
}

export interface GasCycleState {
  processMode: GasProcessMode;
  progress: number;
  stage: CycleStageId;
  stageLabel: string;
  pAtm: number;
  vL: number;
  tempK: number;
  workSign:
    | '气体对外做功 W < 0'
    | '外界对气体做功 W > 0'
    | '不做功 W = 0';
  heatSign: '吸热 Q > 0' | '放热 Q < 0' | '无热交换 Q = 0';
  deltaUSign: '内能增加 ΔU > 0' | '内能减少 ΔU < 0' | '内能不变 ΔU = 0';
  netWorkJ: number;
  lawSummary: string;
}

export interface IdealGasCycleTelemetry extends GasCycleState {
  playing: boolean;
  speed: number;
}

export interface IdealGasCycleLabels {
  piston: ProjectedPoint;
  chamber: ProjectedPoint;
  thermalBase: ProjectedPoint;
}

export const P_LOW_ATM = 1.0;
export const V_MIN_L = 1.0;
export const T_A_K = 300;
export const CYCLE_DURATION = 4.0;

export const INITIAL_GAS_CYCLE_CONFIG: IdealGasCycleConfig = {
  processMode: 'cycle',
  pHighAtm: 2.4,
  vMaxL: 2.4,
  singleVolumeL: 1.8,
  singleTempK: 500,
  showMolecules: true,
};

export const GAS_CYCLE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.3, 2.2, 10.9],
    target: [0.3, 1.85, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [5.4, 4.0, 9.2],
    target: [0.3, 1.85, 0],
  },
  {
    id: 'gauge',
    label: '压强表特写',
    position: [2.1, 2.05, 4.2],
    target: [1.9, 1.95, 0],
  },
];
