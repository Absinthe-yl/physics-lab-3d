import {
  INCLINE_MAX_THETA_DEG,
  INCLINE_MIN_THETA_DEG,
  InclineTelemetry,
  LinkedRodProjectileConfig,
  ROD_MAX_THETA_DEG,
  ROD_MIN_THETA_DEG,
  RodTelemetry,
} from './types';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function clampRodTheta(deg: number): number {
  return Math.max(ROD_MIN_THETA_DEG, Math.min(ROD_MAX_THETA_DEG, deg));
}

export function clampInclineTheta(deg: number): number {
  return Math.max(INCLINE_MIN_THETA_DEG, Math.min(INCLINE_MAX_THETA_DEG, deg));
}

/**
 * Computes exact rigid-rod corner kinematics for angle theta (between rod and vertical wall).
 * Inextensible constraint: v1 cos(theta) = v2 sin(theta) = v_rod => v1 = v2 tan(theta).
 */
export function solveLinkedRod(
  rodLengthM: number,
  rodThetaDeg: number,
  v2: number
): RodTelemetry {
  const thetaDeg = clampRodTheta(rodThetaDeg);
  const thetaRad = thetaDeg * DEG2RAD;
  const sinT = Math.sin(thetaRad);
  const cosT = Math.cos(thetaRad);
  const tanT = sinT / cosT;

  const yAM = rodLengthM * cosT;
  const xBM = rodLengthM * sinT;

  const v1 = v2 * tanT;
  const vRodA = v1 * cosT;
  const vRodB = v2 * sinT;
  const vPerpA = v1 * sinT;
  const vPerpB = v2 * cosT;

  const xMin = rodLengthM * Math.sin(ROD_MIN_THETA_DEG * DEG2RAD);
  const xMax = rodLengthM * Math.sin(ROD_MAX_THETA_DEG * DEG2RAD);
  const safeV2 = Math.max(0.1, v2);
  const durationS = (xMax - xMin) / safeV2;
  const timeS = Math.max(0, Math.min(durationS, (xBM - xMin) / safeV2));

  return {
    thetaDeg,
    thetaRad,
    yAM,
    xBM,
    v2,
    v1,
    vRodA,
    vRodB,
    vPerpA,
    vPerpB,
    durationS,
    timeS,
  };
}

/**
 * Given playback time t in [0, durationS], returns the corresponding rod angle theta (deg)
 * when bottom slider B moves rightward at constant speed v2 from theta = 15 deg to 75 deg.
 */
export function rodThetaAtTime(
  rodLengthM: number,
  v2: number,
  timeS: number
): number {
  const xMin = rodLengthM * Math.sin(ROD_MIN_THETA_DEG * DEG2RAD);
  const xMax = rodLengthM * Math.sin(ROD_MAX_THETA_DEG * DEG2RAD);
  const x = Math.max(xMin, Math.min(xMax, xMin + Math.max(0.1, v2) * timeS));
  const sinT = Math.max(-1, Math.min(1, x / Math.max(0.1, rodLengthM)));
  return clampRodTheta(Math.asin(sinT) * RAD2DEG);
}

/**
 * Computes exact horizontal projectile motion landing on a smooth inclined plane of angle theta.
 * Key high-school theorem:
 *   y / x = (0.5 g t^2) / (v0 t) = tan(theta)  =>  t_land = 2 v0 tan(theta) / g
 *   tan(alpha) = vy / v0 = g t_land / v0 = 2 tan(theta)  (independent of v0)
 */
export function solveInclineProjectile(
  inclineThetaDeg: number,
  v0: number,
  gravity: number,
  timeS: number
): InclineTelemetry {
  const thetaDeg = clampInclineTheta(inclineThetaDeg);
  const thetaRad = thetaDeg * DEG2RAD;
  const tanTheta = Math.tan(thetaRad);
  const cosTheta = Math.cos(thetaRad);

  const tLandS = (2 * v0 * tanTheta) / gravity;
  const xLandM = (2 * v0 * v0 * tanTheta) / gravity;
  const yLandM = (2 * v0 * v0 * tanTheta * tanTheta) / gravity;
  const sLandM = xLandM / cosTheta;

  const tanAlphaLand = 2 * tanTheta;
  const alphaLandDeg = Math.atan(tanAlphaLand) * RAD2DEG;
  const vLand = v0 * Math.sqrt(1 + 4 * tanTheta * tanTheta);

  const clampedT = Math.max(0, Math.min(tLandS, timeS));
  const xM = v0 * clampedT;
  const yM = 0.5 * gravity * clampedT * clampedT;
  const vx = v0;
  const vy = gravity * clampedT;
  const speed = Math.hypot(vx, vy);
  const alphaCurDeg = Math.atan2(vy, vx) * RAD2DEG;
  const landed = clampedT >= tLandS - 1e-4;

  return {
    thetaDeg,
    thetaRad,
    v0,
    gravity,
    tLandS,
    xLandM,
    yLandM,
    sLandM,
    alphaLandDeg,
    tanTheta,
    tanAlphaLand,
    vLand,
    timeS: clampedT,
    xM,
    yM,
    vx,
    vy,
    speed,
    alphaCurDeg,
    landed,
  };
}

export function solveInitialTelemetry(
  config: LinkedRodProjectileConfig
): { rod: RodTelemetry; incline: InclineTelemetry } {
  const rod = solveLinkedRod(config.rodLengthM, config.rodThetaDeg, config.sliderSpeedV2);
  const inclineFull = solveInclineProjectile(
    config.inclineThetaDeg,
    config.launchSpeedV0,
    config.gravity,
    100 // default preview at landing point so tan(alpha)=2tan(theta) is immediately visible
  );
  return { rod, incline: inclineFull };
}
