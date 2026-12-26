import { CameraPresetConfig } from '../../../core/types';

export type ConnectedTopology = 'push' | 'rope' | 'pulley';

export type ConnectedBodiesCameraPresetId = 'front' | 'iso' | 'top';

export interface ConnectedBodiesConfig {
  topology: ConnectedTopology;
  /** Mass of block 1 (left / table block) in kg */
  m1: number;
  /** Mass of block 2 (right / hanging block) in kg */
  m2: number;
  /** External driving force F1 (left push in push mode, right pull in rope mode) in N */
  F1: number;
  /** External opposing force F2 (right push in push mode) in N */
  F2: number;
  /** Kinetic & static friction coefficient between blocks and tabletop */
  mu: number;
  /** Whether the 3D apparatus is expanded into isolated free-body view */
  isolatedView: boolean;
  /** Whether 3D force arrows and floating labels are displayed */
  showForces: boolean;
}

export interface ConnectedBodiesTelemetry {
  topology: ConnectedTopology;
  time: number;
  duration: number;
  isMoving: boolean;
  /** +1 rightward (or downward for pulley m2), -1 leftward, 0 static */
  direction: -1 | 0 | 1;
  /** Signed acceleration along +x (m/s^2) */
  a: number;
  /** Signed velocity at time t (m/s) */
  v: number;
  /** Signed displacement along track at time t (m) */
  displacement: number;
  /** True when blocks have reached the physical rail stopper or floor cushion */
  atStopper: boolean;
  /** Magnitude of internal contact force N or rope tension T (N) */
  internalForce: number;
  internalSymbol: 'N' | 'T';
  /** Signed friction on m1 along +x (N) */
  f1: number;
  /** Signed friction on m2 along +x (N); 0 in pulley mode */
  f2: number;
  /** Total maximum static friction threshold (N) */
  fMaxTotal: number;
  /** Net driving force on the system (N) */
  fNet: number;
  /** True when internal force is algebraically independent of mu */
  muIndependent: boolean;
  stateLabel: string;
  wholeEquation: string;
  isolatedEquation: string;
  internalFormula: string;
}

export const GRAVITY = 10; // m/s^2 (Chinese high-school physics standard)
export const SIM_DURATION = 3.0; // s

export const M_MIN = 0.5;
export const M_MAX = 8.0;
export const F1_MIN = 0;
export const F1_MAX = 40;
export const F2_MIN = 0;
export const F2_MAX = 20;
export const MU_MIN = 0;
export const MU_MAX = 0.4;

export const INITIAL_CONNECTED_BODIES_CONFIG: ConnectedBodiesConfig = {
  topology: 'push',
  m1: 2.0,
  m2: 3.0,
  F1: 24.0,
  F2: 6.0,
  mu: 0.1,
  isolatedView: false,
  showForces: true,
};

export const CONNECTED_BODIES_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.05, 3.35, 11.6],
    target: [0.05, 2.05, 0],
  },
  {
    id: 'iso',
    label: '斜视',
    position: [6.9, 5.3, 9.8],
    target: [0.05, 1.95, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0.05, 12.2, 2.9],
    target: [0.05, 1.95, 0],
  },
];
