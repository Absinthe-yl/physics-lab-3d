import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dedicated 1:1 aspect ratio engraved dark anodized nameplate texture.
 * Nameplate ONLY shows the apparatus name (no formulas or parameters).
 */
export function createApparatusNameplateTexture(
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

  ctx.fillStyle = '#1f2631';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('关联速度与斜面平抛台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Calibrated vertical wall ruler texture with exact 1:1 pixel-to-world aspect ratio.
 * Ticks correspond to physical meters from 0 at bottom corner up to maxHeightM.
 */
export function createVerticalWallScaleTexture(
  worldW: number,
  worldH: number,
  maxHeightM: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 2048;
  const width = Math.max(128, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Brushed matte aluminum finish
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#e2e8f0');
  grad.addColorStop(0.5, '#f1f5f9');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle border
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const pxPerM = height / maxHeightM;
  const totalSteps = Math.floor(maxHeightM * 10); // every 0.1 m

  for (let i = 0; i <= totalSteps; i++) {
    const hM = i * 0.1;
    const y = height - hM * pxPerM;
    const isHalf = i % 5 === 0;
    const tickW = isHalf ? width * 0.34 : width * 0.2;

    ctx.strokeStyle = isHalf ? '#0f172a' : 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = isHalf ? 4.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(width - tickW, y);
    ctx.lineTo(width, y);
    ctx.stroke();

    if (isHalf && hM > 0.05 && hM < maxHeightM - 0.12) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(Math.min(width * 0.24, 34))}px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(hM.toFixed(1), width - tickW - 10, y);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Calibrated horizontal floor rail texture with exact 1:1 pixel-to-world aspect ratio.
 * Ticks run from 0 at left corner to maxSpanM at right end.
 */
export function createHorizontalRailScaleTexture(
  worldW: number,
  worldH: number,
  maxSpanM: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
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

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const pxPerM = width / maxSpanM;
  const totalSteps = Math.floor(maxSpanM * 10); // every 0.1 m

  for (let i = 0; i <= totalSteps; i++) {
    const xM = i * 0.1;
    const x = xM * pxPerM;
    const isHalf = i % 5 === 0;
    const tickH = isHalf ? height * 0.36 : height * 0.22;

    ctx.strokeStyle = isHalf ? '#0f172a' : 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = isHalf ? 4.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, 4 + tickH);
    ctx.stroke();

    if (isHalf && xM > 0.05 && xM < maxSpanM - 0.12) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.36)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${xM.toFixed(1)} m`, x, height - 10);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Calibrated brushed surface texture for the inclined plane top surface (1:1 aspect ratio).
 */
export function createInclineSurfaceTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(256, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.5, '#f1f5f9');
  grad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Center guide groove stripe
  ctx.fillStyle = 'rgba(37, 99, 235, 0.12)';
  ctx.fillRect(0, height * 0.44, width, height * 0.12);

  // Evenly spaced precision distance graduations along slope
  const divisions = 20;
  for (let i = 1; i < divisions; i++) {
    const x = (i / divisions) * width;
    const isMajor = i % 5 === 0;
    ctx.strokeStyle = isMajor ? 'rgba(15, 23, 42, 0.38)' : 'rgba(15, 23, 42, 0.16)';
    ctx.lineWidth = isMajor ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(x, height * 0.08);
    ctx.lineTo(x, height * (isMajor ? 0.34 : 0.22));
    ctx.moveTo(x, height * 0.92);
    ctx.lineTo(x, height * (isMajor ? 0.66 : 0.78));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
