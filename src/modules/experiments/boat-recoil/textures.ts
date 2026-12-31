import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio anodized base nameplate texture.
 * Strictly displays ONLY the module title (no parameters or formulas).
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1400;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('人船模型与反冲运动', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K horizontal meter ruler texture mounted along the water tank front rim.
 * Exact 1:1 pixel-to-world aspect ratio, 0 m aligned with system CM at center.
 */
export function createHorizontalRulerTexture(
  worldW: number,
  worldH: number,
  minMeter: number,
  maxMeter: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f7f5ef');
  grad.addColorStop(0.55, '#eeeadf');
  grad.addColorStop(1, '#e2dccd');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const spanM = maxMeter - minMeter;
  const pxPerM = width / spanM;
  const startStep = Math.ceil(minMeter * 10); // every 0.1 m
  const endStep = Math.floor(maxMeter * 10);

  for (let i = startStep; i <= endStep; i++) {
    const xM = i * 0.1;
    const x = (xM - minMeter) * pxPerM;
    if (x < 36 || x > width - 36) continue;

    const isZero = i === 0;
    const isMajor = i % 10 === 0; // every 1.0 m
    const isHalf = i % 5 === 0 && !isMajor; // every 0.5 m

    const tickH = isZero
      ? height * 0.44
      : isMajor
      ? height * 0.38
      : isHalf
      ? height * 0.28
      : height * 0.16;

    ctx.strokeStyle = isZero ? '#059669' : isMajor ? '#0f172a' : '#475569';
    ctx.lineWidth = isZero ? 6 : isMajor ? 5 : isHalf ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, 4 + tickH);
    ctx.stroke();

    if (isMajor || isZero) {
      ctx.fillStyle = isZero ? '#047857' : '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.42)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const label = isZero ? '0 m' : `${xM > 0 ? '+' : ''}${xM.toFixed(0)} m`;
      ctx.fillText(label, x, height - 8);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-resolution vertical altitude ruler for Balloon mode (1:1 aspect ratio).
 */
export function createVerticalRulerTexture(
  worldW: number,
  worldH: number,
  minMeter: number,
  maxMeter: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 2048;
  const width = Math.max(96, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#f7f5ef');
  grad.addColorStop(0.5, '#eeeadf');
  grad.addColorStop(1, '#e2dccd');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const spanM = maxMeter - minMeter;
  const pxPerM = height / spanM;
  const startStep = Math.ceil(minMeter * 10);
  const endStep = Math.floor(maxMeter * 10);

  for (let i = startStep; i <= endStep; i++) {
    const yM = i * 0.1;
    // Canvas y=0 is top (maxMeter), y=height is bottom (minMeter)
    const y = (maxMeter - yM) * pxPerM;
    if (y < 24 || y > height - 24) continue;

    const isZero = i === 0;
    const isMajor = i % 10 === 0;
    const isHalf = i % 5 === 0 && !isMajor;

    const tickW = isZero
      ? width * 0.34
      : isMajor
      ? width * 0.3
      : isHalf
      ? width * 0.22
      : width * 0.13;

    ctx.strokeStyle = isZero ? '#059669' : isMajor ? '#0f172a' : '#475569';
    ctx.lineWidth = isZero ? 6 : isMajor ? 4.5 : isHalf ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(width - 4, y);
    ctx.lineTo(width - 4 - tickW, y);
    ctx.stroke();

    if (isMajor || isZero) {
      ctx.fillStyle = isZero ? '#047857' : '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.24)}px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const label = isZero ? '0 m' : `${yM > 0 ? '+' : ''}${yM.toFixed(0)} m`;
      ctx.fillText(label, 12, y);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Natural teak/oak wooden boat deck texture with plank seams and bow/stern markers.
 * Exact 1:1 pixel-to-world aspect ratio.
 */
export function createBoatDeckTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1536;
  const height = Math.max(192, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#ddb982');
  grad.addColorStop(0.5, '#d1a86c');
  grad.addColorStop(1, '#c39758');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Deck plank seams
  const planks = 7;
  for (let i = 1; i < planks; i++) {
    const y = (i / planks) * height;
    ctx.strokeStyle = 'rgba(92, 54, 18, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Subtle wood grain waves
  for (let i = 0; i < 36; i++) {
    const y = (i / 36) * height;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(110, 65, 22, 0.1)' : 'rgba(255, 245, 225, 0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= width; x += 96) {
      ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * 3);
    }
    ctx.stroke();
  }

  // Walkable start/end lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(width * 0.06, height * 0.14);
  ctx.lineTo(width * 0.06, height * 0.86);
  ctx.moveTo(width * 0.94, height * 0.14);
  ctx.lineTo(width * 0.94, height * 0.86);
  ctx.stroke();

  // Center dashed guide track
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 4;
  ctx.setLineDash([18, 14]);
  ctx.beginPath();
  ctx.moveTo(width * 0.08, height * 0.5);
  ctx.lineTo(width * 0.92, height * 0.5);
  ctx.stroke();
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp 1:1 aspect ratio mass plaque texture for M or m labels on 3D bodies.
 */
export function createMassPlaqueTexture(
  worldW: number,
  worldH: number,
  label: string,
  accentColor: string,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 512;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  ctx.fillStyle = '#0f172a';
  ctx.font = `700 ${Math.round(height * 0.52)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
