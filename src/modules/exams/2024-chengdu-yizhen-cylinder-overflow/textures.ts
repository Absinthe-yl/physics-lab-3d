import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio vertical laboratory height ruler texture (0 to 220 cm).
 * worldW x worldH strictly matches the 3D ruler plate dimensions.
 */
export function createCylinderRulerTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 2800;
  const width = Math.max(140, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Warm ivory anodized laboratory ruler finish
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#eae6dc');
  grad.addColorStop(0.5, '#f6f4ee');
  grad.addColorStop(1, '#e3ded2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(51, 65, 85, 0.34)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const padPx = Math.round(height * 0.025);
  const usableH = height - padPx * 2;
  const cmToY = (cm: number) => height - padPx - (cm / 220) * usableH;

  // Highlight bands at key heights: 100 cm, 110 cm, 200 cm, 220 cm
  const highlights: { cm: number; color: string }[] = [
    { cm: 100, color: 'rgba(14, 116, 144, 0.14)' },
    { cm: 110, color: 'rgba(5, 150, 105, 0.15)' },
    { cm: 200, color: 'rgba(217, 119, 6, 0.15)' },
    { cm: 220, color: 'rgba(225, 29, 72, 0.13)' },
  ];
  for (const h of highlights) {
    const y = cmToY(h.cm);
    ctx.fillStyle = h.color;
    ctx.fillRect(4, y - 7, width - 8, 14);
  }

  const fontPx = Math.max(26, Math.round(width * 0.215));
  for (let cm = 0; cm <= 220; cm += 2) {
    const y = cmToY(cm);
    const isTwenty = cm % 20 === 0;
    const isTen = cm % 10 === 0;
    const isKey = cm === 100 || cm === 110 || cm === 200 || cm === 220;

    const tickLen = isTwenty
      ? width * 0.33
      : isTen
        ? width * 0.23
        : width * 0.13;

    ctx.strokeStyle = isKey
      ? '#0f766e'
      : isTwenty
        ? '#0f172a'
        : isTen
          ? '#334155'
          : '#64748b';
    ctx.lineWidth = isKey ? 5.5 : isTwenty ? 4.2 : isTen ? 2.8 : 1.6;

    ctx.beginPath();
    ctx.moveTo(width - 4, y);
    ctx.lineTo(width - 4 - tickLen, y);
    ctx.stroke();

    if (isTwenty) {
      ctx.fillStyle = isKey ? '#0f766e' : '#0f172a';
      ctx.font = `${isKey ? 800 : 700} ${fontPx}px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${cm}`, width - tickLen - 12, y);
    }
  }

  // Unit stamp at top-left
  ctx.fillStyle = '#475569';
  ctx.font = `700 ${Math.round(fontPx * 0.86)}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('cm', 14, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio engraved dark anodized base nameplate plaque.
 * Strictly displays ONLY the official full exam paper title and question number.
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 3600;
  const height = Math.max(120, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#27303d');
  bg.addColorStop(1, '#1a2029');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  // Corner rivets
  ctx.fillStyle = '#94a3b8';
  for (const [rx, ry] of [
    [40, 40],
    [width - 40, 40],
    [40, height - 40],
    [width - 40, height - 40],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('成都市2024级高中毕业班第一次诊断性检测 第14题', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1:1 aspect ratio cylindrical graduated scale for the side glass catch beaker (0..20 cm eq.).
 * In Three.js CylinderGeometry, u = 0.5 faces +Z (default front camera).
 */
export function createBeakerScaleTexture(
  radiusWorld: number,
  heightWorld: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const circumference = 2 * Math.PI * radiusWorld;
  const width = 2048;
  const height = Math.max(180, Math.round((width * heightWorld) / circumference));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  const centerX = width * 0.5; // +Z front
  const padY = Math.round(height * 0.12);
  const usableH = height - padY * 2;
  const cmToY = (cm: number) => height - padY - (cm / 20) * usableH;

  ctx.strokeStyle = 'rgba(30, 41, 59, 0.72)';
  ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
  const fontPx = Math.max(24, Math.round(height * 0.09));
  ctx.font = `700 ${fontPx}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  for (let cm = 5; cm <= 20; cm += 5) {
    const y = cmToY(cm);
    const isTen = cm % 10 === 0;
    const len = isTen ? 72 : 44;
    ctx.lineWidth = isTen ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(centerX - len / 2, y);
    ctx.lineTo(centerX + len / 2, y);
    ctx.stroke();

    if (isTen) {
      ctx.fillText(`${cm} cm`, centerX + len / 2 + 12, y);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
