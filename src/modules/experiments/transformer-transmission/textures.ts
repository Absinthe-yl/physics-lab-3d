import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio anodized base nameplate texture.
 * Strictly displays ONLY the model title (no parameters or formulas).
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1600;
  const height = Math.max(88, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.54)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('理想变压器与远距离输电', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio crisp silkscreen badge for lab components (e.g. 升压变压器, 降压变压器, 发电站).
 */
export function createComponentPlateTexture(
  title: string,
  subtitle: string | null,
  worldW: number,
  worldH: number,
  accentColor = '#38bdf8',
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, width, height);

  // Top subtle accent bar
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, width, Math.max(10, Math.round(height * 0.08)));

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (subtitle) {
    ctx.font = `700 ${Math.round(height * 0.34)}px ${FONT_STACK}`;
    ctx.fillText(title, width / 2, height * 0.42);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 ${Math.round(height * 0.22)}px ${FONT_STACK}`;
    ctx.fillText(subtitle, width / 2, height * 0.74);
  } else {
    ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
    ctx.fillText(title, width / 2, height * 0.54);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio AC Power Station / Source front panel texture with crisp sine icon.
 */
export function createAcSourcePanelTexture(
  label: string,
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

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, width - 32, height - 32);

  // Header strip
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(16, 16, width - 32, height * 0.24);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.125)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, 16 + height * 0.12);

  // Center AC sine wave badge
  const cx = width / 2;
  const cy = height * 0.58;
  const r = Math.min(width, height) * 0.22;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 12;
  ctx.stroke();

  // Sine curve inside circle
  ctx.beginPath();
  const waveW = r * 1.18;
  const waveA = r * 0.36;
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = cx - waveW / 2 + t * waveW;
    const y = cy - Math.sin(t * Math.PI * 2) * waveA;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Bottom AC 50 Hz label
  ctx.fillStyle = '#475569';
  ctx.font = `700 ${Math.round(height * 0.088)}px ${FONT_STACK}`;
  ctx.fillText('AC 50 Hz', width / 2, height * 0.89);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio rheostat resistance scale plate texture (10 Ω – 100 Ω).
 */
export function createRheostatScaleTexture(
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

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, width - 12, height - 12);

  // Horizontal scale ticks from 10 to 100 Ω
  const padX = width * 0.08;
  const usableW = width - padX * 2;
  const values = [10, 25, 40, 55, 70, 85, 100];

  ctx.strokeStyle = '#334155';
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${Math.round(height * 0.3)}px ${FONT_STACK}`;

  for (const val of values) {
    const t = (val - 10) / 90;
    const x = padX + t * usableW;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x, height * 0.38);
    ctx.stroke();

    ctx.fillText(`${val}`, x, height * 0.44);
  }

  // Minor ticks
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 18; i++) {
    const x = padX + (i / 18) * usableW;
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x, height * 0.24);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Soft warm radial glow sprite texture for incandescent lamps.
 */
export function createBulbHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    4,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, 'rgba(255, 244, 196, 0.96)');
  grad.addColorStop(0.28, 'rgba(255, 210, 96, 0.62)');
  grad.addColorStop(0.62, 'rgba(251, 168, 48, 0.22)');
  grad.addColorStop(1, 'rgba(251, 168, 48, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Subtle brushed laminated silicon-steel texture for transformer cores.
 */
export function createLaminatedCoreTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, size, size);

  // Fine horizontal lamination lines
  for (let y = 0; y < size; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.22)';
    ctx.fillRect(0, y, size, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}
