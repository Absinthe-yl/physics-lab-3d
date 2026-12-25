import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio dark anodized nameplate texture (ONLY title, no formulas/params).
 */
export function createGeneratorNameplateTexture(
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

  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('交变电流演示仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp 1:1 aspect ratio N / S magnet pole front face texture.
 */
export function createPoleFaceTexture(
  pole: 'N' | 'S',
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1024;
  const height = Math.max(256, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const isN = pole === 'N';
  const grad = ctx.createLinearGradient(0, 0, width, height);
  if (isN) {
    grad.addColorStop(0, '#dc2626');
    grad.addColorStop(0.55, '#b91c1c');
    grad.addColorStop(1, '#991b1b');
  } else {
    grad.addColorStop(0, '#2563eb');
    grad.addColorStop(0.55, '#1d4ed8');
    grad.addColorStop(1, '#1e40af');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle metallic brushed highlight frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 14;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Engraved bold pole letter (strictly 1:1 proportions)
  const fontSize = Math.round(Math.min(width, height) * 0.56);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pole, width / 2, height / 2 + fontSize * 0.03);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K 1:1 aspect ratio center-zero analog galvanometer dial texture.
 * Needle pivot is placed at (cx, cy) = (width * 0.5, height * 0.78).
 */
export function createGalvanometerDialTexture(
  worldW: number,
  worldH: number,
  maxScaleA: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1600;
  const height = Math.max(512, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Clean laboratory ivory-white instrument face
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(1, '#f1f5f9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle recessed bezel border
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  const cx = width * 0.5;
  const cy = height * 0.78;
  const arcR = Math.min(width * 0.42, height * 0.58);
  const maxAngle = (52 * Math.PI) / 180; // ±52° sweep

  // Main scale arc
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, -Math.PI / 2 - maxAngle, -Math.PI / 2 + maxAngle);
  ctx.stroke();

  // Secondary inner fine arc
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, arcR - 22, -Math.PI / 2 - maxAngle, -Math.PI / 2 + maxAngle);
  ctx.stroke();

  // Ticks from -maxScaleA to +maxScaleA every 0.5 A
  const totalSteps = maxScaleA * 4; // 0.5 A per step -> 2 * maxScaleA * 2
  const halfSteps = totalSteps / 2;

  for (let i = -halfSteps; i <= halfSteps; i++) {
    const val = (i / halfSteps) * maxScaleA;
    const angle = -Math.PI / 2 + (i / halfSteps) * maxAngle;
    const isZero = i === 0;
    const isMajor = Math.abs(i) % 4 === 0; // every 2 A
    const isMedium = Math.abs(i) % 2 === 0; // every 1 A

    const tickLen = isZero ? 54 : isMajor ? 46 : isMedium ? 30 : 18;
    const rOuter = arcR;
    const rInner = arcR - tickLen;

    ctx.strokeStyle = isZero ? '#dc2626' : isMajor ? '#0f172a' : '#64748b';
    ctx.lineWidth = isZero ? 8 : isMajor ? 6 : 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.lineTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.stroke();

    if (isMajor) {
      const labelR = arcR + 58;
      const lx = cx + Math.cos(angle) * labelR;
      const ly = cy + Math.sin(angle) * labelR;
      ctx.fillStyle = isZero ? '#dc2626' : '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.072)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const txt = isZero ? '0' : val > 0 ? `+${Math.round(val)}` : `${Math.round(val)}`;
      ctx.fillText(txt, lx, ly);
    }
  }

  // Center galvanometer symbol 'G' & unit 'A'
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 ${Math.round(height * 0.105)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('G', cx, cy - arcR * 0.44);

  ctx.fillStyle = '#64748b';
  ctx.font = `600 ${Math.round(height * 0.055)}px ${FONT_STACK}`;
  ctx.fillText('灵敏电流计 (A)', cx, cy - arcR * 0.24);

  // Subtle '+' and '-' terminal hints at bottom corners
  ctx.fillStyle = '#dc2626';
  ctx.font = `700 ${Math.round(height * 0.068)}px ${FONT_STACK}`;
  ctx.fillText('+', width * 0.84, height * 0.88);
  ctx.fillStyle = '#2563eb';
  ctx.fillText('−', width * 0.16, height * 0.88);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
