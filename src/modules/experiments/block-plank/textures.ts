import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 4K calibrated horizontal floor track front scale (0 m to 6 m).
 * Strictly preserves 1:1 pixel-to-world aspect ratio (canvas.width / canvas.height === worldW / worldH).
 */
export function createTrackFrontTexture(
  worldW: number,
  worldH: number,
  trackLengthM: number,
  worldScale: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f5f3ee');
  grad.addColorStop(0.55, '#ece8df');
  grad.addColorStop(1, '#dfd9cc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.24)';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, width - 6, height - 6);

  const pxPerWorld = width / worldW;
  const pxPerM = pxPerWorld * worldScale;
  const trackPx = trackLengthM * pxPerM;
  const startX = (width - trackPx) / 2;
  const centerX = width / 2;

  const totalSteps = Math.round(trackLengthM * 10); // every 0.1 m
  for (let i = 0; i <= totalSteps; i++) {
    const xM = i * 0.1;
    const x = startX + xM * pxPerM;
    const isMeter = i % 10 === 0;
    const isHalf = i % 5 === 0;

    // Leave center zone clean for the dedicated 3D nameplate plaque
    const inPlaqueZone = Math.abs(x - centerX) < width * 0.105;

    const tickH = isMeter ? height * 0.34 : isHalf ? height * 0.24 : height * 0.15;
    ctx.strokeStyle = isMeter ? '#0f172a' : '#64748b';
    ctx.lineWidth = isMeter ? 4.5 : isHalf ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, 6 + tickH);
    ctx.stroke();

    if (isMeter && !inPlaqueZone) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.36)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${xM.toFixed(0)} m`, x, height - 12);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Dedicated 1:1 aspect ratio anodized nameplate texture.
 * Per project spec, displays ONLY the apparatus title (no parameters or formulas).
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
  ctx.fillText('板块模型实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp 1:1 aspect ratio front texture for upper block A (crimson machined finish).
 */
export function createBlockFaceTexture(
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

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#d62849');
  grad.addColorStop(0.5, '#be123c');
  grad.addColorStop(1, '#9f1239');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(height * 0.56)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A', width / 2, height / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp 1:1 aspect ratio front face texture for lower plank B with subtle relative-slide ruler ticks.
 */
export function createPlankFrontTexture(
  worldW: number,
  worldH: number,
  plankLengthM: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(64, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#3b82f6');
  grad.addColorStop(0.55, '#2563eb');
  grad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle top bevel highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.fillRect(0, 0, width, 6);

  // Relative slide graduation ticks along the top edge (every 0.1 m)
  const pxPerM = width / plankLengthM;
  const steps = Math.floor(plankLengthM * 10);
  for (let i = 1; i < steps; i++) {
    const x = i * 0.1 * pxPerM;
    const isHalf = i % 5 === 0;
    const tickH = isHalf ? height * 0.34 : height * 0.2;
    ctx.strokeStyle = isHalf ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.34)';
    ctx.lineWidth = isHalf ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, 6 + tickH);
    ctx.stroke();
  }

  // Crisp 'B' emblem on the right-side flat zone
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(height * 0.58)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('B', width * 0.92, height * 0.56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Tactile dark micro-ribbed friction mat texture for plank B's top surface.
 */
export function createFrictionPadTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.14)';
    ctx.fillRect(x, 0, 4, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  tex.anisotropy = anisotropy;
  return tex;
}
