import {
  DeflectionCurvePoint,
  DeflectionZone,
  MultimeterConfig,
  MultimeterTelemetry,
  OHM_RANGE_SPECS,
  OhmRangeId,
  OhmRangeSpec,
} from './types';

export const DIAL_CENTER_SCALE = 15;
export const DIAL_HALF_SWEEP_DEG = 48;
export const DIAL_HALF_SWEEP_RAD = (DIAL_HALF_SWEEP_DEG * Math.PI) / 180;
export const OPTIMAL_DEFLECTION_MIN = 1 / 3;
export const OPTIMAL_DEFLECTION_MAX = 2 / 3;
export const ZERO_TOLERANCE = 0.012;

export function getOhmRangeSpec(id: OhmRangeId): OhmRangeSpec {
  return OHM_RANGE_SPECS.find((r) => r.id === id) ?? OHM_RANGE_SPECS[1];
}

export function getNextRangeId(current: OhmRangeId): OhmRangeId {
  const idx = OHM_RANGE_SPECS.findIndex((r) => r.id === current);
  return OHM_RANGE_SPECS[(idx + 1) % OHM_RANGE_SPECS.length].id;
}

/**
 * Computes the exact zeroOffset value that zeroes the meter (I_short = Ig)
 * for any internal battery EMF E.
 * Since R内 = R中 * (1 - zeroOffset) and I_short / Ig = (E / 1.5) / (1 - zeroOffset),
 * setting I_short / Ig = 1 yields zeroOffset = 1 - E / 1.5.
 */
export function computeIdealZeroOffset(batteryEmfV: number): number {
  const ideal = 1 - batteryEmfV / 1.5;
  return Math.max(-0.24, Math.min(0.24, ideal));
}

/**
 * Realistic zero-point drift introduced when switching between ohmmeter ranges,
 * prompting the student to re-zero via Ω ADJ after every range change.
 */
export function computeRangeSwitchZeroOffset(
  fromRange: OhmRangeId,
  toRange: OhmRangeId,
  batteryEmfV: number
): number {
  const fromIdx = OHM_RANGE_SPECS.findIndex((r) => r.id === fromRange);
  const toIdx = OHM_RANGE_SPECS.findIndex((r) => r.id === toRange);
  const ideal = computeIdealZeroOffset(batteryEmfV);
  const drift = toIdx > fromIdx ? -0.095 : 0.085;
  return Math.max(-0.24, Math.min(0.24, ideal + drift));
}

/**
 * Maps an ohmmeter scale value R_scale (0 to Infinity) to its exact normalized
 * angular fraction along the non-uniform top arc:
 *   alpha(R) / alpha_max = R中 / (R中 + R) = 15 / (15 + R_scale)
 */
export function scaleValueToDeflection(scaleVal: number): number {
  if (!Number.isFinite(scaleVal) || scaleVal < 0) return 0;
  return DIAL_CENTER_SCALE / (DIAL_CENTER_SCALE + scaleVal);
}

/**
 * Exact high-school ohmmeter physics solver:
 *   I = E / (R内 + Rx)
 *   alpha / alpha_max = I / Ig
 */
export function solveMultimeter(config: MultimeterConfig): MultimeterTelemetry {
  const rangeSpec = getOhmRangeSpec(config.range);
  const E = Math.max(0.8, Math.min(1.8, config.batteryEmfV));
  const clampedZero = Math.max(-0.24, Math.min(0.24, config.zeroOffset));

  // Potentiometer R0 adjusts total internal resistance R内 around nominal R中
  const rInternalOhm = Math.max(
    rangeSpec.rMidOhm * 0.45,
    rangeSpec.rMidOhm * (1 - clampedZero)
  );

  // Full-scale current Ig = E0 / R中 (in A)
  const igA = rangeSpec.nominalEmfV / rangeSpec.rMidOhm;
  const fullScaleCurrentMa = rangeSpec.fullScaleCurrentMa;

  // Check whether the meter would accurately hit 0 Ω when probes are shorted
  const shortCurrentA = E / rInternalOhm;
  const shortDeflectionRatio = shortCurrentA / igA;
  const needsZeroing = Math.abs(shortDeflectionRatio - 1) > ZERO_TOLERANCE;

  let currentA = 0;
  const effectiveRx =
    config.testComponent === 'diode-fwd'
      ? 120
      : config.testComponent === 'diode-rev'
        ? 150000
        : Math.max(0, config.rxOhm);

  if (config.connection === 'short') {
    currentA = shortCurrentA;
  } else if (config.connection === 'measure') {
    currentA = E / (rInternalOhm + effectiveRx);
  } else {
    currentA = 0;
  }

  const mechOffset = config.mechZeroOffset ?? 0;
  const rawDeflection = (igA > 0 ? currentA / igA : 0) + mechOffset;
  const deflectionRatio = Math.max(-0.04, Math.min(1.06, rawDeflection));
  const pointerAngleRad =
    -DIAL_HALF_SWEEP_RAD + deflectionRatio * 2 * DIAL_HALF_SWEEP_RAD;

  // Reading on the top Ω scale inferred from pointer deflection
  let dialReading: number | null = null;
  if (deflectionRatio >= 0.996) {
    dialReading = 0;
  } else if (deflectionRatio > 0.004) {
    dialReading =
      (DIAL_CENTER_SCALE * (1 - deflectionRatio)) / deflectionRatio;
  }

  const measuredOhm =
    dialReading === null ? null : dialReading * rangeSpec.multiplier;

  // Zone classification and textbook guidance
  let zone: DeflectionZone = 'open';
  let suggestedRange: OhmRangeId | null = null;
  let guidanceText = '表笔断开 指针指左侧 ∞';

  const rangeIdx = OHM_RANGE_SPECS.findIndex((r) => r.id === config.range);

  if (config.connection === 'open') {
    zone = 'open';
    guidanceText =
      Math.abs(mechOffset) > 0.006
        ? '开路未指左端零线 请调节机械调零螺丝'
        : needsZeroing
          ? '换挡后请先短接表笔进行欧姆调零'
          : '表笔断开 电流为零 指针指 ∞';
  } else if (config.connection === 'short') {
    zone = 'short';
    if (needsZeroing) {
      guidanceText =
        shortDeflectionRatio < 1
          ? '短接偏左 旋转调零旋钮使指针右移指 0'
          : '短接过零 旋转调零旋钮使指针左移指 0';
    } else {
      guidanceText = '欧姆调零完成 可接入待测电阻 Rx';
    }
  } else if (config.testComponent === 'diode-fwd') {
    zone = 'optimal';
    guidanceText = '二极管正接（黑正红负）导通 黑表笔连表内电池正极';
  } else if (config.testComponent === 'diode-rev') {
    zone = 'too-small';
    guidanceText = '二极管反接（红正黑负）截止 红表笔连表内电池负极';
  } else {
    // Measuring Rx
    if (deflectionRatio < OPTIMAL_DEFLECTION_MIN) {
      zone = 'too-small';
      if (rangeIdx < OHM_RANGE_SPECS.length - 1) {
        suggestedRange = OHM_RANGE_SPECS[rangeIdx + 1].id;
      }
      guidanceText = suggestedRange
        ? `偏角过小 建议换大倍率挡 ${getOhmRangeSpec(suggestedRange).label}`
        : '偏角过小 待测电阻远大于当前中值电阻';
    } else if (deflectionRatio > OPTIMAL_DEFLECTION_MAX) {
      zone = 'too-large';
      if (rangeIdx > 0) {
        suggestedRange = OHM_RANGE_SPECS[rangeIdx - 1].id;
      }
      guidanceText = suggestedRange
        ? `偏角过大 建议换小倍率挡 ${getOhmRangeSpec(suggestedRange).label}`
        : '偏角过大 待测电阻远小于当前中值电阻';
    } else {
      zone = 'optimal';
      guidanceText = needsZeroing
        ? '位于中央刻度区 但尚未完成欧姆调零'
        : '位于中央 1/3 至 2/3 最佳读数区';
    }
  }

  return {
    rangeSpec,
    rInternalOhm,
    currentMa: currentA * 1000,
    fullScaleCurrentMa,
    deflectionRatio,
    pointerAngleRad,
    dialReading,
    measuredOhm,
    zone,
    needsZeroing,
    shortDeflectionRatio,
    suggestedRange,
    guidanceText,
  };
}

/**
 * Samples the non-linear deflection curve alpha/alpha_max = 1 / (1 + Rx / R中)
 * across Rx / R中 in [0, 6] for plotting in the DataSheet.
 */
export function sampleDeflectionCurve(steps = 72): DeflectionCurvePoint[] {
  const pts: DeflectionCurvePoint[] = [];
  const maxRatio = 6.0;
  for (let i = 0; i <= steps; i++) {
    const r = (i / steps) * maxRatio;
    pts.push({
      ratioRxToMid: r,
      deflection: 1 / (1 + r),
    });
  }
  return pts;
}

export function formatResistance(ohm: number | null): string {
  if (ohm === null || !Number.isFinite(ohm)) return '∞';
  if (ohm < 0.05) return '0.0 Ω';
  if (ohm < 100) return `${ohm.toFixed(1)} Ω`;
  if (ohm < 1000) return `${ohm.toFixed(0)} Ω`;
  if (ohm < 10000) return `${(ohm / 1000).toFixed(2)} kΩ`;
  if (ohm < 100000) return `${(ohm / 1000).toFixed(1)} kΩ`;
  return `${(ohm / 1000).toFixed(0)} kΩ`;
}

export function formatDialScale(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '∞';
  if (val < 0.05) return '0.0';
  if (val < 20) return val.toFixed(1);
  if (val < 200) return val.toFixed(0);
  return val.toFixed(0);
}

export function formatCurrentMa(ma: number): string {
  if (ma < 0.001) return '0.00 mA';
  if (ma < 0.1) return `${(ma * 1000).toFixed(1)} μA`;
  if (ma < 10) return `${ma.toFixed(2)} mA`;
  return `${ma.toFixed(1)} mA`;
}
