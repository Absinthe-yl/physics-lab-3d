import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 4K precision centimeter scale rail texture (0 cm to 400 cm).
 * Strictly preserves 1:1 pixel-to-world aspect ratio (canvas.width / canvas.height === worldW / worldH).
 */
export function createScaleRailTexture(
  worldW: number,
  worldH: number,
  totalCm = 400,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f7f5f0');
  grad.addColorStop(0.55, '#edeae2');
  grad.addColorStop(1, '#e2ddd2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.28)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const marginX = 96;
  const usableW = width - marginX * 2;
  const pxPerCm = usableW / totalCm;

  const stepCm = 5;
  for (let cm = 0; cm <= totalCm; cm += stepCm) {
    const x = marginX + cm * pxPerCm;
    const isMajor100 = cm % 100 === 0;
    const isMajor50 = cm % 50 === 0;
    const isTen = cm % 10 === 0;

    const tickH = isMajor100
      ? height * 0.42
      : isMajor50
        ? height * 0.34
        : isTen
          ? height * 0.24
          : height * 0.15;

    ctx.strokeStyle = isMajor100
      ? '#0f172a'
      : isMajor50
        ? '#334155'
        : '#64748b';
    ctx.lineWidth = isMajor100 ? 4.5 : isMajor50 ? 3.2 : isTen ? 2.2 : 1.5;

    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, 4 + tickH);
    ctx.stroke();

    if (isMajor50) {
      ctx.fillStyle = isMajor100 ? '#0f172a' : '#475569';
      const fontSize = Math.round(height * (isMajor100 ? 0.38 : 0.3));
      ctx.font = `${isMajor100 ? 700 : 600} ${fontSize}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(isMajor100 ? `${cm} cm` : `${cm}`, x, height - 10);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio anodized apparatus nameplate texture.
 * Per project spec, displays ONLY the module title (no parameters, formulas, or middots).
 */
export function createNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1200;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#232b38');
  grad.addColorStop(1, '#181e28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  const rivets = [
    [34, 34],
    [width - 34, 34],
    [34, height - 34],
    [width - 34, height - 34],
  ];
  ctx.fillStyle = '#cbd5e1';
  rivets.forEach(([rx, ry]) => {
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('连接体内力模型', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio front badge texture for precision machined carts m1 (crimson) and m2 (cobalt).
 */
export function createBlockFaceTexture(
  worldW: number,
  worldH: number,
  symbol: 'm₁' | 'm₂',
  massKg: number,
  variant: 'm1' | 'm2',
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 768;
  const height = Math.max(192, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (variant === 'm1') {
    grad.addColorStop(0, '#e11d48');
    grad.addColorStop(0.5, '#be123c');
    grad.addColorStop(1, '#9f1239');
  } else {
    grad.addColorStop(0, '#3b82f6');
    grad.addColorStop(0.5, '#2563eb');
    grad.addColorStop(1, '#1d4ed8');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Machined inner recessed border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Subtle corner screws
  const screwOffset = 38;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  [
    [screwOffset, screwOffset],
    [width - screwOffset, screwOffset],
    [screwOffset, height - screwOffset],
    [width - screwOffset, height - screwOffset],
  ].forEach(([sx, sy]) => {
    ctx.beginPath();
    ctx.arc(sx, sy, 6.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Symbol (m₁ or m₂)
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(height * 0.38)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, width / 2, height * 0.38);

  // Thin precision divider
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(width * 0.22, height * 0.59);
  ctx.lineTo(width * 0.78, height * 0.59);
  ctx.stroke();

  // Mass readout
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.font = `700 ${Math.round(height * 0.22)}px ${FONT_STACK}`;
  ctx.fillText(`${massKg.toFixed(1)} kg`, width / 2, height * 0.77);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K (1024x1024, strictly 1:1) circular internal force dynamometer dial texture (0 to 40 N).
 * Scale sweeps 270 deg clockwise: 0 N at bottom-left (135 deg in canvas), 20 N at 12 o'clock (270 deg),
 * 40 N at bottom-right (405 deg).
 */
export function createForceDialTexture(
  symbol: 'N' | 'T',
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.48;

  // Enamel lab instrument dial face
  const bg = ctx.createRadialGradient(cx, cy - r * 0.18, r * 0.08, cx, cy, r);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.84, '#f8fafc');
  bg.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Outer precision bezel ring
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 10, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle inner emerald accent arc along the active 0..40 N range
  const startRad = (135 * Math.PI) / 180; // bottom-left
  const sweepRad = (270 * Math.PI) / 180; // clockwise to bottom-right
  ctx.strokeStyle = 'rgba(5, 150, 105, 0.22)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 48, startRad, startRad + sweepRad);
  ctx.stroke();

  // Ticks from 0 to 40 N (every 1 N minor, 5 N medium, 10 N major)
  const maxForce = 40;
  for (let f = 0; f <= maxForce; f += 1) {
    const frac = f / maxForce;
    const angle = startRad + frac * sweepRad;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const isMajor10 = f % 10 === 0;
    const isMajor5 = f % 5 === 0;

    const outerR = r - 28;
    const innerR = isMajor10
      ? r - 86
      : isMajor5
        ? r - 68
        : r - 50;

    ctx.strokeStyle = isMajor10
      ? '#0f172a'
      : isMajor5
        ? '#334155'
        : '#94a3b8';
    ctx.lineWidth = isMajor10 ? 9 : isMajor5 ? 6 : 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + cos * innerR, cy + sin * innerR);
    ctx.lineTo(cx + cos * outerR, cy + sin * outerR);
    ctx.stroke();

    // Generously spaced bold numbers at every 5 N
    if (isMajor5) {
      const labelR = r - 134;
      const lx = cx + cos * labelR;
      const ly = cy + sin * labelR;
      ctx.fillStyle = isMajor10 ? '#0f172a' : '#475569';
      ctx.font = `${isMajor10 ? 800 : 700} ${isMajor10 ? 64 : 50}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(f), lx, ly);
    }
  }

  // Bottom-center crisp instrument legend (clear of pointer sweep)
  ctx.fillStyle = '#047857';
  ctx.font = `800 72px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol === 'N' ? '弹力 N' : '拉力 T', cx, cy + r * 0.42);

  ctx.fillStyle = '#64748b';
  ctx.font = `700 44px ${FONT_STACK}`;
  ctx.fillText('单位 N', cx, cy + r * 0.63);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 cylindrical side texture for stackable 1 kg brass weights.
 * Places "1 kg" at u = 0.5 so it faces +Z on Three.js CylinderGeometry.
 */
export function createBrassWeightTexture(
  radius: number,
  heightWorld: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const circumference = 2 * Math.PI * radius;
  const width = 1024;
  const height = Math.max(128, Math.round((width * heightWorld) / circumference));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f5d061');
  grad.addColorStop(0.22, '#eab308');
  grad.addColorStop(0.55, '#d49a0a');
  grad.addColorStop(0.88, '#b88208');
  grad.addColorStop(1, '#926505');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Fine horizontal lathe-turned grooves
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, height * 0.14);
  ctx.lineTo(width, height * 0.14);
  ctx.moveTo(0, height * 0.86);
  ctx.lineTo(width, height * 0.86);
  ctx.stroke();

  // Stamped "1 kg" facing +Z (u = 0.5)
  ctx.fillStyle = '#3b2502';
  ctx.font = `800 ${Math.round(height * 0.54)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('1 kg', width * 0.5, height * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Translucent vertical dashed cut-plane texture for 隔离法 separation plane.
 */
export function createCutPlaneTexture(anisotropy = 16): THREE.CanvasTexture {
  const width = 256;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  // Subtle emerald vertical glow fill
  const fillGrad = ctx.createLinearGradient(0, 0, width, 0);
  fillGrad.addColorStop(0, 'rgba(16, 185, 129, 0.04)');
  fillGrad.addColorStop(0.5, 'rgba(16, 185, 129, 0.18)');
  fillGrad.addColorStop(1, 'rgba(16, 185, 129, 0.04)');
  ctx.fillStyle = fillGrad;
  ctx.fillRect(10, 10, width - 20, height - 20);

  // Bold dashed border
  ctx.strokeStyle = 'rgba(5, 150, 105, 0.88)';
  ctx.lineWidth = 8;
  ctx.setLineDash([24, 18]);
  ctx.strokeRect(12, 12, width - 24, height - 24);

  // Center vertical dashed cut axis
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.95)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(width / 2, 16);
  ctx.lineTo(width / 2, height - 16);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Brushed + micro-grit tabletop diffuse & bump textures.
 * Material color / roughness / bumpScale dynamically respond to friction coefficient mu.
 */
export function createTabletopTextures(
  worldW: number,
  worldH: number,
  anisotropy = 16
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const width = 1024;
  const height = Math.max(128, Math.round((width * worldH) / worldW));

  // Diffuse canvas (neutral light gray so material.color tints cleanly with mu)
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#e5eaf0');
  grad.addColorStop(0.5, '#f4f7fa');
  grad.addColorStop(1, '#d8e0ea');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Fine machined guide tracks along the bench
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.24)';
  ctx.lineWidth = 3;
  const grooveY1 = height * 0.2;
  const grooveY2 = height * 0.8;
  ctx.beginPath();
  ctx.moveTo(0, grooveY1);
  ctx.lineTo(width, grooveY1);
  ctx.moveTo(0, grooveY2);
  ctx.lineTo(width, grooveY2);
  ctx.stroke();

  // Subtle deterministic micro-grain speckles (visible when surface darkens at higher mu)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, width, height);

  for (let i = 0; i < 4200; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const sz = 1 + rand() * 2.2;
    const v = rand() > 0.5 ? 215 : 45;
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(x, y, sz, sz);

    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)';
    ctx.fillRect(x, y, sz, sz);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}
