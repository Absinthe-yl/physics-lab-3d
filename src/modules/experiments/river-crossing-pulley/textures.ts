import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dedicated 1:1 aspect ratio dark anodized laboratory nameplate texture.
 * Strictly displays ONLY the apparatus title (no parameters or formulas).
 */
export function createNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1800;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#222b3b');
  grad.addColorStop(1, '#161d29');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('小船渡河与绳端关联速度', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Tileable translucent turquoise river water surface texture with subtle flowing streamlines.
 */
export function createWaterSurfaceTexture(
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

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#7dd3fc');
  bg.addColorStop(0.5, '#38bdf8');
  bg.addColorStop(1, '#7dd3fc');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal flow streamlines (seamless along X)
  ctx.lineCap = 'round';
  const rows = 14;
  for (let r = 0; r < rows; r++) {
    const y = ((r + 0.5) / rows) * height;
    ctx.strokeStyle =
      r % 2 === 0 ? 'rgba(255, 255, 255, 0.28)' : 'rgba(224, 242, 254, 0.22)';
    ctx.lineWidth = r % 3 === 0 ? 4.5 : 2.8;
    const segments = 4;
    for (let s = 0; s < segments; s++) {
      const startX = ((s / segments) * width + (r * 137) % width) % width;
      const len = 70 + ((r * 29 + s * 43) % 85);
      ctx.beginPath();
      ctx.moveTo(startX, y);
      ctx.lineTo(startX + len, y);
      ctx.stroke();
      if (startX + len > width) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(startX + len - width, y);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Calibrated bank distance ruler strip (1:1 aspect ratio) along the far riverbank
 * so students can directly read downstream drift x on the 3D embankment.
 */
export function createBankRulerTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(64, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const ticks = 40;
  for (let i = 0; i <= ticks; i++) {
    const x = (i / ticks) * width;
    const isMajor = i % 5 === 0;
    const tickH = isMajor ? height * 0.56 : height * 0.32;
    ctx.strokeStyle = isMajor ? '#0f172a' : 'rgba(51, 65, 85, 0.55)';
    ctx.lineWidth = isMajor ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(x, height);
    ctx.lineTo(x, height - tickH);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Pulley wheel spoke texture (1:1 square) so wheel rotation is clearly visible.
 */
export function createPulleyWheelTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 0, size, size);

  // Inner recessed metallic disc
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
  ctx.fill();

  // 6 crisp radial spokes
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 18;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * size * 0.43, cy + Math.sin(a) * size * 0.43);
    ctx.stroke();
  }

  // Rim ring
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.43, 0, Math.PI * 2);
  ctx.stroke();

  // Center hub
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.13, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
