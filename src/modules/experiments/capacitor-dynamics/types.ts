import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type CapacitorCircuitMode = 'U_const' | 'Q_const';

export type CapacitorPresetId = 'front' | 'oblique' | 'electrometer';

export interface CapacitorDynamicsConfig {
  /** 'U_const' = switch closed (connected to 100 V DC), 'Q_const' = switch open (charge locked) */
  circuitMode: CapacitorCircuitMode;
  /** Plate spacing d in cm (1.2 - 3.6 cm, initial 2.0 cm) */
  spacingCm: number;
  /** Overlap area ratio S / S0 (0.45 - 1.00, initial 1.00) */
  overlapRatio: number;
  /** Dielectric slab insertion fraction (0 - 1, εr = 3.0 when fully inserted) */
  dielectricInsertion: number;
  /** Locked charge Q in nC when switch is opened */
  lockedChargeNc: number;
  /** Show electric field lines & droplet force vectors */
  showFieldAndForces: boolean;
}

export interface CapacitorDynamicsTelemetry {
  circuitMode: CapacitorCircuitMode;
  spacingCm: number;
  overlapRatio: number;
  dielectricInsertion: number;
  effectiveEpsR: number;
  capacitancePf: number;
  voltageV: number;
  chargeNc: number;
  fieldKvPerM: number;
  dropletForceRatio: number; // qE / mg (1.00 = equilibrium)
  dropletState: '平衡悬停' | '向上加速' | '向下加速';
}

export interface CapacitorDynamicsLabels {
  topPlate: ProjectedPoint;
  dielectric: ProjectedPoint;
  switchBadge: ProjectedPoint;
  droplet: ProjectedPoint;
  electrometer: ProjectedPoint;
}

export const SOURCE_VOLTAGE_V = 100;
export const BASE_SPACING_CM = 2.0;
export const BASE_CAPACITANCE_PF = 10.0;
export const DIELECTRIC_EPS_R = 3.0;
export const BASE_FIELD_KV_M = SOURCE_VOLTAGE_V / (BASE_SPACING_CM * 10); // 5.0 kV/m

export const INITIAL_CAPACITOR_CONFIG: CapacitorDynamicsConfig = {
  circuitMode: 'U_const',
  spacingCm: BASE_SPACING_CM,
  overlapRatio: 1.0,
  dielectricInsertion: 0,
  lockedChargeNc: (BASE_CAPACITANCE_PF * SOURCE_VOLTAGE_V) / 1000, // 1.00 nC
  showFieldAndForces: true,
};

export const CAPACITOR_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.45, 2.45, 11.2],
    target: [0.45, 1.9, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [6.4, 4.4, 9.6],
    target: [0.45, 1.85, 0],
  },
  {
    id: 'electrometer',
    label: '静电计特写',
    position: [4.25, 2.25, 4.3],
    target: [4.25, 1.95, 0],
  },
];
