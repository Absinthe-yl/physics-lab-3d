import * as THREE from 'three';

export const NAMEPLATE_WORLD_WIDTH = 4.0;
export const NAMEPLATE_WORLD_HEIGHT = 0.4;
export const NAMEPLATE_TITLE = '2027届高三T8联考（八省12月联考）物理试卷（JM01）';
export const NAMEPLATE_QUESTION = '第14题';

/**
 * High-DPI 1:1 nameplate texture. The 10:1 canvas matches the 10:1 plaque
 * (4.0 × 0.40 world units), displaying only the full official paper name
 * and question number. Two lines keep the text large and comfortably legible.
 */
export function createTroughLaunchNameplateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2600;
  canvas.height = 260;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 2600, 260);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.5, '#eef2f7');
  grad.addColorStop(1, '#e4eaf2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2600, 260);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.13)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 2580, 240);

  // Paper name: shrink-to-fit guarantees no clipping on any font fallback.
  const titleMaxWidth = 2380;
  let titleFontSize = 82;
  ctx.font = `600 ${titleFontSize}px "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif`;
  while (ctx.measureText(NAMEPLATE_TITLE).width > titleMaxWidth && titleFontSize > 48) {
    titleFontSize -= 2;
    ctx.font = `600 ${titleFontSize}px "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif`;
  }
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(NAMEPLATE_TITLE, 1300, 92);

  ctx.font = '600 58px "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText(NAMEPLATE_QUESTION, 1300, 190);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
