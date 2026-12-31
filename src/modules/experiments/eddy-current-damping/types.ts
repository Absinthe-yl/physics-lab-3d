import { CameraPresetConfig } from '../../../core/types';

export type EddyMode = 'damping' | 'drive';

export type EddyCameraPresetId = 'front' | 'closeup' | 'top';

export type TubeKind = 'closedCopper' | 'slottedCopper' | 'plastic';

export type DiscType = 'solid' | 'slotted';

export interface EddyConfig {
  mode: EddyMode;
  /** Magnetic flux density B (T), 0.30 .. 1.20 */
  magneticFieldT: number;
  /** Relative copper conductivity sigma / sigma0, 0.40 .. 1.60 */
  conductivityScale: number;
  /** Electromagnetic drive: solid vs radially slotted aluminum disc */
  discType: DiscType;
  /** Electromagnetic drive: target magnet angular speed (rad/s), 0 .. 12 */
  driveTargetOmega: number;
  /** Electromagnetic drive: whether motor auto-spins the U-magnet */
  driveAutoSpin: boolean;
  /** Show 3D eddy current rings & damping force arrows */
  showEddyVisuals: boolean;
}

export interface TubeMagnetState {
  kind: TubeKind;
  /** Drop distance from top release line in meters (0 .. TUBE_LENGTH_M) */
  dropM: number;
  /** Downward velocity in m/s (positive downward, negative when dragged upward) */
  velocityMs: number;
  /** Instantaneous damping force magnitude in N (signed: positive upward) */
  dampingForceN: number;
  /** Theoretical terminal velocity in m/s (Infinity for plastic) */
  terminalSpeedMs: number;
  /** Elapsed fall time in seconds */
  fallTimeS: number;
  /** Whether magnet has reached the bottom cushion */
  landed: boolean;
  /** Whether this magnet is currently being dragged by the user */
  dragging: boolean;
}

export interface DriveState {
  /** U-magnet rotation angle (rad) */
  magnetAngleRad: number;
  /** U-magnet angular velocity (rad/s) */
  magnetOmegaRadS: number;
  /** Aluminum disc rotation angle (rad) */
  discAngleRad: number;
  /** Aluminum disc angular velocity (rad/s) */
  discOmegaRadS: number;
  /** Slip angular velocity (omegaMagnet - omegaDisc) in rad/s */
  slipOmegaRadS: number;
  /** Electromagnetic driving torque in mN m */
  driveTorqueMNm: number;
  /** Steady-state speed ratio omegaDisc / omegaMagnet (0..1) */
  steadyRatio: number;
  /** Whether user is directly dragging the U-magnet */
  draggingMagnet: boolean;
}

export interface EddyTelemetry {
  mode: EddyMode;
  tubes: Record<TubeKind, TubeMagnetState>;
  drive: DriveState;
  /** Weight of each falling magnet mg in N */
  magnetWeightN: number;
}

/** Physical constants for high-school textbook clarity */
export const GRAVITY_MS2 = 9.8;
export const MAGNET_MASS_KG = 0.04; // 40 g cylindrical NdFeB magnet
export const TUBE_LENGTH_M = 1.0; // 1.00 m fall height

export const MIN_B_T = 0.3;
export const MAX_B_T = 1.2;
export const MIN_SIGMA = 0.4;
export const MAX_SIGMA = 1.6;
export const MIN_OMEGA = 0;
export const MAX_OMEGA = 12;

export const INITIAL_EDDY_CONFIG: EddyConfig = {
  mode: 'damping',
  magneticFieldT: 0.8,
  conductivityScale: 1.0,
  discType: 'solid',
  driveTargetOmega: 6.0,
  driveAutoSpin: true,
  showEddyVisuals: true,
};

export const DAMPING_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 3.15, 12.2],
    target: [0, 2.32, 0],
  },
  {
    id: 'closeup',
    label: '涡流特写',
    position: [-2.15, 2.85, 5.4],
    target: [-2.5, 2.45, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0, 10.8, 3.6],
    target: [0, 2.6, 0],
  },
];

export const DRIVE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.35, 4.2, 8.6],
    target: [0, 2.05, 0],
  },
  {
    id: 'closeup',
    label: '铝盘特写',
    position: [2.8, 3.7, 4.1],
    target: [0, 2.25, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0, 8.9, 1.35],
    target: [0, 2.1, 0],
  },
];
