import { DoubleRodConfig, DoubleRodSnapshot } from './types';

export interface DoubleRodCurveSample {
  t: number;
  v1: number;
  v2: number;
  currentA: number;
}

export interface DoubleRodSolutionSummary {
  duration: number;
  tau: number;
  vMax: number;
  v1Steady: number;
  v2Steady: number;
  a1Steady: number;
  a2Steady: number;
  iSteady: number;
  qFinalNoForce: number;
  heatFinalNoForce: number;
  samples: DoubleRodCurveSample[];
}

/**
 * Computes the exact closed-form analytical state of the unequal-length double-rod
 * electromagnetic induction system at any instant t >= 0.
 *
 * Sign conventions:
 * - +x: horizontally rightward along the rails
 * - Magnetic field B: vertically downward
 * - Positive loop current I: clockwise viewed from above (rod 1 -> -z, rod 2 -> +z)
 * - E_net = B (L1 v1 - L2 v2), I = E_net / (R1 + R2)
 * - F_A1 = -B L1 I, F_A2 = +B L2 I
 * - Mode 'no-force': F1 = 0, F2 = 0, v1(0) = v0, v2(0) = 0
 * - Mode 'constant-force': F1 = 0, F2 = pullForce, v1(0) = 0, v2(0) = 0
 */
export function getSimulationDuration(config: DoubleRodConfig): number {
  const rTot = Math.max(0.05, config.R1 + config.R2);
  const invTau =
    ((config.magneticB * config.magneticB) / rTot) *
    ((config.L1 * config.L1) / config.m1 + (config.L2 * config.L2) / config.m2);
  const tau = invTau > 1e-6 ? 1 / invTau : 10;

  if (config.mode === 'no-force') {
    return Math.min(8, Math.max(4.0, Number((tau * 5.2).toFixed(1))));
  }
  return Math.min(7, Math.max(3.6, Number((tau * 4.6).toFixed(1))));
}

export function evaluateDoubleRod(
  config: DoubleRodConfig,
  rawT: number
): DoubleRodSnapshot {
  const duration = getSimulationDuration(config);
  const t = Math.max(0, Math.min(rawT, duration));

  const { magneticB: B, L1, L2, m1, m2, R1, R2 } = config;
  const rTot = Math.max(0.05, R1 + R2);
  const denom = m1 * L2 * L2 + m2 * L1 * L1;
  const invTau = ((B * B) / rTot) * (denom / (m1 * m2));
  const tau = invTau > 1e-9 ? 1 / invTau : 1e6;

  const v10 = config.mode === 'no-force' ? config.v0 : 0;
  const v20 = 0;
  const F1 = 0;
  const F2 = config.mode === 'constant-force' ? config.pullForce : 0;

  const u0 = L1 * v10 - L2 * v20;
  const c = (L1 * F1) / m1 - (L2 * F2) / m2;
  const uSteady = invTau > 1e-9 ? c * tau : 0;

  const i0 = (B * u0) / rTot;
  const iSteady = (B * uSteady) / rTot;

  const a10 = (F1 - B * L1 * i0) / m1;
  const a20 = (F2 + B * L2 * i0) / m2;
  const a1Steady = (F1 - B * L1 * iSteady) / m1;
  const a2Steady = (F2 + B * L2 * iSteady) / m2;

  const exp1 = invTau > 1e-9 ? Math.exp(-t / tau) : 1;
  const exp2 = exp1 * exp1;
  const oneMinusExp1 = invTau > 1e-9 ? 1 - exp1 : 0;
  const oneMinusExp2 = invTau > 1e-9 ? 1 - exp2 : 0;

  // Exact analytical velocities, accelerations & positions
  const da1 = a10 - a1Steady;
  const da2 = a20 - a2Steady;

  const a1 = a1Steady + da1 * exp1;
  const a2 = a2Steady + da2 * exp1;

  const v1 =
    invTau > 1e-9
      ? v10 + a1Steady * t + da1 * tau * oneMinusExp1
      : v10 + a10 * t;
  const v2 =
    invTau > 1e-9
      ? v20 + a2Steady * t + da2 * tau * oneMinusExp1
      : v20 + a20 * t;

  const x1 =
    invTau > 1e-9
      ? v10 * t + 0.5 * a1Steady * t * t + da1 * tau * (t - tau * oneMinusExp1)
      : v10 * t + 0.5 * a10 * t * t;
  const x2 =
    invTau > 1e-9
      ? v20 * t + 0.5 * a2Steady * t * t + da2 * tau * (t - tau * oneMinusExp1)
      : v20 * t + 0.5 * a20 * t * t;

  const emf1 = B * L1 * v1;
  const emf2 = B * L2 * v2;
  const emfNet = emf1 - emf2;
  const currentA = emfNet / rTot;

  const ampere1N = -B * L1 * currentA;
  const ampere2N = B * L2 * currentA;

  const dI = i0 - iSteady;
  const chargeC =
    invTau > 1e-9
      ? iSteady * t + dI * tau * oneMinusExp1
      : i0 * t;

  const heatJ =
    invTau > 1e-9
      ? rTot *
        (iSteady * iSteady * t +
          2 * iSteady * dI * tau * oneMinusExp1 +
          dI * dI * (tau * 0.5) * oneMinusExp2)
      : i0 * i0 * rTot * t;

  const kineticJ = 0.5 * m1 * v1 * v1 + 0.5 * m2 * v2 * v2;
  const totalMomentum = m1 * v1 + m2 * v2;
  const weightedMomentum = m1 * L2 * v1 + m2 * L1 * v2;

  const v1Steady =
    config.mode === 'no-force'
      ? (L2 * (m1 * L2 * v10 + m2 * L1 * v20)) / denom
      : v10 + a1Steady * duration + (invTau > 1e-9 ? da1 * tau : 0);
  const v2Steady =
    config.mode === 'no-force'
      ? (L1 * (m1 * L2 * v10 + m2 * L1 * v20)) / denom
      : v20 + a2Steady * duration + (invTau > 1e-9 ? da2 * tau : 0);

  const isSteady =
    config.mode === 'no-force'
      ? Math.abs(emfNet) < 0.04 * Math.max(1, B * L1 * config.v0)
      : Math.abs(currentA - iSteady) < 0.04 * Math.max(0.2, Math.abs(iSteady));

  return {
    t,
    duration,
    tau,
    x1,
    x2,
    v1,
    v2,
    a1,
    a2,
    emf1,
    emf2,
    emfNet,
    currentA,
    ampere1N,
    ampere2N,
    extForce2N: F2,
    chargeC,
    heatJ,
    kineticJ,
    totalMomentum,
    weightedMomentum,
    v1Steady,
    v2Steady,
    a1Steady,
    a2Steady,
    iSteady,
    isSteady,
  };
}

export function buildSolutionSummary(
  config: DoubleRodConfig,
  steps = 72
): DoubleRodSolutionSummary {
  const duration = getSimulationDuration(config);
  const samples: DoubleRodCurveSample[] = [];
  let vMax = 1;

  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * duration;
    const snap = evaluateDoubleRod(config, t);
    samples.push({
      t,
      v1: snap.v1,
      v2: snap.v2,
      currentA: snap.currentA,
    });
    vMax = Math.max(vMax, Math.abs(snap.v1), Math.abs(snap.v2));
  }

  const endSnap = evaluateDoubleRod(config, duration);
  const denom = config.m1 * config.L2 * config.L2 + config.m2 * config.L1 * config.L1;
  const qFinalNoForce =
    config.mode === 'no-force' && config.magneticB > 1e-6
      ? (config.m1 * config.m2 * config.L1 * config.v0) / (config.magneticB * denom)
      : endSnap.chargeC;
  const heatFinalNoForce =
    config.mode === 'no-force'
      ? (0.5 * config.m1 * config.m2 * config.L1 * config.L1 * config.v0 * config.v0) / denom
      : endSnap.heatJ;

  return {
    duration,
    tau: endSnap.tau,
    vMax: Math.ceil(vMax * 1.12 * 2) / 2,
    v1Steady: endSnap.v1Steady,
    v2Steady: endSnap.v2Steady,
    a1Steady: endSnap.a1Steady,
    a2Steady: endSnap.a2Steady,
    iSteady: endSnap.iSteady,
    qFinalNoForce,
    heatFinalNoForce,
    samples,
  };
}
