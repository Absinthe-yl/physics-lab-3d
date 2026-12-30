import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type DynamicCircleMode = 'rotate' | 'scale' | 'translate';

export type MagneticCirclePresetId = 'front' | 'oblique' | 'screen';

export interface MagneticDynamicCircleConfig {
  mode: DynamicCircleMode;
  /** Auto-sweep the dynamic parameter so the circle visibly rotates / scales / translates */
  autoSweep: boolean;
  /** Entry angle α relative to +x axis in degrees (-65° to +65°) */
  angleDeg: number;
  /** Particle speed in units of 10^5 m/s (0.8 - 4.2) */
  speedUnit: number;
  /** Magnetic flux density B in Tesla (0.5 - 1.6 T) */
  fieldBT: number;
  /** Strip width d in meters (1.8 - 3.6 m) */
  stripWidthM: number;
  /** Entry vertical position y0 along the left slit in meters (-1.5 to 0.9 m) */
  entryYM: number;
  /** Show full 360° dashed reference circle extending outside the field */
  showFullCircle: boolean;
  /** Show critical tangent circle on the right screen */
  showCriticalCircle: boolean;
  /** Show locus of circle centers O' */
  showCenterLocus: boolean;
}

export type ExitBoundary = 'left' | 'right' | 'top' | 'bottom';

export interface MagneticTrajectoryResult {
  radiusM: number;
  centerX: number;
  centerY: number;
  startPhi: number;
  deflectionRad: number;
  deflectionDeg: number;
  exitX: number;
  exitY: number;
  exitBoundary: ExitBoundary;
  isTangentCritical: boolean;
  criticalRadiusM: number;
  criticalAngleDeg: number | null;
  periodUs: number;
  flightTimeUs: number;
  arcPoints: Array<{ x: number; y: number }>;
}

export interface HitZoneRange {
  leftMinY: number | null;
  leftMaxY: number | null;
  rightMinY: number | null;
  rightMaxY: number | null;
}

export interface MagneticDynamicCircleTelemetry {
  mode: DynamicCircleMode;
  autoSweep: boolean;
  timeUs: number;
  durationUs: number;
  playing: boolean;
  speed: number;
  radiusM: number;
  criticalRadiusM: number;
  criticalAngleDeg: number | null;
  deflectionDeg: number;
  flightTimeUs: number;
  periodUs: number;
  exitBoundary: ExitBoundary;
  exitY: number;
  isTangentCritical: boolean;
  angleDeg: number;
  speedUnit: number;
  entryYM: number;
  hitZone: HitZoneRange;
}

export interface MagneticDynamicCircleLabels {
  emitter: ProjectedPoint;
  center: ProjectedPoint;
  exit: ProjectedPoint;
  critical: ProjectedPoint;
}

export const INITIAL_MAGNETIC_CIRCLE_CONFIG: MagneticDynamicCircleConfig = {
  mode: 'rotate',
  autoSweep: true,
  angleDeg: -15,
  speedUnit: 1.8,
  fieldBT: 1.0,
  stripWidthM: 2.6,
  entryYM: -0.2,
  showFullCircle: true,
  showCriticalCircle: true,
  showCenterLocus: true,
};

export const MAGNETIC_CIRCLE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.3, 2.6, 12.6],
    target: [0.3, 2.4, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [7.0, 4.9, 10.8],
    target: [0.3, 2.4, 0],
  },
  {
    id: 'screen',
    label: '荧光屏特写',
    position: [2.2, 3.0, 6.2],
    target: [1.3, 2.8, 0],
  },
];
