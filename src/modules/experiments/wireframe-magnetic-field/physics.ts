import {
  WireframeConfig,
  WireframePhase,
  WireframeShape,
  WireframeSnapshot,
} from './types';

export const GRAVITY_G = 10.0;
export const UNIFORM_START_MARGIN = 0.55;
export const UNIFORM_END_MARGIN = 0.55;
export const FREEFALL_END_MARGIN = 0.65;

export interface WireframeSample {
  t: number;
  s: number;
  v: number;
  a: number;
  fluxWb: number;
  currentA: number;
  ampereN: number;
  heatJ: number;
  chargeAbsC: number;
}

export interface WireframeTrajectory {
  duration: number;
  sStart: number;
  sEnd: number;
  fluxMaxWb: number;
  iMaxAbs: number;
  vMax: number;
  chargePassC: number;
  terminalV: number;
  samples: WireframeSample[];
}

export function getLoopArea(shape: WireframeShape, L: number): number {
  return shape === 'rectangle' ? L * L : 0.5 * L * L;
}

/**
 * Width of the wireframe at distance u in [0, L] behind its leading edge.
 * - rectangle: constant width L
 * - triangle (apex leading, base L at trailing edge): w(u) = u
 */
export function getCrossWidth(shape: WireframeShape, L: number, u: number): number {
  if (u <= 0 || u >= L) return 0;
  return shape === 'rectangle' ? L : u;
}

/**
 * Exact integral of w(u) from 0 to x (clamped to [0, L]).
 */
function integrateWidth(shape: WireframeShape, L: number, x: number): number {
  const c = Math.max(0, Math.min(L, x));
  return shape === 'rectangle' ? L * c : 0.5 * c * c;
}

/**
 * Area of wireframe currently inside the bounded magnetic field [0, d].
 */
export function getAreaInField(
  shape: WireframeShape,
  L: number,
  d: number,
  s: number
): number {
  const u1 = Math.max(0, s - d);
  const u2 = Math.min(L, s);
  if (u2 <= u1) return 0;
  return integrateWidth(shape, L, u2) - integrateWidth(shape, L, u1);
}

/**
 * Signed effective cutting length dA/ds (m).
 * Positive while entering (+s increases flux), negative while exiting (+s decreases flux).
 */
export function getSignedEffectiveLength(
  shape: WireframeShape,
  L: number,
  d: number,
  s: number
): number {
  const eps = 1e-6;
  const enterW = s > eps && s < L - eps ? getCrossWidth(shape, L, s) : 0;
  const exitU = s - d;
  const exitW = exitU > eps && exitU < L - eps ? getCrossWidth(shape, L, exitU) : 0;
  return enterW - exitW;
}

export function getPhase(s: number, L: number, d: number): WireframePhase {
  if (s <= 0) return 'before';
  if (s < L) return 'entering';
  if (s <= d) return 'inside';
  if (s < d + L) return 'exiting';
  return 'after';
}

function getEffectiveFieldWidth(config: WireframeConfig): number {
  return Math.max(config.fieldWidth, config.sideLength + 0.35);
}

/**
 * Exact cumulative integral of w(u)^2 du from 0 to x (used for analytical uniform heat).
 */
function integrateWidthSq(shape: WireframeShape, L: number, x: number): number {
  const c = Math.max(0, Math.min(L, x));
  return shape === 'rectangle' ? L * L * c : (c * c * c) / 3;
}

function buildUniformTrajectory(config: WireframeConfig): WireframeTrajectory {
  const { shape, magneticB: B, sideLength: L, resistance: R, speedV0: v0 } = config;
  const d = getEffectiveFieldWidth(config);
  const sStart = -UNIFORM_START_MARGIN;
  const sEnd = d + L + UNIFORM_END_MARGIN;
  const safeV0 = Math.max(0.1, v0);
  const duration = Number(((sEnd - sStart) / safeV0).toFixed(4));

  const areaMax = getLoopArea(shape, L);
  const fluxMaxWb = B * areaMax;
  const chargePassC = fluxMaxWb / Math.max(1e-4, R);
  const terminalV = (config.mass * GRAVITY_G * R) / Math.max(1e-6, B * B * L * L);

  // Build sorted time samples including exact boundary transition instants (both sides of discontinuities)
  const epsT = 0.0004;
  const keyTimes: number[] = [];
  const stepCount = 120;
  for (let i = 0; i <= stepCount; i++) {
    keyTimes.push((i / stepCount) * duration);
  }
  const boundaries = [0, L, d, d + L];
  for (const sb of boundaries) {
    const tb = (sb - sStart) / safeV0;
    if (tb > epsT && tb < duration - epsT) {
      keyTimes.push(tb - epsT, tb + epsT);
    }
  }
  keyTimes.sort((a, b) => a - b);

  const samples: WireframeSample[] = [];
  let iMaxAbs = 0.5;

  for (const t of keyTimes) {
    if (samples.length > 0 && Math.abs(t - samples[samples.length - 1].t) < 1e-6) {
      continue;
    }
    const s = sStart + safeV0 * t;
    const area = getAreaInField(shape, L, d, s);
    const fluxWb = B * area;
    const lSigned = getSignedEffectiveLength(shape, L, d, s);
    const emf = B * lSigned * safeV0;
    const currentA = emf / Math.max(1e-4, R);
    const ampereN = -B * lSigned * currentA;

    const enterIntSq = integrateWidthSq(shape, L, s);
    const exitIntSq = integrateWidthSq(shape, L, s - d);
    const heatJ = ((B * B * safeV0) / Math.max(1e-4, R)) * (enterIntSq + exitIntSq);

    const enterArea = integrateWidth(shape, L, s);
    const exitArea = integrateWidth(shape, L, s - d);
    const chargeAbsC = (B / Math.max(1e-4, R)) * (enterArea + exitArea);

    iMaxAbs = Math.max(iMaxAbs, Math.abs(currentA));
    samples.push({
      t,
      s,
      v: safeV0,
      a: 0,
      fluxWb,
      currentA,
      ampereN,
      heatJ,
      chargeAbsC,
    });
  }

  return {
    duration,
    sStart,
    sEnd,
    fluxMaxWb,
    iMaxAbs: Math.max(0.5, iMaxAbs * 1.15),
    vMax: Math.max(1.0, safeV0 * 1.25),
    chargePassC,
    terminalV,
    samples,
  };
}

function buildFreefallTrajectory(config: WireframeConfig): WireframeTrajectory {
  const { shape, magneticB: B, sideLength: L, resistance: R, mass: m, dropHeight: h } = config;
  const d = getEffectiveFieldWidth(config);
  const sStart = -Math.max(0.1, h);
  const sEnd = d + L + FREEFALL_END_MARGIN;
  const safeR = Math.max(1e-4, R);
  const safeM = Math.max(0.02, m);

  const areaMax = getLoopArea(shape, L);
  const fluxMaxWb = B * areaMax;
  const chargePassC = fluxMaxWb / safeR;
  const terminalV = (safeM * GRAVITY_G * safeR) / Math.max(1e-6, B * B * L * L);

  const dt = 0.002;
  const maxTime = 4.2;

  const accelAt = (sVal: number, vVal: number): number => {
    const lSigned = getSignedEffectiveLength(shape, L, d, sVal);
    const fAmp = -(B * B * lSigned * lSigned * vVal) / safeR;
    return GRAVITY_G + fAmp / safeM;
  };

  let t = 0;
  let s = sStart;
  let v = 0;
  let heatJ = 0;
  let chargeAbsC = 0;

  const rawSamples: WireframeSample[] = [];
  let iMaxAbs = 0.5;
  let vMax = 1.0;

  const pushSample = (tVal: number, sVal: number, vVal: number, qHeat: number, qAbs: number) => {
    const area = getAreaInField(shape, L, d, sVal);
    const fluxWb = B * area;
    const lSigned = getSignedEffectiveLength(shape, L, d, sVal);
    const currentA = (B * lSigned * vVal) / safeR;
    const ampereN = -B * lSigned * currentA;
    const aVal = GRAVITY_G + ampereN / safeM;

    iMaxAbs = Math.max(iMaxAbs, Math.abs(currentA));
    vMax = Math.max(vMax, Math.abs(vVal));

    rawSamples.push({
      t: tVal,
      s: sVal,
      v: vVal,
      a: aVal,
      fluxWb,
      currentA,
      ampereN,
      heatJ: qHeat,
      chargeAbsC: qAbs,
    });
  };

  pushSample(0, s, v, 0, 0);

  let stepIdx = 0;
  while (t < maxTime && s < sEnd) {
    const k1s = v;
    const k1v = accelAt(s, v);

    const k2s = v + 0.5 * dt * k1v;
    const k2v = accelAt(s + 0.5 * dt * k1s, k2s);

    const k3s = v + 0.5 * dt * k2v;
    const k3v = accelAt(s + 0.5 * dt * k2s, k3s);

    const k4s = v + dt * k3v;
    const k4v = accelAt(s + dt * k3s, k4s);

    const sNext = s + (dt / 6) * (k1s + 2 * k2s + 2 * k3s + k4s);
    const vNext = Math.max(0, v + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v));

    const sMid = 0.5 * (s + sNext);
    const vMid = 0.5 * (v + vNext);
    const lMid = getSignedEffectiveLength(shape, L, d, sMid);
    const iMid = (B * lMid * vMid) / safeR;
    heatJ += iMid * iMid * safeR * dt;
    chargeAbsC += Math.abs(iMid) * dt;

    t += dt;
    s = sNext;
    v = vNext;
    stepIdx += 1;

    // Record every 3 steps (6 ms) or near boundary crossings for crisp curves
    const nearBoundary =
      Math.abs(s) < 0.04 ||
      Math.abs(s - L) < 0.04 ||
      Math.abs(s - d) < 0.04 ||
      Math.abs(s - (d + L)) < 0.04;
    if (stepIdx % 3 === 0 || nearBoundary || s >= sEnd) {
      pushSample(t, s, v, heatJ, chargeAbsC);
    }
  }

  return {
    duration: Number(t.toFixed(4)),
    sStart,
    sEnd: s,
    fluxMaxWb,
    iMaxAbs: Math.max(0.5, iMaxAbs * 1.15),
    vMax: Math.max(1.5, vMax * 1.15),
    chargePassC,
    terminalV,
    samples: rawSamples,
  };
}

export function buildWireframeTrajectory(config: WireframeConfig): WireframeTrajectory {
  return config.motionMode === 'uniform'
    ? buildUniformTrajectory(config)
    : buildFreefallTrajectory(config);
}

export function evaluateWireframeAtTime(
  config: WireframeConfig,
  rawT: number,
  trajectory?: WireframeTrajectory
): WireframeSnapshot {
  const traj = trajectory ?? buildWireframeTrajectory(config);
  const t = Math.max(0, Math.min(rawT, traj.duration));
  const d = getEffectiveFieldWidth(config);
  const { shape, magneticB: B, sideLength: L, resistance: R, motionMode, mass: m } = config;
  const safeR = Math.max(1e-4, R);

  const samples = traj.samples;
  if (samples.length === 0) {
    return {
      t: 0,
      duration: traj.duration,
      phase: 'before',
      s: traj.sStart,
      v: 0,
      a: 0,
      fluxWb: 0,
      fluxMaxWb: traj.fluxMaxWb,
      effectiveLen: 0,
      signedEffectiveLen: 0,
      emf: 0,
      currentA: 0,
      ampereN: 0,
      gravityN: motionMode === 'freefall' ? m * GRAVITY_G : 0,
      heatJ: 0,
      chargeAbsC: 0,
      chargePassC: traj.chargePassC,
      terminalV: traj.terminalV,
      manualDrag: false,
    };
  }

  // Binary search bracket in samples
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= t) lo = mid;
    else hi = mid;
  }

  const aS = samples[lo];
  const bS = samples[hi];
  const span = bS.t - aS.t;
  const frac = span > 1e-6 ? Math.max(0, Math.min(1, (t - aS.t) / span)) : 0;

  const s = aS.s + (bS.s - aS.s) * frac;
  const v = aS.v + (bS.v - aS.v) * frac;
  const heatJ = aS.heatJ + (bS.heatJ - aS.heatJ) * frac;
  const chargeAbsC = aS.chargeAbsC + (bS.chargeAbsC - aS.chargeAbsC) * frac;

  const fluxWb = B * getAreaInField(shape, L, d, s);
  const signedEffectiveLen = getSignedEffectiveLength(shape, L, d, s);
  const effectiveLen = Math.abs(signedEffectiveLen);
  const emf = B * signedEffectiveLen * v;
  const currentA = emf / safeR;
  const ampereN = -B * signedEffectiveLen * currentA;
  const gravityN = motionMode === 'freefall' ? m * GRAVITY_G : 0;
  const a = motionMode === 'freefall' ? GRAVITY_G + ampereN / Math.max(0.02, m) : 0;

  return {
    t,
    duration: traj.duration,
    phase: getPhase(s, L, d),
    s,
    v,
    a,
    fluxWb,
    fluxMaxWb: traj.fluxMaxWb,
    effectiveLen,
    signedEffectiveLen,
    emf,
    currentA,
    ampereN,
    gravityN,
    heatJ,
    chargeAbsC,
    chargePassC: traj.chargePassC,
    terminalV: traj.terminalV,
    manualDrag: false,
  };
}

/**
 * Evaluates live electromagnetic state during direct manual 3D dragging of the wireframe.
 * Automatically honors Lenz's law for both forward (+v) and backward (-v) dragging.
 */
export function evaluateManualDragState(
  config: WireframeConfig,
  s: number,
  vDrag: number,
  mappedT: number,
  trajectory: WireframeTrajectory
): WireframeSnapshot {
  const d = getEffectiveFieldWidth(config);
  const { shape, magneticB: B, sideLength: L, resistance: R, motionMode, mass: m } = config;
  const safeR = Math.max(1e-4, R);

  const fluxWb = B * getAreaInField(shape, L, d, s);
  const signedEffectiveLen = getSignedEffectiveLength(shape, L, d, s);
  const effectiveLen = Math.abs(signedEffectiveLen);
  const emf = B * signedEffectiveLen * vDrag;
  const currentA = emf / safeR;
  const ampereN = -B * signedEffectiveLen * currentA;

  return {
    t: Math.max(0, Math.min(mappedT, trajectory.duration)),
    duration: trajectory.duration,
    phase: getPhase(s, L, d),
    s,
    v: vDrag,
    a: 0,
    fluxWb,
    fluxMaxWb: trajectory.fluxMaxWb,
    effectiveLen,
    signedEffectiveLen,
    emf,
    currentA,
    ampereN,
    gravityN: motionMode === 'freefall' ? m * GRAVITY_G : 0,
    heatJ: 0,
    chargeAbsC: fluxWb / safeR,
    chargePassC: trajectory.chargePassC,
    terminalV: trajectory.terminalV,
    manualDrag: true,
  };
}
