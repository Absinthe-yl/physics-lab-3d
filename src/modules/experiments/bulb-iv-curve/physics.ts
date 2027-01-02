import {
  BulbIvConfig,
  BulbIvTelemetry,
  IvDataPoint,
  RATED_BULB_R,
  RATED_BULB_U,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Nonlinear tungsten filament resistance R(U) for a 3.8 V, 0.3 A miniature bulb.
 * Smooth, strictly increasing with U so I(U) = U / R(U) is strictly increasing
 * and strictly concave downward (slope 1/R decreases as filament heats up).
 */
export function bulbResistanceAtVoltage(uV: number, rColdOhm: number): number {
  const u = Math.max(0, uV);
  const rCold = clamp(rColdOhm, 1.0, 6.0);
  const rHot = Math.max(rCold + 2.0, RATED_BULB_R);
  return rCold + (rHot - rCold) * Math.pow(u / RATED_BULB_U, 0.72);
}

/**
 * Exact tungsten filament current I(U) = U / R(U).
 */
export function bulbCurrentAtVoltage(uV: number, rColdOhm: number): number {
  if (uV <= 0) return 0;
  return uV / bulbResistanceAtVoltage(uV, rColdOhm);
}

/**
 * Solves U + rSeries * I_bulb(U) = eEquiv via 32-iteration bisection (< 1e-8 V precision).
 */
function solveOperatingVoltage(
  eEquiv: number,
  rSeries: number,
  rColdOhm: number
): number {
  if (eEquiv <= 1e-9) return 0;
  let lo = 0;
  let hi = eEquiv;
  for (let iter = 0; iter < 32; iter++) {
    const mid = 0.5 * (lo + hi);
    const lhs = mid + rSeries * bulbCurrentAtVoltage(mid, rColdOhm);
    if (lhs < eEquiv) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

/**
 * Exact circuit solver for both 分压接法 (divider) and 限流接法 (limiter).
 */
export function solveBulbIvCircuit(config: BulbIvConfig): BulbIvTelemetry {
  const s = clamp(config.wiperPos, 0, 1);
  const E = Math.max(1.5, config.emfV);
  const r = Math.max(0.05, config.internalROhm);
  const Rp = Math.max(2.0, config.rpOhm);
  const rCold = clamp(config.rColdOhm, 1.0, 6.0);

  // Exact minimum reachable bulb voltage in limiter mode (at s = 0, full Rp in series)
  const limiterMinVoltageV = solveOperatingVoltage(E, r + Rp, rCold);

  let voltageV = 0;
  let currentA = 0;
  let sourceCurrentA = 0;
  let leftBranchCurrentA = 0;
  let rheostatActiveOhm = 0;
  let maxVoltageV = 0;

  if (config.wiringMode === 'divider') {
    const r1 = s * Rp;
    const r2 = (1 - s) * Rp;
    rheostatActiveOhm = r1;

    if (s <= 1e-6) {
      voltageV = 0;
      currentA = 0;
      leftBranchCurrentA = 0;
      sourceCurrentA = E / (r + Rp);
    } else {
      const rUpper = r + r2;
      const eTh = (E * r1) / (r1 + rUpper);
      const rTh = (r1 * rUpper) / (r1 + rUpper);
      voltageV = solveOperatingVoltage(eTh, rTh, rCold);
      currentA = bulbCurrentAtVoltage(voltageV, rCold);
      leftBranchCurrentA = voltageV / r1;
      sourceCurrentA = (E - voltageV) / rUpper;
    }

    // Max voltage at s = 1 (r1 = Rp, r2 = 0)
    const eThMax = (E * Rp) / (Rp + r);
    const rThMax = (Rp * r) / (Rp + r);
    maxVoltageV = solveOperatingVoltage(eThMax, rThMax, rCold);
  } else {
    // 限流接法: active series resistance Rs = (1 - s) * Rp
    const rSeries = (1 - s) * Rp;
    rheostatActiveOhm = rSeries;
    voltageV = solveOperatingVoltage(E, r + rSeries, rCold);
    currentA = bulbCurrentAtVoltage(voltageV, rCold);
    sourceCurrentA = currentA;
    leftBranchCurrentA = 0;
    maxVoltageV = solveOperatingVoltage(E, r, rCold);
  }

  const resistanceOhm = bulbResistanceAtVoltage(voltageV, rCold);
  const powerW = voltageV * currentA;
  const glowRatio = voltageV / RATED_BULB_U;
  // Realistic tungsten filament temperature estimate: 25 °C cold -> ~2200 °C at 3.8 V
  const filamentTempC = 25 + 2175 * Math.pow(clamp(glowRatio, 0, 1.3), 0.78);

  return {
    wiringMode: config.wiringMode,
    voltageV,
    currentA,
    resistanceOhm,
    powerW,
    filamentTempC,
    sourceCurrentA,
    leftBranchCurrentA,
    rheostatActiveOhm,
    limiterMinVoltageV,
    maxVoltageV,
    glowRatio,
    ammeterMaxA: 0.6,
    voltmeterMaxV: 5.0,
  };
}

/**
 * Generates smooth sampled points along the bulb's nonlinear I - U curve
 * for crisp SVG plotting.
 */
export function sampleBulbIvCurve(
  rColdOhm: number,
  maxU = 4.5,
  samples = 64
): IvDataPoint[] {
  const pts: IvDataPoint[] = [];
  for (let k = 0; k <= samples; k++) {
    const uV = (k / samples) * maxU;
    const rOhm = bulbResistanceAtVoltage(uV, rColdOhm);
    const iA = uV <= 0 ? 0 : uV / rOhm;
    pts.push({ uV, iA, rOhm });
  }
  return pts;
}
