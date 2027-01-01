import * as THREE from 'three';
import { contourRadiusAt } from './physics';
import { GRID_CELLS, GridCountResult, TRAY_INNER_CM } from './types';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

interface PowderGrain {
  x: number; // normalized [0, 1]
  y: number;
  r: number; // base radius px
  alpha: number;
}

// Deterministic pseudo-random powder grain distribution (generated once)
const POWDER_GRAINS: PowderGrain[] = (() => {
  const list: PowderGrain[] = [];
  let seed = 20260519;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 4800; i++) {
    list.push({
      x: rand(),
      y: rand(),
      r: 0.9 + rand() * 2.1,
      alpha: 0.35 + rand() * 0.55,
    });
  }
  return list;
})();

/**
 * Dedicated 1:1 aspect ratio engraved dark anodized nameplate plaque texture.
 * Strictly displays ONLY the module title (no formulas, parameters, or dots).
 */
export function createOilFilmNameplateTexture(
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
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('用油膜法估测油酸分子的大小', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Creates a reusable dynamic 1024x1024 (1:1 aspect ratio) canvas texture for the
 * water surface + white talcum powder + expanding oil film contour + drop ripples.
 */
export interface WaterSurfaceTextureHandle {
  texture: THREE.CanvasTexture;
  redraw: (params: {
    powderAlpha: number;
    thickPowder: boolean;
    filmRadiusCm: number;
    rippleProgress: number; // 0 = no ripple, (0, 1) = active expanding ripple
  }) => void;
  dispose: () => void;
}

export function createWaterSurfaceTexture(anisotropy = 16): WaterSurfaceTextureHandle {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;

  const pxPerCm = size / TRAY_INNER_CM;
  const centerX = size * 0.5 + 0.18 * pxPerCm;
  const centerY = size * 0.5 - 0.14 * pxPerCm;

  const traceContourPath = (radiusCm: number) => {
    const steps = 160;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const theta = (i / steps) * Math.PI * 2;
      const rPx = contourRadiusAt(theta, radiusCm) * pxPerCm;
      const px = centerX + Math.cos(theta) * rPx;
      const py = centerY + Math.sin(theta) * rPx;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  const redraw: WaterSurfaceTextureHandle['redraw'] = ({
    powderAlpha,
    thickPowder,
    filmRadiusCm,
    rippleProgress,
  }) => {
    ctx.clearRect(0, 0, size, size);

    // 1. White talcum powder layer spread across the water surface
    if (powderAlpha > 0.01) {
      ctx.save();
      // Base powdery translucent veil
      const baseAlpha = (thickPowder ? 0.88 : 0.62) * powderAlpha;
      ctx.fillStyle = `rgba(248, 250, 252, ${baseAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, size, size);

      // Fine procedural talcum powder speckles
      const grainBoost = thickPowder ? 1.45 : 1.0;
      const count = thickPowder ? POWDER_GRAINS.length : Math.floor(POWDER_GRAINS.length * 0.72);
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < count; i++) {
        const g = POWDER_GRAINS[i];
        ctx.globalAlpha = Math.min(1, g.alpha * powderAlpha * (thickPowder ? 1.15 : 0.88));
        ctx.beginPath();
        ctx.arc(g.x * size, g.y * size, g.r * grainBoost, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Carve out the cleared oil-film region and draw piled-up powder rim + thin-film sheen
    if (filmRadiusCm > 0.15) {
      // Punch out talcum powder inside the oil film
      ctx.save();
      traceContourPath(filmRadiusCm);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fill();
      ctx.restore();

      // Subtle glossy iridescent monolayer tint inside the cleared oil film
      ctx.save();
      traceContourPath(filmRadiusCm);
      const filmGrad = ctx.createRadialGradient(
        centerX - filmRadiusCm * pxPerCm * 0.25,
        centerY - filmRadiusCm * pxPerCm * 0.25,
        filmRadiusCm * pxPerCm * 0.08,
        centerX,
        centerY,
        filmRadiusCm * pxPerCm * 1.15
      );
      filmGrad.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
      filmGrad.addColorStop(0.55, 'rgba(14, 165, 233, 0.10)');
      filmGrad.addColorStop(0.88, 'rgba(251, 191, 36, 0.12)');
      filmGrad.addColorStop(1, 'rgba(14, 165, 233, 0.06)');
      ctx.fillStyle = filmGrad;
      ctx.fill();
      ctx.restore();

      // Displaced white talcum powder ridge piled up along the outer boundary
      if (powderAlpha > 0.05) {
        ctx.save();
        traceContourPath(filmRadiusCm * 1.012);
        ctx.strokeStyle = thickPowder
          ? `rgba(255, 255, 255, ${(0.96 * powderAlpha).toFixed(2)})`
          : `rgba(255, 255, 255, ${(0.88 * powderAlpha).toFixed(2)})`;
        ctx.lineWidth = thickPowder ? 18 : 11;
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Crisp subtle contrast edge right at the oil-powder boundary
        traceContourPath(filmRadiusCm);
        ctx.strokeStyle = `rgba(14, 116, 144, ${(0.42 * powderAlpha).toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Expanding concentric water ripple upon droplet impact
    if (rippleProgress > 0.01 && rippleProgress < 0.99) {
      const alpha = (1 - rippleProgress) * 0.72;
      const r1 = (0.3 + rippleProgress * 4.5) * pxPerCm;
      const r2 = (0.1 + rippleProgress * 2.8) * pxPerCm;
      ctx.save();
      ctx.strokeStyle = `rgba(186, 230, 253, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 4 * (1 - rippleProgress * 0.5);
      ctx.beginPath();
      ctx.arc(centerX, centerY, r1, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.7).toFixed(3)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(centerX, centerY, r2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    texture.needsUpdate = true;
  };

  return {
    texture,
    redraw,
    dispose: () => texture.dispose(),
  };
}

/**
 * High-resolution 2048x2048 (1:1 aspect ratio) transparent 1 cm x 1 cm coordinate glass plate texture.
 * Shows clean millimeter/centimeter grid, optional traced oil-film boundary, and half-cell counting highlights.
 */
export interface GridPlateTextureHandle {
  texture: THREE.CanvasTexture;
  redraw: (params: {
    showCountOverlay: boolean;
    meanRadiusCm: number;
    grid: GridCountResult;
  }) => void;
  dispose: () => void;
}

export function createGridPlateTexture(anisotropy = 16): GridPlateTextureHandle {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;

  const cellPx = size / GRID_CELLS;
  const pxPerCm = size / TRAY_INNER_CM;
  const centerX = size * 0.5 + 0.18 * pxPerCm;
  const centerY = size * 0.5 - 0.14 * pxPerCm;

  const redraw: GridPlateTextureHandle['redraw'] = ({
    showCountOverlay,
    meanRadiusCm,
    grid,
  }) => {
    ctx.clearRect(0, 0, size, size);

    // Subtle glass tint so the transparent plate reads cleanly against studio floor & water
    ctx.fillStyle = 'rgba(241, 248, 255, 0.12)';
    ctx.fillRect(0, 0, size, size);

    // 1. Half-cell counting highlight squares (when glass plate covers the tray)
    if (showCountOverlay) {
      for (let row = 0; row < GRID_CELLS; row++) {
        for (let col = 0; col < GRID_CELLS; col++) {
          const status = grid.cells[row * GRID_CELLS + col];
          const x = col * cellPx;
          const y = row * cellPx;

          if (status === 'full') {
            ctx.fillStyle = 'rgba(16, 185, 129, 0.30)';
            ctx.fillRect(x + 2, y + 2, cellPx - 4, cellPx - 4);
          } else if (status === 'half-plus') {
            ctx.fillStyle = 'rgba(5, 150, 105, 0.42)';
            ctx.fillRect(x + 2, y + 2, cellPx - 4, cellPx - 4);
            // Small crisp corner tick inside half-plus cell to denote ">= 0.5 counted"
            ctx.strokeStyle = 'rgba(4, 120, 87, 0.85)';
            ctx.lineWidth = 4;
            ctx.strokeRect(x + 4, y + 4, cellPx - 8, cellPx - 8);
          } else if (status === 'discard') {
            // Subtle cool-gray fill + single diagonal line to denote "< 0.5 discarded"
            ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
            ctx.fillRect(x + 2, y + 2, cellPx - 4, cellPx - 4);
            ctx.strokeStyle = 'rgba(100, 116, 139, 0.42)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(x + 12, y + cellPx - 12);
            ctx.lineTo(x + cellPx - 12, y + 12);
            ctx.stroke();
          }
        }
      }
    }

    // 2. Crisp 1 cm x 1 cm etched coordinate grid lines
    for (let i = 0; i <= GRID_CELLS; i++) {
      const pos = i * cellPx;
      const isMajor = i % 5 === 0;
      ctx.strokeStyle = isMajor
        ? 'rgba(15, 23, 42, 0.62)'
        : 'rgba(30, 41, 59, 0.32)';
      ctx.lineWidth = isMajor ? 4.5 : 2.2;

      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();
    }

    // 3. Clean edge ruler labels along top & left borders (cm)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.font = `700 32px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let cm = 5; cm <= 15; cm += 5) {
      ctx.fillText(`${cm}`, cm * cellPx, 10);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let cm = 5; cm <= 15; cm += 5) {
      ctx.fillText(`${cm}`, 12, cm * cellPx);
    }
    // Corner unit label "1 cm"
    ctx.font = `700 28px ${FONT_STACK}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillText('1 cm × 1 cm', size - 18, size - 14);

    // 4. Vivid colored marker pen outline of the oil film contour when placed over tray
    if (showCountOverlay && meanRadiusCm > 0.2) {
      const steps = 180;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const theta = (i / steps) * Math.PI * 2;
        const rPx = contourRadiusAt(theta, meanRadiusCm) * pxPerCm;
        const px = centerX + Math.cos(theta) * rPx;
        const py = centerY + Math.sin(theta) * rPx;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      // Soft outer glow + crisp dark-blue/teal marker stroke
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 14;
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 8;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    texture.needsUpdate = true;
  };

  return {
    texture,
    redraw,
    dispose: () => texture.dispose(),
  };
}
