import {
  BOB_RADIUS_M,
  MAX_RELEASE_ANGLE_DEG,
  MAX_STRING_LENGTH_M,
  MIN_RELEASE_ANGLE_DEG,
  MIN_STRING_LENGTH_M,
  PendulumDataPoint,
  SimplePendulumConfig,
  SimplePendulumTelemetry,
} from './types';

export const FIXED_PHYSICS_DT = 1 / 480; // 480 Hz RK4 fixed step for zero energy drift

export function clampStringLength(l: number): number {
  return Math.max(MIN_STRING_LENGTH_M, Math.min(MAX_STRING_LENGTH_M, l));
}

export function clampReleaseAngle(deg: number): number {
  return Math.max(MIN_RELEASE_ANGLE_DEG, Math.min(MAX_RELEASE_ANGLE_DEG, deg));
}

export function computeEffectiveLength(stringLengthM: number, bobRadiusM = BOB_RADIUS_M): number {
  return stringLengthM + bobRadiusM;
}

export function computeTheoreticalPeriod(effectiveLengthM: number, g: number): number {
  return 2 * Math.PI * Math.sqrt(effectiveLengthM / g);
}

export function computeMeasuredG(lengthM: number, periodS: number): number {
  if (periodS <= 1e-6) return 0;
  return (4 * Math.PI * Math.PI * lengthM) / (periodS * periodS);
}

export interface PendulumState {
  theta: number;
  omega: number;
}

/**
 * Exact nonlinear simple pendulum RK4 step:
 *   dθ/dt = ω
 *   dω/dt = -(g / L_eff) sin(θ)
 */
export function stepPendulumRK4(
  state: PendulumState,
  effectiveLengthM: number,
  g: number,
  dt: number
): PendulumState {
  const k = g / effectiveLengthM;

  const k1Theta = state.omega;
  const k1Omega = -k * Math.sin(state.theta);

  const th2 = state.theta + 0.5 * dt * k1Theta;
  const om2 = state.omega + 0.5 * dt * k1Omega;
  const k2Theta = om2;
  const k2Omega = -k * Math.sin(th2);

  const th3 = state.theta + 0.5 * dt * k2Theta;
  const om3 = state.omega + 0.5 * dt * k2Omega;
  const k3Theta = om3;
  const k3Omega = -k * Math.sin(th3);

  const th4 = state.theta + dt * k3Theta;
  const om4 = state.omega + dt * k3Omega;
  const k4Theta = om4;
  const k4Omega = -k * Math.sin(th4);

  return {
    theta: state.theta + (dt / 6) * (k1Theta + 2 * k2Theta + 2 * k3Theta + k4Theta),
    omega: state.omega + (dt / 6) * (k1Omega + 2 * k2Omega + 2 * k3Omega + k4Omega),
  };
}

/**
 * Computes instantaneous forces on the pendulum bob.
 */
export function computePendulumForces(
  thetaRad: number,
  omegaRadS: number,
  effectiveLengthM: number,
  massKg: number,
  g: number
): { mgN: number; tensionN: number; restoringN: number } {
  const mgN = massKg * g;
  const tensionN = Math.max(
    0,
    mgN * Math.cos(thetaRad) + massKg * effectiveLengthM * omegaRadS * omegaRadS
  );
  const restoringN = mgN * Math.abs(Math.sin(thetaRad));
  return { mgN, tensionN, restoringN };
}

export function buildInitialTelemetry(config: SimplePendulumConfig): SimplePendulumTelemetry {
  const effectiveLengthM = computeEffectiveLength(config.stringLengthM, config.bobRadiusM);
  const thetaRad = (config.releaseAngleDeg * Math.PI) / 180;
  const forces = computePendulumForces(thetaRad, 0, effectiveLengthM, config.bobMassKg, config.gravity);
  return {
    thetaRad,
    thetaDeg: config.releaseAngleDeg,
    omegaRadS: 0,
    effectiveLengthM,
    isSwinging: true,
    isDragging: false,
    isMeasuring: false,
    cycleCount: 0,
    completedElapsedS: 0,
    liveStopwatchS: 0,
    measuredPeriodS: null,
    theoreticalPeriodS: computeTheoreticalPeriod(effectiveLengthM, config.gravity),
    measuredG: null,
    mgN: forces.mgN,
    tensionN: forces.tensionN,
    restoringN: forces.restoringN,
    photogateFlash: 0,
  };
}

export interface LinearFitResult {
  slope: number;
  yIntercept: number;
  xIntercept: number;
  fittedG: number;
}

/**
 * Ordinary least squares linear fit for T² = slope * x + yIntercept.
 * When x = L = l + R, xIntercept ≈ 0.
 * When x = l (omitting bob radius R), xIntercept ≈ -R while slope = 4π²/g stays unchanged!
 */
export function fitLinearT2L(
  points: PendulumDataPoint[],
  omitRadiusError: boolean
): LinearFitResult | null {
  if (points.length < 2) return null;
  let sumX = 0;
  let sumY = 0;
  for (const p of points) {
    const x = omitRadiusError ? p.stringLengthM : p.effectiveLengthM;
    sumX += x;
    sumY += p.periodSqS2;
  }
  const meanX = sumX / points.length;
  const meanY = sumY / points.length;

  let num = 0;
  let den = 0;
  for (const p of points) {
    const x = omitRadiusError ? p.stringLengthM : p.effectiveLengthM;
    const dx = x - meanX;
    num += dx * (p.periodSqS2 - meanY);
    den += dx * dx;
  }
  if (den < 1e-9) return null;

  const slope = num / den;
  const yIntercept = meanY - slope * meanX;
  const xIntercept = Math.abs(slope) > 1e-6 ? -yIntercept / slope : 0;
  const fittedG = slope > 1e-6 ? (4 * Math.PI * Math.PI) / slope : 0;

  return { slope, yIntercept, xIntercept, fittedG };
}
