import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type MagneticFocusingMode = 'focus' | 'diverge';

export type MagneticFocusingPresetId = 'front' | 'oblique' | 'focusPoint';

export interface MagneticFocusingConfig {
  mode: MagneticFocusingMode;
  /** Circular magnetic field radius R0 in m (1.2 - 2.2 m, default 1.8 m) */
  fieldRadiusM: number;
  /** Particle orbit radius R in m (1.0 - 3.0 m; R = R0 gives perfect focusing!) */
  orbitRadiusM: number;
  /** Selected highlighted beam index (0 - 6) for showing the rhombus O-P-O'-Q */
  selectedRayIndex: number;
  /** Show the geometric rhombus O - entry P - orbit center O' - focus Q */
  showRhombus: boolean;
}

export interface BeamRayTrajectory {
  index: number;
  entryX: number;
  entryY: number;
  exitX: number;
  exitY: number;
  centerX: number;
  centerY: number;
  entryAngleRad: number;
  exitAngleRad: number;
  deflectionDeg: number;
  inFieldPoints: Array<{ x: number; y: number }>;
  prePoints: Array<{ x: number; y: number }>;
  postPoints: Array<{ x: number; y: number }>;
}

export interface MagneticFocusingTelemetry {
  mode: MagneticFocusingMode;
  fieldRadiusM: number;
  orbitRadiusM: number;
  ratioRToR0: number;
  isPerfectCondition: boolean;
  selectedRayIndex: number;
  selectedDeflectionDeg: number;
  focusSpreadM: number;
  playing: boolean;
  timeFrac: number;
}

export interface MagneticFocusingLabels {
  fieldCenter: ProjectedPoint;
  orbitCenter: ProjectedPoint;
  focusPoint: ProjectedPoint;
  entryPoint: ProjectedPoint;
}

export const INITIAL_MAGNETIC_FOCUSING_CONFIG: MagneticFocusingConfig = {
  mode: 'focus',
  fieldRadiusM: 1.8,
  orbitRadiusM: 1.8,
  selectedRayIndex: 4,
  showRhombus: true,
};

export const MAGNETIC_FOCUSING_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.1, 2.7, 11.4],
    target: [0.1, 2.65, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [6.4, 4.8, 9.6],
    target: [0.1, 2.6, 0],
  },
  {
    id: 'focusPoint',
    label: '焦点特写',
    position: [0.2, 4.2, 5.6],
    target: [0.0, 4.3, 0],
  },
];
