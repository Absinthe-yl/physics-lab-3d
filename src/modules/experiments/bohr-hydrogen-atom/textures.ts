import * as THREE from 'three';
import { ALL_LEVELS, VISUAL_ORBIT_RADII } from './physics';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Engraved dark anodized laboratory nameplate mounted on the pedestal plinth.
 * Strictly obeys 1:1 world-to-canvas aspect ratio (zero text stretching).
 * Displays ONLY the apparatus title (no formulas or parameters).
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
  bg.addColorStop(0, '#283242');
  bg.addColorStop(1, '#181f2a');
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
  ctx.font = `600 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('玻尔氢原子能级演示仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 2K dark satin circular calibration plate (1:1 aspect ratio on a circular disk of radius deckRadius).
 * Projects subtle concentric quantization guides and crisp n = 1..6 markers readable without zooming.
 */
export function createPedestalDeckTexture(
  deckRadius: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const maxR = size / 2;

  // Deep satin laboratory obsidian-slate gradient
  const grad = ctx.createRadialGradient(cx, cy, 30, cx, cy, maxR);
  grad.addColorStop(0, '#243046');
  grad.addColorStop(0.55, '#1b2436');
  grad.addColorStop(1, '#121927');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle polar crosshairs
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 6;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(ang) * maxR * 0.94, cy - Math.sin(ang) * maxR * 0.94);
    ctx.lineTo(cx + Math.cos(ang) * maxR * 0.94, cy + Math.sin(ang) * maxR * 0.94);
    ctx.stroke();
  }

  // Outer degree ticks
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const r0 = maxR * (isMajor ? 0.925 : 0.955);
    const r1 = maxR * 0.98;
    ctx.strokeStyle = isMajor ? 'rgba(226, 232, 240, 0.42)' : 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = isMajor ? 3 : 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
    ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
    ctx.stroke();
  }

  // Quantized orbit projection rings & crisp n=1..6 labels along +Z front direction (canvas +Y)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const n of ALL_LEVELS) {
    const pxR = (VISUAL_ORBIT_RADII[n] / deckRadius) * maxR;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.26)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.arc(cx, cy, pxR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small crisp pill backing for orbit label at front-right (angle = +55 deg from +X -> front-right)
    const labelAng = (58 * Math.PI) / 180;
    const lx = cx + Math.cos(labelAng) * pxR;
    const ly = cy + Math.sin(labelAng) * pxR;

    ctx.fillStyle = 'rgba(18, 25, 39, 0.88)';
    ctx.beginPath();
    ctx.roundRect(lx - 46, ly - 22, 92, 44, 14);
    ctx.fill();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = `600 28px ${FONT_STACK}`;
    ctx.fillText(`n=${n}`, lx, ly + 1);
  }

  // Central nucleus projection emitter glow
  const centerGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 85);
  centerGlow.addColorStop(0, 'rgba(244, 63, 94, 0.38)');
  centerGlow.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = centerGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, 85, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
