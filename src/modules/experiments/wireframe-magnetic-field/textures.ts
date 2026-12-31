import * as THREE from 'three';

/**
 * Generates a crisp anodized metallic nameplate texture with exact 1:1
 * aspect ratio matching worldW / worldH. Displays ONLY the experiment title.
 */
export function createNameplateTexture(
  title: string,
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1536;
  const height = Math.round(width / (worldW / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#2c3440');
  bg.addColorStop(1, '#1a2029');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, width - 32, height - 32);

  // Corner rivets
  ctx.fillStyle = '#94a3b8';
  for (const [rx, ry] of [
    [44, 44],
    [width - 44, 44],
    [44, height - 44],
    [width - 44, height - 44],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 ${Math.round(height * 0.44)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a clean porcelain-ivory laboratory base deck texture with exact 1:1
 * aspect ratio matching worldW / worldH.
 */
export function createDeckTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.round(width / (worldW / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#f4f7fb');
  bg.addColorStop(0.5, '#edf1f7');
  bg.addColorStop(1, '#e4eaf2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle calibration grid
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.12)';
  ctx.lineWidth = 2;
  const step = 96;
  for (let x = step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 28);
    ctx.lineTo(x, height - 28);
    ctx.stroke();
  }
  for (let y = step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(28, y);
    ctx.lineTo(width - 28, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(51, 65, 85, 0.22)';
  ctx.lineWidth = 5;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp high-resolution ruler texture for the horizontal or vertical
 * motion guide with exact 1:1 aspect ratio matching worldW / worldH.
 */
export function createRulerTexture(
  worldW: number,
  worldH: number,
  lengthMeters: number,
  orientation: 'horizontal' | 'vertical',
  anisotropy = 16
): THREE.CanvasTexture {
  const longSide = 2048;
  const aspect = worldW / worldH;
  const width = aspect >= 1 ? longSide : Math.round(longSide * aspect);
  const height = aspect >= 1 ? Math.round(longSide / aspect) : longSide;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(64, width);
  canvas.height = Math.max(64, height);
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(51, 65, 85, 0.28)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  const subStepMeters = 0.1;
  const totalTicks = Math.max(2, Math.round(lengthMeters / subStepMeters));

  ctx.fillStyle = '#334155';
  ctx.textBaseline = 'middle';

  if (orientation === 'horizontal') {
    const pad = canvas.width * 0.04;
    const span = canvas.width - pad * 2;
    const fontSize = Math.round(canvas.height * 0.34);
    ctx.font = `600 ${fontSize}px -apple-system, "SF Pro Display", sans-serif`;
    ctx.textAlign = 'center';

    for (let i = 0; i <= totalTicks; i++) {
      const x = pad + (i / totalTicks) * span;
      const isMajor = i % 5 === 0;
      ctx.strokeStyle = isMajor ? 'rgba(30, 41, 59, 0.72)' : 'rgba(71, 85, 105, 0.34)';
      ctx.lineWidth = isMajor ? 4 : 2.5;
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.lineTo(x, isMajor ? canvas.height * 0.44 : canvas.height * 0.26);
      ctx.stroke();

      if (isMajor) {
        const val = (i * subStepMeters).toFixed(1);
        ctx.fillText(val, x, canvas.height * 0.72);
      }
    }
  } else {
    const pad = canvas.height * 0.04;
    const span = canvas.height - pad * 2;
    const fontSize = Math.round(canvas.width * 0.28);
    ctx.font = `600 ${fontSize}px -apple-system, "SF Pro Display", sans-serif`;
    ctx.textAlign = 'right';

    for (let i = 0; i <= totalTicks; i++) {
      const y = pad + (i / totalTicks) * span;
      const isMajor = i % 5 === 0;
      ctx.strokeStyle = isMajor ? 'rgba(30, 41, 59, 0.72)' : 'rgba(71, 85, 105, 0.34)';
      ctx.lineWidth = isMajor ? 4 : 2.5;
      ctx.beginPath();
      ctx.moveTo(6, y);
      ctx.lineTo(isMajor ? canvas.width * 0.42 : canvas.width * 0.24, y);
      ctx.stroke();

      if (isMajor) {
        const val = (i * subStepMeters).toFixed(1);
        ctx.fillText(val, canvas.width * 0.9, y);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
