import {
  CrossingStrategy,
  PulleyPullSnapshot,
  RiverCrossingSnapshot,
  RiverPulleyConfig,
  RiverPulleyTelemetry,
  SpeedRegime,
} from './types';

export const HEADING_MIN_DEG = 18;
export const HEADING_MAX_DEG = 162;

export const PULLEY_X_MAX_M = 10.0;
export const PULLEY_X_MIN_M = 1.4;

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getSpeedRegime(vBoat: number, vWater: number): SpeedRegime {
  if (vBoat > vWater + 0.02) return 'faster';
  if (vBoat < vWater - 0.02) return 'slower';
  return 'equal';
}

/**
 * Computes the optimal heading angle θ (relative to upstream bank) for shortest displacement.
 * - If vBoat > vWater: cosθ = vWater / vBoat (cancels drift, straight across).
 * - If vBoat = vWater: theoretical limit θ -> 0° (cannot cross straight; use smallest demo angle).
 * - If vBoat < vWater: cosθ = vBoat / vWater (velocity circle tangent construction).
 */
export function computeMinDispHeadingDeg(vBoat: number, vWater: number): number {
  const regime = getSpeedRegime(vBoat, vWater);
  if (regime === 'faster') {
    const ratio = clamp(vWater / vBoat, 0, 0.96);
    return clamp(Math.acos(ratio) * RAD2DEG, HEADING_MIN_DEG, 90);
  }
  if (regime === 'equal') {
    return HEADING_MIN_DEG;
  }
  const ratio = clamp(vBoat / Math.max(vWater, 0.05), 0.05, 0.96);
  return clamp(Math.acos(ratio) * RAD2DEG, HEADING_MIN_DEG, 89.5);
}

/**
 * Exact analytical solution for river crossing at time t.
 */
export function solveRiverCrossingAt(
  config: RiverPulleyConfig,
  timeS: number
): RiverCrossingSnapshot {
  const d = config.riverWidthM;
  const vb = config.vBoat;
  const vw = config.vWater;
  const thetaDeg = clamp(config.headingDeg, HEADING_MIN_DEG, HEADING_MAX_DEG);
  const thetaRad = thetaDeg * DEG2RAD;

  const vyResult = Math.max(0.08, vb * Math.sin(thetaRad));
  const vxResult = vw - vb * Math.cos(thetaRad);
  const vResult = Math.hypot(vxResult, vyResult);

  const tCross = d / vyResult;
  const clampedT = clamp(timeS, 0, tCross);

  const yAcrossM = vyResult * clampedT;
  const xDownstreamM = vxResult * clampedT;
  const totalDriftM = vxResult * tCross;
  const totalDispM = Math.hypot(d, totalDriftM);

  const pathAngleDeg = Math.atan2(vyResult, vxResult) * RAD2DEG;
  const minTimeS = d / vb;
  const speedRegime = getSpeedRegime(vb, vw);
  const canCrossStraight = speedRegime === 'faster';
  const minDispHeadingDeg = computeMinDispHeadingDeg(vb, vw);
  const minDispM = speedRegime === 'slower' ? (d * vw) / vb : d;

  let strategy: CrossingStrategy = 'custom';
  if (Math.abs(thetaDeg - 90) < 0.8) {
    strategy = 'min-time';
  } else if (Math.abs(thetaDeg - minDispHeadingDeg) < 1.0) {
    strategy = 'min-displacement';
  }

  return {
    t: clampedT,
    tCross,
    yAcrossM,
    xDownstreamM,
    totalDriftM,
    totalDispM,
    vxResult,
    vyResult,
    vResult,
    headingDeg: thetaDeg,
    pathAngleDeg,
    minTimeS,
    canCrossStraight,
    speedRegime,
    minDispHeadingDeg,
    minDispM,
    strategy,
    arrived: timeS >= tCross - 1e-4,
  };
}

/**
 * Exact analytical solution for shore-side pulley pulling boat at constant rope speed v绳.
 */
export function getPulleyDuration(config: RiverPulleyConfig): number {
  const H = config.pulleyHeightM;
  const L0 = Math.hypot(PULLEY_X_MAX_M, H);
  const Lmin = Math.hypot(PULLEY_X_MIN_M, H);
  return Math.max(0.5, (L0 - Lmin) / Math.max(config.vRope, 0.1));
}

export function solvePulleyPullAt(
  config: RiverPulleyConfig,
  timeS: number
): PulleyPullSnapshot {
  const H = config.pulleyHeightM;
  const vRope = config.vRope;
  const L0 = Math.hypot(PULLEY_X_MAX_M, H);
  const Lmin = Math.hypot(PULLEY_X_MIN_M, H);
  const durationS = Math.max(0.5, (L0 - Lmin) / Math.max(vRope, 0.1));

  const clampedT = clamp(timeS, 0, durationS);
  const ropeLengthM = clamp(L0 - vRope * clampedT, Lmin, L0);
  const pulledLengthM = L0 - ropeLengthM;
  const xM = Math.sqrt(Math.max(ropeLengthM * ropeLengthM - H * H, PULLEY_X_MIN_M * PULLEY_X_MIN_M));

  const cosTheta = xM / ropeLengthM;
  const sinTheta = H / ropeLengthM;
  const thetaDeg = Math.atan2(H, xM) * RAD2DEG;

  const vBoatActual = vRope / Math.max(cosTheta, 0.05);
  const vAlongRope = vRope;
  const vPerpRope = vBoatActual * sinTheta;
  const accelBoat = (vRope * vRope * H * H) / Math.pow(xM, 3);

  return {
    t: clampedT,
    durationS,
    xM,
    ropeLengthM,
    pulledLengthM,
    thetaDeg,
    vBoatActual,
    vAlongRope,
    vPerpRope,
    accelBoat,
    arrived: timeS >= durationS - 1e-4,
  };
}

/**
 * Converts a dragged boat horizontal distance xM into the exact timeline time t.
 */
export function pulleyXToTime(config: RiverPulleyConfig, xM: number): number {
  const H = config.pulleyHeightM;
  const clampedX = clamp(xM, PULLEY_X_MIN_M, PULLEY_X_MAX_M);
  const L0 = Math.hypot(PULLEY_X_MAX_M, H);
  const L = Math.hypot(clampedX, H);
  return clamp((L0 - L) / Math.max(config.vRope, 0.1), 0, getPulleyDuration(config));
}

export function getModeDuration(config: RiverPulleyConfig): number {
  if (config.mode === 'river') {
    return solveRiverCrossingAt(config, 0).tCross;
  }
  return getPulleyDuration(config);
}

export function buildTelemetry(
  config: RiverPulleyConfig,
  timeS: number,
  playing: boolean
): RiverPulleyTelemetry {
  const river = solveRiverCrossingAt(config, config.mode === 'river' ? timeS : 0);
  const pulley = solvePulleyPullAt(config, config.mode === 'pulley' ? timeS : 0);
  const durationS = config.mode === 'river' ? river.tCross : pulley.durationS;
  return {
    mode: config.mode,
    timeS: clamp(timeS, 0, durationS),
    durationS,
    playing,
    river,
    pulley,
  };
}
