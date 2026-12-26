import {
  GRAVITY_G,
  OverweightConfig,
  OverweightScenarioId,
  OverweightState,
  SPRING_BOB_MASS_KG,
  WeightStateLabel,
} from './types';

export function getScenarioDuration(scenario: OverweightScenarioId): number {
  if (scenario === 'free-fall') return 2.0;
  return 6.0;
}

export function classifyWeightState(ay: number, Fn: number): WeightStateLabel {
  if (Fn <= 0.05 || ay <= -GRAVITY_G + 0.02) return '完全失重';
  if (ay > 0.05) return '超重';
  if (ay < -0.05) return '失重';
  return '平衡';
}

/**
 * Exact analytical kinematics and apparent weight calculation at any time t.
 * Supports smooth scrubbing, slow-motion playback, and manual steady acceleration.
 */
export function evaluateOverweightState(
  config: OverweightConfig,
  rawTime: number,
  override?: {
    ay?: number;
    vy?: number;
    normalizedY?: number;
    phaseLabel?: string;
  }
): OverweightState {
  const duration = getScenarioDuration(config.scenario);
  const t = Math.max(0, Math.min(duration, rawTime));
  const m = config.massKg;
  const aMag = config.aMag;

  let y = 0;
  let vy = 0;
  let ay = 0;
  let normalizedY = 0.5;
  let phaseLabel = '静止平衡';
  let cableSnapped = false;

  if (config.scenario === 'elevator-up') {
    const totalTravel = 8 * aMag;
    if (t < 2.0) {
      ay = aMag;
      vy = aMag * t;
      y = 0.5 * aMag * t * t;
      phaseLabel = '加速上升';
    } else if (t < 4.0) {
      const dt = t - 2.0;
      ay = 0;
      vy = 2 * aMag;
      y = 2 * aMag + vy * dt;
      phaseLabel = '匀速上升';
    } else {
      const dt = t - 4.0;
      ay = -aMag;
      vy = Math.max(0, 2 * aMag - aMag * dt);
      y = 6 * aMag + 2 * aMag * dt - 0.5 * aMag * dt * dt;
      phaseLabel = t >= duration - 0.001 ? '到达顶层' : '减速上升';
    }
    normalizedY = totalTravel > 1e-6 ? Math.max(0, Math.min(1, y / totalTravel)) : 0;
  } else if (config.scenario === 'elevator-down') {
    const totalTravel = 8 * aMag;
    if (t < 2.0) {
      ay = -aMag;
      vy = -aMag * t;
      y = totalTravel - 0.5 * aMag * t * t;
      phaseLabel = '加速下降';
    } else if (t < 4.0) {
      const dt = t - 2.0;
      ay = 0;
      vy = -2 * aMag;
      y = totalTravel - 2 * aMag - 2 * aMag * dt;
      phaseLabel = '匀速下降';
    } else {
      const dt = t - 4.0;
      ay = aMag;
      vy = Math.min(0, -2 * aMag + aMag * dt);
      y = Math.max(0, totalTravel - (6 * aMag + 2 * aMag * dt - 0.5 * aMag * dt * dt));
      phaseLabel = t >= duration - 0.001 ? '到达底层' : '减速下降';
    }
    normalizedY = totalTravel > 1e-6 ? Math.max(0, Math.min(1, y / totalTravel)) : 0;
  } else if (config.scenario === 'free-fall') {
    const totalTravel = 0.5 * GRAVITY_G * duration * duration;
    ay = -GRAVITY_G;
    vy = -GRAVITY_G * t;
    y = Math.max(0, totalTravel - 0.5 * GRAVITY_G * t * t);
    normalizedY = totalTravel > 1e-6 ? Math.max(0, Math.min(1, y / totalTravel)) : 0;
    cableSnapped = true;
    phaseLabel = t >= duration - 0.001 ? '缓冲触底' : '断绳自由下落';
  } else {
    // Manual steady acceleration mode
    ay = config.manualA;
    vy = ay * Math.min(t, 2.0);
    // Keep cabin centered unless moved; gentle cyclic visual drift if playing
    const drift = ay === 0 ? 0 : Math.sin((t / duration) * Math.PI * 2) * Math.sign(ay) * 0.22;
    normalizedY = Math.max(0.08, Math.min(0.92, 0.5 + drift));
    y = normalizedY * 20.0;
    if (ay <= -GRAVITY_G + 0.02) {
      phaseLabel = '完全失重状态';
    } else if (ay > 0.05) {
      phaseLabel = '加速度向上';
    } else if (ay < -0.05) {
      phaseLabel = '加速度向下';
    } else {
      phaseLabel = '匀速或静止';
    }
  }

  if (override) {
    if (override.ay !== undefined) ay = override.ay;
    if (override.vy !== undefined) vy = override.vy;
    if (override.normalizedY !== undefined) {
      normalizedY = Math.max(0, Math.min(1, override.normalizedY));
      y = normalizedY * 20.0;
    }
    if (override.phaseLabel !== undefined) phaseLabel = override.phaseLabel;
  }

  const mg = m * GRAVITY_G;
  const Fn = Math.max(0, m * (GRAVITY_G + ay));
  const apparentMassKg = Fn / GRAVITY_G;
  const springTensionN = Math.max(0, SPRING_BOB_MASS_KG * (GRAVITY_G + ay));
  const stateLabel = classifyWeightState(ay, Fn);

  return {
    time: t,
    duration,
    y,
    normalizedY,
    vy,
    ay,
    mg,
    Fn,
    apparentMassKg,
    springTensionN,
    stateLabel,
    phaseLabel,
    cableSnapped,
  };
}
