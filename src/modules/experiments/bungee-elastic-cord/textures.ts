import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Engraved dark anodized base nameplate texture with strict 1:1 pixel-to-world aspect ratio.
 * Displays ONLY the apparatus title ("弹性绳下落动力学实验台") with zero formulas or parameters.
 */
export function createBungeeNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1400;
  const height = Math.round((width * worldH) / worldW);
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
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('弹性绳下落动力学实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K calibrated vertical depth ruler texture (0.0 m to maxDepthM) with STRICT 1:1 aspect ratio.
 * 0.0 m aligns at topMarginWorld below top edge (matching clamp O), reading downward.
 */
export function createDepthRulerTexture(
  worldW: number,
  worldH: number,
  maxDepthM: number,
  worldScale: number,
  topMarginWorld: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 4096;
  const width = Math.max(128, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Brushed satin ivory-aluminum scale face
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#e5e7eb');
  grad.addColorStop(0.22, '#f8fafc');
  grad.addColorStop(0.84, '#f1f5f9');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const pxPerWorld = height / worldH;
  const zeroY = topMarginWorld * pxPerWorld;
  const pxPerM = worldScale * pxPerWorld;

  // Ticks on the RIGHT edge facing the vertical drop axis
  const stepDm = 0.05; // 5 cm minor ticks
  const totalSteps = Math.round(maxDepthM / stepDm);
  const majorEvery = maxDepthM > 4.5 ? 20 : 10; // 1.0 m if extended, 0.5 m for standard 0-3.5 m

  for (let i = 0; i <= totalSteps; i++) {
    const depthM = i * stepDm;
    const y = zeroY + depthM * pxPerM;
    if (y < 14 || y > height - 14) continue;

    const isMajor = i % majorEvery === 0;
    const isMid = !isMajor && i % (majorEvery / 2) === 0;

    const tickLen = isMajor ? width * 0.34 : isMid ? width * 0.23 : width * 0.13;
    ctx.strokeStyle =
      i === 0 ? '#be123c' : isMajor ? '#0f172a' : 'rgba(15, 23, 42, 0.52)';
    ctx.lineWidth = isMajor ? 6 : isMid ? 4 : 2.2;
    ctx.beginPath();
    ctx.moveTo(width - 4, y);
    ctx.lineTo(width - 4 - tickLen, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = i === 0 ? '#be123c' : '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.235)}px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(depthM.toFixed(1), width - 14 - tickLen, y + 1);
    }
  }

  // Unit header near top-left
  ctx.fillStyle = '#475569';
  ctx.font = `700 ${Math.round(width * 0.185)}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('x / m', 14, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
