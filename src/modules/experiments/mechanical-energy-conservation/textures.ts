import * as THREE from 'three';
import { CountingPointData, TICK_PERIOD_T } from './types';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 底座铭牌贴图（严格 1:1 匹配目标 3D 面世界纵横比，仅展示实验名称，不含参数或公式）。
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1408;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#242d3d');
  grad.addColorStop(1, '#141a25');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('验证机械能守恒定律', width / 2, height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K 高清 0–100 cm 竖直毫米标尺贴图（顶部为 0 cm 释放起点，向下递增至 100 cm），
 * 严格保持 1:1 像素与世界纵横比。
 */
export function createVerticalMeterRulerTexture(
  worldW: number,
  worldH: number,
  topMarginWorld: number,
  bottomMarginWorld: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const height = 4096;
  const width = Math.max(220, Math.round((height * worldW) / worldH));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Brushed satin aluminum ruler background
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#cbd5e1');
  grad.addColorStop(0.14, '#f8fafc');
  grad.addColorStop(0.84, '#f1f5f9');
  grad.addColorStop(1, '#dbe3ed');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  const topPadPx = (topMarginWorld / worldH) * height;
  const usablePx = ((worldH - topMarginWorld - bottomMarginWorld) / worldH) * height;
  const cmToY = (cm: number) => topPadPx + (cm / 100) * usablePx;

  // Unit header above 0 cm
  ctx.fillStyle = '#334155';
  ctx.font = `700 ${Math.round(width * 0.19)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('h / cm', width * 0.56, Math.max(38, topPadPx * 0.45));

  // Draw millimeter ticks along the left edge (facing the falling bob & paper tape)
  for (let mm = 0; mm <= 1000; mm += 2) {
    const cm = mm / 10;
    const y = cmToY(cm);
    const isMajor10 = mm % 100 === 0;
    const isMid5 = mm % 50 === 0 && !isMajor10;
    const isCm = mm % 10 === 0 && !isMajor10 && !isMid5;

    let tickLen = width * 0.11;
    let lineW = 1.6;
    let color = 'rgba(15, 23, 42, 0.34)';

    if (isMajor10) {
      tickLen = width * 0.36;
      lineW = 6;
      color = cm === 0 ? '#dc2626' : '#0f172a';
    } else if (isMid5) {
      tickLen = width * 0.27;
      lineW = 4;
      color = '#1e293b';
    } else if (isCm) {
      tickLen = width * 0.19;
      lineW = 2.6;
      color = 'rgba(15, 23, 42, 0.62)';
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.moveTo(4, y);
    ctx.lineTo(4 + tickLen, y);
    ctx.stroke();

    if (isMajor10) {
      ctx.fillStyle = cm === 0 ? '#dc2626' : '#0f172a';
      ctx.font = `700 ${Math.round(width * 0.24)}px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.round(cm)), 14 + tickLen, y + 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 圆柱形金属重锤侧面标重贴图（严格 1:1 匹配 2πr / H 纵横比，u = 0.5 对齐 +Z 正面）。
 */
export function createBobCylinderTexture(
  massKg: number,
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

  // Brushed brass/steel metallic gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#475569');
  grad.addColorStop(0.25, '#94a3b8');
  grad.addColorStop(0.55, '#64748b');
  grad.addColorStop(0.85, '#334155');
  grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal lathe sheen lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  for (let y = 14; y < height; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Center red alignment band (matches ruler 0 cm reference)
  ctx.fillStyle = 'rgba(220, 38, 38, 0.88)';
  ctx.fillRect(0, height * 0.48, width, Math.max(6, height * 0.045));

  // Front-facing crisp mass label at u = 0.5 (+Z in Three.js CylinderGeometry)
  const massGrams = Math.round(massKg * 1000);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.28)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${massGrams} g`, width * 0.5, height * 0.27);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 打点计时器机身正面标签贴图（严格 1:1 纵横比）。
 */
export function createTimerFaceTexture(
  isSpark: boolean,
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

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, isSpark ? '#2b3648' : '#313946');
  grad.addColorStop(1, '#1a2230');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.26)';
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  // Title
  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.14)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isSpark ? '电火花计时器' : '电磁打点计时器', width * 0.5, height * 0.26);

  // Frequency badge
  ctx.fillStyle = isSpark ? '#38bdf8' : '#fbbf24';
  ctx.font = `700 ${Math.round(height * 0.12)}px ${FONT_STACK}`;
  ctx.fillText('50 Hz  T = 0.02 s', width * 0.5, height * 0.48);

  // Paper guide slot graphic
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(width * 0.32, height * 0.68, width * 0.36, height * 0.12);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(width * 0.32, height * 0.68, width * 0.36, height * 0.12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 动态纸带画布与贴图控制器：
 * 在下落过程中实时打出 50 Hz 细点与清晰计数点 O, 1, 2, 3, 4, 5。
 * 画布严格保持 1:1 纵横比。
 */
export class PaperTapeTextureController {
  public readonly canvas: HTMLCanvasElement;
  public readonly ctx: CanvasRenderingContext2D;
  public readonly texture: THREE.CanvasTexture;
  private readonly tapeLengthM: number;
  private readonly oOffsetFromBottomM: number;

  constructor(
    worldW: number,
    worldH: number,
    tapeLengthM: number,
    oOffsetFromBottomM: number,
    anisotropy = 16
  ) {
    this.tapeLengthM = tapeLengthM;
    this.oOffsetFromBottomM = oOffsetFromBottomM;

    const height = 2048;
    const width = Math.max(96, Math.round((height * worldW) / worldH));
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d')!;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = anisotropy;
  }

  /**
   * 重绘纸带上的打点（仅显示已在当前时刻 t 前通过打点针的墨点）。
   * 纸带底端夹在重锤顶部；O 点距底端 oOffsetFromBottomM；
   * 随重锤下落，后打出的计数点位于 O 点上方，距 O 点距离为 hₙ。
   */
  public redraw(
    currentTime: number,
    effectiveG: number,
    countingPoints: CountingPointData[],
    isSpark: boolean
  ): void {
    const { ctx, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;

    // Warm laboratory paper tape background
    ctx.fillStyle = '#faf8f2';
    ctx.fillRect(0, 0, W, H);

    // Subtle paper edge borders
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, W - 3, H - 3);

    // Convert distance from O (in meters, upward along tape) to canvas Y
    const distFromOToY = (hM: number): number => {
      const distFromBottom = this.oOffsetFromBottomM + hM;
      const fracFromBottom = distFromBottom / this.tapeLengthM;
      return H * (1 - fracFromBottom);
    };

    const dotColor = isSpark ? '#1e293b' : '#0f172a';
    const cx = W * 0.44;

    // Draw all 50 Hz ticks punched up to currentTime
    const maxTickIdx = Math.floor((currentTime + 1e-5) / TICK_PERIOD_T);
    for (let k = 0; k <= maxTickIdx; k++) {
      const tk = k * TICK_PERIOD_T;
      const hk = 0.5 * effectiveG * tk * tk;
      const y = distFromOToY(hk);
      if (y < 10 || y > H - 10) continue;

      const isCounting = k % 4 === 0 && k / 4 <= 5;
      if (!isCounting) {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
        ctx.beginPath();
        ctx.arc(cx, y, Math.max(3.2, W * 0.042), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw prominent counting points O, 1, 2, 3, 4, 5
    for (const pt of countingPoints) {
      if (!pt.punched) continue;
      const y = distFromOToY(pt.h);
      if (y < 14 || y > H - 14) continue;

      // Highlight ring + crisp center dot
      ctx.fillStyle = pt.index === 0 ? '#dc2626' : '#2563eb';
      ctx.beginPath();
      ctx.arc(cx, y, Math.max(5.5, W * 0.072), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = dotColor;
      ctx.beginPath();
      ctx.arc(cx, y, Math.max(2.6, W * 0.032), 0, Math.PI * 2);
      ctx.fill();

      // Label to the right of the dot
      ctx.fillStyle = pt.index === 0 ? '#dc2626' : '#1d4ed8';
      ctx.font = `800 ${Math.round(W * 0.28)}px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(pt.label, cx + W * 0.14, y + 1);
    }

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
