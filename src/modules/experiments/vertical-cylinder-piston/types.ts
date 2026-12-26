import { CameraPresetConfig } from '../../../core/types';

export type CylinderMode = 'isothermal' | 'isobaric' | 'spring';

export type CylinderCameraPresetId = 'front' | 'closeup' | 'angle';

export type StopperState = 'none' | 'lower' | 'upper';

/** Physical constants (人教版选择性必修三) */
export const P0_PA = 100_000; // Atmospheric pressure 100 kPa = 1.0 × 10^5 Pa
export const GRAVITY = 10; // m/s^2
export const PISTON_AREA = 1.0e-3; // S = 10 cm^2 = 1.0 × 10^-3 m^2
export const PISTON_MASS = 2.0; // m = 2.0 kg (initial p1 = 120 kPa)
export const H_INITIAL = 0.20; // h0 = 0.20 m (20 cm, V1 = 200 cm^3)
export const T_INITIAL = 300; // T0 = 300 K (27 ℃)
export const CYLINDER_INTERNAL_H = 0.42; // Internal cylinder height 0.42 m
export const H_MIN = 0.06; // Lower stopper height 6 cm
export const H_MAX = 0.38; // Upper stopper height 38 cm
export const L0_SPRING = 0.20; // Internal bottom-anchored spring natural length 0.20 m

export const P1_INITIAL_PA = P0_PA + (PISTON_MASS * GRAVITY) / PISTON_AREA; // 120,000 Pa
export const V1_INITIAL_M3 = PISTON_AREA * H_INITIAL; // 2.0 × 10^-4 m^3 (200 cm^3)
/** Ideal gas constant nR = p1 V1 / T0 = 0.08 J/K */
export const NR_CONSTANT = (P1_INITIAL_PA * V1_INITIAL_M3) / T_INITIAL;

export const EXTRA_MASS_MIN = 0;
export const EXTRA_MASS_MAX = 6;
export const TEMP_MIN = 200;
export const TEMP_MAX = 600;
export const SPRING_K_MIN = 100;
export const SPRING_K_MAX = 1000;

export interface CylinderConfig {
  mode: CylinderMode;
  /** Stacked brass weights Δm in kg (0 to 6, step 1) */
  extraMass: number;
  /** Gas temperature T in K (200 to 600; locked at 300 K in isothermal mode) */
  temperature: number;
  /** Spring stiffness k in N/m (100 to 1000; active in spring mode) */
  springK: number;
  /** Toggle 3D force vector arrows */
  showForces: boolean;
}

export interface CylinderTelemetry {
  mode: CylinderMode;
  /** Current gas column height h in m */
  heightM: number;
  /** Current gas column height h in cm */
  heightCm: number;
  /** Equilibrium height h平衡 in m */
  eqHeightM: number;
  /** Current gas pressure p in kPa */
  pressureKpa: number;
  /** Current gas volume V in cm^3 */
  volumeCm3: number;
  /** Effective gas temperature T in K */
  temperatureK: number;
  /** Effective gas temperature in ℃ */
  temperatureC: number;
  /** Reference initial state 1 for current process */
  refPressureKpa: number;
  refVolumeCm3: number;
  refHeightM: number;
  /** First Law of Thermodynamics (J) relative to reference state 1 */
  deltaU: number;
  /** Work done ON gas W (J) */
  workOnGas: number;
  /** Work done BY gas W对外 = -W (J) */
  workByGas: number;
  /** Heat absorbed by gas Q = ΔU - W (J) */
  heatQ: number;
  /** Forces acting on piston (N) */
  fGasUp: number;
  fAtmDown: number;
  fGravityDown: number;
  /** Spring force on piston: >0 downward (stretched), <0 upward (compressed) */
  fSpringDown: number;
  /** Net upward force on piston (N) */
  fNetUp: number;
  /** Stopper contact state */
  stopper: StopperState;
  /** Whether piston is currently being dragged or rebounding */
  isDragging: boolean;
  isRebounding: boolean;
  /** Active extra mass and spring stiffness */
  extraMass: number;
  springK: number;
}

export const INITIAL_CYLINDER_CONFIG: CylinderConfig = {
  mode: 'isothermal',
  extraMass: 0,
  temperature: T_INITIAL,
  springK: 500,
  showForces: true,
};

export const CYLINDER_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.1, 3.85, 11.4],
    target: [0.0, 3.05, 0],
  },
  {
    id: 'closeup',
    label: '活塞特写',
    position: [0.45, 3.55, 6.2],
    target: [0.0, 3.15, 0],
  },
  {
    id: 'angle',
    label: '斜视',
    position: [6.2, 5.4, 9.6],
    target: [0.0, 2.95, 0],
  },
];
