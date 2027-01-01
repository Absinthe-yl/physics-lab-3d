import {
  ERROR_PRESETS,
  ErrorPresetId,
  ErrorPresetMeta,
  GRID_CELLS,
  GridCellStatus,
  GridCountResult,
  OilFilmConfig,
  OilFilmTelemetry,
  TRAY_INNER_CM,
  TRUE_DIAMETER_M,
} from './types';

/**
 * Raw organic radial modulation for the oil film contour.
 * Deterministic harmonics give a realistic, smooth, non-circular monolayer silhouette.
 */
function rawContourModulation(theta: number): number {
  return (
    1.0 +
    0.105 * Math.cos(2 * theta - 0.45) +
    0.082 * Math.sin(3 * theta + 0.75) +
    0.052 * Math.cos(4 * theta + 1.35) -
    0.036 * Math.sin(5 * theta - 0.3)
  );
}

// Precompute RMS normalization so area of r(theta) = meanRadius * contourRadiusFactor(theta)
// equals pi * meanRadius^2 with high accuracy.
const CONTOUR_RMS = (() => {
  const N = 360;
  let sumSq = 0;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const v = rawContourModulation(t);
    sumSq += v * v;
  }
  return Math.sqrt(sumSq / N);
})();

/** Normalized radial factor around the oil film center. */
export function contourRadiusFactor(theta: number): number {
  return rawContourModulation(theta) / CONTOUR_RMS;
}

/** Radius (in cm) of the organic oil film contour at polar angle theta. */
export function contourRadiusAt(theta: number, meanRadiusCm: number): number {
  return meanRadiusCm * contourRadiusFactor(theta);
}

export function getErrorPresetMeta(id: ErrorPresetId): ErrorPresetMeta {
  return ERROR_PRESETS.find((p) => p.id === id) ?? ERROR_PRESETS[0];
}

/**
 * Compute exact grid cell occupancy using 6x6 sub-cell quadrature per 1 cm x 1 cm cell
 * and apply the textbook half-cell counting rule:
 *   coverage >= 0.5 -> counted (1 cm^2)
 *   coverage <  0.5 -> discarded
 */
export function computeGridCount(meanRadiusCm: number): GridCountResult {
  const cells: GridCellStatus[] = new Array(GRID_CELLS * GRID_CELLS);
  const halfTray = TRAY_INNER_CM / 2;
  const cellCm = TRAY_INNER_CM / GRID_CELLS; // 1.0 cm
  const subN = 6;
  const totalSamples = subN * subN;

  let fullCount = 0;
  let halfPlusCount = 0;
  let discardCount = 0;

  // Slight organic center offset (0.18 cm, -0.14 cm) for natural realism
  const cx = 0.18;
  const cy = -0.14;

  for (let row = 0; row < GRID_CELLS; row++) {
    const y0 = -halfTray + row * cellCm;
    for (let col = 0; col < GRID_CELLS; col++) {
      const x0 = -halfTray + col * cellCm;

      // Quick bounding-box rejection
      const midX = x0 + cellCm * 0.5 - cx;
      const midY = y0 + cellCm * 0.5 - cy;
      const distCenter = Math.hypot(midX, midY);
      const maxPossibleR = meanRadiusCm * 1.28 + cellCm * 0.8;
      const minPossibleR = meanRadiusCm * 0.72 - cellCm * 0.8;

      let status: GridCellStatus;
      if (distCenter > maxPossibleR) {
        status = 'empty';
      } else if (minPossibleR > 0 && distCenter < minPossibleR) {
        status = 'full';
        fullCount++;
      } else {
        let inside = 0;
        for (let sy = 0; sy < subN; sy++) {
          const py = y0 + ((sy + 0.5) / subN) * cellCm - cy;
          for (let sx = 0; sx < subN; sx++) {
            const px = x0 + ((sx + 0.5) / subN) * cellCm - cx;
            const r = Math.hypot(px, py);
            const theta = Math.atan2(py, px);
            if (r <= contourRadiusAt(theta, meanRadiusCm)) {
              inside++;
            }
          }
        }
        const frac = inside / totalSamples;
        if (frac >= 0.99) {
          status = 'full';
          fullCount++;
        } else if (frac >= 0.5) {
          status = 'half-plus';
          halfPlusCount++;
        } else if (frac > 0.02) {
          status = 'discard';
          discardCount++;
        } else {
          status = 'empty';
        }
      }

      cells[row * GRID_CELLS + col] = status;
    }
  }

  return {
    gridSize: GRID_CELLS,
    cells,
    fullCount,
    halfPlusCount,
    discardCount,
    countedTotal: fullCount + halfPlusCount,
  };
}

/**
 * Evaluate complete physical & experimental telemetry for the oil film experiment.
 */
export function evaluateOilFilm(config: OilFilmConfig): OilFilmTelemetry {
  const preset = getErrorPresetMeta(config.errorPreset);
  const dropVolumeMl = 1 / config.dropsPerMl;
  // Nominal pure oleic acid volume in 1 drop: V纯 = c * V1 (1 mL = 1e-6 m^3)
  const pureVolumeM3 = (dropVolumeMl / config.concentrationDenom) * 1e-6;

  // Actual physical oil film area on water (m^2 -> cm^2)
  const actualPureM3 = pureVolumeM3 * preset.actualConcFactor;
  const rawAreaM2 = (actualPureM3 / TRUE_DIAMETER_M) * preset.spreadEfficiency;
  // Keep physically within tray margins [30 cm^2, 265 cm^2]
  const actualAreaCm2 = Math.min(265, Math.max(30, rawAreaM2 * 1e4));
  const meanRadiusCm = Math.sqrt(actualAreaCm2 / Math.PI);

  const grid = computeGridCount(meanRadiusCm);
  const measuredAreaCm2 = Math.max(1, grid.countedTotal);
  const measuredAreaM2 = measuredAreaCm2 * 1e-4;
  const diameterM = pureVolumeM3 / measuredAreaM2;
  const relativeErrorPct = ((diameterM - TRUE_DIAMETER_M) / TRUE_DIAMETER_M) * 100;

  return {
    step: config.step,
    errorPreset: config.errorPreset,
    dropVolumeMl,
    pureVolumeM3,
    actualAreaCm2,
    meanRadiusCm,
    grid,
    measuredAreaCm2,
    measuredAreaM2,
    diameterM,
    trueDiameterM: TRUE_DIAMETER_M,
    relativeErrorPct,
  };
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  '-': '⁻',
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
};

function toSuperscript(exp: number): string {
  return String(exp)
    .split('')
    .map((ch) => SUPERSCRIPT_MAP[ch] ?? ch)
    .join('');
}

/**
 * Format a positive physical quantity in Chinese high-school textbook scientific notation,
 * e.g. 5.99 × 10⁻¹⁰ (no middle dot, no caret).
 */
export function formatSci(value: number, digits = 2): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  const exp = Math.floor(Math.log10(Math.abs(value)));
  const mantissa = value / Math.pow(10, exp);
  return `${mantissa.toFixed(digits)} × 10${toSuperscript(exp)}`;
}
