import {
  BASE_CAPACITANCE_PF,
  BASE_FIELD_KV_M,
  BASE_SPACING_CM,
  CapacitorDynamicsConfig,
  CapacitorDynamicsTelemetry,
  DIELECTRIC_EPS_R,
  SOURCE_VOLTAGE_V,
} from './types';

/**
 * Exact parallel-plate capacitor electrostatics:
 *   ε_eff = 1 + insertion * (ε_slab - 1)
 *   C = C0 * ε_eff * overlapRatio * (d0 / d)
 *   U_const: U = U0, Q = C * U, E = U / d
 *   Q_const: Q = Q_locked, U = Q / C, E = U / d = Q / (C * d) ∝ 1 / (ε_eff * S) (independent of d!)
 */
export function evaluateCapacitorState(
  config: CapacitorDynamicsConfig
): CapacitorDynamicsTelemetry {
  const effectiveEpsR = 1 + config.dielectricInsertion * (DIELECTRIC_EPS_R - 1);
  const capacitancePf =
    BASE_CAPACITANCE_PF *
    effectiveEpsR *
    config.overlapRatio *
    (BASE_SPACING_CM / config.spacingCm);

  let voltageV: number;
  let chargeNc: number;

  if (config.circuitMode === 'U_const') {
    voltageV = SOURCE_VOLTAGE_V;
    chargeNc = (capacitancePf * voltageV) / 1000;
  } else {
    chargeNc = config.lockedChargeNc;
    voltageV = (chargeNc * 1000) / Math.max(0.1, capacitancePf);
  }

  // E in kV/m: U (V) / (d_cm * 10 mm) = U / (d_cm * 10) kV/m
  const fieldKvPerM = voltageV / (config.spacingCm * 10);
  const dropletForceRatio = fieldKvPerM / BASE_FIELD_KV_M;

  let dropletState: CapacitorDynamicsTelemetry['dropletState'] = '平衡悬停';
  if (dropletForceRatio > 1.03) dropletState = '向上加速';
  else if (dropletForceRatio < 0.97) dropletState = '向下加速';

  return {
    circuitMode: config.circuitMode,
    spacingCm: config.spacingCm,
    overlapRatio: config.overlapRatio,
    dielectricInsertion: config.dielectricInsertion,
    effectiveEpsR,
    capacitancePf,
    voltageV,
    chargeNc,
    fieldKvPerM,
    dropletForceRatio,
    dropletState,
  };
}
