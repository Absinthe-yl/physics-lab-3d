import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio engraved dark anodized base nameplate texture.
 * Shows ONLY the model title (zero parameters or formulas per GEMINI.md).
 */
export function createBaseNameplateTexture(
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

  ctx.fillStyle = '#1e2633';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('斜面受力与临界模型', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K precision centimeter/meter ruler along the front side of the inclined rail.
 * Exact 1:1 worldW / worldH aspect ratio so numbers are never squashed or stretched.
 */
export function createRailRulerTexture(
  worldW: number,
  worldH: number,
  lengthM: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(30, 41, 59, 0.24)';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, width - 6, height - 6);

  const totalCm = Math.round(lengthM * 100); // 500 cm
  const pxPerCm = width / totalCm;

  for (let cm = 0; cm <= totalCm; cm += 5) {
    const x = cm * pxPerCm;
    const isMajor = cm % 50 === 0;
    const isMedium = cm % 10 === 0;
    const tickH = isMajor
      ? height * 0.42
      : isMedium
        ? height * 0.28
        : height * 0.16;

    ctx.strokeStyle = isMajor ? '#0f172a' : isMedium ? '#475569' : '#94a3b8';
    ctx.lineWidth = isMajor ? 5 : isMedium ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, 4 + tickH);
    ctx.stroke();

    if (isMajor && cm > 0 && cm < totalCm) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.42)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${cm} cm`, x, height - 8);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K high-resolution semicircular protractor dial (0° to 90°, focused on 0°–60° working range)
 * drawn on a 1:1 square canvas so circles and degree labels have zero distortion.
 * The hinge origin maps to (cx, cy) = (size * 0.18, size * 0.82) in canvas space,
 * matching a quadrant plane whose bottom-left corner sits near the hinge.
 */
export function createProtractorDialTexture(
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.12;
  const cy = size * 0.88;
  const outerR = size * 0.82;
  const innerR = size * 0.62;

  // Frosted brass-tinted laboratory protractor arc body (-4° to 68°)
  const startRad = (4 * Math.PI) / 180;
  const endRad = -(68 * Math.PI) / 180;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, endRad, startRad, false);
  ctx.arc(cx, cy, innerR, startRad, endRad, true);
  ctx.closePath();

  const arcGrad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
  arcGrad.addColorStop(0, 'rgba(248, 250, 252, 0.94)');
  arcGrad.addColorStop(0.7, 'rgba(241, 245, 249, 0.96)');
  arcGrad.addColorStop(1, 'rgba(226, 232, 240, 0.98)');
  ctx.fillStyle = arcGrad;
  ctx.fill();

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.restore();

  // Subtle horizontal baseline from hinge to 0°
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
  ctx.lineWidth = 5;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + outerR, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Degree ticks from 0° to 65°
  for (let deg = 0; deg <= 65; deg++) {
    const rad = -(deg * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);

    const isTen = deg % 10 === 0;
    const isFive = deg % 5 === 0;
    const tickLen = isTen ? 78 : isFive ? 50 : 28;

    const r1 = outerR - 8;
    const r2 = r1 - tickLen;

    ctx.strokeStyle = isTen ? '#0f172a' : isFive ? '#334155' : '#64748b';
    ctx.lineWidth = isTen ? 7 : isFive ? 4.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + cosA * r1, cy + sinA * r1);
    ctx.lineTo(cx + cosA * r2, cy + sinA * r2);
    ctx.stroke();

    if (isTen && deg <= 60) {
      const labelR = outerR - 134;
      const lx = cx + cosA * labelR;
      const ly = cy + sinA * labelR;

      ctx.save();
      ctx.translate(lx, ly);
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 66px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, 0, 0);
      ctx.restore();
    }
  }

  // Hinge pivot reticle
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio brushed crimson front face for the machined block showing mass.
 */
export function createBlockFaceTexture(
  worldW: number,
  worldH: number,
  massKg: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = Math.max(256, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#e11d48');
  grad.addColorStop(0.55, '#be123c');
  grad.addColorStop(1, '#881337');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 20;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(32, 32, width - 64, height * 0.16);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(height * 0.42)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${massKg.toFixed(1)} kg`, width / 2, height * 0.54);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
