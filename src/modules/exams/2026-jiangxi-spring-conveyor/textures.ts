import * as THREE from 'three';

const FONT_STACK = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * High-DPI front texture for the elevated platform with true aspect ratio matching L x H:
 * Shows top cm scale (0 to L), height dimension H, and engraved exam nameplate with 1:1 text proportions.
 */
export function createPlatformFrontTexture(
  L: number,
  H: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = Math.max(1200, Math.round((width * H) / Math.max(L, 0.15)));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Warm satin architectural anodized lab panel
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#f4f1ea');
  bg.addColorStop(0.55, '#ebe6dc');
  bg.addColorStop(1, '#dfd8ca');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle vertical brushed sheen
  for (let i = 0; i < 40; i++) {
    const x = (i / 40) * width;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.02)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  // Outer precision border
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.28)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  // Top ruler band (0 to L in cm)
  const bandH = 310;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
  ctx.fillRect(14, 14, width - 28, bandH);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(14, 14 + bandH);
  ctx.lineTo(width - 14, 14 + bandH);
  ctx.stroke();

  const totalCm = L * 100;
  const pxPerCm = width / totalCm;

  for (let cm = 0; cm <= Math.floor(totalCm); cm++) {
    const x = cm * pxPerCm;
    const isTen = cm % 10 === 0;
    const isFive = cm % 5 === 0;
    const tickH = isTen ? 88 : isFive ? 64 : 40;
    ctx.strokeStyle = isTen ? '#0f172a' : isFive ? '#334155' : 'rgba(51,65,85,0.48)';
    ctx.lineWidth = isTen ? 6 : isFive ? 4.5 : 3;
    ctx.beginPath();
    ctx.moveTo(x, 14);
    ctx.lineTo(x, 14 + tickH);
    ctx.stroke();

    if (isFive && cm > 0 && cm <= 25) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 54px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${cm}`, x, 114);
    }
  }

  // Crisp 1:1 L label
  ctx.fillStyle = '#1e293b';
  ctx.font = `700 62px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`L = ${(L * 100).toFixed(1)} cm`, width / 2, bandH - 54);

  // Centered height dimension indicator H
  const dimX = width / 2;
  const topY = bandH + 140;
  const botY = height - 620;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(dimX, topY);
  ctx.lineTo(dimX, botY);
  ctx.stroke();

  // Top arrowhead
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(dimX, topY - 12);
  ctx.lineTo(dimX - 24, topY + 42);
  ctx.lineTo(dimX + 24, topY + 42);
  ctx.closePath();
  ctx.fill();

  // Bottom arrowhead
  ctx.beginPath();
  ctx.moveTo(dimX, botY + 12);
  ctx.lineTo(dimX - 24, botY - 42);
  ctx.lineTo(dimX + 24, botY - 42);
  ctx.closePath();
  ctx.fill();

  // H pill cutout (1:1 proportions!)
  const midY = (topY + botY) / 2;
  ctx.fillStyle = '#ebe6dc';
  ctx.fillRect(dimX - 230, midY - 64, 460, 128);
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 76px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`H = ${H.toFixed(1)} m`, dimX, midY);

  // Clean engraved lab nameplate on lower panel with full official exam paper title
  const plateW = 900;
  const plateH = 260;
  const plateX = (width - plateW) / 2;
  const plateY = height - plateH - 140;
  ctx.fillStyle = '#1f2631';
  ctx.beginPath();
  ctx.roundRect(plateX, plateY, plateW, plateH, 26);
  ctx.fill();

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(plateX + 14, plateY + 14, plateW - 28, plateH - 28, 18);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 44px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('2026届江西省名校联盟', width / 2, plateY + 86);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 38px ${FONT_STACK}`;
  ctx.fillText('高三阶段性教学质量监测卷(一) 第15题', width / 2, plateY + 174);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Repeating industrial rubber conveyor belt texture with subtle chevron directional ribs.
 */
export function createConveyorBeltTexture(anisotropy = 16): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d3644';
  ctx.fillRect(0, 0, width, height);

  // Fine rubber grit grain
  for (let i = 0; i < 1600; i++) {
    const x = (i * 197) % width;
    const y = (i * 353) % height;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 4, 4);
  }

  // Precision directional chevrons pointing rightward (clockwise top travel)
  const stripeCount = 8;
  const step = width / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const x0 = i * step;

    // Cross cleat rib
    ctx.fillStyle = '#3c4758';
    ctx.fillRect(x0, 26, 22, height - 52);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x0 + 18, 26, 4, height - 52);

    // Subtle right-pointing directional chevron in the middle
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x0 + step * 0.42, height * 0.34);
    ctx.lineTo(x0 + step * 0.62, height * 0.5);
    ctx.lineTo(x0 + step * 0.42, height * 0.66);
    ctx.stroke();
  }

  // Side guide edges
  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, width, 24);
  ctx.fillRect(0, height - 24, width, 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K front end-cap texture for the conveyor roller so its rotation speed omega is visually obvious.
 */
export function createRollerCapTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  // Machined brushed steel disc
  const grad = ctx.createRadialGradient(c, c, 40, c, c, c);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.7, '#cbd5e1');
  grad.addColorStop(0.92, '#64748b');
  grad.addColorStop(1, '#334155');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fill();

  // Outer flange ring
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 34;
  ctx.beginPath();
  ctx.arc(c, c, c - 44, 0, Math.PI * 2);
  ctx.stroke();

  // 6 machined radial spoke lines for high-contrast rotational cues
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    ctx.strokeStyle = i === 0 ? '#be123c' : '#334155';
    ctx.lineWidth = i === 0 ? 32 : 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(ang) * 95, c + Math.sin(ang) * 95);
    ctx.lineTo(c + Math.cos(ang) * (c - 105), c + Math.sin(ang) * (c - 105));
    ctx.stroke();
  }

  // Rim registration marks
  for (let i = 0; i < 12; i++) {
    const ang = (i * Math.PI) / 6;
    ctx.fillStyle = i === 0 ? '#be123c' : '#475569';
    ctx.beginPath();
    ctx.arc(c + Math.cos(ang) * (c - 125), c + Math.sin(ang) * (c - 125), i % 3 === 0 ? 22 : 13, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center axle cap
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(c, c, 92, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#d4a64a';
  ctx.beginPath();
  ctx.arc(c, c, 44, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K side calibration ruler mounted along the front frame of the conveyor belt (0 to 60 cm leftward).
 * World dimensions: 4.80 x 0.46 => 10.43 : 1, matched 1:1 by 4096 x 392 canvas.
 */
export function createConveyorRulerTexture(
  spanMeters: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = 392;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#eef2f6');
  bg.addColorStop(1, '#dce3ec');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(30, 41, 59, 0.25)';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  const totalCm = spanMeters * 100;
  const pxPerCm = width / totalCm;

  // X=0 is at the RIGHT end of the conveyor ruler, increasing leftward
  for (let cm = 0; cm <= Math.floor(totalCm); cm++) {
    const x = width - cm * pxPerCm;
    const isTen = cm % 10 === 0;
    const isFive = cm % 5 === 0;
    const tickH = isTen ? 128 : isFive ? 90 : 56;

    ctx.strokeStyle = cm === 40 ? '#be123c' : isTen ? '#0f172a' : '#475569';
    ctx.lineWidth = cm === 40 ? 12 : isTen ? 9 : 5;
    ctx.beginPath();
    ctx.moveTo(x, 10);
    ctx.lineTo(x, 10 + tickH);
    ctx.stroke();

    if (isTen && cm > 0 && cm < totalCm - 2) {
      ctx.fillStyle = cm === 40 ? '#be123c' : '#0f172a';
      ctx.font = `700 108px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${cm}`, x, 152);
    }
  }

  // Unit & clockwise direction cue on left
  ctx.fillStyle = '#334155';
  ctx.font = `700 92px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('cm  → v₀', 70, height - 42);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K precision ground scale ruler right of the platform (0 to 0.80 m).
 * Leaves the center impact lane (z = 0) completely clean for target rings & block b,
 * placing crisp graduation ticks and distance numbers along the front viewing edge.
 */
export function createGroundScaleTexture(
  spanMeters: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = 840;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(0.55, '#f1f5f9');
  bg.addColorStop(1, '#e6edf5');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle centerline datum along the bounce lane
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
  ctx.lineWidth = 4;
  ctx.setLineDash([28, 20]);
  ctx.beginPath();
  ctx.moveTo(0, height * 0.44);
  ctx.lineTo(width, height * 0.44);
  ctx.stroke();
  ctx.setLineDash([]);

  // Precision aluminum rail edges
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, width, 24);
  ctx.fillRect(0, height - 24, width, 24);

  const totalCm = spanMeters * 100; // 80 cm
  const pxPerCm = width / totalCm;

  // Front ruler band along bottom of canvas (+Z facing viewer) so rings in center never overlap text
  for (let cm = 0; cm <= Math.floor(totalCm); cm++) {
    const x = cm * pxPerCm;
    const isTen = cm % 10 === 0;
    const isFive = cm % 5 === 0;
    const isKey = cm === 40 || cm === 58;
    const tickH = isKey ? 165 : isTen ? 135 : isFive ? 95 : 58;

    ctx.strokeStyle = cm === 58 ? '#059669' : cm === 40 ? '#2563eb' : isTen ? '#0f172a' : '#64748b';
    ctx.lineWidth = isKey ? 12 : isTen ? 8 : 5;
    ctx.beginPath();
    ctx.moveTo(x, height - 24);
    ctx.lineTo(x, height - 24 - tickH);
    ctx.stroke();

    // Subtle back registration ticks
    if (isTen) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x, 24);
      ctx.lineTo(x, 96);
      ctx.stroke();
    }

    if (isTen && cm > 0 && cm < totalCm) {
      ctx.fillStyle = cm === 40 ? '#1d4ed8' : '#0f172a';
      ctx.font = `700 124px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${(cm / 100).toFixed(1)} m`, x, height - 186);
    }
  }

  // Clean d1 and d0 labels along the back edge (top of canvas, well clear of center rings)
  const x40 = 40 * pxPerCm;
  ctx.fillStyle = '#2563eb';
  ctx.font = `700 112px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('d₁ 0.40 m', x40, 62);

  const x58 = 58 * pxPerCm;
  ctx.fillStyle = '#059669';
  ctx.fillText('d₀ 0.58 m', x58, 62);

  ctx.fillStyle = '#64748b';
  ctx.font = `600 96px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('0', 36, height - 186);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1K crisp engraved front face for block a (crimson) or block b (cobalt).
 */
export function createBlockFaceTexture(
  letter: 'a' | 'b',
  massKg: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const isA = letter === 'a';
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  if (isA) {
    grad.addColorStop(0, '#d6284c');
    grad.addColorStop(0.5, '#b81d3d');
    grad.addColorStop(1, '#8f1530');
  } else {
    grad.addColorStop(0, '#3b7df5');
    grad.addColorStop(0.5, '#2563eb');
    grad.addColorStop(1, '#1d4ed8');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Machined metallic bevel highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 28;
  ctx.strokeRect(26, 26, size - 52, size - 52);

  // Subtle top specular band
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(42, 42, size - 84, 140);

  // Bold block symbol
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 440px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, size / 2, size * 0.43);

  // Crisp mass badge
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.font = `600 170px ${FONT_STACK}`;
  ctx.fillText(`${massKg.toFixed(0)} kg`, size / 2, size * 0.78);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
