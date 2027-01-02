import {
  DOPPLER_TRACK_HALF_X,
  InterferenceStateKind,
  POOL_HALF_X,
  POOL_HALF_Z,
  SIMULATION_DURATION_S,
  WaveInterferenceConfig,
  WaveInterferenceTelemetry,
} from './types';

export interface InterferencePointResult {
  r1: number;
  r2: number;
  pathDiff: number;
  halfWaveMultiple: number;
  amplitudeRatio: number;
  y1: number;
  y2: number;
  yTotal: number;
  stateKind: InterferenceStateKind;
  stateLabel: string;
}

/**
 * Evaluate exact 2D coherent wave superposition at (x, z) and time tS.
 * y = A [sin(ωt - k r1) + sin(ωt - k r2 + Δφ)]
 */
export function evaluateInterferenceAt(
  x: number,
  z: number,
  tS: number,
  config: WaveInterferenceConfig
): InterferencePointResult {
  const halfD = config.sourceSeparationM / 2;
  const r1 = Math.hypot(x + halfD, z);
  const r2 = Math.hypot(x - halfD, z);
  const pathDiff = Math.abs(r1 - r2);

  const lambda = config.wavelengthM;
  const freq = config.waveSpeedMs / lambda;
  const omega = 2 * Math.PI * freq;
  const k = (2 * Math.PI) / lambda;

  const y1 = Math.sin(omega * tS - k * r1);
  const y2 = Math.sin(omega * tS - k * r2 + config.phaseDiffRad);
  const yTotal = y1 + y2;

  // Total phase difference between the two waves at (x, z)
  const totalPhaseDiff = k * (r1 - r2) + config.phaseDiffRad;
  // Resultant amplitude ratio A_res / A = 2 * |cos(Δφ_total / 2)|
  const amplitudeRatio = 2 * Math.abs(Math.cos(totalPhaseDiff / 2));

  const halfWaveMultiple = pathDiff / (lambda / 2);

  let stateKind: InterferenceStateKind = 'intermediate';
  let stateLabel = '一般叠加';
  // Textbook criterion: constructive when the total phase difference is an
  // even multiple of π, destructive when it is an odd multiple of π. Other
  // points are ordinary superposition (the exact amplitude ratio is shown
  // separately in the data card).
  const phaseMultipleOfPi = Math.abs(totalPhaseDiff) / Math.PI;
  const nearestMultiple = Math.round(phaseMultipleOfPi);
  if (Math.abs(phaseMultipleOfPi - nearestMultiple) <= 0.02) {
    if (nearestMultiple % 2 === 0) {
      stateKind = 'constructive';
      stateLabel = '振动加强';
    } else {
      stateKind = 'destructive';
      stateLabel = '振动减弱';
    }
  }

  return {
    r1,
    r2,
    pathDiff,
    halfWaveMultiple,
    amplitudeRatio,
    y1,
    y2,
    yTotal,
    stateKind,
    stateLabel,
  };
}

/**
 * Compute wave height for the 3D water mesh with gentle radial damping
 * so waves look vivid near sources and smooth toward pool boundaries.
 */
export function evaluateWaterSurfaceY(
  x: number,
  z: number,
  tS: number,
  halfD: number,
  k: number,
  omega: number,
  phaseDiffRad: number,
  ampScale: number
): number {
  const dx1 = x + halfD;
  const dx2 = x - halfD;
  const r1 = Math.sqrt(dx1 * dx1 + z * z);
  const r2 = Math.sqrt(dx2 * dx2 + z * z);
  const atten1 = 1 / Math.sqrt(1 + 0.14 * r1);
  const atten2 = 1 / Math.sqrt(1 + 0.14 * r2);
  const w1 = Math.sin(omega * tS - k * r1) * atten1;
  const w2 = Math.sin(omega * tS - k * r2 + phaseDiffRad) * atten2;
  return (w1 + w2) * ampScale;
}

export interface HyperbolaBranch {
  kind: 'constructive' | 'destructive';
  orderLabel: string;
  points: Array<{ x: number; z: number }>;
}

/**
 * Generate analytical hyperbola branches |r1 - r2| = c inside the rectangular pool.
 * Focuses are at (-d/2, 0) and (+d/2, 0).
 */
export function computeHyperbolaBranches(
  config: WaveInterferenceConfig
): HyperbolaBranch[] {
  const d = config.sourceSeparationM;
  const cFocus = d / 2;
  const lambda = config.wavelengthM;
  const halfLambda = lambda / 2;
  const isAntiPhase = config.phaseDiffRad > 1.5;

  const branches: HyperbolaBranch[] = [];
  const maxN = Math.floor(d / halfLambda);

  for (let n = 0; n <= maxN; n++) {
    const pathDiffTarget = n * halfLambda;
    if (pathDiffTarget >= d - 0.04) continue;

    // Even n: Δr = kλ -> constructive for in-phase, destructive for anti-phase
    // Odd n: Δr = (k+0.5)λ -> destructive for in-phase, constructive for anti-phase
    const isEven = n % 2 === 0;
    const kind: 'constructive' | 'destructive' =
      (isEven && !isAntiPhase) || (!isEven && isAntiPhase)
        ? 'constructive'
        : 'destructive';

    if (n === 0) {
      // Central perpendicular bisector x = 0
      const pts: Array<{ x: number; z: number }> = [];
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const z = -POOL_HALF_Z + (i / steps) * (POOL_HALF_Z * 2);
        pts.push({ x: 0, z });
      }
      branches.push({ kind, orderLabel: '0', points: pts });
      continue;
    }

    const a = pathDiffTarget / 2;
    const bSq = cFocus * cFocus - a * a;
    if (bSq <= 1e-4) continue;
    const b = Math.sqrt(bSq);

    const maxAbsZ = POOL_HALF_Z;
    const tMax = Math.asinh(maxAbsZ / b);
    const steps = 52;

    for (const sign of [-1, 1]) {
      const pts: Array<{ x: number; z: number }> = [];
      for (let i = 0; i <= steps; i++) {
        const u = -tMax + (i / steps) * (2 * tMax);
        const x = sign * a * Math.cosh(u);
        const z = b * Math.sinh(u);
        if (Math.abs(x) <= POOL_HALF_X && Math.abs(z) <= POOL_HALF_Z) {
          pts.push({ x, z });
        }
      }
      if (pts.length >= 2) {
        branches.push({ kind, orderLabel: `${n}`, points: pts });
      }
    }
  }

  return branches;
}

/**
 * Compute Doppler source x position at time tS (moves from left to right along track).
 * When dopplerRatio === 0, stays stationary at x = 0.
 */
export function evaluateDopplerSourceX(
  tS: number,
  config: WaveInterferenceConfig
): number {
  const vs = config.dopplerRatio * config.dopplerWaveSpeedMs;
  if (vs < 1e-4) return 0;

  const span = (DOPPLER_TRACK_HALF_X - 0.5) * 2; // 7.2 m travel span
  const travelPeriod = span / vs;
  const localT = ((tS % travelPeriod) + travelPeriod) % travelPeriod;
  return -(DOPPLER_TRACK_HALF_X - 0.5) + vs * localT;
}

export interface DopplerWavefront {
  centerX: number;
  radius: number;
  ageS: number;
  opacity: number;
}

/**
 * Compute active circular wavefronts emitted by the moving source at time tS.
 */
export function evaluateDopplerWavefronts(
  tS: number,
  config: WaveInterferenceConfig
): DopplerWavefront[] {
  const v = config.dopplerWaveSpeedMs;
  const vs = config.dopplerRatio * v;
  const period = 1 / config.dopplerFreqHz;
  const maxRadius = 7.8;
  const maxAge = maxRadius / v;

  const span = (DOPPLER_TRACK_HALF_X - 0.5) * 2;
  const travelPeriod = vs > 1e-4 ? span / vs : Infinity;
  // Current pass elapsed time so wavefronts reset cleanly on wrap
  const passElapsed = vs > 1e-4 ? ((tS % travelPeriod) + travelPeriod) % travelPeriod : tS;

  const fronts: DopplerWavefront[] = [];
  const latestIdx = Math.floor(passElapsed / period);
  const maxCount = Math.ceil(maxAge / period) + 1;

  for (let i = 0; i <= maxCount; i++) {
    const emitIdx = latestIdx - i;
    if (emitIdx < 0) break;
    const emitT = emitIdx * period;
    const ageS = passElapsed - emitT;
    if (ageS < 0 || ageS > maxAge) continue;

    const radius = v * ageS;
    const centerX =
      vs > 1e-4 ? -(DOPPLER_TRACK_HALF_X - 0.5) + vs * emitT : 0;
    const opacity = Math.max(0, 1 - radius / maxRadius);
    fronts.push({ centerX, radius, ageS, opacity });
  }

  return fronts;
}

export function computeWaveInterferenceTelemetry(
  tS: number,
  playing: boolean,
  speed: number,
  config: WaveInterferenceConfig
): WaveInterferenceTelemetry {
  const inter = evaluateInterferenceAt(config.probeX, config.probeZ, tS, config);
  const freq = config.waveSpeedMs / config.wavelengthM;

  const v = config.dopplerWaveSpeedMs;
  const vs = config.dopplerRatio * v;
  const f0 = config.dopplerFreqHz;
  const isSonicBarrier = config.dopplerRatio >= 0.995;

  const sourceXM = evaluateDopplerSourceX(tS, config);
  const lambda0M = v / f0;
  const lambdaAM = Math.max(0, (v - vs) / f0);
  const lambdaBM = (v + vs) / f0;

  const fAHz = isSonicBarrier ? null : (v / (v - vs)) * f0;
  const fBHz = (v / (v + vs)) * f0;

  const observerARelative =
    config.observerAX >= sourceXM ? 'approaching' : 'receding';
  const observerBRelative =
    config.observerBX >= sourceXM ? 'approaching' : 'receding';

  return {
    mode: config.mode,
    timeS: tS,
    durationS: SIMULATION_DURATION_S,
    playing,
    speed,
    r1M: inter.r1,
    r2M: inter.r2,
    pathDiffM: inter.pathDiff,
    halfWaveMultiple: inter.halfWaveMultiple,
    amplitudeRatio: inter.amplitudeRatio,
    probeYM: inter.yTotal,
    stateKind: inter.stateKind,
    stateLabel: inter.stateLabel,
    frequencyHz: freq,
    sourceXM,
    sourceSpeedMs: vs,
    waveSpeedMs: v,
    f0Hz: f0,
    fAHz,
    fBHz,
    lambda0M,
    lambdaAM,
    lambdaBM,
    isSonicBarrier,
    observerAX: config.observerAX,
    observerBX: config.observerBX,
    observerARelative,
    observerBRelative,
  };
}
