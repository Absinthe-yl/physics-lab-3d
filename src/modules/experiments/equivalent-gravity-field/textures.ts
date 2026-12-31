import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio anodized nameplate texture for the plinth front face.
 * Per GEMINI.md, displays ONLY the module title (no parameters or formulas).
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
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('等效重力场', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio electrode plate polarity badge ('+', '-', or '0').
 */
export function createPlatePolarityTexture(
  polarity: '+' | '-' | '0',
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

  const bg =
    polarity === '+'
      ? '#991b1b'
      : polarity === '-'
        ? '#1e3a8a'
        : '#334155';
  const border =
    polarity === '+'
      ? 'rgba(254, 202, 202, 0.55)'
      : polarity === '-'
        ? 'rgba(191, 219, 254, 0.55)'
        : 'rgba(203, 213, 225, 0.4)';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(height * 0.62)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = polarity === '+' ? '+' : polarity === '-' ? '−' : '0';
  ctx.fillText(label, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp 2K (2048x2048) 1:1 square circular protractor dial behind pivot O.
 * 0 deg at bottom, 90 deg right, 180 deg top, -90 deg left.
 */
export function createProtractorDialTexture(
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.485;

  const bg = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, outerR);
  bg.addColorStop(0, '#fcfdff');
  bg.addColorStop(0.78, '#f3f6fa');
  bg.addColorStop(0.95, '#e6ecf3');
  bg.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 6, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle concentric rings
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.14)';
  ctx.lineWidth = 3;
  [0.28, 0.54, 0.74].forEach((ratio) => {
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * ratio, 0, Math.PI * 2);
    ctx.stroke();
  });

  // True vertical & horizontal dashed reference lines
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.24)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR * 0.8);
  ctx.lineTo(cx, cy + outerR * 0.8);
  ctx.moveTo(cx - outerR * 0.8, cy);
  ctx.lineTo(cx + outerR * 0.8, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Degree ticks every 5 degrees
  const tickOuter = outerR - 20;
  for (let deg = -180; deg < 180; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const ux = Math.sin(rad);
    const uy = Math.cos(rad);

    const isCardinal = deg % 90 === 0;
    const isMajor = deg % 30 === 0;
    const isMedium = deg % 15 === 0;

    const tickLen = isCardinal ? 52 : isMajor ? 40 : isMedium ? 26 : 14;
    ctx.strokeStyle = isCardinal
      ? '#0f172a'
      : isMajor
        ? '#334155'
        : 'rgba(71, 85, 105, 0.5)';
    ctx.lineWidth = isCardinal ? 7 : isMajor ? 5 : isMedium ? 3.5 : 2;

    ctx.beginPath();
    ctx.moveTo(cx + ux * tickOuter, cy + uy * tickOuter);
    ctx.lineTo(cx + ux * (tickOuter - tickLen), cy + uy * (tickOuter - tickLen));
    ctx.stroke();
  }

  // Degree labels every 30 deg
  const labelR = tickOuter - 94;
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
    ctx.fillStyle = isKey ? '#0f172a' : '#334155';
    ctx.font = `${isKey ? 700 : 600} ${isKey ? 54 : 42}px ${FONT_STACK}`;
    const text = deg === 180 ? '180°' : deg === 0 ? '0°' : `${deg}°`;
    ctx.fillText(text, x, y);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
