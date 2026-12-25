import {
  AIR_GAP_MAX_NM,
  AIR_GAP_MIN_NM,
  CURVATURE_MAX_M,
  CURVATURE_MIN_M,
  NewtonsRingsConfig,
  NewtonsRingsTelemetry,
  WAVELENGTH_MAX_NM,
  WAVELENGTH_MIN_NM,
} from './types';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function clampAirGapNm(val: number): number {
  return Math.round(clamp(val, AIR_GAP_MIN_NM, AIR_GAP_MAX_NM));
}

export function clampWavelengthNm(val: number): number {
  return Math.round(clamp(val, WAVELENGTH_MIN_NM, WAVELENGTH_MAX_NM));
}

export function clampCurvatureM(val: number): number {
  return Math.round(clamp(val, CURVATURE_MIN_M, CURVATURE_MAX_M) * 20) / 20;
}

/**
 * Converts a visible wavelength (380 - 740 nm) to normalized linear-ish sRGB [0..1].
 * Uses smooth piecewise spectral approximation with edge intensity falloff.
 */
export function wavelengthToRgb(wavelengthNm: number): [number, number, number] {
  const wl = clamp(wavelengthNm, 380, 740);
  let r = 0;
  let g = 0;
  let b = 0;

  if (wl >= 380 && wl < 440) {
    r = -(wl - 440) / (440 - 380);
    g = 0;
    b = 1;
  } else if (wl >= 440 && wl < 490) {
    r = 0;
    g = (wl - 440) / (490 - 440);
    b = 1;
  } else if (wl >= 490 && wl < 510) {
    r = 0;
    g = 1;
    b = -(wl - 510) / (510 - 490);
  } else if (wl >= 510 && wl < 580) {
    r = (wl - 510) / (580 - 510);
    g = 1;
    b = 0;
  } else if (wl >= 580 && wl < 645) {
    r = 1;
    g = -(wl - 645) / (645 - 580);
    b = 0;
  } else if (wl >= 645 && wl <= 740) {
    r = 1;
    g = 0;
    b = 0;
  }

  let factor = 1;
  if (wl >= 380 && wl < 420) {
    factor = 0.45 + 0.55 * ((wl - 380) / (420 - 380));
  } else if (wl > 660 && wl <= 740) {
    factor = 0.45 + 0.55 * ((740 - wl) / (740 - 660));
  }

  const gamma = 0.8;
  const adjust = (c: number) => (c <= 0 ? 0 : Math.pow(c * factor, gamma));
  return [adjust(r), adjust(g), adjust(b)];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) =>
    Math.round(clamp(v, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

export function wavelengthToChineseName(wavelengthNm: number): string {
  if (wavelengthNm < 435) return '紫光';
  if (wavelengthNm < 485) return '蓝光';
  if (wavelengthNm < 508) return '青光';
  if (wavelengthNm < 565) return '绿光';
  if (wavelengthNm < 598) return '黄光';
  if (wavelengthNm < 632) return '橙光';
  return '红光';
}

/**
 * Exact air-gap thickness e(r) = e0 + r^2 / (2R) in meters.
 */
export function airGapThicknessM(
  rM: number,
  curvatureRadiusM: number,
  airGapNm: number
): number {
  return airGapNm * 1e-9 + (rM * rM) / (2 * curvatureRadiusM);
}

/**
 * Exact reflected thin-film interference intensity with half-wave loss on lower glass reflection:
 *   Delta = 2 n e(r) + lambda / 2
 *   I(r)  = cos^2(pi Delta / lambda) = sin^2(2 pi n e(r) / lambda)
 */
export function monochromaticIntensity(
  rM: number,
  wavelengthNm: number,
  curvatureRadiusM: number,
  airGapNm: number,
  refractiveIndex: number
): number {
  const e = airGapThicknessM(rM, curvatureRadiusM, airGapNm);
  const lambda = wavelengthNm * 1e-9;
  const phase = (2 * Math.PI * refractiveIndex * e) / lambda;
  const s = Math.sin(phase);
  return s * s;
}

// Precomputed spectral basis for physically accurate white-light Newton rings
const WHITE_SPECTRUM_SAMPLES: { wl: number; r: number; g: number; b: number }[] = (() => {
  const list: { wl: number; r: number; g: number; b: number }[] = [];
  const count = 21;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (let i = 0; i < count; i++) {
    const wl = 410 + (i / (count - 1)) * 270; // 410..680 nm
    const [r, g, b] = wavelengthToRgb(wl);
    list.push({ wl, r, g, b });
    sumR += r;
    sumG += g;
    sumB += b;
  }
  // Normalize each channel so equal intensity across all wavelengths yields neutral white (1, 1, 1)
  return list.map((s) => ({
    wl: s.wl,
    r: s.r / sumR,
    g: s.g / sumG,
    b: s.b / sumB,
  }));
})();

/**
 * Computes physically integrated white-light interference color [r, g, b] in [0..1] at radius rM.
 */
export function whiteLightRgbAtRadius(
  rM: number,
  curvatureRadiusM: number,
  airGapNm: number,
  refractiveIndex: number
): [number, number, number] {
  const e = airGapThicknessM(rM, curvatureRadiusM, airGapNm);
  const twoNE = 2 * refractiveIndex * e;
  let r = 0;
  let g = 0;
  let b = 0;

  for (let i = 0; i < WHITE_SPECTRUM_SAMPLES.length; i++) {
    const sample = WHITE_SPECTRUM_SAMPLES[i];
    const phase = (Math.PI * twoNE) / (sample.wl * 1e-9);
    const intensity = Math.sin(phase) ** 2;
    r += intensity * sample.r;
    g += intensity * sample.g;
    b += intensity * sample.b;
  }

  // Slight perceptual gamma lift so pastel higher-order rainbow rings remain vibrant
  const lift = (v: number) => clamp(Math.pow(v, 0.88), 0, 1);
  return [lift(r), lift(g), lift(b)];
}

/**
 * Computes dark ring radius r_k = sqrt(k R lambda / n) in mm.
 */
export function darkRingRadiusMm(
  orderK: number,
  wavelengthNm: number,
  curvatureRadiusM: number,
  refractiveIndex: number
): number {
  const rM = Math.sqrt((orderK * curvatureRadiusM * wavelengthNm * 1e-9) / refractiveIndex);
  return rM * 1000;
}

export function solveNewtonsRings(config: NewtonsRingsConfig): NewtonsRingsTelemetry {
  const { wavelengthNm, curvatureRadiusM, airGapNm, refractiveIndex } = config;
  const r1 = darkRingRadiusMm(1, wavelengthNm, curvatureRadiusM, refractiveIndex);
  const r2 = darkRingRadiusMm(2, wavelengthNm, curvatureRadiusM, refractiveIndex);
  const r3 = darkRingRadiusMm(3, wavelengthNm, curvatureRadiusM, refractiveIndex);

  const centerIntensity = monochromaticIntensity(
    0,
    wavelengthNm,
    curvatureRadiusM,
    airGapNm,
    refractiveIndex
  );

  let centerState: '暗斑' | '亮斑' | '过渡' = '过渡';
  if (centerIntensity < 0.12) {
    centerState = '暗斑';
  } else if (centerIntensity > 0.88) {
    centerState = '亮斑';
  }

  const shiftedFringes = (2 * refractiveIndex * airGapNm) / wavelengthNm;
  const [sr, sg, sb] = wavelengthToRgb(wavelengthNm);

  return {
    wavelengthNm,
    curvatureRadiusM,
    airGapNm,
    refractiveIndex,
    darkRadiiMm: [r1, r2, r3],
    centerIntensity,
    centerState,
    shiftedFringes,
    spectralHex: rgbToHex(sr, sg, sb),
    spectralName: wavelengthToChineseName(wavelengthNm),
  };
}

export interface IntensityProfileSample {
  rMm: number;
  intensity: number;
  hex: string;
}

/**
 * Samples radial intensity I(r) across [0, maxRadiusMm] for the SVG curve in the data sheet.
 */
export function sampleIntensityProfile(
  config: NewtonsRingsConfig,
  maxRadiusMm: number,
  steps = 220
): IntensityProfileSample[] {
  const [sr, sg, sb] = wavelengthToRgb(config.wavelengthNm);
  const monoHex = rgbToHex(sr, sg, sb);
  const out: IntensityProfileSample[] = [];

  for (let i = 0; i <= steps; i++) {
    const rMm = (i / steps) * maxRadiusMm;
    const rM = rMm * 1e-3;
    if (config.lightMode === 'white') {
      const [wr, wg, wb] = whiteLightRgbAtRadius(
        rM,
        config.curvatureRadiusM,
        config.airGapNm,
        config.refractiveIndex
      );
      const lum = 0.2126 * wr + 0.7152 * wg + 0.0722 * wb;
      out.push({ rMm, intensity: lum, hex: rgbToHex(wr, wg, wb) });
    } else {
      const intensity = monochromaticIntensity(
        rM,
        config.wavelengthNm,
        config.curvatureRadiusM,
        config.airGapNm,
        config.refractiveIndex
      );
      out.push({ rMm, intensity, hex: monoHex });
    }
  }
  return out;
}
