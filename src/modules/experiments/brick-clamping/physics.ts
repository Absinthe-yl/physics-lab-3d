import {
  BrickClampingConfig,
  BrickClampingTelemetry,
  BrickForceBreakdown,
  ClampingSlipRegime,
  SeamFrictionInfo,
} from './types';

const SUBSCRIPT_DIGITS = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];

function toSub(n: number): string {
  return String(n)
    .split('')
    .map((ch) => SUBSCRIPT_DIGITS[Number(ch)] ?? ch)
    .join('');
}

export function formatSeamLabel(index: number, brickCount: number): string {
  if (index === 0) return 'f₀₁';
  if (index === brickCount) return `f${toSub(brickCount)}板`;
  return `f${toSub(index)}${toSub(index + 1)}`;
}

/**
 * Rigorous high-school mechanics solver for N identical bricks clamped horizontally
 * between two symmetric wooden boards.
 */
export function solveBrickClamping(
  config: BrickClampingConfig
): BrickClampingTelemetry {
  const N = config.brickCount;
  const F = Math.max(0, config.clampForceN);
  const m = Math.max(0.05, config.massKg);
  const g = config.gravity;
  const mu1 = Math.max(0.05, config.muBoard);
  const mu2 = Math.max(0.05, config.muBrick);

  const unitWeightN = m * g;
  const totalWeightN = N * unitWeightN;

  const fWholeMinN = totalWeightN / (2 * mu1);
  const fInnerMinN = ((N - 2) * unitWeightN) / (2 * mu2);
  const fMinN = Math.max(fWholeMinN, fInnerMinN);

  const governingLimit: 'inner' | 'whole' | 'equal' =
    Math.abs(fInnerMinN - fWholeMinN) < 1e-4
      ? 'equal'
      : fInnerMinN > fWholeMinN
        ? 'inner'
        : 'whole';

  const eps = 1e-5;
  let regime: ClampingSlipRegime;
  let outerAccelDown = 0;
  let innerAccelDown = 0;

  if (F + eps >= fMinN) {
    regime = 'held';
  } else if (F + eps >= fWholeMinN && F + eps < fInnerMinN) {
    regime = 'inner-slip';
    outerAccelDown = 0;
    innerAccelDown = Math.max(0, g - (2 * mu2 * F) / ((N - 2) * m));
  } else {
    regime = 'all-slip';
    const aWhole = Math.max(0, g - (2 * mu1 * F) / (N * m));
    outerAccelDown = aWhole;
    innerAccelDown = aWhole;
  }

  const seams: SeamFrictionInfo[] = [];
  const halfN = N / 2;

  for (let j = 0; j <= N; j++) {
    const isBoardContact = j === 0 || j === N;
    const equilibriumMgRatio = Math.abs(halfN - j);
    const equilibriumN = equilibriumMgRatio * unitWeightN;
    const maxStaticN = (isBoardContact ? mu1 : mu2) * F;

    const isCenter =
      N % 2 === 0
        ? j === N / 2
        : j === Math.floor(N / 2) || j === Math.ceil(N / 2);

    let actualN = equilibriumN;
    let isSlipping = false;

    if (regime === 'held') {
      actualN = equilibriumN;
      isSlipping = false;
    } else if (regime === 'inner-slip') {
      if (isBoardContact) {
        // Outer brick is stationary: upward board friction balances mg + downward kinetic friction μ₂F
        actualN = unitWeightN + mu2 * F;
        isSlipping = false;
      } else {
        // Inner (N-2) bricks accelerate together: seam j carries |N/2 - j| * (2μ₂F / (N-2))
        actualN = equilibriumMgRatio * ((2 * mu2 * F) / (N - 2));
        isSlipping = j === 1 || j === N - 1;
      }
    } else {
      // Whole stack slides together with acceleration aWhole
      actualN = equilibriumMgRatio * ((2 * mu1 * F) / N);
      isSlipping = isBoardContact;
    }

    seams.push({
      index: j,
      label: formatSeamLabel(j, N),
      equilibriumN,
      equilibriumMgRatio,
      actualN,
      maxStaticN,
      isCenter,
      isBoardContact,
      isSlipping,
    });
  }

  const selectedForces =
    config.selectedBrick !== null &&
    config.selectedBrick >= 1 &&
    config.selectedBrick <= N
      ? computeBrickForceBreakdown(config.selectedBrick, config, seams, regime, outerAccelDown, innerAccelDown)
      : null;

  return {
    unitWeightN,
    totalWeightN,
    fWholeMinN,
    fInnerMinN,
    fMinN,
    governingLimit,
    regime,
    outerAccelDown,
    innerAccelDown,
    seams,
    selectedForces,
  };
}

function computeBrickForceBreakdown(
  brickIndex: number,
  config: BrickClampingConfig,
  seams: SeamFrictionInfo[],
  regime: ClampingSlipRegime,
  outerAccelDown: number,
  innerAccelDown: number
): BrickForceBreakdown {
  const N = config.brickCount;
  const halfN = N / 2;
  const leftSeam = seams[brickIndex - 1];
  const rightSeam = seams[brickIndex];

  // Sign convention: + means UPWARD on this brick, - means DOWNWARD on this brick.
  // For seam j = k - 1 (left of brick k): if j < N/2, left neighbor pulls brick k UP (+); if j > N/2, DOWN (-).
  const leftSign =
    Math.abs(halfN - (brickIndex - 1)) < 1e-6
      ? 0
      : halfN > brickIndex - 1
        ? 1
        : -1;
  // For seam j = k (right of brick k): if j < N/2, right neighbor pulls brick k DOWN (-); if j > N/2, UP (+).
  const rightSign =
    Math.abs(halfN - brickIndex) < 1e-6
      ? 0
      : halfN > brickIndex
        ? -1
        : 1;

  const isOuter = brickIndex === 1 || brickIndex === N;
  const accelDown = isOuter ? outerAccelDown : innerAccelDown;
  const isSliding =
    regime === 'all-slip' || (regime === 'inner-slip' && !isOuter);

  return {
    brickIndex,
    weightN: config.massKg * config.gravity,
    leftFrictionN: leftSign * leftSeam.actualN,
    rightFrictionN: rightSign * rightSeam.actualN,
    normalForceN: config.clampForceN,
    accelDown,
    isSliding,
  };
}
