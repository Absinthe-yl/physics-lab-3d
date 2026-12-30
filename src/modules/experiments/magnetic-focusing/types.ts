import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type MagneticFocusingMode = 'focus' | 'diverge';

export type MagneticParticleSpecies = 'proton' | 'deuteron' | 'alpha';

export type MagneticFocusingPresetId = 'front' | 'oblique' | 'focusPoint';

export interface MagneticFocusingConfig {
  mode: MagneticFocusingMode;
  /** Real physical particle species (determines q/m!) */
  species: MagneticParticleSpecies;
  /** Incident speed v in 10^5 m/s (0.8 - 3.6) */
  speedUnit: number;
  /** Magnetic field B in T (0.5 - 2.0 T) */
  fieldBT: number;
  /** Circular magnetic field radius R0 in m (1.2 - 2.2 m) */
  fieldRadiusM: number;
  /** Highlighted beam index (0 - 6) for rhombus O-P-O'-Q geometric proof */
  selectedRayIndex: number;
  /** Show geometric rhombus O-P-O'-Q */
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
  speciesLabel: string;
  qOverMRelative: number;
  speedUnit: number;
  fieldBT: number;
  fieldRadiusM: number;
  /** Computed R = m v / (q B) in m */
  orbitRadiusM: number;
  /** Required focusing magnetic field B_focus = m v / (q R0) in T */
  requiredFocusBT: number;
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
  species: 'proton',
  speedUnit: 1.8,
  fieldBT: 1.0,
  fieldRadiusM: 1.8,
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
