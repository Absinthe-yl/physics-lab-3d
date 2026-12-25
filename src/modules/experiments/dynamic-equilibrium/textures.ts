import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dedicated 1:1 aspect-ratio engraved dark anodized nameplate texture.
 * Strictly displays ONLY the instrument title (no formulas or parameters).
 */
export function createBaseNameplateTexture(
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

  ctx.fillStyle = '#1f2631';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.45)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('动态平衡实验仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-DPI 2K circular protractor dial texture (1:1 square aspect ratio for square plane / disc).
 * Crisp angular ticks every 5°, major labels every 30°, zero stretching.
 */
export function createProtractorDialTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height / 2;
  const outerR = Math.min(width, height) * 0.475;
  const innerR = outerR * 0.84;

  // Frosted metallic ring backdrop
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.38)';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Graduations measured from 12 o'clock (+Y = 0°)
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = ((deg - 90) * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 15 === 0;
    const tickLen = isMajor ? (outerR - innerR) * 0.44 : isMid ? (outerR - innerR) * 0.3 : (outerR - innerR) * 0.18;

    const r1 = outerR - 8;
    const r2 = r1 - tickLen;

    ctx.strokeStyle = deg === 0 ? '#be123c' : isMajor ? '#0f172a' : 'rgba(51, 65, 85, 0.55)';
    ctx.lineWidth = isMajor ? 5 : isMid ? 3.5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
    ctx.lineTo(cx + Math.cos(rad) * r2, cy + Math.sin(rad) * r2);
    ctx.stroke();

    if (isMajor) {
      const displayDeg = deg <= 180 ? deg : 360 - deg;
      const labelR = innerR + (outerR - innerR) * 0.26;
      const lx = cx + Math.cos(rad) * labelR;
      const ly = cy + Math.sin(rad) * labelR;

      ctx.save();
      ctx.translate(lx, ly);
      ctx.fillStyle = deg === 0 ? '#be123c' : '#1e293b';
      ctx.font = `700 44px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${displayDeg}°`, 0, 0);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-DPI brushed stainless steel vertical ruler scale on the rear mast (exact 1:1 aspect ratio).
 */
export function createMastScaleTexture(
  worldW: number,
  worldH: number,
  maxHeightM: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 2048;
  const width = Math.max(128, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#e2e8f0');
  grad.addColorStop(0.5, '#f8fafc');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const pxPerM = height / maxHeightM;
  const steps = Math.floor(maxHeightM * 10); // every 0.1 m

  for (let i = 1; i <= steps; i++) {
    const hM = i * 0.1;
    const y = height - hM * pxPerM;
    const isMajor = i % 5 === 0;
    const tickW = isMajor ? width * 0.42 : width * 0.24;

    ctx.strokeStyle = isMajor ? '#0f172a' : 'rgba(51, 65, 85, 0.5)';
    ctx.lineWidth = isMajor ? 4 : 2.5;
    ctx.beginPath();
    ctx.moveTo(width - tickW, y);
    ctx.lineTo(width, y);
    ctx.stroke();

    if (isMajor && hM <= maxHeightM - 0.15) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.22)}px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${hM.toFixed(1)}`, width - tickW - 6, y);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
