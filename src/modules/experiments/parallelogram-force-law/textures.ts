import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dedicated 1:1 aspect-ratio engraved dark anodized nameplate texture.
 * Strictly displays ONLY the instrument title (no formulas or parameters).
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1280;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f2631';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('力的平行四边形定则实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Warm birch laboratory wood board texture (1:1 world aspect ratio).
 */
export function createWoodBoardTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1536;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, '#e6cfa8');
  baseGrad.addColorStop(0.5, '#dfc396');
  baseGrad.addColorStop(1, '#d6b685');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal birch grain streaks
  for (let i = 0; i < 160; i++) {
    const y = (i / 160) * height + ((i * 37) % 11) - 5;
    const alpha = 0.045 + ((i * 19) % 10) * 0.005;
    ctx.strokeStyle = i % 2 === 0 ? `rgba(133, 94, 48, ${alpha})` : `rgba(255, 245, 224, ${alpha})`;
    ctx.lineWidth = 1.5 + (i % 4);
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= width; x += 128) {
      const wave = Math.sin(x * 0.004 + i * 0.7) * 5;
      ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  // Subtle recessed border frame
  ctx.strokeStyle = 'rgba(110, 74, 34, 0.22)';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp white laboratory drawing paper with subtle millimeter grid,
 * thumbtack P marker, knot target O crosshair, and PO dotted reference axis.
 * Strict 1:1 aspect ratio matching the 3D paper plane.
 */
export function createDrawingPaperTexture(
  worldW: number,
  worldD: number,
  paperCenterZ: number,
  pWorldZ: number,
  oWorldZ: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.round((width * worldD) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Warm crisp lab drawing paper
  ctx.fillStyle = '#fcfcfd';
  ctx.fillRect(0, 0, width, height);

  const worldToCanvasX = (wx: number) => ((wx + worldW / 2) / worldW) * width;
  const worldToCanvasY = (wz: number) => ((wz - (paperCenterZ - worldD / 2)) / worldD) * height;

  const pxPerUnit = width / worldW;

  // Fine engineering grid (every 0.5 world unit = ~1 N grid feel)
  const stepMinor = 0.24 * pxPerUnit;
  const stepMajor = 0.48 * pxPerUnit; // matches 1.0 N = 0.48 world units!
  const ox = worldToCanvasX(0);
  const oy = worldToCanvasY(oWorldZ);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1.2;
  for (let x = ox % stepMinor; x < width; x += stepMinor) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = oy % stepMinor; y < height; y += stepMinor) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(100, 116, 139, 0.22)';
  ctx.lineWidth = 1.8;
  for (let x = ox % stepMajor; x < width; x += stepMajor) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = oy % stepMajor; y < height; y += stepMajor) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Border rule on the paper
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // PO reference axis (dashed vertical line through P and O)
  const py = worldToCanvasY(pWorldZ);
  ctx.save();
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.42)';
  ctx.lineWidth = 3.2;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(ox, py);
  ctx.lineTo(ox, height - 70);
  ctx.stroke();
  ctx.restore();

  // Horizontal orthogonal guide through O (for Q11 perpendicular reference)
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([8, 10]);
  ctx.beginPath();
  ctx.moveTo(ox - 540, oy);
  ctx.lineTo(ox + 540, oy);
  ctx.stroke();
  ctx.restore();

  // Target knot O crosshair
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(ox, oy, 22, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp paper labels P and O
  ctx.fillStyle = '#334155';
  ctx.font = `700 44px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('P', ox + 36, py - 4);
  ctx.fillText('O', ox - 64, oy - 34);

  // Scale legend in bottom-left corner of white paper (1 grid = 1.0 N)
  const legendX = 84;
  const legendY = height - 86;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(legendX, legendY);
  ctx.lineTo(legendX + stepMajor, legendY);
  ctx.moveTo(legendX, legendY - 12);
  ctx.lineTo(legendX, legendY + 12);
  ctx.moveTo(legendX + stepMajor, legendY - 12);
  ctx.lineTo(legendX + stepMajor, legendY + 12);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = `600 32px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.fillText('1.0 N', legendX + stepMajor / 2, legendY - 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export const DYN_SCALE_U_ZERO = 0.85;
export const DYN_SCALE_U_FIVE = 0.15;

/**
 * High-DPI 1:1 aspect-ratio 0–5.0 N spring dynamometer graduated scale plate.
 * Canvas y = u * height maps cleanly to local z on the dynamometer top face:
 *   u = 0.85 (handle end) -> 0 N
 *   u = 0.15 (hook end)   -> 5 N
 */
export function createDynamometerScaleTexture(
  worldW: number,
  worldL: number,
  label: string,
  accentHex: string,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 1600;
  const width = Math.max(192, Math.round((height * worldW) / worldL));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Matte ivory-white precision scale face
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // Subtle side metallic borders
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 14, height);
  ctx.fillRect(width - 14, 0, 14, height);

  // Central pointer slot recess
  const slotW = Math.round(width * 0.16);
  const slotX = Math.round((width - slotW) / 2);
  const slotTop = Math.round(height * (DYN_SCALE_U_FIVE - 0.04));
  const slotBot = Math.round(height * (DYN_SCALE_U_ZERO + 0.04));
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(slotX, slotTop, slotW, slotBot - slotTop);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(slotX, slotTop, slotW, slotBot - slotTop);

  // Accent header strip near handle end (below 0 N)
  ctx.fillStyle = accentHex;
  ctx.fillRect(24, Math.round(height * 0.91), width - 48, Math.round(height * 0.065));

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(width * 0.16)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`测力计 ${label}`, width / 2, Math.round(height * 0.942));

  // Unit "N" near hook end (above 5 N)
  ctx.fillStyle = accentHex;
  ctx.font = `700 ${Math.round(width * 0.17)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', width / 2, Math.round(height * 0.062));

  // 0.0 to 5.0 N graduations (every 0.1 N)
  const yZero = height * DYN_SCALE_U_ZERO;
  const yFive = height * DYN_SCALE_U_FIVE;

  for (let tenths = 0; tenths <= 50; tenths++) {
    const val = tenths / 10;
    const y = yZero - (val / 5) * (yZero - yFive);
    const isMajor = tenths % 10 === 0;
    const isHalf = tenths % 5 === 0 && !isMajor;

    const tickLen = isMajor ? width * 0.16 : isHalf ? width * 0.11 : width * 0.065;
    ctx.strokeStyle = isMajor ? '#0f172a' : isHalf ? '#334155' : 'rgba(71, 85, 105, 0.58)';
    ctx.lineWidth = isMajor ? 6 : isHalf ? 4 : 2.5;

    // Left ticks (outward from central slot)
    ctx.beginPath();
    ctx.moveTo(slotX - 4, y);
    ctx.lineTo(slotX - 4 - tickLen, y);
    ctx.stroke();

    // Right ticks (outward from central slot)
    ctx.beginPath();
    ctx.moveTo(slotX + slotW + 4, y);
    ctx.lineTo(slotX + slotW + 4 + tickLen, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.145)}px ${FONT_STACK}`;
      ctx.textBaseline = 'middle';

      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(val)}`, slotX - 10 - tickLen, y + 1);

      ctx.textAlign = 'left';
      ctx.fillText(`${Math.round(val)}`, slotX + slotW + 10 + tickLen, y + 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
