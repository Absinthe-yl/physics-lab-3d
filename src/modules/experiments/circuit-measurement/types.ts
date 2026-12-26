import { CameraPresetConfig } from '../../../core/types';

export type MeasurementMode = 'resistance' | 'emf';

export type ResistanceWiring = 'internal' | 'external';
export type EmfWiring = 'source-external' | 'source-internal';

export interface CircuitMeasurementConfig {
  mode: MeasurementMode;
  // Resistance measurement mode parameters
  resistanceWiring: ResistanceWiring;
  rxOhm: number;
  resRaOhm: number;
  resRvOhm: number;
  resEmfV: number;
  resRpOhm: number;
  // EMF & internal resistance measurement mode parameters
  emfWiring: EmfWiring;
  emfTrueV: number;
  rTrueOhm: number;
  emfRaOhm: number;
  emfRvOhm: number;
  emfRpMaxOhm: number;
  // Shared interactive controls
  /** Sliding rheostat wiper position s in [0.1, 1.0] */
  wiperPos: number;
  showCurrentBeads: boolean;
}

export interface CircuitPoint {
  iA: number;
  uV: number;
}

export interface CircuitMeasurementTelemetry {
  mode: MeasurementMode;
  /** Ammeter reading I_测 (A) */
  iMeasuredA: number;
  /** Voltmeter reading U_测 (V) */
  uMeasuredV: number;
  /** Shunt current through voltmeter branch I_V (A) */
  iVoltmeterA: number;
  /** Main current from power source I_总 (A) */
  iTotalA: number;
  /** Active rheostat resistance (Ω) */
  rRheostatOhm: number;

  // Resistance mode results
  rMeasuredOhm: number;
  rTrueOhm: number;
  /** Signed relative error (R_测 - R_x) / R_x */
  rRelativeError: number;
  /** Critical threshold R_0 = sqrt(R_A * R_V) */
  rCriticalOhm: number;
  /** Recommended wiring based on R_x vs R_0 */
  recommendedResistanceWiring: ResistanceWiring;
  deltaInternal: number;
  deltaExternal: number;

  // EMF mode results
  eMeasuredV: number;
  eTrueV: number;
  eRelativeError: number;
  rIntMeasuredOhm: number;
  rIntTrueOhm: number;
  rIntRelativeError: number;
  /** Short-circuit current E / r (A) */
  iShortTrueA: number;
  /** Measured short-circuit current E_测 / r_测 (A) */
  iShortMeasuredA: number;

  // Suggested analog meter full-scale ranges
  ammeterMaxA: number;
  voltmeterMaxV: number;
}

export type CircuitCameraPresetId = 'front' | 'top' | 'meters';

export const CIRCUIT_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.0, 5.2, 8.2],
    target: [0.0, 0.55, 0.1],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0.0, 9.6, 1.45],
    target: [0.0, 0.25, 0.0],
  },
  {
    id: 'meters',
    label: '表盘',
    position: [0.0, 3.05, 4.25],
    target: [0.0, 1.05, -0.75],
  },
];

export const INITIAL_CIRCUIT_CONFIG: CircuitMeasurementConfig = {
  mode: 'resistance',
  resistanceWiring: 'internal',
  rxOhm: 100,
  resRaOhm: 2.0,
  resRvOhm: 5000,
  resEmfV: 6.0,
  resRpOhm: 50,
  emfWiring: 'source-external',
  emfTrueV: 3.0,
  rTrueOhm: 1.5,
  emfRaOhm: 0.5,
  emfRvOhm: 20,
  emfRpMaxOhm: 20,
  wiperPos: 0.65,
  showCurrentBeads: true,
};
