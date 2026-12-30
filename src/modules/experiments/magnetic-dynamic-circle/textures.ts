import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dark anodized base nameplate with strict 1:1 pixel-to-world aspect ratio.
 * Displays ONLY the apparatus title ("磁场动态圆演示仪").
 */
export function createMagneticNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1400;
  const height = Math.max(64, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#232b38');
  grad.addColorStop(1, '#181e28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('磁场动态圆演示仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-res translucent magnetic field grid texture with crisp "×" (into-screen B) markers
 * and strict 1:1 pixel-to-world aspect ratio.
 */
export function createMagneticFieldBackdropTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 2048;
  const width = Math.max(256, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Clean pale sapphire translucent glass fill
  ctx.fillStyle = 'rgba(219, 234, 254, 0.34)';
  ctx.fillRect(0, 0, width, height);

  // Subtle dashed boundary frame
  ctx.strokeStyle = 'rgba(37, 99, 235, 0.45)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, width - 8, height - 8);

  // Evenly spaced "×" markers (B into the screen)
  const cols = Math.max(3, Math.round(worldW / 0.72));
  const rows = Math.max(4, Math.round(worldH / 0.72));
  const dx = width / cols;
  const dy = height / rows;
  const r = Math.min(dx, dy) * 0.14;

  ctx.strokeStyle = 'rgba(30, 64, 175, 0.36)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';

  for (let ix = 0; ix < cols; ix++) {
    for (let iy = 0; iy < rows; iy++) {
      const cx = (ix + 0.5) * dx;
      const cy = (iy + 0.5) * dy;
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - r);
      ctx.lineTo(cx + r, cy + r);
      ctx.moveTo(cx + r, cy - r);
      ctx.lineTo(cx - r, cy + r);
      ctx.stroke();
    }
  }

  // Subtle B symbol in top-right corner
  ctx.fillStyle = 'rgba(30, 64, 175, 0.72)';
  ctx.font = `700 ${Math.round(Math.min(dx, dy) * 0.42)}px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('B', width - 28, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
