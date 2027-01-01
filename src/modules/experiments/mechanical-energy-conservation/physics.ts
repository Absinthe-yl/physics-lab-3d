import {
  COUNT_POINT_INTERVAL,
  CountingPointData,
  GRAVITY_G,
  MAX_FALL_H,
  MechanicalEnergyConfig,
  MechanicalEnergyState,
  TICK_PERIOD_T,
} from './types';

/** 计算实际下落加速度 g测 = g - f/m (m/s²) */
export function getEffectiveAcceleration(config: MechanicalEnergyConfig): number {
  return Math.max(1.0, GRAVITY_G - Math.max(0, Math.min(0.8, config.dragAccel)));
}

/** 计算下落至最大有效高度 MAX_FALL_H 所需时间 (s) */
export function getFallDuration(config: MechanicalEnergyConfig): number {
  const aEff = getEffectiveAcceleration(config);
  return Math.sqrt((2 * MAX_FALL_H) / aEff);
}

/** 由下落高度 h (m) 反解对应时刻 t (s) */
export function timeFromHeight(config: MechanicalEnergyConfig, h: number): number {
  const aEff = getEffectiveAcceleration(config);
  const clampedH = Math.max(0, Math.min(MAX_FALL_H, h));
  return Math.sqrt((2 * clampedH) / aEff);
}

/**
 * 精确解析求解任意时刻 t 的自由落体与纸带打点物理量。
 * 计数点速度严格采用纸带平均速度法 vₙ = (hₙ₊₁ - hₙ₋₁) / (2T)，避免用 v = gt 循环论证。
 */
export function evaluateMechanicalEnergy(
  config: MechanicalEnergyConfig,
  rawTime: number
): MechanicalEnergyState {
  const aEff = getEffectiveAcceleration(config);
  const duration = Math.sqrt((2 * MAX_FALL_H) / aEff);
  const t = Math.max(0, Math.min(duration, rawTime));
  const hasLanded = t >= duration - 1e-4;

  const h = Math.min(MAX_FALL_H, 0.5 * aEff * t * t);
  const v = aEff * t;
  const halfV2 = 0.5 * v * v;

  const m = config.massKg;
  const gravityN = m * GRAVITY_G;
  const dragN = m * Math.max(0, config.dragAccel);

  const deltaEp = m * GRAVITY_G * h;
  const deltaEk = 0.5 * m * v * v;
  const energyLossQ = Math.max(0, deltaEp - deltaEk);
  const relativeErrorPct =
    deltaEp > 1e-6 ? ((deltaEp - deltaEk) / deltaEp) * 100 : 0;

  // Build counting points O, 1, 2, 3, 4, 5 (every 0.08 s = 4 ticker periods)
  const countingPoints: CountingPointData[] = [];
  let nearestPointIndex = 0;
  let minDist = Infinity;

  for (let i = 0; i <= 5; i++) {
    const ti = i * COUNT_POINT_INTERVAL;
    const hi = 0.5 * aEff * ti * ti;
    // Average-velocity method using adjacent 50 Hz ticks (T = 0.02 s): vₙ = (h(t+T) - h(t-T)) / (2T)
    const tPrev = Math.max(0, ti - TICK_PERIOD_T);
    const tNext = ti + TICK_PERIOD_T;
    const hPrev = 0.5 * aEff * tPrev * tPrev;
    const hNext = 0.5 * aEff * tNext * tNext;
    const vMeasured = i === 0 ? 0 : (hNext - hPrev) / (2 * TICK_PERIOD_T);
    const ptHalfV2 = 0.5 * vMeasured * vMeasured;
    const ptEp = m * GRAVITY_G * hi;
    const ptEk = 0.5 * m * vMeasured * vMeasured;
    const punched = t >= ti - 1e-5;

    countingPoints.push({
      index: i,
      label: i === 0 ? 'O' : String(i),
      t: ti,
      h: hi,
      hPrev,
      hNext,
      vMeasured,
      halfV2: ptHalfV2,
      deltaEp: ptEp,
      deltaEk: ptEk,
      punched,
    });

    const d = Math.abs(h - hi);
    if (d < minDist) {
      minDist = d;
      nearestPointIndex = i;
    }
  }

  return {
    t,
    duration,
    effectiveG: aEff,
    h,
    v,
    halfV2,
    gravityN,
    dragN,
    deltaEp,
    deltaEk,
    energyLossQ,
    relativeErrorPct,
    hasLanded,
    nearestPointIndex,
    countingPoints,
  };
}

export function getMechanicalEnergyPhaseLabel(
  config: MechanicalEnergyConfig,
  state: MechanicalEnergyState
): string {
  if (state.t < 0.005) {
    return '静止待释放  准备先通电后放手';
  }
  if (state.hasLanded) {
    return config.dragAccel < 0.01
      ? '落至缓冲垫  ΔEp = ΔEk 严格守恒'
      : '落至缓冲垫  ΔEp 略大于 ΔEk';
  }
  if (config.dragAccel < 0.01) {
    return '理想自由落体  机械能严格守恒';
  }
  if (config.dragAccel > 0.45) {
    return '纸带阻力偏大  ΔEp 明显大于 ΔEk';
  }
  return '下落打点中  克服微小阻力做功';
}
