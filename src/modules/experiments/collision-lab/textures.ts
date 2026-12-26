import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 4K precision centimeter scale bar along the front rail of the air track (0 to 600 cm).
 * Strictly maintains 1:1 pixel-to-world aspect ratio (canvas.width / canvas.height === worldW / worldH).
 */
export function createAirTrackScaleTexture(
  worldW: number,
  worldH: number,
  trackLengthM: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Brushed satin silver-ivory scale plate
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.5, '#eef2f6');
  grad.addColorStop(1, '#dde4ec');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle top & bottom borders
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.fillRect(0, 0, width, 3);
  ctx.fillRect(0, height - 3, width, 3);

  const totalCm = Math.round(trackLengthM * 100); // 600 cm
  const marginPx = 64;
  const usableW = width - marginPx * 2;
  const pxPerCm = usableW / totalCm;

  // Ticks every 5 cm, medium every 10 cm, major + label every 50 cm
  for (let cm = 0; cm <= totalCm; cm += 5) {
    const x = marginPx + cm * pxPerCm;
    const isMajor = cm % 50 === 0;
    const isMed = cm % 10 === 0;

    const tickH = isMajor ? height * 0.36 : isMed ? height * 0.24 : height * 0.14;
    ctx.strokeStyle = isMajor ? '#0f172a' : isMed ? '#475569' : '#94a3b8';
    ctx.lineWidth = isMajor ? 4 : isMed ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, 4 + tickH);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.42)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const label = cm === totalCm ? `${cm} cm` : `${cm}`;
      ctx.fillText(label, x, height - 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Dedicated 1:1 aspect ratio anodized nameplate texture.
 * Displays ONLY the apparatus title per GEMINI.md rules.
 */
export function createNameplateTexture(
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

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#26303e');
  grad.addColorStop(0.5, '#1b222d');
  grad.addColorStop(1, '#141a23');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.5)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('碰撞实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp 1:1 aspect ratio anodized side face texture for Glider 1 (m₁) and Glider 2 (m₂).
 */
export function createGliderFaceTexture(
  worldW: number,
  worldH: number,
  label: 'm₁' | 'm₂',
  palette: 'crimson' | 'cobalt',
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 512;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (palette === 'crimson') {
    grad.addColorStop(0, '#e11d48');
    grad.addColorStop(0.5, '#be123c');
    grad.addColorStop(1, '#9f1239');
  } else {
    grad.addColorStop(0, '#3b82f6');
    grad.addColorStop(0.5, '#2563eb');
    grad.addColorStop(1, '#1d4ed8');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Machined subtle chamfer border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  // Subtle top sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(16, 16, width - 32, 10);

  // Crisp mass label
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(height * 0.56)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
