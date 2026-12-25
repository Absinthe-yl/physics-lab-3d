import {
  CARRIER_DENSITY_M3,
  CarrierType,
  ELEMENTARY_CHARGE_C,
  HALL_MAX_B_T,
  HALL_MAX_I_A,
  HALL_SLAB_WIDTH_MM,
  HallEffectConfig,
  HallEffectTelemetry,
  MagneticDir,
} from './types';

/**
 * Exact analytical Hall voltage U_MN = phi_M (front +Z) - phi_N (back -Z) in mV.
 *
 * Right-handed 3D frame:
 *   +X: conventional current I
 *   +Y: up  (B_down = -B y_hat, B_up = +B y_hat)
 *   +Z: front face M  (-Z: back face N)
 *
 * Left-hand rule / F_B = q (v x B):
 *   When B is down (-Y) and I is +X:
 *     - Positive carrier (+q, v = +v x_hat): F_B = (+q)(v x_hat x (-B y_hat)) = -qvB z_hat (back N)
 *       => N becomes +, M becomes -  => U_MN < 0
 *     - Electron (-e, v = -v x_hat): F_B = (-e)((-v x_hat) x (-B y_hat)) = -evB z_hat (back N)
 *       => N becomes -, M becomes +  => U_MN > 0
 *   Reversing B to up (+Y) reverses F_B to +z_hat (front M), flipping U_MN polarity.
 */
export function computeHallVoltageMv(
  magneticFieldT: number,
  currentA: number,
  thicknessMm: number,
  carrierType: CarrierType,
  magneticDir: MagneticDir
): number {
  const dM = Math.max(0.0005, thicknessMm * 1e-3);
  const nq = CARRIER_DENSITY_M3 * ELEMENTARY_CHARGE_C;
  const magnitudeV = (magneticFieldT * currentA) / (nq * dM);

  const bSign = magneticDir === 'down' ? 1 : -1;
  const carrierSign = carrierType === 'electron' ? 1 : -1;
  return magnitudeV * 1000 * bSign * carrierSign;
}

export function solveHallEffect(config: HallEffectConfig): HallEffectTelemetry {
  const { carrierType, magneticFieldT, magneticDir, currentA, thicknessMm } = config;
  const dM = Math.max(0.0005, thicknessMm * 1e-3);
  const bM = HALL_SLAB_WIDTH_MM * 1e-3;
  const areaM2 = bM * dM;
  const nq = CARRIER_DENSITY_M3 * ELEMENTARY_CHARGE_C;

  const uHallMv = computeHallVoltageMv(
    magneticFieldT,
    currentA,
    thicknessMm,
    carrierType,
    magneticDir
  );
  const uHallV = uHallMv * 1e-3;
  const absUHallMv = Math.abs(uHallMv);

  const driftSpeedMs = currentA / (nq * areaM2);
  const driftDirX: -1 | 1 = carrierType === 'electron' ? -1 : 1;

  // Both electrons and positive carriers experience F_B in the SAME spatial direction
  // for a given conventional current I (+X) and B direction.
  const lorentzDirZ: -1 | 1 = magneticDir === 'down' ? -1 : 1;
  const electricDirZ: -1 | 1 = lorentzDirZ === -1 ? 1 : -1;

  const hallFieldVm = Math.abs(uHallV) / bM;
  const lorentzForce1e19N = driftSpeedMs * magneticFieldT * 1.6; // q*v*B / 1e-19

  const hasSignal = absUHallMv > 0.01;
  let frontSign: '+' | '-' | '0' = '0';
  let backSign: '+' | '-' | '0' = '0';
  if (hasSignal) {
    if (uHallMv > 0) {
      frontSign = '+';
      backSign = '-';
    } else {
      frontSign = '-';
      backSign = '+';
    }
  }

  const hallCoeff1e5 = ((carrierType === 'electron' ? -1 : 1) / nq) * 1e5;
  const fieldStrengthRatio = Math.min(
    1,
    (magneticFieldT / HALL_MAX_B_T) * 0.55 + (currentA / HALL_MAX_I_A) * 0.45
  );

  return {
    uHallMv,
    uHallV,
    absUHallMv,
    driftSpeedMs,
    driftDirX,
    lorentzDirZ,
    electricDirZ,
    hallFieldVm,
    lorentzForce1e19N,
    frontSign,
    backSign,
    crossSectionMm2: HALL_SLAB_WIDTH_MM * thicknessMm,
    hallCoeff1e5,
    fieldStrengthRatio,
  };
}
