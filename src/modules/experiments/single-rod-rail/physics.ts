import { SingleRodConfig, SingleRodSnapshot } from './types';

/** Small realistic circuit resistance r (ohm) for smooth capacitor discharge convergence */
export const DISCHARGE_CIRCUIT_R = 0.25;

export interface SingleRodCurveSample {
  t: number;
  v: number;
  currentA: number;
  capVoltageV: number;
}

export interface SingleRodSolutionSummary {
  duration: number;
  tau: number;
  vMax: number;
  xMax: number;
  qMax: number;
  vSteady: number;
  aConst: number;
  iConst: number;
  samples: SingleRodCurveSample[];
}

export function getSimulationDuration(config: SingleRodConfig): number {
  const { mode, magneticB: B, railWidth: L, rodMass: m, resistance: R, capacitance: C } = config;
  const bl2 = Math.max(1e-6, B * B * L * L);

  if (mode === 'resistor') {
    const tau = (m * R) / bl2;
    return Math.min(8.0, Math.max(3.5, Number((tau * 5.0).toFixed(1))));
  }

  if (mode === 'capacitor-force') {
    return 3.0;
  }

  // capacitor-discharge
  const tauC = (DISCHARGE_CIRCUIT_R * C * m) / Math.max(1e-6, m + bl2 * C);
  return Math.min(4.0, Math.max(1.2, Number((tauC * 6.5).toFixed(1))));
}

/**
 * Exact analytical evaluation for all three single-rod electromagnetic rail modes:
 * 1. resistor:             v(t) = v0 e^(-t/tau), tau = m R / (B^2 L^2)
 * 2. capacitor-force:      strictly constant a = F / (m + B^2 L^2 C), I = C B L a
 * 3. capacitor-discharge:  v(t) = v_m (1 - e^(-t/tau_c)), v_m = B L C E / (m + B^2 L^2 C),
 *                          tau_c = r C m / (m + B^2 L^2 C) with r = 0.25 ohm
 */
export function evaluateSingleRod(
  config: SingleRodConfig,
  rawT: number
): SingleRodSnapshot {
  const duration = getSimulationDuration(config);
  const t = Math.max(0, Math.min(rawT, duration));

  const {
    mode,
    magneticB: B,
    railWidth: L,
    rodMass: m,
    resistance: R,
    v0,
    capacitance: C,
    pullForce: F,
    sourceVoltage: E,
  } = config;

  const BL = B * L;
  const bl2 = Math.max(1e-6, BL * BL);

  if (mode === 'resistor') {
    const tau = (m * R) / bl2;
    const expVal = Math.exp(-t / tau);
    const oneMinusExp = 1 - expVal;

    const v = v0 * expVal;
    const a = -(v0 / tau) * expVal;
    const xMax = (m * v0 * R) / bl2;
    const x = xMax * oneMinusExp;

    const emf = BL * v;
    const currentA = emf / R; // counter-clockwise (+)
    const ampereN = -BL * currentA; // leftward braking force

    const qMax = (m * v0) / Math.max(1e-6, BL);
    const chargeC = qMax * oneMinusExp;

    const kineticJ = 0.5 * m * v * v;
    const heatJ = 0.5 * m * (v0 * v0 - v * v);

    return {
      mode,
      t,
      duration,
      tau,
      x,
      v,
      a,
      emf,
      currentA,
      ampereN,
      extForceN: 0,
      capVoltageV: 0,
      chargeC,
      capChargeC: 0,
      kineticJ,
      capEnergyJ: 0,
      heatJ,
      workExtJ: 0,
      xMax,
      qMax,
      vSteady: 0,
      aConst: 0,
      iConst: 0,
    };
  }

  if (mode === 'capacitor-force') {
    const effMass = m + bl2 * C;
    const aConst = F / effMass;
    const v = aConst * t;
    const x = 0.5 * aConst * t * t;

    const emf = BL * v;
    const capVoltageV = emf; // Ideal zero-resistance loop: U_C = B L v
    const iConst = C * BL * aConst; // Constant charging current (+)
    const currentA = iConst;
    const ampereN = -BL * currentA; // Constant leftward Ampère force

    const capChargeC = C * capVoltageV;
    const kineticJ = 0.5 * m * v * v;
    const capEnergyJ = 0.5 * C * capVoltageV * capVoltageV;
    const workExtJ = F * x; // Identically equals kineticJ + capEnergyJ

    return {
      mode,
      t,
      duration,
      tau: 0,
      x,
      v,
      a: aConst,
      emf,
      currentA,
      ampereN,
      extForceN: F,
      capVoltageV,
      chargeC: capChargeC,
      capChargeC,
      kineticJ,
      capEnergyJ,
      heatJ: 0,
      workExtJ,
      xMax: 0.5 * aConst * duration * duration,
      qMax: C * BL * aConst * duration,
      vSteady: aConst * duration,
      aConst,
      iConst,
    };
  }

  // Mode 3: capacitor-discharge
  const effMass = m + bl2 * C;
  const tauC = (DISCHARGE_CIRCUIT_R * C * m) / effMass;
  const vSteady = (BL * C * E) / effMass;

  const expVal = Math.exp(-t / tauC);
  const oneMinusExp = 1 - expVal;

  const v = vSteady * oneMinusExp;
  const a = (vSteady / tauC) * expVal;
  const x = vSteady * (t - tauC * oneMinusExp);

  // Discharge current flows opposite to induced EMF: negative in our CCW sign convention
  const iDischarge = (E / DISCHARGE_CIRCUIT_R) * expVal;
  const currentA = -iDischarge;
  const ampereN = -BL * currentA; // = +B L iDischarge > 0 (rightward)

  const emf = BL * v;
  const deltaQ = (m * v) / Math.max(1e-6, BL);
  const qMax = (m * vSteady) / Math.max(1e-6, BL);
  const capChargeC = Math.max(0, C * E - deltaQ);
  const capVoltageV = capChargeC / Math.max(1e-6, C);

  const initialCapEnergy = 0.5 * C * E * E;
  const kineticJ = 0.5 * m * v * v;
  const capEnergyJ = 0.5 * C * capVoltageV * capVoltageV;
  const heatJ = Math.max(0, initialCapEnergy - kineticJ - capEnergyJ);

  return {
    mode,
    t,
    duration,
    tau: tauC,
    x,
    v,
    a,
    emf,
    currentA,
    ampereN,
    extForceN: 0,
    capVoltageV,
    chargeC: deltaQ,
    capChargeC,
    kineticJ,
    capEnergyJ,
    heatJ,
    workExtJ: 0,
    xMax: vSteady * (duration - tauC * (1 - Math.exp(-duration / tauC))),
    qMax,
    vSteady,
    aConst: 0,
    iConst: 0,
  };
}

export function buildSolutionSummary(
  config: SingleRodConfig,
  steps = 72
): SingleRodSolutionSummary {
  const duration = getSimulationDuration(config);
  const samples: SingleRodCurveSample[] = [];
  let vMax = 1.0;

  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * duration;
    const snap = evaluateSingleRod(config, t);
    samples.push({
      t,
      v: snap.v,
      currentA: snap.currentA,
      capVoltageV: snap.capVoltageV,
    });
    vMax = Math.max(vMax, Math.abs(snap.v));
  }

  const endSnap = evaluateSingleRod(config, duration);

  return {
    duration,
    tau: endSnap.tau,
    vMax: Math.ceil(vMax * 1.15 * 2) / 2,
    xMax: endSnap.xMax,
    qMax: endSnap.qMax,
    vSteady: endSnap.vSteady,
    aConst: endSnap.aConst,
    iConst: endSnap.iConst,
    samples,
  };
}
