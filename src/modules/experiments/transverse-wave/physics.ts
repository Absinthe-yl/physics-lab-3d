import {
  TransverseWaveConfig,
  TransverseWaveTelemetry,
  WAVE_DURATION_S,
} from './types';

export interface WaveSample {
  xM: number;
  yM: number;
  vyMs: number;
  ayMs2: number;
  slope: number;
  phaseRad: number;
}

/**
 * Analytical 1D harmonic transverse wave evaluator:
 * y(x, t) = A sin(2π (t / T - dir * x / λ))
 */
export function evaluateWaveAt(
  xM: number,
  tS: number,
  config: TransverseWaveConfig
): WaveSample {
  const A = config.amplitudeCm / 100;
  const omega = (2 * Math.PI) / config.periodS;
  const k = (2 * Math.PI) / config.wavelengthM;
  const phaseRad = omega * tS - config.direction * k * xM;

  const sinP = Math.sin(phaseRad);
  const cosP = Math.cos(phaseRad);

  const yM = A * sinP;
  const vyMs = A * omega * cosP;
  const ayMs2 = -A * omega * omega * sinP;
  const slope = -config.direction * k * A * cosP;

  return {
    xM,
    yM,
    vyMs,
    ayMs2,
    slope,
    phaseRad,
  };
}

export function computeWaveTelemetry(
  tS: number,
  playing: boolean,
  speed: number,
  config: TransverseWaveConfig
): TransverseWaveTelemetry {
  const sample = evaluateWaveAt(config.probeXM, tS, config);
  const waveSpeedMs = config.wavelengthM / config.periodS;
  const frequencyHz = 1 / config.periodS;

  const vyEps = 0.04;
  const motionTrend =
    Math.abs(sample.vyMs) < vyEps
      ? '极值瞬停'
      : sample.vyMs > 0
        ? '向上振动'
        : '向下振动';

  const slopeEps = 0.03;
  let slopeState = '波峰';
  if (Math.abs(sample.slope) < slopeEps) {
    slopeState = sample.yM >= 0 ? '波峰' : '波谷';
  } else {
    // Along the direction of wave propagation, check whether the waveform goes uphill or downhill
    const alongPropSlope = sample.slope * config.direction;
    slopeState = alongPropSlope > 0 ? '上坡' : '下坡';
  }

  return {
    timeS: tS,
    durationS: WAVE_DURATION_S,
    playing,
    speed,
    waveSpeedMs,
    frequencyHz,
    probeXM: config.probeXM,
    probeYCm: sample.yM * 100,
    probeVyMs: sample.vyMs,
    probeAyMs2: sample.ayMs2,
    motionTrend,
    slopeState,
    phaseRad: sample.phaseRad,
  };
}
