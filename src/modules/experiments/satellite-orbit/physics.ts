import {
  GEO_REF_RATIO,
  LEO_REF_RATIO,
  MAX_HOHMANN_R1,
  MAX_HOHMANN_R2,
  MAX_R_RATIO,
  MIN_HOHMANN_R1,
  MIN_HOHMANN_R2,
  MIN_R_RATIO,
  SatelliteConfig,
  SatelliteTelemetry,
} from './types';

/** Real Earth orbital constants */
export const EARTH_RADIUS_KM = 6371;
export const EARTH_GM_KM3_S2 = 3.986e5;
export const FIRST_COSMIC_SPEED_KMS = Math.sqrt(EARTH_GM_KM3_S2 / EARTH_RADIUS_KM); // ~7.910 km/s
export const SURFACE_G_MS2 = (EARTH_GM_KM3_S2 * 1000) / (EARTH_RADIUS_KM * EARTH_RADIUS_KM); // ~9.82 m/s²
export const NEAR_EARTH_PERIOD_MIN =
  (2 * Math.PI * Math.sqrt(Math.pow(EARTH_RADIUS_KM, 3) / EARTH_GM_KM3_S2)) / 60; // ~84.49 min
export const GEO_PERIOD_HOURS = 24.0;
export const GEO_SPEED_KMS = Math.sqrt(
  EARTH_GM_KM3_S2 / (GEO_REF_RATIO * EARTH_RADIUS_KM)
); // ~3.07 km/s

/** Simulation timeline durations (in timeline seconds) */
export const CIRCULAR_SIM_DURATION = 24.0; // 1 sim s = 1 physical hour (24 h = 1 full GEO orbit)
export const HOHMANN_STAGE1_DUR = 4.2;
export const HOHMANN_STAGE2_DUR = 6.6;
export const HOHMANN_STAGE3_DUR = 7.2;
export const HOHMANN_SIM_DURATION =
  HOHMANN_STAGE1_DUR + HOHMANN_STAGE2_DUR + HOHMANN_STAGE3_DUR;

/** Visual mapping constants for 3D orrery table */
export const EARTH_VIS_RADIUS = 1.12;
const ORBIT_VIS_BASE = 1.32;
const ORBIT_VIS_SPAN = 3.43; // GEO (6.62 R地) -> 4.75 world units
const ORBIT_VIS_EXP = 0.58;

export function clampRRatio(r: number): number {
  return Math.max(MIN_R_RATIO, Math.min(MAX_R_RATIO, r));
}

export function clampHohmannR1(r: number): number {
  return Math.max(MIN_HOHMANN_R1, Math.min(MAX_HOHMANN_R1, r));
}

export function clampHohmannR2(r: number): number {
  return Math.max(MIN_HOHMANN_R2, Math.min(MAX_HOHMANN_R2, r));
}

/**
 * Strictly monotonic mapping from physical orbital radius (in R地)
 * to 3D laboratory visual radius (world units), ensuring near-Earth
 * and geostationary orbits both fit cleanly on the circular stage.
 */
export function physicalToVisualRadius(rRatio: number): number {
  const clamped = Math.max(1.0, rRatio);
  const u = (clamped - 1.0) / (GEO_REF_RATIO - 1.0);
  return ORBIT_VIS_BASE + ORBIT_VIS_SPAN * Math.pow(Math.max(0, u), ORBIT_VIS_EXP);
}

/** Exact analytical inverse of physicalToVisualRadius for 3D radial dragging */
export function visualToPhysicalRadius(rVis: number): number {
  const norm = Math.max(0, (rVis - ORBIT_VIS_BASE) / ORBIT_VIS_SPAN);
  const u = Math.pow(norm, 1 / ORBIT_VIS_EXP);
  return clampRRatio(1.0 + u * (GEO_REF_RATIO - 1.0));
}

export function circularSpeedKmS(rRatio: number): number {
  const rKm = rRatio * EARTH_RADIUS_KM;
  return Math.sqrt(EARTH_GM_KM3_S2 / rKm);
}

export function circularPeriodSeconds(rRatio: number): number {
  const rKm = rRatio * EARTH_RADIUS_KM;
  return 2 * Math.PI * Math.sqrt(Math.pow(rKm, 3) / EARTH_GM_KM3_S2);
}

export function gravityAccelMS2(rRatio: number): number {
  const rKm = rRatio * EARTH_RADIUS_KM;
  return (EARTH_GM_KM3_S2 * 1000) / (rKm * rKm);
}

/**
 * Solves Kepler's equation M = E - e sin(E) for eccentric anomaly E
 * using Newton-Raphson iteration to machine precision.
 */
export function solveKeplerE(meanAnomaly: number, eccentricity: number): number {
  let E = meanAnomaly + eccentricity * Math.sin(meanAnomaly);
  for (let i = 0; i < 8; i++) {
    const f = E - eccentricity * Math.sin(E) - meanAnomaly;
    const fp = 1 - eccentricity * Math.cos(E);
    const delta = f / fp;
    E -= delta;
    if (Math.abs(delta) < 1e-10) break;
  }
  return E;
}

export interface HohmannParams {
  r1: number;
  r2: number;
  aRatio: number;
  e: number;
  v1Circular: number;
  vPerigee: number;
  vApogee: number;
  v2Circular: number;
  deltaV1: number;
  deltaV2: number;
  transferHalfSec: number;
  transferHalfMin: number;
}

export function computeHohmannParams(r1Raw: number, r2Raw: number): HohmannParams {
  const r1 = clampHohmannR1(r1Raw);
  const r2 = Math.max(r1 + 0.5, clampHohmannR2(r2Raw));
  const r1Km = r1 * EARTH_RADIUS_KM;
  const r2Km = r2 * EARTH_RADIUS_KM;
  const aRatio = 0.5 * (r1 + r2);
  const aKm = aRatio * EARTH_RADIUS_KM;
  const e = (r2 - r1) / (r2 + r1);

  const v1Circular = Math.sqrt(EARTH_GM_KM3_S2 / r1Km);
  const v2Circular = Math.sqrt(EARTH_GM_KM3_S2 / r2Km);
  const vPerigee = Math.sqrt(EARTH_GM_KM3_S2 * (2 / r1Km - 1 / aKm));
  const vApogee = Math.sqrt(EARTH_GM_KM3_S2 * (2 / r2Km - 1 / aKm));

  const transferHalfSec = Math.PI * Math.sqrt(Math.pow(aKm, 3) / EARTH_GM_KM3_S2);

  return {
    r1,
    r2,
    aRatio,
    e,
    v1Circular,
    vPerigee,
    vApogee,
    v2Circular,
    deltaV1: vPerigee - v1Circular,
    deltaV2: v2Circular - vApogee,
    transferHalfSec,
    transferHalfMin: transferHalfSec / 60,
  };
}

export interface SatelliteKinematicState {
  /** Active satellite visual radius & polar angle (rad, CCW in XZ plane) */
  activeRVis: number;
  activeAngle: number;
  /** Tangent direction angle in XZ plane for velocity arrow & spacecraft heading */
  tangentAngle: number;
  /** Reference satellites (circular mode) */
  leoAngle: number;
  geoAngle: number;
  /** Earth rotation angle (rad) */
  earthRotation: number;
  /** Thruster plume intensity 0..1 */
  burnIntensity: number;
  telemetry: SatelliteTelemetry;
}

export function getSimulationDuration(config: SatelliteConfig): number {
  return config.mode === 'circular' ? CIRCULAR_SIM_DURATION : HOHMANN_SIM_DURATION;
}

/**
 * Evaluates exact orbital kinematics and telemetry at simulation time t.
 */
export function evaluateSatelliteState(
  config: SatelliteConfig,
  rawTime: number
): SatelliteKinematicState {
  const duration = getSimulationDuration(config);
  const t = Math.max(0, Math.min(duration, rawTime));
  const hohmann = computeHohmannParams(config.hohmannR1, config.hohmannR2);
  const tBurn1 = HOHMANN_STAGE1_DUR;
  const tBurn2 = HOHMANN_STAGE1_DUR + HOHMANN_STAGE2_DUR;

  // Earth rotates synchronously with GEO (24 h = 2π rad)
  const geoPeriodSec = circularPeriodSeconds(GEO_REF_RATIO);
  const simHours = t; // 1 sim s = 1 physical hour in circular mode
  const physSecCircular = simHours * 3600;
  const earthRotation = (2 * Math.PI * physSecCircular) / geoPeriodSec;

  if (config.mode === 'circular') {
    const rRatio = clampRRatio(config.rRatio);
    const rKm = rRatio * EARTH_RADIUS_KM;
    const altitudeKm = rKm - EARTH_RADIUS_KM;
    const speedKmS = circularSpeedKmS(rRatio);
    const periodSec = circularPeriodSeconds(rRatio);
    const periodMin = periodSec / 60;
    const periodHour = periodSec / 3600;
    const accelMS2 = gravityAccelMS2(rRatio);
    const omegaDegPerH = 360 / periodHour;

    const activeAngle = (2 * Math.PI * physSecCircular) / periodSec;
    const leoAngle = (2 * Math.PI * physSecCircular) / circularPeriodSeconds(LEO_REF_RATIO);
    const geoAngle = (2 * Math.PI * physSecCircular) / geoPeriodSec;

    // Specific energies normalized by E0 = GM / R地
    const v1Sq = FIRST_COSMIC_SPEED_KMS * FIRST_COSMIC_SPEED_KMS;
    const ekNorm = (speedKmS * speedKmS) / (2 * v1Sq);
    const epNorm = -1 / rRatio;
    const eTotalNorm = ekNorm + epNorm;

    const stageLabel =
      Math.abs(rRatio - GEO_REF_RATIO) < 0.08
        ? '同步轨道运行'
        : rRatio <= 1.25
          ? '近地低轨运行'
          : '中轨圆周运行';

    return {
      activeRVis: physicalToVisualRadius(rRatio),
      activeAngle,
      tangentAngle: activeAngle + Math.PI / 2,
      leoAngle,
      geoAngle,
      earthRotation,
      burnIntensity: 0,
      telemetry: {
        t,
        duration,
        rKm,
        altitudeKm,
        rRatio,
        speedKmS,
        periodMin,
        periodHour,
        accelMS2,
        omegaDegPerH,
        stageLabel,
        deltaV1: hohmann.deltaV1,
        deltaV2: hohmann.deltaV2,
        ekNorm,
        epNorm,
        eTotalNorm,
        v1Circular: hohmann.v1Circular,
        vPerigee: hohmann.vPerigee,
        vApogee: hohmann.vApogee,
        v2Circular: hohmann.v2Circular,
        transferHalfMin: hohmann.transferHalfMin,
        burnPhase: 'none',
        tBurn1,
        tBurn2,
      },
    };
  }

  // Hohmann 3-stage transfer mode
  let rRatio: number;
  let activeAngle: number;
  let tangentAngle: number;
  let speedKmS: number;
  let periodSec: number;
  let stageLabel: string;

  const burnWindow = 0.48;
  let burnIntensity = 0;
  let burnPhase: 'none' | 'perigee' | 'apogee' = 'none';

  if (Math.abs(t - tBurn1) < burnWindow) {
    burnPhase = 'perigee';
    burnIntensity = 1 - Math.abs(t - tBurn1) / burnWindow;
  } else if (Math.abs(t - tBurn2) < burnWindow) {
    burnPhase = 'apogee';
    burnIntensity = 1 - Math.abs(t - tBurn2) / burnWindow;
  }

  if (t < tBurn1) {
    // Stage 1: Low circular orbit ending at perigee (angle = 0)
    const u = t / HOHMANN_STAGE1_DUR;
    rRatio = hohmann.r1;
    activeAngle = (u - 1) * Math.PI * 2;
    tangentAngle = activeAngle + Math.PI / 2;
    speedKmS = hohmann.v1Circular;
    periodSec = circularPeriodSeconds(hohmann.r1);
    stageLabel = burnPhase === 'perigee' ? '近地点点火加速' : '低轨圆周运行';
  } else if (t < tBurn2) {
    // Stage 2: Exact Keplerian transfer ellipse from perigee (0) to apogee (pi)
    const u = (t - tBurn1) / HOHMANN_STAGE2_DUR;
    const meanAnomaly = u * Math.PI;
    const E = solveKeplerE(meanAnomaly, hohmann.e);
    const sinHalfE = Math.sin(E / 2);
    const cosHalfE = Math.cos(E / 2);
    const trueAnomaly =
      2 * Math.atan2(Math.sqrt(1 + hohmann.e) * sinHalfE, Math.sqrt(1 - hohmann.e) * cosHalfE);

    rRatio = hohmann.aRatio * (1 - hohmann.e * Math.cos(E));
    activeAngle = trueAnomaly;

    // Exact flight-path angle gamma: tan(gamma) = (e sin nu) / (1 + e cos nu)
    const flightPathGamma = Math.atan2(
      hohmann.e * Math.sin(trueAnomaly),
      1 + hohmann.e * Math.cos(trueAnomaly)
    );
    tangentAngle = activeAngle + Math.PI / 2 - flightPathGamma;

    const rKmNow = rRatio * EARTH_RADIUS_KM;
    const aKm = hohmann.aRatio * EARTH_RADIUS_KM;
    speedKmS = Math.sqrt(EARTH_GM_KM3_S2 * (2 / rKmNow - 1 / aKm));
    periodSec = hohmann.transferHalfSec * 2;
    stageLabel =
      burnPhase === 'perigee'
        ? '近地点点火加速'
        : burnPhase === 'apogee'
          ? '远地点点火圆化'
          : '霍曼椭圆转移';
  } else {
    // Stage 3: High circular orbit starting from apogee (angle = pi)
    const u = (t - tBurn2) / HOHMANN_STAGE3_DUR;
    rRatio = hohmann.r2;
    activeAngle = Math.PI + u * Math.PI * 2;
    tangentAngle = activeAngle + Math.PI / 2;
    speedKmS = hohmann.v2Circular;
    periodSec = circularPeriodSeconds(hohmann.r2);
    stageLabel = burnPhase === 'apogee' ? '远地点点火圆化' : '高轨圆周运行';
  }

  const rKm = rRatio * EARTH_RADIUS_KM;
  const altitudeKm = rKm - EARTH_RADIUS_KM;
  const periodMin = periodSec / 60;
  const periodHour = periodSec / 3600;
  const accelMS2 = gravityAccelMS2(rRatio);
  const omegaDegPerH = 360 / periodHour;

  const v1Sq = FIRST_COSMIC_SPEED_KMS * FIRST_COSMIC_SPEED_KMS;
  const ekNorm = (speedKmS * speedKmS) / (2 * v1Sq);
  const epNorm = -1 / rRatio;
  const eTotalNorm = ekNorm + epNorm;

  return {
    activeRVis: physicalToVisualRadius(rRatio),
    activeAngle,
    tangentAngle,
    leoAngle: 0,
    geoAngle: 0,
    earthRotation: t * 0.14,
    burnIntensity,
    telemetry: {
      t,
      duration,
      rKm,
      altitudeKm,
      rRatio,
      speedKmS,
      periodMin,
      periodHour,
      accelMS2,
      omegaDegPerH,
      stageLabel,
      deltaV1: hohmann.deltaV1,
      deltaV2: hohmann.deltaV2,
      ekNorm,
      epNorm,
      eTotalNorm,
      v1Circular: hohmann.v1Circular,
      vPerigee: hohmann.vPerigee,
      vApogee: hohmann.vApogee,
      v2Circular: hohmann.v2Circular,
      transferHalfMin: hohmann.transferHalfMin,
      burnPhase,
      tBurn1,
      tBurn2,
    },
  };
}
