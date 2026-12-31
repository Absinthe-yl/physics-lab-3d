import * as THREE from 'three';

/**
 * 1:1 aspect-ratio nameplate texture for the 3D apparatus base.
 * Displays ONLY the full official exam paper name & question number.
 * World plate: width = 7.4, height = 0.74 -> 10:1 -> canvas 2000 x 200.
 */
export function createFrameBounceNameplateTexture(maxAnisotropy: number): THREE.CanvasTexture {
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
  ctx.fillText('2026届高三T8联考（八省12月联考）物理试卷（JM01） 第15题', 1000, 104);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1:1 aspect-ratio magnetic field '×' backdrop for MNPQ (4.3 m x 2.9 m -> 4.3/2.9 ≈ 1.4828).
 * Canvas: 1720 x 1160 (exact 4.3 : 2.9 ratio!).
 */
export function createMagneticFieldBackdropTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1720;
  canvas.height = 1160;
  const ctx = canvas.getContext('2d')!;

  // Soft translucent cyan-blue field tint
  ctx.fillStyle = 'rgba(59, 130, 246, 0.08)';
  ctx.fillRect(0, 0, 1720, 1160);

  // Dashed outer boundary
  ctx.strokeStyle = 'rgba(37, 99, 235, 0.55)';
  ctx.lineWidth = 6;
  ctx.setLineDash([22, 16]);
  ctx.strokeRect(6, 6, 1708, 1148);
  ctx.setLineDash([]);

  // Clean uniform grid of '×' symbols representing B into the plane
  const cols = 10;
  const rows = 7;
  const dx = 1720 / cols;
  const dy = 1160 / rows;
  const arm = 18;

  ctx.strokeStyle = 'rgba(37, 99, 235, 0.52)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) * dx;
      const cy = (r + 0.5) * dy;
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
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
