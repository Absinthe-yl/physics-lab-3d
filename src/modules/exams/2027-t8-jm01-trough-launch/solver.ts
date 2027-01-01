import { TroughLaunchStageId, TroughLaunchState } from './types';

/**
 * Exact analytic + high-resolution quadrature solver for:
 * 2027届高三T8联考（八省12月联考）物理试卷（JM01） 第14题
 *
 * Coordinates in this solver use O (the arc center) as the origin:
 * +x right, +y up. The arc BCD has radius R, with
 * B = (-R, 0), C = (0, -R), D = (R/√2, -R/√2).
 *
 * The animation uses R = 1 m and g = 10 m/s² only to give the timeline
 * concrete seconds and speeds; all displayed physical results stay symbolic.
 */

export const R_M = 1;
export const G_ACCEL = 10;
/** m / M = 2 */
export const BALL_MASS_RATIO = 2;
export const MASS_UNITS = BALL_MASS_RATIO + 1;
/** m / (m + M) = 2/3 */
export const BALL_MASS_SHARE = BALL_MASS_RATIO / MASS_UNITS;
/** M / (m + M) = 1/3 */
export const BOARD_MASS_SHARE = 1 / MASS_UNITS;
export const SPEED_UNIT = Math.sqrt(G_ACCEL * R_M);

export const PHI_B = -Math.PI / 2;
export const PHI_C = 0;
export const PHI_D = Math.PI / 4;

/** Time from release at A to the lowest point C */
export const T_AB = Math.sqrt((2 * R_M) / G_ACCEL);

/** Exact answer to (1): ball's ground-frame speed at C */
export const V_C = 2 * Math.sqrt((G_ACCEL * R_M) / 3);
export const V_C_SQUARED = (4 / 3) * G_ACCEL * R_M;
export const BOARD_SPEED_C = 2 * V_C;
/** Exact answer to (2): board's leftward displacement when the ball is at C */
export const BOARD_SHIFT_C = (2 / 3) * R_M;
export const BALL_SHIFT_C = (1 / 3) * R_M;

/** Exact answer to (3): maximum rise above D after launch */
export const HEIGHT_APEX = ((6 + 3 * Math.sqrt(2)) / 8) * R_M;
export const APEX_RISES_ABOVE_O = HEIGHT_APEX - R_M / Math.sqrt(2);

export interface TroughMilestone {
  id: string;
  label: string;
  time: number;
}

function arcAngularSpeed(phi: number): number {
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  // From energy conservation for m = 2M:
  // phiDot² = (2g/R) (1 + cosφ) / (sin²φ + cos²φ / 3)
  return Math.sqrt(
    ((2 * G_ACCEL) / R_M) * (1 + c) / (s * s + (c * c) / 3)
  );
}

interface ArcTimeTable {
  phis: Float64Array;
  times: Float64Array;
}

function buildArcTimeTable(phiStart: number, phiEnd: number, steps: number): ArcTimeTable {
  const phis = new Float64Array(steps + 1);
  const times = new Float64Array(steps + 1);
  const dphi = (phiEnd - phiStart) / steps;
  let elapsed = 0;
  let prevIntegrand = 1 / arcAngularSpeed(phiStart);

  phis[0] = phiStart;
  times[0] = 0;
  for (let i = 1; i <= steps; i += 1) {
    const phi = phiStart + i * dphi;
    const integrand = 1 / arcAngularSpeed(phi);
    elapsed += 0.5 * (prevIntegrand + integrand) * Math.abs(dphi);
    phis[i] = phi;
    times[i] = elapsed;
    prevIntegrand = integrand;
  }
  return { phis, times };
}

const ARC_BC = buildArcTimeTable(PHI_B, PHI_C, 4096);
const ARC_CD = buildArcTimeTable(PHI_C, PHI_D, 2048);

export const T_BC = ARC_BC.times[ARC_BC.times.length - 1];
export const T_CD = ARC_CD.times[ARC_CD.times.length - 1];
export const T_C = T_AB + T_BC;
export const T_D = T_C + T_CD;

function phiAtArcTime(table: ArcTimeTable, tau: number): number {
  const last = table.times.length - 1;
  if (tau <= 0) return table.phis[0];
  if (tau >= table.times[last]) return table.phis[last];

  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (table.times[mid] <= tau) lo = mid;
    else hi = mid;
  }
  const span = table.times[hi] - table.times[lo];
  const frac = span > 1e-15 ? (tau - table.times[lo]) / span : 0;
  return table.phis[lo] + (table.phis[hi] - table.phis[lo]) * frac;
}

const COS_D = Math.SQRT1_2;
const SIN_D = Math.SQRT1_2;

const OMEGA_D = arcAngularSpeed(PHI_D);
export const VX_D = BOARD_MASS_SHARE * R_M * COS_D * OMEGA_D;
export const VY_D = R_M * SIN_D * OMEGA_D;
export const BOARD_VX_D = -BALL_MASS_RATIO * VX_D;
export const BOARD_X_D = -BALL_MASS_SHARE * R_M * (SIN_D + 1);
export const BALL_X_D = BOARD_X_D + R_M * SIN_D;
export const BALL_Y_D = -R_M * COS_D;
export const T_APEX = VY_D / G_ACCEL;
export const T_TOTAL = T_D + T_APEX;
export const APEX_X = BALL_X_D + VX_D * T_APEX;
export const APEX_Y =
  BALL_Y_D + VY_D * T_APEX - 0.5 * G_ACCEL * T_APEX * T_APEX;

export const TROUGH_MILESTONES: TroughMilestone[] = [
  { id: 'release', label: 'A 释放', time: 0 },
  { id: 'b', label: 'B 入弧', time: T_AB },
  { id: 'c', label: 'C 最低点', time: T_C },
  { id: 'd', label: 'D 飞出', time: T_D },
  { id: 'apex', label: '最高点', time: T_TOTAL },
];

function makeArcState(
  phi: number,
  boardX: number,
  t: number,
  stage: TroughLaunchStageId,
  stageLabel: string
): TroughLaunchState {
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  const omega = arcAngularSpeed(phi);
  const vx = BOARD_MASS_SHARE * R_M * c * omega;
  const vy = R_M * s * omega;
  const boardVx = -BALL_MASS_RATIO * vx;
  const ballSpeed = Math.hypot(vx, vy);
  const boardSpeed = Math.abs(boardVx);
  const relativeVx = vx - boardVx;
  const relativeVy = vy;
  return {
    t,
    stage,
    stageLabel,
    phi,
    boardX,
    ballX: boardX + R_M * s,
    ballY: -R_M * c,
    vx,
    vy,
    boardVx,
    relativeVx,
    relativeVy,
    ballSpeed,
    boardSpeed,
    relativeSpeed: Math.hypot(relativeVx, relativeVy),
    ballSpeedUnit: ballSpeed / SPEED_UNIT,
    boardSpeedUnit: boardSpeed / SPEED_UNIT,
    heightAboveD: 0,
    atC: Math.abs(t - T_C) < 0.004,
    atD: Math.abs(t - T_D) < 0.004,
    atApex: Math.abs(t - T_TOTAL) < 0.004,
  };
}

export function evaluateTroughLaunch(tInput: number): TroughLaunchState {
  const t = Math.max(0, Math.min(T_TOTAL, tInput));

  if (t < T_AB) {
    const y = R_M - 0.5 * G_ACCEL * t * t;
    const vy = -G_ACCEL * t;
    const speed = Math.abs(vy);
    return {
      t,
      stage: 'free-fall',
      stageLabel: '阶段 1：A→B 自由下落，滑板保持静止',
      phi: PHI_B,
      boardX: 0,
      ballX: -R_M,
      ballY: y,
      vx: 0,
      vy,
      boardVx: 0,
      relativeVx: 0,
      relativeVy: vy,
      ballSpeed: speed,
      boardSpeed: 0,
      relativeSpeed: speed,
      ballSpeedUnit: speed / SPEED_UNIT,
      boardSpeedUnit: 0,
      heightAboveD: 0,
      atC: false,
      atD: false,
      atApex: false,
    };
  }

  if (t < T_C) {
    const phi = phiAtArcTime(ARC_BC, t - T_AB);
    const boardX = -BALL_MASS_SHARE * R_M * (Math.sin(phi) + 1);
    return makeArcState(phi, boardX, t, 'arc-down', '阶段 2：B→C 圆弧下滑，小球与滑板反向加速');
  }

  if (t < T_D) {
    const phi = phiAtArcTime(ARC_CD, t - T_C);
    const boardX = -BALL_MASS_SHARE * R_M * (Math.sin(phi) + 1);
    const state = makeArcState(
      phi,
      boardX,
      t,
      'arc-up',
      '阶段 3：C→D 圆弧上升，系统机械能守恒'
    );
    if (state.atC) {
      state.stageLabel =
        'C 点（最低点）：小球对地速度 2√(gR/3)，滑板向左反冲';
    }
    return state;
  }

  const tau = t - T_D;
  const boardX = BOARD_X_D + BOARD_VX_D * tau;
  const ballX = BALL_X_D + VX_D * tau;
  const ballY = BALL_Y_D + VY_D * tau - 0.5 * G_ACCEL * tau * tau;
  const vy = VY_D - G_ACCEL * tau;
  const ballSpeed = Math.hypot(VX_D, vy);
  const heightAboveD = Math.max(0, ballY - BALL_Y_D);
  const atApex = Math.abs(t - T_TOTAL) < 0.004;
  const atD = Math.abs(t - T_D) < 0.004;

  return {
    t,
    stage: atApex ? 'apex' : 'projectile',
    stageLabel: atApex
      ? '最高点：竖直分速度减为 0，水平分速度保持不变'
      : atD
        ? 'D 点：飞出瞬间，相对速度与水平方向成 45°'
        : '阶段 4：从 D 点飞出，小球做斜抛运动，滑板匀速反冲',
    phi: PHI_D,
    boardX,
    ballX,
    ballY,
    vx: VX_D,
    vy,
    boardVx: BOARD_VX_D,
    relativeVx: VX_D - BOARD_VX_D,
    relativeVy: vy,
    ballSpeed,
    boardSpeed: Math.abs(BOARD_VX_D),
    relativeSpeed: Math.hypot(VX_D - BOARD_VX_D, vy),
    ballSpeedUnit: ballSpeed / SPEED_UNIT,
    boardSpeedUnit: Math.abs(BOARD_VX_D) / SPEED_UNIT,
    heightAboveD,
    atC: false,
    atD,
    atApex,
  };
}
