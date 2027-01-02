import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 纵横比底座铭牌贴图（仅展示实验台名称，无参数与公式）。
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

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#252e3d');
  grad.addColorStop(1, '#18202c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('楞次定律电磁感应实验台', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 纵横比实验台面精密网格贴图。
 */
export function createWorkbenchDeckTexture(
  worldW: number,
  worldD: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(512, Math.round((width * worldD) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f6f8fb');
  grad.addColorStop(0.5, '#eef2f7');
  grad.addColorStop(1, '#e6ecf4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const step = 64;
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.11)';
  ctx.lineWidth = 2;
  for (let x = step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.22)';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 纵横比条形磁铁 N / S 磁极侧面高清晰贴图。
 */
export function createMagnetPoleTexture(
  pole: 'N' | 'S',
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 512;
  const height = Math.max(256, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const isN = pole === 'N';
  const grad = ctx.createLinearGradient(0, 0, width, height);
  if (isN) {
    grad.addColorStop(0, '#e11d48');
    grad.addColorStop(0.5, '#dc2626');
    grad.addColorStop(1, '#b91c1c');
  } else {
    grad.addColorStop(0, '#2563eb');
    grad.addColorStop(0.5, '#1d4ed8');
    grad.addColorStop(1, '#1e40af');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle brushed metal highlight strip
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(0, 0, width * 0.22, height);

  // Subtle inner frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Crisp N / S letter
  const fontSize = Math.round(Math.min(width, height) * 0.52);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pole, width / 2, height / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 纵横比中央零位灵敏电流计 (检流计 G) 2K 表盘贴图。
 * 刻度量程: -100 ~ 0 ~ +100 mA，数字舒展不重叠，默认镜头清晰可读。
 */
export function createGalvanometerDialTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1600;
  const height = Math.max(400, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Warm ivory laboratory meter face
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(1, '#f1f5f9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle outer bevel border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 12;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  const cx = width * 0.5;
  const cy = height * 0.86;
  const radius = Math.min(width * 0.42, height * 0.68);
  const maxAngle = (52 * Math.PI) / 180; // ±52°

  // Colored left/right polarity arc band
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.22)';
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 14, -Math.PI / 2 - maxAngle, -Math.PI / 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(239, 68, 68, 0.22)';
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 14, -Math.PI / 2, -Math.PI / 2 + maxAngle);
  ctx.stroke();

  // Main scale arc
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -Math.PI / 2 - maxAngle, -Math.PI / 2 + maxAngle);
  ctx.stroke();

  // Minor & major ticks (-100 to +100 step 10)
  for (let v = -100; v <= 100; v += 10) {
    const frac = v / 100;
    const angle = -Math.PI / 2 + frac * maxAngle;
    const isMajor = v % 50 === 0;
    const isZero = v === 0;
    const innerR = isZero ? radius - 52 : isMajor ? radius - 44 : radius - 26;
    const outerR = radius + 4;

    ctx.strokeStyle = isZero ? '#dc2626' : '#0f172a';
    ctx.lineWidth = isZero ? 8 : isMajor ? 6 : 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
    ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
    ctx.stroke();

    if (isMajor) {
      const labelR = radius + 54;
      const lx = cx + Math.cos(angle) * labelR;
      const ly = cy + Math.sin(angle) * labelR;
      ctx.fillStyle = isZero ? '#dc2626' : '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.088)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labelText = v > 0 ? `+${v}` : String(v);
      ctx.fillText(labelText, lx, ly);
    }
  }

  // Center symbol G and unit mA
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 ${Math.round(height * 0.16)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('G', cx, height * 0.56);

  ctx.fillStyle = '#475569';
  ctx.font = `600 ${Math.round(height * 0.068)}px ${FONT_STACK}`;
  ctx.fillText('mA', cx, height * 0.69);

  // Left/right deflection hint
  ctx.fillStyle = '#059669';
  ctx.font = `700 ${Math.round(height * 0.062)}px ${FONT_STACK}`;
  ctx.fillText('左偏', width * 0.16, height * 0.78);

  ctx.fillStyle = '#dc2626';
  ctx.fillText('右偏', width * 0.84, height * 0.78);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 纵横比丝印铭牌（用于螺线管底座、检流计底座、接线柱标识）。
 */
export function createSilkscreenPlateTexture(
  text: string,
  worldW: number,
  worldH: number,
  accentHex = '#0f172a',
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 512;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.2)';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  ctx.fillStyle = accentHex;
  ctx.font = `700 ${Math.round(height * 0.52)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
