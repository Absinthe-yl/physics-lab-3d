import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dark anodized base nameplate with strict 1:1 world aspect ratio.
 * Displays ONLY the apparatus title ("平行板电容器实验台").
 */
export function createCapacitorNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1400;
  const height = Math.max(64, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#232b38');
  grad.addColorStop(1, '#181e28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('平行板电容器实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K crisp circular electrometer dial texture (0 - 250 V, strict 1:1 square aspect ratio).
 */
export function createElectrometerDialTexture(
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.46;

  // Radial porcelain dial face
  const grad = ctx.createRadialGradient(cx, cy - R * 0.15, R * 0.1, cx, cy, R);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Arc scale from -120° to +120° (0 V to 250 V)
  const startDeg = -120;
  const endDeg = 120;
  const maxV = 250;

  for (let v = 0; v <= maxV; v += 10) {
    const frac = v / maxV;
    const deg = startDeg + frac * (endDeg - startDeg);
    const rad = ((deg - 90) * Math.PI) / 180;
    const isMajor = v % 50 === 0;

    const rOuter = R * 0.86;
    const rInner = isMajor ? R * 0.69 : R * 0.77;

    ctx.strokeStyle = v >= 200 ? '#be123c' : isMajor ? '#0f172a' : '#475569';
    ctx.lineWidth = isMajor ? 10 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
    ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
    ctx.stroke();

    if (isMajor) {
      const rText = R * 0.54;
      ctx.fillStyle = v >= 200 ? '#be123c' : '#0f172a';
      ctx.font = `700 ${Math.round(size * 0.056)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        String(v),
        cx + Math.cos(rad) * rText,
        cy + Math.sin(rad) * rText
      );
    }
  }

  // Dial title & unit
  ctx.fillStyle = '#334155';
  ctx.font = `700 ${Math.round(size * 0.062)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('静电计', cx, cy + R * 0.34);

  ctx.fillStyle = '#64748b';
  ctx.font = `600 ${Math.round(size * 0.052)}px ${FONT_STACK}`;
  ctx.fillText('U / V', cx, cy + R * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * DC power supply front label (strict 1:1 aspect ratio).
 */
export function createPowerBoxTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 900;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 ${Math.round(height * 0.16)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('直流稳压电源', width / 2, height * 0.32);

  ctx.fillStyle = '#38bdf8';
  ctx.font = `700 ${Math.round(height * 0.28)}px ${FONT_STACK}`;
  ctx.fillText('100 V', width / 2, height * 0.66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
