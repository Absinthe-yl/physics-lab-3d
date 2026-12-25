import * as THREE from 'three';
import {
  monochromaticIntensity,
  wavelengthToRgb,
  whiteLightRgbAtRadius,
} from './physics';
import { NewtonsRingsConfig, OPTICAL_APERTURE_RADIUS_MM } from './types';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

export interface InterferenceTextureBundle {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  update: (config: NewtonsRingsConfig) => void;
  dispose: () => void;
}

/**
 * Creates a real-time 2K (2048x2048, exact 1:1 square) procedural interference ring texture
 * mapped onto the circular optical contact plane.
 * Uses GPU-accelerated Canvas2D radial gradients with 420 spectral stops for crisp 60fps updates
 * plus an optical reading-microscope millimeter reticle.
 */
export function createInterferenceTextureBundle(
  initialConfig: NewtonsRingsConfig,
  anisotropy = 16
): InterferenceTextureBundle {
  const size = 2048;
  const half = size / 2;
  const ringRadiusPx = size * 0.486;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;

  const update = (config: NewtonsRingsConfig) => {
    const { wavelengthNm, curvatureRadiusM, airGapNm, lightMode, refractiveIndex } = config;
    const maxRM = OPTICAL_APERTURE_RADIUS_MM * 1e-3;

    // Deep optical black absorber background
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, size, size);

    const grad = ctx.createRadialGradient(half, half, 0, half, half, ringRadiusPx);
    const stops = 420;

    if (lightMode === 'white') {
      for (let i = 0; i <= stops; i++) {
        const t = i / stops;
        const rM = t * maxRM;
        const [r, g, b] = whiteLightRgbAtRadius(
          rM,
          curvatureRadiusM,
          airGapNm,
          refractiveIndex
        );
        // Subtle optical vignette near outer brass bezel
        const vig = 1 - 0.14 * Math.pow(t, 4);
        const R = Math.round((10 + r * 242) * vig);
        const G = Math.round((13 + g * 240) * vig);
        const B = Math.round((20 + b * 234) * vig);
        grad.addColorStop(t, `rgb(${R},${G},${B})`);
      }
    } else {
      const [sr, sg, sb] = wavelengthToRgb(wavelengthNm);
      for (let i = 0; i <= stops; i++) {
        const t = i / stops;
        const rM = t * maxRM;
        const intensity = monochromaticIntensity(
          rM,
          wavelengthNm,
          curvatureRadiusM,
          airGapNm,
          refractiveIndex
        );
        // Gentle perceptual curve for vivid dark/bright ring contrast
        const vis = Math.pow(intensity, 0.82);
        const vig = 1 - 0.14 * Math.pow(t, 4);
        const R = Math.round((9 + sr * vis * 244) * vig);
        const G = Math.round((12 + sg * vis * 242) * vig);
        const B = Math.round((19 + sb * vis * 236) * vig);
        grad.addColorStop(t, `rgb(${R},${G},${B})`);
      }
    }

    ctx.beginPath();
    ctx.arc(half, half, ringRadiusPx, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp reading-microscope horizontal millimeter reticle (0, 1, 2, 3 mm)
    const pxPerMm = ringRadiusPx / OPTICAL_APERTURE_RADIUS_MM;
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.42)';
    ctx.lineWidth = 2.4;

    // Fine crosshair axes
    ctx.beginPath();
    ctx.moveTo(half - ringRadiusPx * 0.94, half);
    ctx.lineTo(half + ringRadiusPx * 0.94, half);
    ctx.moveTo(half, half - ringRadiusPx * 0.94);
    ctx.lineTo(half, half + ringRadiusPx * 0.94);
    ctx.stroke();

    // Millimeter & 0.5 mm ticks along horizontal axis
    for (let step = -6; step <= 6; step++) {
      if (step === 0) continue;
      const mm = step * 0.5;
      const x = half + mm * pxPerMm;
      const isWhole = step % 2 === 0;
      const tickH = isWhole ? 22 : 12;

      ctx.strokeStyle = isWhole
        ? 'rgba(248, 250, 252, 0.72)'
        : 'rgba(248, 250, 252, 0.42)';
      ctx.lineWidth = isWhole ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(x, half - tickH);
      ctx.lineTo(x, half + tickH);
      ctx.stroke();

      if (isWhole && mm > 0 && mm <= 3) {
        ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
        ctx.font = `600 32px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(`${mm.toFixed(0)} mm`, x, half + tickH + 10);
      }
    }

    // Subtle outer optical chamfer ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(half, half, ringRadiusPx - 3, 0, Math.PI * 2);
    ctx.stroke();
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
 * Dedicated 1:1 aspect ratio engraved dark anodized nameplate texture.
 * Strictly displays ONLY the apparatus title (no formulas or parameters).
 */
export function createInterferometerNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1200;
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
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('牛顿环干涉仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
