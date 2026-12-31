import {
  BlockForceState,
  FrictionCurveSample,
  FrictionDirectionTag,
  GRAVITY_G,
  OMEGA_MAX,
  TurntableBowlConfig,
  TurntableBowlTelemetry,
} from './types';

/**
 * Computes exact critical angular speed ω₀ where outer block 乙 has zero friction:
 * N乙 sin α = m ω₀² r乙, N乙 cos α = m g  =>  ω₀ = √(g tan α / r乙)
 */
export function computeZeroFrictionOmegaYi(
  config: Pick<TurntableBowlConfig, 'bowlRadiusM' | 'eccentricRatio' | 'thetaDeg'>
): number {
  const R = config.bowlRadiusM;
  const d = config.eccentricRatio * R;
  const alpha = ((config.thetaDeg * 0.5) * Math.PI) / 180;
  const rYi = d + R * Math.sin(alpha);
  return Math.sqrt((GRAVITY_G * Math.tan(alpha)) / Math.max(rYi, 1e-6));
}

/**
 * Exact orthogonal 2x2 equilibrium solver for both inner block 甲 and outer block 乙
 * sitting on the radial vertical cross-section of the eccentric hemispherical bowl.
 */
export function solveTurntableBowl(
  config: TurntableBowlConfig
): TurntableBowlTelemetry {
  const R = config.bowlRadiusM;
  const d = config.eccentricRatio * R;
  const alphaDeg = config.thetaDeg * 0.5;
  const alpha = (alphaDeg * Math.PI) / 180;
  const sinA = Math.sin(alpha);
  const cosA = Math.cos(alpha);
  const tanA = Math.tan(alpha);
  const m = config.massKg;
  const mg = m * GRAVITY_G;
  const w = Math.max(0, config.omega);
  const w2 = w * w;
  const mu = config.mu;

  // Radii of rotation around vertical axis OO'
  const rJia = Math.max(0.05, d - R * sinA);
  const rYi = d + R * sinA;

  const omegaZeroYi = Math.sqrt((GRAVITY_G * tanA) / rYi);
  const atCriticalZeroYi = Math.abs(w - omegaZeroYi) < 0.045;

  // --- Inner block 甲 ---
  // Normal force N甲 points toward O₁ (+sin α away from OO', +cos α upward)
  // Friction f甲 points up-inward along bowl wall (-cos α toward OO', +sin α upward)
  const nJia = mg * cosA - m * w2 * rJia * sinA;
  const fJia = mg * sinA + m * w2 * rJia * cosA;
  const liftedJia = nJia <= 1e-4;
  const maxStaticJia = liftedJia ? 0 : mu * nJia;
  const slipJia = liftedJia || Math.abs(fJia) > maxStaticJia + 1e-4;

  const blockJia: BlockForceState = {
    radiusM: rJia,
    normalN: Math.max(0, nJia),
    frictionSignedN: fJia,
    frictionMagN: Math.abs(fJia),
    frictionOverMg: fJia / mg,
    maxStaticFrictionN: maxStaticJia,
    centripetalN: m * w2 * rJia,
    directionLabel: '沿壁向上内',
    slipping: slipJia,
    liftedOff: liftedJia,
  };

  // --- Outer block 乙 ---
  // Normal force N乙 points toward O₁ (-sin α toward OO', +cos α upward)
  // Positive f乙 points down-inward along bowl wall (-cos α toward OO', -sin α downward)
  // Negative f乙 points up-outward along bowl wall (+cos α away from OO', +sin α upward)
  const nYi = mg * cosA + m * w2 * rYi * sinA;
  const fYi = m * w2 * rYi * cosA - mg * sinA;
  const maxStaticYi = mu * nYi;
  const slipYi = Math.abs(fYi) > maxStaticYi + 1e-4;

  let dirYi: FrictionDirectionTag = '为零';
  if (Math.abs(fYi) < 0.03 * mg) {
    dirYi = '为零';
  } else if (fYi > 0) {
    dirYi = '沿壁向下内';
  } else {
    dirYi = '沿壁向上外';
  }

  const blockYi: BlockForceState = {
    radiusM: rYi,
    normalN: nYi,
    frictionSignedN: fYi,
    frictionMagN: Math.abs(fYi),
    frictionOverMg: fYi / mg,
    maxStaticFrictionN: maxStaticYi,
    centripetalN: m * w2 * rYi,
    directionLabel: dirYi,
    slipping: slipYi,
    liftedOff: false,
  };

  // Critical angular speeds
  let omegaSlipJia: number | null = null;
  if (mu > tanA) {
    omegaSlipJia = Math.sqrt(
      (GRAVITY_G * (mu * cosA - sinA)) / (rJia * (cosA + mu * sinA))
    );
  }

  let omegaSlipYiHigh: number | null = null;
  const denomYi = cosA - mu * sinA;
  if (denomYi > 1e-4) {
    omegaSlipYiHigh = Math.sqrt(
      (GRAVITY_G * (sinA + mu * cosA)) / (rYi * denomYi)
    );
  }

  const omegaLiftJia = Math.sqrt(GRAVITY_G / (rJia * tanA));

  return {
    omega: w,
    omegaZeroYi,
    eccentricDistanceM: d,
    alphaDeg,
    atCriticalZeroYi,
    blockJia,
    blockYi,
    omegaSlipJia,
    omegaSlipYiHigh,
    omegaLiftJia,
  };
}

/**
 * Generates analytical f/mg vs ω curve samples for both 甲 and 乙.
 */
export function buildFrictionCurve(
  config: TurntableBowlConfig,
  sampleCount = 66
): FrictionCurveSample[] {
  const R = config.bowlRadiusM;
  const d = config.eccentricRatio * R;
  const alpha = ((config.thetaDeg * 0.5) * Math.PI) / 180;
  const sinA = Math.sin(alpha);
  const cosA = Math.cos(alpha);
  const rJia = Math.max(0.05, d - R * sinA);
  const rYi = d + R * sinA;

  const samples: FrictionCurveSample[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const w = (OMEGA_MAX * i) / sampleCount;
    const w2 = w * w;
    const fJiaOverMg = sinA + (w2 * rJia * cosA) / GRAVITY_G;
    const fYiOverMg = (w2 * rYi * cosA) / GRAVITY_G - sinA;
    samples.push({ omega: w, fJiaOverMg, fYiOverMg });
  }
  return samples;
}
