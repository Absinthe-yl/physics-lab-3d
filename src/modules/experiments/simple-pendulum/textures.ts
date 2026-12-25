import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Engraved dark anodized base nameplate texture with strict 1:1 pixel-to-world aspect ratio.
 * Displays ONLY the apparatus title ("单摆实验仪") with zero formulas or parameters.
 */
export function createPendulumNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1200;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#232b38');
  grad.addColorStop(1, '#181e28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('单摆实验仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K precision vertical graduated ruler texture (0.00 m to 1.20 m) with STRICT 1:1 aspect ratio.
 * 0.00 m aligns at topMarginWorld below top edge (matching suspension point O), reading downward.
 */
export function createVerticalRulerTexture(
  worldW: number,
  worldH: number,
  maxLengthM: number,
  worldScale: number,
  topMarginWorld: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 4096;
  const width = Math.max(128, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Satin brushed ivory-aluminum scale face
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#e5e7eb');
  grad.addColorStop(0.2, '#f8fafc');
  grad.addColorStop(0.85, '#f1f5f9');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Crisp subtle edge border
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const pxPerWorld = height / worldH;
  const zeroY = topMarginWorld * pxPerWorld;
  const pxPerM = worldScale * pxPerWorld;

  // Ticks on the RIGHT edge of the ruler (facing toward the pendulum wire!)
  const totalCm = Math.round(maxLengthM * 100);
  for (let cm = 0; cm <= totalCm; cm++) {
    const y = zeroY + (cm / 100) * pxPerM;
    if (y < 12 || y > height - 12) continue;

    const isMajor = cm % 10 === 0; // every 0.10 m
    const isMid = cm % 5 === 0 && !isMajor; // every 0.05 m

    const tickLen = isMajor ? width * 0.34 : isMid ? width * 0.23 : width * 0.13;
    ctx.strokeStyle = cm === 0 ? '#be123c' : isMajor ? '#0f172a' : 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = isMajor ? 5.5 : isMid ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(width - 4, y);
    ctx.lineTo(width - 4 - tickLen, y);
    ctx.stroke();

    if (isMajor) {
      const mVal = cm / 100;
      ctx.fillStyle = cm === 0 ? '#be123c' : '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.23)}px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(mVal.toFixed(1), width - 14 - tickLen, y + 1);
    }
  }

  // Unit header near top-left
  ctx.fillStyle = '#475569';
  ctx.font = `700 ${Math.round(width * 0.18)}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('m', 18, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K translucent optical acrylic protractor arc (-15° to +15°) mounted behind suspension point O.
 * Exact 1:1 pixel-to-world aspect ratio so degree labels are crisp and undistorted.
 * Pivot O maps to (width / 2, topOffsetPx) in canvas space.
 */
export function createProtractorTexture(
  worldW: number,
  worldH: number,
  arcRadiusWorld: number,
  pivotFromTopWorld: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  const pxPerWorld = width / worldW;
  const cx = width / 2;
  const cy = pivotFromTopWorld * pxPerWorld;
  const outerR = arcRadiusWorld * pxPerWorld;
  const innerR = outerR * 0.68;

  const spanDeg = 18; // acrylic fan spans -18° to +18°, graduated -15° to +15°
  const startAngle = Math.PI / 2 - (spanDeg * Math.PI) / 180;
  const endAngle = Math.PI / 2 + (spanDeg * Math.PI) / 180;

  // Translucent frosted optical acrylic sector
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, startAngle, endAngle, false);
  ctx.arc(cx, cy, innerR, endAngle, startAngle, true);
  ctx.closePath();

  const fillGrad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
  fillGrad.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
  fillGrad.addColorStop(0.7, 'rgba(241, 245, 249, 0.72)');
  fillGrad.addColorStop(1, 'rgba(226, 232, 240, 0.84)');
  ctx.fillStyle = fillGrad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(51, 65, 85, 0.36)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // Subtle side spokes connecting inner arc back toward pivot
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.16)';
  ctx.lineWidth = 3;
  for (const deg of [-spanDeg, spanDeg]) {
    const rad = (deg * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(rad) * innerR, cy + Math.cos(rad) * innerR);
    ctx.stroke();
  }

  // Degree graduations from -15° to +15° (0° straight down)
  for (let deg = -15; deg <= 15; deg++) {
    const rad = (deg * Math.PI) / 180;
    const isZero = deg === 0;
    const isMajor = deg % 5 === 0;
    const tickLen = isZero ? outerR * 0.11 : isMajor ? outerR * 0.085 : outerR * 0.048;

    const x1 = cx + Math.sin(rad) * (outerR - 6);
    const y1 = cy + Math.cos(rad) * (outerR - 6);
    const x2 = cx + Math.sin(rad) * (outerR - 6 - tickLen);
    const y2 = cy + Math.cos(rad) * (outerR - 6 - tickLen);

    ctx.strokeStyle = isZero ? '#be123c' : isMajor ? '#0f172a' : 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = isZero ? 5.5 : isMajor ? 4.2 : 2.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (isMajor) {
      const labelR = outerR - tickLen - 46;
      const lx = cx + Math.sin(rad) * labelR;
      const ly = cy + Math.cos(rad) * labelR;

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(-rad);
      ctx.fillStyle = isZero ? '#be123c' : '#0f172a';
      ctx.font = `700 44px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = deg === 0 ? '0°' : `${Math.abs(deg)}°`;
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
