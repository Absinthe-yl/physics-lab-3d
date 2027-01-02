import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Draws the high-DPI white optical drawing paper onto a 2D canvas whose aspect ratio
 * strictly matches worldW / worldH (1:1 text and circle fidelity).
 * Mapped onto PlaneGeometry(worldW, worldH) rotated -PI/2 around X:
 * - Canvas x: 0 -> -worldW/2, width -> +worldW/2
 * - Canvas y: 0 -> -worldH/2 (-Z), height -> +worldH/2 (+Z)
 */
export function drawOpticalPaperCanvas(
  canvas: HTMLCanvasElement,
  worldW: number,
  worldH: number,
  halfDWorld: number,
  originXWorld: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;
  const pxPerWorldX = W / worldW;
  const pxPerWorldZ = H / worldH;

  const toCanvasX = (wx: number) => (wx + worldW / 2) * pxPerWorldX;
  const toCanvasY = (wz: number) => (wz + worldH / 2) * pxPerWorldZ;

  // Clean warm-white laboratory drawing paper
  ctx.fillStyle = '#fcfcfd';
  ctx.fillRect(0, 0, W, H);

  // Subtle millimeter-style engineering grid (0.5 world unit minor, 1.0 major)
  ctx.save();
  const step = 0.5;
  for (let wx = -Math.floor(worldW / 2); wx <= Math.floor(worldW / 2); wx += step) {
    const x = toCanvasX(wx);
    const isMajor = Math.abs(wx - Math.round(wx)) < 0.01;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.strokeStyle = isMajor ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = isMajor ? 1.5 : 1;
    ctx.stroke();
  }
  for (let wz = -Math.floor(worldH / 2); wz <= Math.floor(worldH / 2); wz += step) {
    const y = toCanvasY(wz);
    const isMajor = Math.abs(wz - Math.round(wz)) < 0.01;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.strokeStyle = isMajor ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = isMajor ? 1.5 : 1;
    ctx.stroke();
  }
  ctx.restore();

  // Subtle paper border frame
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  const yUpper = toCanvasY(-halfDWorld);
  const yLower = toCanvasY(halfDWorld);
  const ox = toCanvasX(originXWorld);

  // Subtle cyan footprint tint for glass brick placement area
  const glassLeft = toCanvasX(-3.8);
  const glassRight = toCanvasX(3.8);
  ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
  ctx.fillRect(glassLeft, yUpper, glassRight - glassLeft, yLower - yUpper);

  // Upper boundary aa' and lower boundary bb' (crisp graphite pencil lines)
  ctx.save();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.lineWidth = 4;
  const lineLeft = toCanvasX(-4.65);
  const lineRight = toCanvasX(4.65);

  ctx.beginPath();
  ctx.moveTo(lineLeft, yUpper);
  ctx.lineTo(lineRight, yUpper);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(lineLeft, yLower);
  ctx.lineTo(lineRight, yLower);
  ctx.stroke();

  // Boundary labels a, a', b, b'
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 42px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('a', lineLeft - 28, yUpper);
  ctx.fillText("a'", lineRight + 32, yUpper);
  ctx.fillText('b', lineLeft - 28, yLower);
  ctx.fillText("b'", lineRight + 32, yLower);

  // Normal line NN' passing through incidence point O
  ctx.setLineDash([18, 13]);
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.56)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(ox, toCanvasY(-3.55));
  ctx.lineTo(ox, toCanvasY(3.55));
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#1e293b';
  ctx.font = `700 40px ${FONT_STACK}`;
  ctx.fillText('N', ox + 36, toCanvasY(-3.38));
  ctx.fillText("N'", ox + 42, toCanvasY(3.38));

  // Crisp protractor arc around O on the incident side (-X, -Z quadrant, 0° to 75°)
  const arcR = 1.65 * pxPerWorldX;
  ctx.beginPath();
  // Angle 0° is along -Z (canvas -PI/2), going counter-clockwise toward -X (-PI)
  ctx.arc(ox, yUpper, arcR, -Math.PI * 0.5 - (75 * Math.PI) / 180, -Math.PI * 0.5);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Protractor ticks (every 5°) and crisp labels (15°, 30°, 45°, 60°, 75°)
  for (let deg = 0; deg <= 75; deg += 5) {
    const rad = -Math.PI / 2 - (deg * Math.PI) / 180;
    const isMajor = deg % 15 === 0;
    const tickLen = isMajor ? 28 : 14;
    const r0 = arcR - tickLen;
    const r1 = arcR;

    ctx.beginPath();
    ctx.moveTo(ox + Math.cos(rad) * r0, yUpper + Math.sin(rad) * r0);
    ctx.lineTo(ox + Math.cos(rad) * r1, yUpper + Math.sin(rad) * r1);
    ctx.strokeStyle = isMajor ? 'rgba(15, 23, 42, 0.72)' : 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = isMajor ? 3.2 : 2;
    ctx.stroke();

    if (isMajor && deg > 0) {
      const lr = arcR - 54;
      ctx.fillStyle = '#334155';
      ctx.font = `600 28px ${FONT_STACK}`;
      ctx.fillText(`${deg}°`, ox + Math.cos(rad) * lr, yUpper + Math.sin(rad) * lr);
    }
  }

  // Incidence point O marker
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(ox, yUpper, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `700 38px ${FONT_STACK}`;
  ctx.fillText('O', ox + 32, yUpper - 30);

  // Subtle textbook watermark inside glass footprint
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.font = `600 34px ${FONT_STACK}`;
  ctx.fillText('平行玻璃砖', toCanvasX(-2.45), toCanvasY(0));
  ctx.restore();
}

export function createDrawingPaperTexture(
  worldW: number,
  worldH: number,
  halfDWorld: number,
  originXWorld: number,
  anisotropy = 16
): { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } {
  const width = 2048;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  drawOpticalPaperCanvas(canvas, worldW, worldH, halfDWorld, originXWorld);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return { canvas, texture };
}

/**
 * Subtle warm birch laboratory drawing board wood texture (exact 1:1 aspect ratio).
 */
export function createWoodBoardTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#e6cfb2');
  grad.addColorStop(0.5, '#dfc4a2');
  grad.addColorStop(1, '#d7b892');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Soft natural wood grain lines
  ctx.strokeStyle = 'rgba(139, 98, 56, 0.08)';
  for (let y = 0; y < height; y += 7) {
    ctx.lineWidth = 1 + (y % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= width; x += 64) {
      const wave = Math.sin(x * 0.008 + y * 0.04) * 3.5;
      ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Dedicated 1:1 aspect ratio engraved nameplate texture.
 * Strictly displays ONLY the apparatus title (no formulas or parameters).
 */
export function createNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1280;
  const height = Math.max(120, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e2430';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('平行玻璃砖测折射率实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
