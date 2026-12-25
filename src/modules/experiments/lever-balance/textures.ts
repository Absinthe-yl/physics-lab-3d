import * as THREE from 'three';

/**
 * Generates an ultra-crisp 4K calibrated birch/ivory ruler texture for the lever beam.
 * Beam span is 54 cm total, graduated symmetrically from 25 cm (left) to 25 cm (right).
 */
export function createBeamScaleTexture(anisotropy = 16): THREE.CanvasTexture {
  const width = 4096;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Clean warm satin ivory-birch lab finish (high contrast for ink markings)
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#f7f2e7');
  bg.addColorStop(0.5, '#f2ead8');
  bg.addColorStop(1, '#e8dcc4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Delicate fine wood grain
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const y = (i / 90) * height;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(130, 100, 58, 0.035)' : 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(width * 0.33, y + 5, width * 0.66, y - 5, width, y);
    ctx.stroke();
  }
  ctx.restore();

  // Crisp precision hairline edge framing
  ctx.strokeStyle = 'rgba(100, 78, 48, 0.32)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  // Subtle horizontal datum line separating upper cm scale and lower hole row
  ctx.strokeStyle = 'rgba(100, 78, 48, 0.16)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(24, 240);
  ctx.lineTo(width - 24, 240);
  ctx.stroke();

  const pxPerCm = width / 54;
  const centerX = width / 2;

  for (let halfCm = -50; halfCm <= 50; halfCm++) {
    const cm = halfCm * 0.5;
    const absCm = Math.abs(cm);
    const x = centerX + cm * pxPerCm;

    const isZero = halfCm === 0;
    const isFiveCm = halfCm % 10 === 0; // 5, 10, 15, 20, 25
    const isMajor25 = halfCm % 5 === 0; // every 2.5 cm
    const isIntegerCm = halfCm % 2 === 0;

    let tickLen = 46;
    let lineW = 3.5;
    let color = 'rgba(30, 25, 18, 0.45)';

    if (isZero) {
      tickLen = 132;
      lineW = 9;
      color = '#be123c';
    } else if (isFiveCm) {
      tickLen = 104;
      lineW = 6.5;
      color = '#111827';
    } else if (isMajor25) {
      tickLen = 84;
      lineW = 5;
      color = '#1f2937';
    } else if (isIntegerCm) {
      tickLen = 62;
      lineW = 4;
      color = 'rgba(17, 24, 39, 0.72)';
    }

    // Upper cm scale ticks
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.moveTo(x, 14);
    ctx.lineTo(x, 14 + tickLen);
    ctx.stroke();

    // Lower matching registration ticks
    if (isMajor25 || isZero) {
      ctx.beginPath();
      ctx.moveTo(x, height - 14);
      ctx.lineTo(x, height - 14 - (isZero ? 84 : 48));
      ctx.stroke();
    }

    // Crisp legible numbers
    if (isMajor25 && !isZero) {
      ctx.fillStyle = isFiveCm ? '#0f172a' : '#334155';
      ctx.font = isFiveCm
        ? '700 62px -apple-system, "SF Pro Display", "Segoe UI", sans-serif'
        : '600 44px -apple-system, "SF Pro Text", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const label = Number.isInteger(absCm) ? String(absCm) : absCm.toFixed(1);
      ctx.fillText(label, x, isFiveCm ? 128 : 138);

      // Machined recessed peg hole with brass grommet ring
      const holeIdx = Math.round(absCm / 2.5);
      const holeY = 308;
      ctx.beginPath();
      ctx.arc(x, holeY, 24, 0, Math.PI * 2);
      ctx.fillStyle = '#3b2f21';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#c49f54';
      ctx.stroke();

      // Subtle inner specular shadow
      ctx.beginPath();
      ctx.arc(x, holeY - 3, 18, Math.PI * 1.1, Math.PI * 1.9);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.font = '700 46px -apple-system, "SF Pro Text", "Segoe UI", sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText(String(holeIdx), x, 354);
    }
  }

  // Unit labels
  ctx.fillStyle = '#475569';
  ctx.font = '700 42px -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('cm', 30, 140);
  ctx.textAlign = 'right';
  ctx.fillText('cm', width - 30, 140);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates an ultra-sharp 2K Swiss-instrument circular protractor dial.
 * 0° sits cleanly at 12 o'clock with high-contrast 5° / 10° / 20° ticks and large legible numerals.
 */
export function createProtractorDialTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.465;

  // Satin silver-porcelain dial face
  const grad = ctx.createRadialGradient(cx, cy - 180, 80, cx, cy, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.78, '#f1f3f7');
  grad.addColorStop(1, '#dde2eb');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Precision double outer chapter rings
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.945, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
  ctx.stroke();

  // Fine hairline horizontal level & vertical plumb reference lines
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.24)';
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 14]);
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.88, cy);
  ctx.lineTo(cx + r * 0.88, cy);
  ctx.moveTo(cx, cy - r * 0.88);
  ctx.lineTo(cx, cy + r * 0.88);
  ctx.stroke();
  ctx.setLineDash([]);

  // Highlighted top working arc band (-20° to +20°)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.935, ((-20 - 90) * Math.PI) / 180, ((20 - 90) * Math.PI) / 180);
  ctx.arc(cx, cy, r * 0.79, ((20 - 90) * Math.PI) / 180, ((-20 - 90) * Math.PI) / 180, true);
  ctx.closePath();
  ctx.fillStyle = 'rgba(190, 18, 60, 0.045)';
  ctx.fill();
  ctx.restore();

  // Swiss-instrument crisp degree ticks spanning -45° to +45° (0° straight up)
  for (let deg = -45; deg <= 45; deg++) {
    const rad = ((deg - 90) * Math.PI) / 180;
    const isZero = deg === 0;
    const isFifteen = deg % 15 === 0;
    const isFive = deg % 5 === 0;

    const innerR = isZero
      ? r * 0.76
      : isFifteen
        ? r * 0.78
        : isFive
          ? r * 0.83
          : r * 0.875;
    const outerR = r * 0.935;

    ctx.strokeStyle = isZero
      ? '#be123c'
      : isFifteen
        ? '#0f172a'
        : isFive
          ? '#334155'
          : 'rgba(51, 65, 85, 0.48)';
    ctx.lineWidth = isZero ? 12 : isFifteen ? 9 : isFive ? 6 : 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * innerR, cy + Math.sin(rad) * innerR);
    ctx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
    ctx.stroke();

    // Generously spaced tangential numerals at -45°, -30°, -15°, 0°, 15°, 30°, 45°
    if (isFifteen) {
      const textR = r * 0.655;
      ctx.save();
      ctx.translate(cx + Math.cos(rad) * textR, cy + Math.sin(rad) * textR);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.fillStyle = isZero ? '#be123c' : '#1e293b';
      ctx.font = isZero
        ? '700 66px -apple-system, "SF Pro Display", sans-serif'
        : '600 58px -apple-system, "SF Pro Display", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isZero ? '0°' : `${Math.abs(deg)}°`, 0, 0);
      ctx.restore();
    }
  }

  // Crisp crimson zero-index triangle at outer 12 o'clock bezel edge
  ctx.fillStyle = '#be123c';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.935);
  ctx.lineTo(cx - 20, cy - r * 0.985);
  ctx.lineTo(cx + 20, cy - r * 0.985);
  ctx.closePath();
  ctx.fill();

  // Subtle horizontal 90° reference notches on left and right
  for (const deg of [-90, 90]) {
    const rad = ((deg - 90) * Math.PI) / 180;
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r * 0.86, cy + Math.sin(rad) * r * 0.86);
    ctx.lineTo(cx + Math.cos(rad) * r * 0.945, cy + Math.sin(rad) * r * 0.945);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates an anodized aluminum engraved nameplate texture ("杠杆平衡").
 */
export function createNameplateTexture(
  title = '杠杆平衡',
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
  ctx.font = '600 108px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, width / 2, height / 2 + 4);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/**
 * Generates a razor-sharp tray front label texture.
 */
export function createTrayLabelTexture(
  text: string,
  accentColor: string,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = 192;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, 0, width, 10);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 76px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2 + 4);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/**
 * Generates a high-DPI brushed steel wrap texture for each 50 g weight.
 */
export function createWeightBandTexture(anisotropy = 16): THREE.CanvasTexture {
  const width = 1024;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#d2d8e0');
  grad.addColorStop(0.5, '#bcc4d0');
  grad.addColorStop(1, '#a2acb9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 28);
  ctx.lineTo(width, 28);
  ctx.moveTo(0, height - 28);
  ctx.lineTo(width, height - 28);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 84px -apple-system, "SF Pro Display", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // u = 0.5 faces directly +Z (front camera) on Three.js CylinderGeometry
  ctx.fillText('50 g', width * 0.5, height / 2 + 4);
  ctx.fillText('50 g', width * 0.0, height / 2 + 4);
  ctx.fillText('50 g', width * 1.0, height / 2 + 4);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}
