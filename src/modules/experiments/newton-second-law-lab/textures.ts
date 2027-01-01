import * as THREE from 'three';
import { TapeDotPoint } from './types';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dedicated 1:1 aspect ratio anodized nameplate texture.
 * Per GEMINI.md spec, displays ONLY the apparatus title (no parameters, formulas, or middle dots).
 */
export function createLabNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1600;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('探究加速度与力、质量的关系', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Subtle warm birch-wood grain texture for the long inclined board top and sides.
 */
export function createWoodBoardTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#e3caa5');
  grad.addColorStop(0.5, '#d8ba8f');
  grad.addColorStop(1, '#cca97a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal wood fibers
  for (let i = 0; i < 48; i++) {
    const y = (i / 48) * height;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(138, 90, 43, 0.055)' : 'rgba(255, 248, 235, 0.06)';
    ctx.fillRect(0, y, width, Math.max(2, height / 52));
  }

  // Subtle bevel border
  ctx.strokeStyle = 'rgba(120, 75, 35, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K calibrated front edge ruler on the inclined wooden board (0 cm to 80 cm).
 * Strictly preserves 1:1 pixel-to-world aspect ratio.
 */
export function createBoardFrontRulerTexture(
  worldW: number,
  worldH: number,
  travelStartLocalRatio: number,
  travelSpanRatio: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#dcbe94');
  grad.addColorStop(0.55, '#d0ae80');
  grad.addColorStop(1, '#bf9a68');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Embedded brushed-aluminum ruler strip along the top edge
  const stripH = Math.round(height * 0.62);
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, width, stripH);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fillRect(0, stripH, width, 3);

  const startPx = travelStartLocalRatio * width;
  const spanPx = travelSpanRatio * width;
  const totalCm = 80;
  const pxPerCm = spanPx / totalCm;

  for (let cm = 0; cm <= totalCm; cm += 2) {
    const x = startPx + cm * pxPerCm;
    const isMajor = cm % 10 === 0;
    const tickH = isMajor ? stripH * 0.44 : stripH * 0.24;
    ctx.strokeStyle = isMajor ? '#0f172a' : '#64748b';
    ctx.lineWidth = isMajor ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 2);
    ctx.lineTo(x, 2 + tickH);
    ctx.stroke();

    if (isMajor && cm % 20 === 0) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(stripH * 0.42)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${cm} cm`, x, stripH - 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 front face texture for the 50 Hz electromagnetic ticker timer.
 */
export function createTickerFrontTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 512;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${Math.round(height * 0.32)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('打点计时器', width / 2, height * 0.38);

  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${Math.round(height * 0.24)}px ${FONT_STACK}`;
  ctx.fillText('50 Hz', width / 2, height * 0.72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 front face texture for the blue experimental cart.
 */
export function createCartFrontTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 640;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#3b82f6');
  grad.addColorStop(0.55, '#2563eb');
  grad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, 0, width, 6);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(height * 0.56)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('小车 M', width / 2, height * 0.54);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Dynamic high-resolution paper tape canvas renderer.
 * Draws realistic 50 Hz dot marks and bold numbered counting points (0, 1, 2, 3, 4, 5)
 * with strictly increasing spacing Δx = aT² as the cart pulls the tape rightward.
 */
export class PaperTapeRenderer {
  public canvas: HTMLCanvasElement;
  public texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private width: number;
  private height: number;

  constructor(worldMaxW: number, worldD: number, anisotropy = 16) {
    this.width = 2048;
    this.height = Math.max(96, Math.round((this.width * worldD) / worldMaxW));
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext('2d')!;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = anisotropy;
    this.draw(0, 0, [], 0.5, worldMaxW, 3.6);
  }

  public draw(
    dispM: number,
    accel: number,
    countingDots: TapeDotPoint[],
    visibleWorldW: number,
    maxWorldW: number,
    trackScale: number
  ): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const visiblePx = Math.min(w, Math.max(40, (visibleWorldW / maxWorldW) * w));
    const pxPerWorld = w / maxWorldW;
    const pxPerM = pxPerWorld * trackScale;

    // Clean warm white paper strip
    ctx.fillStyle = '#fdfcf9';
    ctx.fillRect(0, 0, w, h);

    // Subtle paper edge shadows
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.fillRect(0, 0, w, 4);
    ctx.fillRect(0, h - 4, w, 4);

    // Center hairline guide
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    // Update texture UV repeat so mesh scaling preserves strict 1:1 aspect ratio
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.repeat.set(Math.min(1, visibleWorldW / maxWorldW), 1);
    this.texture.offset.set(0, 0);

    if (accel <= 1e-4 || dispM <= 1e-4) {
      this.texture.needsUpdate = true;
      return;
    }

    // Needle is at x = 18 px (left end of visible tape).
    // A dot stamped at time t_i has traveled rightward by (dispM - 0.5 * a * t_i^2).
    const needlePx = 18;
    const maxTime = Math.sqrt((2 * dispM) / accel);
    const totalSubDots = Math.min(140, Math.floor(maxTime / 0.02));

    // 1. Fine 50 Hz dots (every 0.02 s)
    ctx.fillStyle = '#334155';
    for (let i = 0; i <= totalSubDots; i++) {
      const ti = i * 0.02;
      const distFromNeedleM = dispM - 0.5 * accel * ti * ti;
      if (distFromNeedleM < 0) continue;
      const x = needlePx + distFromNeedleM * pxPerM;
      if (x > visiblePx - 14) continue;
      const isCounting = i % 5 === 0 && i / 5 <= 5;
      if (isCounting) continue;
      ctx.beginPath();
      ctx.arc(x, h * 0.5, Math.max(3, h * 0.055), 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Bold counting points 0, 1, 2, 3, 4, 5 (every 0.10 s)
    for (const dot of countingDots) {
      if (!dot.stamped) continue;
      const distFromNeedleM = dispM - dot.posM;
      if (distFromNeedleM < -1e-4) continue;
      const x = needlePx + distFromNeedleM * pxPerM;
      if (x > visiblePx - 12) continue;

      // Vertical counting tick
      ctx.strokeStyle = 'rgba(225, 29, 72, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, h * 0.18);
      ctx.lineTo(x, h * 0.82);
      ctx.stroke();

      // Bold crimson dot
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.arc(x, h * 0.5, Math.max(5.5, h * 0.105), 0, Math.PI * 2);
      ctx.fill();

      // Crisp point number above the dot
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(h * 0.34)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(String(dot.index), x, 6);
    }

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
