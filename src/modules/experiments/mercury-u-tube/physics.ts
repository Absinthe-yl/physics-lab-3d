import {
  ATM_CMHG,
  INIT_GAS_LEN_CM,
  INIT_TEMP_K,
  MercuryUTubeConfig,
  MercuryUTubeTelemetry,
  TUBE_ARM_HEIGHT_CM,
} from './types';

/**
 * Exact quadratic equilibrium solver for trapped ideal gas in left sealed arm of a U-tube:
 *   Initial state: p0 = 76 cmHg, L0 = 20 cm, T0 = 300 K => C = p0 * L0 * (T / T0)
 *   Conservation of mercury volume: hL + hR = 2 * (H - L0) + addedHgCm
 *   With hL = H - L, we have hR = H - 2*L0 + addedHgCm + L
 *   So Δh = hR - hL = 2*L - 2*L0 + addedHgCm
 *   Hydrostatic balance along tilted tube: p = p0 + Δh * cosθ
 *   Ideal gas law: p * L = C  =>  (2 cosθ) L² + (p0 + (addedHgCm - 2 L0) cosθ) L - C = 0
 */
export function solveMercuryUTube(
  config: MercuryUTubeConfig
): MercuryUTubeTelemetry {
  const cosT = Math.cos((config.tiltDeg * Math.PI) / 180);
  const C = ATM_CMHG * INIT_GAS_LEN_CM * (config.temperatureK / INIT_TEMP_K);

  const a = 2 * cosT;
  const b = ATM_CMHG + (config.addedHgCm - 2 * INIT_GAS_LEN_CM) * cosT;
  const c = -C;

  let L: number;
  if (Math.abs(a) < 1e-6) {
    L = C / Math.max(1, b);
  } else {
    const disc = Math.max(0, b * b - 4 * a * c);
    L = (-b + Math.sqrt(disc)) / (2 * a);
  }

  L = Math.max(6, Math.min(TUBE_ARM_HEIGHT_CM - 6, L));
  const leftHgHeightCm = TUBE_ARM_HEIGHT_CM - L;
  const rightHgHeightCm = Math.max(
    4,
    Math.min(TUBE_ARM_HEIGHT_CM - 2, leftHgHeightCm + 2 * (L - INIT_GAS_LEN_CM) + config.addedHgCm)
  );
  const deltaHCm = rightHgHeightCm - leftHgHeightCm;
  const effectiveDeltaHCm = deltaHCm * cosT;
  const gasPressureCmHg = ATM_CMHG + effectiveDeltaHCm;
  const gasPressureKpa = gasPressureCmHg * (101.325 / 76.0);

  return {
    temperatureK: config.temperatureK,
    tiltDeg: config.tiltDeg,
    addedHgCm: config.addedHgCm,
    gasLengthCm: L,
    leftHgHeightCm,
    rightHgHeightCm,
    deltaHCm,
    effectiveDeltaHCm,
    gasPressureCmHg,
    gasPressureKpa,
  };
}
