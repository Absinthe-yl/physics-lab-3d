import { CameraPresetConfig } from '../../../core/types';

export type BungeeCameraPresetId = 'front' | 'critical' | 'angle';

export type BungeeGraphTab = 'a' | 'Ek' | 'Ep' | 'E';

export type BungeePhase = 'freefall' | 'accel_taut' | 'decel_taut' | 'bottom';

export const L0_MIN_M = 0.6;
export const L0_MAX_M = 1.8;
export const K_MIN_NM = 15;
export const K_MAX_NM = 80;
export const MASS_MIN_KG = 0.5;
export const MASS_MAX_KG = 2.5;
export const DEFAULT_GRAVITY = 10;

export interface BungeeConfig {
  /** Natural unstretched length l₀ (m) */
  l0: number;
  /** Elastic cord stiffness k (N/m) */
  k: number;
  /** Ball mass m (kg) */
  m: number;
  /** Gravitational acceleration g (m/s²) */
  g: number;
  /** Toggle 3D sculpted force arrows (mg, F弹) */
  showForces: boolean;
}

export interface BungeeCriticalMetrics {
  l0: number;
  t1: number;
  v1: number;
  omega: number;
  xEq: number;
  tEq: number;
  vMax: number;
  xBottom: number;
  tBottom: number;
  aBottom: number;
  ekMax: number;
  epBottom: number;
  eBottom: number;
  duration: number;
}

export interface BungeeTelemetry {
  /** Current playback time t (s) in [0, duration] */
  time: number;
  /** Full drop + rebound cycle duration (s) */
  duration: number;
  /** Downward depth x from O (m), x >= 0 */
  x: number;
  /** Speed magnitude |v| (m/s) */
  speed: number;
  /** Signed vertical velocity (m/s, downward positive) */
  vSigned: number;
  /** Signed vertical acceleration (m/s², downward positive) */
  aSigned: number;
  /** Acceleration magnitude |a| (m/s²) */
  aMag: number;
  /** Gravity mg (N) */
  mg: number;
  /** Elastic tension F弹 (N, upward magnitude) */
  fElastic: number;
  /** Kinetic energy Ek (J) */
  ek: number;
  /** Gravitational PE Ep = -mgx (J, zero at O) */
  ep: number;
  /** Ball mechanical energy E = Ek + Ep (J) */
  eTotal: number;
  /** Elastic potential energy Ep弹 = ½k(x - l₀)² (J) */
  epElastic: number;
  /** Whether ball is moving downward */
  descending: boolean;
  /** Whether cord is currently taut (x >= l₀) */
  isTaut: boolean;
  /** Whether user is directly dragging the ball in 3D */
  isDragging: boolean;
  /** Current motion stage */
  phase: BungeePhase;
  /** Concise Chinese stage name */
  phaseLabel: string;
  /** Active critical highlight if ball is near a key point */
  nearCritical: 'none' | 'taut' | 'eq' | 'bottom';
  /** Precomputed critical metrics for current parameters */
  metrics: BungeeCriticalMetrics;
}

export const INITIAL_BUNGEE_CONFIG: BungeeConfig = {
  l0: 1.2,
  k: 40,
  m: 1.0,
  g: DEFAULT_GRAVITY,
  showForces: true,
};

export const BUNGEE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.05, 2.75, 11.4],
    target: [-0.22, 2.05, 0],
  },
  {
    id: 'critical',
    label: '临界区',
    position: [0.35, 2.2, 5.4],
    target: [-0.15, 2.15, 0],
  },
  {
    id: 'angle',
    label: '斜视',
    position: [5.2, 3.6, 8.0],
    target: [-0.15, 2.4, 0],
  },
];
