import * as THREE from 'three';
import {
  circularApertureIntensity,
  getDiscShadowRadiusMm,
  getScreenHalfSpanMm,
  poissonDiscIntensity,
  singleSlitIntensity,
  wavelengthToRgb,
} from './physics';
import { BENCH_LENGTH_M, OpticalDiffractionConfig } from './types';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

export interface DiffractionScreenTextureBundle {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  update: (config: OpticalDiffractionConfig) => void;
  dispose: () => void;
}

/**
 * Real-time 2K (2048x2048, strict 1:1 square aspect ratio) procedural diffraction pattern texture
 * mapped onto the dark matte viewing screen.
 * Uses GPU-accelerated Canvas2D gradients for crisp 60fps updates while dragging L, d, or lambda.
 */
export function createDiffractionScreenTextureBundle(
  initialConfig: OpticalDiffractionConfig,
  anisotropy = 16
): DiffractionScreenTextureBundle {
  const size = 2048;
  const half = size / 2;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;

  const update = (config: OpticalDiffractionConfig) => {
    const { mode, wavelengthNm, apertureMm, screenDistanceM } = config;
    const [sr, sg, sb] = wavelengthToRgb(wavelengthNm);
    const halfSpanMm = getScreenHalfSpanMm(mode);

    // Deep matte optical absorber screen background
    ctx.fillStyle = '#080b12';
    ctx.fillRect(0, 0, size, size);

    const toRgbStr = (vis: number) => {
      // Slight hot-core bloom at high intensity (just like real laser spots on a dark screen)
      const hot = Math.max(0, (vis - 0.72) / 0.28);
      const R = Math.round(Math.min(255, 8 + sr * vis * 246 + hot * 82));
      const G = Math.round(Math.min(255, 11 + sg * vis * 244 + hot * 82));
      const B = Math.round(Math.min(255, 18 + sb * vis * 240 + hot * 82));
      return `rgb(${R},${G},${B})`;
    };

    if (mode === 'slit') {
      // Horizontal Fraunhofer single-slit pattern: I(x) = (sin(beta)/beta)^2
      const gradX = ctx.createLinearGradient(0, 0, size, 0);
      const stops = 440;
      for (let i = 0; i <= stops; i++) {
        const t = i / stops;
        const xMm = -halfSpanMm + t * (2 * halfSpanMm);
        const rawI = singleSlitIntensity(xMm, wavelengthNm, apertureMm, screenDistanceM);
        // Perceptual exposure curve so secondary fringes (4.7%, 1.6%) are clearly visible alongside tall central peak
        const vis = Math.pow(rawI, 0.44);
        gradX.addColorStop(t, toRgbStr(vis));
      }

      // Draw horizontal diffraction band across full width
      const bandTop = Math.round(size * 0.2);
      const bandH = Math.round(size * 0.6);
      ctx.fillStyle = gradX;
      ctx.fillRect(0, bandTop, size, bandH);

      // Vertical laser Gaussian beam envelope mask (darkens top & bottom edges smoothly)
      const maskY = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandH);
      maskY.addColorStop(0.0, 'rgba(8, 11, 18, 1.0)');
      maskY.addColorStop(0.18, 'rgba(8, 11, 18, 0.82)');
      maskY.addColorStop(0.36, 'rgba(8, 11, 18, 0.18)');
      maskY.addColorStop(0.5, 'rgba(8, 11, 18, 0.0)');
      maskY.addColorStop(0.64, 'rgba(8, 11, 18, 0.18)');
      maskY.addColorStop(0.82, 'rgba(8, 11, 18, 0.82)');
      maskY.addColorStop(1.0, 'rgba(8, 11, 18, 1.0)');
      ctx.fillStyle = maskY;
      ctx.fillRect(0, bandTop, size, bandH);
    } else if (mode === 'pinhole') {
      // Exact circular Airy disc pattern: I(r) = (2 J1(u) / u)^2
      const maxRadiusPx = half * 0.96;
      const gradR = ctx.createRadialGradient(half, half, 0, half, half, maxRadiusPx);
      const stops = 460;
      for (let i = 0; i <= stops; i++) {
        const t = i / stops;
        const rMm = t * halfSpanMm;
        const rawI = circularApertureIntensity(
          rMm,
          wavelengthNm,
          apertureMm,
          screenDistanceM
        );
        // Gentle perceptual lift so 1st (1.75%) and 2nd (0.42%) Airy rings shine cleanly
        const vis = Math.pow(rawI, 0.42);
        const vig = 1 - 0.16 * Math.pow(t, 4);
        gradR.addColorStop(t, toRgbStr(vis * vig));
      }
      ctx.beginPath();
      ctx.arc(half, half, maxRadiusPx, 0, Math.PI * 2);
      ctx.fillStyle = gradR;
      ctx.fill();
    } else {
      // Opaque circular disc: dark geometric shadow + sharp bright central Poisson spot + Fresnel ripples
      const maxRadiusPx = half * 0.96;
      const gradR = ctx.createRadialGradient(half, half, 0, half, half, maxRadiusPx);
      const stops = 480;
      for (let i = 0; i <= stops; i++) {
        const t = i / stops;
        const rMm = t * halfSpanMm;
        const rawI = poissonDiscIntensity(rMm, wavelengthNm, apertureMm, screenDistanceM);
        const vis = Math.pow(rawI, 0.56);
        const vig = 1 - 0.25 * Math.pow(t, 3.5);
        gradR.addColorStop(t, toRgbStr(vis * vig));
      }
      ctx.beginPath();
      ctx.arc(half, half, maxRadiusPx, 0, Math.PI * 2);
      ctx.fillStyle = gradR;
      ctx.fill();

      // Subtle dashed geometric shadow circle reference
      const shadowR = getDiscShadowRadiusMm(apertureMm, screenDistanceM);
      const shadowPx = (shadowR / halfSpanMm) * maxRadiusPx;
      if (shadowPx > 32 && shadowPx < maxRadiusPx * 0.92) {
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.24)';
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 12]);
        ctx.beginPath();
        ctx.arc(half, half, shadowPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Crisp horizontal millimeter calibration scale along lower screen edge
    const pxPerMm = (half * 0.96) / halfSpanMm;
    const axisY = size - 148;
    ctx.save();

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(96, axisY);
    ctx.lineTo(size - 96, axisY);
    ctx.stroke();

    // Subtle center optical axis tick
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(half, 110);
    ctx.lineTo(half, axisY - 12);
    ctx.stroke();
    ctx.setLineDash([]);

    const tickStepMm = mode === 'slit' ? 5 : 2;
    const minorStepMm = mode === 'slit' ? 1 : 1;
    const maxTickMm = Math.floor(halfSpanMm - 1);

    for (let mm = -maxTickMm; mm <= maxTickMm; mm += minorStepMm) {
      const x = half + mm * pxPerMm;
      const isMajor = mm % tickStepMm === 0;
      const tickH = isMajor ? 28 : 14;
      ctx.strokeStyle = isMajor
        ? 'rgba(248, 250, 252, 0.78)'
        : 'rgba(226, 232, 240, 0.36)';
      ctx.lineWidth = isMajor ? 3.5 : 2;
      ctx.beginPath();
      ctx.moveTo(x, axisY - tickH);
      ctx.lineTo(x, axisY);
      ctx.stroke();

      if (isMajor) {
        ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
        ctx.font = `600 38px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const label = mm === 0 ? '0' : `${mm > 0 ? '+' : ''}${mm}`;
        ctx.fillText(label, x, axisY + 14);
      }
    }

    // Unit tag at bottom right of scale
    ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
    ctx.font = `600 34px ${FONT_STACK}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('单位 mm', size - 96, axisY + 62);

    // Subtle inner bevel border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    ctx.restore();

    texture.needsUpdate = true;
  };

  update(initialConfig);

  return {
    canvas,
    ctx,
    texture,
    update,
    dispose: () => texture.dispose(),
  };
}

/**
 * 4K precision optical bench ruler scale (0.0 m to 1.5 m).
 * Strictly enforces 1:1 world aspect ratio (canvas.width / canvas.height === worldW / worldH).
 */
export function createOpticalBenchScaleTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Brushed silver-slate aluminum ruler face
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#eef2f7');
  bg.addColorStop(0.5, '#e2e8f0');
  bg.addColorStop(1, '#d3dce8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle top & bottom machined bevel lines
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.fillRect(0, 0, width, 3);
  ctx.fillRect(0, height - 3, width, 3);

  const padX = Math.round(width * 0.025);
  const usableW = width - padX * 2;
  const totalCm = Math.round(BENCH_LENGTH_M * 100); // 150 cm

  for (let cm = 0; cm <= totalCm; cm++) {
    const t = cm / totalCm;
    const x = padX + t * usableW;
    const isMajor10 = cm % 10 === 0;
    const isMid5 = cm % 5 === 0 && !isMajor10;

    const tickH = isMajor10
      ? Math.round(height * 0.42)
      : isMid5
        ? Math.round(height * 0.28)
        : Math.round(height * 0.18);

    ctx.strokeStyle = isMajor10 ? '#0f172a' : isMid5 ? '#334155' : '#64748b';
    ctx.lineWidth = isMajor10 ? 4.5 : isMid5 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, 4 + tickH);
    ctx.stroke();

    if (isMajor10) {
      ctx.fillStyle = '#0f172a';
      const fontSize = Math.round(height * 0.34);
      ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const meters = (cm / 100).toFixed(1);
      const label = cm === totalCm ? `${meters} m` : meters;
      ctx.fillText(label, x, height - Math.round(height * 0.12));
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Dedicated 1:1 aspect ratio engraved dark anodized base nameplate.
 * Strictly displays ONLY the apparatus title (no formulas or parameters).
 */
export function createOpticalBenchNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1400;
  const height = Math.max(120, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e2430';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('光的衍射光学导轨', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
