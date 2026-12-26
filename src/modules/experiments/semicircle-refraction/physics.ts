import {
  ANGLE_MAX_DEG,
  ANGLE_MIN_DEG,
  DISPERSION_DELTA_N,
  IncidenceMode,
  MATERIAL_PRESETS,
  N_MAX,
  N_MIN,
  RaySolution,
  SemicircleRefractionConfig,
  SemicircleRefractionTelemetry,
} from './types';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function clampRefractiveIndex(n: number): number {
  return Math.min(N_MAX, Math.max(N_MIN, Math.round(n * 1000) / 1000));
}

export function clampIncidentAngleDeg(deg: number): number {
  return Math.min(ANGLE_MAX_DEG, Math.max(ANGLE_MIN_DEG, Math.round(deg * 10) / 10));
}

/**
 * Exact critical angle C = arcsin(1 / n) in degrees.
 */
export function computeCriticalAngleDeg(n: number): number {
  const safeN = Math.max(1.0001, n);
  return Math.asin(1 / safeN) * RAD_TO_DEG;
}

/**
 * Solves Snell's Law and exact unpolarized Fresnel equations R = (Rs + Rp) / 2, T = 1 - R.
 */
export function solveSingleRay(
  nGlass: number,
  incidentAngleDeg: number,
  mode: IncidenceMode
): RaySolution {
  const n = Math.max(1.01, nGlass);
  const criticalAngleDeg = computeCriticalAngleDeg(n);
  const iDeg = Math.min(89.9, Math.max(0, incidentAngleDeg));
  const iRad = iDeg * DEG_TO_RAD;

  const n1 = mode === 'glass-to-air' ? n : 1.0;
  const n2 = mode === 'glass-to-air' ? 1.0 : n;

  const sinI = Math.sin(iRad);
  const sinR = (n1 / n2) * sinI;

  // Total Internal Reflection check (only possible when n1 > n2)
  if (sinR >= 1 - 1e-6) {
    return {
      n,
      criticalAngleDeg,
      incidentAngleDeg: iDeg,
      reflectedAngleDeg: iDeg,
      refractedAngleDeg: null,
      isTIR: true,
      reflectanceR: 1,
      transmittanceT: 0,
    };
  }

  const rRad = Math.asin(Math.max(0, Math.min(1, sinR)));
  const rDeg = rRad * RAD_TO_DEG;

  const cosI = Math.cos(iRad);
  const cosR = Math.cos(rRad);

  const denomS = n1 * cosI + n2 * cosR;
  const denomP = n1 * cosR + n2 * cosI;

  const rs = denomS > 1e-9 ? (n1 * cosI - n2 * cosR) / denomS : 0;
  const rp = denomP > 1e-9 ? (n1 * cosR - n2 * cosI) / denomP : 0;

  const reflectanceR = Math.min(1, Math.max(0, 0.5 * (rs * rs + rp * rp)));
  const transmittanceT = Math.max(0, 1 - reflectanceR);

  return {
    n,
    criticalAngleDeg,
    incidentAngleDeg: iDeg,
    reflectedAngleDeg: iDeg,
    refractedAngleDeg: rDeg,
    isTIR: false,
    reflectanceR,
    transmittanceT,
  };
}

export function resolveMaterialName(n: number): string {
  for (const preset of MATERIAL_PRESETS) {
    if (Math.abs(preset.n - n) < 0.008) {
      return preset.shortName;
    }
  }
  return '自定义介质';
}

export function solveSemicircleRefraction(
  config: SemicircleRefractionConfig
): SemicircleRefractionTelemetry {
  const n = config.refractiveIndex;
  const nRed = Math.max(1.05, n - DISPERSION_DELTA_N);
  const nViolet = n + DISPERSION_DELTA_N;

  return {
    mode: config.mode,
    dualColor: config.dualColor,
    primary: solveSingleRay(n, config.incidentAngleDeg, config.mode),
    red: solveSingleRay(nRed, config.incidentAngleDeg, config.mode),
    violet: solveSingleRay(nViolet, config.incidentAngleDeg, config.mode),
    materialName: resolveMaterialName(n),
  };
}

export interface CurveSamplePoint {
  iDeg: number;
  rDeg: number | null;
  reflectanceR: number;
}

/**
 * Samples r(i) and Fresnel R(i) across [0°, 85°] for the DataSheet SVG graph.
 */
export function sampleRefractionCurve(
  nGlass: number,
  mode: IncidenceMode,
  steps = 170
): CurveSamplePoint[] {
  const pts: CurveSamplePoint[] = [];
  for (let k = 0; k <= steps; k++) {
    const iDeg = (k / steps) * ANGLE_MAX_DEG;
    const sol = solveSingleRay(nGlass, iDeg, mode);
    pts.push({
      iDeg,
      rDeg: sol.refractedAngleDeg,
      reflectanceR: sol.reflectanceR,
    });
  }
  return pts;
}
