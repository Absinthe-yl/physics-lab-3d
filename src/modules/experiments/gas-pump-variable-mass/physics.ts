import {
  GasPumpConfig,
  GasPumpTelemetry,
  MAX_STROKES,
  PumpMode,
  StrokePhase,
  StrokeRecord,
} from './types';

/**
 * Exact isothermal (T = const) pressure after n full strokes.
 *
 * Inflate mode (打气):
 *   p₀V + n p₀ΔV = pₙV  =>  pₙ = p₀ (1 + n ΔV / V)
 *   Strictly linear arithmetic progression.
 *
 * Evacuate mode (抽气):
 *   p₀V = p₁(V + ΔV)  =>  pₙ = p₀ [V / (V + ΔV)]ⁿ
 *   Strictly geometric / exponential decay, asymptotic to 0.
 */
export function computePressureAfterStrokes(
  mode: PumpMode,
  n: number,
  vesselVolumeL: number,
  pumpVolumeL: number,
  p0Kpa: number
): number {
  const strokes = Math.max(0, Math.round(n));
  if (strokes === 0) return p0Kpa;
  if (mode === 'inflate') {
    return p0Kpa * (1 + (strokes * pumpVolumeL) / vesselVolumeL);
  }
  const ratio = vesselVolumeL / (vesselVolumeL + pumpVolumeL);
  return p0Kpa * Math.pow(ratio, strokes);
}

/**
 * Geometric decay ratio q = V / (V + ΔV) for evacuation mode.
 */
export function computeDecayRatio(vesselVolumeL: number, pumpVolumeL: number): number {
  return vesselVolumeL / (vesselVolumeL + pumpVolumeL);
}

/**
 * Constant per-stroke pressure increment Δp = p₀ ΔV / V for inflation mode.
 */
export function computeInflateStepKpa(
  vesselVolumeL: number,
  pumpVolumeL: number,
  p0Kpa: number
): number {
  return (p0Kpa * pumpVolumeL) / vesselVolumeL;
}

/**
 * Continuous live vessel pressure during an in-progress stroke.
 *
 * - Inflate mode:
 *     Pull-up (not armed): K₁ open, K₂ closed => vessel pressure stays at pₙ.
 *     Push-down (armed, pistonNorm 1 -> 0): K₁ closed, K₂ open => vessel pressure
 *     rises smoothly from pₙ to pₙ₊₁ as compressed air enters the vessel.
 * - Evacuate mode:
 *     Pull-up (not armed, pistonNorm 0 -> 1): K₁ open, K₂ closed => vessel gas
 *     expands isothermally into V + pistonNorm·ΔV, so p = pₙ V / (V + s·ΔV).
 *     Push-down (armed, pistonNorm 1 -> 0): K₁ closed, K₂ open => vessel stays
 *     sealed at pₙ₊₁ while pump expels drawn gas to atmosphere.
 */
export function computeLivePressureKpa(
  mode: PumpMode,
  completedStrokes: number,
  pistonNorm: number,
  strokeArmed: boolean,
  vesselVolumeL: number,
  pumpVolumeL: number,
  p0Kpa: number
): number {
  const s = Math.max(0, Math.min(1, pistonNorm));
  const pCurrent = computePressureAfterStrokes(
    mode,
    completedStrokes,
    vesselVolumeL,
    pumpVolumeL,
    p0Kpa
  );

  if (completedStrokes >= MAX_STROKES) {
    return pCurrent;
  }

  const pNext = computePressureAfterStrokes(
    mode,
    completedStrokes + 1,
    vesselVolumeL,
    pumpVolumeL,
    p0Kpa
  );

  if (mode === 'inflate') {
    if (!strokeArmed) return pCurrent;
    const progress = 1 - s;
    return pCurrent + (pNext - pCurrent) * progress;
  }

  // Evacuate mode
  if (!strokeArmed) {
    return (pCurrent * vesselVolumeL) / (vesselVolumeL + s * pumpVolumeL);
  }
  return pNext;
}

/**
 * Builds the exact stroke table from n = 0 up to maxN (inclusive).
 */
export function buildStrokeSeries(
  mode: PumpMode,
  maxN: number,
  vesselVolumeL: number,
  pumpVolumeL: number,
  p0Kpa: number
): StrokeRecord[] {
  const list: StrokeRecord[] = [];
  let prevP = p0Kpa;
  let prevMass = 1;

  for (let n = 0; n <= maxN; n++) {
    const p = computePressureAfterStrokes(mode, n, vesselVolumeL, pumpVolumeL, p0Kpa);
    const massRatio = p / p0Kpa;
    list.push({
      n,
      pressureKpa: p,
      deltaPressureKpa: n === 0 ? 0 : p - prevP,
      massRatio,
      deltaMassRatio: n === 0 ? 0 : massRatio - prevMass,
    });
    prevP = p;
    prevMass = massRatio;
  }
  return list;
}

/**
 * Evaluates full telemetry snapshot for React UI & live charts.
 */
export function evaluateGasPumpTelemetry(
  config: GasPumpConfig,
  strokeCount: number,
  pistonNorm: number,
  strokeArmed: boolean,
  strokePhase: StrokePhase,
  k1Open: boolean,
  k2Open: boolean,
  isAutoPlaying: boolean,
  isDraggingHandle: boolean
): GasPumpTelemetry {
  const { mode, vesselVolumeL, pumpVolumeL, p0Kpa } = config;
  const clampedN = Math.max(0, Math.min(MAX_STROKES, Math.round(strokeCount)));

  const exactPressureKpa = computePressureAfterStrokes(
    mode,
    clampedN,
    vesselVolumeL,
    pumpVolumeL,
    p0Kpa
  );
  const nextPressureKpa = computePressureAfterStrokes(
    mode,
    Math.min(MAX_STROKES, clampedN + 1),
    vesselVolumeL,
    pumpVolumeL,
    p0Kpa
  );
  const prevPressureKpa =
    clampedN > 0
      ? computePressureAfterStrokes(mode, clampedN - 1, vesselVolumeL, pumpVolumeL, p0Kpa)
      : p0Kpa;

  const livePressureKpa = computeLivePressureKpa(
    mode,
    clampedN,
    pistonNorm,
    strokeArmed,
    vesselVolumeL,
    pumpVolumeL,
    p0Kpa
  );

  const deltaPressureKpa =
    clampedN > 0
      ? exactPressureKpa - prevPressureKpa
      : nextPressureKpa - exactPressureKpa;

  const massRatio = exactPressureKpa / p0Kpa;
  const lastDeltaMassRatio =
    clampedN > 0
      ? (exactPressureKpa - prevPressureKpa) / p0Kpa
      : (nextPressureKpa - exactPressureKpa) / p0Kpa;

  const history = buildStrokeSeries(mode, clampedN, vesselVolumeL, pumpVolumeL, p0Kpa);

  return {
    mode,
    strokeCount: clampedN,
    maxStrokes: MAX_STROKES,
    livePressureKpa,
    exactPressureKpa,
    nextPressureKpa,
    deltaPressureKpa,
    massRatio,
    lastDeltaMassRatio,
    pistonNorm,
    strokePhase,
    k1Open,
    k2Open,
    isAutoPlaying,
    isDraggingHandle,
    vesselVolumeL,
    pumpVolumeL,
    p0Kpa,
    history,
  };
}
