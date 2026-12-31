import {
  LAMP_RESISTANCE_SINGLE_OHM,
  LAMP_RESISTANCE_TRANSMISSION_OHM,
  RATED_SINGLE_LAMP_V,
  RATED_USER_VOLTAGE_V,
  SingleTransformerTelemetry,
  TransformerConfig,
  TransformerTelemetry,
  TransmissionTelemetry,
} from './types';

/**
 * Exact steady-state AC RMS solver for the ideal transformer & long-distance
 * power transmission system.
 *
 * All ideal-transformer relations hold strictly:
 *   U₁ / U₂ = n₁ / n₂,   I₁ / I₂ = n₂ / n₁
 *   ΔU = I线 R线,        P损 = I线² R线 = (P₁ / U₂)² R线
 *   U₃ = U₂ - ΔU,        U₃ / U₄ = n₃ / n₄,   I₃ / I₄ = n₄ / n₃
 *   P₁ = P₂ = P损 + P用, η = P用 / P₁
 */
export function solveTransmission(config: TransformerConfig): TransmissionTelemetry {
  const u1V = Math.max(10, config.sourceVoltageV);
  const kUp = Math.max(0.5, config.stepUpRatio); // n₂ / n₁
  const kDown = Math.max(0.5, config.stepDownRatio); // n₃ / n₄
  const rLine = Math.max(0.1, config.lineResistanceOhm);
  const rRheo = Math.max(5, config.loadRheostatOhm);

  const activeBulbCount = config.userBulbs.filter(Boolean).length;

  // Parallel user equivalent resistance: 1/R用 = 1/R滑 + N亮/R灯
  const invRUser =
    1 / rRheo + activeBulbCount / LAMP_RESISTANCE_TRANSMISSION_OHM;
  const rUserOhm = 1 / invRUser;

  // Step-up secondary voltage U₂
  const u2V = u1V * kUp;

  // User load reflected to the high-voltage transmission side: R折 = (n₃ / n₄)² R用
  const rReflected = kDown * kDown * rUserOhm;

  // Exact line current I线 = U₂ / (R线 + R折)
  const iLineA = u2V / (rLine + rReflected);

  // Voltage drop & power loss on the transmission line
  const deltaUV = iLineA * rLine;
  const u3V = Math.max(0, u2V - deltaUV);
  const u4V = u3V / kDown;

  // Currents on generator side and user side
  const i1A = iLineA * kUp;
  const i4A = iLineA * kDown;

  // Power cascade
  const p1W = u2V * iLineA;
  const pLossW = iLineA * iLineA * rLine;
  const pUserW = u4V * i4A;
  const efficiencyPct = p1W > 1e-6 ? (pUserW / p1W) * 100 : 100;

  // Visual brightness around rated 220 V (quadratic with voltage, clamped smoothly)
  const vRatio = u4V / RATED_USER_VOLTAGE_V;
  const bulbBrightness = Math.min(1.45, vRatio * vRatio);

  // Normalized line-heating glow factor (0 = cool, 1 = intense red loss)
  const lossRatio = p1W > 1e-6 ? pLossW / p1W : 0;
  const lossHeatFactor = Math.min(
    1,
    Math.max(0, lossRatio * 1.65 + (pLossW / 1800) * 0.45)
  );

  return {
    mode: 'transmission',
    u1V,
    u2V,
    u3V,
    u4V,
    deltaUV,
    i1A,
    iLineA,
    i4A,
    p1W,
    pLossW,
    pUserW,
    efficiencyPct,
    rUserOhm,
    activeBulbCount,
    bulbBrightness,
    lossHeatFactor,
  };
}

/**
 * Exact steady-state AC RMS solver for the single ideal transformer dynamic circuit:
 *   U₂ = U₁ (n₂ / n₁)  (fixed by source & turns ratio)
 *   I₂ = U₂ / R总      (determined by secondary load)
 *   P₁ = P₂ = U₂ I₂    (output power determines input power)
 *   I₁ = I₂ (n₂ / n₁)  (secondary current determines primary current)
 */
export function solveSingleTransformer(
  config: TransformerConfig
): SingleTransformerTelemetry {
  const u1V = Math.max(10, config.singleSourceV);
  const n1 = Math.max(50, config.singleN1);
  const n2 = Math.max(50, config.singleN2);
  const turnsRatio = n2 / n1;
  const rRheo = Math.max(5, config.singleRheostatOhm);

  const activeBulbCount = config.singleBulbs.filter(Boolean).length;
  const invRTotal = 1 / rRheo + activeBulbCount / LAMP_RESISTANCE_SINGLE_OHM;
  const rTotalOhm = 1 / invRTotal;

  const u2V = u1V * turnsRatio;
  const i2A = u2V / rTotalOhm;
  const p2W = u2V * i2A;
  const p1W = p2W;
  const i1A = i2A * turnsRatio;

  const vRatio = u2V / RATED_SINGLE_LAMP_V;
  const bulbBrightness = Math.min(1.45, vRatio * vRatio);

  return {
    mode: 'single',
    u1V,
    u2V,
    i1A,
    i2A,
    p1W,
    p2W,
    rTotalOhm,
    turnsRatio,
    activeBulbCount,
    bulbBrightness,
  };
}

export function evaluateTransformer(config: TransformerConfig): TransformerTelemetry {
  return config.mode === 'transmission'
    ? solveTransmission(config)
    : solveSingleTransformer(config);
}

/** Clean high-school formatting for voltages (V or kV) */
export function formatVoltage(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(2)} kV`;
  return `${v.toFixed(1)} V`;
}

/** Clean high-school formatting for power (W or kW) */
export function formatPower(w: number): string {
  if (w >= 1000) return `${(w / 1000).toFixed(2)} kW`;
  return `${w.toFixed(0)} W`;
}
