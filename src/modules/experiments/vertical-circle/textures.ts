import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio anodized nameplate texture.
 * Per GEMINI.md, displays ONLY the apparatus title (no parameters or formulas).
 */
export function createNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1200;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('水流星与竖直圆周运动', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp 2K (2048x2048) 1:1 square circular angle dial texture placed behind the pivot.
 * 0 deg at bottom, 90 deg at right, 180 deg at top, -90 deg at left.
 */
export function createAngleDialTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.485;

  // Soft brushed laboratory alabaster dial background
  const bg = ctx.createRadialGradient(cx, cy, size * 0.05, cx, cy, outerR);
  bg.addColorStop(0, '#fbfcfe');
  bg.addColorStop(0.76, '#f2f5f9');
  bg.addColorStop(0.94, '#e6ebf2');
  bg.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Outer bezel ring
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 6, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle concentric reference circles
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.16)';
  ctx.lineWidth = 3;
  [0.25, 0.5, 0.72].forEach((ratio) => {
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * ratio, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Subtle vertical & horizontal axis crosshairs
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.22)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR * 0.8);
  ctx.lineTo(cx, cy + outerR * 0.8);
  ctx.moveTo(cx - outerR * 0.8, cy);
  ctx.lineTo(cx + outerR * 0.8, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Degree ticks around full 360 deg (theta = 0 at bottom -> canvas angle +PI/2)
  const tickOuter = outerR - 22;
  for (let deg = -180; deg < 180; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    // Canvas coordinates: +x right, +y down. Bottom is (0, +1), right is (+1, 0), top is (0, -1).
    const ux = Math.sin(rad);
    const uy = Math.cos(rad);

    const isCardinal = deg % 90 === 0;
    const isMajor = deg % 30 === 0;
    const isMedium = deg % 15 === 0;

    const tickLen = isCardinal ? 54 : isMajor ? 42 : isMedium ? 28 : 16;
    ctx.strokeStyle = isCardinal
      ? '#0f172a'
      : isMajor
        ? '#334155'
        : 'rgba(71, 85, 105, 0.55)';
    ctx.lineWidth = isCardinal ? 7 : isMajor ? 5 : isMedium ? 3.5 : 2.2;

    ctx.beginPath();
    ctx.moveTo(cx + ux * tickOuter, cy + uy * tickOuter);
    ctx.lineTo(cx + ux * (tickOuter - tickLen), cy + uy * (tickOuter - tickLen));
    ctx.stroke();
  }

  // Degree labels every 30 deg (crisp, generous spacing, upright)
  const labelR = tickOuter - 96;
  const labelAngles = [0, 30, 60, 90, 120, 150, 180, -30, -60, -90, -120, -150];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const deg of labelAngles) {
    const rad = (deg * Math.PI) / 180;
    const ux = Math.sin(rad);
    const uy = Math.cos(rad);
    const x = cx + ux * labelR;
    const y = cy + uy * labelR;

    const isKey = deg === 0 || deg === 180 || deg === 90 || deg === -90;
    ctx.fillStyle = deg === 180 ? '#be123c' : deg === 0 ? '#1d4ed8' : '#1e293b';
    ctx.font = `${isKey ? 700 : 600} ${isKey ? 58 : 44}px ${FONT_STACK}`;
    const text = deg === 180 ? '180°' : deg === 0 ? '0°' : `${deg}°`;
    ctx.fillText(text, x, y);
  }

  // Subtle top/bottom position tags inside the inner ring
  ctx.font = `600 40px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(190, 18, 60, 0.72)';
  ctx.fillText('最高点', cx, cy - outerR * 0.62);
  ctx.fillStyle = 'rgba(29, 78, 216, 0.72)';
  ctx.fillText('最低点', cx, cy + outerR * 0.62);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
