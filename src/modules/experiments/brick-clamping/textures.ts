import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio anodized nameplate texture for the apparatus base plaque.
 * Strictly displays ONLY the apparatus title (no formulas or parameters).
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1600;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = Math.max(4, Math.round(height * 0.032));
  const inset = Math.max(10, Math.round(height * 0.08));
  ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('夹砖块力学实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-DPI terracotta clay brick front face texture with exact 1:1 world aspect ratio
 * and crisp brick index numeral (1..N) for unambiguous odd/even identification.
 */
export function createBrickFrontTexture(
  brickNumber: number,
  worldW: number,
  worldH: number,
  isSelected: boolean,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 1024;
  const width = Math.max(128, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Warm tactile terracotta clay base gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  if (isSelected) {
    grad.addColorStop(0, '#dc6b4a');
    grad.addColorStop(0.5, '#cf5c3b');
    grad.addColorStop(1, '#b84b2c');
  } else {
    grad.addColorStop(0, '#c86446');
    grad.addColorStop(0.5, '#b85639');
    grad.addColorStop(1, '#a2472d');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle deterministic mineral speckles & kiln striations
  let seed = brickNumber * 9301 + 49297;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 240; i++) {
    const x = nextRand() * width;
    const y = nextRand() * height;
    const r = 1.2 + nextRand() * 3.2;
    ctx.fillStyle =
      nextRand() > 0.5
        ? 'rgba(255, 240, 225, 0.08)'
        : 'rgba(65, 22, 12, 0.11)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle recessed border line
  ctx.strokeStyle = isSelected
    ? 'rgba(255, 255, 255, 0.72)'
    : 'rgba(255, 238, 224, 0.18)';
  ctx.lineWidth = isSelected ? 10 : 5;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  // Crisp 1:1 centered brick index badge
  const badgeR = Math.round(width * 0.34);
  const cx = width / 2;
  const cy = height * 0.5;

  ctx.fillStyle = isSelected
    ? 'rgba(255, 255, 255, 0.94)'
    : 'rgba(255, 247, 240, 0.86)';
  ctx.beginPath();
  ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isSelected ? '#9a3412' : '#5c2414';
  ctx.font = `700 ${Math.round(badgeR * 1.22)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(brickNumber), cx, cy + 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Tactile clay side/top texture without text (uniform matte brick body).
 */
export function createBrickBodyTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#c05d3f');
  grad.addColorStop(0.5, '#b25135');
  grad.addColorStop(1, '#9f442b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 320; i++) {
    const x = nextRand() * size;
    const y = nextRand() * size;
    const r = 1 + nextRand() * 2.5;
    ctx.fillStyle =
      nextRand() > 0.5
        ? 'rgba(255, 235, 215, 0.06)'
        : 'rgba(55, 18, 8, 0.09)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Warm natural beech/oak wood grain texture for the left & right clamping boards.
 */
export function createWoodBoardTexture(anisotropy = 16): THREE.CanvasTexture {
  const width = 512;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#cfa06e');
  grad.addColorStop(0.35, '#dfb583');
  grad.addColorStop(0.7, '#d5a876');
  grad.addColorStop(1, '#c69562');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Fine vertical wood fibers
  for (let i = 0; i < 120; i++) {
    const x = (i / 120) * width;
    const wave = Math.sin(i * 0.45) * 4;
    ctx.strokeStyle =
      i % 3 === 0
        ? 'rgba(118, 72, 32, 0.14)'
        : 'rgba(255, 240, 214, 0.10)';
    ctx.lineWidth = 1.5 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(
      x + wave,
      height * 0.33,
      x - wave,
      height * 0.66,
      x,
      height
    );
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
