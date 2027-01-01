import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

/** 当地重力加速度标准值 g (m/s²) */
export const GRAVITY_G = 9.8;

/** 打点计时器交流电周期 T (s, 50 Hz) */
export const TICK_PERIOD_T = 0.02;

/** 相邻计数点时间间隔 Tc (s, 每 4 个打点间隔取 1 个计数点) */
export const COUNT_POINT_INTERVAL = 0.08;

/** 最大自由下落高度 (m, 对应 0 到 92 cm 有效落程) */
export const MAX_FALL_H = 0.92;

export type TickerTimerType = 'spark' | 'electromagnetic';
export type MechanicalEnergyPresetId = 'standard' | 'ideal' | 'tilted' | 'custom';
export type MechanicalEnergyCameraId = 'front' | 'iso' | 'tape';

export interface MechanicalEnergyConfig {
  /** 重锤质量 m (kg) */
  massKg: number;
  /** 空气与纸带阻力等效减速度 f/m (m/s²)，范围 [0, 0.8] */
  dragAccel: number;
  /** 打点计时器类型 */
  timerType: TickerTimerType;
  /** 当前预设标识 */
  presetId: MechanicalEnergyPresetId;
}

export const INITIAL_ME_CONFIG: MechanicalEnergyConfig = {
  massKg: 0.2,
  dragAccel: 0.18,
  timerType: 'spark',
  presetId: 'standard',
};

export interface MechanicalEnergyPresetOption {
  id: Exclude<MechanicalEnergyPresetId, 'custom'>;
  label: string;
  massKg: number;
  dragAccel: number;
}

export const ME_EXPERIMENT_PRESETS: MechanicalEnergyPresetOption[] = [
  {
    id: 'standard',
    label: '标准实验（微弱阻力）',
    massKg: 0.2,
    dragAccel: 0.18,
  },
  {
    id: 'ideal',
    label: '理想无阻力（严格守恒）',
    massKg: 0.2,
    dragAccel: 0,
  },
  {
    id: 'tilted',
    label: '纸带未竖直（大阻力误差）',
    massKg: 0.2,
    dragAccel: 0.68,
  },
];

export interface MechanicalEnergyCameraPreset extends CameraPresetConfig {
  id: MechanicalEnergyCameraId;
}

export const ME_CAMERA_PRESETS: MechanicalEnergyCameraPreset[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.35, 3.25, 13.6],
    target: [0.35, 2.95, 0],
  },
  {
    id: 'iso',
    label: '斜视',
    position: [7.4, 4.75, 10.8],
    target: [0.3, 2.95, 0],
  },
  {
    id: 'tape',
    label: '纸带近景',
    position: [0.95, 4.2, 6.4],
    target: [0.65, 3.65, 0.15],
  },
];

/** 纸带计数点测量数据（由平均速度法求瞬时速度，避免循环论证） */
export interface CountingPointData {
  index: number;
  label: string;
  t: number;
  /** 从 O 点算起的下落高度 hₙ (m) */
  h: number;
  /** 前一打点位置 h(tₙ - T) (m) */
  hPrev: number;
  /** 后一打点位置 h(tₙ + T) (m) */
  hNext: number;
  /** 平均速度法瞬时速度 vₙ = (hₙ₊₁ - hₙ₋₁) / (2T) (m/s) */
  vMeasured: number;
  /** ½vₙ² (m²/s²) */
  halfV2: number;
  /** 重力势能减少量 ΔEp = mghₙ (J) */
  deltaEp: number;
  /** 动能增加量 ΔEk = ½mvₙ² (J) */
  deltaEk: number;
  /** 是否已在当前时刻打出 */
  punched: boolean;
}

export interface MechanicalEnergyState {
  t: number;
  duration: number;
  /** 有效下落加速度 a实 = g - f/m (m/s²) */
  effectiveG: number;
  /** 当前下落高度 h (m) */
  h: number;
  /** 当前瞬时速度 v (m/s) */
  v: number;
  /** 当前 ½v² (m²/s²) */
  halfV2: number;
  /** 重力 mg (N) */
  gravityN: number;
  /** 阻力 f (N) */
  dragN: number;
  /** 重力势能减少量 ΔEp = mgh (J) */
  deltaEp: number;
  /** 动能增加量 ΔEk = ½mv² (J) */
  deltaEk: number;
  /** 阻力损耗热能 Q = ΔEp - ΔEk (J) */
  energyLossQ: number;
  /** 相对误差 (ΔEp - ΔEk) / ΔEp (%) */
  relativeErrorPct: number;
  /** 是否已落到缓冲海绵垫 */
  hasLanded: boolean;
  /** 当前最近的计数点编号（0–5） */
  nearestPointIndex: number;
  /** O, 1, 2, 3, 4, 5 六个计数点数据 */
  countingPoints: CountingPointData[];
}

export interface MechanicalEnergyTelemetry extends MechanicalEnergyState {
  playing: boolean;
  speed: number;
  isDragging: boolean;
  phaseLabel: string;
}

export interface MechanicalEnergyLabels {
  mg: ProjectedPoint;
  drag: ProjectedPoint;
  vel: ProjectedPoint;
  vernier: ProjectedPoint;
  timerBadge: ProjectedPoint;
}
