import * as THREE from 'three';
import { wavelengthToRgb } from './physics';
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
 * Draws the live optical interference fringe pattern onto a canvas (strict 1:1 aspect ratio).
 * Screen spans ±15 mm horizontally across its width.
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
  const samples = config.lightPreset === 'white'
    ? [440, 480, 520, 560, 600, 650]
    : [config.wavelengthNm];

  for (let px = 0; px < w; px += 2) {
    const xMm = ((px / w) - 0.5) * 2 * halfSpanMm;
    let rr = 0;
    let gg = 0;
    let bb = 0;

    for (const lamNm of samples) {
      const dxMm = (config.screenDistM / config.slitSepMm) * (lamNm * 1e-3);
      const phase = (Math.PI * xMm) / Math.max(0.15, dxMm);
      // Young's interference modulated by gentle single-slit diffraction envelope
      const envArg = (Math.PI * xMm) / (dxMm * 5.2);
      const sinc = Math.abs(envArg) < 1e-4 ? 1 : Math.sin(envArg) / envArg;
      const intensity = Math.pow(Math.cos(phase), 2) * (0.25 + 0.75 * sinc * sinc);
      const [cr, cg, cb] = wavelengthToRgb(lamNm);
      rr += cr * intensity;
      gg += cg * intensity;
      bb += cb * intensity;
    }

    const scale = config.lightPreset === 'white' ? 0.52 : 1.0;
    const r = Math.min(255, Math.round(rr * scale));
    const g = Math.min(255, Math.round(gg * scale));
    const b = Math.min(255, Math.round(bb * scale));

    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(px, h * 0.14, 2, h * 0.72);
  }

  // Subtle mm scale along bottom edge of screen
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
