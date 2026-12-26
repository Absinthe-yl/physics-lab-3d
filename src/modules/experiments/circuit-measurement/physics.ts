import {
  CircuitMeasurementConfig,
  CircuitMeasurementTelemetry,
  CircuitPoint,
  ResistanceWiring,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Picks a clean standard high-school ammeter full-scale range (A) so the needle
 * stays comfortably readable without pegging or hugging zero.
 */
function pickAmmeterRange(maxCurrentA: number): number {
  if (maxCurrentA <= 0.015) return 0.015;
  if (maxCurrentA <= 0.06) return 0.06;
  if (maxCurrentA <= 0.3) return 0.3;
  if (maxCurrentA <= 0.6) return 0.6;
  if (maxCurrentA <= 1.5) return 1.5;
  if (maxCurrentA <= 3.0) return 3.0;
  return 6.0;
}

/**
 * Picks a clean standard high-school voltmeter full-scale range (V).
 */
function pickVoltmeterRange(maxVoltageV: number): number {
  if (maxVoltageV <= 3.05) return 3.0;
  return 6.0;
}

/**
 * Exact analytical circuit solver for both Chinese high-school physics experiments:
 * 1. 伏安法测电阻 (电流表内接 vs 电流表外接, with voltage-divider sliding rheostat)
 * 2. 测电源电动势与内阻 (相对电源外接 vs 相对电源内接, with series sliding rheostat)
 */
export function solveCircuitMeasurement(
  config: CircuitMeasurementConfig
): CircuitMeasurementTelemetry {
  const s = clamp(config.wiperPos, 0.1, 1.0);

  if (config.mode === 'resistance') {
    const Rx = Math.max(1, config.rxOhm);
    const Ra = Math.max(0.1, config.resRaOhm);
    const Rv = Math.max(100, config.resRvOhm);
    const E = Math.max(1, config.resEmfV);
    const Rp = Math.max(10, config.resRpOhm);

    // Voltage-divider (分压式) sliding rheostat Thevenin equivalent:
    // tapping fraction s of Rp gives smooth U sweep from ~0.1E to E across all Rx (5-1000 Ω).
    const eTh = s * E;
    const rTh = s * (1 - s) * Rp;
    const rRheostatOhm = s * Rp;

    const rInternal = Rx + Ra;
    const rExternal = (Rx * Rv) / (Rx + Rv);
    const rCriticalOhm = Math.sqrt(Ra * Rv);
    const deltaInternal = Ra / Rx;
    const deltaExternal = Rx / (Rx + Rv);
    const recommendedResistanceWiring: ResistanceWiring =
      Rx >= rCriticalOhm ? 'internal' : 'external';

    let iMeasuredA = 0;
    let uMeasuredV = 0;
    let iVoltmeterA = 0;
    let iTotalA = 0;
    let rMeasuredOhm = rInternal;
    let maxPossibleI = E / rInternal;

    if (config.resistanceWiring === 'internal') {
      // 电流表内接: V is across (A + R_x)
      const rLoad = (rInternal * Rv) / (rInternal + Rv);
      uMeasuredV = (eTh * rLoad) / (rTh + rLoad);
      iMeasuredA = uMeasuredV / rInternal;
      iVoltmeterA = uMeasuredV / Rv;
      iTotalA = iMeasuredA + iVoltmeterA;
      rMeasuredOhm = rInternal;
      maxPossibleI = E / rInternal;
    } else {
      // 电流表外接: V is directly across R_x, A is outside
      const rLoad = rExternal + Ra;
      iMeasuredA = eTh / (rTh + rLoad);
      uMeasuredV = iMeasuredA * rExternal;
      iVoltmeterA = uMeasuredV / Rv;
      iTotalA = iMeasuredA;
      rMeasuredOhm = rExternal;
      maxPossibleI = E / (rExternal + Ra);
    }

    const rRelativeError = (rMeasuredOhm - Rx) / Rx;

    return {
      mode: 'resistance',
      iMeasuredA,
      uMeasuredV,
      iVoltmeterA,
      iTotalA,
      rRheostatOhm,
      rMeasuredOhm,
      rTrueOhm: Rx,
      rRelativeError,
      rCriticalOhm,
      recommendedResistanceWiring,
      deltaInternal,
      deltaExternal,
      eMeasuredV: E,
      eTrueV: E,
      eRelativeError: 0,
      rIntMeasuredOhm: 0,
      rIntTrueOhm: 0,
      rIntRelativeError: 0,
      iShortTrueA: 0,
      iShortMeasuredA: 0,
      ammeterMaxA: pickAmmeterRange(Math.max(maxPossibleI, iMeasuredA)),
      voltmeterMaxV: pickVoltmeterRange(E),
    };
  }

  // Mode 2: 测电源电动势与内阻 (EMF & Internal Resistance)
  const E = Math.max(1.0, config.emfTrueV);
  const r = Math.max(0.2, config.rTrueOhm);
  const Ra = Math.max(0.05, config.emfRaOhm);
  const Rv = Math.max(5, config.emfRvOhm);
  const RpMax = Math.max(5, config.emfRpMaxOhm);

  // Sliding rheostat active resistance R_滑 in [0.5, RpMax] Ω
  // s = 0.1 -> small R_滑 (large current), s = 1.0 -> large R_滑 (small current)
  const normS = (s - 0.1) / 0.9;
  const rRheostatOhm = 0.5 + normS * (RpMax - 0.5);

  let iMeasuredA = 0;
  let uMeasuredV = 0;
  let iVoltmeterA = 0;
  let iTotalA = 0;
  let eMeasuredV = E;
  let rIntMeasuredOhm = r;
  let maxCircuitI = E / (r + Ra + 0.5);

  if (config.emfWiring === 'source-external') {
    // 相对电源外接 (常规接法): V directly across battery, A + R_滑 outside
    const rOuter = Ra + rRheostatOhm;
    const rExt = (Rv * rOuter) / (Rv + rOuter);
    iTotalA = E / (r + rExt);
    uMeasuredV = iTotalA * rExt;
    iMeasuredA = uMeasuredV / rOuter;
    iVoltmeterA = uMeasuredV / Rv;

    eMeasuredV = (Rv / (Rv + r)) * E;
    rIntMeasuredOhm = (Rv * r) / (Rv + r);

    const rOuterMin = Ra + 0.5;
    const rExtMin = (Rv * rOuterMin) / (Rv + rOuterMin);
    const uAtMin = (E / (r + rExtMin)) * rExtMin;
    maxCircuitI = uAtMin / rOuterMin;
  } else {
    // 相对电源内接: A in series with battery, V across sliding rheostat (outside A)
    const rLoad = (Rv * rRheostatOhm) / (Rv + rRheostatOhm);
    iTotalA = E / (r + Ra + rLoad);
    iMeasuredA = iTotalA;
    uMeasuredV = iMeasuredA * rLoad;
    iVoltmeterA = uMeasuredV / Rv;

    eMeasuredV = E;
    rIntMeasuredOhm = r + Ra;

    const rLoadMin = (Rv * 0.5) / (Rv + 0.5);
    maxCircuitI = E / (r + Ra + rLoadMin);
  }

  const iShortTrueA = E / r;
  const iShortMeasuredA = eMeasuredV / rIntMeasuredOhm;

  return {
    mode: 'emf',
    iMeasuredA,
    uMeasuredV,
    iVoltmeterA,
    iTotalA,
    rRheostatOhm,
    rMeasuredOhm: rRheostatOhm,
    rTrueOhm: rRheostatOhm,
    rRelativeError: 0,
    rCriticalOhm: Math.sqrt(Ra * Rv),
    recommendedResistanceWiring: 'internal',
    deltaInternal: 0,
    deltaExternal: 0,
    eMeasuredV,
    eTrueV: E,
    eRelativeError: (eMeasuredV - E) / E,
    rIntMeasuredOhm,
    rIntTrueOhm: r,
    rIntRelativeError: (rIntMeasuredOhm - r) / r,
    iShortTrueA,
    iShortMeasuredA,
    ammeterMaxA: pickAmmeterRange(Math.max(maxCircuitI, iMeasuredA)),
    voltmeterMaxV: pickVoltmeterRange(E),
  };
}

export interface UIChartData {
  maxI: number;
  maxU: number;
  trueLine: [CircuitPoint, CircuitPoint];
  measuredLine: [CircuitPoint, CircuitPoint];
  operatingPoint: CircuitPoint;
  intersectionPoint: CircuitPoint;
}

/**
 * Generates exact endpoints for both the True U-I line and Measured U-I line
 * plus the live rheostat operating point and intersection point.
 */
export function buildUIChartData(
  config: CircuitMeasurementConfig,
  telemetry: CircuitMeasurementTelemetry
): UIChartData {
  if (config.mode === 'resistance') {
    const E = config.resEmfV;
    const Rx = telemetry.rTrueOhm;
    const Rmeas = telemetry.rMeasuredOhm;

    // Max U is supply E; compute matching max I covering both lines cleanly
    const iTrueAtE = E / Rx;
    const iMeasAtE = E / Rmeas;
    const maxI = Math.max(iTrueAtE, iMeasAtE, telemetry.iMeasuredA * 1.15) * 1.12;
    const maxU = E * 1.1;

    // Clamp line endpoints cleanly inside [0, maxI] x [0, maxU]
    const endpointForSlope = (slope: number): CircuitPoint => {
      const iAtMaxU = (E * 1.02) / slope;
      if (iAtMaxU <= maxI) {
        return { iA: iAtMaxU, uV: E * 1.02 };
      }
      return { iA: maxI, uV: slope * maxI };
    };

    return {
      maxI,
      maxU,
      trueLine: [{ iA: 0, uV: 0 }, endpointForSlope(Rx)],
      measuredLine: [{ iA: 0, uV: 0 }, endpointForSlope(Rmeas)],
      operatingPoint: { iA: telemetry.iMeasuredA, uV: telemetry.uMeasuredV },
      intersectionPoint: { iA: 0, uV: 0 },
    };
  }

  // EMF mode: U = E - I r
  const maxI = Math.max(telemetry.iShortTrueA, telemetry.iShortMeasuredA) * 1.12;
  const maxU = Math.max(telemetry.eTrueV, telemetry.eMeasuredV) * 1.15;

  const intersectionPoint: CircuitPoint =
    config.emfWiring === 'source-external'
      ? { iA: telemetry.iShortTrueA, uV: 0 }
      : { iA: 0, uV: telemetry.eTrueV };

  return {
    maxI,
    maxU,
    trueLine: [
      { iA: 0, uV: telemetry.eTrueV },
      { iA: telemetry.iShortTrueA, uV: 0 },
    ],
    measuredLine: [
      { iA: 0, uV: telemetry.eMeasuredV },
      { iA: telemetry.iShortMeasuredA, uV: 0 },
    ],
    operatingPoint: { iA: telemetry.iMeasuredA, uV: telemetry.uMeasuredV },
    intersectionPoint,
  };
}
