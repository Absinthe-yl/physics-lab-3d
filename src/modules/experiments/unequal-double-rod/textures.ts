import * as THREE from 'three';

/**
 * Generates a crisp 4K insulated laboratory deck texture with uniform magnetic
 * field markers (⊗ downward), left/right zone markings, and front ruler ticks.
 */
export function createDeckTexture(anisotropy = 16): THREE.CanvasTexture {
  const width = 4096;
  const height = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Clean satin porcelain-ivory insulating base surface
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#f4f6f9');
  bg.addColorStop(0.5, '#edf0f5');
  bg.addColorStop(1, '#e4e8f0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Fine architectural calibration grid
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.11)';
  ctx.lineWidth = 2;
  const step = 128;
  for (let x = step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 48);
    ctx.lineTo(x, height - 48);
    ctx.stroke();
  }
  for (let y = step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(48, y);
    ctx.lineTo(width - 48, y);
    ctx.stroke();
  }

  // Outer machined border frame
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.25)';
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  // Step boundary datum line (matches x = -0.2 on a 15.2-unit deck => u = 0.487)
  const stepX = width * ((7.6 - 0.2) / 15.2);
  ctx.save();
  ctx.strokeStyle = 'rgba(180, 83, 9, 0.34)';
  ctx.lineWidth = 5;
  ctx.setLineDash([22, 16]);
  ctx.beginPath();
  ctx.moveTo(stepX, 64);
  ctx.lineTo(stepX, height - 110);
  ctx.stroke();
  ctx.restore();

  // Uniform downward magnetic field symbols (⊗) across the working area
  ctx.save();
  ctx.strokeStyle = 'rgba(2, 132, 199, 0.30)';
  ctx.lineWidth = 4.5;
  const cols = 13;
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    const cy = 220 + r * 320;
    for (let c = 0; c < cols; c++) {
      const cx = 220 + c * 304;
      if (Math.abs(cx - stepX) < 110) continue;
      const rad = 24;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
      const d = rad * 0.62;
      ctx.beginPath();
      ctx.moveTo(cx - d, cy - d);
      ctx.lineTo(cx + d, cy + d);
      ctx.moveTo(cx + d, cy - d);
      ctx.lineTo(cx - d, cy + d);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Subtle zone labels at top edge
  ctx.font = '600 54px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(190, 18, 60, 0.68)';
  ctx.textAlign = 'left';
  ctx.fillText('左轨区 L₁', 92, 68);

  ctx.fillStyle = 'rgba(37, 99, 235, 0.68)';
  ctx.textAlign = 'right';
  ctx.fillText('右轨区 L₂', width - 92, 68);

  // Magnetic field legend
  ctx.fillStyle = 'rgba(3, 105, 161, 0.72)';
  ctx.font = '600 44px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('匀强磁场 B 竖直向下', stepX, 72);

  // Crisp precision graduation ticks along bottom edge
  const tickY = height - 48;
  for (let i = 0; i <= 60; i++) {
    const x = 140 + (i / 60) * (width - 280);
    const isMajor = i % 5 === 0;
    ctx.strokeStyle = isMajor ? 'rgba(30, 41, 59, 0.55)' : 'rgba(51, 65, 85, 0.28)';
    ctx.lineWidth = isMajor ? 4.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(x, tickY);
    ctx.lineTo(x, tickY - (isMajor ? 38 : 20));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an anodized aluminum engraved nameplate texture ("不等长双杆").
 */
export function createNameplateTexture(
  title = '不等长双杆',
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#2c333e');
  bg.addColorStop(1, '#1a2028');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  ctx.fillStyle = '#94a3b8';
  for (const [rx, ry] of [
    [48, 48],
    [width - 48, 48],
    [48, height - 48],
    [width - 48, height - 48],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 96px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, width / 2, height / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Generates a crisp engraved plaque texture mounted on top of each conductor rod.
 */
export function createRodTagTexture(
  label: string,
  accentColor: string,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 512;
  const height = 192;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 92px -apple-system, "SF Pro Display", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
