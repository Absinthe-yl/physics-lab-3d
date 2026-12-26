import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Creates a crisp 2K (2048x2048, exact 1:1 square) optical protractor dial texture.
 * Mapped onto CircleGeometry rotated -PI/2 around X:
 * - Canvas top (y = 0) -> World -Z (Normal N, semicircular glass side)
 * - Canvas bottom (y = size) -> World +Z (Normal N', air side)
 * - Canvas left (x = 0) -> World -X
 * - Canvas right (x = size) -> World +X
 */
export function createOpticalDialTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 2048;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.492;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Clean brushed laboratory ivory-white optical disc surface
  const bgGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, outerR);
  bgGrad.addColorStop(0, '#fcfdff');
  bgGrad.addColorStop(0.72, '#f4f6fa');
  bgGrad.addColorStop(1, '#e8edf5');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric reference circles (glass boundary & inner rings)
  const glassRatio = 1.85 / 3.2; // R_GLASS / R_DISC
  const glassR = outerR * glassRatio;

  ctx.save();
  // Very light cool tint on semicircular glass footprint (top half: -Z)
  ctx.beginPath();
  ctx.arc(cx, cy, glassR, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
  ctx.fill();

  // Concentric fine guide rings
  [0.25, glassRatio, 0.78, 0.96].forEach((ratio, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * ratio, 0, Math.PI * 2);
    ctx.strokeStyle =
      idx === 1 ? 'rgba(14, 116, 144, 0.34)' : 'rgba(15, 23, 42, 0.1)';
    ctx.lineWidth = idx === 1 ? 3 : 2;
    ctx.stroke();
  });

  // Flat interface axis along X (90° - 90° horizontal line)
  ctx.beginPath();
  ctx.moveTo(cx - outerR * 0.96, cy);
  ctx.lineTo(cx + outerR * 0.96, cy);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Normal line NN' along Z (0° - 0° vertical dashed line)
  ctx.save();
  ctx.setLineDash([18, 14]);
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR * 0.86);
  ctx.lineTo(cx, cy + outerR * 0.86);
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.52)';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.restore();

  // Protractor graduation ticks around full 360° (0° at N/-Z and N'/+Z, 90° at ±X)
  const tickOuter = outerR * 0.955;
  for (let deg = 0; deg < 360; deg++) {
    // Angle measured from top (-Z) clockwise
    const rad = ((deg - 90) * Math.PI) / 180;
    const isMajor = deg % 10 === 0;
    const isMid = deg % 5 === 0 && !isMajor;

    const tickLen = isMajor ? 48 : isMid ? 30 : 16;
    const r0 = tickOuter - tickLen;
    const r1 = tickOuter;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
    ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
    ctx.strokeStyle = isMajor
      ? 'rgba(15, 23, 42, 0.86)'
      : isMid
        ? 'rgba(15, 23, 42, 0.56)'
        : 'rgba(15, 23, 42, 0.28)';
    ctx.lineWidth = isMajor ? 4.2 : isMid ? 2.6 : 1.6;
    ctx.stroke();
  }

  // Symmetric degree numbers (0° at N & N', 10..80 on all 4 quadrants, 90° at ±X)
  const labelR = outerR * 0.835;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let deg = 0; deg < 360; deg += 10) {
    // Convert clock angle (0 at top) to symmetric angle from normal NN'
    let distFromNormal = deg % 180;
    if (distFromNormal > 90) distFromNormal = 180 - distFromNormal;

    const rad = ((deg - 90) * Math.PI) / 180;
    const lx = cx + Math.cos(rad) * labelR;
    const ly = cy + Math.sin(rad) * labelR;

    const isCardinal = distFromNormal === 0 || distFromNormal === 90;
    ctx.fillStyle = isCardinal ? '#0f172a' : '#334155';
    ctx.font = `${isCardinal ? 700 : 600} ${isCardinal ? 42 : 36}px ${FONT_STACK}`;

    const text = distFromNormal === 0 ? '0°' : distFromNormal === 90 ? '90°' : `${distFromNormal}`;
    ctx.fillText(text, lx, ly);
  }

  // Clear N and N' normal markers slightly inside 0°
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 48px ${FONT_STACK}`;
  ctx.fillText('N', cx + 44, cy - outerR * 0.72);
  ctx.fillText("N'", cx + 48, cy + outerR * 0.72);

  // Center origin O marker
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `700 38px ${FONT_STACK}`;
  ctx.fillText('O', cx - 34, cy + 36);

  // Subtle side captions (clean textbook style, no decorative dots)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
  ctx.font = `600 34px ${FONT_STACK}`;
  ctx.fillText('半圆玻璃砖', cx, cy - outerR * 0.36);
  ctx.fillText('空气', cx, cy + outerR * 0.36);

  // Crisp outer perimeter ring
  ctx.beginPath();
  ctx.arc(cx, cy, outerR * 0.975, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/**
 * Dedicated 1:1 aspect ratio engraved nameplate texture.
 * Strictly displays ONLY the apparatus title (no formulas or parameters).
 */
export function createNameplateTexture(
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
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('半圆玻璃砖全反射仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
