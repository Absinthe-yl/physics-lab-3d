import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 4K precision air-track front ruler texture with EXACT 1:1 pixel-to-world aspect ratio.
 */
export function createTrackRulerTexture(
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
  grad.addColorStop(0, '#f5f2eb');
  grad.addColorStop(0.55, '#ece7dd');
  grad.addColorStop(1, '#dfd8ca');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, width - 6, height - 6);

  const spanM = maxMeter - minMeter;
  const pxPerM = width / spanM;
  const startStep = Math.ceil(minMeter * 20);
  const endStep = Math.floor(maxMeter * 20);
  const centerX = width / 2;

  for (let i = startStep; i <= endStep; i++) {
    const xM = i * 0.05;
    const x = (xM - minMeter) * pxPerM;
    if (x < 40 || x > width - 40) continue;

    // Leave center zone clean for the dedicated 3D nameplate plaque
    if (Math.abs(x - centerX) < width * 0.13) continue;

    const isZero = i === 0;
    const isMajor = i % 10 === 0; // every 0.5 m
    const isMid = i % 2 === 0; // every 0.1 m

    const tickH = isMajor ? height * 0.36 : isMid ? height * 0.24 : height * 0.14;
    ctx.strokeStyle = isZero ? '#be123c' : isMajor ? '#0f172a' : '#475569';
    ctx.lineWidth = isMajor ? 5 : isMid ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, 6 + tickH);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = isZero ? '#be123c' : '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.4)}px ${FONT_STACK}`;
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
 * Dedicated 1:1 aspect ratio anodized nameplate texture.
 * Strictly displays ONLY the apparatus title (no parameters or formulas).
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
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('动量能量综合实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Natural birch/maple laboratory wood block grain with 1:1 aspect ratio.
 */
export function createWoodGrainTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#e5c89b');
  grad.addColorStop(0.45, '#d9b57d');
  grad.addColorStop(1, '#c89e64');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal wood fibers
  for (let i = 0; i < 42; i++) {
    const y = (i / 42) * height;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(120, 74, 28, 0.14)' : 'rgba(255, 245, 225, 0.14)';
    ctx.lineWidth = 2 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= width; x += 64) {
      const wave = Math.sin((x / width) * Math.PI * 3 + i * 0.7) * 4;
      ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  // Clean chamfer border
  ctx.strokeStyle = 'rgba(110, 68, 25, 0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, width - 6, height - 6);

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
  ctx.font = `700 ${Math.round(height * 0.56)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
