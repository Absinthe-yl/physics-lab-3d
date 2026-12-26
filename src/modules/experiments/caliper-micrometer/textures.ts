import * as THREE from 'three';
import { VernierDivisions } from './physics';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dedicated 1:1 aspect-ratio engraved dark anodized nameplate texture.
 * Strictly displays ONLY the model title (no parameters, no formulas, no middle dots).
 */
export function createInstrumentNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1600;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = Math.max(4, Math.round(height * 0.028));
  const pad = Math.round(height * 0.08);
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('游标卡尺与螺旋测微器', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K main beam scale texture for vernier caliper with exact 1:1 pixel-to-world aspect ratio.
 * Ticks are drawn along the bottom edge so they meet the sliding vernier ticks edge-to-edge.
 */
export function createCaliperMainScaleTexture(
  worldW: number,
  worldH: number,
  zeroOffsetWorldFromLeft: number,
  mmToWorld: number,
  maxMm = 60,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Brushed satin stainless steel gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#eef2f6');
  grad.addColorStop(0.45, '#e2e8f0');
  grad.addColorStop(0.85, '#d5dde7');
  grad.addColorStop(1, '#c8d2df');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal brushed-metal grain lines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  for (let y = 0; y < height; y += 6) {
    ctx.fillRect(0, y, width, 1.5);
  }
  ctx.fillStyle = 'rgba(15, 23, 42, 0.035)';
  for (let y = 3; y < height; y += 6) {
    ctx.fillRect(0, y, width, 1.5);
  }

  // Crisp top and bottom bevel hairlines
  ctx.fillStyle = 'rgba(71, 85, 105, 0.22)';
  ctx.fillRect(0, 0, width, 4);
  ctx.fillRect(0, height - 4, width, 4);

  const pxPerWorld = width / worldW;
  const zeroPx = zeroOffsetWorldFromLeft * pxPerWorld;
  const pxPerMm = mmToWorld * pxPerWorld;

  // Draw 0..maxMm ticks upward from bottom edge
  for (let mm = 0; mm <= maxMm; mm++) {
    const x = zeroPx + mm * pxPerMm;
    const isCm = mm % 10 === 0;
    const isHalfCm = mm % 5 === 0 && !isCm;

    const tickH = isCm
      ? height * 0.44
      : isHalfCm
        ? height * 0.34
        : height * 0.24;

    ctx.strokeStyle = isCm ? '#0f172a' : '#1e293b';
    ctx.lineWidth = isCm ? 5.2 : isHalfCm ? 4.0 : 3.0;
    ctx.beginPath();
    ctx.moveTo(x, height);
    ctx.lineTo(x, height - tickH);
    ctx.stroke();

    if (isCm) {
      const cmVal = mm / 10;
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.34)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(cmVal), x, height - tickH - Math.round(height * 0.08));
    }
  }

  // Subtle unit engraving on right end
  const unitX = zeroPx + (maxMm + 2.2) * pxPerMm;
  if (unitX < width - 60) {
    ctx.fillStyle = '#334155';
    ctx.font = `600 ${Math.round(height * 0.26)}px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('cm', unitX, height * 0.34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * High-DPI vernier scale plate texture with exact 1:1 pixel-to-world aspect ratio.
 * Ticks are drawn along the top edge so they meet the main beam bottom ticks edge-to-edge.
 */
export function createVernierScaleTexture(
  divisions: VernierDivisions,
  worldW: number,
  worldH: number,
  zeroOffsetWorldFromLeft: number,
  mmToWorld: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = divisions === 50 ? 4096 : divisions === 20 ? 2560 : 2048;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Slightly warmer satin steel finish to distinguish vernier jaw from main beam
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.28, '#e8edf4');
  grad.addColorStop(1, '#cfd8e4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(51, 65, 85, 0.24)';
  ctx.fillRect(0, 0, width, 4);
  ctx.fillRect(0, height - 4, width, 4);

  const pxPerWorld = width / worldW;
  const zeroPx = zeroOffsetWorldFromLeft * pxPerWorld;
  const vernierPitchMm = (divisions - 1) / divisions;
  const pxPerVernierTick = vernierPitchMm * mmToWorld * pxPerWorld;

  const majorStep = divisions === 50 ? 10 : 5;
  const midStep = divisions === 50 ? 5 : divisions === 20 ? 1 : 1;

  for (let i = 0; i <= divisions; i++) {
    const x = zeroPx + i * pxPerVernierTick;
    const isZero = i === 0;
    const isMajor = i % majorStep === 0;
    const isMid = !isMajor && divisions === 50 && i % midStep === 0;

    const tickH = isMajor
      ? height * 0.44
      : isMid
        ? height * 0.34
        : height * 0.26;

    ctx.strokeStyle = isZero ? '#b91c1c' : isMajor ? '#0f172a' : '#1e293b';
    ctx.lineWidth = isZero
      ? Math.max(4.5, width * 0.0018)
      : isMajor
        ? Math.max(3.8, width * 0.0015)
        : Math.max(2.6, width * 0.0011);

    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, tickH);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = isZero ? '#b91c1c' : '#0f172a';
      const fontSize = Math.round(height * (divisions === 50 ? 0.30 : 0.33));
      ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(String(i), x, tickH + Math.round(height * 0.06));
    }
  }

  // Small precision engraving tucked cleanly at bottom-left under the vernier beam
  const precText = `${(1 / divisions).toFixed(divisions === 10 ? 1 : 2)} mm`;
  ctx.fillStyle = '#475569';
  ctx.font = `600 ${Math.round(height * 0.18)}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(precText, Math.round(height * 0.24), height - Math.round(height * 0.06));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K fixed sleeve cylindrical texture for micrometer with exact (2πr : H) aspect ratio.
 * Designed for a horizontal CylinderGeometry (rotation.z = -π/2, thetaStart = π):
 * - u = 0.5 (x = width/2) faces +Z (horizontal datum line)
 * - u < 0.5 (x < width/2) is ABOVE the datum line (integer mm ticks 0..12)
 * - u > 0.5 (x > width/2) is BELOW the datum line (0.5 mm half-millimeter ticks)
 * - v = 0 (y = height) is LEFT end; v = 1 (y = 0) is RIGHT end
 */
export function createMicrometerSleeveTexture(
  radiusWorld: number,
  lengthWorld: number,
  zeroOffsetWorldFromLeft: number,
  mmToWorld: number,
  maxMm = 12,
  anisotropy = 16
): THREE.CanvasTexture {
  const circumference = 2 * Math.PI * radiusWorld;
  const height = 2048;
  const width = Math.max(512, Math.round((height * circumference) / lengthWorld));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Satin chrome sleeve finish (highlight centered at u = 0.5 facing +Z)
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#94a3b8');
  grad.addColorStop(0.25, '#cbd5e1');
  grad.addColorStop(0.5, '#f1f5f9');
  grad.addColorStop(0.75, '#cbd5e1');
  grad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const datumX = width * 0.5;
  const pxPerWorld = height / lengthWorld;
  // v = 0 is bottom of canvas (y = height), v = 1 is top of canvas (y = 0)
  const worldToCanvasY = (offsetFromLeft: number) =>
    height - offsetFromLeft * pxPerWorld;

  const yStart = worldToCanvasY(zeroOffsetWorldFromLeft - 0.12);
  const yEnd = worldToCanvasY(zeroOffsetWorldFromLeft + (maxMm + 0.6) * mmToWorld);

  // Horizontal datum line (vertical line in canvas space at x = datumX)
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(datumX, yStart);
  ctx.lineTo(datumX, yEnd);
  ctx.stroke();

  const upperLongLen = width * 0.115;
  const upperShortLen = width * 0.082;
  const lowerHalfLen = width * 0.085;

  // Draw upper integer mm ticks (x < datumX => above datum line in 3D)
  for (let mm = 0; mm <= maxMm; mm++) {
    const y = worldToCanvasY(zeroOffsetWorldFromLeft + mm * mmToWorld);
    const isFive = mm % 5 === 0;
    const len = isFive ? upperLongLen : upperShortLen;

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = isFive ? 6.5 : 4.8;
    ctx.beginPath();
    ctx.moveTo(datumX, y);
    ctx.lineTo(datumX - len, y);
    ctx.stroke();

    if (isFive) {
      ctx.save();
      ctx.translate(datumX - len - width * 0.055, y);
      // Rotate -90 deg so text reads left-to-right along +v (world +X) with upright top along -u (world +Y)
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.072)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(mm), 0, 0);
      ctx.restore();
    }
  }

  // Draw lower 0.5 mm half-millimeter ticks (x > datumX => below datum line in 3D)
  for (let mm = 0; mm < maxMm; mm++) {
    const y = worldToCanvasY(zeroOffsetWorldFromLeft + (mm + 0.5) * mmToWorld);
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.moveTo(datumX, y);
    ctx.lineTo(datumX + lowerHalfLen, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K rotating thimble cylindrical texture with exact (2πr : H) aspect ratio.
 * Designed for horizontal CylinderGeometry (rotation.z = -π/2, thetaStart = π):
 * - Division 0 sits at u = 0.5 (facing +Z datum line when rotation.x = 0)
 * - Higher divisions (5, 10, 15, ...) sit at u < 0.5 (ABOVE datum line in 3D)
 * - Ticks start at the LEFT edge (v = 0, canvas y = height) and extend right
 */
export function createMicrometerThimbleTexture(
  radiusWorld: number,
  lengthWorld: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const circumference = 2 * Math.PI * radiusWorld;
  const width = 2048;
  const height = Math.max(512, Math.round((width * lengthWorld) / circumference));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Satin brushed chrome body + knurled grip zone on the right half
  ctx.fillStyle = '#e5ebf2';
  ctx.fillRect(0, 0, width, height);

  // Subtle bevel shade near left edge (canvas bottom)
  const edgeGrad = ctx.createLinearGradient(0, height, 0, height * 0.65);
  edgeGrad.addColorStop(0, '#cfd8e4');
  edgeGrad.addColorStop(0.35, '#e7edf4');
  edgeGrad.addColorStop(1, '#eef2f7');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, height * 0.65, width, height * 0.35);

  // Knurled grip band on right half of thimble (canvas y = 0 .. height * 0.42)
  const knurlBottom = Math.round(height * 0.42);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, width, knurlBottom);
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.28)';
  ctx.lineWidth = 3;
  const step = 28;
  for (let x = -knurlBottom; x < width + knurlBottom; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + knurlBottom, knurlBottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + knurlBottom, 0);
    ctx.lineTo(x, knurlBottom);
    ctx.stroke();
  }
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, knurlBottom - 4, width, 6);

  // 50 divisions around circumference: division i at u = (0.5 - i / 50 + 1) % 1
  const majorTickH = height * 0.24;
  const minorTickH = height * 0.145;

  for (let i = 0; i < 50; i++) {
    const u = (0.5 - i / 50 + 1) % 1;
    const x = u * width;
    const isMajor = i % 5 === 0;
    const tickH = isMajor ? majorTickH : minorTickH;

    ctx.strokeStyle = i === 0 ? '#b91c1c' : '#0f172a';
    ctx.lineWidth = isMajor ? 5.5 : 3.6;
    ctx.beginPath();
    ctx.moveTo(x, height);
    ctx.lineTo(x, height - tickH);
    ctx.stroke();

    if (isMajor) {
      ctx.save();
      ctx.translate(x, height - tickH - height * 0.085);
      // Rotate -90 deg so numbers read horizontally left-to-right on the front face
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = i === 0 ? '#b91c1c' : '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.025)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i), 0, 0);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
