import { CameraPresetConfig } from '../../../core/types';

export type PursuitScenarioId = 'accel-vs-uniform' | 'brake-avoid' | 'delayed-chase';

export type PursuitChartMode = 'vt' | 'xt';

export type PursuitCameraPresetId = 'front' | 'iso' | 'top';

export interface PursuitConfig {
  scenario: PursuitScenarioId;
  /** 初始车距 x₀ = xB(0) - xA(0) (m) */
  initialGap: number;
  /** 后车 A 初速度 vA0 (m/s) */
  vA0: number;
  /** 后车 A 加速度 aA (m/s²) */
  aA: number;
  /** 前车 B 初速度 vB0 (m/s) */
  vB0: number;
  /** 前车 B 加速度 aB (m/s²) */
  aB: number;
  /** 后车 A 延迟启动时间 (s) */
  delayA: number;
  /** 是否显示速度矢量与 3D 临界标记 */
  showVectors: boolean;
}

export interface PursuitScenarioPreset {
  id: PursuitScenarioId;
  label: string;
  shortLabel: string;
  config: Omit<PursuitConfig, 'showVectors'>;
}

export const PURSUIT_SCENARIOS: PursuitScenarioPreset[] = [
  {
    id: 'accel-vs-uniform',
    label: '匀加速追匀速',
    shortLabel: '匀加速追匀速',
    config: {
      scenario: 'accel-vs-uniform',
      initialGap: 16,
      vA0: 0,
      aA: 2.0,
      vB0: 8.0,
      aB: 0,
      delayA: 0,
    },
  },
  {
    id: 'brake-avoid',
    label: '刹车防撞临界',
    shortLabel: '刹车防撞',
    config: {
      scenario: 'brake-avoid',
      initialGap: 36,
      vA0: 20.0,
      aA: -2.0,
      vB0: 8.0,
      aB: 0,
      delayA: 0,
    },
  },
  {
    id: 'delayed-chase',
    label: '先后启动追及',
    shortLabel: '先后启动',
    config: {
      scenario: 'delayed-chase',
      initialGap: 16,
      vA0: 10.0,
      aA: 0,
      vB0: 0,
      aB: 2.0,
      delayA: 0,
    },
  },
];

export const INITIAL_PURSUIT_CONFIG: PursuitConfig = {
  ...PURSUIT_SCENARIOS[0].config,
  showVectors: true,
};

export interface CarState {
  x: number;
  v: number;
  a: number;
  stopped: boolean;
  waiting: boolean;
}

export interface PursuitMeetPoint {
  t: number;
  x: number;
}

export interface PursuitEqualSpeedPoint {
  t: number;
  v: number;
  xA: number;
  xB: number;
  /** xB - xA */
  gap: number;
  kind: 'max-gap' | 'min-gap' | 'tangent' | 'equal';
}

export interface PursuitSamplePoint {
  t: number;
  xA: number;
  xB: number;
  vA: number;
  vB: number;
  gap: number;
}

export interface PursuitSolution {
  duration: number;
  tStopA: number | null;
  tStopB: number | null;
  equalSpeed: PursuitEqualSpeedPoint | null;
  meetPoints: PursuitMeetPoint[];
  /** 全程最小车距 min(xB - xA)，若发生追上则为 <= 0 */
  minGap: number;
  /** 全程最大车距 max(xB - xA) */
  maxGap: number;
  /** 刹车场景下的临界不相撞最小初距或临界加速度提示值 */
  criticalGap: number | null;
  maxSpeed: number;
  maxPos: number;
  samples: PursuitSamplePoint[];
}

export interface PursuitTelemetry {
  t: number;
  duration: number;
  playing: boolean;
  carA: CarState;
  carB: CarState;
  /** 有符号车距 xB - xA (m)，正值表示 B 在前，负值表示 A 已反超 */
  gap: number;
  /** 当前所处运动阶段简述 */
  phaseLabel: string;
}

export const TRACK_LENGTH_M = 100;

export const PURSUIT_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视全景',
    position: [0, 3.6, 13.8],
    target: [0, 0.35, 0],
  },
  {
    id: 'iso',
    label: '斜视立体',
    position: [-7.2, 5.2, 10.6],
    target: [0, 0.3, 0],
  },
  {
    id: 'top',
    label: '俯视刻度',
    position: [0, 12.6, 3.2],
    target: [0, 0.25, 0],
  },
];
