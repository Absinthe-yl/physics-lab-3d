import {
  CYCLE_DURATION,
  CycleStageId,
  GasCycleState,
  IdealGasCycleConfig,
  P_LOW_ATM,
  T_A_K,
  V_MIN_L,
} from './types';

/**
 * Evaluates thermodynamic state along the 4-stage rectangular p-V cycle:
 *   0..1 (A->B): Isochoric heating (V = V_min, p: p_low -> p_high)
 *   1..2 (B->C): Isobaric expansion (p = p_high, V: V_min -> V_max)
 *   2..3 (C->D): Isochoric cooling (V = V_max, p: p_high -> p_low)
 *   3..4 (D->A): Isobaric compression (p = p_low, V: V_max -> V_min)
 */
export function evaluateGasCycle(
  progressRaw: number,
  config: IdealGasCycleConfig
): GasCycleState {
  const progress = ((progressRaw % CYCLE_DURATION) + CYCLE_DURATION) % CYCLE_DURATION;
  const pH = config.pHighAtm;
  const vM = config.vMaxL;

  let stage: CycleStageId;
  let stageLabel: string;
  let pAtm: number;
  let vL: number;
  let workSign: GasCycleState['workSign'];
  let heatSign: GasCycleState['heatSign'];
  let deltaUSign: GasCycleState['deltaUSign'];

  if (progress < 1) {
    const f = progress;
    stage = 'AB';
    stageLabel = 'A → B 等容升温';
    pAtm = P_LOW_ATM + (pH - P_LOW_ATM) * f;
    vL = V_MIN_L;
    workSign = '不做功 W = 0';
    heatSign = '吸热 Q > 0';
    deltaUSign = '内能增加 ΔU > 0';
  } else if (progress < 2) {
    const f = progress - 1;
    stage = 'BC';
    stageLabel = 'B → C 等压膨胀';
    pAtm = pH;
    vL = V_MIN_L + (vM - V_MIN_L) * f;
    workSign = '对外做功 W < 0';
    heatSign = '吸热 Q > 0';
    deltaUSign = '内能增加 ΔU > 0';
  } else if (progress < 3) {
    const f = progress - 2;
    stage = 'CD';
    stageLabel = 'C → D 等容降温';
    pAtm = pH - (pH - P_LOW_ATM) * f;
    vL = vM;
    workSign = '不做功 W = 0';
    heatSign = '放热 Q < 0';
    deltaUSign = '内能减少 ΔU < 0';
  } else {
    const f = progress - 3;
    stage = 'DA';
    stageLabel = 'D → A 等压压缩';
    pAtm = P_LOW_ATM;
    vL = vM - (vM - V_MIN_L) * f;
    workSign = '外界做功 W > 0';
    heatSign = '放热 Q < 0';
    deltaUSign = '内能减少 ΔU < 0';
  }

  const tempK = T_A_K * ((pAtm * vL) / (P_LOW_ATM * V_MIN_L));
  // 1 atm·L = 101.325 J
  const netWorkJ = (pH - P_LOW_ATM) * (vM - V_MIN_L) * 101.325;

  return {
    progress,
    stage,
    stageLabel,
    pAtm,
    vL,
    tempK,
    workSign,
    heatSign,
    deltaUSign,
    netWorkJ,
  };
}
