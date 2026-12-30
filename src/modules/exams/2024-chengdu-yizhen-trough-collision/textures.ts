import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Engraved dark anodized lab nameplate mounted on the base plinth with exact 1:1 aspect ratio.
 * Displays ONLY the full official paper title and question number (no parameters or formulas).
 */
export function createBaseNameplateTexture(
  worldW = 4.6,
  worldH = 0.36,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 3200;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#27303d');
  bg.addColorStop(1, '#1a2029');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  // Corner rivets
  ctx.fillStyle = '#94a3b8';
  for (const [rx, ry] of [
    [40, 40],
    [width - 40, 40],
    [40, height - 40],
    [width - 40, height - 40],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    '成都市2024级高中毕业班第一次诊断性检测 第15题',
    width / 2,
    height / 2 + 2
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Clean brushed satin alabaster front finish for the laboratory base plinth.
 */
export function createPlinthFrontTexture(
  worldW = 5.4,
  worldH = 0.48,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#eeeae1');
  grad.addColorStop(1, '#ddd6c7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, width - 8, height - 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp 1:1 aspect ratio vertical depth scale bar (0 .. 40 g t0^2) mounted beside the A1A2 pillar.
 */
export function createDepthScaleTexture(
  worldW = 0.34,
  worldH = 5.4,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 2800;
  const width = Math.round((height * worldW) / worldH);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  // Depth ticks from 0 (top) to 40 (bottom)
  const padY = 48;
  const spanY = height - padY * 2;
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#475569';
  ctx.font = `600 36px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  for (let v = 0; v <= 40; v += 2) {
    const y = padY + (v / 40) * spanY;
    const isMajor = v % 10 === 0;
    const tickLen = isMajor ? width * 0.34 : width * 0.18;
    ctx.lineWidth = isMajor ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(width - tickLen, y);
    ctx.lineTo(width - 6, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillText(`${v}`, 14, y);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
