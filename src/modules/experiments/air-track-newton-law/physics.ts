import { AirTrackFrameState, AirTrackParams, AirTrackRunMetrics } from './types';

export const TRACK_LENGTH_M = 1.2;
export const START_X_M = 0.1;
export const END_X_M = 1.1;
export const G_ACCEL = 9.8;

export function solveAirTrackMetrics(params: AirTrackParams): AirTrackRunMetrics {
  const { mode, gliderMassKg: M, hookMassKg: m, tiltDeg, stripWidthCm, gate1M, gate2M } = params;
  const sinTheta = Math.sin((tiltDeg * Math.PI) / 180);
  const dM = stripWidthCm / 100;

  if (mode === 'leveling') {
    const v0 = 0.55;
    const aTrue = G_ACCEL * sinTheta;
    const dx1 = Math.max(0.01, gate1M - START_X_M);
    const dx2 = Math.max(0.02, gate2M - START_X_M);
    const v1Sq = Math.max(0.01, v0 * v0 + 2 * aTrue * dx1);
    const v2Sq = Math.max(0.01, v0 * v0 + 2 * aTrue * dx2);
    const v1 = Math.sqrt(v1Sq);
    const v2 = Math.sqrt(v2Sq);
    const vEnd = Math.sqrt(Math.max(0.01, v0 * v0 + 2 * aTrue * (END_X_M - START_X_M)));
    const durationS =
      Math.abs(aTrue) < 1e-4
        ? (END_X_M - START_X_M) / v0
        : Math.max(0.4, (vEnd - v0) / aTrue);

    return {
      aTrue,
      aIdeal: 0,
      tensionN: 0,
      hookWeightN: 0,
      tensionErrorPct: 0,
      v1,
      v2,
      dt1Ms: (dM / v1) * 1000,
      dt2Ms: (dM / v2) * 1000,
      durationS: Math.min(3.5, Math.abs(durationS)),
    };
  }

  const hookWeightN = m * G_ACCEL;
  const aTrue = Math.max(0.05, (m * G_ACCEL + M * G_ACCEL * sinTheta) / (M + m));
  const aIdeal = hookWeightN / M;
  const tensionN = Math.max(0, m * (G_ACCEL - aTrue));
  const tensionErrorPct = hookWeightN > 0 ? ((hookWeightN - tensionN) / hookWeightN) * 100 : 0;

  const dx1 = Math.max(0.02, gate1M - START_X_M);
  const dx2 = Math.max(0.04, gate2M - START_X_M);
  const v1 = Math.sqrt(2 * aTrue * dx1);
  const v2 = Math.sqrt(2 * aTrue * dx2);
  const durationS = Math.sqrt((2 * (END_X_M - START_X_M)) / aTrue);

  return {
    aTrue,
    aIdeal,
    tensionN,
    hookWeightN,
    tensionErrorPct,
    v1,
    v2,
    dt1Ms: (dM / v1) * 1000,
    dt2Ms: (dM / v2) * 1000,
    durationS,
  };
}

export function evaluateAirTrackFrame(
  params: AirTrackParams,
  metrics: AirTrackRunMetrics,
  tInput: number
): AirTrackFrameState {
  const t = Math.max(0, Math.min(metrics.durationS, tInput));
  const v0 = params.mode === 'leveling' ? 0.55 : 0;
  const xRaw = START_X_M + v0 * t + 0.5 * metrics.aTrue * t * t;
  const xM = Math.max(START_X_M, Math.min(END_X_M, xRaw));
  const vMs = Math.max(0, v0 + metrics.aTrue * t);

  const halfD = params.stripWidthCm / 200;
  const gate1Hit = Math.abs(xM - params.gate1M) <= halfD + 0.012;
  const gate2Hit = Math.abs(xM - params.gate2M) <= halfD + 0.012;

  return {
    t,
    xM,
    vMs,
    gate1Hit,
    gate2Hit,
    gate1Passed: xM >= params.gate1M,
    gate2Passed: xM >= params.gate2M,
    finished: t >= metrics.durationS - 1e-4,
  };
}
