import {
  EnergyLevelN,
  ExcitationMode,
  ExcitationResult,
  LevelInfo,
  SpectralSeries,
  TransitionInfo,
} from './types';

export const GROUND_ENERGY_EV = -13.6;
export const BOHR_RADIUS_NM = 0.053;
export const HC_EV_NM = 1239.84;
export const PHOTON_RESONANCE_TOLERANCE_EV = 0.08;

export const ALL_LEVELS: EnergyLevelN[] = [1, 2, 3, 4, 5, 6];

/**
 * Visual 3D orbit radii (world units) for n = 1..6.
 * Smoothly expands outward so inner orbits stay crisp and all 6 rings are easily clickable.
 */
export const VISUAL_ORBIT_RADII: Record<EnergyLevelN, number> = {
  1: 0.78,
  2: 1.38,
  3: 2.02,
  4: 2.7,
  5: 3.42,
  6: 4.18,
};

const STATE_LABELS: Record<EnergyLevelN, string> = {
  1: '基态',
  2: '第一激发态',
  3: '第二激发态',
  4: '第三激发态',
  5: '第四激发态',
  6: '第五激发态',
};

export function getEnergyEv(n: EnergyLevelN): number {
  return GROUND_ENERGY_EV / (n * n);
}

export function getLevelInfo(n: EnergyLevelN): LevelInfo {
  const n2 = n * n;
  const energyEv = GROUND_ENERGY_EV / n2;
  const kineticEv = -energyEv;
  const potentialEv = 2 * energyEv;
  return {
    n,
    energyEv,
    kineticEv,
    potentialEv,
    radiusNm: BOHR_RADIUS_NM * n2,
    radiusRatio: n2,
    speedRatio: 1 / n,
    periodRatio: n * n * n,
    visualRadius: VISUAL_ORBIT_RADII[n],
    // Monotonically decreasing angular speed with n (proportional to v/r trend, scaled for smooth viewing)
    angularSpeed: 4.0 / Math.pow(n, 1.35),
    stateLabel: STATE_LABELS[n],
  };
}

export const LEVEL_TABLE: Record<EnergyLevelN, LevelInfo> = {
  1: getLevelInfo(1),
  2: getLevelInfo(2),
  3: getLevelInfo(3),
  4: getLevelInfo(4),
  5: getLevelInfo(5),
  6: getLevelInfo(6),
};

export function computeTransition(
  fromN: EnergyLevelN,
  toN: EnergyLevelN | 'inf'
): TransitionInfo {
  const eFrom = getEnergyEv(fromN);
  const eTo = toN === 'inf' ? 0 : getEnergyEv(toN);
  const deltaE = Math.abs(eTo - eFrom);
  const wavelengthNm = deltaE > 1e-6 ? HC_EV_NM / deltaE : 0;

  if (toN === 'inf') {
    return {
      fromN,
      toN: 'inf',
      direction: 'ionization',
      deltaE,
      wavelengthNm,
      series: 'ionization',
      seriesName: '电离',
      lineName: '自由电子',
      colorHex: '#7c3aed',
      colorName: '电离阈',
      isVisible: false,
      isUV: wavelengthNm < 380,
      isIR: wavelengthNm > 760,
    };
  }

  const direction = toN < fromN ? 'emission' : 'absorption';
  const lowN = Math.min(fromN, toN) as EnergyLevelN;
  const highN = Math.max(fromN, toN) as EnergyLevelN;

  let series: SpectralSeries = 'lyman';
  let seriesName = '赖曼系';
  let lineName = '紫外光';
  let colorHex = '#8b5cf6';
  let colorName = '紫外光';
  let isVisible = false;
  let isUV = false;
  let isIR = false;

  if (lowN === 1) {
    series = 'lyman';
    seriesName = '赖曼系';
    lineName = '紫外线';
    colorHex = '#8b5cf6';
    colorName = '紫外光';
    isUV = true;
  } else if (lowN === 2) {
    series = 'balmer';
    seriesName = '巴耳末系';
    isVisible = true;
    if (highN === 3) {
      lineName = 'Hα';
      colorHex = '#ef4444';
      colorName = '红光';
    } else if (highN === 4) {
      lineName = 'Hβ';
      colorHex = '#06b6d4';
      colorName = '青光';
    } else if (highN === 5) {
      lineName = 'Hγ';
      colorHex = '#4f46e5';
      colorName = '蓝紫光';
    } else {
      lineName = 'Hδ';
      colorHex = '#7c3aed';
      colorName = '紫光';
    }
  } else if (lowN === 3) {
    series = 'paschen';
    seriesName = '帕邢系';
    lineName = '红外线';
    colorHex = '#f97316';
    colorName = '红外光';
    isIR = true;
  } else if (lowN === 4) {
    series = 'brackett';
    seriesName = '布喇开系';
    lineName = '红外线';
    colorHex = '#ea580c';
    colorName = '红外光';
    isIR = true;
  } else {
    series = 'pfund';
    seriesName = '普丰德系';
    lineName = '红外线';
    colorHex = '#dc2626';
    colorName = '红外光';
    isIR = true;
  }

  return {
    fromN,
    toN,
    direction,
    deltaE,
    wavelengthNm,
    series,
    seriesName,
    lineName,
    colorHex,
    colorName,
    isVisible,
    isUV,
    isIR,
  };
}

export function evaluateExcitation(
  mode: ExcitationMode,
  startN: EnergyLevelN,
  inputEv: number
): ExcitationResult {
  const eStart = getEnergyEv(startN);
  const ionizationThreshold = Math.abs(eStart);

  if (mode === 'photon') {
    if (inputEv >= ionizationThreshold - 1e-6) {
      const remainingEk = Math.max(0, inputEv - ionizationThreshold);
      return {
        mode,
        inputEv,
        startN,
        outcome: 'ionized',
        targetN: 'inf',
        deltaE: ionizationThreshold,
        remainingEk,
        headline: '吸收光子并电离',
        detail: `光子能量 ≥ 电离能 ${ionizationThreshold.toFixed(2)} eV，电子逸出后动能 Ek = ${remainingEk.toFixed(2)} eV`,
        transition: computeTransition(startN, 'inf'),
      };
    }

    let matchedN: EnergyLevelN | null = null;
    let bestDiff = Infinity;
    for (const m of ALL_LEVELS) {
      if (m <= startN) continue;
      const gap = getEnergyEv(m) - eStart;
      const diff = Math.abs(inputEv - gap);
      if (diff < PHOTON_RESONANCE_TOLERANCE_EV && diff < bestDiff) {
        bestDiff = diff;
        matchedN = m;
      }
    }

    if (matchedN !== null) {
      const tr = computeTransition(startN, matchedN);
      return {
        mode,
        inputEv,
        startN,
        outcome: 'absorbed',
        targetN: matchedN,
        deltaE: tr.deltaE,
        remainingEk: 0,
        headline: `吸收光子跃迁至 n = ${matchedN}`,
        detail: `光子能量恰好等于能级差 ΔE = ${tr.deltaE.toFixed(2)} eV，整份吸收`,
        transition: tr,
      };
    }

    return {
      mode,
      inputEv,
      startN,
      outcome: 'rejected',
      targetN: startN,
      deltaE: 0,
      remainingEk: 0,
      headline: '不能吸收',
      detail: '光子能量不等于能级差，直接穿透原子',
      transition: null,
    };
  }

  // Electron collision mode: can transfer partial kinetic energy
  if (inputEv >= ionizationThreshold - 1e-6) {
    const remainingEk = Math.max(0, inputEv - ionizationThreshold);
    return {
      mode,
      inputEv,
      startN,
      outcome: 'ionized',
      targetN: 'inf',
      deltaE: ionizationThreshold,
      remainingEk,
      headline: '碰撞使氢原子电离',
      detail: `入射电子动能 ≥ 电离能 ${ionizationThreshold.toFixed(2)} eV，剩余总动能 Ek剩 = ${remainingEk.toFixed(2)} eV`,
      transition: computeTransition(startN, 'inf'),
    };
  }

  let highestReachable: EnergyLevelN | null = null;
  for (const m of ALL_LEVELS) {
    if (m <= startN) continue;
    const gap = getEnergyEv(m) - eStart;
    if (inputEv >= gap - 1e-6) {
      highestReachable = m;
    }
  }

  if (highestReachable !== null) {
    const tr = computeTransition(startN, highestReachable);
    const remainingEk = Math.max(0, inputEv - tr.deltaE);
    return {
      mode,
      inputEv,
      startN,
      outcome: 'excited',
      targetN: highestReachable,
      deltaE: tr.deltaE,
      remainingEk,
      headline: `碰撞激发至 n = ${highestReachable}`,
      detail: `吸收 ΔE = ${tr.deltaE.toFixed(2)} eV，入射电子剩余动能 Ek剩 = ${remainingEk.toFixed(2)} eV`,
      transition: tr,
    };
  }

  return {
    mode,
    inputEv,
    startN,
    outcome: 'elastic',
    targetN: startN,
    deltaE: 0,
    remainingEk: inputEv,
    headline: '弹性碰撞 未激发',
    detail: `电子动能小于最小能级差，原样弹开 Ek剩 = ${inputEv.toFixed(2)} eV`,
    transition: null,
  };
}

/** 一群处于 n 能级的氢原子向低能级跃迁最多发出的谱线种数 Cₙ² = n(n - 1) / 2 */
export function getGroupMaxSpectrumLines(n: EnergyLevelN): number {
  return (n * (n - 1)) / 2;
}

/** 一个处于 n 能级的氢原子向低能级跃迁最多发出的谱线种数 n - 1 */
export function getSingleMaxSpectrumLines(n: EnergyLevelN): number {
  return n - 1;
}

export interface EnergyChip {
  label: string;
  energyEv: number;
  hint: string;
}

export function getQuickEnergyChips(currentN: EnergyLevelN): EnergyChip[] {
  const eStart = getEnergyEv(currentN);
  const chips: EnergyChip[] = [];

  for (const m of ALL_LEVELS) {
    if (m <= currentN) continue;
    if (chips.length >= 3) break;
    const gap = Number((getEnergyEv(m) - eStart).toFixed(2));
    chips.push({
      label: `${gap.toFixed(2)} eV`,
      energyEv: gap,
      hint: `→ n=${m}`,
    });
  }

  // Add a classic non-resonant energy between first and second excited jump when n = 1
  if (currentN === 1) {
    chips.splice(1, 0, {
      label: '11.00 eV',
      energyEv: 11.0,
      hint: '非共振',
    });
  }

  const ionEv = Number((Math.abs(eStart) + 0.4).toFixed(2));
  chips.push({
    label: `${Math.min(15.0, ionEv).toFixed(2)} eV`,
    energyEv: Math.min(15.0, ionEv),
    hint: '电离',
  });

  return chips;
}

export function findNearestOrbitLevel(radius: number): EnergyLevelN {
  let best: EnergyLevelN = 1;
  let bestDist = Infinity;
  for (const n of ALL_LEVELS) {
    const d = Math.abs(radius - VISUAL_ORBIT_RADII[n]);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}
