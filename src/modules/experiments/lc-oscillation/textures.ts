import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio dark anodized base nameplate texture.
 * Displays ONLY "LC 电磁振荡实验台" — zero parameters or formulas.
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1400;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#252e3d');
  grad.addColorStop(1, '#18202c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LC 电磁振荡实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio laboratory breadboard deck texture with subtle precision grid.
 */
export function createBreadboardDeckTexture(
  worldW: number,
  worldD: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(512, Math.round((width * worldD) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f5f7fa');
  grad.addColorStop(0.5, '#eef1f6');
  grad.addColorStop(1, '#e6ebf2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const step = 64;
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.11)';
  ctx.lineWidth = 2;
  for (let x = step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.22)';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio silkscreen component symbol plate mounted flush on each component base.
 */
export function createSilkscreenLabelTexture(
  symbol: string,
  worldW: number,
  worldH: number,
  accentHex = '#0f172a',
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 640;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  ctx.fillStyle = accentHex;
  ctx.font = `700 ${Math.round(height * 0.54)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp 1:1 charge badge texture ("+" or "−") for parallel capacitor plates.
 */
export function createChargeBadgeTexture(
  sign: '+' | '−',
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
  ctx.fillStyle =
    sign === '+' ? 'rgba(225, 29, 72, 0.94)' : 'rgba(37, 99, 235, 0.94)';
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(size * 0.6)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sign, size / 2, size / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
