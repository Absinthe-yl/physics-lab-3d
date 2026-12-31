import { CameraPresetConfig } from '../../../core/types';

export type EquivalentFieldMode = 'pendulum' | 'circle';

export type EquivalentFieldCameraPresetId = 'front' | 'iso' | 'side';

export interface EquivalentFieldConfig {
  mode: EquivalentFieldMode;
  /** String length L in meters */
  lengthM: number;
  /** Ball mass m in kg */
  massKg: number;
  /** Charge q in micro-coulombs (uC), kept positive by default; direction controlled by fieldE */
  chargeUC: number;
  /** Horizontal uniform electric field E in kV/m (positive = +X rightward, negative = -X leftward) */
  fieldKVm: number;
  /** Initial angular offset or release angle in degrees (0 = true bottom, +CCW) */
  releaseAngleDeg: number;
  /** Initial tangential speed v0 at start in m/s (used in circle mode) */
  v0: number;
  /** Show 3D force vectors (mg, qE, T) */
  showVectors: boolean;
  /** Show equivalent gravity resultant force vector mg等 */
  showResultant: boolean;
}

export interface EquivalentFieldSample {
  time: number;
  /** Physics x in meters relative to pivot O */
  x: number;
  /** Physics y in meters relative to pivot O (downward is negative) */
  y: number;
  vx: number;
  vy: number;
  speed: number;
  /** Angle from true vertical downward (0 = bottom, +CCW) */
  angleRad: number;
  angleDeg: number;
  /** Angle relative to equivalent lowest point (0 = equivalent lowest, pi = equivalent highest) */
  relAngleRad: number;
  relAngleDeg: number;
  /** String tension T in Newtons (>= 0) */
  tensionN: number;
  /** True while constrained on the circle (string taut) */
  onCircle: boolean;
  /** True while in free-flight (string slack) */
  detached: boolean;
  energyK: number;
  energyP: number;
}

export interface EquivalentFieldSimulation {
  duration: number;
  dt: number;
  samples: EquivalentFieldSample[];
  /** Equivalent gravitational acceleration g等 in m/s^2 */
  gEff: number;
  /** Gravity force magnitude mg in N */
  mgN: number;
  /** Signed horizontal electric force qE in N */
  qEN: number;
  /** Equivalent resultant force magnitude mg等 in N */
  mgEffN: number;
  /** Equivalent vertical tilt angle theta = atan2(qE, mg) in radians */
  eqAngleRad: number;
  eqAngleDeg: number;
  /** Small-angle oblique pendulum period T = 2*pi*sqrt(L / g等) in seconds */
  pendulumPeriodS: number;
  /** Critical minimum speed at equivalent highest point sqrt(g等 L) */
  vTopCritical: number;
  /** Critical minimum speed at equivalent lowest point sqrt(5 g等 L) */
  vBottomCritical: number;
  /** Whether a full circle is completed without string slackening */
  completesCircle: boolean;
  hasDetached: boolean;
  detachTime: number | null;
  detachAngleDeg: number | null;
  detachX: number | null;
  detachY: number | null;
}

export interface EquivalentFieldTelemetry {
  time: number;
  duration: number;
  speed: number;
  tensionN: number;
  mgN: number;
  qEN: number;
  mgEffN: number;
  gEff: number;
  eqAngleDeg: number;
  angleDeg: number;
  relAngleDeg: number;
  pendulumPeriodS: number;
  vTopCritical: number;
  vBottomCritical: number;
  onCircle: boolean;
  detached: boolean;
  detachAngleDeg: number | null;
  completesCircle: boolean;
  energyK: number;
  energyP: number;
}

export const GRAVITY_G = 9.8;

export const LENGTH_MIN_M = 0.6;
export const LENGTH_MAX_M = 1.4;
export const MASS_MIN_KG = 0.2;
export const MASS_MAX_KG = 1.5;
export const FIELD_MIN_KVM = -120;
export const FIELD_MAX_KVM = 120;
export const CHARGE_MIN_UC = 20;
export const CHARGE_MAX_UC = 100;
export const SPEED_MIN_MS = 0;
export const SPEED_MAX_MS = 14;

/**
 * Default parameters:
 * m = 0.5 kg, mg = 4.9 N
 * q = 60 uC, E = 61.25 kV/m -> qE = 3.675 N -> qE/mg = 0.75 -> theta = 36.87 deg (classic 3-4-5 triangle!)
 * g等 = 12.25 m/s^2
 */
export const INITIAL_EQUIVALENT_FIELD_CONFIG: EquivalentFieldConfig = {
  mode: 'pendulum',
  lengthM: 1.0,
  massKg: 0.5,
  chargeUC: 60,
  fieldKVm: 61.25,
  releaseAngleDeg: 65,
  v0: 0,
  showVectors: true,
  showResultant: true,
};

export const EQUIVALENT_FIELD_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 2.55, 9.8],
    target: [0, 2.3, 0],
  },
  {
    id: 'iso',
    label: '立体',
    position: [5.6, 4.0, 8.2],
    target: [0, 2.25, 0],
  },
  {
    id: 'side',
    label: '侧视',
    position: [8.8, 2.75, 2.8],
    target: [0, 2.3, 0],
  },
];

export const MODE_LABELS: Record<EquivalentFieldMode, string> = {
  pendulum: '等效斜单摆',
  circle: '绳球竖直圆周',
};
