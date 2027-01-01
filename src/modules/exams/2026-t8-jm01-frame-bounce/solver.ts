import { FrameBounceStageId, FrameBounceState } from './types';

/**
 * Exact 5-stage analytical solver for:
 * 2027届高三T8联考（八省12月联考）物理试卷（JM01） 第15题
 */

export const FIELD_WIDTH_M = 4.3; // MN = 4.3 m
export const FIELD_HEIGHT_M = 2.9; // MQ = 2.9 m
export const FRAME_L_M = 0.5; // l = 0.5 m
export const DROP_H_M = 0.8; // h = 0.8 m
export const MASS_KG = 1.0; // m = 1 kg
export const RESIST_OHM = 0.1; // R = 0.1 Ω
export const V0_MS = 4.0; // v0 = 4 m/s
export const MU_FRICTION = 0.1; // μ = 0.1
export const RESTITUTION_Y = 0.75; // vy3 / vy2 = 0.75
export const G_ACCEL = 10.0; // g = 10 m/s^2
export const FIELD_B_T = 1.0; // Derived: B = 1 T

// Exact stage transition timestamps (seconds)
export const T1_ENTER_START = 0.4; // cd hits MN (vy = -4 m/s, x_ad = 1.6 m)
export const T2_ENTER_END = 0.525; // ab clears MN (y_cd = 2.4 m, x_ad = 2.1 m)
export const T3_BOUNCE = 0.925; // cd hits ground PQ (x_ad = 3.7 m, x_bc = 4.2 m, vy = -8 -> +6, vx = 4 -> 2.6)
export const T4_EXIT_START = T3_BOUNCE + 0.1 / 2.6; // ≈ 0.9634615 s, bc hits NP (x_ad = 3.8 m)
export const K_DAMP = (FIELD_B_T * FIELD_B_T * FRAME_L_M * FRAME_L_M) / (MASS_KG * RESIST_OHM); // 2.5 s^-1
export const VX_AFTER_BOUNCE = 2.6;
export const VX_AFTER_EXIT = 1.35; // 2.6 - B^2 l^3 / (mR) = 2.6 - 1.25 = 1.35 m/s
export const T5_EXIT_END = T4_EXIT_START + Math.log(VX_AFTER_BOUNCE / VX_AFTER_EXIT) / K_DAMP; // ≈ 1.225629 s
export const T_TOTAL = 1.56;

// Precomputed values at T4 and T5
const DT3 = T4_EXIT_START - T3_BOUNCE;
const YD_AT_T4 = 6.0 * DT3 - 0.5 * G_ACCEL * DT3 * DT3; // ≈ 0.22337 m
const VY_AT_T4 = 6.0 - G_ACCEL * DT3; // ≈ 5.61538 m/s

const DT4 = T5_EXIT_END - T4_EXIT_START;
const YD_AT_T5 = YD_AT_T4 + VY_AT_T4 * DT4 - 0.5 * G_ACCEL * DT4 * DT4; // ≈ 1.352 m
const VY_AT_T5 = VY_AT_T4 - G_ACCEL * DT4; // ≈ 2.9937 m/s

export const Q1_HEAT_J = 5.0; // mgl = 5 J
export const Q2_HEAT_J = 0.5 * MASS_KG * (VX_AFTER_BOUNCE ** 2 - VX_AFTER_EXIT ** 2); // 2.46875 J (79/32 J)
export const Q_TOTAL_J = Q1_HEAT_J + Q2_HEAT_J; // 7.46875 J (239/32 J)
export const ENTRY_CHARGE_C = (FIELD_B_T * FRAME_L_M * FRAME_L_M) / RESIST_OHM; // 2.5 C

export interface FrameMilestone {
  id: string;
  label: string;
  time: number;
}

export const FRAME_MILESTONES: FrameMilestone[] = [
  { id: 'enter', label: '刚进磁场', time: T1_ENTER_START },
  { id: 'inside', label: '完全进入', time: T2_ENTER_END },
  { id: 'bounce', label: '触地反弹', time: T3_BOUNCE },
  { id: 'np', label: '刚碰 NP', time: T4_EXIT_START },
  { id: 'exit', label: '完全离开', time: T5_EXIT_END },
];

export function evaluateFrameBounce(tInput: number): FrameBounceState {
  const t = Math.max(0, Math.min(T_TOTAL, tInput));
  let xd = 0;
  let yd = FIELD_HEIGHT_M + DROP_H_M;
  let vx = V0_MS;
  let vy = 0;
  let currentA = 0;
  let currentDir: -1 | 0 | 1 = 0;
  let fax = 0;
  let fay = 0;
  let entryChargeC = 0;
  let jouleHeatJ = 0;
  let stage: FrameBounceStageId = 'above-fall';
  let stageLabel = '磁场上方平抛下落';
  const isBouncing = Math.abs(t - T3_BOUNCE) < 0.014;

  if (t <= T1_ENTER_START) {
    xd = V0_MS * t;
    yd = FIELD_HEIGHT_M + DROP_H_M - 0.5 * G_ACCEL * t * t;
    vx = V0_MS;
    vy = -G_ACCEL * t;
    stage = 'above-fall';
    stageLabel = '阶段 1：磁场上方平抛下落';
  } else if (t <= T2_ENTER_END) {
    const tau = t - T1_ENTER_START;
    xd = 1.6 + V0_MS * tau;
    yd = FIELD_HEIGHT_M - 4.0 * tau;
    vx = V0_MS;
    vy = -4.0;
    currentA = (FIELD_B_T * FRAME_L_M * 4.0) / RESIST_OHM; // 20 A
    currentDir = 1; // CCW
    fay = FIELD_B_T * currentA * FRAME_L_M; // 10 N upward = mg
    entryChargeC = currentA * tau;
    jouleHeatJ = currentA * currentA * RESIST_OHM * tau;
    stage = 'uniform-enter';
    stageLabel = '阶段 2：安培力平衡重力 匀速进入磁场';
  } else if (t < T3_BOUNCE) {
    const tau = t - T2_ENTER_END;
    xd = 2.1 + V0_MS * tau;
    yd = 2.4 - 4.0 * tau - 0.5 * G_ACCEL * tau * tau;
    vx = V0_MS;
    vy = -4.0 - G_ACCEL * tau;
    entryChargeC = ENTRY_CHARGE_C;
    jouleHeatJ = Q1_HEAT_J;
    stage = 'inside-fall';
    stageLabel = '阶段 3：完全在磁场内（I = 0）平抛下落';
  } else if (t <= T4_EXIT_START) {
    const tau = t - T3_BOUNCE;
    xd = 3.7 + VX_AFTER_BOUNCE * tau;
    yd = 6.0 * tau - 0.5 * G_ACCEL * tau * tau;
    vx = VX_AFTER_BOUNCE;
    vy = 6.0 - G_ACCEL * tau;
    entryChargeC = ENTRY_CHARGE_C;
    jouleHeatJ = Q1_HEAT_J;
    stage = isBouncing ? 'ground-bounce' : 'inside-rise';
    stageLabel = isBouncing
      ? '触地碰撞：vy = 6 m/s，摩擦冲量使 vx 减为 2.6 m/s'
      : '阶段 4：弹起后仍在磁场内上升（距 NP 仅 0.1 m）';
  } else if (t <= T5_EXIT_END) {
    const tau = t - T4_EXIT_START;
    const expTerm = Math.exp(-K_DAMP * tau);
    vx = VX_AFTER_BOUNCE * expTerm;
    xd = 3.8 + (VX_AFTER_BOUNCE / K_DAMP) * (1 - expTerm);
    yd = YD_AT_T4 + VY_AT_T4 * tau - 0.5 * G_ACCEL * tau * tau;
    vy = VY_AT_T4 - G_ACCEL * tau;
    currentA = (FIELD_B_T * FRAME_L_M * vx) / RESIST_OHM;
    currentDir = -1; // CW
    fax = -FIELD_B_T * currentA * FRAME_L_M; // leftward braking force
    entryChargeC = ENTRY_CHARGE_C;
    jouleHeatJ = Q1_HEAT_J + 0.5 * MASS_KG * (VX_AFTER_BOUNCE ** 2 - vx ** 2);
    stage = 'exit-right';
    stageLabel = '阶段 5：空中穿出右边界 NP，水平减速生热';
  } else {
    const tau = t - T5_EXIT_END;
    xd = FIELD_WIDTH_M + VX_AFTER_EXIT * tau;
    yd = Math.max(0, YD_AT_T5 + VY_AT_T5 * tau - 0.5 * G_ACCEL * tau * tau);
    vx = VX_AFTER_EXIT;
    vy = VY_AT_T5 - G_ACCEL * tau;
    entryChargeC = ENTRY_CHARGE_C;
    jouleHeatJ = Q_TOTAL_J;
    stage = 'outside-fly';
    stageLabel = '阶段 6：完全离开磁场（vx = 1.35 m/s）斜抛';
  }

  return {
    t,
    stage,
    stageLabel,
    xd,
    yd,
    xc: xd + FRAME_L_M / 2,
    yc: yd + FRAME_L_M / 2,
    vx,
    vy,
    currentA,
    currentDir,
    fax,
    fay,
    entryChargeC,
    jouleHeatJ,
    isBouncing,
  };
}
