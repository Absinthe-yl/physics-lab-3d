import * as THREE from 'three';

/**
 * 1:1 aspect-ratio nameplate texture (5.6 x 0.56 -> 10:1 -> 2000 x 200).
 */
export function createAirTrackNameplateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2000;
  canvas.height = 200;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 2000, 200);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2000, 200);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 1980, 180);

  ctx.fillStyle = '#0f172a';
  ctx.font = '600 64px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('气垫导轨与光电门验证牛顿第二定律', 1000, 104);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 4K 1:1 cm ruler strip for the 1.20 m air track side face.
 * World strip: 8.4 x 0.28 (30:1) -> canvas 3600 x 120 (exact 30:1!).
 */
export function createTrackRulerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 3600;
  const H = 120;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#334155';
  const pxPerCm = W / 120;
  for (let cm = 0; cm <= 120; cm++) {
    const x = cm * pxPerCm;
    const isMajor = cm % 10 === 0;
    const isMid = cm % 5 === 0;
    const tickH = isMajor ? 48 : isMid ? 34 : 20;

    ctx.lineWidth = isMajor ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, tickH);
    ctx.stroke();

    if (isMajor && cm > 0 && cm < 120) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 34px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${cm}`, x, 56);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
