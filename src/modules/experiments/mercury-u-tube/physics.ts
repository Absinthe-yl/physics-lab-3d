import {
  ATM_CMHG,
  G_STD,
  INIT_GAS_A_CM,
  INIT_TEMP_K,
  MercuryUTubeConfig,
  MercuryUTubeTelemetry,
  TUBE_ARM_HEIGHT_CM,
} from './types';

/**
 * Exact hydrostatic + ideal-gas equilibrium solver supporting all 4 Gao San U-tube exam models:
 *  1. 'add-hg':   Right arm open, isothermal mercury injection H => pA*LA = p0*L0, Δh = H - 2x < H
 *  2. 'dual-gas': Both arms sealed (initial pA0 = 86 cmHg, LA0 = 18 cm; pB0 = 76 cmHg, LB0 = 24 cm).
 *                 Simultaneous heating ΔT => hypothesis method Δp = (p/T)ΔT proves mercury moves right!
 *  3. 'accel':    Right arm open, vertical acceleration a => pA = p0 + Δh * (g + a)/g; freefall a=-g => pA = p0!
 *  4. 'tilt':     Right arm open, tilted by θ => pA = p0 + Δh * cosθ (vertical plumb height decreases!)
 */
export function solveMercuryUTube(
  config: MercuryUTubeConfig
): MercuryUTubeTelemetry {
  const H = TUBE_ARM_HEIGHT_CM;

  if (config.mode === 'dual-gas') {
    // Both arms sealed! Initial state at T0 = 300 K:
    // Left arm A: LA0 = 18 cm (hL0 = 26 cm), Right arm B: LB0 = 24 cm (hR0 = 20 cm)?
    // Wait: if hR0 > hL0 by 10 cm, then pA0 = pB0 + 10!
    // Let hL0 = 20 cm (LA0 = 24 cm), hR0 = 30 cm (LB0 = 14 cm), pB0 = 76 cmHg => pA0 = 86 cmHg!
    const LA0 = 24.0;
    const LB0 = 14.0;
    const hL0 = H - LA0; // 20 cm
    const pB0 = ATM_CMHG; // 76 cmHg
    const pA0 = pB0 + 10.0; // 86 cmHg (since right mercury is 10 cm higher)

    const TA = Math.max(200, config.tempAK + config.commonDeltaTK);
    const TB = Math.max(200, config.tempBK + config.commonDeltaTK);
    const CA = pA0 * LA0 * (TA / INIT_TEMP_K);
    const CB = pB0 * LB0 * (TB / INIT_TEMP_K);

    // Let x = shift of mercury to the RIGHT (left meniscus drops by x, right meniscus rises by x):
    // LA = LA0 + x, LB = LB0 - x, Δh = hR - hL = (30 + x) - (20 - x) = 10 + 2x
    // Equilibrium: pA - pB = Δh => CA / (LA0 + x) - CB / (LB0 - x) - (10 + 2x) = 0
    // Strictly decreasing function of x on (-LA0 + 2, LB0 - 2) => exact bisection!
    let lo = -14.0;
    let hi = 9.5;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      const f = CA / (LA0 + mid) - CB / (LB0 - mid) - (10 + 2 * mid);
      if (f > 0) lo = mid;
      else hi = mid;
    }
    const x = (lo + hi) / 2;
    const LA = LA0 + x;
    const LB = LB0 - x;
    const hL = H - LA;
    const hR = H - LB;
    const deltaH = hR - hL;
    const pA = CA / LA;
    const pB = CB / LB;

    const shiftDir =
      Math.abs(x) < 0.08
        ? '水银柱保持静止'
        : x > 0
          ? `水银柱向右移动 ${x.toFixed(1)} cm（左降右升）`
          : `水银柱向左移动 ${Math.abs(x).toFixed(1)} cm（左升右降）`;

    return {
      mode: 'dual-gas',
      gasALengthCm: LA,
      gasBLengthCm: LB,
      leftHgHeightCm: hL,
      rightHgHeightCm: hR,
      refLeftHgCm: hL0,
      leftRiseCm: hL - hL0,
      deltaHCm: deltaH,
      effectiveHeadCmHg: deltaH,
      pACmHg: pA,
      pBCmHg: pB,
      gEffMs2: G_STD,
      conclusionText: `${shiftDir}（初始 pA > pB，同升温时左气 Δp 更大）`,
      formulaLine: '假设法：Δp = (p / T) ΔT，初压大的一侧增压更多，推动水银柱移向低压侧',
    };
  }

  // Open-right-arm modes: 'add-hg', 'accel', 'tilt'
  const addedHg = config.mode === 'add-hg' ? config.addedHgCm : 12.0;
  const tiltDeg = config.mode === 'tilt' ? config.tiltDeg : 0;
  const accel = config.mode === 'accel' ? config.accelMs2 : 0;
  const gEff = Math.max(0, G_STD + accel);
  const effFactor = (gEff / G_STD) * Math.cos((tiltDeg * Math.PI) / 180);

  const C = ATM_CMHG * INIT_GAS_A_CM * (config.tempAK / INIT_TEMP_K);
  const hL0 = H - INIT_GAS_A_CM; // 24 cm (initial level when addedHg = 0, Δh = 0)

  // Solve: (p0 + (2L - 2L0 + addedHg) * effFactor) * L = C
  const a = 2 * effFactor;
  const b = ATM_CMHG + (addedHg - 2 * INIT_GAS_A_CM) * effFactor;
  const c = -C;

  let L: number;
  if (Math.abs(a) < 1e-6) {
    L = C / Math.max(1, b);
  } else {
    const disc = Math.max(0, b * b - 4 * a * c);
    L = (-b + Math.sqrt(disc)) / (2 * a);
  }

  L = Math.max(7, Math.min(H - 6, L));
  const hL = H - L;
  const hR = Math.max(4, Math.min(H - 2, hL + 2 * (L - INIT_GAS_A_CM) + addedHg));
  const deltaH = hR - hL;
  const effHead = deltaH * effFactor;
  const pA = ATM_CMHG + effHead;
  const leftRise = hL - hL0;

  let conclusionText = '';
  let formulaLine = '';

  if (config.mode === 'add-hg') {
    conclusionText =
      addedHg >= 0
        ? `注入 ${addedHg.toFixed(0)} cm 水银：左液面上升 ${leftRise.toFixed(1)} cm，液面差 Δh = ${deltaH.toFixed(1)} cm < ${addedHg.toFixed(0)} cm`
        : `抽出 ${Math.abs(addedHg).toFixed(0)} cm 水银：左液面下降 ${Math.abs(leftRise).toFixed(1)} cm，封闭气体膨胀`;
    formulaLine = '玻意耳定律 p₁L₁ = p₂L₂，因左液面上升 x，故 Δh = H - 2x < H';
  } else if (config.mode === 'accel') {
    if (gEff < 0.2) {
      conclusionText = '完全失重（自由落体）：水银柱无重力静压差，pA 降回大气压 76.0 cmHg';
    } else if (accel > 0.2) {
      conclusionText = `向上加速超重（g等效 = ${gEff.toFixed(1)} m/s²）：水银柱等效变重，封闭气体被压缩`;
    } else if (accel < -0.2) {
      conclusionText = `向下加速失重（g等效 = ${gEff.toFixed(1)} m/s²）：水银柱等效变轻，封闭气体膨胀`;
    } else {
      conclusionText = '静止平衡：pA = p₀ + ρgΔh';
    }
    formulaLine = '非惯性系压强公式：pA = p₀ + ρ(g + a)Δh';
  } else {
    conclusionText = `管身倾斜 ${tiltDeg.toFixed(0)}°：竖直有效高差 h竖 = Δh cosθ = ${effHead.toFixed(1)} cm，气体压强降低而膨胀`;
    formulaLine = '倾斜平衡只看竖直高差：pA = p₀ + ρgΔh cosθ';
  }

  return {
    mode: config.mode,
    gasALengthCm: L,
    gasBLengthCm: H - hR,
    leftHgHeightCm: hL,
    rightHgHeightCm: hR,
    refLeftHgCm: hL0,
    leftRiseCm: leftRise,
    deltaHCm: deltaH,
    effectiveHeadCmHg: effHead,
    pACmHg: pA,
    pBCmHg: ATM_CMHG,
    gEffMs2: gEff,
    conclusionText,
    formulaLine,
  };
}
