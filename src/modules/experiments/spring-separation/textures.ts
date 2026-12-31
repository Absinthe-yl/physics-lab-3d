import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Engraved dark-anodized base nameplate texture with strict 1:1 world aspect ratio.
 * Displays ONLY the model title ("弹簧振子与物块分离临界") with zero parameters or formulas.
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1408;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#242d3c');
  grad.addColorStop(1, '#151b26');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('弹簧振子与物块分离临界', width / 2, height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K precision vertical displacement ruler texture (-68 cm to +42 cm, 0 = natural length)
 * with strict 1:1 pixel-to-world aspect ratio.
 */
export function createVerticalRulerTexture(
  worldW: number,
  worldH: number,
  minCm: number,
  maxCm: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 4096;
  const width = Math.max(180, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#e2e8f0');
  grad.addColorStop(0.2, '#f8fafc');
  grad.addColorStop(0.84, '#f1f5f9');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const spanCm = maxCm - minCm;
  const cmToY = (cm: number) => height * (1 - (cm - minCm) / spanCm);

  // Header unit near top
  ctx.fillStyle = '#475569';
  ctx.font = `700 ${Math.round(width * 0.20)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('y / cm', width * 0.44, 72);

  // Draw ticks on the right edge facing the spring axis
  const startCm = Math.ceil(minCm / 2) * 2;
  const endCm = Math.floor(maxCm / 2) * 2;

  for (let cm = startCm; cm <= endCm; cm += 2) {
    const y = cmToY(cm);
    if (y < 116 || y > height - 40) continue;

    const isZero = cm === 0;
    const isMajor = cm % 10 === 0;
    const isMid = cm % 5 === 0 && !isMajor;

    const tickLen = isZero
      ? width * 0.44
      : isMajor
        ? width * 0.34
        : isMid
          ? width * 0.22
          : width * 0.13;

    ctx.strokeStyle = isZero
      ? '#059669'
      : isMajor
        ? '#0f172a'
        : 'rgba(15, 23, 42, 0.48)';
    ctx.lineWidth = isZero ? 8 : isMajor ? 5.5 : 2.6;
    ctx.beginPath();
    ctx.moveTo(width - 4, y);
    ctx.lineTo(width - 4 - tickLen, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = isZero ? '#047857' : '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.24)}px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const label = cm > 0 ? `+${cm}` : String(cm);
      ctx.fillText(label, width - 14 - tickLen, y + 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 front engraved block plate texture (e.g. "A  1.2 kg" or "B  1.0 kg").
 */
export function createBlockFaceTexture(
  title: string,
  subtitle: string,
  bgTop: string,
  bgBottom: string,
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 512;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, width * 0.14, height * 0.52);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = `600 ${Math.round(height * 0.30)}px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(subtitle, width * 0.88, height * 0.53);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
