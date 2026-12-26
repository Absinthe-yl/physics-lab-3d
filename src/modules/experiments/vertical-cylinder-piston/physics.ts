import {
  CylinderConfig,
  CylinderMode,
  CylinderTelemetry,
  GRAVITY,
  H_MAX,
  H_MIN,
  L0_SPRING,
  NR_CONSTANT,
  P0_PA,
  PISTON_AREA,
  PISTON_MASS,
  StopperState,
  T_INITIAL,
} from './types';

export function clampHeight(h: number): number {
  return Math.max(H_MIN, Math.min(H_MAX, h));
}

export function getEffectiveTemperature(config: CylinderConfig): number {
  return config.mode === 'isothermal' ? T_INITIAL : config.temperature;
}

export function getEffectiveSpringK(config: CylinderConfig): number {
  return config.mode === 'spring' ? config.springK : 0;
}

/**
 * Computes unclamped theoretical equilibrium height h (m) for given parameters.
 */
export function computeUnclampedEquilibriumHeight(
  mode: CylinderMode,
  extraMass: number,
  temperatureK: number,
  springK: number
): number {
  const totalMass = PISTON_MASS + extraMass;
  if (mode === 'spring' && springK > 0) {
    // Exact quadratic solution for: p(h) S = p0 S + (m + Δm)g + k(h - l0) = nR T / h
    // k h^2 + F偏 h - nR T = 0, where F偏 = p0 S + (m + Δm)g - k l0
    const fBias = P0_PA * PISTON_AREA + totalMass * GRAVITY - springK * L0_SPRING;
    const disc = fBias * fBias + 4 * springK * NR_CONSTANT * temperatureK;
    return (-fBias + Math.sqrt(Math.max(0, disc))) / (2 * springK);
  }
  const tEff = mode === 'isothermal' ? T_INITIAL : temperatureK;
  const pEq = P0_PA + (totalMass * GRAVITY) / PISTON_AREA;
  return (NR_CONSTANT * tEff) / (pEq * PISTON_AREA);
}

/**
 * Computes clamped equilibrium height within stopper bounds [H_MIN, H_MAX].
 */
export function computeEquilibriumHeight(
  mode: CylinderMode,
  extraMass: number,
  temperatureK: number,
  springK: number
): number {
  return clampHeight(
    computeUnclampedEquilibriumHeight(mode, extraMass, temperatureK, springK)
  );
}

/**
 * Gas pressure p = nR T / (S h) in Pa.
 */
export function computeGasPressurePa(heightM: number, temperatureK: number): number {
  return (NR_CONSTANT * temperatureK) / (PISTON_AREA * heightM);
}

/**
 * Mechanical equilibrium pressure curve p_mech(h) = p0 + [(m + Δm)g + k(h - l0)] / S in Pa.
 */
export function computeMechanicalPressurePa(
  heightM: number,
  extraMass: number,
  springK: number
): number {
  const totalMass = PISTON_MASS + extraMass;
  return P0_PA + (totalMass * GRAVITY + springK * (heightM - L0_SPRING)) / PISTON_AREA;
}

/**
 * Evaluates full thermodynamic and mechanical telemetry for any instantaneous height h.
 */
export function evaluateCylinderState(
  config: CylinderConfig,
  currentH: number,
  isDragging = false,
  isRebounding = false
): CylinderTelemetry {
  const h = clampHeight(currentH);
  const tEff = getEffectiveTemperature(config);
  const kEff = getEffectiveSpringK(config);
  const unclampedEqH = computeUnclampedEquilibriumHeight(
    config.mode,
    config.extraMass,
    tEff,
    kEff
  );
  const eqHeightM = clampHeight(unclampedEqH);

  const pPa = computeGasPressurePa(h, tEff);
  const vM3 = PISTON_AREA * h;

  // Determine stopper contact state
  let stopper: StopperState = 'none';
  if (h <= H_MIN + 1e-4 && unclampedEqH < H_MIN - 1e-4) {
    stopper = 'lower';
  } else if (h >= H_MAX - 1e-4 && unclampedEqH > H_MAX + 1e-4) {
    stopper = 'upper';
  }

  // Forces acting on piston (N)
  const fGasUp = pPa * PISTON_AREA;
  const fAtmDown = P0_PA * PISTON_AREA;
  const fGravityDown = (PISTON_MASS + config.extraMass) * GRAVITY;
  const fSpringDown = kEff * (h - L0_SPRING);
  const fNetUp = fGasUp - (fAtmDown + fGravityDown + fSpringDown);

  // Reference state 1 and First Law of Thermodynamics (ΔU = Q + W, W = -W对外)
  let refH: number;
  let refP: number;
  let refV: number;
  let deltaU: number;
  let workOnGas: number;
  let workByGas: number;

  if (config.mode === 'isothermal') {
    // Reference state 1: Δm = 0, T = 300 K (p1 = 120 kPa, V1 = 200 cm^3)
    refH = computeEquilibriumHeight('isothermal', 0, T_INITIAL, 0);
    refV = PISTON_AREA * refH;
    refP = computeGasPressurePa(refH, T_INITIAL);

    deltaU = 0;
    workOnGas = refP * refV * Math.log(refV / vM3);
    workByGas = -workOnGas;
  } else if (config.mode === 'isobaric') {
    // Reference state 1: T = 300 K at current Δm
    refH = computeEquilibriumHeight('isobaric', config.extraMass, T_INITIAL, 0);
    refV = PISTON_AREA * refH;
    refP = computeGasPressurePa(refH, T_INITIAL);

    const pIso = computeMechanicalPressurePa(h, config.extraMass, 0);
    workByGas = pIso * (vM3 - refV);
    workOnGas = -workByGas;
    deltaU = 1.5 * (pPa * vM3 - refP * refV);
  } else {
    // Spring mode: Reference state 1: T = 300 K at current Δm and k
    refH = computeEquilibriumHeight('spring', config.extraMass, T_INITIAL, kEff);
    refV = PISTON_AREA * refH;
    refP = computeGasPressurePa(refH, T_INITIAL);

    const pLine1 = computeMechanicalPressurePa(refH, config.extraMass, kEff);
    const pLine2 = computeMechanicalPressurePa(h, config.extraMass, kEff);
    workByGas = 0.5 * (pLine1 + pLine2) * (vM3 - refV);
    workOnGas = -workByGas;
    deltaU = 1.5 * (pPa * vM3 - refP * refV);
  }

  const heatQ = deltaU - workOnGas;

  return {
    mode: config.mode,
    heightM: h,
    heightCm: h * 100,
    eqHeightM,
    pressureKpa: pPa / 1000,
    volumeCm3: vM3 * 1e6,
    temperatureK: tEff,
    temperatureC: tEff - 273,
    refPressureKpa: refP / 1000,
    refVolumeCm3: refV * 1e6,
    refHeightM: refH,
    deltaU,
    workOnGas,
    workByGas,
    heatQ,
    fGasUp,
    fAtmDown,
    fGravityDown,
    fSpringDown,
    fNetUp,
    stopper,
    isDragging,
    isRebounding,
    extraMass: config.extraMass,
    springK: kEff,
  };
}

/**
 * Advances damped spring-gas piston dynamics after mouse release or parameter change.
 * Uses sub-stepped semi-implicit Euler for unconditional stability.
 */
export function stepPistonDynamics(
  h: number,
  v: number,
  config: CylinderConfig,
  dt: number
): { h: number; v: number; settled: boolean } {
  const safeDt = Math.min(dt, 0.04);
  const substeps = 8;
  const subDt = safeDt / substeps;

  const tEff = getEffectiveTemperature(config);
  const kEff = getEffectiveSpringK(config);
  const totalMass = PISTON_MASS + config.extraMass;
  const downStatic = P0_PA * PISTON_AREA + totalMass * GRAVITY;

  let curH = clampHeight(h);
  let curV = v;

  for (let i = 0; i < substeps; i++) {
    const fGas = (NR_CONSTANT * tEff) / curH;
    const fSpring = kEff * (curH - L0_SPRING);
    const fNet = fGas - (downStatic + fSpring);

    // Local linearized stiffness k_total = nR T / h^2 + k_spring
    const kTotal = (NR_CONSTANT * tEff) / (curH * curH) + kEff;
    // Underdamped viscous coefficient (zeta ≈ 0.56) for crisp, natural rebound
    const damping = 2 * 0.56 * Math.sqrt(kTotal * totalMass);

    const acc = (fNet - damping * curV) / totalMass;
    curV += acc * subDt;
    curH += curV * subDt;

    if (curH <= H_MIN) {
      curH = H_MIN;
      if (curV < 0) curV = -curV * 0.15;
    } else if (curH >= H_MAX) {
      curH = H_MAX;
      if (curV > 0) curV = -curV * 0.15;
    }
  }

  const eqH = computeEquilibriumHeight(config.mode, config.extraMass, tEff, kEff);
  const settled = Math.abs(curH - eqH) < 1.5e-4 && Math.abs(curV) < 2.5e-3;
  if (settled) {
    return { h: eqH, v: 0, settled: true };
  }
  return { h: curH, v: curV, settled: false };
}
