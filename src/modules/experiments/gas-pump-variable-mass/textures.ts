import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio dark anodized laboratory base nameplate.
 * Strictly displays ONLY the experiment station title (no parameters or formulas).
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

  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('变质量气体打气抽气实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-resolution 2048x2048 (1:1 circular disc) analog Bourdon pressure gauge dial.
 * Range: 0 to 400 kPa, sweeping 270 degrees from 225 deg (bottom-left) clockwise to -45 deg (bottom-right).
 */
export const GAUGE_MIN_KPA = 0;
export const GAUGE_MAX_KPA = 400;
export const GAUGE_START_RAD = (225 * Math.PI) / 180; // 0 kPa at bottom-left
export const GAUGE_SWEEP_RAD = (270 * Math.PI) / 180; // clockwise sweep to 400 kPa

export function pressureKpaToNeedleAngle(pressureKpa: number): number {
  const clamped = Math.max(GAUGE_MIN_KPA, Math.min(GAUGE_MAX_KPA, pressureKpa));
  const frac = (clamped - GAUGE_MIN_KPA) / (GAUGE_MAX_KPA - GAUGE_MIN_KPA);
  // In standard 3D XY plane (Z facing viewer), positive rotation.z is CCW.
  // Needle geometry points along +Y (angle 0 -> +Y = 90 deg).
  // So 0 kPa (225 deg in math coords) is +135 deg from +Y, and 400 kPa (-45 deg) is -135 deg from +Y.
  return (135 * Math.PI) / 180 - frac * GAUGE_SWEEP_RAD;
}

export function createPressureGaugeTexture(
  p0Kpa = 100,
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.485;

  // Warm porcelain off-white face with subtle radial vignette
  const bg = ctx.createRadialGradient(cx, cy - size * 0.08, size * 0.05, cx, cy, outerR);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.84, '#f8f9fb');
  bg.addColorStop(1, '#e7ebf1');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Outer fine bezel shadow ring
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 14, 0, Math.PI * 2);
  ctx.stroke();

  // Helper: convert kPa to Canvas 2D angle (0 = +X, clockwise positive)
  // 0 kPa is at 135 deg (bottom-left), sweeping +270 deg clockwise to 405 deg (bottom-right)
  const kpaToCanvasAngle = (kpa: number) => {
    const frac = (kpa - GAUGE_MIN_KPA) / (GAUGE_MAX_KPA - GAUGE_MIN_KPA);
    return ((135 + frac * 270) * Math.PI) / 180;
  };

  // Colored pressure zone arcs
  const arcR = outerR * 0.84;
  ctx.lineWidth = 28;
  ctx.lineCap = 'butt';

  // Low pressure (vacuum/evacuate zone: 0..p0) - sky blue
  ctx.strokeStyle = 'rgba(14, 165, 233, 0.24)';
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, kpaToCanvasAngle(0), kpaToCanvasAngle(p0Kpa));
  ctx.stroke();

  // Normal inflated zone (p0..300) - emerald
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.22)';
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, kpaToCanvasAngle(p0Kpa), kpaToCanvasAngle(300));
  ctx.stroke();

  // High pressure zone (300..400) - rose
  ctx.strokeStyle = 'rgba(225, 29, 72, 0.24)';
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, kpaToCanvasAngle(300), kpaToCanvasAngle(400));
  ctx.stroke();

  // Tick marks: every 10 kPa (minor), 50 kPa (major)
  for (let kpa = 0; kpa <= 400; kpa += 10) {
    const ang = kpaToCanvasAngle(kpa);
    const isMajor = kpa % 50 === 0;
    const isP0 = Math.abs(kpa - p0Kpa) < 0.5;
    const rOuter = outerR * 0.885;
    const rInner = isMajor ? outerR * 0.74 : outerR * 0.815;

    ctx.strokeStyle = isP0
      ? '#059669'
      : kpa >= 300 && isMajor
        ? '#be123c'
        : isMajor
          ? '#0f172a'
          : '#64748b';
    ctx.lineWidth = isP0 ? 14 : isMajor ? 10 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
    ctx.lineTo(cx + Math.cos(ang) * rInner, cy + Math.sin(ang) * rInner);
    ctx.stroke();

    if (isMajor) {
      const rText = outerR * 0.595;
      const tx = cx + Math.cos(ang) * rText;
      const ty = cy + Math.sin(ang) * rText;
      ctx.fillStyle = isP0 ? '#047857' : kpa >= 350 ? '#be123c' : '#0f172a';
      ctx.font = `700 96px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${kpa}`, tx, ty);
    }
  }

  // Reference p₀ marker slightly inside the p0 tick
  const p0Ang = kpaToCanvasAngle(p0Kpa);
  ctx.fillStyle = '#059669';
  ctx.font = `700 56px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('p₀', cx + Math.cos(p0Ang) * outerR * 0.43, cy + Math.sin(p0Ang) * outerR * 0.43);

  // Unit & gauge title cleanly placed below center pivot
  ctx.fillStyle = '#334155';
  ctx.font = `700 84px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('kPa', cx, cy + outerR * 0.34);

  ctx.fillStyle = '#64748b';
  ctx.font = `600 56px ${FONT_STACK}`;
  ctx.fillText('气压表', cx, cy + outerR * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio vertical volume scale attached alongside the pump cylinder.
 */
export function createPumpScaleTexture(
  worldW: number,
  worldH: number,
  pumpVolumeL: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 1800;
  const width = Math.max(120, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#eef1f6');
  grad.addColorStop(0.5, '#f8fafc');
  grad.addColorStop(1, '#e6eaf1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(51, 65, 85, 0.28)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const padY = Math.round(height * 0.06);
  const usableH = height - padY * 2;
  const fracToY = (f: number) => height - padY - f * usableH;

  const fontPx = Math.max(24, Math.round(width * 0.21));
  const divisions = 20;
  for (let i = 0; i <= divisions; i++) {
    const f = i / divisions;
    const y = fracToY(f);
    const isMajor = i % 5 === 0;
    const tickLen = isMajor ? width * 0.34 : width * 0.18;

    ctx.strokeStyle = isMajor ? '#0f172a' : '#64748b';
    ctx.lineWidth = isMajor ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(4, y);
    ctx.lineTo(4 + tickLen, y);
    ctx.stroke();

    if (isMajor) {
      const val = f * pumpVolumeL;
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${fontPx}px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(val === 0 ? '0' : val.toFixed(2).replace(/0$/, ''), tickLen + 14, y);
    }
  }

  ctx.fillStyle = '#475569';
  ctx.font = `700 ${Math.round(fontPx * 0.92)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('ΔV L', width * 0.56, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
