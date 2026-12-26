import {
  CurrentCurveSample,
  FlashOutcome,
  SelfInductionConfig,
  SelfInductionPhase,
  SelfInductionTelemetry,
} from './types';

export const SIM_DURATION_S = 4.0;
export const SWITCH_CLOSE_T = 0.2;
export const SWITCH_OPEN_T = 2.0;

export function classifyFlashOutcome(
  coilResistanceOhm: number,
  bulbResistanceOhm: number
): FlashOutcome {
  if (coilResistanceOhm < bulbResistanceOhm - 0.05) return 'flash';
  if (Math.abs(coilResistanceOhm - bulbResistanceOhm) <= 0.05) return 'smooth';
  return 'drop';
}

/**
 * Exact analytical solution for both high-school self-induction experiments:
 * 1. Cutoff mode (parallel bulb & iron-core inductor):
 *    - t < 0.2 s: switch open, i_L = 0, i_灯 = 0
 *    - 0.2 s <= t < 2.0 s: switch closed, i_灯 = E / R_灯, i_L(t) = (E / R_L)(1 - e^(-R_L (t - 0.2) / L))
 *    - t >= 2.0 s: switch opens, loop resistance R_tot = R_L + R_灯,
 *      i_L(t) = i_L(2.0) e^(-R_tot (t - 2.0) / L), i_灯(t) = -i_L(t) (reversed!)
 * 2. Turn-on mode (two parallel branches: Bulb A + L vs Bulb B + R, with R = R_L):
 *    - t < 0.2 s: switch open, i_A = i_B = 0
 *    - t >= 0.2 s: switch closed, I_0 = E / (R_灯 + R_L),
 *      i_B(t) = I_0 (instant), i_A(t) = I_0 (1 - e^(-(R_灯 + R_L)(t - 0.2) / L))
 */
export function solveSelfInduction(
  config: SelfInductionConfig,
  rawTimeS: number
): SelfInductionTelemetry {
  const timeS = Math.max(0, Math.min(SIM_DURATION_S, rawTimeS));
  const E = config.emfV;
  const L = Math.max(0.1, config.inductanceH);
  const RL = Math.max(0.5, config.coilResistanceOhm);
  const Rbulb = Math.max(0.5, config.bulbResistanceOhm);
  const flashOutcome = classifyFlashOutcome(RL, Rbulb);

  if (config.mode === 'cutoff') {
    const iSteadyCoilA = E / RL;
    const iSteadyBulbA = E / Rbulb;
    const steadyBulbPowerW = iSteadyBulbA * iSteadyBulbA * Rbulb;

    let switchClosed = false;
    let phase: SelfInductionPhase = 'open-before';
    let phaseLabel = '电键断开';
    let iInductorA = 0;
    let iBulbA = 0;
    let selfEmfV = 0;

    if (timeS < SWITCH_CLOSE_T) {
      switchClosed = false;
      phase = 'open-before';
      phaseLabel = '电键断开';
    } else if (timeS < SWITCH_OPEN_T) {
      switchClosed = true;
      const dt = timeS - SWITCH_CLOSE_T;
      const expTerm = Math.exp((-RL * dt) / L);
      iInductorA = iSteadyCoilA * (1 - expTerm);
      iBulbA = iSteadyBulbA;
      // E_L = -L di_L/dt (opposes increase)
      selfEmfV = -E * expTerm;

      if (iInductorA >= iSteadyCoilA * 0.96) {
        phase = 'steady';
        phaseLabel = '闭合稳定';
      } else {
        phase = 'charging';
        phaseLabel = '闭合储能';
      }
    } else {
      switchClosed = false;
      phase = 'cutoff-decay';
      const dtClose = SWITCH_OPEN_T - SWITCH_CLOSE_T;
      const iLAtOpen = iSteadyCoilA * (1 - Math.exp((-RL * dtClose) / L));
      const dtOpen = timeS - SWITCH_OPEN_T;
      const Rtot = RL + Rbulb;
      const expDecay = Math.exp((-Rtot * dtOpen) / L);

      iInductorA = iLAtOpen * expDecay;
      // Current reverses direction through the bulb!
      iBulbA = -iInductorA;
      // E_L = -L di_L/dt = +R_tot * i_L (maintains current in original coil direction)
      selfEmfV = Rtot * iInductorA;

      if (iInductorA < 0.015) {
        phaseLabel = '断开熄灭';
      } else if (flashOutcome === 'flash' && Math.abs(iBulbA) > iSteadyBulbA) {
        phaseLabel = '断电闪亮 电流反向';
      } else {
        phaseLabel = '断电衰减 电流反向';
      }
    }

    const bulbPowerW = iBulbA * iBulbA * Rbulb;
    const brightnessRatio = steadyBulbPowerW > 1e-6 ? bulbPowerW / steadyBulbPowerW : 0;

    return {
      timeS,
      durationS: SIM_DURATION_S,
      switchClosed,
      phase,
      phaseLabel,
      iInductorA,
      iBulbA,
      iBulbBA: 0,
      iSteadyCoilA,
      iSteadyBulbA,
      bulbPowerW,
      bulbBPowerW: 0,
      steadyBulbPowerW,
      brightnessRatio,
      bulbBBrightnessRatio: 0,
      selfEmfV,
      flashOutcome,
    };
  }

  // Mode 2: Turn-on comparison (Branch A: Bulb A + L, Branch B: Bulb B + R where R = R_L)
  const Rbranch = Rbulb + RL;
  const iSteady = E / Rbranch;
  const steadyBulbPowerW = iSteady * iSteady * Rbulb;

  let switchClosed = false;
  let phase: SelfInductionPhase = 'open-before';
  let phaseLabel = '电键断开';
  let iInductorA = 0;
  let iBulbA = 0;
  let iBulbBA = 0;
  let selfEmfV = 0;

  if (timeS >= SWITCH_CLOSE_T) {
    switchClosed = true;
    const dt = timeS - SWITCH_CLOSE_T;
    const expTerm = Math.exp((-Rbranch * dt) / L);
    iInductorA = iSteady * (1 - expTerm);
    iBulbA = iInductorA;
    iBulbBA = iSteady;
    selfEmfV = -E * expTerm;

    if (iInductorA >= iSteady * 0.96) {
      phase = 'steady';
      phaseLabel = '两灯同亮 趋于稳定';
    } else {
      phase = 'charging';
      phaseLabel = 'B 瞬亮 A 缓亮';
    }
  }

  const bulbPowerW = iBulbA * iBulbA * Rbulb;
  const bulbBPowerW = iBulbBA * iBulbBA * Rbulb;
  const brightnessRatio = steadyBulbPowerW > 1e-6 ? bulbPowerW / steadyBulbPowerW : 0;
  const bulbBBrightnessRatio =
    steadyBulbPowerW > 1e-6 ? bulbBPowerW / steadyBulbPowerW : 0;

  return {
    timeS,
    durationS: SIM_DURATION_S,
    switchClosed,
    phase,
    phaseLabel,
    iInductorA,
    iBulbA,
    iBulbBA,
    iSteadyCoilA: iSteady,
    iSteadyBulbA: iSteady,
    bulbPowerW,
    bulbBPowerW,
    steadyBulbPowerW,
    brightnessRatio,
    bulbBBrightnessRatio,
    selfEmfV,
    flashOutcome,
  };
}

/**
 * Samples high-resolution i-t curves with exact discontinuity points around
 * switch close (0.2 s) and switch open (2.0 s) so SVG polylines have crisp vertical jumps.
 */
export function sampleCurrentCurves(
  config: SelfInductionConfig,
  steps = 160
): CurrentCurveSample[] {
  const times = new Set<number>();
  for (let i = 0; i <= steps; i++) {
    times.add((i / steps) * SIM_DURATION_S);
  }
  times.add(SWITCH_CLOSE_T - 0.001);
  times.add(SWITCH_CLOSE_T + 0.001);
  if (config.mode === 'cutoff') {
    times.add(SWITCH_OPEN_T - 0.001);
    times.add(SWITCH_OPEN_T + 0.001);
  }

  const sorted = Array.from(times)
    .filter((t) => t >= 0 && t <= SIM_DURATION_S)
    .sort((a, b) => a - b);

  return sorted.map((t) => {
    const s = solveSelfInduction(config, t);
    return {
      t,
      iL: s.iInductorA,
      iBulb: s.iBulbA,
      iBulbB: s.iBulbBA,
    };
  });
}
