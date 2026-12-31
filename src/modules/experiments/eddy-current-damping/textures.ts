import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Engraved anodized aluminum pedestal nameplate with strict 1:1 pixel-to-world aspect ratio.
 * Displays ONLY the experiment title (no parameters or formulas).
 */
export function createEddyNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1280;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#242c38');
  grad.addColorStop(1, '#181e27');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('涡流与电磁阻尼驱动', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp plaque texture for tube labels (e.g. '闭合铜管', '切缝铜管', '塑料管')
 * with strict 1:1 pixel-to-world aspect ratio.
 */
export function createTubePlaqueTexture(
  title: string,
  accentHex: string,
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 640;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = Math.max(10, Math.round(height * 0.055));
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Cylindrical N/S strong magnet wrap texture.
 * Canvas aspect ratio strictly matches 2*pi*r / height, and u = 0.5 faces +Z in Three.js CylinderGeometry.
 */
export function createCylinderMagnetTexture(
  radius: number,
  heightWorld: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const circumference = 2 * Math.PI * radius;
  const width = 1024;
  const height = Math.max(256, Math.round((width * heightWorld) / circumference));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Top half: N pole (crimson red), Bottom half: S pole (cobalt blue)
  const midY = Math.round(height / 2);
  const topGrad = ctx.createLinearGradient(0, 0, 0, midY);
  topGrad.addColorStop(0, '#ef4444');
  topGrad.addColorStop(1, '#dc2626');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, width, midY);

  const botGrad = ctx.createLinearGradient(0, midY, 0, height);
  botGrad.addColorStop(0, '#2563eb');
  botGrad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, midY, width, height - midY);

  // Crisp brushed nickel equator band
  const bandH = Math.max(10, Math.round(height * 0.05));
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, midY - Math.round(bandH / 2), width, bandH);

  // Draw crisp N / S labels at u = 0.5 (+Z front) and u = 0 (back)
  const fontSize = Math.round(height * 0.30);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const drawPair = (cx: number) => {
    ctx.fillText('N', cx, Math.round(height * 0.25));
    ctx.fillText('S', cx, Math.round(height * 0.75));
  };
  drawPair(Math.round(width * 0.5));
  drawPair(Math.round(width * 0.0));
  drawPair(Math.round(width * 1.0));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Square/rectangular pole label texture ('N' or 'S') for the rotating U-magnet arms.
 * Strict 1:1 aspect ratio matching worldW / worldH.
 */
export function createPoleBadgeTexture(
  pole: 'N' | 'S',
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 512;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = pole === 'N' ? '#dc2626' : '#2563eb';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(Math.min(width, height) * 0.64)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pole, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-resolution top-face texture for the aluminum disc (solid or slotted).
 * Square 1:1 canvas mapped onto circular disc face so rotation speed is immediately clear.
 */
export function createAluminumDiscTexture(
  slotted: boolean,
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.49;

  // Brushed aluminum radial sheen
  const grad = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, r);
  grad.addColorStop(0, '#f1f5f9');
  grad.addColorStop(0.45, '#cbd5e1');
  grad.addColorStop(0.85, '#94a3b8');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Fine concentric lathe rings
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  for (let rr = 60; rr < r; rr += 28) {
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle degree index ticks around perimeter + primary reference stripe
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const r0 = r * (isMajor ? 0.80 : 0.88);
    const r1 = r * 0.96;
    ctx.strokeStyle = isMajor ? '#334155' : 'rgba(51, 65, 85, 0.45)';
    ctx.lineWidth = isMajor ? 7 : 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Primary high-contrast reference stripe so angular velocity is effortless to read
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.22, cy);
  ctx.lineTo(cx + r * 0.93, cy);
  ctx.stroke();

  // If slotted, draw crisp radial comb slits cut from outer rim inward
  if (slotted) {
    const numSlits = 12;
    for (let i = 0; i < numSlits; i++) {
      const a = (i / numSlits) * Math.PI * 2 + Math.PI / numSlits;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(r * 0.26, -11, r * 0.76, 22);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.strokeRect(r * 0.26, -11, r * 0.76, 22);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Vertical ruler scale strip mounted beside the three drop tubes (0 .. 100 cm).
 * Strict 1:1 pixel-to-world aspect ratio.
 */
export function createHeightScaleTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 2048;
  const width = Math.max(128, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const padTop = height * 0.03;
  const padBot = height * 0.03;
  const usableH = height - padTop - padBot;

  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#475569';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const fontSize = Math.max(22, Math.round(width * 0.24));
  ctx.font = `700 ${fontSize}px ${FONT_STACK}`;

  for (let cm = 0; cm <= 100; cm += 5) {
    const y = padTop + (cm / 100) * usableH;
    const isMajor = cm % 20 === 0;
    const isMid = cm % 10 === 0;
    const tickLen = isMajor ? width * 0.36 : isMid ? width * 0.24 : width * 0.14;
    ctx.lineWidth = isMajor ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(tickLen, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillText(`${cm}`, tickLen + 8, y);
    }
  }

  // Unit label at bottom
  ctx.fillStyle = '#64748b';
  ctx.font = `600 ${Math.round(fontSize * 0.8)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.fillText('cm', width * 0.68, height - padBot * 0.55);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
