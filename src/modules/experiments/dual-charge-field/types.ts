import { CameraPresetConfig } from '../../../core/types';

export type ChargeMode = 'opposite' | 'like';

export type DualChargeCameraPresetId = 'iso' | 'top' | 'side';

export interface DualChargeConfig {
  /** 'opposite' (+Q, -Q) or 'like' (+Q, +Q) */
  mode: ChargeMode;
  /** Half distance between charges a (m); total spacing is 2a */
  halfSpacing: number;
  /** Test charge +q x-coordinate along the connecting line (m) */
  probeX: number;
  /** Test charge +q y-coordinate along the perpendicular bisector (m) */
  probeY: number;
  /** Toggle translucent 3D electric potential surface phi(x, y) */
  showPotential: boolean;
  /** Toggle 3D RK4 electric field lines and direction chevrons */
  showFieldLines: boolean;
}

export interface DualChargeTelemetry {
  x: number;
  y: number;
  /** Electric field components in kN/C (for Q = 1 uC) */
  ex: number;
  ey: number;
  /** Electric field magnitude |E| in kN/C */
  eMag: number;
  /** Electric potential phi in kV (zero at infinity) */
  phi: number;
  /** Field direction angle in degrees (-180..180) */
  eAngleDeg: number;
  /** Distances to left and right charges (m) */
  r1: number;
  r2: number;
  /** True when probe is right at the exclusion boundary of a source charge */
  nearSingularity: boolean;
}

export const INITIAL_DUAL_CHARGE_CONFIG: DualChargeConfig = {
  mode: 'opposite',
  halfSpacing: 1.2,
  probeX: 0.0,
  probeY: 0.85,
  showPotential: true,
  showFieldLines: true,
};

export const MIN_HALF_SPACING_M = 0.6;
export const MAX_HALF_SPACING_M = 2.0;

/** Physical bounds of the optical bench measurement plane (m) */
export const FIELD_X_LIMIT_M = 3.2;
export const FIELD_Y_LIMIT_M = 2.2;
export const CHARGE_EXCLUSION_R_M = 0.34;

export const DUAL_CHARGE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'iso',
    label: '三维斜视',
    position: [0.0, 8.2, 13.8],
    target: [0, 1.45, 0],
  },
  {
    id: 'top',
    label: '俯视场线',
    position: [0, 16.2, 0.25],
    target: [0, 1.2, 0],
  },
  {
    id: 'side',
    label: '侧视电势',
    position: [0, 3.35, 14.8],
    target: [0, 1.65, 0],
  },
];
