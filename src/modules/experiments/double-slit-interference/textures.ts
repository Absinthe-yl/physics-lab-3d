import * as THREE from 'three';
import { computeFringeContrast, wavelengthToRgb } from './physics';
import { DoubleSlitConfig } from './types';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

export function createDoubleSlitNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1400;
  const height = Math.max(64, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#232b38');
  grad.addColorStop(1, '#181e28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('双缝干涉实验仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Draws live optical interference fringes with single/double-slit alignment contrast
 * and interactive measurement-head reticle crosshair (x_cursor in mm).
 */
export function renderInterferenceFringes(
  canvas: HTMLCanvasElement,
  config: DoubleSlitConfig
): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, w, h);

  const halfSpanMm = 14.0;
  const contrast = computeFringeContrast(config.slitMisalignDeg);
  const samples =
    config.lightPreset === 'white'
      ? [440, 480, 520, 560, 600, 650]
      : [config.wavelengthNm];

  for (let px = 0; px < w; px += 2) {
    const xMm = (px / w - 0.5) * 2 * halfSpanMm;
    let rr = 0;
    let gg = 0;
    let bb = 0;

    for (const lamNm of samples) {
      const dxMm = (config.screenDistM / config.slitSepMm) * (lamNm * 1e-3);
      const phase = (Math.PI * xMm) / Math.max(0.15, dxMm);
      const envArg = (Math.PI * xMm) / (dxMm * 5.4);
      const sinc = Math.abs(envArg) < 1e-4 ? 1 : Math.sin(envArg) / envArg;
      const ideal = Math.pow(Math.cos(phase), 2);
      // Misaligned single slit washes out fringes toward uniform background!
      const vis = (0.35 * (1 - contrast) + contrast * ideal) * (0.25 + 0.75 * sinc * sinc);
      const [cr, cg, cb] = wavelengthToRgb(lamNm);
      rr += cr * vis;
      gg += cg * vis;
      bb += cb * vis;
    }

    const scale = config.lightPreset === 'white' ? 0.52 : 1.0;
    ctx.fillStyle = `rgb(${Math.min(255, Math.round(rr * scale))},${Math.min(
      255,
      Math.round(gg * scale)
    )},${Math.min(255, Math.round(bb * scale))})`;
    ctx.fillRect(px, h * 0.14, 2, h * 0.72);
  }

  // Interactive measurement-head reticle crosshair line!
  const retPx = ((config.reticleXMm / halfSpanMm) * 0.5 + 0.5) * w;
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.moveTo(retPx, h * 0.08);
  ctx.lineTo(retPx, h * 0.87);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#fef08a';
  ctx.font = `700 ${Math.round(h * 0.052)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`x = ${config.reticleXMm.toFixed(2)} mm`, retPx, h * 0.11);

  // mm scale along bottom edge
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.lineWidth = 2;
  ctx.font = `600 ${Math.round(h * 0.048)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let mm = -12; mm <= 12; mm += 4) {
    const px = ((mm / halfSpanMm) * 0.5 + 0.5) * w;
    ctx.beginPath();
    ctx.moveTo(px, h * 0.87);
    ctx.lineTo(px, h * 0.91);
    ctx.stroke();
    ctx.fillText(String(mm), px, h * 0.92);
  }
}
