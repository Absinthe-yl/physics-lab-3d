import * as THREE from 'three';

/**
 * 1:1 aspect-ratio nameplate texture for the 3D optical pedestal.
 * Displays ONLY the full official exam paper name & question number (zero parameters/formulas).
 * World plate dimensions: width = 6.2, height = 0.62 -> aspect = 10:1 -> canvas 2000 x 200.
 */
export function createHeartPrismNameplateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2000;
  canvas.height = 200;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 2000, 200);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.5, '#eef2f7');
  grad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2000, 200);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 1980, 180);

  ctx.fillStyle = '#0f172a';
  ctx.font = '600 58px "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('2027届高三T8联考（八省12月联考）物理试卷（JM01） 第13题', 1000, 104);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
