import {
  BoatRecoilConfig,
  BoatRecoilTelemetry,
  DisplacementSample,
  WalkProfile,
} from './types';

export const SIM_DURATION = 4.0; // seconds for full walk/climb

/**
 * Evaluates normalized relative progress u(t) in [0, 1] and its derivative du/dt.
 * - 'uniform': constant relative speed from start to end
 * - 'variable': smooth start-stop-pause-start-stop profile, demonstrating that
 *   CM stays motionless and final displacements are independent of speed history.
 */
export function evaluateWalkProfile(
  tRaw: number,
  duration: number,
  profile: WalkProfile
): { u: number; duDt: number; phaseLabel: string } {
  const t = Math.max(0, Math.min(duration, tRaw));
  const tau = duration > 0 ? t / duration : 0;

  if (profile === 'uniform') {
    if (tau <= 1e-4) {
      return { u: 0, duDt: 0, phaseLabel: '初态静止' };
    }
    if (tau >= 1 - 1e-4) {
      return { u: 1, duDt: 0, phaseLabel: '到达终点' };
    }
    return {
      u: tau,
      duDt: 1 / duration,
      phaseLabel: '匀速相对运动',
    };
  }

  // Variable speed with a distinct mid-journey stop (tau in [0.42, 0.62])
  const t1 = 0.42;
  const t2 = 0.62;
  const uMid = 0.55;

  if (tau <= 1e-4) {
    return { u: 0, duDt: 0, phaseLabel: '初态静止' };
  }
  if (tau < t1) {
    const p = tau / t1;
    // Smooth cosine ease: u = uMid * 0.5 * (1 - cos(pi * p))
    const u = uMid * 0.5 * (1 - Math.cos(Math.PI * p));
    const duDtau = uMid * 0.5 * Math.PI * Math.sin(Math.PI * p) / t1;
    return {
      u,
      duDt: duDtau / duration,
      phaseLabel: p < 0.5 ? '加速启动' : '减速停步',
    };
  }
  if (tau <= t2) {
    return {
      u: uMid,
      duDt: 0,
      phaseLabel: '中途停顿 共止',
    };
  }
  if (tau < 1 - 1e-4) {
    const p = (tau - t2) / (1 - t2);
    const rem = 1 - uMid;
    const u = uMid + rem * 0.5 * (1 - Math.cos(Math.PI * p));
    const duDtau = rem * 0.5 * Math.PI * Math.sin(Math.PI * p) / (1 - t2);
    return {
      u,
      duDt: duDtau / duration,
      phaseLabel: p < 0.5 ? '再次加速' : '减速到位',
    };
  }
  return { u: 1, duDt: 0, phaseLabel: '到达终点' };
}

/**
 * Inverse mapping from normalized progress u in [0, 1] back to timeline t,
 * used when the user drags the person directly in 3D space.
 */
export function progressToTime(
  uRaw: number,
  duration: number,
  profile: WalkProfile
): number {
  const u = Math.max(0, Math.min(1, uRaw));
  if (profile === 'uniform') {
    return u * duration;
  }
  const t1 = 0.42;
  const t2 = 0.62;
  const uMid = 0.55;
  if (u <= uMid) {
    const ratio = Math.max(0, Math.min(1, u / uMid));
    const p = Math.acos(1 - 2 * ratio) / Math.PI;
    return p * t1 * duration;
  }
  const ratio = Math.max(0, Math.min(1, (u - uMid) / (1 - uMid)));
  const p = Math.acos(1 - 2 * ratio) / Math.PI;
  return (t2 + p * (1 - t2)) * duration;
}

export interface BoatRecoilSimulation {
  config: BoatRecoilConfig;
  duration: number;
  curveSamples: DisplacementSample[];
}

export function buildSimulation(config: BoatRecoilConfig): BoatRecoilSimulation {
  const duration = SIM_DURATION;
  const m = config.personMassKg;
  const M = config.carrierMassKg;
  const L = config.relativeLengthM;
  const totalM = m + M;

  const steps = 100;
  const curveSamples: DisplacementSample[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * duration;
    const { u, duDt } = evaluateWalkProfile(t, duration, config.walkProfile);
    const s = u * L;
    const vRel = duDt * L;
    curveSamples.push({
      t,
      s,
      xPerson: (M / totalM) * s,
      xCarrier: -(m / totalM) * s,
      vPerson: (M / totalM) * vRel,
      vCarrier: -(m / totalM) * vRel,
    });
  }

  return { config, duration, curveSamples };
}

/**
 * Exact analytical state at arbitrary normalized progress u in [0, 1]
 * with optional instantaneous relative velocity vRel (m/s).
 * System center of mass is strictly fixed at coordinate 0.
 */
export function computeRecoilState(
  sim: BoatRecoilSimulation,
  time: number,
  override?: { u: number; vRel: number; phaseLabel?: string }
): BoatRecoilTelemetry {
  const { config, duration, curveSamples } = sim;
  const m = config.personMassKg;
  const M = config.carrierMassKg;
  const L = config.relativeLengthM;
  const totalM = m + M;

  const profileEval = evaluateWalkProfile(time, duration, config.walkProfile);
  const u = override ? Math.max(0, Math.min(1, override.u)) : profileEval.u;
  const vRel = override ? override.vRel : profileEval.duDt * L;
  const phaseLabel = override?.phaseLabel ?? profileEval.phaseLabel;

  const sRel = u * L;

  // Coordinates relative to fixed system CM = 0:
  // Boat mode: person starts at stern (r = -L/2), walks to bow (r = +L/2).
  // Balloon mode: person starts at bottom of ladder (r = -L - d0), climbs to basket (r = -d0).
  // Using symmetric separation offset for clean framing:
  const d0 = config.mode === 'balloon' ? 0.55 : -L / 2;
  // Relative vector: r = coordPerson - coordCarrier
  // Boat: r(s) = s - L/2  (from -L/2 to +L/2)
  // Balloon: r(s) = -(L + d0) + s  (person is below balloon, climbs upward as s increases)
  const rStart = config.mode === 'balloon' ? -(L + d0) : -L / 2;
  const rNow = rStart + sRel;

  // Solving m * coordPerson + M * coordCarrier = 0 and coordPerson - coordCarrier = r:
  const personStartCoord = (M / totalM) * rStart;
  const carrierStartCoord = -(m / totalM) * rStart;
  const personCoord = (M / totalM) * rNow;
  const carrierCoord = -(m / totalM) * rNow;

  const xPersonDisp = (M / totalM) * sRel;
  const xCarrierDisp = (m / totalM) * sRel;
  const xPersonMax = (M / totalM) * L;
  const xCarrierMax = (m / totalM) * L;

  const vPerson = (M / totalM) * vRel;
  const vCarrier = -(m / totalM) * vRel;
  const pPerson = m * vPerson;
  const pCarrier = M * vCarrier;

  return {
    mode: config.mode,
    time: Math.max(0, Math.min(duration, time)),
    duration,
    progress: u,
    sRel,
    xPersonDisp,
    xCarrierDisp,
    xPersonMax,
    xCarrierMax,
    personCoord,
    carrierCoord,
    personStartCoord,
    carrierStartCoord,
    vPerson,
    vCarrier,
    pPerson,
    pCarrier,
    pTotal: pPerson + pCarrier,
    mxPerson: m * xPersonDisp,
    MxCarrier: M * xCarrierDisp,
    ratioMtoM: M / m,
    phaseLabel,
    curveSamples,
  };
}
