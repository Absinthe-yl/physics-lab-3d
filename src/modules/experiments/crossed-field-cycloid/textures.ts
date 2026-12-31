import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Apparatus plinth nameplate texture (strict 1:1 world aspect ratio).
 * Contains ONLY the model name, zero parameters or formulas.
 */
export function createCycloidNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1600;
  const height = Math.max(64, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#232b38');
  grad.addColorStop(1, '#171d27');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('正交电磁场与配速法', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Uniform magnetic field backplane texture with evenly spaced "×" markers (into the page).
 * Canvas pixel aspect ratio strictly matches the plane's worldW / worldH.
 */
export function createMagneticFieldBackplaneTexture(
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

  // Soft translucent tint
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, 'rgba(239, 246, 255, 0.42)');
  bg.addColorStop(0.5, 'rgba(219, 234, 254, 0.34)');
  bg.addColorStop(1, 'rgba(239, 246, 255, 0.42)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle dashed border
  ctx.strokeStyle = 'rgba(37, 99, 235, 0.38)';
  ctx.lineWidth = 6;
  ctx.setLineDash([22, 16]);
  ctx.strokeRect(10, 10, width - 20, height - 20);
  ctx.setLineDash([]);

  // Crisp grid of "×" symbols representing B into the page (-z)
  const cols = 10;
  const rows = 5;
  const stepX = width / cols;
  const stepY = height / rows;
  const arm = Math.min(stepX, stepY) * 0.145;

  ctx.strokeStyle = 'rgba(30, 64, 175, 0.36)';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) * stepX;
      const cy = (r + 0.5) * stepY;
      ctx.beginPath();
      ctx.moveTo(cx - arm, cy - arm);
      ctx.lineTo(cx + arm, cy + arm);
      ctx.moveTo(cx + arm, cy - arm);
      ctx.lineTo(cx - arm, cy + arm);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Polarity strip texture for the front face of top (+) and bottom (-) metal plates.
 * Strict 1:1 world aspect ratio so "+" and "-" symbols are never stretched.
 */
export function createPlatePolarityTexture(
  polarity: '+' | '-',
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(48, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const isPos = polarity === '+';
  ctx.fillStyle = isPos ? '#dc2626' : '#2563eb';
  ctx.fillRect(0, 0, width, height);

  // Subtle metallic highlight line
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, 0, width, Math.max(4, Math.round(height * 0.16)));

  const count = 9;
  const stepX = width / count;
  const symHalf = Math.min(height * 0.28, stepX * 0.12);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(4, Math.round(height * 0.11));
  ctx.lineCap = 'round';

  for (let i = 0; i < count; i++) {
    const cx = (i + 0.5) * stepX;
    const cy = height / 2;
    ctx.beginPath();
    ctx.moveTo(cx - symHalf, cy);
    ctx.lineTo(cx + symHalf, cy);
    if (isPos) {
      ctx.moveTo(cx, cy - symHalf);
      ctx.lineTo(cx, cy + symHalf);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
