import {
  AutoMotionMode,
  LenzHistorySample,
  LenzLawConfig,
  LenzTelemetry,
  LenzVerdict,
} from './types';

/** 磁铁高度范围 (相对于螺线管中心 y = 0) */
export const MAGNET_Y_MIN = 0.0;
export const MAGNET_Y_MAX = 2.6;
export const MAGNET_Y_DEFAULT = 2.35;

/** 螺线管有效长度 (世界单位) */
export const COIL_LENGTH = 1.6;

/** 单匝最大磁通量 Φmax (mWb) */
export const PHI_MAX_MWB = 1.2;

/** 偶极子平滑特征尺度 yscale (世界单位) */
export const FLUX_Y_SCALE = 1.05;

/** 检流计满偏量程 (mA) */
export const GALVO_FULL_SCALE_MA = 100;

/** 静止速度判定阈值 */
const VELOCITY_EPS = 0.015;
const CURRENT_EPS_MA = 0.35;

/**
 * 解析计算穿过单匝线圈的磁通量 Φ(y) 与空间导数 dΦ/dy:
 *   Φ(y) = polarity * Φmax / (1 + (y / yscale)^2)^1.5
 *   dΦ/dy = -3 * polarity * Φmax * y / (yscale^2 * (1 + (y / yscale)^2)^2.5)
 *
 * 符号约定:
 *   - 竖直向下 (-Y) 为磁通量正方向
 *   - polarity = +1 (N 极朝下) 时, B原向下, Φ > 0
 *   - polarity = -1 (S 极朝下) 时, B原向上, Φ < 0
 */
export function computeFluxAndDeriv(
  yMag: number,
  polarity: 1 | -1
): { fluxMwb: number; dFluxDyMwb: number } {
  const y = Math.max(MAGNET_Y_MIN, Math.min(MAGNET_Y_MAX, yMag));
  const ratio = y / FLUX_Y_SCALE;
  const u = 1 + ratio * ratio;
  const uPow15 = u * Math.sqrt(u);
  const uPow25 = uPow15 * u;

  const fluxMwb = (polarity * PHI_MAX_MWB) / uPow15;
  const dFluxDyMwb =
    (-3 * polarity * PHI_MAX_MWB * y) / (FLUX_Y_SCALE * FLUX_Y_SCALE * uPow25);

  return { fluxMwb, dFluxDyMwb };
}

/**
 * 根据磁铁实时位置 yMag、竖直速度 vMag 与电路参数，
 * 精确解析求解感应电动势、感应电流、B原/B感方向与“来拒去留”磁力方向。
 */
export function evaluateLenzState(
  config: LenzLawConfig,
  yMag: number,
  vMag: number,
  autoMode: AutoMotionMode,
  history: LenzHistorySample[]
): LenzTelemetry {
  const clampedY = Math.max(MAGNET_Y_MIN, Math.min(MAGNET_Y_MAX, yMag));
  const effectiveV = Math.abs(vMag) < VELOCITY_EPS ? 0 : vMag;

  const { fluxMwb, dFluxDyMwb } = computeFluxAndDeriv(clampedY, config.polarity);
  const absFluxMwb = Math.abs(fluxMwb);

  // dΦ/dt (mWb/s)
  const dFluxDtMwbPerS = dFluxDyMwb * effectiveV;

  // E = -N * dΦ/dt (mWb/s * 1e-3 -> V)
  const emfV = -config.turns * dFluxDtMwbPerS * 1e-3;

  // I = E / R (A -> mA)
  const rawCurrentMa = (emfV / Math.max(1, config.resistanceOhm)) * 1000;
  const currentMa = Math.abs(rawCurrentMa) < CURRENT_EPS_MA ? 0 : rawCurrentMa;

  // 原磁场方向: N极朝下 (+1) => 向下 (-1); S极朝下 (-1) => 向上 (+1)
  const bOrigDir: -1 | 1 = config.polarity === 1 ? -1 : 1;

  // 感应磁场方向由感应电流符号唯一决定:
  //   dΦ/dt > 0 (向下磁通增大 或 向上磁通减小) => E < 0, I < 0 => B感向上 (+1)
  //   dΦ/dt < 0 (向下磁通减小 或 向上磁通增大) => E > 0, I > 0 => B感向下 (-1)
  let bIndDir: -1 | 0 | 1 = 0;
  let forceDir: -1 | 0 | 1 = 0;
  let verdict: LenzVerdict = 'static';
  let coilTopPole: 'N' | 'S' | 'none' = 'none';

  if (currentMa !== 0) {
    bIndDir = currentMa < 0 ? 1 : -1;
    // B感向上 (+1) 时磁感线从螺线管上端穿出 => 上端为 N 极; 向下 (-1) => 上端为 S 极
    coilTopPole = bIndDir === 1 ? 'N' : 'S';

    // 增反减同判定: B感与B原反向 => 磁通量增大 (增反, 来拒向上 +1)
    //               B感与B原同向 => 磁通量减小 (减同, 去留向下 -1)
    if (bIndDir !== bOrigDir) {
      verdict = 'oppose';
      forceDir = 1; // 来拒: 向上斥力阻碍插入
    } else {
      verdict = 'assist';
      forceDir = -1; // 去留: 向下引力阻碍拔出
    }
  }

  return {
    yMag: clampedY,
    vMag: effectiveV,
    fluxMwb,
    absFluxMwb,
    dFluxDtMwbPerS,
    emfV,
    currentMa,
    bOrigDir,
    bIndDir,
    forceDir,
    verdict,
    coilTopPole,
    autoMode,
    history,
  };
}
