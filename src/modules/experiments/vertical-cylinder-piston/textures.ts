import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio vertical laboratory height ruler texture (0 to 40 cm).
 * worldW x worldH strictly matches the 3D ruler plate dimensions.
 */
export function createHeightRulerTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 2400;
  const width = Math.max(120, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Warm ivory anodized laboratory ruler finish
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#ebe7dd');
  grad.addColorStop(0.5, '#f6f4ee');
  grad.addColorStop(1, '#e5e0d4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle machined border
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.34)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  // Vertical padding matches 0 cm at bottom margin to 40 cm at top margin
  const padPx = Math.round(height * 0.035);
  const usableH = height - padPx * 2;
  const cmToY = (cm: number) => height - padPx - (cm / 40) * usableH;

  // Highlighted reference band at h = 20 cm (initial height & spring l0)
  const y20 = cmToY(20);
  ctx.fillStyle = 'rgba(5, 150, 105, 0.14)';
  ctx.fillRect(4, y20 - 10, width - 8, 20);

  // Subtle stopper warning bands at 6 cm and 38 cm
  const yMin = cmToY(6);
  const yMax = cmToY(38);
  ctx.fillStyle = 'rgba(225, 29, 72, 0.12)';
  ctx.fillRect(4, yMin - 5, width - 8, 10);
  ctx.fillRect(4, yMax - 5, width - 8, 10);

  // Ticks along the right edge (facing cylinder)
  const fontPx = Math.max(24, Math.round(width * 0.23));
  for (let mm2 = 0; mm2 <= 200; mm2++) {
    const cm = mm2 * 0.2;
    const y = cmToY(cm);
    const isFive = mm2 % 25 === 0; // every 5 cm
    const isOne = mm2 % 5 === 0; // every 1 cm
    const isRef = mm2 === 100; // 20 cm

    const tickLen = isFive
      ? width * 0.34
      : isOne
        ? width * 0.22
        : width * 0.12;

    ctx.strokeStyle = isRef
      ? '#059669'
      : isFive
        ? '#0f172a'
        : isOne
          ? '#334155'
          : '#64748b';
    ctx.lineWidth = isRef ? 6 : isFive ? 4.5 : isOne ? 2.8 : 1.8;

    ctx.beginPath();
    ctx.moveTo(width - 4, y);
    ctx.lineTo(width - 4 - tickLen, y);
    ctx.stroke();

    if (isFive) {
      ctx.fillStyle = isRef ? '#047857' : '#0f172a';
      ctx.font = `${isRef ? 800 : 700} ${fontPx}px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(cm)}`, width - tickLen - 16, y);
    }
  }

  // Unit stamp at top
  ctx.fillStyle = '#475569';
  ctx.font = `700 ${Math.round(fontPx * 0.88)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('cm', width * 0.38, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio engraved dark anodized base nameplate plaque.
 * Strictly displays ONLY the module title (no formulas or parameters).
 */
export function createCylinderNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1280;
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
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('竖直气缸与活塞实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio cylindrical side texture for 1 kg brass weights.
 * In Three.js CylinderGeometry, u = 0.5 faces +Z (default front camera).
 */
export function createBrassWeightSideTexture(
  radiusWorld: number,
  heightWorld: number,
  label: string,
  anisotropy = 16
): THREE.CanvasTexture {
  const circumference = 2 * Math.PI * radiusWorld;
  const width = 2048;
  const height = Math.max(96, Math.round((width * heightWorld) / circumference));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Brushed machined brass gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#e3be68');
  grad.addColorStop(0.25, '#d4a644');
  grad.addColorStop(0.75, '#c19030');
  grad.addColorStop(1, '#9c711f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Fine machined horizontal turn lines
  ctx.strokeStyle = 'rgba(255, 248, 220, 0.14)';
  ctx.lineWidth = 2;
  for (let y = 12; y < height; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Dark engraved stamp centered at u = 0.5 (+Z front)
  ctx.fillStyle = '#3b2607';
  ctx.font = `800 ${Math.round(height * 0.56)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width * 0.5, height * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
