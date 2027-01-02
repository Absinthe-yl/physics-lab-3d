import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio dark anodized base nameplate texture.
 * Displays ONLY the apparatus title ("小电珠伏安特性实验台") — zero parameters or formulas.
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1400;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#252e3d');
  grad.addColorStop(1, '#18202c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('小电珠伏安特性实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio high-DPI laboratory analog meter dial texture (0 - 0.6 A / 0 - 5 V).
 */
export function createMeterDialTexture(
  kind: 'ammeter' | 'voltmeter',
  maxVal: number,
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1600;
  const height = Math.max(512, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#f4f6f9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  const accent = kind === 'ammeter' ? '#dc2626' : '#2563eb';
  const unit = kind === 'ammeter' ? 'A' : 'V';

  const cx = width * 0.5;
  const cy = height * 0.86;
  const radius = Math.min(width * 0.42, height * 0.72);

  const startAngle = -Math.PI / 2 - (52 * Math.PI) / 180;
  const endAngle = -Math.PI / 2 + (52 * Math.PI) / 180;
  const sweep = endAngle - startAngle;

  // Anti-parallax mirror band
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.82, startAngle, endAngle);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 22;
  ctx.stroke();

  // Main arc
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startAngle, endAngle);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Clean major divisions: 3 for 0.6 A (0, 0.2, 0.4, 0.6), 5 for 5 V (0, 1, 2, 3, 4, 5)
  const majorCount = kind === 'ammeter' ? 3 : 5;
  const subPerMajor = kind === 'ammeter' ? 10 : 5;
  const totalTicks = majorCount * subPerMajor;

  for (let i = 0; i <= totalTicks; i++) {
    const frac = i / totalTicks;
    const ang = startAngle + frac * sweep;
    const isMajor = i % subPerMajor === 0;
    const isMid = subPerMajor === 10 && i % 5 === 0 && !isMajor;

    const rOuter = radius + (isMajor ? 28 : isMid ? 18 : 11);
    const rInner = radius - 4;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rInner, cy + Math.sin(ang) * rInner);
    ctx.lineTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
    ctx.strokeStyle = isMajor ? '#0f172a' : '#475569';
    ctx.lineWidth = isMajor ? 7 : isMid ? 4.5 : 3;
    ctx.stroke();

    if (isMajor) {
      const val = frac * maxVal;
      const label = maxVal < 1 ? val.toFixed(1) : val.toFixed(0);
      const labelR = radius + 68;
      const lx = cx + Math.cos(ang) * labelR;
      const ly = cy + Math.sin(ang) * labelR;

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.092)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, lx, ly);
    }
  }

  ctx.fillStyle = accent;
  ctx.font = `800 ${Math.round(height * 0.17)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(unit, cx, height * 0.56);

  const rangeStr =
    maxVal < 1 ? `0 - ${maxVal.toFixed(1)} ${unit}` : `0 - ${maxVal.toFixed(0)} ${unit}`;
  ctx.fillStyle = '#64748b';
  ctx.font = `600 ${Math.round(height * 0.068)}px ${FONT_STACK}`;
  ctx.fillText(rangeStr, cx, height * 0.72);

  ctx.font = `700 ${Math.round(height * 0.075)}px ${FONT_STACK}`;
  ctx.fillStyle = '#dc2626';
  ctx.fillText('+', width * 0.11, height * 0.88);
  ctx.fillStyle = '#334155';
  ctx.fillText('−', width * 0.89, height * 0.88);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio DC power supply front panel texture.
 */
export function createBatteryPanelTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#334155');
  grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.font = `700 ${Math.round(height * 0.36)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#94a3b8';
  ctx.fillText('−', width * 0.14, height * 0.5);

  ctx.fillStyle = '#f87171';
  ctx.fillText('+', width * 0.86, height * 0.5);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 ${Math.round(height * 0.28)}px ${FONT_STACK}`;
  ctx.fillText('直流电源', width * 0.5, height * 0.5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio silkscreen component plaque mounted flush on workbench.
 */
export function createSilkscreenLabelTexture(
  symbol: string,
  worldW: number,
  worldH: number,
  accentHex = '#0f172a',
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 640;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  ctx.fillStyle = accentHex;
  ctx.font = `700 ${Math.round(height * 0.52)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Tactile laboratory breadboard deck texture with subtle precision grid.
 */
export function createBreadboardDeckTexture(
  worldW: number,
  worldD: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(512, Math.round((width * worldD) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f5f7fa');
  grad.addColorStop(0.5, '#eef1f6');
  grad.addColorStop(1, '#e6ebf2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const step = 64;
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.11)';
  ctx.lineWidth = 2;
  for (let x = step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.22)';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Soft radial incandescent halo sprite texture for the glowing tungsten light bulb.
 */
export function createBulbGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 4, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 252, 235, 1.0)');
  grad.addColorStop(0.22, 'rgba(255, 232, 165, 0.85)');
  grad.addColorStop(0.5, 'rgba(255, 180, 75, 0.36)');
  grad.addColorStop(0.8, 'rgba(255, 130, 35, 0.08)');
  grad.addColorStop(1.0, 'rgba(255, 110, 20, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
