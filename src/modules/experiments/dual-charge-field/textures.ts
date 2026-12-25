import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * High-DPI calibrated laboratory optical bench surface texture with EXACT 1:1 pixel-to-world aspect ratio.
 * Draws crisp x-axis (连线), y-axis (中垂线), 0.5 m subgrid, and 1.0 m tick labels.
 */
export function createOpticalBenchTexture(
  worldW: number,
  worldH: number,
  worldScale: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2800;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Matte light brushed lab ceramic / anodized aluminum top
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.5, '#f1f5f9');
  grad.addColorStop(1, '#e8eef5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle recessed border frame
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.26)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  const cx = width / 2;
  const cy = height / 2;
  const pxPerWorld = width / worldW;
  const pxPerM = pxPerWorld * worldScale;

  // 0.5 m minor grid & 1.0 m major grid
  const maxX = Math.floor(worldW / (2 * worldScale) * 2);
  const maxY = Math.floor(worldH / (2 * worldScale) * 2);

  for (let ix = -maxX; ix <= maxX; ix++) {
    const xM = ix * 0.5;
    const x = cx + xM * pxPerM;
    if (x < 28 || x > width - 28) continue;
    const isMajor = ix % 2 === 0;
    ctx.strokeStyle = isMajor ? 'rgba(100, 116, 139, 0.22)' : 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = isMajor ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x, height - 26);
    ctx.stroke();
  }

  for (let iy = -maxY; iy <= maxY; iy++) {
    const yM = iy * 0.5;
    const y = cy - yM * pxPerM;
    if (y < 28 || y > height - 28) continue;
    const isMajor = iy % 2 === 0;
    ctx.strokeStyle = isMajor ? 'rgba(100, 116, 139, 0.22)' : 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = isMajor ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(26, y);
    ctx.lineTo(width - 26, y);
    ctx.stroke();
  }

  // Principal x-axis (连线) and y-axis (中垂线)
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.52)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(46, cy);
  ctx.lineTo(width - 46, cy);
  ctx.moveTo(cx, height - 46);
  ctx.lineTo(cx, 46);
  ctx.stroke();

  // Axis arrowheads (+x right, +y top)
  ctx.fillStyle = 'rgba(30, 41, 59, 0.65)';
  ctx.beginPath();
  ctx.moveTo(width - 34, cy);
  ctx.lineTo(width - 60, cy - 11);
  ctx.lineTo(width - 60, cy + 11);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, 34);
  ctx.lineTo(cx - 11, 60);
  ctx.lineTo(cx + 11, 60);
  ctx.closePath();
  ctx.fill();

  // Crisp 1 m numeric graduations along x and y axes
  ctx.fillStyle = '#334155';
  ctx.font = `600 34px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let m = -3; m <= 3; m++) {
    if (m === 0) continue;
    const x = cx + m * pxPerM;
    if (x < 70 || x > width - 70) continue;
    ctx.fillText(`${m}`, x, cy + 14);
  }

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let m = -2; m <= 2; m++) {
    if (m === 0) continue;
    const y = cy - m * pxPerM;
    if (y < 70 || y > height - 70) continue;
    ctx.fillText(`${m}`, cx - 16, y);
  }

  // Origin O and axis titles
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 38px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('O', cx - 14, cy + 12);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText('x / m', width - 54, cy - 16);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('y / m', cx + 18, 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Dedicated 1:1 aspect ratio engraved dark anodized nameplate texture.
 * Contains ONLY the apparatus title (no formulas or parameters).
 */
export function createDualChargeNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1400;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.38)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('等量点电荷场强电势仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
