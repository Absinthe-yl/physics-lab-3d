import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 2K 1:1 square radial distance dial texture for the circular laboratory orbital table.
 * Mapped onto CircleGeometry(dialRadius, 96) whose UV bounding box is strictly 1:1.
 */
export function createOrbitalDialTexture(
  dialRadiusAU: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const maxPxR = size * 0.5;
  const pxPerAU = maxPxR / dialRadiusAU;

  // Satin pearl observatory dial base
  const bgGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, maxPxR);
  bgGrad.addColorStop(0, '#ffffff');
  bgGrad.addColorStop(0.52, '#f5f7fb');
  bgGrad.addColorStop(0.88, '#e8edf5');
  bgGrad.addColorStop(1, '#dce3ef');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle polar spokes every 30 deg
  for (let deg = 0; deg < 360; deg += 30) {
    const rad = (deg * Math.PI) / 180;
    const isCardinal = deg % 90 === 0;
    ctx.strokeStyle = isCardinal ? 'rgba(51, 65, 85, 0.22)' : 'rgba(100, 116, 139, 0.12)';
    ctx.lineWidth = isCardinal ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * pxPerAU * 0.35, cy + Math.sin(rad) * pxPerAU * 0.35);
    ctx.lineTo(cx + Math.cos(rad) * (maxPxR - 46), cy + Math.sin(rad) * (maxPxR - 46));
    ctx.stroke();
  }

  // Concentric radial AU rings (every 0.5 AU)
  const maxStep = Math.floor(dialRadiusAU * 2);
  for (let step = 1; step <= maxStep; step++) {
    const au = step * 0.5;
    const rPx = au * pxPerAU;
    if (rPx > maxPxR - 44) continue;
    const isInteger = step % 2 === 0;

    ctx.strokeStyle = isInteger ? 'rgba(30, 41, 59, 0.24)' : 'rgba(100, 116, 139, 0.13)';
    ctx.lineWidth = isInteger ? 3 : 2;
    ctx.setLineDash(isInteger ? [] : [10, 10]);
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp AU distance numbers along +X and +Z (front) axes, well spaced
    if (isInteger && au <= 5) {
      ctx.font = `700 34px ${FONT_STACK}`;
      ctx.fillStyle = '#334155';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Label along +X axis (offset slightly downward so spoke doesn't strike text)
      const label = `${au} AU`;
      ctx.fillStyle = 'rgba(245, 247, 251, 0.86)';
      ctx.fillRect(cx + rPx - 46, cy + 12, 92, 36);
      ctx.fillStyle = '#334155';
      ctx.fillText(label, cx + rPx, cy + 30);

      // Symmetric label along -X axis
      ctx.fillStyle = 'rgba(245, 247, 251, 0.86)';
      ctx.fillRect(cx - rPx - 46, cy + 12, 92, 36);
      ctx.fillStyle = '#334155';
      ctx.fillText(label, cx - rPx, cy + 30);
    }
  }

  // Outer perimeter degree graduation ring (every 5 deg, major every 30 deg)
  const outerR = maxPxR - 14;
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 15 === 0;
    const tickLen = isMajor ? 28 : isMid ? 18 : 11;
    ctx.strokeStyle = isMajor ? '#1e293b' : 'rgba(71, 85, 105, 0.5)';
    ctx.lineWidth = isMajor ? 4 : 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * (outerR - tickLen), cy + Math.sin(rad) * (outerR - tickLen));
    ctx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
    ctx.stroke();

    if (isMajor) {
      const textR = outerR - 56;
      const tx = cx + Math.cos(rad) * textR;
      const ty = cy + Math.sin(rad) * textR;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(rad + Math.PI / 2);
      ctx.font = `700 28px ${FONT_STACK}`;
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, 0, 0);
      ctx.restore();
    }
  }

  // Subtle brass center reticle ring around O
  ctx.strokeStyle = 'rgba(180, 122, 24, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, pxPerAU * 0.24, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Dedicated 1:1 aspect ratio engraved dark anodized nameplate texture.
 * Strictly displays ONLY the model title: "双星运动演示仪".
 */
export function createOrreryNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1200;
  const height = Math.round((width * worldH) / worldW);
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
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('双星运动演示仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Procedural 2:1 equirectangular luminous star photosphere texture.
 */
export function createStarSurfaceTexture(
  palette: 'warm' | 'cool',
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (palette === 'warm') {
    grad.addColorStop(0, '#fb923c');
    grad.addColorStop(0.28, '#f59e0b');
    grad.addColorStop(0.5, '#fde047');
    grad.addColorStop(0.72, '#ea580c');
    grad.addColorStop(1, '#be123c');
  } else {
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(0.25, '#60a5fa');
    grad.addColorStop(0.5, '#f0f9ff');
    grad.addColorStop(0.75, '#3b82f6');
    grad.addColorStop(1, '#1d4ed8');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle plasma granulation & luminous convection spots (deterministic)
  let seed = palette === 'warm' ? 4219 : 8831;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 140; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const r = 10 + rand() * 44;
    const bright = rand() > 0.45;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    if (palette === 'warm') {
      g.addColorStop(0, bright ? 'rgba(255, 251, 235, 0.42)' : 'rgba(159, 18, 57, 0.28)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    } else {
      g.addColorStop(0, bright ? 'rgba(255, 255, 255, 0.5)' : 'rgba(30, 64, 175, 0.25)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Soft radial corona halo sprite texture (1:1).
 */
export function createStarHaloTexture(colorInner: string, colorOuter: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 8, c, c, c);
  grad.addColorStop(0, colorInner);
  grad.addColorStop(0.4, colorOuter);
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
