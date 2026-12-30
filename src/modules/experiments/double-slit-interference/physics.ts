import { DoubleSlitConfig, DoubleSlitTelemetry } from './types';

export function wavelengthToRgb(nm: number): [number, number, number] {
  let r = 0;
  let g = 0;
  let b = 0;
  if (nm >= 380 && nm < 440) {
    r = -(nm - 440) / (440 - 380);
    b = 1;
  } else if (nm >= 440 && nm < 490) {
    g = (nm - 440) / (490 - 440);
    b = 1;
  } else if (nm >= 490 && nm < 510) {
    g = 1;
    b = -(nm - 510) / (510 - 490);
  } else if (nm >= 510 && nm < 580) {
    r = (nm - 510) / (580 - 510);
    g = 1;
  } else if (nm >= 580 && nm < 645) {
    r = 1;
    g = -(nm - 645) / (645 - 580);
  } else if (nm >= 645 && nm <= 750) {
    r = 1;
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

export function computeFringeContrast(misalignDeg: number): number {
  const rad = (Math.min(30, Math.abs(misalignDeg)) * Math.PI) / 60;
  return Math.max(0.04, Math.pow(Math.cos(rad), 2.5));
}

export function evaluateDoubleSlit(config: DoubleSlitConfig): DoubleSlitTelemetry {
  const lam = config.lightPreset === 'white' ? 550 : config.wavelengthNm;
  const fringeSpacingMm = (config.screenDistM / config.slitSepMm) * (lam * 1e-3);
  return {
    lightPreset: config.lightPreset,
    wavelengthNm: lam,
    slitSepMm: config.slitSepMm,
    screenDistM: config.screenDistM,
    slitMisalignDeg: config.slitMisalignDeg,
    fringeContrast: computeFringeContrast(config.slitMisalignDeg),
    reticleXMm: config.reticleXMm,
    fringeSpacingMm,
    fiveFringesMm: fringeSpacingMm * 5,
  };
}
