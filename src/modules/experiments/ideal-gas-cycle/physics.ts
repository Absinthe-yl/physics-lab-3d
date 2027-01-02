import {
  CYCLE_DURATION,
  CycleStageId,
  GasCycleState,
  IdealGasCycleConfig,
  P_LOW_ATM,
  T_A_K,
  V_MIN_L,
} from './types';

export function evaluateGasCycle(
  progressRaw: number,
  config: IdealGasCycleConfig
): GasCycleState {
  if (config.processMode === 'isothermal') {
    const vL = config.singleVolumeL;
    const tempK = 480; // Constant T = 480 K (p*V = 1.6 * 1.8 = 2.88 atm·L)
    const pAtm = Math.min(3.8, (P_LOW_ATM * V_MIN_L * (tempK / T_A_K)) / vL);
    const workJ = -P_LOW_ATM * V_MIN_L * (tempK / T_A_K) * Math.log(vL / 1.5) * 101.325;
    return {
      processMode: 'isothermal',
      progress: progressRaw,
      stage: 'SINGLE',
      stageLabel: '等温变化 (T = 480 K 恒定)',
      pAtm,
      vL,
      tempK,
      workSign: vL >= 1.5 ? '气体对外做功 W < 0' : '外界对气体做功 W > 0',
      heatSign: vL >= 1.5 ? '吸热 Q > 0' : '放热 Q < 0',
      deltaUSign: '内能不变 ΔU = 0',
      netWorkJ: Math.abs(workJ),
      lawSummary: '玻意耳定律 pV = 恒量；ΔU = 0 ⇒ 膨胀时吸收的热量全部对外做功 (Q = -W)',
    };
  }

  if (config.processMode === 'isobaric') {
    const vL = config.singleVolumeL;
    const pAtm = 1.8;
    const tempK = T_A_K * ((pAtm * vL) / (P_LOW_ATM * V_MIN_L));
    const workJ = pAtm * (vL - 1.0) * 101.325;
    return {
      processMode: 'isobaric',
      progress: progressRaw,
      stage: 'SINGLE',
      stageLabel: '等压变化 (p = 1.8 atm 恒定)',
      pAtm,
      vL,
      tempK,
      workSign: vL >= 1.5 ? '气体对外做功 W < 0' : '外界对气体做功 W > 0',
      heatSign: vL >= 1.5 ? '吸热 Q > 0' : '放热 Q < 0',
      deltaUSign: vL >= 1.5 ? '内能增加 ΔU > 0' : '内能减少 ΔU < 0',
      netWorkJ: Math.abs(workJ),
      lawSummary: '盖-吕萨克定律 V / T = 恒量；等压升温膨胀时既对外做功又增内能，必须吸热',
    };
  }

  if (config.processMode === 'isochoric') {
    const vL = 1.6;
    const tempK = config.singleTempK;
    const pAtm = Math.min(3.8, (P_LOW_ATM * V_MIN_L * (tempK / T_A_K)) / vL);
    return {
      processMode: 'isochoric',
      progress: progressRaw,
      stage: 'SINGLE',
      stageLabel: '等容变化 (V = 1.60 L 锁定)',
      pAtm,
      vL,
      tempK,
      workSign: '不做功 W = 0',
      heatSign: tempK >= 480 ? '吸热 Q > 0' : '放热 Q < 0',
      deltaUSign: tempK >= 480 ? '内能增加 ΔU > 0' : '内能减少 ΔU < 0',
      netWorkJ: 0,
      lawSummary: '查理定律 p / T = 恒量；体积不变 W = 0 ⇒ 吸收的热量全部转化为内能 (ΔU = Q)',
    };
  }

  // Full 4-stage rectangular p-V cycle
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
    workSign = '气体对外做功 W < 0';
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
    workSign = '外界对气体做功 W > 0';
    heatSign = '放热 Q < 0';
    deltaUSign = '内能减少 ΔU < 0';
  }

  const tempK = T_A_K * ((pAtm * vL) / (P_LOW_ATM * V_MIN_L));
  const netWorkJ = (pH - P_LOW_ATM) * (vM - V_MIN_L) * 101.325;

  return {
    processMode: 'cycle',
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
    lawSummary: '顺时针循环一周 ΔU总 = 0，气体净对外做功等于 p-V 图闭合面积，总体净吸热',
  };
}
