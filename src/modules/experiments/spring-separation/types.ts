import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export const GRAVITY_G = 10; // m/s² (高中物理常规取值)

export type SpringModuleMode = 'separation' | 'oscillator';
export type SeparationSubMode = 'pull-up' | 'compress-release';
export type SpringCameraPresetId = 'front' | 'iso' | 'closeup';

export interface SpringSeparationConfig {
  mode: SpringModuleMode;
  separationSubMode: SeparationSubMode;
  /** 上物块 A 质量 (kg) */
  massA: number;
  /** 下物块 B 质量 (kg) */
  massB: number;
  /** 竖直振子单物块质量 (kg) */
  oscMass: number;
  /** 弹簧劲度系数 k (N/m) */
  stiffnessK: number;
  /** 上拉模式共同向上加速度 a (m/s²) */
  pullAccel: number;
  /** 压缩弹起模式初始压缩量 (m，相对原长向下为正) */
  initialCompressionM: number;
  /** 竖直振子初始偏离平衡位置位移 (m，向上为正，向下为负) */
  oscAmplitudeM: number;
}

export const INITIAL_SPRING_CONFIG: SpringSeparationConfig = {
  mode: 'separation',
  separationSubMode: 'pull-up',
  massA: 1.2,
  massB: 1.0,
  oscMass: 1.5,
  stiffnessK: 80,
  pullAccel: 2.0,
  initialCompressionM: 0.60,
  oscAmplitudeM: -0.22,
};

export interface SpringCameraPreset extends CameraPresetConfig {
  id: SpringCameraPresetId;
}

export const SPRING_CAMERA_PRESETS: SpringCameraPreset[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 3.15, 13.8],
    target: [0, 2.85, 0],
  },
  {
    id: 'iso',
    label: '斜视',
    position: [7.6, 4.9, 11.4],
    target: [0, 2.85, 0],
  },
  {
    id: 'closeup',
    label: '近景',
    position: [1.8, 3.45, 7.6],
    target: [0, 3.15, 0],
  },
];

/** 实时动力学采样状态（解析解，零抖动） */
export interface SpringPhysicsState {
  t: number;
  duration: number;
  /** 原长位置 y = 0 (m)，向上为正 */
  yNatural: number;
  /** 平衡位置 yEq (m，负值表示在原长下方) */
  yEq: number;
  /** 初始位置 yInit (m) */
  yInit: number;
  /** 分离临界位置 ySep (m)，无法分离时为 null */
  ySep: number | null;
  /** 分离临界时刻 tSep (s)，无法分离时为 null */
  tSep: number | null;
  /** 当前是否已经分离 */
  isSeparated: boolean;
  /** 当前是否处于分离临界瞬间窗口 */
  atSeparationInstant: boolean;
  /** 压缩弹起模式是否能达到分离条件 (x初 >= 2x平衡) */
  willSeparate: boolean;

  /** 物块 B 上表面（弹簧顶端）相对原长位移 yB (m) */
  yB: number;
  /** 物块 A 底面相对原长位移 yA (m)，接触时 yA === yB */
  yA: number;
  vB: number;
  vA: number;
  aB: number;
  aA: number;

  /** 弹簧弹力 F弹 (N，向上为正) */
  springForceN: number;
  /** A 与 B 间相互作用支持力 N (N，>= 0) */
  normalForceN: number;
  /** 外加向上拉力 F拉 (N) */
  pullForceN: number;
  /** 振子回复力 F回 = -kx (N) */
  restoringForceN: number;

  /** 相对平衡位置的位移 x = y - yEq (m) */
  dispFromEq: number;
  /** 相对初始位置向上位移 s (m) */
  dispFromInit: number;

  /** 竖直振子周期 T (s) */
  periodS: number;
  /** 能量 (J) */
  kineticEnergyJ: number;
  gravPotentialJ: number;
  elasticPotentialJ: number;
  totalEnergyJ: number;
}

export interface SpringTelemetry extends SpringPhysicsState {
  playing: boolean;
  speed: number;
  isDragging: boolean;
  phaseLabel: string;
}

export interface SpringLabels {
  fSpring: ProjectedPoint;
  fNormal: ProjectedPoint;
  fPull: ProjectedPoint;
  mg: ProjectedPoint;
  fRestoring: ProjectedPoint;
  vel: ProjectedPoint;
  sepRing: ProjectedPoint;
  eqMark: ProjectedPoint;
  natMark: ProjectedPoint;
}
