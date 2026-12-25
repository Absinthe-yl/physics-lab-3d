import {
  BinaryStarConfig,
  BinaryStarTelemetry,
  G_ASTRO,
  MAX_MASS,
  MAX_MASS_RATIO,
  MAX_SEPARATION_L,
  MIN_MASS,
  MIN_MASS_RATIO,
  MIN_SEPARATION_L,
} from './types';

export function clampMass(m: number): number {
  return Math.max(MIN_MASS, Math.min(MAX_MASS, Math.round(m * 100) / 100));
}

export function clampSeparation(L: number): number {
  return Math.max(MIN_SEPARATION_L, Math.min(MAX_SEPARATION_L, Math.round(L * 100) / 100));
}

/**
 * Computes (m1, m2) for a target mass ratio k = m1 / m2 while preserving total mass
 * so adjusting the ratio smoothly shifts the center of mass O without jarring speed jumps.
 */
export function massesFromRatio(
  ratio: number,
  currentTotalMass: number
): { m1: number; m2: number } {
  const k = Math.max(MIN_MASS_RATIO, Math.min(MAX_MASS_RATIO, ratio));
  const total = Math.max(MIN_MASS * 2, Math.min(MAX_MASS * 2, currentTotalMass));
  const m2 = total / (1 + k);
  const m1 = total - m2;
  return {
    m1: Math.round(m1 * 100) / 100,
    m2: Math.round(m2 * 100) / 100,
  };
}

/**
 * Exact analytical solution for a circular binary star system orbiting
 * their common center of mass O at fixed separation L.
 */
export function solveBinaryStar(config: BinaryStarConfig): BinaryStarTelemetry {
  const m1 = Math.max(0.1, config.m1);
  const m2 = Math.max(0.1, config.m2);
  const L = clampSeparation(config.separationL);
  const totalMass = m1 + m2;

  const r1 = (m2 / totalMass) * L;
  const r2 = (m1 / totalMass) * L;

  const omegaSq = (G_ASTRO * totalMass) / (L * L * L);
  const omega = Math.sqrt(omegaSq);
  const period = (2 * Math.PI) / omega;

  const v1 = omega * r1;
  const v2 = omega * r2;
  const a1 = omegaSq * r1;
  const a2 = omegaSq * r2;
  const forceF = (G_ASTRO * m1 * m2) / (L * L);

  const m1r1 = m1 * r1;
  const m2r2 = m2 * r2;
  const totalMassFromLaw = (omegaSq * L * L * L) / G_ASTRO;

  return {
    massRatio: m1 / m2,
    totalMass,
    r1,
    r2,
    omega,
    period,
    v1,
    v2,
    a1,
    a2,
    forceF,
    m1r1,
    m2r2,
    totalMassFromLaw,
  };
}

/**
 * Visual star sphere radius scaled softly with mass^(1/3) (constant mean density).
 */
export function starVisualRadius(mass: number): number {
  return 0.24 + 0.14 * Math.cbrt(Math.max(0.25, mass));
}
