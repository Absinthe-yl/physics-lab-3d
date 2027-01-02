import { INITIAL_LC_CONFIG, LCConfig, LCQuarterKey, LCTelemetry } from './types';

const TWO_PI = Math.PI * 2;
const QUARTER_TOLERANCE = 0.022;

/**
 * Reference visual duration (in wall-clock seconds) for one full period at default L=40 mH, C=40 μF.
 * Other L/C combinations scale proportionally so increasing L or C visibly slows down oscillation.
 */
const DEFAULT_PERIOD_MS =
  TWO_PI *
  Math.sqrt(
    INITIAL_LC_CONFIG.inductanceMH * 1e-3 * (INITIAL_LC_CONFIG.capacitanceUF * 1e-6)
  ) *
  1000;
const BASE_VISUAL_PERIOD_S = 5.2;

export function getVisualPeriodSeconds(config: LCConfig): number {
  const periodMs = computePeriodMs(config);
  return BASE_VISUAL_PERIOD_S * (periodMs / DEFAULT_PERIOD_MS);
}

export function computePeriodMs(config: LCConfig): number {
  const L = config.inductanceMH * 1e-3;
  const C = config.capacitanceUF * 1e-6;
  return TWO_PI * Math.sqrt(L * C) * 1000;
}

export function wrapPhaseFrac(frac: number): number {
  const wrapped = ((frac % 1) + 1) % 1;
  return wrapped >= 0.999999 ? 0 : wrapped;
}

function classifyPhase(phaseFrac: number): {
  phaseTitle: string;
  phaseDetail: string;
  activeQuarter: LCQuarterKey | null;
} {
  const f = wrapPhaseFrac(phaseFrac);

  if (f < QUARTER_TOLERANCE || f > 1 - QUARTER_TOLERANCE) {
    return {
      phaseTitle: '正向充电完毕',
      phaseDetail: 'q = +Qm  i = 0  EE 最大',
      activeQuarter: '0',
    };
  }
  if (Math.abs(f - 0.25) < QUARTER_TOLERANCE) {
    return {
      phaseTitle: '放电完毕',
      phaseDetail: 'q = 0  i = +Im  EB 最大',
      activeQuarter: 'T/4',
    };
  }
  if (Math.abs(f - 0.5) < QUARTER_TOLERANCE) {
    return {
      phaseTitle: '反向充电完毕',
      phaseDetail: 'q = −Qm  i = 0  EE 最大',
      activeQuarter: 'T/2',
    };
  }
  if (Math.abs(f - 0.75) < QUARTER_TOLERANCE) {
    return {
      phaseTitle: '反向放电完毕',
      phaseDetail: 'q = 0  i = −Im  EB 最大',
      activeQuarter: '3T/4',
    };
  }

  if (f < 0.25) {
    return {
      phaseTitle: '正向放电',
      phaseDetail: 'q 减小  i 增大  EE → EB',
      activeQuarter: null,
    };
  }
  if (f < 0.5) {
    return {
      phaseTitle: '反向充电',
      phaseDetail: 'q 反向增大  i 减小  EB → EE',
      activeQuarter: null,
    };
  }
  if (f < 0.75) {
    return {
      phaseTitle: '反向放电',
      phaseDetail: 'q 减小  i 反向增大  EE → EB',
      activeQuarter: null,
    };
  }
  return {
    phaseTitle: '正向充电',
    phaseDetail: 'q 正向增大  i 减小  EB → EE',
    activeQuarter: null,
  };
}

/**
 * Exact analytical solution for an ideal lossless LC oscillator:
 *   q(t) = Qm cos(ωt)
 *   u(t) = U₀ cos(ωt)
 *   i(t) = -dq/dt = Im sin(ωt),  Im = ω Qm = U₀ √(C / L)
 *   EE(t) = ½ C u² = Em cos²(ωt)
 *   EB(t) = ½ L i² = Em sin²(ωt)
 *   Em = ½ C U₀² = EE + EB (strictly conserved)
 */
export function evaluateLCState(config: LCConfig, phaseFracRaw: number): LCTelemetry {
  const L = config.inductanceMH * 1e-3;
  const C = config.capacitanceUF * 1e-6;
  const U0 = config.initialVoltageV;

  const phaseFrac = wrapPhaseFrac(phaseFracRaw);
  const phaseRad = phaseFrac * TWO_PI;

  const omegaRadS = 1 / Math.sqrt(L * C);
  const periodS = TWO_PI / omegaRadS;
  const periodMs = periodS * 1000;
  const freqHz = 1 / periodS;
  const timeMs = phaseFrac * periodMs;

  const qMaxC = C * U0;
  const qMaxUC = qMaxC * 1e6;
  const iMaxA = U0 * Math.sqrt(C / L);
  const iMaxMa = iMaxA * 1000;
  const eTotalJ = 0.5 * C * U0 * U0;
  const eTotalUJ = eTotalJ * 1e6;

  const cosP = Math.cos(phaseRad);
  const sinP = Math.sin(phaseRad);

  const qUC = qMaxUC * cosP;
  const uV = U0 * cosP;
  const iMa = iMaxMa * sinP;

  const eElectricRatio = cosP * cosP;
  const eMagneticRatio = sinP * sinP;
  const eElectricUJ = eTotalUJ * eElectricRatio;
  const eMagneticUJ = eTotalUJ * eMagneticRatio;

  const { phaseTitle, phaseDetail, activeQuarter } = classifyPhase(phaseFrac);

  return {
    phaseRad,
    phaseFrac,
    timeMs,
    periodMs,
    freqHz,
    omegaRadS,
    qUC,
    qMaxUC,
    uV,
    iMa,
    iMaxMa,
    eElectricUJ,
    eMagneticUJ,
    eTotalUJ,
    eElectricRatio,
    eMagneticRatio,
    phaseTitle,
    phaseDetail,
    activeQuarter,
  };
}
