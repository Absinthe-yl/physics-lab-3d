import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Crisp front bevel texture for the parallel-plate capacitor plates (+ + + top / - - - bottom).
 */
export function createPlatePolarityTexture(
  polarity: '+' | '-',
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const isPos = polarity === '+';
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (isPos) {
    grad.addColorStop(0, '#c82348');
    grad.addColorStop(1, '#9b1836');
  } else {
    grad.addColorStop(0, '#2c64d8');
    grad.addColorStop(1, '#1e4bb2');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle top metallic specular edge
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, 0, width, 18);

  // Evenly spaced polarity signs along the plate
  const count = 9;
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 138px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count) * width;
    ctx.fillText(polarity, x, height / 2 + 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Clean engraved dark anodized lab nameplate mounted on the base plinth with exact 1:1 aspect ratio.
 * Plaque world dimensions: 6.4 x 0.42 => 15.24 : 1.
 */
export function createBaseNameplateTexture(
  worldW = 6.4,
  worldH = 0.42,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 3840;
  const height = Math.round((width * worldH) / worldW);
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

  // Subtle corner rivets
  ctx.fillStyle = '#94a3b8';
  for (const [rx, ry] of [
    [42, 42],
    [width - 42, 42],
    [42, height - 42],
    [width - 42, height - 42],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 ${Math.round(height * 0.5)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('2026届江西省名校联盟高三阶段性教学质量监测卷(一) 第14题', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Clean brushed satin alabaster front finish for the shared base plinth (zero stretched text).
 */
export function createPlinthFrontTexture(anisotropy = 16): THREE.CanvasTexture {
  const width = 2048;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#eeeae1');
  grad.addColorStop(1, '#ded7c9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.2)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, width - 8, height - 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
