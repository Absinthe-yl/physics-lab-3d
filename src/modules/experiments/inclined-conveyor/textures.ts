import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * Dedicated 1:1 aspect ratio engraved dark anodized base nameplate texture.
 * Shows ONLY the model title (zero formulas or parameters).
 */
export function createBaseNameplateTexture(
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

  ctx.fillStyle = '#1f2631';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('倾斜传送带实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Repeating industrial rubber conveyor belt texture with directional chevron ribs
 * pointing toward +u (upward along the incline).
 */
export function createConveyorBeltTexture(
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Matte dark vulcanized rubber
  ctx.fillStyle = '#293240';
  ctx.fillRect(0, 0, width, height);

  // Subtle rubber surface grit
  for (let i = 0; i < 1800; i++) {
    const x = (i * 197) % width;
    const y = (i * 353) % height;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.085)';
    ctx.fillRect(x, y, 4, 4);
  }

  // Directional cleats & upward-pointing chevrons
  const stripeCount = 8;
  const step = width / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const x0 = i * step;

    ctx.fillStyle = '#384354';
    ctx.fillRect(x0, 26, 20, height - 52);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.fillRect(x0 + 16, 26, 4, height - 52);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.40)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x0 + step * 0.4, height * 0.33);
    ctx.lineTo(x0 + step * 0.62, height * 0.5);
    ctx.lineTo(x0 + step * 0.4, height * 0.67);
    ctx.stroke();
  }

  // Side guide strips
  ctx.fillStyle = '#1b222c';
  ctx.fillRect(0, 0, width, 24);
  ctx.fillRect(0, height - 24, width, 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4.5, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Glowing chalk abrasion scratch texture ("划痕") drawn dynamically on the belt surface.
 */
export function createScratchMarkTexture(
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  // Soft warm amber-white outer heat glow
  const glow = ctx.createLinearGradient(0, 0, 0, height);
  glow.addColorStop(0, 'rgba(251, 191, 36, 0)');
  glow.addColorStop(0.22, 'rgba(251, 191, 36, 0.35)');
  glow.addColorStop(0.5, 'rgba(255, 251, 235, 0.92)');
  glow.addColorStop(0.78, 'rgba(251, 191, 36, 0.35)');
  glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Fine parallel chalk abrasion streaks
  for (let i = 0; i < 24; i++) {
    const y = height * (0.2 + (i / 23) * 0.6);
    const alpha = 0.25 + ((i * 7) % 5) * 0.13;
    ctx.strokeStyle =
      i % 3 === 0
        ? `rgba(255, 255, 255, ${alpha.toFixed(2)})`
        : `rgba(253, 224, 71, ${(alpha * 0.85).toFixed(2)})`;
    ctx.lineWidth = i % 4 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Slight organic chalk grain speckles
  for (let i = 0; i < 700; i++) {
    const x = (i * 173) % width;
    const y = height * 0.18 + ((i * 89) % Math.floor(height * 0.64));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(x, y, 5, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K front end-cap texture for the conveyor rollers so rotation direction & angular speed are clear.
 */
export function createRollerCapTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 36, c, c, c);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.7, '#cbd5e1');
  grad.addColorStop(0.92, '#64748b');
  grad.addColorStop(1, '#334155');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 34;
  ctx.beginPath();
  ctx.arc(c, c, c - 44, 0, Math.PI * 2);
  ctx.stroke();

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

  for (let i = 0; i < 12; i++) {
    const ang = (i * Math.PI) / 6;
    ctx.fillStyle = i === 0 ? '#be123c' : '#475569';
    ctx.beginPath();
    ctx.arc(
      c + Math.cos(ang) * (c - 125),
      c + Math.sin(ang) * (c - 125),
      i % 3 === 0 ? 22 : 13,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(c, c, 90, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#d4a64a';
  ctx.beginPath();
  ctx.arc(c, c, 42, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K precision meter scale along the front conveyor rail with EXACT 1:1 worldW / worldH aspect ratio.
 */
export function createSideRulerTexture(
  worldW: number,
  worldH: number,
  beltLengthM: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(120, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#f2f5f9');
  bg.addColorStop(1, '#dce3ec');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(30, 41, 59, 0.24)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, width - 8, height - 8);

  const pxPerM = width / beltLengthM;
  const totalDecimeters = Math.round(beltLengthM * 10);

  for (let dm = 0; dm <= totalDecimeters; dm++) {
    const x = (dm / 10) * pxPerM;
    const isMeter = dm % 10 === 0;
    const isHalf = dm % 5 === 0;
    const tickH = isMeter ? height * 0.38 : isHalf ? height * 0.27 : height * 0.17;

    ctx.strokeStyle = isMeter ? '#0f172a' : '#475569';
    ctx.lineWidth = isMeter ? 5 : isHalf ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, 6 + tickH);
    ctx.stroke();

    if (isMeter && dm > 0 && dm < totalDecimeters) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.42)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${dm / 10} m`, x, height - 10);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio engraved crimson anodized front face for the sliding block.
 */
export function createBlockFaceTexture(
  worldW: number,
  worldH: number,
  massKg: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = Math.max(256, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#dc264b');
  grad.addColorStop(0.52, '#be123c');
  grad.addColorStop(1, '#881337');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 22;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(32, 32, width - 64, height * 0.18);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(height * 0.42)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${massKg.toFixed(1)} kg`, width / 2, height * 0.54);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
