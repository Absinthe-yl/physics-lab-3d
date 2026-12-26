import * as THREE from 'three';
import {
  PHYS_X_MAX,
  PHYS_X_MIN,
  PHYS_Y_MAX,
  PHYS_Y_MIN,
  PLATE_D,
  PLATE_W,
  SQRT3,
} from './types';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * High-DPI coordinate stage plate texture with exact 1:1 world aspect ratio.
 * World plate: PLATE_W = 10.4, PLATE_D = 9.2 => canvas 3120 x 2760 (0.00% distortion).
 */
export function createCoordinatePlateTexture(
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 3120;
  const height = Math.round((width * PLATE_D) / PLATE_W); // 2760 exact
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const toU = (px: number) => ((px - PHYS_X_MIN) / PLATE_W) * width;
  const toV = (py: number) => ((PHYS_Y_MAX - py) / PLATE_D) * height;

  // Base precision ivory-slate drafting surface
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, '#f8fafc');
  baseGrad.addColorStop(0.55, '#f1f5f9');
  baseGrad.addColorStop(1, '#e8eef5');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // Soft sky-blue tinted magnetic field region (x > 0)
  const xZeroU = toU(0);
  const magGrad = ctx.createLinearGradient(xZeroU, 0, width, 0);
  magGrad.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
  magGrad.addColorStop(1, 'rgba(14, 165, 233, 0.08)');
  ctx.fillStyle = magGrad;
  ctx.fillRect(xZeroU, 0, width - xZeroU, height);

  // Subtle coordinate grid every 1 y₀
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.14)';
  for (let gx = Math.ceil(PHYS_X_MIN); gx <= Math.floor(PHYS_X_MAX); gx++) {
    const u = toU(gx);
    ctx.beginPath();
    ctx.moveTo(u, 0);
    ctx.lineTo(u, height);
    ctx.stroke();
  }
  for (let gy = Math.ceil(PHYS_Y_MIN); gy <= Math.floor(PHYS_Y_MAX); gy++) {
    const v = toV(gy);
    ctx.beginPath();
    ctx.moveTo(0, v);
    ctx.lineTo(width, v);
    ctx.stroke();
  }

  // Crisp ⊗ magnetic field grid markers in x > 0
  ctx.strokeStyle = 'rgba(2, 132, 199, 0.36)';
  ctx.lineWidth = 3.2;
  const crossR = 16;
  for (let mx = 0.65; mx <= PHYS_X_MAX - 0.35; mx += 0.9) {
    for (let my = PHYS_Y_MIN + 0.65; my <= PHYS_Y_MAX - 0.55; my += 1.0) {
      const cx = toU(mx);
      const cy = toV(my);
      ctx.beginPath();
      ctx.arc(cx, cy, crossR, 0, Math.PI * 2);
      ctx.stroke();
      const d = crossR * 0.64;
      ctx.beginPath();
      ctx.moveTo(cx - d, cy - d);
      ctx.lineTo(cx + d, cy + d);
      ctx.moveTo(cx + d, cy - d);
      ctx.lineTo(cx - d, cy + d);
      ctx.stroke();
    }
  }

  // Highlighted y-axis boundary (magnetic field edge x = 0)
  ctx.strokeStyle = 'rgba(2, 132, 199, 0.42)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(xZeroU, 40);
  ctx.lineTo(xZeroU, height - 40);
  ctx.stroke();

  // Main x and y coordinate axes
  const yZeroV = toV(0);
  ctx.strokeStyle = '#1e293b';
  ctx.fillStyle = '#1e293b';
  ctx.lineWidth = 5.5;

  // x-axis
  ctx.beginPath();
  ctx.moveTo(64, yZeroV);
  ctx.lineTo(width - 52, yZeroV);
  ctx.stroke();
  // x-axis arrowhead
  ctx.beginPath();
  ctx.moveTo(width - 36, yZeroV);
  ctx.lineTo(width - 74, yZeroV - 18);
  ctx.lineTo(width - 74, yZeroV + 18);
  ctx.closePath();
  ctx.fill();

  // y-axis
  ctx.beginPath();
  ctx.moveTo(xZeroU, height - 54);
  ctx.lineTo(xZeroU, 52);
  ctx.stroke();
  // y-axis arrowhead
  ctx.beginPath();
  ctx.moveTo(xZeroU, 36);
  ctx.lineTo(xZeroU - 18, 74);
  ctx.lineTo(xZeroU + 18, 74);
  ctx.closePath();
  ctx.fill();

  // Axis labels x, y, O
  ctx.font = `italic 700 66px ${FONT_STACK}`;
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('x', width - 56, yZeroV + 24);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('y', xZeroU + 28, 44);
  ctx.font = `600 54px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('O', xZeroU - 18, yZeroV + 18);

  // Clean tick marks & labels (in units of y₀)
  ctx.font = `500 40px ${FONT_STACK}`;
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;

  const xTicks = [-6, -4, -2, 2];
  for (const tx of xTicks) {
    const u = toU(tx);
    ctx.beginPath();
    ctx.moveTo(u, yZeroV - 12);
    ctx.lineTo(u, yZeroV + 12);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`${tx}y₀`, u, yZeroV + 22);
  }

  const yTicks = [-3, -1, 1, 2, 3];
  for (const ty of yTicks) {
    const v = toV(ty);
    ctx.beginPath();
    ctx.moveTo(xZeroU - 12, v);
    ctx.lineTo(xZeroU + 12, v);
    ctx.stroke();
    if (ty !== -1 && ty !== 1) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${ty}y₀`, xZeroU + 22, v);
    }
  }

  // Precision engraved landmark callouts on plate: M(0, -y₀), N(0, y₀), O₁(-√3 y₀, 0)
  ctx.font = `600 46px ${FONT_STACK}`;
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('M(0, -y₀)', xZeroU + 26, toV(-1));
  ctx.fillText('N(0, y₀)', xZeroU + 26, toV(1));

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#4338ca';
  ctx.fillText('O₁(-√3 y₀, 0)', toU(-SQRT3), yZeroV + 38);

  // Subtle region label in top-right of magnetic field
  ctx.font = `600 44px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(3, 105, 161, 0.72)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('x > 0  匀强磁场 B', width - 48, 48);

  // Outer precision border
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Anodized dark-slate base nameplate with exact 1:1 world aspect ratio.
 * World dimensions: 6.2 x 0.38 => canvas 3720 x 228 (0.00% distortion).
 * Strictly displays ONLY the official exam paper name and question number.
 */
export function createBaseNameplateTexture(
  worldW = 6.2,
  worldH = 0.38,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 3720;
  const height = Math.round((width * worldH) / worldW); // 228 exact
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#27303d');
  bg.addColorStop(1, '#1a2029');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  // Subtle metallic corner rivets
  ctx.fillStyle = '#94a3b8';
  for (const [rx, ry] of [
    [40, 40],
    [width - 40, 40],
    [40, height - 40],
    [width - 40, height - 40],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 ${Math.round(height * 0.5)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    '2025年黑龙江、吉林、辽宁、内蒙古高考真题 第15题',
    width / 2,
    height / 2 + 2
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
