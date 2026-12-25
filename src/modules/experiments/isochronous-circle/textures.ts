import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Engraved dark anodized nameplate texture with EXACT 1:1 world aspect ratio.
 * Displays ONLY the model title '等时圆模型' (no parameters or formulas).
 */
export function createNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1280;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#232b38');
  grad.addColorStop(0.5, '#1b222d');
  grad.addColorStop(1, '#141a23');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = Math.max(4, Math.round(height * 0.024));
  const inset = Math.round(height * 0.075);
  ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('等时圆模型', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K precision horizontal ruler front face for the lab base with EXACT 1:1 world aspect ratio.
 */
export function createBaseScaleTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f4f2ec');
  grad.addColorStop(0.55, '#eae6dd');
  grad.addColorStop(1, '#ddd7ca');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, width - 6, height - 6);

  // Subtle decorative precision ticks along left & right flanks (clear of center nameplate)
  const centerX = width / 2;
  const totalTicks = 80;
  const stepX = (width * 0.88) / totalTicks;
  const startX = width * 0.06;

  for (let i = 0; i <= totalTicks; i++) {
    const x = startX + i * stepX;
    if (Math.abs(x - centerX) < width * 0.16) continue;
    const isMajor = i % 10 === 0;
    const isMid = i % 5 === 0;
    const tickH = isMajor ? height * 0.4 : isMid ? height * 0.28 : height * 0.16;
    ctx.strokeStyle = isMajor ? 'rgba(15, 23, 42, 0.65)' : 'rgba(71, 85, 105, 0.42)';
    ctx.lineWidth = isMajor ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, 6 + tickH);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-DPI vertical height graduation texture for the cylindrical stand pole in same-base mode.
 * Exact 2*pi*r : H aspect ratio; u = 0.5 faces +Z (front camera).
 */
export function createColumnScaleTexture(
  poleHeightM: number,
  poleRadiusWorld: number,
  poleHeightWorld: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const circumference = 2 * Math.PI * poleRadiusWorld;
  const height = 4096;
  const width = Math.max(256, Math.round((height * circumference) / poleHeightWorld));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#94a3b8');
  grad.addColorStop(0.25, '#cbd5e1');
  grad.addColorStop(0.5, '#f1f5f9');
  grad.addColorStop(0.75, '#cbd5e1');
  grad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const centerX = width * 0.5;
  const pxPerM = height / poleHeightM;
  const steps = Math.floor(poleHeightM * 10); // every 0.1 m

  for (let i = 1; i <= steps; i++) {
    const hM = i * 0.1;
    const y = height - hM * pxPerM;
    const isHalf = i % 5 === 0;

    const tickW = isHalf ? width * 0.24 : width * 0.12;
    ctx.strokeStyle = isHalf ? '#0f172a' : 'rgba(15, 23, 42, 0.5)';
    ctx.lineWidth = isHalf ? 6 : 3.5;
    ctx.beginPath();
    ctx.moveTo(centerX - tickW / 2, y);
    ctx.lineTo(centerX + tickW / 2, y);
    ctx.stroke();

    if (isHalf && hM <= poleHeightM - 0.15) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.11)}px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${hM.toFixed(1)}`, centerX + tickW / 2 + 6, y);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
