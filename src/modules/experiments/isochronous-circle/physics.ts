import {
  CIRCLE_MAX_ANGLE_DEG,
  CIRCLE_MIN_ANGLE_DEG,
  ExperimentMode,
  FIXED_TRACK_1_ANGLE_DEG,
  FIXED_TRACK_3_ANGLE_DEG,
  IsochronousConfig,
  IsochronousTelemetry,
  SAME_BASE_MAX_ANGLE_DEG,
  SAME_BASE_MIN_ANGLE_DEG,
  TrackTelemetry,
} from './types';

export function clampMiddleAngle(angleDeg: number, mode: ExperimentMode): number {
  const min = mode === 'circle' ? CIRCLE_MIN_ANGLE_DEG : SAME_BASE_MIN_ANGLE_DEG;
  const max = mode === 'circle' ? CIRCLE_MAX_ANGLE_DEG : SAME_BASE_MAX_ANGLE_DEG;
  return Math.max(min, Math.min(max, Math.round(angleDeg * 10) / 10));
}

/**
 * Theoretical arrival time t(theta) for a given mode and angle (degrees).
 * - circle mode: theta is angle from vertical diameter, L = 2R cos(theta), a = g cos(theta) => t = sqrt(4R / g)
 * - same-base mode: theta is inclination from horizontal, L = d / cos(theta), a = g sin(theta) => t = sqrt(4d / (g sin(2*theta)))
 */
export function computeArrivalTime(
  mode: ExperimentMode,
  angleDeg: number,
  radiusM: number,
  baseM: number,
  gravity: number
): number {
  if (mode === 'circle') {
    return Math.sqrt((4 * radiusM) / gravity);
  }
  const rad = (angleDeg * Math.PI) / 180;
  const sin2 = Math.max(0.05, Math.sin(2 * rad));
  return Math.sqrt((4 * baseM) / (gravity * sin2));
}

function solveSingleTrack(
  id: 0 | 1 | 2,
  label: string,
  angleDeg: number,
  draggable: boolean,
  config: IsochronousConfig,
  timeS: number
): TrackTelemetry {
  const rad = (angleDeg * Math.PI) / 180;
  const g = config.gravity;

  let lengthM: number;
  let accelMs2: number;
  let arrivalTimeS: number;

  if (config.mode === 'circle') {
    const cosT = Math.cos(rad);
    lengthM = 2 * config.radiusM * cosT;
    accelMs2 = g * cosT;
    arrivalTimeS = Math.sqrt((4 * config.radiusM) / g);
  } else {
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);
    lengthM = config.baseM / cosT;
    accelMs2 = g * sinT;
    arrivalTimeS = Math.sqrt((4 * config.baseM) / (g * Math.sin(2 * rad)));
  }

  const clampedT = Math.max(0, Math.min(timeS, arrivalTimeS));
  const arrived = timeS >= arrivalTimeS - 1e-4;
  const distanceM = arrived ? lengthM : 0.5 * accelMs2 * clampedT * clampedT;
  const progress = lengthM > 1e-6 ? Math.min(1, distanceM / lengthM) : 0;
  const speedMs = accelMs2 * clampedT;

  return {
    id,
    label,
    angleDeg,
    lengthM,
    accelMs2,
    arrivalTimeS,
    distanceM,
    progress,
    speedMs,
    arrived,
    draggable,
  };
}

export function solveIsochronousSystem(
  config: IsochronousConfig,
  timeS: number,
  playing: boolean,
  speed: number
): IsochronousTelemetry {
  const midAngle = clampMiddleAngle(config.middleAngleDeg, config.mode);

  const t1 = solveSingleTrack(0, '轨 1', FIXED_TRACK_1_ANGLE_DEG, false, config, timeS);
  const t2 = solveSingleTrack(1, '轨 2', midAngle, true, config, timeS);
  const t3 = solveSingleTrack(2, '轨 3', FIXED_TRACK_3_ANGLE_DEG, false, config, timeS);

  const maxArrival = Math.max(t1.arrivalTimeS, t2.arrivalTimeS, t3.arrivalTimeS);
  // Add a brief 0.18 s settle buffer after the last ball arrives so arrival rings are clearly visible
  const durationS = Math.round((maxArrival + 0.18) * 100) / 100;

  const referenceTimeS =
    config.mode === 'circle'
      ? Math.sqrt((4 * config.radiusM) / config.gravity)
      : Math.sqrt((4 * config.baseM) / config.gravity);

  return {
    mode: config.mode,
    timeS: Math.max(0, Math.min(timeS, durationS)),
    durationS,
    playing,
    speed,
    referenceTimeS,
    tracks: [t1, t2, t3],
  };
}
