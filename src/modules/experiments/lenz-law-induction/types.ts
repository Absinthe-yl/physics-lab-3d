import { CameraPresetConfig } from '../../../core/types';

export type MagnetPolarity = 1 | -1; // +1: N极朝下 (B原向下), -1: S极朝下 (B原向上)

export type AutoMotionMode = 'idle' | 'insert' | 'extract';

export type LenzVerdict = 'oppose' | 'assist' | 'static';

export interface LenzLawConfig {
  /** +1: N 极朝下, -1: S 极朝下 */
  polarity: MagnetPolarity;
  /** 螺线管匝数 N (100 ~ 500) */
  turns: number;
  /** 自动插拔速度 (0.6 ~ 3.6) */
  autoSpeed: number;
  /** 闭合回路总电阻 R (Ω, 5 ~ 25) */
  resistanceOhm: number;
  /** 是否显示 3D 磁场与磁力矢量 */
  showFieldArrows: boolean;
}

export interface LenzHistorySample {
  t: number;
  fluxMwb: number;
  currentMa: number;
}

export interface LenzTelemetry {
  /** 磁铁中心相对线圈中心的高度 y (0 = 线圈正中, 2.6 = 线圈上方) */
  yMag: number;
  /** 磁铁竖直速度 (向下插入为负, 向上拔出为正) */
  vMag: number;
  /** 穿过单匝线圈的磁通量 Φ (mWb, 向下为正) */
  fluxMwb: number;
  /** 磁通量绝对值 |Φ| (mWb) */
  absFluxMwb: number;
  /** 磁通量变化率 dΦ/dt (mWb/s) */
  dFluxDtMwbPerS: number;
  /** 感应电动势 E = -N dΦ/dt (V) */
  emfV: number;
  /** 感应电流 I = E / R (mA) */
  currentMa: number;
  /** 原磁场方向: -1 向下, +1 向上 */
  bOrigDir: -1 | 1;
  /** 感应磁场方向: -1 向下, +1 向上, 0 无 */
  bIndDir: -1 | 0 | 1;
  /** 线圈对磁铁的安培力/磁力方向: +1 向上(来拒), -1 向下(去留), 0 无 */
  forceDir: -1 | 0 | 1;
  /** 楞次定律即时判定 */
  verdict: LenzVerdict;
  /** 螺线管上端等效磁极 */
  coilTopPole: 'N' | 'S' | 'none';
  /** 当前自动运动状态 */
  autoMode: AutoMotionMode;
  /** 最近若干秒的 Φ-t / I-t 历史波形 */
  history: LenzHistorySample[];
}

export type LenzCameraPresetId = 'front' | 'closeup' | 'meter' | 'top';

export const INITIAL_LENZ_CONFIG: LenzLawConfig = {
  polarity: 1,
  turns: 300,
  autoSpeed: 1.8,
  resistanceOhm: 10,
  showFieldArrows: true,
};

export const LENZ_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.15, 4.6, 11.8],
    target: [0.05, 1.85, 0.05],
    minHorizontalHalfSpan: 5.2,
  },
  {
    id: 'closeup',
    label: '线圈近景',
    position: [-1.45, 3.05, 5.2],
    target: [-1.85, 1.95, 0.1],
    minHorizontalHalfSpan: 2.3,
  },
  {
    id: 'meter',
    label: '检流计',
    position: [2.2, 2.35, 4.35],
    target: [2.15, 1.05, 0.1],
    minHorizontalHalfSpan: 1.8,
  },
  {
    id: 'top',
    label: '俯视',
    position: [0.1, 10.4, 3.6],
    target: [0.05, 0.85, 0.05],
    minHorizontalHalfSpan: 4.9,
  },
];
