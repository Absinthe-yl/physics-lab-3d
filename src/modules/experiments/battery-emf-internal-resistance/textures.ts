import * as THREE from 'three';

/**
 * 1:1 aspect-ratio nameplate texture for the lab deck front edge.
 * World plate: 5.4 x 0.54 (10:1) -> canvas 2000 x 200.
 */
export function createEmfNameplateTexture(maxAnisotropy: number): THREE.CanvasTexture {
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
  ctx.font = '600 66px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('测定电源电动势和内阻实验台', 1000, 104);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-resolution 1:1 analog meter dial texture (canvas 1024 x 768 matching 1.24 x 0.93 face -> 4:3).
 */
export function createAnalogMeterDialTexture(
  symbol: 'A' | 'V',
  maxVal: number,
  accentColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1024, 768);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 740);

  const cx = 512;
  const cy = 620;
  const r = 430;
  const startAngle = Math.PI * 1.18;
  const endAngle = Math.PI * 1.82;

  // Arc scale
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, r, startAngle, endAngle);
  ctx.stroke();

  // Ticks
  const majorCount = symbol === 'V' ? 3 : 6;
  const subPerMajor = 5;
  const totalTicks = majorCount * subPerMajor;

  for (let i = 0; i <= totalTicks; i++) {
    const frac = i / totalTicks;
    const ang = startAngle + (endAngle - startAngle) * frac;
    const isMajor = i % subPerMajor === 0;
    const inner = isMajor ? r - 40 : r - 22;

    ctx.strokeStyle = isMajor ? '#0f172a' : '#64748b';
    ctx.lineWidth = isMajor ? 6 : 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
    ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    ctx.stroke();

    if (isMajor) {
      const val = (maxVal * frac).toFixed(symbol === 'A' ? 1 : 0);
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 46px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(val, cx + Math.cos(ang) * (r - 82), cy + Math.sin(ang) * (r - 82));
    }
  }

  // Big meter symbol
  ctx.fillStyle = accentColor;
  ctx.font = '700 112px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, cx, 420);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 34px "Segoe UI", sans-serif';
  ctx.fillText(symbol === 'V' ? '0 - 3 V' : '0 - 0.6 A / 3 A', cx, 505);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
