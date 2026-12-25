import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 4K precision calibrated floor guide rail front texture with EXACT 1:1 pixel-to-world aspect ratio.
 * Base body front face is worldW x worldH (~8.95 x 0.34 => ~26.3:1).
 */
export function createBaseRailTexture(
  worldW: number,
  worldH: number,
  scaleSpanM: number,
  worldScale: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f4f1ea');
  grad.addColorStop(0.55, '#ebe6dc');
  grad.addColorStop(1, '#dfd8ca');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, width - 8, height - 8);

  const centerX = width / 2;
  const pxPerWorldUnit = width / worldW;
  const pxPerM = pxPerWorldUnit * worldScale;
  const halfSteps = Math.floor((scaleSpanM / 2) * 20); // every 0.05 m

  for (let i = -halfSteps; i <= halfSteps; i++) {
    const xM = i * 0.05;
    const x = centerX + xM * pxPerM;
    const isZero = i === 0;
    const isMajor = i % 4 === 0; // every 0.2 m (total span d step = 0.4 m)
    const isTenth = i % 2 === 0;

    // Leave center zone clean for the dedicated 3D nameplate plaque
    if (Math.abs(x - centerX) < width * 0.1) continue;

    const tickH = isMajor ? height * 0.34 : isTenth ? height * 0.24 : height * 0.16;
    ctx.strokeStyle = isZero ? '#be123c' : isMajor ? '#0f172a' : '#475569';
    ctx.lineWidth = isMajor ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, 6 + tickH);
    ctx.stroke();

    const dM = Math.abs(xM) * 2;
    if (isMajor && dM >= 0.79 && dM <= 2.45) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.42)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${dM.toFixed(1)} m`, x, height - 14);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Dedicated 1:1 aspect ratio engraved dark anodized nameplate texture (for plaque worldW x worldH).
 */
export function createRackNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1200;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f2631';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('晾衣杆模型', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-DPI vertical height graduation texture wrapped on cylindrical poles with exact 2πr : H aspect ratio.
 * Three.js CylinderGeometry maps u = 0.5 directly facing +Z (front camera).
 */
export function createPoleScaleTexture(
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

  // Brushed satin stainless steel finish
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#94a3b8');
  grad.addColorStop(0.25, '#cbd5e1');
  grad.addColorStop(0.5, '#f1f5f9');
  grad.addColorStop(0.75, '#cbd5e1');
  grad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Crisp graduation ticks centered at u = 0.5 (facing +Z) with true 1:1 numbers
  const centerX = width * 0.5;
  const pxPerM = height / poleHeightM;
  const steps = Math.floor(poleHeightM * 20); // every 5 cm

  for (let i = 1; i <= steps; i++) {
    const hM = i * 0.05;
    const y = height - hM * pxPerM;
    const isHalf = i % 10 === 0;
    const isTenth = i % 2 === 0;

    const tickW = isHalf ? width * 0.24 : isTenth ? width * 0.16 : width * 0.09;
    ctx.strokeStyle = isHalf ? '#0f172a' : 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = isHalf ? 6 : isTenth ? 4 : 2.5;
    ctx.beginPath();
    ctx.moveTo(centerX - tickW / 2, y);
    ctx.lineTo(centerX + tickW / 2, y);
    ctx.stroke();

    if (isHalf && hM <= poleHeightM - 0.1) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 44px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${hM.toFixed(1)}`, centerX + tickW / 2 + 8, y);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Tactile woven linen/cotton coat texture with subtle vertical pleats.
 */
export function createGarmentTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#a31635');
  grad.addColorStop(0.32, '#c81e45');
  grad.addColorStop(0.5, '#d82b52');
  grad.addColorStop(0.68, '#c81e45');
  grad.addColorStop(1, '#9d1433');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical fabric weave & soft drape folds
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, 0, 3, size);
  }
  for (let i = 0; i < 64; i++) {
    const y = (i / 64) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.025)';
    ctx.fillRect(0, y, size, 2);
  }

  // Subtle center placket seam
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(size / 2 - 4, 0, 8, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
