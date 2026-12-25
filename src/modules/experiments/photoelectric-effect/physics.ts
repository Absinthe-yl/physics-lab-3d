import {
  getCathodeMetal,
  MAX_CURRENT_UA,
  PhotoelectricConfig,
  PhotoelectricTelemetry,
} from './types';

/** High-school physics standard hc = 1240 eV nm */
export const HC_EV_NM = 1240;
/** Speed of light in units of (nm * 10^14 Hz), i.e. 3.00 x 10^8 m/s */
export const C_NM_14HZ = 3000;
/** Planck constant in eV / (10^14 Hz), strictly consistent with hc = 1240 eV nm */
export const H_EV_PER_14HZ = HC_EV_NM / C_NM_14HZ; // ~0.41333 eV / (10^14 Hz)

/**
 * Converts wavelength (250 nm .. 700 nm) to a physically faithful spectral hex color.
 * UV (250..380 nm) is rendered as a luminous deep violet-indigo for clear visualization.
 */
export function wavelengthToSpectralHex(nm: number): string {
  let r = 0;
  let g = 0;
  let b = 0;

  if (nm < 380) {
    // UV-violet: smooth transition from deep ultraviolet indigo to violet
    const t = Math.max(0, Math.min(1, (nm - 250) / 130));
    r = 0.44 + 0.14 * t;
    g = 0.14 + 0.06 * t;
    b = 0.96;
  } else if (nm < 440) {
    r = -(nm - 440) / (440 - 380);
    g = 0.0;
    b = 1.0;
  } else if (nm < 490) {
    r = 0.0;
    g = (nm - 440) / (490 - 440);
    b = 1.0;
  } else if (nm < 510) {
    r = 0.0;
    g = 1.0;
    b = -(nm - 510) / (510 - 490);
  } else if (nm < 580) {
    r = (nm - 510) / (580 - 510);
    g = 1.0;
    b = 0.0;
  } else if (nm < 645) {
    r = 1.0;
    g = -(nm - 645) / (645 - 580);
    b = 0.0;
  } else {
    r = 1.0;
    g = 0.0;
    b = 0.0;
  }

  // Slight perceptual gamma & edge attenuation in deep red
  let factor = 1.0;
  if (nm > 660) {
    factor = 0.72 + 0.28 * Math.max(0, (700 - nm) / 40);
  }

  const gamma = 0.82;
  const toByte = (v: number) =>
    Math.round(255 * Math.pow(Math.max(0, Math.min(1, v * factor)), gamma));

  const hex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${hex(toByte(r))}${hex(toByte(g))}${hex(toByte(b))}`;
}

export function wavelengthToBandLabel(nm: number): string {
  if (nm < 380) return '紫外光';
  if (nm < 435) return '紫光';
  if (nm < 485) return '蓝光';
  if (nm < 505) return '青光';
  if (nm < 565) return '绿光';
  if (nm < 595) return '黄光';
  if (nm < 630) return '橙光';
  return '红光';
}

/**
 * Computes physically faithful photocurrent I(U) in microamperes (uA):
 * - Strictly 0 when lamp is off or photon energy <= work function.
 * - Strictly 0 when reverse voltage |U| >= stopping voltage U_c.
 * - Monotonically rises from (-U_c, 0) through U = 0 and smoothly saturates to I_m for U > 0.
 */
export function computePhotocurrentUa(
  voltageV: number,
  maxKineticEv: number,
  intensity: number,
  lampOn: boolean
): number {
  if (!lampOn || maxKineticEv <= 1e-6) return 0;

  const saturationUa = MAX_CURRENT_UA * intensity;
  const stoppingV = maxKineticEv; // e * U_c = E_km

  if (voltageV <= -stoppingV) {
    return 0;
  }

  if (voltageV < 0) {
    const frac = (voltageV + stoppingV) / stoppingV; // 0..1
    return saturationUa * 0.56 * Math.pow(frac, 1.35);
  }

  // Accelerating region: rises smoothly from 0.56 * I_m to I_m
  return saturationUa * (0.56 + 0.44 * (1 - Math.exp(-voltageV / 0.78)));
}

/**
 * Exact Einstein photoelectric equation solver for telemetry & UI readouts.
 */
export function solvePhotoelectric(config: PhotoelectricConfig): PhotoelectricTelemetry {
  const metal = getCathodeMetal(config.metalId);
  const photonEnergyEv = HC_EV_NM / config.wavelengthNm;
  const frequency14Hz = C_NM_14HZ / config.wavelengthNm;
  const workFunctionEv = metal.workFunctionEv;
  const cutoffFreq14Hz = workFunctionEv / H_EV_PER_14HZ;
  const cutoffWavelengthNm = HC_EV_NM / workFunctionEv;

  const rawKinetic = photonEnergyEv - workFunctionEv;
  const maxKineticEv = Math.max(0, rawKinetic);
  const stoppingVoltageV = maxKineticEv;
  const isEmitting = config.lampOn && maxKineticEv > 1e-5;
  const isStoppedByVoltage = isEmitting && config.voltageV <= -stoppingVoltageV + 1e-4;

  const saturationCurrentUa = isEmitting ? MAX_CURRENT_UA * config.intensity : 0;
  const currentUa = computePhotocurrentUa(
    config.voltageV,
    maxKineticEv,
    config.intensity,
    config.lampOn
  );

  return {
    wavelengthNm: config.wavelengthNm,
    frequency14Hz,
    photonEnergyEv,
    workFunctionEv,
    cutoffFreq14Hz,
    cutoffWavelengthNm,
    maxKineticEv,
    stoppingVoltageV,
    isEmitting,
    isStoppedByVoltage,
    currentUa,
    saturationCurrentUa,
    voltageV: config.voltageV,
    spectralHex: wavelengthToSpectralHex(config.wavelengthNm),
    spectralBandLabel: wavelengthToBandLabel(config.wavelengthNm),
  };
}
