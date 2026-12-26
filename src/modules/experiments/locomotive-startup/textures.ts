import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio dark anodized aluminum nameplate plaque for the railway testbed base.
 * Displays ONLY the model name (no formulas or parameters).
 */
export function createLocomotiveNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1600;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#27303f');
  grad.addColorStop(0.5, '#1e2531');
  grad.addColorStop(1, '#171d27');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  // Subtle corner rivets
  const rivets = [
    [32, height / 2],
    [width - 32, height / 2],
  ];
  ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
  for (const [rx, ry] of rivets) {
    ctx.beginPath();
    ctx.arc(rx, ry, Math.max(6, height * 0.055), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('机车启动动力学实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-DPI 1:1 aspect ratio side livery texture for the high-speed train main cabin body.
 * Pearl white fuselage, deep crimson dynamic ribbon, and flush tinted passenger windows.
 */
export function createLocomotiveSideTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(256, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Pearl white metallic fuselage gradient
  const bodyGrad = ctx.createLinearGradient(0, 0, 0, height);
  bodyGrad.addColorStop(0, '#f8fafc');
  bodyGrad.addColorStop(0.55, '#f1f5f9');
  bodyGrad.addColorStop(0.82, '#e2e8f0');
  bodyGrad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, width, height);

  // Dark upper window band
  const winTop = height * 0.24;
  const winH = height * 0.30;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, winTop, width, winH);

  // Subtle crimson & champagne accent stripes below window band
  ctx.fillStyle = '#be123c';
  ctx.fillRect(0, winTop + winH + height * 0.04, width, height * 0.075);

  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, winTop + winH + height * 0.13, width, height * 0.025);

  // Individual flush passenger glass panes with diagonal sky sheen
  const windowCount = 6;
  const marginX = width * 0.06;
  const usableW = width - marginX * 2;
  const slotW = usableW / windowCount;
  const paneW = slotW * 0.74;
  const paneH = winH * 0.74;
  const paneY = winTop + (winH - paneH) / 2;

  for (let i = 0; i < windowCount; i++) {
    const px = marginX + i * slotW + (slotW - paneW) / 2;
    const r = Math.min(18, paneH * 0.22);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(px + r, paneY);
    ctx.lineTo(px + paneW - r, paneY);
    ctx.quadraticCurveTo(px + paneW, paneY, px + paneW, paneY + r);
    ctx.lineTo(px + paneW, paneY + paneH - r);
    ctx.quadraticCurveTo(px + paneW, paneY + paneH, px + paneW - r, paneY + paneH);
    ctx.lineTo(px + r, paneY + paneH);
    ctx.quadraticCurveTo(px, paneY + paneH, px, paneY + paneH - r);
    ctx.lineTo(px, paneY + r);
    ctx.quadraticCurveTo(px, paneY, px + r, paneY);
    ctx.closePath();

    const glassGrad = ctx.createLinearGradient(px, paneY, px + paneW, paneY + paneH);
    glassGrad.addColorStop(0, '#0f172a');
    glassGrad.addColorStop(0.45, '#1e3a5f');
    glassGrad.addColorStop(0.55, '#334155');
    glassGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = glassGrad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Soft glass reflection highlight
    ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
    ctx.beginPath();
    ctx.moveTo(px + paneW * 0.14, paneY + 2);
    ctx.lineTo(px + paneW * 0.36, paneY + 2);
    ctx.lineTo(px + paneW * 0.20, paneY + paneH - 2);
    ctx.lineTo(px + paneW * 0.04, paneY + paneH - 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Subtle lower skirt panel seams
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.24)';
  ctx.lineWidth = 3;
  const seamY = height * 0.82;
  ctx.beginPath();
  ctx.moveTo(0, seamY);
  ctx.lineTo(width, seamY);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Brushed steel & machined hubcap texture for train wheels so rotation is immediately readable.
 */
export function createWheelFaceTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Outer machined steel rim
  const rimGrad = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.5);
  rimGrad.addColorStop(0, '#334155');
  rimGrad.addColorStop(0.28, '#475569');
  rimGrad.addColorStop(0.62, '#94a3b8');
  rimGrad.addColorStop(0.84, '#64748b');
  rimGrad.addColorStop(0.92, '#cbd5e1');
  rimGrad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, size, size);

  // 6 machined ventilation/inspection cutouts for unmistakable high-speed spin cues
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const hx = cx + Math.cos(angle) * size * 0.28;
    const hy = cy + Math.sin(angle) * size * 0.28;
    ctx.fillStyle = i === 0 ? '#be123c' : '#1e293b';
    ctx.beginPath();
    ctx.arc(hx, hy, size * 0.052, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Center axle cap
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.11, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
