import * as THREE from 'three';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 纵横比底座金属铭牌贴图（仅展示模块名称，不含参数与公式）。
 */
export function createPursuitNameplateTexture(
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
  grad.addColorStop(0, '#27303f');
  grad.addColorStop(0.5, '#1e2531');
  grad.addColorStop(1, '#171d27');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  // 两侧铆钉细节
  ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
  const rivetR = Math.max(5, height * 0.055);
  for (const rx of [32, width - 32]) {
    ctx.beginPath();
    ctx.arc(rx, height / 2, rivetR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('追及相遇与运动学图像', width / 2, height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 0–100 m 跑道前缘高清刻度尺贴图，严格 1:1 匹配 (worldW / worldH)。
 */
export function createTrackRulerTexture(
  worldW: number,
  worldH: number,
  maxMeters = 100,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 4096;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // 浅银白精密尺面
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 顶边细线
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, width, 4);

  const padX = Math.round(width * 0.02);
  const usableW = width - padX * 2;

  for (let m = 0; m <= maxMeters; m++) {
    const x = padX + (m / maxMeters) * usableW;
    const isMajor = m % 10 === 0;
    const isMid = !isMajor && m % 5 === 0;
    const tickH = isMajor ? height * 0.34 : isMid ? height * 0.24 : height * 0.14;

    ctx.strokeStyle = isMajor ? '#0f172a' : isMid ? '#334155' : '#94a3b8';
    ctx.lineWidth = isMajor ? 5 : isMid ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, 4 + tickH);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(height * 0.36)}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = m === maxMeters ? `${m} m` : `${m}`;
      ctx.fillText(label, x, height * 0.68);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 里程标柱顶牌贴图（例如 "20 m"），严格 1:1 纵横比。
 */
export function createMilestoneSignTexture(
  label: string,
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 512;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  ctx.fillStyle = '#1e293b';
  ctx.font = `700 ${Math.round(height * 0.54)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 小车车顶字母标识贴图（A / B），1:1 正方形。
 */
export function createCarBadgeTexture(
  letter: 'A' | 'B',
  bgColor: string,
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 12;
  ctx.strokeRect(12, 12, size - 24, size - 24);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 156px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, size / 2, size / 2 + 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 跑道双车道表面贴图（带起跑线、双车道虚线分隔与精细磨砂颗粒），严格 1:1 匹配 (worldW / worldH)。
 */
export function createTrackSurfaceTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // 哑光浅石墨实验台跑道面
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#334155');
  grad.addColorStop(0.5, '#3b485e');
  grad.addColorStop(1, '#334155');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 上下边线
  ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
  ctx.fillRect(0, 10, width, 6);
  ctx.fillRect(0, height - 16, width, 6);

  // 中央双车道虚线
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
  ctx.lineWidth = 5;
  ctx.setLineDash([28, 22]);
  ctx.beginPath();
  ctx.moveTo(24, height / 2);
  ctx.lineTo(width - 24, height / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 0 m 起跑线（与刻度尺 2% 边距对齐）
  const startX = Math.round(width * 0.02);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.fillRect(startX - 3, 16, 6, height - 32);

  // 100 m 终点线
  const endX = Math.round(width * 0.98);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
  ctx.fillRect(endX - 2, 16, 4, height - 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 轮胎侧面轮毂贴图（1:1 正方形），旋转时视觉反馈清晰。
 */
export function createCarWheelTexture(anisotropy = 16): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.arc(c, c, size * 0.34, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 14;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c + Math.cos(a) * size * 0.34, c + Math.sin(a) * size * 0.34);
    ctx.stroke();
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(c, c, size * 0.12, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
