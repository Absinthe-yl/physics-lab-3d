import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Engraved dark anodized base nameplate texture with strict 1:1 pixel-to-world aspect ratio.
 * Displays ONLY the model title ("超重与失重") with zero parameters or formulas.
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1280;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#242d3c');
  grad.addColorStop(1, '#171d28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('超重与失重', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K precision vertical shaft height ruler texture (0 m to 20 m) with strict 1:1 aspect ratio.
 * Zero mark sits near the bottom and reads upward.
 */
export function createShaftRulerTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 4096;
  const width = Math.max(128, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#e2e8f0');
  grad.addColorStop(0.22, '#f8fafc');
  grad.addColorStop(0.84, '#f1f5f9');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const marginTop = 180;
  const marginBottom = 180;
  const usableH = height - marginTop - marginBottom;
  const maxMeters = 20;

  // Unit header at top
  ctx.fillStyle = '#475569';
  ctx.font = `700 ${Math.round(width * 0.22)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('h / m', width * 0.48, 86);

  // Ticks on the right edge facing the elevator shaft
  const totalSteps = maxMeters * 5; // every 0.2 m
  for (let i = 0; i <= totalSteps; i++) {
    const frac = i / totalSteps;
    const y = height - marginBottom - frac * usableH;
    const isMajor = i % 10 === 0; // every 2 m
    const isMid = i % 5 === 0 && !isMajor; // every 1 m

    const tickLen = isMajor ? width * 0.36 : isMid ? width * 0.24 : width * 0.13;
    ctx.strokeStyle = i === 0 ? '#be123c' : isMajor ? '#0f172a' : 'rgba(15, 23, 42, 0.52)';
    ctx.lineWidth = isMajor ? 6 : isMid ? 4 : 2.2;
    ctx.beginPath();
    ctx.moveTo(width - 4, y);
    ctx.lineTo(width - 4 - tickLen, y);
    ctx.stroke();

    if (isMajor) {
      const meters = i / 5;
      ctx.fillStyle = i === 0 ? '#be123c' : '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.27)}px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(meters), width - 14 - tickLen, y + 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K circular platform scale dial texture (0 to 160 N) with strict 1:1 square aspect ratio.
 * Sweeps clockwise from -135 deg (0 N) to +135 deg (160 N).
 * Crisp, generous spacing so numbers are easily readable from the default front camera.
 */
export function createScaleDialTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.47;

  // Clean ceramic-white dial background
  const bg = ctx.createRadialGradient(cx, cy * 0.88, size * 0.06, cx, cy, outerR);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.84, '#f8fafc');
  bg.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Inner metallic track border
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 14, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle decorative inner ring
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR * 0.56, 0, Math.PI * 2);
  ctx.stroke();

  // 0 to 160 N graduations: -135 deg to +135 deg from top (12 o'clock)
  const startDeg = -135;
  const spanDeg = 270;
  const maxN = 160;

  for (let n = 0; n <= maxN; n += 2) {
    const frac = n / maxN;
    const deg = startDeg + frac * spanDeg;
    const rad = ((deg - 90) * Math.PI) / 180;

    const isMajor = n % 20 === 0;
    const isMid = n % 10 === 0 && !isMajor;
    const tickLen = isMajor ? 52 : isMid ? 34 : 18;
    const rOuter = outerR - 26;
    const rInner = rOuter - tickLen;

    ctx.strokeStyle =
      n === 0
        ? '#be123c'
        : isMajor
          ? '#0f172a'
          : isMid
            ? 'rgba(15, 23, 42, 0.72)'
            : 'rgba(51, 65, 85, 0.42)';
    ctx.lineWidth = isMajor ? 7 : isMid ? 4.2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
    ctx.lineTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
    ctx.stroke();

    if (isMajor) {
      const labelR = rInner - 56;
      const lx = cx + Math.cos(rad) * labelR;
      const ly = cy + Math.sin(rad) * labelR;
      ctx.fillStyle = n === 0 ? '#be123c' : '#0f172a';
      ctx.font = `700 54px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(n), lx, ly);
    }
  }

  // Dial title & unit
  ctx.fillStyle = '#334155';
  ctx.font = `700 44px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('视重 FN', cx, cy - 82);

  ctx.fillStyle = '#64748b';
  ctx.font = `700 48px ${FONT_STACK}`;
  ctx.fillText('N', cx, cy + 165);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K vertical spring dynamometer scale plate (0 to 10 N) with strict 1:1 aspect ratio.
 */
export function createSpringScaleTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 1024;
  const width = Math.max(128, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const padTop = 108;
  const padBottom = 88;
  const span = height - padTop - padBottom;
  const maxN = 10;

  ctx.fillStyle = '#334155';
  ctx.font = `700 ${Math.round(width * 0.2)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', width / 2, 52);

  for (let i = 0; i <= maxN * 5; i++) {
    const val = i / 5;
    const y = padTop + (val / maxN) * span;
    const isMajor = i % 10 === 0; // every 2 N
    const isMid = i % 5 === 0 && !isMajor; // every 1 N
    const tickLen = isMajor ? width * 0.34 : isMid ? width * 0.24 : width * 0.14;

    ctx.strokeStyle = isMajor ? '#0f172a' : 'rgba(15, 23, 42, 0.5)';
    ctx.lineWidth = isMajor ? 5 : isMid ? 3.2 : 2;
    ctx.beginPath();
    ctx.moveTo(6, y);
    ctx.lineTo(6 + tickLen, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.22)}px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(val), 14 + tickLen, y + 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 front engraved label for a machined weight block (e.g. "1 kg" or "2 kg").
 */
export function createWeightLabelTexture(
  label: string,
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 512;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#334155');
  grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.28)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.56)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
