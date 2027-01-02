import {
  ANGLE_MAX_DEG,
  ANGLE_MIN_DEG,
  CM_TO_WORLD,
  D_MAX_CM,
  D_MIN_CM,
  ERROR_BOUNDARY_SHIFT_CM,
  MATERIAL_PRESETS,
  N_MAX,
  N_MIN,
  ORIGIN_X,
  ParallelGlassConfig,
  ParallelGlassTelemetry,
  Vec2,
} from './types';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function clampRefractiveIndex(n: number): number {
  return Math.min(N_MAX, Math.max(N_MIN, Math.round(n * 100) / 100));
}

export function clampThicknessCm(d: number): number {
  return Math.min(D_MAX_CM, Math.max(D_MIN_CM, Math.round(d * 10) / 10));
}

export function clampIncidentAngleDeg(deg: number): number {
  return Math.min(ANGLE_MAX_DEG, Math.max(ANGLE_MIN_DEG, Math.round(deg * 2) / 2));
}

export function resolveMaterialName(n: number): string {
  const match = MATERIAL_PRESETS.find((p) => Math.abs(p.n - n) < 0.015);
  return match ? match.shortName : '自定义介质';
}

/**
 * Exact analytical solution for a parallel-sided glass slab of thickness d and index n.
 * - Upper face: sin r = sin i / n
 * - Lower face (parallel): internal angle = r < C always -> never TIR, exiting angle i' === i
 * - Lateral shift: Δx = d sin(i - r) / cos r
 * - Outward boundary shift error δd: tan r测 = (d tan r + δd tan i) / (d + δd) > tan r -> n测 < n真
 */
export function solveParallelGlass(
  config: ParallelGlassConfig
): ParallelGlassTelemetry {
  const n = clampRefractiveIndex(config.refractiveIndex);
  const d = clampThicknessCm(config.thicknessCm);
  const iDeg = clampIncidentAngleDeg(config.incidentAngleDeg);
  const iRad = iDeg * DEG2RAD;

  const sinI = Math.sin(iRad);
  const sinR = Math.min(1, Math.max(-1, sinI / n));
  const rRad = Math.asin(sinR);
  const rDeg = rRad * RAD2DEG;
  const criticalAngleDeg = Math.asin(1 / n) * RAD2DEG;

  const cosR = Math.cos(rRad);
  const interfaceShiftCm = d * Math.tan(rRad);
  const lateralShiftCm =
    iDeg < 0.001 ? 0 : (d * Math.sin(iRad - rRad)) / Math.max(cosR, 1e-6);

  // Error analysis when lower boundary bb' is drawn shifted outward by δd
  const errorShiftCm = ERROR_BOUNDARY_SHIFT_CM;
  let measuredRefractedDeg = rDeg;
  let measuredSinR = sinR;
  let measuredN = n;

  if (config.boundaryShiftError && iDeg >= 0.5) {
    const tanRMeas =
      (d * Math.tan(rRad) + errorShiftCm * Math.tan(iRad)) /
      (d + errorShiftCm);
    const rMeasRad = Math.atan(tanRMeas);
    measuredRefractedDeg = rMeasRad * RAD2DEG;
    measuredSinR = Math.sin(rMeasRad);
    measuredN = sinI / Math.max(measuredSinR, 1e-6);
  }

  return {
    mode: config.mode,
    refractiveIndex: n,
    thicknessCm: d,
    incidentAngleDeg: iDeg,
    refractedAngleDeg: rDeg,
    exitAngleDeg: iDeg,
    criticalAngleDeg,
    sinI,
    sinR,
    interfaceShiftCm,
    lateralShiftCm,
    materialName: resolveMaterialName(n),
    boundaryShiftError: config.boundaryShiftError,
    errorShiftCm,
    measuredRefractedDeg,
    measuredSinR,
    measuredN,
  };
}

export interface SlabRayGeometry {
  halfD: number;
  zUpper: number;
  zLower: number;
  /** Incidence point O on aa' */
  pointO: Vec2;
  /** Exit point O' on bb' */
  pointExit: Vec2;
  /** Unit direction of incident & exiting rays (+X, +Z) */
  dirIncident: Vec2;
  /** Unit direction of internal refracted ray (+X, +Z) */
  dirRefracted: Vec2;
  /** Unit right-perpendicular vector to incident/exiting rays pointing from exiting ray to virtual extension */
  dirPerp: Vec2;
  /** Lateral shift in world units */
  lateralShiftWorld: number;
  /** Misdrawn lower boundary Z when boundaryShiftError is active */
  zLowerErr: number;
  /** Misdrawn intersection O'测 on shifted boundary */
  pointExitErr: Vec2;
}

/**
 * Computes exact 2D (x, z) coordinates on the drawing board for rendering rays, pins, and Δx arrows.
 */
export function computeSlabRayGeometry(
  telemetry: ParallelGlassTelemetry
): SlabRayGeometry {
  const dWorld = telemetry.thicknessCm * CM_TO_WORLD;
  const halfD = dWorld / 2;
  const zUpper = -halfD;
  const zLower = halfD;

  const iRad = telemetry.incidentAngleDeg * DEG2RAD;
  const rRad = telemetry.refractedAngleDeg * DEG2RAD;

  const dirIncident: Vec2 = { x: Math.sin(iRad), z: Math.cos(iRad) };
  const dirRefracted: Vec2 = { x: Math.sin(rRad), z: Math.cos(rRad) };
  // Unit perpendicular vector pointing from exiting ray toward virtual extension line
  const dirPerp: Vec2 = { x: Math.cos(iRad), z: -Math.sin(iRad) };

  const pointO: Vec2 = { x: ORIGIN_X, z: zUpper };
  const shiftWorld = telemetry.interfaceShiftCm * CM_TO_WORLD;
  const pointExit: Vec2 = { x: ORIGIN_X + shiftWorld, z: zLower };
  const lateralShiftWorld = telemetry.lateralShiftCm * CM_TO_WORLD;

  const errShiftWorld = telemetry.errorShiftCm * CM_TO_WORLD;
  const zLowerErr = zLower + errShiftWorld;
  const pointExitErr: Vec2 = {
    x: pointExit.x + errShiftWorld * Math.tan(iRad),
    z: zLowerErr,
  };

  return {
    halfD,
    zUpper,
    zLower,
    pointO,
    pointExit,
    dirIncident,
    dirRefracted,
    dirPerp,
    lateralShiftWorld,
    zLowerErr,
    pointExitErr,
  };
}
