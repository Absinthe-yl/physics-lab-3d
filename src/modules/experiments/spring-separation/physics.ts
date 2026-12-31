import {
  GRAVITY_G,
  SpringPhysicsState,
  SpringSeparationConfig,
} from './types';

export interface SeparationMetrics {
  xEq: number;
  yEq: number;
  yInit: number;
  ySep: number | null;
  tSep: number | null;
  vSep: number;
  willSeparate: boolean;
  duration: number;
  fPullMin: number;
  fPullMax: number;
  normalInit: number;
}

/**
 * Computes exact analytical separation thresholds and timeline duration
 * for the stacked-block separation mode.
 */
export function computeSeparationMetrics(
  config: SpringSeparationConfig
): SeparationMetrics {
  const { massA, massB, stiffnessK: k, pullAccel: a, separationSubMode } = config;
  const totalM = massA + massB;
  const xEq = (totalM * GRAVITY_G) / k;
  const yEq = -xEq;

  if (separationSubMode === 'pull-up') {
    const yInit = yEq;
    // Normal force at t = 0: N(0) = mA * g - mB * a
    const normalInit = Math.max(0, massA * GRAVITY_G - massB * a);
    // Remaining compression at separation: ΔxSep = mB * (g + a) / k
    const dxSep = (massB * (GRAVITY_G + a)) / k;
    const sSep = Math.max(0, xEq - dxSep);
    const ySep = yEq + sSep;
    const tSep = sSep > 1e-6 ? Math.sqrt((2 * sSep) / Math.max(a, 0.05)) : 0;
    const vSep = a * tSep;
    const fPullMin = totalM * a;
    const fPullMax = massA * (GRAVITY_G + a);

    // Post-separation playback window so A separates cleanly without flying off-frame
    const postWindow = Math.min(0.65, Math.max(0.38, 0.55 / Math.sqrt(Math.max(a, 1))));
    const duration = Math.max(0.6, tSep + postWindow);

    return {
      xEq,
      yEq,
      yInit,
      ySep,
      tSep,
      vSep,
      willSeparate: true,
      duration,
      fPullMin,
      fPullMax,
      normalInit,
    };
  }

  // Sub-mode: compress-release
  const xInit = Math.max(config.initialCompressionM, xEq + 0.02);
  const yInit = -xInit;
  const amp = xInit - xEq; // > 0
  const omegaAB = Math.sqrt(k / totalM);
  const normalInit = (massA / totalM) * k * xInit;

  // Separation occurs at natural length y = 0 iff amp >= xEq (i.e. xInit >= 2 * xEq)
  const willSeparate = xInit >= 2 * xEq - 1e-4;

  if (!willSeparate) {
    const periodAB = (2 * Math.PI) / omegaAB;
    return {
      xEq,
      yEq,
      yInit,
      ySep: null,
      tSep: null,
      vSep: 0,
      willSeparate: false,
      duration: Math.max(1.8, periodAB * 1.5),
      fPullMin: 0,
      fPullMax: 0,
      normalInit,
    };
  }

  const ratio = Math.max(-1, Math.min(1, -xEq / Math.max(amp, 1e-6)));
  const tSep = Math.acos(ratio) / omegaAB;
  const vSep = omegaAB * Math.sqrt(Math.max(0, amp * amp - xEq * xEq));

  // Find safe post-separation duration before A falls back to meet B
  const yBEq = -(massB * GRAVITY_G) / k;
  const u0 = -yBEq; // yB(tSep) - yBEq = 0 - yBEq = +mB*g/k
  const omegaB = Math.sqrt(k / massB);
  const maxPost = Math.max(0.65, (vSep / GRAVITY_G) * 1.55 + 0.25);
  let safePost = maxPost;
  const steps = 80;
  for (let i = 2; i <= steps; i++) {
    const tau = (i / steps) * maxPost;
    const yA = vSep * tau - 0.5 * GRAVITY_G * tau * tau;
    const yB =
      yBEq + u0 * Math.cos(omegaB * tau) + (vSep / omegaB) * Math.sin(omegaB * tau);
    if (yA <= yB + 0.004) {
      safePost = Math.max(0.28, ((i - 1) / steps) * maxPost);
      break;
    }
  }

  return {
    xEq,
    yEq,
    yInit,
    ySep: 0,
    tSep,
    vSep,
    willSeparate: true,
    duration: tSep + Math.min(safePost, 1.15),
    fPullMin: 0,
    fPullMax: 0,
    normalInit,
  };
}

/**
 * Evaluates the exact analytical state at time `t` for either mode.
 */
export function evaluateSpringPhysics(
  config: SpringSeparationConfig,
  rawT: number
): SpringPhysicsState {
  if (config.mode === 'oscillator') {
    return evaluateOscillator(config, rawT);
  }
  return evaluateSeparation(config, rawT);
}

function evaluateOscillator(
  config: SpringSeparationConfig,
  rawT: number
): SpringPhysicsState {
  const m = config.oscMass;
  const k = config.stiffnessK;
  const xEq = (m * GRAVITY_G) / k;
  const yEq = -xEq;
  const amp = config.oscAmplitudeM;
  const omega = Math.sqrt(k / m);
  const periodS = (2 * Math.PI) / omega;
  const duration = Math.max(2.4, periodS * 2);
  const t = Math.max(0, Math.min(rawT, duration));

  const x = amp * Math.cos(omega * t);
  const v = -amp * omega * Math.sin(omega * t);
  const a = -omega * omega * x;
  const y = yEq + x;

  const springForceN = -k * y; // upward positive when y < 0 (compressed)
  const restoringForceN = -k * x;

  // Non-negative gravitational PE measured from lowest point of oscillation
  const absAmp = Math.abs(amp);
  const kineticEnergyJ = 0.5 * m * v * v;
  const gravPotentialJ = m * GRAVITY_G * (x + absAmp);
  const elasticPotentialJ = 0.5 * k * y * y;
  const totalEnergyJ = kineticEnergyJ + gravPotentialJ + elasticPotentialJ;

  return {
    t,
    duration,
    yNatural: 0,
    yEq,
    yInit: yEq + amp,
    ySep: null,
    tSep: null,
    isSeparated: false,
    atSeparationInstant: false,
    willSeparate: false,
    yB: y,
    yA: y,
    vB: v,
    vA: v,
    aB: a,
    aA: a,
    springForceN,
    normalForceN: 0,
    pullForceN: 0,
    restoringForceN,
    dispFromEq: x,
    dispFromInit: y - (yEq + amp),
    periodS,
    kineticEnergyJ,
    gravPotentialJ,
    elasticPotentialJ,
    totalEnergyJ,
  };
}

function evaluateSeparation(
  config: SpringSeparationConfig,
  rawT: number
): SpringPhysicsState {
  const { massA, massB, stiffnessK: k, pullAccel: a, separationSubMode } = config;
  const totalM = massA + massB;
  const metrics = computeSeparationMetrics(config);
  const t = Math.max(0, Math.min(rawT, metrics.duration));
  const tSep = metrics.tSep;
  const periodS = 2 * Math.PI * Math.sqrt(totalM / k);

  if (separationSubMode === 'pull-up') {
    const sepTime = tSep ?? 0;
    const isSeparated = t > sepTime + 1e-5;
    const atSeparationInstant = Math.abs(t - sepTime) <= 0.035;

    if (!isSeparated) {
      const s = 0.5 * a * t * t;
      const v = a * t;
      const y = metrics.yEq + s;
      const springForceN = -k * y;
      const normalForceN = Math.max(0, springForceN - massB * (GRAVITY_G + a));
      const pullForceN = massA * (GRAVITY_G + a) - normalForceN;

      return {
        t,
        duration: metrics.duration,
        yNatural: 0,
        yEq: metrics.yEq,
        yInit: metrics.yInit,
        ySep: metrics.ySep,
        tSep: sepTime,
        isSeparated: false,
        atSeparationInstant,
        willSeparate: true,
        yB: y,
        yA: y,
        vB: v,
        vA: v,
        aB: a,
        aA: a,
        springForceN,
        normalForceN,
        pullForceN,
        restoringForceN: 0,
        dispFromEq: s,
        dispFromInit: s,
        periodS,
        kineticEnergyJ: 0.5 * totalM * v * v,
        gravPotentialJ: 0,
        elasticPotentialJ: 0.5 * k * y * y,
        totalEnergyJ: 0,
      };
    }

    // Post-separation
    const tau = t - sepTime;
    const ySep = metrics.ySep ?? metrics.yEq;
    const vSep = metrics.vSep;

    const yA = ySep + vSep * tau + 0.5 * a * tau * tau;
    const vA = vSep + a * tau;
    const aA = a;
    const pullForceN = massA * (GRAVITY_G + a);

    const yBEq = -(massB * GRAVITY_G) / k;
    const u0 = ySep - yBEq;
    const omegaB = Math.sqrt(k / massB);
    const yB =
      yBEq + u0 * Math.cos(omegaB * tau) + (vSep / omegaB) * Math.sin(omegaB * tau);
    const vB = -u0 * omegaB * Math.sin(omegaB * tau) + vSep * Math.cos(omegaB * tau);
    const aB = -omegaB * omegaB * (yB - yBEq);
    const springForceN = -k * yB;

    return {
      t,
      duration: metrics.duration,
      yNatural: 0,
      yEq: metrics.yEq,
      yInit: metrics.yInit,
      ySep,
      tSep: sepTime,
      isSeparated: true,
      atSeparationInstant,
      willSeparate: true,
      yB,
      yA,
      vB,
      vA,
      aB,
      aA,
      springForceN,
      normalForceN: 0,
      pullForceN,
      restoringForceN: 0,
      dispFromEq: yB - metrics.yEq,
      dispFromInit: yA - metrics.yInit,
      periodS,
      kineticEnergyJ: 0.5 * massA * vA * vA + 0.5 * massB * vB * vB,
      gravPotentialJ: 0,
      elasticPotentialJ: 0.5 * k * yB * yB,
      totalEnergyJ: 0,
    };
  }

  // Sub-mode: compress-release
  const amp = metrics.yEq - metrics.yInit; // positive
  const omegaAB = Math.sqrt(k / totalM);
  const isSeparated = metrics.willSeparate && tSep !== null && t > tSep + 1e-5;
  const atSeparationInstant =
    metrics.willSeparate && tSep !== null && Math.abs(t - tSep) <= 0.035;

  if (!isSeparated) {
    const x = -amp * Math.cos(omegaAB * t);
    const y = metrics.yEq + x;
    const v = amp * omegaAB * Math.sin(omegaAB * t);
    const acc = -omegaAB * omegaAB * x;
    const springForceN = -k * y;
    const normalForceN = Math.max(0, (massA / totalM) * springForceN);

    return {
      t,
      duration: metrics.duration,
      yNatural: 0,
      yEq: metrics.yEq,
      yInit: metrics.yInit,
      ySep: metrics.ySep,
      tSep,
      isSeparated: false,
      atSeparationInstant,
      willSeparate: metrics.willSeparate,
      yB: y,
      yA: y,
      vB: v,
      vA: v,
      aB: acc,
      aA: acc,
      springForceN,
      normalForceN,
      pullForceN: 0,
      restoringForceN: -k * x,
      dispFromEq: x,
      dispFromInit: y - metrics.yInit,
      periodS,
      kineticEnergyJ: 0.5 * totalM * v * v,
      gravPotentialJ: totalM * GRAVITY_G * (y - metrics.yInit),
      elasticPotentialJ: 0.5 * k * y * y,
      totalEnergyJ: 0.5 * k * metrics.yInit * metrics.yInit,
    };
  }

  // Post-separation in compress-release
  const tau = t - (tSep ?? 0);
  const vSep = metrics.vSep;
  const yA = vSep * tau - 0.5 * GRAVITY_G * tau * tau;
  const vA = vSep - GRAVITY_G * tau;
  const aA = -GRAVITY_G;

  const yBEq = -(massB * GRAVITY_G) / k;
  const u0 = -yBEq;
  const omegaB = Math.sqrt(k / massB);
  const yB =
    yBEq + u0 * Math.cos(omegaB * tau) + (vSep / omegaB) * Math.sin(omegaB * tau);
  const vB = -u0 * omegaB * Math.sin(omegaB * tau) + vSep * Math.cos(omegaB * tau);
  const aB = -omegaB * omegaB * (yB - yBEq);
  const springForceN = -k * yB;

  return {
    t,
    duration: metrics.duration,
    yNatural: 0,
    yEq: metrics.yEq,
    yInit: metrics.yInit,
    ySep: 0,
    tSep,
    isSeparated: true,
    atSeparationInstant,
    willSeparate: true,
    yB,
    yA,
    vB,
    vA,
    aB,
    aA,
    springForceN,
    normalForceN: 0,
    pullForceN: 0,
    restoringForceN: 0,
    dispFromEq: yB - metrics.yEq,
    dispFromInit: yA - metrics.yInit,
    periodS,
    kineticEnergyJ: 0.5 * massA * vA * vA + 0.5 * massB * vB * vB,
    gravPotentialJ:
      massA * GRAVITY_G * (yA - metrics.yInit) + massB * GRAVITY_G * (yB - metrics.yInit),
    elasticPotentialJ: 0.5 * k * yB * yB,
    totalEnergyJ: 0.5 * k * metrics.yInit * metrics.yInit,
  };
}

export function getPhaseLabel(
  config: SpringSeparationConfig,
  state: SpringPhysicsState
): string {
  if (config.mode === 'oscillator') {
    if (Math.abs(state.dispFromEq) < 0.012) return '经过平衡位置';
    if (Math.abs(state.vB) < 0.06) {
      return state.dispFromEq > 0 ? '最高点 速度为零' : '最低点 速度为零';
    }
    return state.vB > 0 ? '向上简谐振动' : '向下简谐振动';
  }

  if (state.atSeparationInstant) {
    return '分离临界 N = 0 且 aA = aB';
  }
  if (state.isSeparated) {
    return config.separationSubMode === 'pull-up'
      ? '已分离 A 匀加速 B 简谐振动'
      : '已分离 A 竖直上抛 B 受拉减速';
  }
  if (config.separationSubMode === 'pull-up') {
    return '共同向上匀加速 N 线性减小';
  }
  return state.willSeparate
    ? '弹簧弹起 即将到达原长分离'
    : '压缩量不足 2x平衡 不会分离';
}
