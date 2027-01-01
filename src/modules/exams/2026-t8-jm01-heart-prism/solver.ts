import { HeartPrismPoint2D, HeartPrismStageId, HeartPrismState } from './types';

/**
 * Exact analytical geometry & optical timing for:
 * 2027届高三T8联考（八省12月联考）物理试卷（JM01） 第13题
 *
 * Local coordinates (u, v) in units of semicircle radius R, with d = (0, 0):
 *   a  = (-2, 0),  O1 = (-1, 0),  d = (0, 0),  O2 = (1, 0),  c = (2, 0)
 *   b  = (0, -2√3)
 *   e  = (-1.5, √3/2)           (∠eO1a = 60°)
 *   f  = (-1.5, -√3/2)          (on ab, s1 = √3 R, i2 = 60° > C = 45° TIR)
 *   g  = (0.75, -5√3/4)         (on bc, s2 = 3√3/2 R, perpendicular exit 0°)
 */

const SQRT3 = Math.sqrt(3);
const SQRT2 = Math.sqrt(2);
const SQRT6 = Math.sqrt(6);

/** World scale: 1 R = 1.45 world units; bottom vertex b rests at y = 0.65 */
export const PRISM_R = 1.45;
export const PRISM_Y_BASE = 0.65;
export const PRISM_THICKNESS = 1.05;

export function localToWorld(u: number, v: number): HeartPrismPoint2D {
  return {
    x: u * PRISM_R,
    y: PRISM_Y_BASE + (v + 2 * SQRT3) * PRISM_R,
  };
}

// Key vertices in world coordinates
export const PT_A = localToWorld(-2, 0);
export const PT_O1 = localToWorld(-1, 0);
export const PT_D = localToWorld(0, 0);
export const PT_O2 = localToWorld(1, 0);
export const PT_C = localToWorld(2, 0);
export const PT_B = localToWorld(0, -2 * SQRT3);

export const PT_E = localToWorld(-1.5, SQRT3 / 2);
export const PT_F = localToWorld(-1.5, -SQRT3 / 2);
export const PT_G = localToWorld(0.75, (-5 * SQRT3) / 4);

// Incident ray direction: -105 deg (45 deg from inward normal -60 deg)
const INC_ANGLE = (-105 * Math.PI) / 180;
export const DIR_IN: HeartPrismPoint2D = {
  x: Math.cos(INC_ANGLE),
  y: Math.sin(INC_ANGLE),
};

// Refracted ray e -> f: straight down (0, -1)
export const DIR_EF: HeartPrismPoint2D = { x: 0, y: -1 };

// Reflected & exited ray f -> g -> out: -30 deg (perpendicular to bc)
export const DIR_FG: HeartPrismPoint2D = { x: SQRT3 / 2, y: -0.5 };

// Laser emitter position upstream from e by 1.35 R
const AIR_IN_DIST_R = 1.35;
export const PT_LASER = localToWorld(
  -1.5 - DIR_IN.x * AIR_IN_DIST_R,
  SQRT3 / 2 - DIR_IN.y * AIR_IN_DIST_R
);

// Exit endpoint downstream from g by 1.55 R
const AIR_OUT_DIST_R = 1.55;
export const PT_EXIT = localToWorld(
  0.75 + DIR_FG.x * AIR_OUT_DIST_R,
  (-5 * SQRT3) / 4 + DIR_FG.y * AIR_OUT_DIST_R
);

// Exact physical constants
export const REFRACTIVE_INDEX = SQRT2; // n = √2
export const CRITICAL_ANGLE_DEG = 45; // sin C = 1/√2 => C = 45°
export const PATH_EF_R = SQRT3; // s1 = √3 R
export const PATH_FG_R = (3 * SQRT3) / 2; // s2 = (3√3/2) R
export const TOTAL_PATH_R = (5 * SQRT3) / 2; // s = (5√3/2) R
export const TOTAL_TIME_RC = (5 * SQRT6) / 2; // t = 5√6 R / (2c)

/**
 * Animation timeline milestones (total 5.0 s).
 * Inside glass: speed v = c / √2, so Δt(e→f) = 1.20 s and Δt(f→g) = 1.80 s (exact 2:3 ratio).
 * In air: speed c = √2 v.
 */
export const T_START = 0;
export const T_REACH_E = 0.72;
export const T_REACH_F = 1.92;
export const T_REACH_G = 3.72;
export const T_TOTAL = 4.65;

export interface HeartPrismMilestone {
  id: string;
  label: string;
  time: number;
}

export const HEART_PRISM_MILESTONES: HeartPrismMilestone[] = [
  { id: 'e', label: '入射点 e', time: T_REACH_E },
  { id: 'f', label: '全反射 f', time: T_REACH_F },
  { id: 'g', label: '垂直出射 g', time: T_REACH_G },
  { id: 'all', label: '完整光路', time: T_TOTAL },
];

function lerpPt(a: HeartPrismPoint2D, b: HeartPrismPoint2D, alpha: number): HeartPrismPoint2D {
  const k = Math.max(0, Math.min(1, alpha));
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
  };
}

export function evaluateHeartPrism(tInput: number): HeartPrismState {
  const t = Math.max(0, Math.min(T_TOTAL, tInput));

  const segInProgress = Math.max(0, Math.min(1, t / T_REACH_E));
  const segEFProgress =
    t <= T_REACH_E ? 0 : Math.min(1, (t - T_REACH_E) / (T_REACH_F - T_REACH_E));
  const segFGProgress =
    t <= T_REACH_F ? 0 : Math.min(1, (t - T_REACH_F) / (T_REACH_G - T_REACH_F));
  const segOutProgress =
    t <= T_REACH_G ? 0 : Math.min(1, (t - T_REACH_G) / (T_TOTAL - T_REACH_G));

  const reachedE = t >= T_REACH_E - 1e-4;
  const reachedF = t >= T_REACH_F - 1e-4;
  const reachedG = t >= T_REACH_G - 1e-4;

  let pulsePos: HeartPrismPoint2D;
  let stage: HeartPrismStageId;
  let stageLabel: string;

  if (t < T_REACH_E - 0.02) {
    pulsePos = lerpPt(PT_LASER, PT_E, segInProgress);
    stage = 'air-in';
    stageLabel = '空气中以 45° 入射角射向 e 点';
  } else if (Math.abs(t - T_REACH_E) <= 0.04) {
    pulsePos = PT_E;
    stage = 'e-refract';
    stageLabel = 'e 点折射：r = 30°，n = √2';
  } else if (t < T_REACH_F - 0.02) {
    pulsePos = lerpPt(PT_E, PT_F, segEFProgress);
    stage = 'ef-travel';
    stageLabel = '竖直向下传播（与 aO₁ 垂直）';
  } else if (Math.abs(t - T_REACH_F) <= 0.04) {
    pulsePos = PT_F;
    stage = 'f-tir';
    stageLabel = 'ab 边 f 点：i₂ = 60° > 45° 全反射';
  } else if (t < T_REACH_G - 0.02) {
    pulsePos = lerpPt(PT_F, PT_G, segFGProgress);
    stage = 'fg-travel';
    stageLabel = '全反射后沿垂直 bc 边方向传播';
  } else {
    pulsePos = lerpPt(PT_G, PT_EXIT, segOutProgress);
    stage = 'g-exit';
    stageLabel = 'g 点垂直 bc 边射出（入射角 0°）';
  }

  const glassPathR = segEFProgress * PATH_EF_R + segFGProgress * PATH_FG_R;
  const glassTimeRC = glassPathR * REFRACTIVE_INDEX;

  return {
    t,
    stage,
    stageLabel,
    pulsePos,
    segInProgress,
    segEFProgress,
    segFGProgress,
    segOutProgress,
    glassPathR,
    glassTimeRC,
    reachedE,
    reachedF,
    reachedG,
  };
}
