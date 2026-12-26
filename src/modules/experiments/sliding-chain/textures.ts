import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dedicated 1:1 aspect ratio anodized nameplate texture.
 * Per GEMINI.md spec, displays ONLY the apparatus title (no parameters, formulas, or middle dots).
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
  ctx.fillText('链条滑离斜面', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-DPI 1:1 aspect ratio vertical drop ruler strip mounted alongside the right vertical edge.
 * Origin 0 is at the top vertex, increasing downward in meters.
 */
export function createVerticalRulerTexture(
  worldW: number,
  worldH: number,
  rulerLengthM: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 2048;
  const width = Math.max(128, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Brushed light-aluminum ruler face
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#e9eef4');
  grad.addColorStop(0.5, '#f5f7fa');
  grad.addColorStop(1, '#dde3ec');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.3)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const pxPerM = height / rulerLengthM;
  const totalSteps = Math.floor(rulerLengthM * 20); // every 0.05 m

  for (let i = 0; i <= totalSteps; i++) {
    const mVal = i * 0.05;
    const y = mVal * pxPerM;
    if (y > height - 8) break;

    const isHalfM = i % 10 === 0; // 0.0, 0.5, 1.0, 1.5, 2.0
    const isTenthM = i % 2 === 0; // 0.1 m

    const tickW = isHalfM ? width * 0.34 : isTenthM ? width * 0.22 : width * 0.13;
    ctx.strokeStyle = isHalfM ? '#0f172a' : isTenthM ? '#475569' : '#94a3b8';
    ctx.lineWidth = isHalfM ? 5 : isTenthM ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(0, y + 6);
    ctx.lineTo(tickW, y + 6);
    ctx.stroke();

    if (isHalfM && y < height - 48) {
      ctx.fillStyle = '#0f172a';
      const fontSize = Math.round(Math.min(width * 0.25, 48));
      ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = i === 0 ? 'top' : 'middle';
      const label = i === 0 ? '0' : `${mVal.toFixed(1)} m`;
      ctx.fillText(label, width - 14, i === 0 ? 12 : y + 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Subtle brushed-aluminum metallic grain for the smooth wedge body.
 */
export function createBrushedAluminumTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d8dfe8';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const shade = 212 + Math.round(Math.sin(y * 0.37) * 6 + Math.cos(y * 0.13) * 4);
    ctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 12})`;
    ctx.fillRect(0, y, size, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = anisotropy;
  return tex;
}
