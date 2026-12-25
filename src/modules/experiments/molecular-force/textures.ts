import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 4K precision calibrated distance ruler in units of r0 with EXACT 1:1 pixel-to-world aspect ratio.
 * worldW x worldH matches the front ruler faceplate mesh dimensions.
 * Molecule A sits at world x = xOriginWorld; r = 0 aligns with xOriginWorld.
 */
export function createTrackRulerTexture(
  worldW: number,
  worldH: number,
  xOriginWorld: number,
  rWorldScale: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Brushed warm-ivory anodized laboratory scale surface
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f7f5ef');
  grad.addColorStop(0.55, '#efece4');
  grad.addColorStop(1, '#e3dfd3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle top & bottom machined bevel hairlines
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.28)';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, width - 6, height - 6);

  const pxPerWorld = width / worldW;
  const rToPx = (r: number) => {
    const worldX = xOriginWorld + r * rWorldScale;
    return (worldX + worldW / 2) * pxPerWorld;
  };

  // Subtle shaded zones on ruler strip: repulsive (< r0) and attractive (> r0)
  const xZero = rToPx(0);
  const xEq = rToPx(1.0);
  const xEnd = rToPx(2.5);

  ctx.fillStyle = 'rgba(225, 29, 72, 0.06)';
  ctx.fillRect(xZero, 5, xEq - xZero, height * 0.2);

  ctx.fillStyle = 'rgba(37, 99, 235, 0.05)';
  ctx.fillRect(xEq, 5, xEnd - xEq, height * 0.2);

  // Highlighted equilibrium reference band at r = 1.0 r0
  ctx.fillStyle = 'rgba(5, 150, 105, 0.16)';
  ctx.fillRect(xEq - 14, 5, 28, height - 10);

  // Calibrated ticks from 0 to 2.50 r0 in 0.05 r0 increments
  const labeledSteps = new Set([0, 16, 20, 24, 30, 40, 50]); // 0, 0.8, 1.0, 1.2, 1.5, 2.0, 2.5
  const labelFontPx = Math.round(height * 0.38);

  for (let i = 0; i <= 50; i++) {
    const r = i * 0.05;
    const x = rToPx(r);
    const isEq = i === 20;
    const isZero = i === 0;
    const isMajor = labeledSteps.has(i);
    const isTenth = i % 2 === 0;

    const tickH = isEq
      ? height * 0.44
      : isMajor
        ? height * 0.36
        : isTenth
          ? height * 0.25
          : height * 0.15;

    ctx.strokeStyle = isEq
      ? '#059669'
      : isZero
        ? '#0f172a'
        : isMajor
          ? '#1e293b'
          : '#64748b';
    ctx.lineWidth = isEq ? 7 : isMajor ? 5 : isTenth ? 3.5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, 6 + tickH);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = isEq ? '#047857' : '#0f172a';
      ctx.font = `${isEq ? 800 : 700} ${labelFontPx}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const label = isZero ? '0' : `${r.toFixed(1)} r₀`;
      ctx.fillText(label, x, height - 12);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Dedicated 1:1 aspect ratio engraved dark anodized nameplate plaque texture.
 * Strictly displays ONLY the module title (no formulas or parameters).
 */
export function createMolecularNameplateTexture(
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
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('分子力与分子势能', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
