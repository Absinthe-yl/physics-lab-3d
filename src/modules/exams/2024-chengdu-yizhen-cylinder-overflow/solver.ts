import {
  H0_CM,
  H1_INIT_CM,
  H2_INIT_CM,
  H_CYL_CM,
  OverflowSimState,
  P0_KPA,
  RHO_G_KPA_PER_CM,
  T0_K,
  T_ALL_DRAINED,
  T_PHASE2_END,
  T_PHASE2_START,
  T_REACH_TOP,
  TOTAL_DURATION_S,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(u: number): number {
  const c = clamp(u, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Exact analytical temperature TB(x) during Phase 3b overflow,
 * where x is remaining liquid height in cm (0..20 cm).
 *
 * TB(x_m) = (1 + 0.5 x_m)(2.2 - x_m) * 300
 *         = [-0.5 (x_m - 0.1)^2 + 2.205] * 300 K
 */
export function computeOverflowTempK(xCm: number): number {
  const xm = clamp(xCm, 0, H0_CM) / 100;
  return (1 + 0.5 * xm) * (2.2 - xm) * T0_K;
}

/**
 * Sample the exact physics state at any timeline moment t in [0, 10.0] s.
 */
export function sampleOverflowState(rawT: number): OverflowSimState {
  const t = clamp(rawT, 0, TOTAL_DURATION_S);

  // Phase 1: t in [0, 1.5] — Initial equilibrium (K1 open, K2 closed)
  if (t <= T_PHASE2_START) {
    const hA = H1_INIT_CM;
    const x = H0_CM;
    const hB = H2_INIT_CM;
    const pA = P0_KPA;
    const pB = P0_KPA + RHO_G_KPA_PER_CM * x; // 110 kPa
    return {
      t,
      phase: 'init',
      phaseLabel: '(1) 初始平衡',
      k1Open: true,
      k2Open: false,
      hA,
      x,
      hB,
      drained: 0,
      pA,
      pB,
      tB: T0_K,
      overflowRate: 0,
      heaterPower: 0,
      atPeakTemp: false,
    };
  }

  // Phase 2: t in (1.5, 4.0] — Close K1, Open K2 (liquid drops by Δh = 10 cm)
  if (t <= T_PHASE2_END) {
    const u = smoothstep((t - T_PHASE2_START) / (T_PHASE2_END - T_PHASE2_START));
    const hA = H1_INIT_CM + 10 * u; // 90 -> 100 cm
    const x = H0_CM;
    const hB = H_CYL_CM - x - hA; // 110 -> 100 cm
    const pA = (P0_KPA * H1_INIT_CM) / hA; // 100 -> 90 kPa (Boyle's law)
    const pB = P0_KPA; // 100 kPa (K2 open to atmosphere)
    return {
      t,
      phase: 'drop',
      phaseLabel: '(2) 关 K₁ 开 K₂ 液柱下降',
      k1Open: false,
      k2Open: true,
      hA,
      x,
      hB,
      drained: 0,
      pA,
      pB,
      tB: T0_K,
      overflowRate: 0,
      heaterPower: 0,
      atPeakTemp: false,
    };
  }

  // Phase 3a: t in (4.0, 6.5] — Close K2, Open K1, isobaric heating until liquid reaches top
  if (t <= T_REACH_TOP) {
    const u = smoothstep((t - T_PHASE2_END) / (T_REACH_TOP - T_PHASE2_END));
    const hB = 100 + 100 * u; // 100 -> 200 cm
    const x = H0_CM;
    const hA = H_CYL_CM - x - hB; // 100 -> 0 cm
    const pA = P0_KPA;
    const pB = P0_KPA + RHO_G_KPA_PER_CM * x; // 110 kPa (isobaric)
    const tB = (pB / P0_KPA) * (hB / 100) * T0_K; // 330 -> 660.0 K
    return {
      t,
      phase: 'heat-rise',
      phaseLabel: '(3) 升温等压上推至顶',
      k1Open: true,
      k2Open: false,
      hA,
      x,
      hB,
      drained: 0,
      pA,
      pB,
      tB,
      overflowRate: 0,
      heaterPower: 0.35 + 0.52 * u,
      atPeakTemp: false,
    };
  }

  // Phase 3b: t in (6.5, 10.0] — Slow overflow from K1, quadratic peak Tm = 661.5 K at x = 10 cm (t = 8.25 s)
  const lin = clamp((t - T_REACH_TOP) / (T_ALL_DRAINED - T_REACH_TOP), 0, 1);
  // Symmetric easing: s(0) = 0, s(0.5) = 0.5, s(1) = 1 => exact x = 10 cm at t = 8.25 s
  const s = 0.4 * lin + 0.6 * smoothstep(lin);
  const x = H0_CM * (1 - s); // 20 -> 0 cm
  const hB = H_CYL_CM - x; // 200 -> 220 cm
  const hA = 0;
  const pA = P0_KPA;
  const pB = P0_KPA + RHO_G_KPA_PER_CM * x; // 110 -> 100 kPa
  const tB = computeOverflowTempK(x);
  const drained = H0_CM - x;
  const overflowRate = lin > 0.005 && lin < 0.995 ? Math.sin(Math.PI * lin) : 0;
  const heaterPower = 0.87 + 0.13 * Math.sin(Math.PI * lin);

  return {
    t,
    phase: 'overflow',
    phaseLabel: Math.abs(x - 10) < 0.8 ? '(3) 最高温度 Tm = 661.5 K' : '(3) 液柱从 K₁ 缓慢溢出',
    k1Open: true,
    k2Open: false,
    hA,
    x,
    hB,
    drained,
    pA,
    pB,
    tB,
    overflowRate,
    heaterPower,
    atPeakTemp: Math.abs(x - 10) < 0.75,
  };
}

/**
 * Invert Phase 3b remaining liquid height x (cm, 0..20) back to timeline t in [6.5, 10.0].
 * Used for interactive clicking on the T - x parabola chart.
 */
export function timeFromOverflowX(xCm: number): number {
  const targetS = clamp(1 - xCm / H0_CM, 0, 1);
  // Bisection on monotonic s(lin) = 0.4*lin + 0.6*(3*lin^2 - 2*lin^3)
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = 0.5 * (lo + hi);
    const val = 0.4 * mid + 0.6 * smoothstep(mid);
    if (val < targetS) lo = mid;
    else hi = mid;
  }
  const lin = 0.5 * (lo + hi);
  return T_REACH_TOP + lin * (T_ALL_DRAINED - T_REACH_TOP);
}

/**
 * Pre-sampled (xCm, tK) points for the T - x parabola SVG plot.
 */
export function sampleTempParabolaPoints(steps = 40): { xCm: number; tK: number }[] {
  const pts: { xCm: number; tK: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const xCm = (H0_CM * i) / steps;
    pts.push({ xCm, tK: computeOverflowTempK(xCm) });
  }
  return pts;
}
