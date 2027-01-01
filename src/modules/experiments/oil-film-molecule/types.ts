import { CameraPresetConfig } from '../../../core/types';

export type OilFilmCameraPresetId = 'overview' | 'top' | 'micro';

export type ExperimentStep = 1 | 2 | 3 | 4 | 5;

export type ErrorPresetId = 'standard' | 'thick-powder' | 'evaporated';

export type GridCellStatus = 'empty' | 'discard' | 'half-plus' | 'full';

export interface OilFilmConfig {
  /** Current experiment step: 1 撒粉 -> 2 滴液 -> 3 散开 -> 4 数格 -> 5 算直径 */
  step: ExperimentStep;
  /** Error analysis preset */
  errorPreset: ErrorPresetId;
  /** Denominator of volumetric concentration c = 1 / concentrationDenom (e.g. 1000 means 1/1000) */
  concentrationDenom: number;
  /** Number of drops per 1 mL of solution (e.g. 100 drops/mL) */
  dropsPerMl: number;
  /** Toggle 3D microscopic single-molecule layer cutaway model */
  showMicroModel: boolean;
}

export interface GridCountResult {
  /** Grid resolution (20 x 20 cells, each 1 cm x 1 cm) */
  gridSize: number;
  /** Per-cell status row-major (length = gridSize * gridSize) */
  cells: GridCellStatus[];
  /** Number of cells fully inside the oil film */
  fullCount: number;
  /** Number of boundary cells with coverage >= 0.5 (counted) */
  halfPlusCount: number;
  /** Number of boundary cells with 0 < coverage < 0.5 (discarded) */
  discardCount: number;
  /** Total counted squares n = fullCount + halfPlusCount */
  countedTotal: number;
}

export interface OilFilmTelemetry {
  step: ExperimentStep;
  errorPreset: ErrorPresetId;
  /** Nominal volume of 1 drop in mL */
  dropVolumeMl: number;
  /** Nominal volume of pure oleic acid in 1 drop (m^3) */
  pureVolumeM3: number;
  /** Actual physical film area on water (cm^2) */
  actualAreaCm2: number;
  /** Equivalent mean radius of the organic oil film (cm) */
  meanRadiusCm: number;
  /** Grid counting result using half-cell rule */
  grid: GridCountResult;
  /** Measured area S = n * 1 cm^2 (cm^2) */
  measuredAreaCm2: number;
  /** Measured area S in m^2 */
  measuredAreaM2: number;
  /** Estimated molecular diameter d = V纯 / S (m) */
  diameterM: number;
  /** True reference molecular diameter (m) */
  trueDiameterM: number;
  /** Relative error percentage (d - d真) / d真 * 100 */
  relativeErrorPct: number;
}

export interface ErrorPresetMeta {
  id: ErrorPresetId;
  label: string;
  shortLabel: string;
  conclusion: string;
  /** Factor applied to actual pure oleic acid amount (>1 when alcohol evaporates) */
  actualConcFactor: number;
  /** Factor applied to spreading efficiency (<1 when powder is too thick) */
  spreadEfficiency: number;
}

export const TRAY_INNER_CM = 20;
export const GRID_CELLS = 20;
export const TRUE_DIAMETER_M = 6.0e-10;

export const ERROR_PRESETS: ErrorPresetMeta[] = [
  {
    id: 'standard',
    label: '标准规范操作',
    shortLabel: '标准操作',
    conclusion: '痱子粉薄而均匀，油膜充分散开，d 接近 6.0×10⁻¹⁰ m',
    actualConcFactor: 1.0,
    spreadEfficiency: 1.0,
  },
  {
    id: 'thick-powder',
    label: '痱子粉撒太厚',
    shortLabel: '粉层过厚',
    conclusion: '油膜阻力增大未能充分散开，S 偏小 → d 偏大',
    actualConcFactor: 1.0,
    spreadEfficiency: 0.64,
  },
  {
    id: 'evaporated',
    label: '酒精挥发浓度偏高',
    shortLabel: '酒精挥发',
    conclusion: '实际纯油酸偏多使油膜面积 S 偏大，按标称 V纯 计算 → d 偏小',
    actualConcFactor: 1.38,
    spreadEfficiency: 1.0,
  },
];

export const STEP_ITEMS: { step: ExperimentStep; shortLabel: string; title: string }[] = [
  { step: 1, shortLabel: '1 撒粉', title: '水盘均匀撒痱子粉' },
  { step: 2, shortLabel: '2 滴液', title: '滴管滴加 1 滴油酸溶液' },
  { step: 3, shortLabel: '3 散开', title: '油膜推开痱子粉稳定成单层' },
  { step: 4, shortLabel: '4 数格', title: '盖坐标方格板描边数格' },
  { step: 5, shortLabel: '5 算直径', title: '代入 d = V纯 / S 估测直径' },
];

export const INITIAL_OIL_FILM_CONFIG: OilFilmConfig = {
  step: 1,
  errorPreset: 'standard',
  concentrationDenom: 1000,
  dropsPerMl: 100,
  showMicroModel: false,
};

export const OIL_FILM_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'overview',
    label: '总览',
    position: [0.55, 8.6, 10.6],
    target: [0.55, 0.55, 0.35],
  },
  {
    id: 'top',
    label: '俯视数格',
    position: [-1.25, 10.0, 0.55],
    target: [-1.25, 0.38, 0.0],
  },
  {
    id: 'micro',
    label: '微观单层',
    position: [-3.35, 3.05, 4.35],
    target: [-1.55, 0.85, 0.55],
  },
];
