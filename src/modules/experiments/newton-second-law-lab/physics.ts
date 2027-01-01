import {
  BalanceRegime,
  COUNTING_INTERVAL_S,
  getExactBalanceDeg,
  NewtonLabConfig,
  NewtonLabTelemetry,
  TapeDotPoint,
  TRACK_TRAVEL_M,
} from './types';

export interface DynamicsSnapshot {
  accel: number;
  idealAccel: number;
  tensionN: number;
  mgN: number;
  frictionN: number;
  cartSlopeN: number;
  tensionErrorPct: number;
  balanceDeg: number;
  balanceRegime: BalanceRegime;
  balanceLabel: string;
  heavyHanger: boolean;
}

/**
 * Exact Newtonian dynamics for the inclined cart + pulley + hanging slotted weights system:
 *   a = (mg + Mg sinθ - μMg cosθ) / (M + m)   if net force > 0, else 0
 *   T = M(a + μg cosθ - g sinθ)               if moving, else mg
 */
export function evaluateNewtonDynamics(
  config: NewtonLabConfig,
  overrideM?: number,
  overrideHangerM?: number
): DynamicsSnapshot {
  const M = overrideM ?? config.cartMassKg;
  const m = overrideHangerM ?? config.hangerMassKg;
  const g = config.gravity;
  const mu = config.mu;
  const thetaRad = (config.tiltDeg * Math.PI) / 180;

  const sinT = Math.sin(thetaRad);
  const cosT = Math.cos(thetaRad);

  const mgN = m * g;
  const cartSlopeN = M * g * sinT;
  const maxFrictionN = mu * M * g * cosT;
  const netDriveN = mgN + cartSlopeN - maxFrictionN;

  let accel = 0;
  let frictionN = 0;
  let tensionN = mgN;

  if (netDriveN > 1e-6) {
    accel = netDriveN / (M + m);
    frictionN = maxFrictionN;
    tensionN = Math.max(0, M * (accel + mu * g * cosT - g * sinT));
  } else {
    accel = 0;
    frictionN = Math.max(0, mgN + cartSlopeN);
    tensionN = mgN;
  }

  const idealAccel = M > 1e-6 ? mgN / M : 0;
  const tensionErrorPct = mgN > 1e-6 ? Math.max(0, ((mgN - tensionN) / mgN) * 100) : 0;

  const balanceDeg = getExactBalanceDeg(mu);
  const diffDeg = config.tiltDeg - balanceDeg;

  let balanceRegime: BalanceRegime = 'balanced';
  let balanceLabel = '恰好平衡阻力';
  if (diffDeg < -0.35) {
    balanceRegime = 'under';
    balanceLabel = '未充分平衡阻力';
  } else if (diffDeg > 0.35) {
    balanceRegime = 'over';
    balanceLabel = '平衡阻力过度';
  }

  const heavyHanger = m / M >= 0.25;

  return {
    accel,
    idealAccel,
    tensionN,
    mgN,
    frictionN,
    cartSlopeN,
    tensionErrorPct,
    balanceDeg,
    balanceRegime,
    balanceLabel,
    heavyHanger,
  };
}

export function solveNewtonLabAtTime(
  config: NewtonLabConfig,
  rawTime: number
): NewtonLabTelemetry {
  const dyn = evaluateNewtonDynamics(config);

  const duration =
    dyn.accel > 1e-4
      ? Math.min(3.8, Math.max(0.45, Math.sqrt((2 * TRACK_TRAVEL_M) / dyn.accel)))
      : 1.6;

  const time = Math.max(0, Math.min(rawTime, duration));
  const finished = dyn.accel > 1e-4 && time >= duration - 1e-4;

  const dispM =
    dyn.accel > 1e-4 ? Math.min(TRACK_TRAVEL_M, 0.5 * dyn.accel * time * time) : 0;
  const velMs = dyn.accel > 1e-4 && !finished ? dyn.accel * time : 0;

  const countingDots: TapeDotPoint[] = [];
  for (let k = 0; k <= 5; k++) {
    const tk = k * COUNTING_INTERVAL_S;
    const posM = 0.5 * dyn.accel * tk * tk;
    const prevPosM = k > 0 ? 0.5 * dyn.accel * ((k - 1) * COUNTING_INTERVAL_S) ** 2 : 0;
    const stamped = dyn.accel > 1e-4 && time >= tk - 1e-5 && posM <= TRACK_TRAVEL_M + 1e-5;
    countingDots.push({
      index: k,
      timeS: tk,
      posM,
      segM: k > 0 ? posM - prevPosM : 0,
      stamped,
    });
  }

  const deltaXCm = dyn.accel * COUNTING_INTERVAL_S * COUNTING_INTERVAL_S * 100;

  // Successive difference method (逐差法) using x₁, x₂, x₃, x₄
  const x1 = countingDots[1].segM;
  const x2 = countingDots[2].segM;
  const x3 = countingDots[3].segM;
  const x4 = countingDots[4].segM;
  const tapeAccel =
    dyn.accel > 1e-4
      ? ((x3 + x4) - (x1 + x2)) / (4 * COUNTING_INTERVAL_S * COUNTING_INTERVAL_S)
      : 0;

  return {
    time,
    duration,
    ...dyn,
    dispM,
    velMs,
    countingDots,
    deltaXCm,
    tapeAccel,
    finished,
  };
}

export interface AFChartPoint {
  fN: number;
  actualA: number;
  idealA: number;
}

/**
 * Samples the a - F (where F = mg) curve for the current cart mass M, μ, θ.
 * Reveals horizontal intercept (θ < arctan μ), vertical intercept (θ > arctan μ),
 * and downward bending when m approaches M.
 */
export function sampleAFCurve(
  config: NewtonLabConfig,
  maxForceN = 5.0,
  steps = 60
): AFChartPoint[] {
  const pts: AFChartPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const fN = (i / steps) * maxForceN;
    const m = fN / config.gravity;
    const dyn = evaluateNewtonDynamics(config, config.cartMassKg, m);
    pts.push({
      fN,
      actualA: dyn.accel,
      idealA: dyn.idealAccel,
    });
  }
  return pts;
}

export interface AInvMChartPoint {
  invM: number;
  actualA: number;
  idealA: number;
}

/**
 * Samples the a - 1/M curve at fixed hanger mass m, μ, θ.
 * Reveals downward bending as 1/M grows large (M becomes small so m ≪ M fails).
 */
export function sampleAInvMCurve(
  config: NewtonLabConfig,
  maxInvM = 6.0,
  steps = 60
): AInvMChartPoint[] {
  const pts: AInvMChartPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const invM = Math.max(0.2, (i / steps) * maxInvM);
    const M = 1 / invM;
    const dyn = evaluateNewtonDynamics(config, M, config.hangerMassKg);
    pts.push({
      invM,
      actualA: dyn.accel,
      idealA: dyn.idealAccel,
    });
  }
  return pts;
}
