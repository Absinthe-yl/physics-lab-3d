import {
  BLOCK_LENGTH_M,
  BlockPlankConfig,
  BlockPlankTelemetry,
  MotionRegime,
  PLANK_START_LEFT_M,
  TRACK_LENGTH_M,
} from './types';

export interface RegimeDynamics {
  regime: MotionRegime;
  regimeLabel: string;
  f1N: number;
  f2N: number;
  aAMax: number;
  aA: number;
  aB: number;
  fAB: number;
  fGround: number;
}

/**
 * Computes exact 3-regime accelerations and friction forces for a given pulling force F
 * applied horizontally to the lower plank B.
 */
export function evaluateDynamicsAtForce(
  config: BlockPlankConfig,
  forceN: number
): RegimeDynamics {
  const { blockMassKg: m, plankMassKg: M, mu1, mu2, gravity: g } = config;
  const totalMass = M + m;
  const f1N = mu2 * totalMass * g;
  const aAMax = mu1 * g;
  const f2N = (mu1 + mu2) * totalMass * g;
  const f1Max = mu1 * m * g;
  const eps = 1e-9;

  if (forceN <= f1N + eps) {
    return {
      regime: 'static',
      regimeLabel: '相对静止',
      f1N,
      f2N,
      aAMax,
      aA: 0,
      aB: 0,
      fAB: 0,
      fGround: Math.max(0, forceN),
    };
  }

  if (forceN <= f2N + eps) {
    const aCommon = (forceN - f1N) / totalMass;
    return {
      regime: 'together',
      regimeLabel: '共速加速',
      f1N,
      f2N,
      aAMax,
      aA: aCommon,
      aB: aCommon,
      fAB: m * aCommon,
      fGround: f1N,
    };
  }

  const aA = aAMax;
  const aB = (forceN - f1Max - f1N) / M;
  return {
    regime: 'slipping',
    regimeLabel: '相对滑动',
    f1N,
    f2N,
    aAMax,
    aA,
    aB,
    fAB: f1Max,
    fGround: f1N,
  };
}

/**
 * Available relative sliding distance from block A's initial position near the front
 * end of plank B back to plank B's rear edge.
 */
export function computeAvailableSlideM(plankLengthM: number): number {
  const frontMargin = 0.34;
  return Math.max(0.5, plankLengthM - frontMargin - BLOCK_LENGTH_M);
}

/**
 * Maximum forward travel of plank B along the 0-6 m calibrated track.
 * Reserves >= 0.78 m clearance before the 6 m stopper so the brass eyelet,
 * coil spring, and pull handle never clip through the right stopper.
 */
export function computeMaxPlankTravelM(plankLengthM: number): number {
  return Math.max(0.6, TRACK_LENGTH_M - PLANK_START_LEFT_M - plankLengthM - 0.78);
}

/**
 * Exact kinematic duration before either A reaches B's rear edge or B reaches track end.
 */
export function computeSimulationDuration(config: BlockPlankConfig): number {
  const dyn = evaluateDynamicsAtForce(config, config.forceN);
  if (dyn.regime === 'static' || dyn.aB <= 1e-6) {
    return 2.4;
  }

  const lAvail = computeAvailableSlideM(config.plankLengthM);
  const maxTravel = computeMaxPlankTravelM(config.plankLengthM);
  const tTrack = Math.sqrt((2 * maxTravel) / dyn.aB);

  const aRel = Math.max(0, dyn.aB - dyn.aA);
  const tFall = aRel > 1e-6 ? Math.sqrt((2 * lAvail) / aRel) : Infinity;

  return Math.min(3.2, Math.max(0.4, Math.min(tTrack, tFall)));
}

/**
 * Exact analytical state at time t (zero drift, zero numerical jitter).
 */
export function solveBlockPlankAtTime(
  config: BlockPlankConfig,
  rawTime: number
): BlockPlankTelemetry {
  const dyn = evaluateDynamicsAtForce(config, config.forceN);
  const duration = computeSimulationDuration(config);
  const t = Math.max(0, Math.min(duration, rawTime));
  const lAvail = computeAvailableSlideM(config.plankLengthM);

  const xADisp = 0.5 * dyn.aA * t * t;
  const xBDisp = 0.5 * dyn.aB * t * t;
  const vA = dyn.aA * t;
  const vB = dyn.aB * t;
  const xRel = Math.max(0, xBDisp - xADisp);

  // Frictional heat Q = μ₁ m g x_rel (0 when moving together since x_rel = 0)
  const heatQ = config.mu1 * config.blockMassKg * config.gravity * xRel;
  const slippedOff = dyn.regime === 'slipping' && xRel >= lAvail - 1e-3;

  return {
    ...dyn,
    time: t,
    duration,
    xADisp,
    xBDisp,
    vA,
    vB,
    xRel,
    lAvail,
    heatQ,
    slippedOff,
  };
}
