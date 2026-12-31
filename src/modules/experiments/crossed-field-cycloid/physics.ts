import {
  CycloidAnalysis,
  CycloidCaseId,
  CycloidConfig,
  CycloidSample,
  CycloidTelemetry,
} from './types';

/**
 * Exact analytical solution for a positive charge (q, m) in crossed uniform fields:
 *   E = (0, -E, 0)  (vertically downward)
 *   B = (0, 0, -B)  (into the page, so q v_match x B = +q v_match B y_hat cancels qE)
 * Starting from (0, 0) at t = 0 with v(0) = (v0, 0).
 *
 * Velocity-matching decomposition:
 *   v_match = E / B  (along +x)
 *   v_circ  = v0 - v_match
 *   omega   = (q / m) * B
 *   r       = |v0 - v_match| / omega
 *
 * Exact trajectory:
 *   x(t) = v_match * t + ((v0 - v_match) / omega) * sin(omega * t)
 *   y(t) = -((v_match - v0) / omega) * (1 - cos(omega * t))
 */
export function analyzeCycloid(config: CycloidConfig): CycloidAnalysis {
  const { v0, electricFieldE: E, magneticFieldB: B, qOverM } = config;
  const vMatch = E / B;
  const vCircSigned = v0 - vMatch;
  const vCircMag = Math.abs(vCircSigned);
  const omega = qOverM * B;
  const period = (2 * Math.PI) / omega;
  const radius = vCircMag / omega;

  // Show up to 2 full periods, capped so the trajectory stays cleanly inside the chamber span
  const maxSpanX = 11.4;
  const durationBySpan = vMatch > 1e-4 ? maxSpanX / vMatch : 2 * period;
  const duration = Math.max(period, Math.min(2 * period, durationBySpan));

  const extremumTime = period / 2;
  const extremumX = vMatch * extremumTime;
  const extremumY = (2 * vCircSigned) / omega;
  const extremumSpeed = Math.abs(2 * vMatch - v0);
  const maxExcursionY = 2 * radius;

  const caseKind: 'sub' | 'balanced' | 'super' =
    Math.abs(vCircSigned) < 0.03
      ? 'balanced'
      : vCircSigned < 0
        ? 'sub'
        : 'super';

  return {
    vMatch,
    vCircSigned,
    vCircMag,
    omega,
    period,
    radius,
    duration,
    extremumTime,
    extremumX,
    extremumY,
    extremumSpeed,
    maxExcursionY,
    caseKind,
  };
}

export function sampleCycloidAt(
  config: CycloidConfig,
  tRaw: number,
  analysis?: CycloidAnalysis
): CycloidSample {
  const a = analysis ?? analyzeCycloid(config);
  const t = Math.max(0, Math.min(a.duration, tRaw));
  const phase = a.omega * t;
  const cosP = Math.cos(phase);
  const sinP = Math.sin(phase);

  const x = a.vMatch * t + (a.vCircSigned / a.omega) * sinP;
  const y = (a.vCircSigned / a.omega) * (1 - cosP);

  const vCircX = a.vCircSigned * cosP;
  const vCircY = a.vCircSigned * sinP;
  const vx = a.vMatch + vCircX;
  const vy = vCircY;
  const speed = Math.hypot(vx, vy);

  const centerX = a.vMatch * t;
  const centerY = a.vCircSigned / a.omega;

  return {
    t,
    x,
    y,
    vx,
    vy,
    speed,
    vMatch: a.vMatch,
    vCircX,
    vCircY,
    vCircMag: a.vCircMag,
    centerX,
    centerY,
  };
}

export function buildCycloidPath(
  config: CycloidConfig,
  steps = 220
): CycloidSample[] {
  const a = analyzeCycloid(config);
  const pts: CycloidSample[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * a.duration;
    pts.push(sampleCycloidAt(config, t, a));
  }
  return pts;
}

export function buildCycloidTelemetry(
  config: CycloidConfig,
  time: number,
  playing: boolean,
  speedScale: number
): CycloidTelemetry {
  const a = analyzeCycloid(config);
  const s = sampleCycloidAt(config, time, a);
  return {
    time: s.t,
    duration: a.duration,
    playing,
    speedScale,
    v0: config.v0,
    electricFieldE: config.electricFieldE,
    magneticFieldB: config.magneticFieldB,
    vMatch: a.vMatch,
    vCircMag: a.vCircMag,
    radius: a.radius,
    period: a.period,
    currentSpeed: s.speed,
    currentX: s.x,
    currentY: s.y,
    extremumY: a.extremumY,
    extremumSpeed: a.extremumSpeed,
    caseKind: a.caseKind,
  };
}

export function getPresetConfigForCase(
  caseId: CycloidCaseId,
  current: CycloidConfig
): CycloidConfig {
  const vMatch = current.electricFieldE / current.magneticFieldB;
  if (caseId === 'zero') {
    return { ...current, v0: 0 };
  }
  if (caseId === 'balanced') {
    return { ...current, v0: Math.round(vMatch * 20) / 20 };
  }
  const overspeed = Math.min(2.8, Math.round((vMatch + 1.0) * 20) / 20);
  return { ...current, v0: overspeed };
}

export function detectActiveCase(config: CycloidConfig): CycloidCaseId | null {
  const vMatch = config.electricFieldE / config.magneticFieldB;
  if (config.v0 <= 0.03) return 'zero';
  if (Math.abs(config.v0 - vMatch) <= 0.04) return 'balanced';
  if (config.v0 > vMatch + 0.15) return 'overspeed';
  return null;
}
