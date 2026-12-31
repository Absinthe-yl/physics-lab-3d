import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type RiverPulleyMode = 'river' | 'pulley';

export type RiverPulleyPresetId = 'front' | 'top' | 'iso';

export type CrossingStrategy = 'custom' | 'min-time' | 'min-displacement';

export type SpeedRegime = 'faster' | 'equal' | 'slower';

export interface RiverPulleyConfig {
  mode: RiverPulleyMode;
  /** River width d (m), range 20 - 60 */
  riverWidthM: number;
  /** Boat speed in still water v船 (m/s), range 1.0 - 8.0 */
  vBoat: number;
  /** Water current speed v水 (m/s), range 0.5 - 7.0 */
  vWater: number;
  /** Boat heading angle θ relative to upstream bank (deg), range 18 - 162; 90° is straight across */
  headingDeg: number;
  /** Pulley height H above boat bow (m), range 2.0 - 6.0 */
  pulleyHeightM: number;
  /** Constant rope pulling speed v绳 (m/s), range 0.5 - 4.0 */
  vRope: number;
  /** Show velocity vectors & parallelogram / orthogonal decomposition */
  showVectors: boolean;
  /** Show dashed trajectory & critical reference guides */
  showGuides: boolean;
}

export const INITIAL_RIVER_PULLEY_CONFIG: RiverPulleyConfig = {
  mode: 'river',
  riverWidthM: 40,
  vBoat: 4.0,
  vWater: 2.5,
  headingDeg: 90,
  pulleyHeightM: 3.6,
  vRope: 1.5,
  showVectors: true,
  showGuides: true,
};

export interface RiverCrossingSnapshot {
  t: number;
  tCross: number;
  /** Boat position across river y (0 to d) */
  yAcrossM: number;
  /** Boat downstream position x (positive downstream, negative upstream) */
  xDownstreamM: number;
  /** Total downstream drift upon reaching far bank */
  totalDriftM: number;
  /** Total displacement magnitude upon reaching far bank */
  totalDispM: number;
  /** Resultant velocity components */
  vxResult: number;
  vyResult: number;
  vResult: number;
  /** Heading angle θ (deg) relative to upstream bank */
  headingDeg: number;
  /** Resultant path angle relative to downstream bank (deg) */
  pathAngleDeg: number;
  /** Minimum possible crossing time d / v船 */
  minTimeS: number;
  /** Whether v船 > v水 (can cross strictly perpendicular) */
  canCrossStraight: boolean;
  /** Three-way speed comparison regime: v船 > v水, v船 = v水, v船 < v水 */
  speedRegime: SpeedRegime;
  /** Optimal heading angle for shortest displacement (deg) */
  minDispHeadingDeg: number;
  /** Shortest possible displacement (m) */
  minDispM: number;
  /** Current active strategy match */
  strategy: CrossingStrategy;
  arrived: boolean;
}

export interface PulleyPullSnapshot {
  t: number;
  durationS: number;
  /** Horizontal distance x from vertical line under pulley to boat bow (m) */
  xM: number;
  /** Current rope length L from pulley to boat bow (m) */
  ropeLengthM: number;
  /** Rope pulled in ΔL = L0 - L (m) */
  pulledLengthM: number;
  /** Angle θ between rope and horizontal water surface (deg) */
  thetaDeg: number;
  /** Actual horizontal boat speed v船 = v绳 / cosθ (m/s) */
  vBoatActual: number;
  /** Along-rope velocity component v绳 = v船 cosθ (m/s) */
  vAlongRope: number;
  /** Perpendicular-to-rope velocity component v⊥ = v船 sinθ (m/s) */
  vPerpRope: number;
  /** Instantaneous horizontal acceleration a = v绳² H² / x³ (m/s²) */
  accelBoat: number;
  arrived: boolean;
}

export interface RiverPulleyTelemetry {
  mode: RiverPulleyMode;
  timeS: number;
  durationS: number;
  playing: boolean;
  river: RiverCrossingSnapshot;
  pulley: PulleyPullSnapshot;
}

export interface RiverPulleyLabels {
  // River mode labels
  vBoat: ProjectedPoint;
  vWater: ProjectedPoint;
  vResult: ProjectedPoint;
  driftX: ProjectedPoint;
  riverD: ProjectedPoint;
  // Pulley mode labels
  pVBoat: ProjectedPoint;
  pVRope: ProjectedPoint;
  pVPerp: ProjectedPoint;
  pTheta: ProjectedPoint;
  pShorePull: ProjectedPoint;
}

export const RIVER_PULLEY_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.0, 5.9, 13.4],
    target: [0.0, 0.75, 0.15],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0.0, 14.8, 3.6],
    target: [0.0, 0.4, 0.1],
  },
  {
    id: 'iso',
    label: '斜视',
    position: [8.4, 6.6, 10.6],
    target: [0.0, 0.85, 0.0],
  },
];

export const PULLEY_FRONT_PRESET: CameraPresetConfig = {
  id: 'front',
  label: '正视',
  position: [0.2, 3.4, 13.8],
  target: [0.2, 1.35, 0.0],
};
