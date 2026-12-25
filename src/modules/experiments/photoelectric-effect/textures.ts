import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dedicated 1:1 aspect ratio dark anodized aluminum nameplate.
 * Strictly displays ONLY the instrument title (no parameters or formulas).
 */
export function createPhotoelectricNameplateTexture(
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
  ctx.font = `700 ${Math.round(height * 0.45)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('光电效应实验仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-DPI 2K analog microammeter dial (0 to 60 uA) with strict 1:1 world aspect ratio.
 */
export function createMicroammeterDialTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = Math.max(256, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Warm ivory instrument dial face
  ctx.fillStyle = '#fafaf9';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  const cx = width * 0.5;
  const cy = height * 0.88;
  const radius = Math.min(width * 0.41, height * 0.72);
  const startAngle = -Math.PI * 0.82;
  const endAngle = -Math.PI * 0.18;

  // Main scale arc
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startAngle, endAngle);
  ctx.stroke();

  // Ticks: 0..60 uA, major every 10, minor every 2
  const maxVal = 60;
  for (let val = 0; val <= maxVal; val += 2) {
    const frac = val / maxVal;
    const angle = startAngle + frac * (endAngle - startAngle);
    const isMajor = val % 10 === 0;
    const isMid = val % 5 === 0;

    const rOuter = radius;
    const rInner = radius - (isMajor ? 38 : isMid ? 26 : 16);

    ctx.strokeStyle = isMajor ? '#0f172a' : '#64748b';
    ctx.lineWidth = isMajor ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.stroke();

    if (isMajor) {
      const rText = radius - 78;
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 44px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `${val}`,
        cx + Math.cos(angle) * rText,
        cy + Math.sin(angle) * rText
      );
    }
  }

  // Unit symbol
  ctx.fillStyle = '#0284c7';
  ctx.font = `700 62px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('μA', cx, height * 0.62);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-DPI 2K center-zero analog voltmeter dial (-4 V to +4 V) with strict 1:1 aspect ratio.
 */
export function createVoltmeterDialTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = Math.max(256, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fafaf9';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  const cx = width * 0.5;
  const cy = height * 0.88;
  const radius = Math.min(width * 0.41, height * 0.72);
  const startAngle = -Math.PI * 0.82;
  const endAngle = -Math.PI * 0.18;

  // Negative zone subtle rose arc, positive zone subtle emerald arc
  const midAngle = (startAngle + endAngle) * 0.5;
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#e11d48';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startAngle, midAngle);
  ctx.stroke();

  ctx.strokeStyle = '#059669';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, midAngle, endAngle);
  ctx.stroke();

  // Ticks: -4..+4 V in 0.25 V steps
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const val = -4 + i * 0.25;
    const frac = i / steps;
    const angle = startAngle + frac * (endAngle - startAngle);
    const isMajor = Math.abs(val % 2) < 1e-4;
    const isUnit = Math.abs(val % 1) < 1e-4;

    const rOuter = radius;
    const rInner = radius - (isMajor ? 38 : isUnit ? 26 : 14);

    ctx.strokeStyle = isMajor ? '#0f172a' : '#64748b';
    ctx.lineWidth = isMajor ? 5 : isUnit ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.stroke();

    if (isMajor) {
      const rText = radius - 80;
      ctx.fillStyle = val < 0 ? '#be123c' : val > 0 ? '#047857' : '#0f172a';
      ctx.font = `700 42px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = val > 0 ? `+${val}` : `${val}`;
      ctx.fillText(
        label,
        cx + Math.cos(angle) * rText,
        cy + Math.sin(angle) * rText
      );
    }
  }

  // Unit symbol
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 62px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('V', cx, height * 0.62);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Linear calibrated scale strip for the 3D rheostat track (-4 V to +4 V),
 * computed with strict 1:1 world aspect ratio.
 */
export function createRheostatScaleTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const padX = width * 0.08;
  const usableW = width - padX * 2;
  const steps = 16; // -4 to +4 every 0.5 V

  for (let i = 0; i <= steps; i++) {
    const val = -4 + i * 0.5;
    const x = padX + (i / steps) * usableW;
    const isMajor = Math.abs(val % 2) < 1e-4;
    const isUnit = Math.abs(val % 1) < 1e-4;

    const tickH = isMajor ? height * 0.34 : isUnit ? height * 0.24 : height * 0.15;
    ctx.strokeStyle = val === 0 ? '#0f172a' : val < 0 ? '#be123c' : '#047857';
    ctx.lineWidth = isMajor ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, 6 + tickH);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = val === 0 ? '#0f172a' : val < 0 ? '#be123c' : '#047857';
      ctx.font = `700 ${Math.round(height * 0.42)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const txt = val > 0 ? `+${val}V` : val === 0 ? '0V' : `${val}V`;
      ctx.fillText(txt, x, height - 10);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Fine coiled wire texture for the 3D sliding rheostat ceramic drum (2πr : H aspect ratio).
 */
export function createRheostatCoilTexture(
  radiusWorld: number,
  lengthWorld: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const circumference = 2 * Math.PI * radiusWorld;
  const width = 512;
  const height = Math.max(256, Math.round((width * lengthWorld) / circumference));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, width, height);

  const wireCount = 72;
  const stepY = height / wireCount;
  for (let i = 0; i < wireCount; i++) {
    const y = i * stepY;
    const g = ctx.createLinearGradient(0, y, 0, y + stepY);
    g.addColorStop(0, '#334155');
    g.addColorStop(0.38, '#cbd5e1');
    g.addColorStop(0.62, '#94a3b8');
    g.addColorStop(1, '#1e293b');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, width, stepY * 0.92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
