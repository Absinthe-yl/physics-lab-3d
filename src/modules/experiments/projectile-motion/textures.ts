import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 4K precision laboratory coordinate grid backboard texture with exact 1:1
 * pixel-to-world aspect ratio. Crisp x (m) and y (m) graduations readable
 * directly from the default front camera without zooming.
 */
export function createCoordinateBoardTexture(
  worldW: number,
  worldH: number,
  maxXM: number,
  maxYM: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Matte architectural lab whiteboard backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#fbfcfe');
  bg.addColorStop(1, '#f3f6fa');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const pxPerM_X = width / maxXM;
  const pxPerM_Y = height / maxYM;

  // Sub-grid (0.25 m)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let xm = 0.25; xm < maxXM; xm += 0.25) {
    if (Math.abs(xm - Math.round(xm)) < 1e-4) continue;
    const x = xm * pxPerM_X;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let ym = 0.25; ym < maxYM; ym += 0.25) {
    if (Math.abs(ym - Math.round(ym)) < 1e-4) continue;
    const y = height - ym * pxPerM_Y;
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Half-meter intermediate lines (0.5 m)
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let xm = 0.5; xm < maxXM; xm += 1.0) {
    const x = xm * pxPerM_X;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let ym = 0.5; ym < maxYM; ym += 1.0) {
    const y = height - ym * pxPerM_Y;
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Major 1.0 m coordinate grid lines
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.42)';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  for (let xm = 1; xm <= Math.floor(maxXM); xm++) {
    const x = xm * pxPerM_X;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let ym = 1; ym <= Math.floor(maxYM); ym++) {
    const y = height - ym * pxPerM_Y;
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Bold primary X and Y axes along bottom and left edges
  const axisInset = 10;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 9;
  ctx.beginPath();
  // X axis
  ctx.moveTo(axisInset, height - axisInset);
  ctx.lineTo(width - 28, height - axisInset);
  // Y axis
  ctx.moveTo(axisInset, height - axisInset);
  ctx.lineTo(axisInset, 28);
  ctx.stroke();

  // Axis arrowheads
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(width - 12, height - axisInset);
  ctx.lineTo(width - 54, height - axisInset - 18);
  ctx.lineTo(width - 54, height - axisInset + 18);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(axisInset, 12);
  ctx.lineTo(axisInset - 18, 54);
  ctx.lineTo(axisInset + 18, 54);
  ctx.closePath();
  ctx.fill();

  // Tick marks & crisp readable numbers on X axis
  ctx.fillStyle = '#1e293b';
  ctx.font = `700 84px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (let xm = 1; xm <= Math.floor(maxXM); xm++) {
    const x = xm * pxPerM_X;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x, height - axisInset);
    ctx.lineTo(x, height - axisInset - 26);
    ctx.stroke();
    ctx.fillText(String(xm), x, height - axisInset - 36);
  }

  // Origin 0 label
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('0', axisInset + 28, height - axisInset - 36);

  // Tick marks & crisp readable numbers on Y axis
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let ym = 1; ym <= Math.floor(maxYM); ym++) {
    const y = height - ym * pxPerM_Y;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(axisInset, y);
    ctx.lineTo(axisInset + 26, y);
    ctx.stroke();
    ctx.fillText(String(ym), axisInset + 40, y);
  }

  // Axis unit titles: x (m) and y (m)
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 84px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText('x (m)', width - 48, height - axisInset - 148);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('y (m)', axisInset + 46, 36);

  // Subtle perimeter frame line
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, width - 6, height - 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Dedicated 1:1 aspect ratio dark anodized laboratory nameplate texture.
 * Strictly displays ONLY the apparatus name (no parameters or formulas).
 */
export function createNameplateTexture(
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

  ctx.fillStyle = '#1b2230';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('平抛与竖直上抛运动', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Calibrated vertical aluminum column scale strip (exact 1:1 aspect ratio).
 */
export function createColumnScaleTexture(
  worldW: number,
  worldH: number,
  maxHeightM: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 2048;
  const width = Math.max(96, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#dde4ee');
  grad.addColorStop(0.5, '#f1f5f9');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const pxPerM = height / maxHeightM;
  const steps = Math.floor(maxHeightM * 10);
  for (let i = 0; i <= steps; i++) {
    const hM = i * 0.1;
    const y = height - hM * pxPerM;
    const isMajor = i % 10 === 0;
    const isHalf = i % 5 === 0;
    const tickW = isMajor ? width * 0.5 : isHalf ? width * 0.36 : width * 0.22;

    ctx.strokeStyle = isMajor
      ? '#0f172a'
      : isHalf
        ? '#334155'
        : 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = isMajor ? 5 : isHalf ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(width - tickW, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
