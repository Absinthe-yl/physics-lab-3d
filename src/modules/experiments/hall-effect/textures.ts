import * as THREE from 'three';
import { HallEffectConfig, HallEffectTelemetry } from './types';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';
const MONO_STACK =
  '"SF Mono", ui-monospace, "Cascadia Mono", "Consolas", monospace';

/**
 * Engraved anodized aluminum base nameplate with strict 1:1 pixel-to-world aspect ratio.
 * Displays ONLY the apparatus title (no parameters or formulas).
 */
export function createHallNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1280;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#242c38');
  grad.addColorStop(1, '#181e27');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('霍尔效应实验仪', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Small 1:1 aspect ratio terminal/electrode badge texture (e.g. 'M', 'N', 'I+', 'I-').
 */
export function createTerminalPlaqueTexture(
  label: string,
  accentHex: string,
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

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = Math.max(10, Math.round(height * 0.06));
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(Math.min(width, height) * 0.56)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Crisp circular '+' or '-' charge badge texture for surface charge accumulation discs.
 * Square 1:1 canvas mapped onto square/circular faces.
 */
export function createChargeSignTexture(
  sign: '+' | '-',
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.44;

  const isPos = sign === '+';
  const grad = ctx.createRadialGradient(cx - 14, cy - 16, 12, cx, cy, r);
  if (isPos) {
    grad.addColorStop(0, '#fb7185');
    grad.addColorStop(0.55, '#e11d48');
    grad.addColorStop(1, '#9f1239');
  } else {
    grad.addColorStop(0, '#60a5fa');
    grad.addColorStop(0.55, '#2563eb');
    grad.addColorStop(1, '#1e3a8a');
  }

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Crisp sign glyph
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 46, cy);
  ctx.lineTo(cx + 46, cy);
  if (isPos) {
    ctx.moveTo(cx, cy - 46);
    ctx.lineTo(cx, cy + 46);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export interface VoltmeterDisplayHandle {
  texture: THREE.CanvasTexture;
  update: (telemetry: HallEffectTelemetry, config: HallEffectConfig, buildup: number) => void;
}

/**
 * Live 2K digital voltmeter LCD screen with exact 1:1 pixel-to-world aspect ratio.
 */
export function createVoltmeterDisplay(
  worldW: number,
  worldH: number,
  anisotropy = 16
): VoltmeterDisplayHandle {
  const width = 1024;
  const height = Math.max(256, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;

  const update = (
    telemetry: HallEffectTelemetry,
    config: HallEffectConfig,
    buildup: number
  ) => {
    const shownMv = telemetry.uHallMv * buildup;
    const isPos = shownMv > 0.02;
    const isNeg = shownMv < -0.02;

    // Deep instrument OLED/LCD panel background
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#0c1524');
    bg.addColorStop(1, '#111c30');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle inner bezel line
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, width - 28, height - 28);

    // Header row: label + carrier mode
    const padX = Math.round(width * 0.065);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 ${Math.round(height * 0.11)}px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('霍尔电压 U_MN', padX, Math.round(height * 0.09));

    ctx.fillStyle = config.carrierType === 'electron' ? '#60a5fa' : '#fb7185';
    ctx.textAlign = 'right';
    ctx.fillText(
      config.carrierType === 'electron' ? '电子导电 (-e)' : '正离子导电 (+q)',
      width - padX,
      Math.round(height * 0.09)
    );

    // Primary digital readout
    const signStr = isPos ? '+' : isNeg ? '-' : ' ';
    const valStr = `${signStr}${Math.abs(shownMv).toFixed(2)}`;
    const mainColor = isPos ? '#fb7185' : isNeg ? '#60a5fa' : '#e2e8f0';

    ctx.fillStyle = mainColor;
    ctx.font = `700 ${Math.round(height * 0.34)}px ${MONO_STACK}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(valStr, width - padX - Math.round(width * 0.16), Math.round(height * 0.50));

    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 ${Math.round(height * 0.15)}px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('mV', width - padX - Math.round(width * 0.14), Math.round(height * 0.54));

    // Bipolar center-zero analog bar gauge at bottom
    const barY = Math.round(height * 0.77);
    const barH = Math.round(height * 0.065);
    const barW = width - padX * 2;
    const barMid = padX + barW / 2;

    ctx.fillStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.fillRect(padX, barY, barW, barH);

    // Center tick
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(barMid - 3, barY - 8, 6, barH + 16);

    const norm = Math.max(-1, Math.min(1, shownMv / 50));
    const fillW = Math.abs(norm) * (barW / 2);
    if (fillW > 2) {
      ctx.fillStyle = isPos ? '#f43f5e' : '#3b82f6';
      if (norm > 0) {
        ctx.fillRect(barMid, barY, fillW, barH);
      } else {
        ctx.fillRect(barMid - fillW, barY, fillW, barH);
      }
    }

    // Bottom polarity hint
    ctx.fillStyle = '#64748b';
    ctx.font = `600 ${Math.round(height * 0.085)}px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('M < N (-)', padX, height - Math.round(height * 0.05));
    ctx.textAlign = 'center';
    ctx.fillText('0', barMid, height - Math.round(height * 0.05));
    ctx.textAlign = 'right';
    ctx.fillText('M > N (+)', width - padX, height - Math.round(height * 0.05));

    texture.needsUpdate = true;
  };

  return { texture, update };
}
