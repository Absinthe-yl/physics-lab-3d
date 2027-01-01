import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio dark anodized base nameplate texture.
 * Displays ONLY the apparatus title ("观察电容器的充放电") — zero parameters or formulas.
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
  ctx.fillText('观察电容器的充放电', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio bidirectional zero-center current sensor dial texture (-max to +max mA).
 */
export function createBidirectionalAmmeterDialTexture(
  maxMa: number,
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

  const cx = width * 0.5;
  const cy = height * 0.86;
  const radius = Math.min(width * 0.42, height * 0.72);

  const startAngle = -Math.PI / 2 - (52 * Math.PI) / 180;
  const midAngle = -Math.PI / 2;
  const endAngle = -Math.PI / 2 + (52 * Math.PI) / 180;
  const sweep = endAngle - startAngle;

  // Left negative (discharge reverse) subtle rose band
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.84, startAngle, midAngle);
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.22)';
  ctx.lineWidth = 24;
  ctx.stroke();

  // Right positive (charge forward) subtle amber-blue band
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.84, midAngle, endAngle);
  ctx.strokeStyle = 'rgba(37, 99, 235, 0.20)';
  ctx.lineWidth = 24;
  ctx.stroke();

  // Main scale arc
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startAngle, endAngle);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Ticks: 4 major intervals (-max, -max/2, 0, +max/2, +max) -> 24 minor ticks
  const totalTicks = 24;
  const subPerMajor = 6;
  for (let i = 0; i <= totalTicks; i++) {
    const frac = i / totalTicks;
    const ang = startAngle + frac * sweep;
    const isMajor = i % subPerMajor === 0;
    const isMid = i % 3 === 0 && !isMajor;

    const rOuter = radius + (isMajor ? 28 : isMid ? 18 : 11);
    const rInner = radius - 4;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rInner, cy + Math.sin(ang) * rInner);
    ctx.lineTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
    ctx.strokeStyle = isMajor ? '#0f172a' : '#475569';
    ctx.lineWidth = isMajor ? 7 : isMid ? 4.5 : 3;
    ctx.stroke();

    if (isMajor) {
      const signedVal = (frac * 2 - 1) * maxMa;
      const label =
        Math.abs(signedVal) < 0.01
          ? '0'
          : signedVal > 0
            ? `+${signedVal.toFixed(0)}`
            : `${signedVal.toFixed(0)}`;
      const labelR = radius + 68;
      const lx = cx + Math.cos(ang) * labelR;
      const ly = cy + Math.sin(ang) * labelR;

      ctx.fillStyle = signedVal < -0.01 ? '#be123c' : signedVal > 0.01 ? '#1d4ed8' : '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.092)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, lx, ly);
    }
  }

  // Center symbol
  ctx.fillStyle = '#dc2626';
  ctx.font = `800 ${Math.round(height * 0.16)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A', cx, height * 0.56);

  ctx.fillStyle = '#64748b';
  ctx.font = `600 ${Math.round(height * 0.066)}px ${FONT_STACK}`;
  ctx.fillText(`-${maxMa} ~ +${maxMa} mA`, cx, height * 0.72);

  // Direction cues
  ctx.font = `700 ${Math.round(height * 0.064)}px ${FONT_STACK}`;
  ctx.fillStyle = '#be123c';
  ctx.fillText('放电反向', width * 0.19, height * 0.87);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillText('充电正向', width * 0.81, height * 0.87);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio laboratory voltmeter dial texture (0 to maxVal V).
 */
export function createVoltmeterDialTexture(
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

  const cx = width * 0.5;
  const cy = height * 0.86;
  const radius = Math.min(width * 0.42, height * 0.72);

  const startAngle = -Math.PI / 2 - (52 * Math.PI) / 180;
  const endAngle = -Math.PI / 2 + (52 * Math.PI) / 180;
  const sweep = endAngle - startAngle;

  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.82, startAngle, endAngle);
  ctx.strokeStyle = 'rgba(37, 99, 235, 0.16)';
  ctx.lineWidth = 22;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius, startAngle, endAngle);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.stroke();

  const majorCount = 3;
  const subPerMajor = 10;
  const totalTicks = majorCount * subPerMajor;

  for (let i = 0; i <= totalTicks; i++) {
    const frac = i / totalTicks;
    const ang = startAngle + frac * sweep;
    const isMajor = i % subPerMajor === 0;
    const isMid = i % 5 === 0 && !isMajor;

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
      const label = Number.isInteger(val) ? val.toFixed(0) : val.toFixed(1);
      const labelR = radius + 68;
      const lx = cx + Math.cos(ang) * labelR;
      const ly = cy + Math.sin(ang) * labelR;

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.095)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, lx, ly);
    }
  }

  ctx.fillStyle = '#2563eb';
  ctx.font = `800 ${Math.round(height * 0.17)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('V', cx, height * 0.56);

  ctx.fillStyle = '#64748b';
  ctx.font = `600 ${Math.round(height * 0.068)}px ${FONT_STACK}`;
  ctx.fillText(`0 - ${maxVal.toFixed(0)} V`, cx, height * 0.72);

  ctx.font = `700 ${Math.round(height * 0.075)}px ${FONT_STACK}`;
  ctx.fillStyle = '#334155';
  ctx.fillText('−', width * 0.11, height * 0.88);
  ctx.fillStyle = '#2563eb';
  ctx.fillText('+', width * 0.89, height * 0.88);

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
  ctx.fillText('直流电源 E', width * 0.5, height * 0.5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio silkscreen component symbol plate mounted flush on the workbench.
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
 * Tactile laboratory phenolic breadboard deck texture with subtle precision grid.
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
 * Crisp 1:1 charge badge texture ("+" or "−") for capacitor parallel plates.
 */
export function createChargeBadgeTexture(
  sign: '+' | '−',
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = sign === '+' ? 'rgba(239, 68, 68, 0.92)' : 'rgba(37, 99, 235, 0.92)';
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(size * 0.6)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sign, size / 2, size / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
