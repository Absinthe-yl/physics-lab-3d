import {
  ConnectedBodiesConfig,
  ConnectedBodiesTelemetry,
  GRAVITY,
  SIM_DURATION,
} from './types';

export interface ConnectedStaticsResult {
  isMoving: boolean;
  direction: -1 | 0 | 1;
  a: number;
  internalForce: number;
  internalSymbol: 'N' | 'T';
  f1: number;
  f2: number;
  fMaxTotal: number;
  fNet: number;
  muIndependent: boolean;
  stateLabel: string;
  wholeEquation: string;
  isolatedEquation: string;
  internalFormula: string;
}

/**
 * Exact analytical solution for the 3 classic high-school connected-body topologies:
 * 1. 'push': Horizontal two-force compression (m1 pushed right by F1, m2 pushed left by F2)
 * 2. 'rope': Horizontal light-rope pull (F1 pulls m2 rightward, rope pulls m1)
 * 3. 'pulley': Table block m1 linked via corner pulley to hanging block m2
 */
export function solveConnectedDynamics(
  config: ConnectedBodiesConfig
): ConnectedStaticsResult {
  const { topology, m1, m2, F1, F2, mu } = config;
  const mSum = m1 + m2;
  const g = GRAVITY;
  const eps = 1e-6;

  if (topology === 'push') {
    const f1Max = mu * m1 * g;
    const f2Max = mu * m2 * g;
    const fMaxTotal = f1Max + f2Max;
    const fDrive = F1 - F2;

    if (fDrive > fMaxTotal + eps) {
      const fNet = fDrive - fMaxTotal;
      const a = fNet / mSum;
      const N = (m2 * F1 + m1 * F2) / mSum;
      return {
        isMoving: true,
        direction: 1,
        a,
        internalForce: N,
        internalSymbol: 'N',
        f1: -f1Max,
        f2: -f2Max,
        fMaxTotal,
        fNet,
        muIndependent: true,
        stateLabel: '向右匀加速',
        wholeEquation: 'F₁ - F₂ - μ(m₁ + m₂)g = (m₁ + m₂)a',
        isolatedEquation: '对 m₁：F₁ - N - μm₁g = m₁a',
        internalFormula: 'N = (m₂F₁ + m₁F₂) / (m₁ + m₂)',
      };
    }

    if (-fDrive > fMaxTotal + eps) {
      const fNet = fDrive + fMaxTotal; // negative
      const a = fNet / mSum;
      const N = (m2 * F1 + m1 * F2) / mSum;
      return {
        isMoving: true,
        direction: -1,
        a,
        internalForce: N,
        internalSymbol: 'N',
        f1: f1Max,
        f2: f2Max,
        fMaxTotal,
        fNet,
        muIndependent: true,
        stateLabel: '向左匀加速',
        wholeEquation: 'F₂ - F₁ - μ(m₁ + m₂)g = (m₁ + m₂)|a|',
        isolatedEquation: '对 m₁：N - F₁ - μm₁g = m₁|a|',
        internalFormula: 'N = (m₂F₁ + m₁F₂) / (m₁ + m₂)',
      };
    }

    // Static equilibrium: exact friction balance respecting |f1| <= f1Max and |f2| <= f2Max
    const nMin = Math.max(0, F1 - f1Max, F2 - f2Max);
    const nMax = Math.min(F1 + f1Max, F2 + f2Max);
    const nElastic = (m2 * F1 + m1 * F2) / mSum;
    const N = Math.max(nMin, Math.min(nMax, nElastic));
    const f1 = N - F1;
    const f2 = F2 - N;

    return {
      isMoving: false,
      direction: 0,
      a: 0,
      internalForce: N,
      internalSymbol: 'N',
      f1,
      f2,
      fMaxTotal,
      fNet: 0,
      muIndependent: false,
      stateLabel: '静止平衡',
      wholeEquation: '|F₁ - F₂| ≤ μ(m₁ + m₂)g，整体静止',
      isolatedEquation: '对 m₁：F₁ - N + f₁ = 0',
      internalFormula: '静摩擦自调，加速度 a = 0',
    };
  }

  if (topology === 'rope') {
    const f1Max = mu * m1 * g;
    const f2Max = mu * m2 * g;
    const fMaxTotal = f1Max + f2Max;

    if (F1 > fMaxTotal + eps) {
      const fNet = F1 - fMaxTotal;
      const a = fNet / mSum;
      const T = (m1 / mSum) * F1;
      return {
        isMoving: true,
        direction: 1,
        a,
        internalForce: T,
        internalSymbol: 'T',
        f1: -f1Max,
        f2: -f2Max,
        fMaxTotal,
        fNet,
        muIndependent: true,
        stateLabel: '向右匀加速',
        wholeEquation: 'F - μ(m₁ + m₂)g = (m₁ + m₂)a',
        isolatedEquation: '对 m₁：T - μm₁g = m₁a',
        internalFormula: 'T = m₁F / (m₁ + m₂)',
      };
    }

    // Static equilibrium: rope only tensions once F1 exceeds m2's static friction
    const T = Math.max(0, F1 - f2Max);
    const f1 = -T;
    const f2 = -(F1 - T);

    return {
      isMoving: false,
      direction: 0,
      a: 0,
      internalForce: T,
      internalSymbol: 'T',
      f1,
      f2,
      fMaxTotal,
      fNet: 0,
      muIndependent: false,
      stateLabel: '静止平衡',
      wholeEquation: 'F ≤ μ(m₁ + m₂)g，整体静止',
      isolatedEquation: '对 m₁：T + f₁ = 0',
      internalFormula: '未滑动时 T = max(0, F - μm₂g)',
    };
  }

  // topology === 'pulley'
  const f1Max = mu * m1 * g;
  const drivingWeight = m2 * g;

  if (drivingWeight > f1Max + eps) {
    const fNet = drivingWeight - f1Max;
    const a = fNet / mSum;
    const T = (m1 * m2 * g * (1 + mu)) / mSum;
    return {
      isMoving: true,
      direction: 1,
      a,
      internalForce: T,
      internalSymbol: 'T',
      f1: -f1Max,
      f2: 0,
      fMaxTotal: f1Max,
      fNet,
      muIndependent: false,
      stateLabel: '滑轮加速下落',
      wholeEquation: 'm₂g - μm₁g = (m₁ + m₂)a',
      isolatedEquation: '对 m₁：T - μm₁g = m₁a',
      internalFormula: 'T = m₁m₂g(1 + μ) / (m₁ + m₂)',
    };
  }

  return {
    isMoving: false,
    direction: 0,
    a: 0,
    internalForce: drivingWeight,
    internalSymbol: 'T',
    f1: -drivingWeight,
    f2: 0,
    fMaxTotal: f1Max,
    fNet: 0,
    muIndependent: false,
    stateLabel: '静止平衡',
    wholeEquation: 'm₂g ≤ μm₁g，系统静止',
    isolatedEquation: '对 m₂：T = m₂g',
    internalFormula: '静止时 T = m₂g',
  };
}

/**
 * Physical maximum travel distance (m) allowed along the lab bench before touching
 * the end bumper or the vertical drop cushion.
 */
export function getMaxTrackTravelM(topology: ConnectedBodiesConfig['topology']): number {
  if (topology === 'pulley') return 1.35;
  return 2.4;
}

/**
 * Evaluates exact time-domain kinematics and forces at time t in [0, SIM_DURATION].
 */
export function solveConnectedAtTime(
  config: ConnectedBodiesConfig,
  t: number
): ConnectedBodiesTelemetry {
  const time = Math.max(0, Math.min(SIM_DURATION, t));
  const dyn = solveConnectedDynamics(config);

  if (!dyn.isMoving || Math.abs(dyn.a) < 1e-6) {
    return {
      topology: config.topology,
      time,
      duration: SIM_DURATION,
      ...dyn,
      v: 0,
      displacement: 0,
      atStopper: false,
    };
  }

  const maxTravel = getMaxTrackTravelM(config.topology);
  const absA = Math.abs(dyn.a);
  const tStop = Math.sqrt((2 * maxTravel) / absA);
  const atStopper = time >= tStop;
  const effT = Math.min(time, tStop);
  const displacement = 0.5 * dyn.a * effT * effT;
  const v = atStopper ? 0 : dyn.a * effT;

  return {
    topology: config.topology,
    time,
    duration: SIM_DURATION,
    ...dyn,
    v,
    displacement,
    atStopper,
  };
}
