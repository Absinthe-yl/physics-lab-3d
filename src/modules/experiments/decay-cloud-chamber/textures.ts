import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Engraved dark anodized laboratory nameplate mounted on the base plinth.
 * Strictly obeys 1:1 world-to-canvas aspect ratio (zero text stretching).
 * Contains ONLY the apparatus name (no formulas or parameters).
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2560;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#27303d');
  bg.addColorStop(1, '#181e27');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  // Corner mounting rivets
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
  ctx.font = `600 ${Math.round(height * 0.5)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('磁场云室衰变演示仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 2K dark velvet-slate polar measurement floor inside the Wilson cloud chamber.
 * Applied to a circular disk (1:1 aspect ratio -> 2048 x 2048 canvas).
 * Features fine concentric rings, crosshair axes, and subtle ⊗ B magnetic field marks.
 */
export function createChamberFloorTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const maxR = size / 2;

  // Deep matte laboratory cloud-chamber velvet background
  const radGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, maxR);
  radGrad.addColorStop(0, '#232e42');
  radGrad.addColorStop(0.68, '#1b2434');
  radGrad.addColorStop(1, '#121926');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle square grid (for easy radius & diameter comparison from top view)
  const gridStep = size / 16;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 16; i++) {
    const pos = i * gridStep;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  // Concentric calibration rings
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 2.5;
  for (const frac of [0.22, 0.44, 0.66, 0.88]) {
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Main orthogonal axes through decay center O
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.26)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - maxR * 0.94, cy);
  ctx.lineTo(cx + maxR * 0.94, cy);
  ctx.moveTo(cx, cy - maxR * 0.94);
  ctx.lineTo(cx, cy + maxR * 0.94);
  ctx.stroke();

  // Outer degree ticks around perimeter
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const r0 = maxR * (isMajor ? 0.915 : 0.945);
    const r1 = maxR * 0.975;
    ctx.strokeStyle = isMajor ? 'rgba(226, 232, 240, 0.45)' : 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = isMajor ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
    ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
    ctx.stroke();
  }

  // Subtle ⊗ magnetic field symbols (into-plane B) distributed cleanly in outer quadrants
  const drawCrossSymbol = (x: number, y: number, r: number) => {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    const d = r * 0.62;
    ctx.beginPath();
    ctx.moveTo(x - d, y - d);
    ctx.lineTo(x + d, y + d);
    ctx.moveTo(x + d, y - d);
    ctx.lineTo(x - d, y + d);
    ctx.stroke();
  };

  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 + Math.PI / 8;
    const dist = maxR * 0.76;
    drawCrossSymbol(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, 24);
  }

  // Center origin reticle
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
