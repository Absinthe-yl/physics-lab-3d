import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';
const MONO_STACK =
  '"SF Mono", ui-monospace, "Cascadia Mono", "Consolas", monospace';

/**
 * Anodized aluminum base nameplate with strict 1:1 pixel-to-world aspect ratio.
 * Displays ONLY the module title (no parameters or formulas).
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1280;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#222b38');
  grad.addColorStop(1, '#161d26');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('回旋加速器与质谱仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-resolution 2K ruler strip for Cyclotron D-box radius R (0 to 26 cm).
 * Strictly matches worldW / worldH aspect ratio.
 */
export function createCyclotronRulerTexture(
  worldW: number,
  worldH: number,
  maxCm = 26,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1600;
  const height = Math.max(120, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Brushed metallic ruler body
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const padL = width * 0.04;
  const padR = width * 0.04;
  const span = width - padL - padR;

  ctx.strokeStyle = '#1e293b';
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  for (let cm = 0; cm <= maxCm; cm++) {
    const x = padL + (cm / maxCm) * span;
    const isMajor = cm % 5 === 0 || cm === maxCm;
    const tickH = isMajor ? height * 0.36 : height * 0.2;
    ctx.lineWidth = isMajor ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, 4 + tickH);
    ctx.stroke();

    if (isMajor && cm <= 25) {
      ctx.font = `700 ${Math.round(height * 0.3)}px ${MONO_STACK}`;
      ctx.fillText(`${cm}`, x, height - height * 0.14);
    }
  }

  ctx.font = `600 ${Math.round(height * 0.24)}px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#475569';
  ctx.fillText('R (cm)', width - padR * 0.4, height - height * 0.14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-resolution 2K fluorescent detector screen with exact 0 - 25 cm scale
 * for the Mass Spectrometer. Strictly matches worldW / worldH aspect ratio.
 */
export function createFluorescentScreenTexture(
  worldW: number,
  worldH: number,
  maxCm = 25,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(256, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Dark phosphor laboratory screen background
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#09181d');
  bg.addColorStop(0.5, '#0d2229');
  bg.addColorStop(1, '#08151a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal beam centerline
  const midY = height * 0.52;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(0, midY);
  ctx.lineTo(width, midY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Outer phosphor bezel frame
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  // Crisp graduation ticks along top and bottom edge
  for (let half = 0; half <= maxCm * 2; half++) {
    const cm = half / 2;
    const x = (cm / maxCm) * width;
    const isFive = half % 10 === 0;
    const isOne = half % 2 === 0;

    if (isFive) {
      // Subtle vertical grid line
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 10);
      ctx.lineTo(x, height - 10);
      ctx.stroke();
    }

    const tickLen = isFive ? height * 0.18 : isOne ? height * 0.11 : height * 0.06;
    ctx.strokeStyle = isFive ? '#e2e8f0' : isOne ? '#94a3b8' : '#475569';
    ctx.lineWidth = isFive ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(x, height - 8);
    ctx.lineTo(x, height - 8 - tickLen);
    ctx.stroke();

    if (isFive && cm > 0 && cm < maxCm) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `700 ${Math.round(height * 0.145)}px ${MONO_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${cm}`, x, height - tickLen - 16);
    }
  }

  // Top-left title & bottom-right unit
  ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
  ctx.font = `600 ${Math.round(height * 0.115)}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('荧光检测屏  d (cm)', 24, 18);

  ctx.textAlign = 'right';
  ctx.fillText('d = 2mv / (qB₂)', width - 24, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Small 1:1 aspect ratio electrode / polarity badge texture (e.g. 'D₁', 'D₂', '+', '-').
 */
export function createPlaqueTexture(
  label: string,
  accentHex: string,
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

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = Math.max(10, Math.round(height * 0.07));
  ctx.strokeRect(10, 10, width - 20, height - 20);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(Math.min(width, height) * 0.56)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
