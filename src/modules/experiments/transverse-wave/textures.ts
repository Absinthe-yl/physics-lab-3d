import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dark anodized base nameplate with strict 1:1 world aspect ratio.
 * Displays ONLY the apparatus title ("横波演示仪").
 */
export function createWaveNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1200;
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
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('横波演示仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K precision horizontal graduated x-axis ruler (0 m to 8 m) with STRICT 1:1 aspect ratio.
 */
export function createHorizontalWaveRulerTexture(
  worldW: number,
  worldH: number,
  maxMeters: number,
  spanWorldW: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.55, '#eef2f6');
  grad.addColorStop(1, '#d8e0ea');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const pxPerWorld = width / worldW;
  const marginPx = ((worldW - spanWorldW) / 2) * pxPerWorld;
  const pxPerMeter = (spanWorldW / maxMeters) * pxPerWorld;

  const totalTenths = Math.round(maxMeters * 10);
  for (let i = 0; i <= totalTenths; i++) {
    const m = i / 10;
    const x = marginPx + m * pxPerMeter;
    const isMajor = i % 10 === 0;
    const isHalf = i % 5 === 0 && !isMajor;

    const tickLen = isMajor ? height * 0.38 : isHalf ? height * 0.26 : height * 0.16;
    ctx.strokeStyle = isMajor ? '#0f172a' : 'rgba(15, 23, 42, 0.5)';
    ctx.lineWidth = isMajor ? 5 : isHalf ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, 4 + tickLen);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.34)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(Math.round(m)), x, height - 14);
    }
  }

  ctx.fillStyle = '#475569';
  ctx.font = `700 ${Math.round(height * 0.28)}px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText('x / m', width - 24, height - 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
