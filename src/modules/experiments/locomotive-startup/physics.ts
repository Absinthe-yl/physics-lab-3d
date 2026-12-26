import {
  LocomotiveConfig,
  LocomotiveSolution,
  LocomotiveStage,
  LocomotiveTelemetry,
  TrajectorySample,
} from './types';

const SOLVER_DT = 0.05;
const CONST_POWER_V_INIT = 2.0; // m/s smooth non-singular start
const MAX_TRACTION_CAP_N = 50000; // 50 kN mechanical adhesion ceiling
const CRUISE_THRESHOLD_RATIO = 0.99;
const CRUISE_TAIL_S = 5.0;
const MAX_SIM_DURATION_S = 180.0;

export function getStageLabel(stage: LocomotiveStage): string {
  switch (stage) {
    case 'uniform-accel':
      return '匀加速阶段';
    case 'const-power-accel':
      return '恒定功率变加速';
    case 'cruising':
      return '匀速巡航';
  }
}

/**
 * Fixed-step RK4 integration for constant-power acceleration:
 *   dv/dt = (min(P_rated / v, F_max) - f) / m
 *   dx/dt = v
 */
function rk4ConstPowerStep(
  v: number,
  x: number,
  dt: number,
  pRatedW: number,
  resistanceN: number,
  massKg: number
): { v: number; x: number } {
  const accelAt = (vel: number) => {
    const safeV = Math.max(vel, 0.5);
    const F = Math.min(pRatedW / safeV, MAX_TRACTION_CAP_N);
    return (F - resistanceN) / massKg;
  };

  const k1v = accelAt(v);
  const k1x = v;

  const v2 = v + 0.5 * dt * k1v;
  const k2v = accelAt(v2);
  const k2x = v2;

  const v3 = v + 0.5 * dt * k2v;
  const k3v = accelAt(v3);
  const k3x = v3;

  const v4 = v + dt * k3v;
  const k4v = accelAt(v4);
  const k4x = v4;

  const nextV = v + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  const nextX = x + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
  return { v: nextV, x: nextX };
}

/**
 * Precomputes the exact high-school locomotive startup trajectory for either:
 * 1. Constant acceleration startup (Stage 1 uniform accel -> Stage 2 const power -> Cruise)
 * 2. Constant power startup (P = P_rated from v_init -> asymptotic Cruise)
 */
export function solveLocomotiveStartup(config: LocomotiveConfig): LocomotiveSolution {
  const { mode, massKg, ratedPowerKw, resistanceN, targetAccel } = config;
  const pRatedW = ratedPowerKw * 1000;
  const vm = pRatedW / resistanceN;
  const f1 = resistanceN + massKg * targetAccel;
  const v1 = pRatedW / f1;
  const t1 = v1 / targetAccel;
  const x1 = 0.5 * targetAccel * t1 * t1;

  const samples: TrajectorySample[] = [];
  let maxForceN = f1;

  if (mode === 'const-accel') {
    let t = 0;
    let v = 0;
    let x = 0;
    let reachedCruiseAt: number | null = null;

    while (t <= MAX_SIM_DURATION_S) {
      if (t <= t1 + 1e-9) {
        // Exact analytical Stage 1: uniform acceleration
        v = targetAccel * t;
        x = 0.5 * targetAccel * t * t;
        const F = f1;
        const P = F * v;
        samples.push({
          t,
          v,
          x,
          F,
          P,
          a: targetAccel,
          stage: 'uniform-accel',
        });
      } else {
        const F = Math.min(pRatedW / Math.max(v, 0.5), MAX_TRACTION_CAP_N);
        const P = Math.min(F * v, pRatedW);
        const a = Math.max(0, (F - resistanceN) / massKg);
        const isCruising = v >= vm * CRUISE_THRESHOLD_RATIO;
        if (isCruising && reachedCruiseAt === null) {
          reachedCruiseAt = t;
        }
        samples.push({
          t,
          v: Math.min(v, vm),
          x,
          F: Math.max(F, resistanceN),
          P,
          a,
          stage: isCruising ? 'cruising' : 'const-power-accel',
        });

        if (reachedCruiseAt !== null && t - reachedCruiseAt >= CRUISE_TAIL_S) {
          break;
        }
      }

      const nextT = t + SOLVER_DT;
      if (t < t1 && nextT > t1) {
        // Transition cleanly at exact (t1, v1, x1) then integrate remainder
        const remDt = nextT - t1;
        const stepped = rk4ConstPowerStep(v1, x1, remDt, pRatedW, resistanceN, massKg);
        v = Math.min(stepped.v, vm);
        x = stepped.x;
      } else if (nextT > t1) {
        const stepped = rk4ConstPowerStep(v, x, SOLVER_DT, pRatedW, resistanceN, massKg);
        v = Math.min(stepped.v, vm);
        x = stepped.x;
      }
      t = nextT;
    }
  } else {
    // Constant power startup from smooth initial velocity v_init
    let t = 0;
    let v = Math.min(CONST_POWER_V_INIT, vm * 0.4);
    let x = 0;
    let reachedCruiseAt: number | null = null;
    maxForceN = Math.min(pRatedW / Math.max(v, 0.5), MAX_TRACTION_CAP_N);

    while (t <= MAX_SIM_DURATION_S) {
      const F = Math.min(pRatedW / Math.max(v, 0.5), MAX_TRACTION_CAP_N);
      const P = Math.min(F * v, pRatedW);
      const a = Math.max(0, (F - resistanceN) / massKg);
      const isCruising = v >= vm * CRUISE_THRESHOLD_RATIO;
      if (isCruising && reachedCruiseAt === null) {
        reachedCruiseAt = t;
      }

      samples.push({
        t,
        v: Math.min(v, vm),
        x,
        F: Math.max(F, resistanceN),
        P,
        a,
        stage: isCruising ? 'cruising' : 'const-power-accel',
      });

      if (reachedCruiseAt !== null && t - reachedCruiseAt >= CRUISE_TAIL_S) {
        break;
      }

      const stepped = rk4ConstPowerStep(v, x, SOLVER_DT, pRatedW, resistanceN, massKg);
      v = Math.min(stepped.v, vm);
      x = stepped.x;
      t += SOLVER_DT;
    }
  }

  const duration = samples.length > 0 ? samples[samples.length - 1].t : 1;

  return {
    samples,
    dt: SOLVER_DT,
    duration,
    vm,
    v1,
    t1,
    x1,
    f1,
    maxForceN,
  };
}

/**
 * Evaluates exact physical state at arbitrary time t in [0, solution.duration].
 */
export function sampleLocomotiveAt(
  config: LocomotiveConfig,
  solution: LocomotiveSolution,
  rawTime: number,
  playing: boolean
): LocomotiveTelemetry {
  const t = Math.max(0, Math.min(solution.duration, rawTime));
  const { samples, dt, duration, vm, v1, t1, x1, f1 } = solution;
  const pRatedW = config.ratedPowerKw * 1000;

  // Exact analytical evaluation inside Stage 1 of constant-acceleration startup
  if (config.mode === 'const-accel' && t <= t1) {
    const v = config.targetAccel * t;
    const x = 0.5 * config.targetAccel * t * t;
    const F = f1;
    const P = Math.min(F * v, pRatedW);
    const stage: LocomotiveStage = 'uniform-accel';
    return {
      t,
      duration,
      v,
      x,
      F,
      f: config.resistanceN,
      P,
      pKw: P / 1000,
      a: config.targetAccel,
      vm,
      v1,
      t1,
      x1,
      stage,
      stageLabel: getStageLabel(stage),
      playing,
    };
  }

  const idxFloat = t / dt;
  const i0 = Math.min(Math.floor(idxFloat), Math.max(0, samples.length - 1));
  const i1 = Math.min(i0 + 1, Math.max(0, samples.length - 1));
  const s0 = samples[i0];
  const s1 = samples[i1];
  const alpha = i1 > i0 ? Math.max(0, Math.min(1, (t - s0.t) / Math.max(1e-6, s1.t - s0.t))) : 0;

  const v = s0.v + (s1.v - s0.v) * alpha;
  const x = s0.x + (s1.x - s0.x) * alpha;
  const F = s0.F + (s1.F - s0.F) * alpha;
  const P = s0.P + (s1.P - s0.P) * alpha;
  const a = s0.a + (s1.a - s0.a) * alpha;
  const stage: LocomotiveStage = v >= vm * CRUISE_THRESHOLD_RATIO ? 'cruising' : 'const-power-accel';

  return {
    t,
    duration,
    v,
    x,
    F,
    f: config.resistanceN,
    P,
    pKw: P / 1000,
    a,
    vm,
    v1,
    t1,
    x1,
    stage,
    stageLabel: getStageLabel(stage),
    playing,
  };
}
