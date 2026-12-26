import {
  BUMPER_LEN_M,
  CollisionConfig,
  CollisionMode,
  CollisionPhase,
  CollisionTelemetry,
  GLIDER_HALF_M,
  SPRING_MIN_LEN_M,
  SPRING_REST_LEN_M,
  TRACK_LIMIT_M,
} from './types';

export function getContactDistanceM(mode: CollisionMode): number {
  if (mode === 'spring') {
    return 2 * GLIDER_HALF_M + SPRING_REST_LEN_M;
  }
  return 2 * GLIDER_HALF_M + 2 * BUMPER_LEN_M;
}

/**
 * Ensures initial glider positions respect track bounds and mode contact spacing
 * so gliders never start overlapping when switching between modes.
 */
export function normalizeInitialPositions(config: CollisionConfig): {
  x1Init: number;
  x2Init: number;
} {
  const dContact = getContactDistanceM(config.mode);
  const minGap = 0.08;
  const minSep = dContact + minGap;

  let x1 = Math.max(-TRACK_LIMIT_M, Math.min(TRACK_LIMIT_M - minSep, config.x1Init));
  let x2 = Math.max(-TRACK_LIMIT_M + minSep, Math.min(TRACK_LIMIT_M, config.x2Init));

  if (x2 - x1 < minSep) {
    const mid = (x1 + x2) / 2;
    x1 = mid - minSep / 2;
    x2 = mid + minSep / 2;
    if (x1 < -TRACK_LIMIT_M) {
      x1 = -TRACK_LIMIT_M;
      x2 = x1 + minSep;
    } else if (x2 > TRACK_LIMIT_M) {
      x2 = TRACK_LIMIT_M;
      x1 = x2 - minSep;
    }
  }

  return { x1Init: x1, x2Init: x2 };
}

function timeToTrackEdge(x0: number, v: number): number {
  if (Math.abs(v) < 1e-4) return Infinity;
  if (v > 0) {
    return Math.max(0, (TRACK_LIMIT_M - x0) / v);
  }
  return Math.max(0, (-TRACK_LIMIT_M - x0) / v);
}

/**
 * Exact analytical time-domain solver for 1D collisions:
 * 1. Elastic (e = 1): exact momentum & kinetic energy conservation
 * 2. Completely Inelastic (e = 0): exact latching at v共 with E损 = 1/2 μ (v1 - v2)²
 * 3. Spring-Mediated Collision: exact analytical harmonic oscillator during contact
 */
export function solveCollisionAtTime(
  config: CollisionConfig,
  rawTime: number
): CollisionTelemetry {
  const { mode, m1, m2, v1: v1_0, v2: v2_0, k } = config;
  const { x1Init, x2Init } = normalizeInitialPositions(config);
  const dContact = getContactDistanceM(mode);

  const mSum = m1 + m2;
  const mu = (m1 * m2) / mSum;
  const vCommon = (m1 * v1_0 + m2 * v2_0) / mSum;
  const pInitial = m1 * v1_0 + m2 * v2_0;
  const ek1_0 = 0.5 * m1 * v1_0 * v1_0;
  const ek2_0 = 0.5 * m2 * v2_0 * v2_0;
  const eInitial = ek1_0 + ek2_0;

  const vRel0 = v1_0 - v2_0;
  const epMax = vRel0 > 1e-4 ? 0.5 * mu * vRel0 * vRel0 : 0;
  const gap0 = Math.max(0, x2Init - x1Init - dContact);

  // Check if a collision occurs within the track
  const willCollideRaw = vRel0 > 1e-4;
  const tImpactRaw = willCollideRaw ? gap0 / vRel0 : Infinity;
  const x1AtImpact = x1Init + v1_0 * tImpactRaw;
  const x2AtImpact = x2Init + v2_0 * tImpactRaw;
  const impactInsideTrack =
    willCollideRaw &&
    x1AtImpact >= -TRACK_LIMIT_M - 1e-3 &&
    x2AtImpact <= TRACK_LIMIT_M + 1e-3;

  if (!impactInsideTrack) {
    const tEdge1 = timeToTrackEdge(x1Init, v1_0);
    const tEdge2 = timeToTrackEdge(x2Init, v2_0);
    const tEdge = Math.min(tEdge1, tEdge2);
    const duration = Number.isFinite(tEdge)
      ? Math.max(0.8, Math.min(4.0, tEdge))
      : 2.5;
    const t = Math.max(0, Math.min(rawTime, duration));

    const x1 = Math.max(-TRACK_LIMIT_M, Math.min(TRACK_LIMIT_M, x1Init + v1_0 * t));
    const x2 = Math.max(-TRACK_LIMIT_M, Math.min(TRACK_LIMIT_M, x2Init + v2_0 * t));
    const p1 = m1 * v1_0;
    const p2 = m2 * v2_0;

    return {
      time: t,
      duration,
      x1,
      x2,
      v1: v1_0,
      v2: v2_0,
      p1,
      p2,
      pTotal: p1 + p2,
      pInitial,
      ek1: ek1_0,
      ek2: ek2_0,
      epSpring: 0,
      eLoss: 0,
      eTotal: eInitial,
      eInitial,
      vCommon,
      epMax: 0,
      springCompression: 0,
      springVisualLen: SPRING_REST_LEN_M,
      phase: 'before',
      willCollide: false,
      tImpact: null,
      tMinDist: null,
      tSeparate: null,
    };
  }

  const tImpact = tImpactRaw;
  const v1Elastic = ((m1 - m2) * v1_0 + 2 * m2 * v2_0) / mSum;
  const v2Elastic = ((m2 - m1) * v2_0 + 2 * m1 * v1_0) / mSum;

  const omega = Math.sqrt(k / mu);
  const tContactDur = mode === 'spring' ? Math.PI / omega : 0;
  const tMinDist = mode === 'spring' ? tImpact + tContactDur * 0.5 : tImpact;
  const tSeparate =
    mode === 'inelastic' ? null : mode === 'spring' ? tImpact + tContactDur : tImpact;

  // Positions at end of contact
  const x1Sep =
    mode === 'spring' ? x1AtImpact + vCommon * tContactDur : x1AtImpact;
  const x2Sep =
    mode === 'spring' ? x2AtImpact + vCommon * tContactDur : x2AtImpact;

  const v1After = mode === 'inelastic' ? vCommon : v1Elastic;
  const v2After = mode === 'inelastic' ? vCommon : v2Elastic;

  // Compute natural playback duration ending right before track edges
  const tAfterStart = mode === 'spring' ? tImpact + tContactDur : tImpact;
  const tEdgeAfter1 = timeToTrackEdge(x1Sep, v1After);
  const tEdgeAfter2 = timeToTrackEdge(x2Sep, v2After);
  const tEdgeAfter = Math.min(tEdgeAfter1, tEdgeAfter2);
  const rawDuration = Number.isFinite(tEdgeAfter)
    ? tAfterStart + tEdgeAfter
    : tAfterStart + 1.4;
  const duration = Math.max(tAfterStart + 0.45, Math.min(4.8, rawDuration));

  const t = Math.max(0, Math.min(rawTime, duration));

  let x1: number;
  let x2: number;
  let v1: number;
  let v2: number;
  let epSpring = 0;
  let eLoss = 0;
  let springCompression = 0;
  let springVisualLen = SPRING_REST_LEN_M;
  let phase: CollisionPhase;

  if (t < tImpact) {
    phase = 'before';
    x1 = x1Init + v1_0 * t;
    x2 = x2Init + v2_0 * t;
    v1 = v1_0;
    v2 = v2_0;
  } else if (mode === 'spring' && t < tImpact + tContactDur) {
    phase = 'contact';
    const tau = t - tImpact;
    const sinW = Math.sin(omega * tau);
    const cosW = Math.cos(omega * tau);

    const deltaMax = vRel0 / omega;
    springCompression = deltaMax * sinW;
    const vRel = vRel0 * cosW;

    v1 = vCommon + (m2 / mSum) * vRel;
    v2 = vCommon - (m1 / mSum) * vRel;
    epSpring = 0.5 * k * springCompression * springCompression;

    // Preserve exact analytical values; smoothly cap visual compression only if extreme
    const maxVisComp = SPRING_REST_LEN_M - SPRING_MIN_LEN_M;
    const visScale = deltaMax > maxVisComp ? maxVisComp / deltaMax : 1;
    const visComp = springCompression * visScale;
    springVisualLen = SPRING_REST_LEN_M - visComp;

    const xCmImp = (m1 * x1AtImpact + m2 * x2AtImpact) / mSum;
    const xCm = xCmImp + vCommon * tau;
    const sepVis = dContact - visComp;
    x1 = xCm - (m2 / mSum) * sepVis;
    x2 = xCm + (m1 / mSum) * sepVis;
  } else if (mode === 'inelastic') {
    phase = 'contact';
    const dtAfter = t - tImpact;
    x1 = x1AtImpact + vCommon * dtAfter;
    x2 = x2AtImpact + vCommon * dtAfter;
    v1 = vCommon;
    v2 = vCommon;
    eLoss = epMax;
  } else {
    phase = 'after';
    const dtAfter = t - tAfterStart;
    x1 = x1Sep + v1After * dtAfter;
    x2 = x2Sep + v2After * dtAfter;
    v1 = v1After;
    v2 = v2After;
  }

  // Clamp visual positions gently inside track limits
  x1 = Math.max(-TRACK_LIMIT_M, Math.min(TRACK_LIMIT_M, x1));
  x2 = Math.max(-TRACK_LIMIT_M, Math.min(TRACK_LIMIT_M, x2));

  const p1 = m1 * v1;
  const p2 = m2 * v2;
  const ek1 = 0.5 * m1 * v1 * v1;
  const ek2 = 0.5 * m2 * v2 * v2;
  const eTotal = ek1 + ek2 + epSpring;

  return {
    time: t,
    duration,
    x1,
    x2,
    v1,
    v2,
    p1,
    p2,
    pTotal: p1 + p2,
    pInitial,
    ek1,
    ek2,
    epSpring,
    eLoss,
    eTotal,
    eInitial,
    vCommon,
    epMax,
    springCompression,
    springVisualLen,
    phase,
    willCollide: true,
    tImpact,
    tMinDist,
    tSeparate,
  };
}
