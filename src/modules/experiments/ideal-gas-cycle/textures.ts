import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

export function createGasCycleNameplateTexture(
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
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('理想气体循环实验仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K circular pressure gauge dial (0 - 4.0 atm, strict 1:1 square ratio).
 */
export function createPressureGaugeTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.46;

  const grad = ctx.createRadialGradient(cx, cy - R * 0.15, R * 0.1, cx, cy, R);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 10;
  ctx.stroke();

  const startDeg = -120;
  const endDeg = 120;
  const maxAtm = 4.0;

  for (let i = 0; i <= 40; i++) {
    const val = i / 10;
    const deg = startDeg + (val / maxAtm) * (endDeg - startDeg);
    const rad = ((deg - 90) * Math.PI) / 180;
    const isMajor = i % 10 === 0;
    const isMid = i % 5 === 0 && !isMajor;

    const rOuter = R * 0.86;
    const rInner = isMajor ? R * 0.68 : isMid ? R * 0.74 : R * 0.79;

    ctx.strokeStyle = val >= 3.0 ? '#be123c' : isMajor ? '#0f172a' : '#475569';
    ctx.lineWidth = isMajor ? 10 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
    ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
    ctx.stroke();

    if (isMajor) {
      const rText = R * 0.53;
      ctx.fillStyle = val >= 3.0 ? '#be123c' : '#0f172a';
      ctx.font = `700 ${Math.round(size * 0.062)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(val.toFixed(0), cx + Math.cos(rad) * rText, cy + Math.sin(rad) * rText);
    }
  }

  ctx.fillStyle = '#334155';
  ctx.font = `700 ${Math.round(size * 0.062)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('压强表', cx, cy + R * 0.34);

  ctx.fillStyle = '#64748b';
  ctx.font = `600 ${Math.round(size * 0.052)}px ${FONT_STACK}`;
  ctx.fillText('p / atm', cx, cy + R * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
