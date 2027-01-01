import { CameraPresetConfig } from '../../../core/types';

export type EmfCircuitMode = 'volt-ammeter-ext' | 'volt-ammeter-int' | 'ammeter-box';

export type EmfCameraPresetId = 'overview' | 'top' | 'meters' | 'rheostat';

export const EMF_CAMERA_PRESETS: CameraPresetConfig[] = [
  { id: 'overview', label: '标准俯视', position: [1.55, 8.2, 10.4], target: [1.55, 0.55, 0.15] },
  { id: 'top', label: '正顶走线', position: [1.2, 12.2, 0.85], target: [1.2, 0.3, 0.1] },
  { id: 'meters', label: '表盘特写', position: [1.2, 3.6, 3.3], target: [1.1, 0.9, -1.45] },
  { id: 'rheostat', label: '滑片特写', position: [-1.4, 3.3, 4.9], target: [-1.5, 0.7, 1.35] },
];

export interface EmfLabParams {
  mode: EmfCircuitMode;
  switchClosed: boolean;
  /** True battery EMF in Volts */
  trueE: number;
  /** True battery internal resistance in Ohms */
  trueR: number;
  /** Ammeter internal resistance in Ohms */
  rA: number;
  /** Voltmeter internal resistance in Ohms (used in relative-external mode) */
  rV: number;
  /** Rheostat slider position [0.05, 1.0] -> R in [0.5, 10.0] Ohms */
  wiperPos: number;
}

export const DEFAULT_EMF_PARAMS: EmfLabParams = {
  mode: 'volt-ammeter-ext',
  switchClosed: true,
  trueE: 1.5,
  trueR: 1.2,
  rA: 0.4,
  rV: 15.0,
  wiperPos: 0.45,
};

export interface EmfTelemetry {
  rLoad: number;
  /** Measured ammeter reading I测 (A) */
  iMeasured: number;
  /** Measured voltmeter reading U测 (V) */
  uMeasured: number;
  /** True main branch current I真 (A) */
  iTrue: number;
  /** Voltmeter shunt current Iv (A) */
  iVoltmeter: number;
  /** Apparent measured EMF E测 (V) */
  apparentE: number;
  /** Apparent measured internal resistance r测 (Ω) */
  apparentR: number;
  /** Short-circuit current E真 / r真 (A) */
  iShort: number;
  /** Concise error summary for the active wiring */
  errorSummary: string;
}

export interface EmfDataPoint {
  i: number;
  u: number;
  r: number;
}
