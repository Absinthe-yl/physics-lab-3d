import { CameraPresetConfig } from '../../../core/types';

export type ExamCameraPresetId = 'overview' | 'platform' | 'conveyor' | 'bounce';

export interface ExamParams {
  /** Platform height H (m) */
  H: number;
  /** Block a mass m1 (kg) */
  m1: number;
  /** Block b mass m2 (kg) */
  m2: number;
  /** Initial compressed spring / string length l (m) */
  l: number;
  /** Conveyor roller radius r (m) */
  r: number;
  /** Friction coeff of a on platform & belt */
  mu1: number;
  /** Friction coeff of b on platform */
  mu2: number;
  /** Friction coeff of b on horizontal ground */
  mu3: number;
  /** Initial spring elastic potential energy Ep (J) */
  Ep: number;
  /** Conveyor belt roller angular speed omega (rad/s) */
  omega: number;
  /** Vertical restitution coefficient of b on ground */
  restitution: number;
  /** Gravity g (m/s^2) */
  g: number;
}

export const DEFAULT_EXAM_PARAMS: ExamParams = {
  H: 0.8,
  m1: 1.0,
  m2: 2.0,
  l: 0.049,
  r: 0.05,
  mu1: 0.5,
  mu2: 0.25,
  mu3: 0.1,
  Ep: 4.2,
  omega: 34,
  restitution: 0.5,
  g: 10,
};

export interface BounceEvent {
  index: number;
  time: number;
  /** Distance from right edge of platform (m) */
  dFromEdge: number;
  /** Pre-impact downward speed (m/s, positive) */
  vyBefore: number;
  /** Post-impact upward speed (m/s, positive) */
  vyAfter: number;
  /** Pre-impact horizontal speed (m/s) */
  vxBefore: number;
  /** Post-impact horizontal speed (m/s) */
  vxAfter: number;
  /** Maximum horizontal speed drop friction could cause (m/s) */
  maxDeltaVx: number;
  /** Peak height of subsequent bounce arc (m) */
  nextPeakHeight: number;
  /** Flight duration of subsequent arc (s) */
  nextFlightTime: number;
  /** Horizontal advance during subsequent arc (m) */
  nextDeltaX: number;
}

export interface KeyMoment {
  id: string;
  label: string;
  subQuestion: 1 | 2 | 3;
  time: number;
  camera: ExamCameraPresetId;
}

export interface SolvedExamSummary {
  /** Spring stiffness k (N/m) derived from Ep and exact expansion */
  k: number;
  /** Total spring expansion deltaX0 = x1 + x2 (m) */
  deltaX0: number;
  /** Block a spring-phase leftward displacement x1 (m) */
  x1: number;
  /** Block b spring-phase rightward displacement x2 (m) */
  x2: number;
  /** Natural spring length & platform length L = l + x1 + x2 (m) */
  L: number;
  /** Spring separation time t_spr (s) */
  tSpring: number;
  /** Block a launch speed onto conveyor va (m/s, magnitude) */
  va: number;
  /** Block b launch speed off platform vb (m/s, magnitude) */
  vb: number;
  /** Conveyor belt linear speed v0 = omega * r (m/s) */
  v0: number;
  /** Time when a stops on conveyor (leftmost turning point) */
  tATurn: number;
  /** Max leftward distance of a on conveyor (m, positive) */
  aMaxBeltDist: number;
  /** Time when a matches belt speed (or exits belt if v0 >= va) */
  tASync: number;
  /** Time when a returns to platform left edge X = 0 */
  tAReturn: number;
  /** Time when a stops on platform (or leaves right edge) */
  tAStop: number;
  /** Final resting X of a on platform (m, in [0, L] unless overshoot) */
  aFinalX: number;
  /** Whether a overshoots platform right edge */
  aOvershoot: boolean;
  /** Projectile drop time t1 (s) */
  tDrop: number;
  /** First impact distance from right edge d1 (m) */
  d1: number;
  /** All ground bounce events until b comes to rest */
  bounces: BounceEvent[];
  /** Horizontal distance from right edge where b stops moving horizontally d0 (m) */
  d0: number;
  /** Time when b stops horizontally (3rd impact for default params) */
  tBHorizStop: number;
  /** Time when b comes completely to rest vertically */
  tBFullStop: number;
  /** Total animation timeline duration (s) */
  totalDuration: number;
  /** Key moments for phase jumping */
  keyMoments: KeyMoment[];
}

export type BlockAPhase =
  | 'spring'
  | 'belt-decel'
  | 'belt-accel'
  | 'belt-sync'
  | 'platform-decel'
  | 'stopped'
  | 'overshoot-fall';

export type BlockBPhase =
  | 'spring'
  | 'projectile'
  | 'bounce-arc'
  | 'vertical-bounce'
  | 'stopped';

export interface SimulationState {
  t: number;
  /** Spring active (0 <= t <= tSpring) */
  springActive: boolean;
  /** String intact (t === 0) */
  stringIntact: boolean;
  /** Current spring length (m) */
  springLength: number;
  /** Spring force magnitude (N) */
  springForce: number;

  /** Block a physical coordinates: X=0 at platform left edge, Y=H on platform */
  ax: number;
  ay: number;
  avx: number;
  avy: number;
  /** Net horizontal friction force on a (N, signed) */
  aFriction: number;
  aPhase: BlockAPhase;
  aPhaseLabel: string;

  /** Block b physical coordinates: X=L at platform right edge, Y=0 on ground */
  bx: number;
  by: number;
  bvx: number;
  bvy: number;
  /** Distance of b from platform right edge (m, >= 0 after launch) */
  bDistFromEdge: number;
  /** Horizontal friction force on b during platform phase (N, signed) */
  bFriction: number;
  bPhase: BlockBPhase;
  bPhaseLabel: string;
  /** Number of ground impacts completed up to time t */
  impactsDone: number;
  /** Active bounce flash intensity (0..1) right after a ground hit */
  impactFlash: number;
  /** Index (0-based) of most recent impact */
  lastImpactIndex: number;

  /** Conveyor belt cumulative linear travel (m) */
  beltTravel: number;
  /** Roller rotation angle (rad, clockwise positive) */
  rollerAngle: number;
}

export const EXAM_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'overview',
    label: '全景',
    position: [0.3, 4.9, 15.8],
    target: [0.3, 3.2, 0],
  },
  {
    id: 'platform',
    label: '弹簧高台',
    position: [-0.6, 7.6, 5.4],
    target: [-0.6, 6.45, 0],
  },
  {
    id: 'conveyor',
    label: '传送带',
    position: [-3.9, 7.8, 7.0],
    target: [-3.9, 6.25, 0],
  },
  {
    id: 'bounce',
    label: '弹跳落点',
    position: [3.6, 3.8, 9.6],
    target: [3.6, 2.2, 0],
  },
];
