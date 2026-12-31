import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dark anodized base nameplate with strict 1:1 world aspect ratio.
 * Displays ONLY the apparatus title ("机械波的干涉与多普勒效应").
 */
export function createApparatusNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1600;
  const height = Math.max(80, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#232b38');
  grad.addColorStop(1, '#151b24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('机械波的干涉与多普勒效应', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-resolution 4K precision ruler texture for the pool front edge / Doppler track.
 * Strict 1:1 world aspect ratio matching worldW / worldH.
 */
export function createTrackRulerTexture(
  worldW: number,
  worldH: number,
  minM: number,
  maxM: number,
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
  grad.addColorStop(1, '#dce3ec');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const rangeM = maxM - minM;
  const totalSteps = Math.round(rangeM * 5); // every 0.2 m
  const leftMarginPx = 56;
  const rightMarginPx = 186;
  const usableW = width - leftMarginPx - rightMarginPx;

  for (let i = 0; i <= totalSteps; i++) {
    const valM = minM + i * 0.2;
    const frac = (valM - minM) / rangeM;
    const x = leftMarginPx + frac * usableW;
    const isMajor = Math.abs(valM - Math.round(valM)) < 0.01;
    const isHalf = !isMajor && Math.abs(valM * 2 - Math.round(valM * 2)) < 0.05;

    const tickLen = isMajor ? height * 0.36 : isHalf ? height * 0.24 : height * 0.14;
    ctx.strokeStyle = isMajor ? '#0f172a' : 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = isMajor ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, 4 + tickLen);
    ctx.stroke();

    if (isMajor) {
      const num = Math.round(valM);
      ctx.fillStyle = num === 0 ? '#0284c7' : '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.34)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(num === 0 ? '0' : `${num > 0 ? '+' : ''}${num}`, x, height - 14);
    }
  }

  ctx.fillStyle = '#475569';
  ctx.font = `700 ${Math.round(height * 0.28)}px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText('x / m', width - 20, height - 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Subtle underwater reference grid texture for the pool floor.
 * Strict 1:1 world aspect ratio matching poolW / poolD.
 */
export function createPoolFloorTexture(
  poolW: number,
  poolD: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(256, Math.round((width * poolD) / poolW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    width / 2,
    height / 2,
    width * 0.05,
    width / 2,
    height / 2,
    width * 0.6
  );
  grad.addColorStop(0, '#0f2744');
  grad.addColorStop(1, '#08162b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Meter grid lines
  const pxPerM = width / poolW;
  const cx = width / 2;
  const cy = height / 2;

  ctx.strokeStyle = 'rgba(148, 197, 255, 0.14)';
  ctx.lineWidth = 2;

  for (let m = -4; m <= 4; m++) {
    const x = cx + m * pxPerM;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let m = -2; m <= 2; m++) {
    const y = cy + m * pxPerM;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Center axes slightly brighter
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.30)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, height);
  ctx.moveTo(0, cy);
  ctx.lineTo(width, cy);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
