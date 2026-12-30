import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type GasCyclePresetId = 'front' | 'oblique' | 'gauge';

export type CycleStageId = 'AB' | 'BC' | 'CD' | 'DA';

export interface IdealGasCycleConfig {
  /** High pressure pB = pC in atm (1.6 - 3.2 atm) */
  pHighAtm: number;
  /** Expanded volume VC = VD in L (1.6 - 3.0 L) */
  vMaxL: number;
  /** Show bouncing microscopic gas molecules inside cylinder */
  showMolecules: boolean;
}

export interface GasCycleState {
  progress: number; // 0..4
  stage: CycleStageId;
  stageLabel: string;
  pAtm: number;
  vL: number;
  tempK: number;
  workSign: '对外做功 W < 0' | '外界做功 W > 0' | '不做功 W = 0';
  heatSign: '吸热 Q > 0' | '放热 Q < 0';
  deltaUSign: '内能增加 ΔU > 0' | '内能减少 ΔU < 0';
  netWorkJ: number;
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
  pHighAtm: 2.4,
  vMaxL: 2.4,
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
