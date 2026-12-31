import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Strict 1:1 aspect ratio anodized nameplate texture.
 * Per GEMINI.md, displays ONLY the apparatus title (no parameters or formulas).
 */
export function createNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1280;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.45)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('转台偏心半球碗实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp 2K (2048x2048) 1:1 square machined turntable dial texture.
 * Concentric radius rings (0.4 m, 0.8 m, 1.2 m, 1.6 m), rim angle ticks,
 * and radial axis line passing through O and O₁.
 */
export function createTurntableTopTexture(
  diskRadiusM: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.49;

  // Brushed satin laboratory aluminum surface
  const bg = ctx.createRadialGradient(cx, cy, size * 0.02, cx, cy, outerR);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(0.55, '#eef2f6');
  bg.addColorStop(0.88, '#e2e8f0');
  bg.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Subtle machined concentric sheen rings
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 2;
  for (let r = outerR * 0.08; r < outerR * 0.96; r += 26) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer perimeter bezel ring
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 8, 0, Math.PI * 2);
  ctx.stroke();

  // Rim degree ticks every 5 degrees (gives clear visual rotation cue)
  const tickOuter = outerR - 16;
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const isCardinal = deg % 90 === 0;
    const isMajor = deg % 30 === 0;
    const len = isCardinal ? 48 : isMajor ? 34 : 18;
    ctx.strokeStyle = isCardinal
      ? '#1e293b'
      : isMajor
        ? '#475569'
        : 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = isCardinal ? 6 : isMajor ? 4 : 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + ux * tickOuter, cy + uy * tickOuter);
    ctx.lineTo(cx + ux * (tickOuter - len), cy + uy * (tickOuter - len));
    ctx.stroke();
  }

  // Metric concentric radius circles (0.4 m, 0.8 m, 1.2 m, 1.6 m)
  const pxPerMeter = (outerR * 0.96) / diskRadiusM;
  const radiiM = [0.4, 0.8, 1.2, 1.6];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const rm of radiiM) {
    const rPx = rm * pxPerMeter;
    if (rPx >= outerR - 60) continue;
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.34)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Clean radius label on -Y side (so bowl on +X doesn't cover it)
    ctx.fillStyle = '#475569';
    ctx.font = `600 32px ${FONT_STACK}`;
    ctx.fillText(`${rm.toFixed(1)} m`, cx, cy - rPx + 24);
  }

  // Radial line along +X (Three.js Cylinder top cap maps +X to +u right)
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - outerR * 0.88, cy);
  ctx.lineTo(cx + outerR * 0.92, cy);
  ctx.stroke();

  // Perpendicular axis hairline
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR * 0.88);
  ctx.lineTo(cx, cy + outerR * 0.88);
  ctx.stroke();

  // Center spindle marker
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp 1:1 square block top face texture displaying 甲 or 乙.
 */
export function createBlockFaceTexture(
  label: '甲' | '乙',
  bgColor: string,
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 18;
  ctx.strokeRect(24, 24, size - 48, size - 48);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 240px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, size / 2, size / 2 + 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
