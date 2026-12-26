import * as THREE from 'three';

/**
 * Generates a crisp 4K calibrated laboratory deck texture with exact 1:1 aspect ratio
 * matching worldW / worldH, uniform downward B-field markers (⊗), and front ruler ticks.
 */
export function createDeckTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.round(width / (worldW / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Clean satin porcelain-ivory insulating base surface
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#f5f7fa');
  bg.addColorStop(0.5, '#eef1f6');
  bg.addColorStop(1, '#e5eaf2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle calibration grid
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.11)';
  ctx.lineWidth = 2;
  const step = 128;
  for (let x = step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 44);
    ctx.lineTo(x, height - 44);
    ctx.stroke();
  }
  for (let y = step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(44, y);
    ctx.lineTo(width - 44, y);
    ctx.stroke();
  }

  // Outer machined border frame
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.24)';
  ctx.lineWidth = 7;
  ctx.strokeRect(32, 32, width - 64, height - 64);

  // Left circuit zone divider (at x = -4.2 on a 14.4-unit deck => u = (7.2 - 4.2)/14.4 = 0.2083)
  const dividerX = width * ((worldW * 0.5 - 4.2) / worldW);
  ctx.save();
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.26)';
  ctx.lineWidth = 4;
  ctx.setLineDash([18, 14]);
  ctx.beginPath();
  ctx.moveTo(dividerX, 60);
  ctx.lineTo(dividerX, height - 120);
  ctx.stroke();
  ctx.restore();

  // Uniform downward magnetic field symbols (⊗) across rail zone
  ctx.save();
  ctx.strokeStyle = 'rgba(2, 132, 199, 0.30)';
  ctx.lineWidth = 4.5;
  const cols = 10;
  const rows = 4;
  const fieldStartX = dividerX + 165;
  const fieldEndX = width - 170;
  for (let r = 0; r < rows; r++) {
    const cy = 200 + r * ((height - 420) / (rows - 1));
    for (let c = 0; c < cols; c++) {
      const cx = fieldStartX + (c / (cols - 1)) * (fieldEndX - fieldStartX);
      const rad = 23;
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

  // Clean zone labels along top margin (NO middle dots)
  ctx.font = '600 44px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(51, 65, 85, 0.66)';
  ctx.textAlign = 'center';
  ctx.fillText('左端元件区', dividerX * 0.52, 62);

  ctx.fillStyle = 'rgba(3, 105, 161, 0.72)';
  ctx.fillText('匀强磁场 B 竖直向下', (dividerX + width - 64) * 0.5, 62);

  // Calibrated distance scale along front edge (starting at rod start x = -3.4 to +6.0)
  const scaleStartX = width * ((worldW * 0.5 - 3.4) / worldW);
  const scaleEndX = width * ((worldW * 0.5 + 6.0) / worldW);
  const tickBaseY = height - 42;
  const majorCount = 10;
  const subPerMajor = 5;
  const totalTicks = majorCount * subPerMajor;

  ctx.font = '600 32px -apple-system, "SF Pro Display", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  for (let i = 0; i <= totalTicks; i++) {
    const x = scaleStartX + (i / totalTicks) * (scaleEndX - scaleStartX);
    const isMajor = i % subPerMajor === 0;
    ctx.strokeStyle = isMajor ? 'rgba(30, 41, 59, 0.62)' : 'rgba(51, 65, 85, 0.28)';
    ctx.lineWidth = isMajor ? 4.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(x, tickBaseY);
    ctx.lineTo(x, tickBaseY - (isMajor ? 38 : 20));
    ctx.stroke();

    if (isMajor) {
      const idx = i / subPerMajor;
      ctx.fillStyle = 'rgba(30, 41, 59, 0.68)';
      ctx.fillText(idx === 0 ? '0' : `${idx}`, x, tickBaseY - 46);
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

/**
 * Generates an anodized aluminum engraved front nameplate texture with exact 1:1
 * aspect ratio matching worldW / worldH. Only displays the apparatus title.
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
  bg.addColorStop(0, '#2c333e');
  bg.addColorStop(1, '#1a2028');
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
  return tex;
}

/**
 * Generates a crisp engraved badge texture with exact 1:1 aspect ratio
 * matching worldW / worldH for the rod or circuit element plaque.
 */
export function createBadgeTexture(
  label: string,
  bgColor: string,
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 512;
  const height = Math.round(width / (worldW / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.46)';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(height * 0.56)}px -apple-system, "SF Pro Display", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
