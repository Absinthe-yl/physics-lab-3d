import { CameraPresetConfig } from '../../../core/types';

export type CollisionMode = 'elastic' | 'inelastic' | 'spring';

export type CollisionPhase = 'before' | 'contact' | 'after';

export type CollisionCameraPresetId = 'front' | 'iso' | 'top';

export interface CollisionConfig {
  mode: CollisionMode;
  m1: number; // kg (0.5 - 5.0)
  m2: number; // kg (0.5 - 5.0)
  v1: number; // m/s (-4.0 - +6.0)
  v2: number; // m/s (-4.0 - +4.0)
  k: number; // N/m (20 - 120)
  x1Init: number; // m
  x2Init: number; // m
}

export interface CollisionTelemetry {
  time: number;
  duration: number;
  x1: number;
  x2: number;
  v1: number;
  v2: number;
  p1: number;
  p2: number;
  pTotal: number;
  pInitial: number;
  ek1: number;
  ek2: number;
  epSpring: number;
  eLoss: number;
  eTotal: number;
  eInitial: number;
  vCommon: number;
  epMax: number;
  springCompression: number; // analytical compression (m)
  springVisualLen: number; // visual spring length (m)
  phase: CollisionPhase;
  willCollide: boolean;
  tImpact: number | null;
  tMinDist: number | null;
  tSeparate: number | null;
}

export interface CollisionPresetItem {
  id: string;
  label: string;
  config: Partial<CollisionConfig>;
}

export const TRACK_LENGTH_M = 6.0; // 0 cm to 600 cm
export const TRACK_HALF_M = TRACK_LENGTH_M / 2; // 3.0 m
export const TRACK_LIMIT_M = 2.66; // safe glider center stop before end bumpers
export const WORLD_SCALE = 2.0; // 1 m = 2.0 world units (12.0 world units track)

export const GLIDER_LENGTH_M = 0.46;
export const GLIDER_HALF_M = GLIDER_LENGTH_M / 2;
export const BUMPER_LEN_M = 0.05;
export const SPRING_REST_LEN_M = 0.85;
export const SPRING_MIN_LEN_M = 0.16;

export const INITIAL_COLLISION_CONFIG: CollisionConfig = {
  mode: 'elastic',
  m1: 2.0,
  m2: 2.0,
  v1: 4.0,
  v2: 0.0,
  k: 50,
  x1Init: -1.5,
  x2Init: 0.4,
};

export const COLLISION_PRESETS: CollisionPresetItem[] = [
  {
    id: 'equal-exchange',
    label: '等质量交换速度',
    config: {
      mode: 'elastic',
      m1: 2.0,
      m2: 2.0,
      v1: 4.0,
      v2: 0.0,
      x1Init: -1.5,
      x2Init: 0.4,
    },
  },
  {
    id: 'heavy-hits-light',
    label: '大碰小同向',
    config: {
      mode: 'elastic',
      m1: 4.0,
      m2: 1.0,
      v1: 3.5,
      v2: 0.0,
      x1Init: -1.6,
      x2Init: 0.2,
    },
  },
  {
    id: 'light-rebounds',
    label: '小碰大反弹',
    config: {
      mode: 'elastic',
      m1: 1.0,
      m2: 4.0,
      v1: 4.5,
      v2: 0.0,
      x1Init: -1.5,
      x2Init: 0.4,
    },
  },
  {
    id: 'inelastic-common',
    label: '完全非弹性共速',
    config: {
      mode: 'inelastic',
      m1: 2.0,
      m2: 2.0,
      v1: 4.0,
      v2: 0.0,
      x1Init: -1.5,
      x2Init: 0.3,
    },
  },
  {
    id: 'spring-max-ep',
    label: '弹簧最大势能',
    config: {
      mode: 'spring',
      m1: 2.0,
      m2: 2.0,
      v1: 4.0,
      v2: 0.0,
      k: 50,
      x1Init: -1.7,
      x2Init: 0.6,
    },
  },
];

export const COLLISION_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 2.35, 13.8],
    target: [0, 1.05, 0],
  },
  {
    id: 'iso',
    label: '斜视',
    position: [6.4, 5.2, 11.8],
    target: [0, 0.95, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0, 13.2, 2.2],
    target: [0, 0.9, 0],
  },
];
