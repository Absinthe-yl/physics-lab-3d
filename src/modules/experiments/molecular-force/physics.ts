import {
  ForceRegime,
  MolecularTelemetry,
  R_EQ,
  R_MAX,
  R_MIN,
} from './types';

/**
 * Effective dimensionless mass for visual oscillation in the normalized LJ potential.
 * Near r = r0, d²Ep/dr² = 72 ε/r0². With m_eff = 4.6, small-amplitude period T0 ≈ 1.59 s.
 */
export const EFFECTIVE_MASS = 4.6;

export function clampSeparation(r: number): number {
  return Math.max(R_MIN, Math.min(R_MAX, r));
}

/**
 * Normalized Lennard-Jones 12-6 potential energy (in units of ε):
 * Ep(r) = (r0 / r)^12 - 2 (r0 / r)^6
 * Minimum Ep = -1.0 strictly at r = r0, approaches 0 as r -> ∞.
 */
export function computeEp(rRatio: number): number {
  const inv = 1 / Math.max(0.5, rRatio);
  const inv6 = Math.pow(inv, 6);
  return inv6 * inv6 - 2 * inv6;
}

/**
 * Repulsive force magnitude (outward +x, in units of ε / r0):
 * F斥(r) = 12 (r0 / r)^13
 */
export function computeFRepulsive(rRatio: number): number {
  const inv = 1 / Math.max(0.5, rRatio);
  return 12 * Math.pow(inv, 13);
}

/**
 * Attractive force magnitude (inward -x, in units of ε / r0):
 * F引(r) = 12 (r0 / r)^7
 */
export function computeFAttractive(rRatio: number): number {
  const inv = 1 / Math.max(0.5, rRatio);
  return 12 * Math.pow(inv, 7);
}

/**
 * Net molecular force F合(r) = F斥(r) - F引(r) = -dEp/dr (in units of ε / r0).
 * Positive (>0) means outward repulsion (+x); negative (<0) means inward attraction (-x).
 */
export function computeFNet(rRatio: number): number {
  return computeFRepulsive(rRatio) - computeFAttractive(rRatio);
}

export function classifyRegime(rRatio: number): ForceRegime {
  if (Math.abs(rRatio - R_EQ) < 0.012) return 'equilibrium';
  return rRatio < R_EQ ? 'repulsive' : 'attractive';
}

export function evaluateMolecularState(
  rRatio: number,
  velocity = 0,
  isOscillating = false
): MolecularTelemetry {
  const r = clampSeparation(rRatio);
  const fRepulsive = computeFRepulsive(r);
  const fAttractive = computeFAttractive(r);
  const fNet = fRepulsive - fAttractive;
  const ep = computeEp(r);
  const ek = isOscillating ? 0.5 * EFFECTIVE_MASS * velocity * velocity : 0;
  return {
    rRatio: r,
    velocity: isOscillating ? velocity : 0,
    fRepulsive,
    fAttractive,
    fNet,
    ep,
    ek,
    eTotal: ep + ek,
    regime: classifyRegime(r),
    isOscillating,
  };
}

/**
 * Symplectic Velocity Verlet step for molecule B oscillating in the Lennard-Jones well.
 * Preserves mechanical energy cleanly with zero numerical drift; reflects elastically
 * against the apparatus end-stop if released from an unbound (Ep > 0) compressed state.
 */
export function stepVerletOscillation(
  r: number,
  v: number,
  dt: number,
  substeps = 16
): { r: number; v: number } {
  const h = dt / substeps;
  let currR = r;
  let currV = v;

  for (let i = 0; i < substeps; i++) {
    const a0 = computeFNet(currR) / EFFECTIVE_MASS;
    currR += currV * h + 0.5 * a0 * h * h;

    if (currR < R_MIN) {
      currR = R_MIN;
      if (currV < 0) currV = -currV * 0.98;
    } else if (currR > R_MAX) {
      currR = R_MAX;
      if (currV > 0) currV = -currV * 0.98;
    }

    const a1 = computeFNet(currR) / EFFECTIVE_MASS;
    currV += 0.5 * (a0 + a1) * h;
  }

  return { r: currR, v: currV };
}
