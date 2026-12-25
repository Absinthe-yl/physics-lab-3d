import { AcGeneratorConfig, AcGeneratorTelemetry } from './types';

const TWO_PI = 2 * Math.PI;
const INV_SQRT2 = Math.SQRT1_2;

/**
 * Exact analytical solution of a single-phase AC generator starting from the Neutral Plane (θ = 0).
 *   θ = ωt
 *   Φ(t) = B S cos(ωt)
 *   e(t) = N B S ω sin(ωt) = E_m sin(ωt)
 *   i(t) = e(t) / R
 */
export function evaluateAcGenerator(
  config: AcGeneratorConfig,
  thetaRad: number
): AcGeneratorTelemetry {
  const { turnsN, fieldB, areaS, omega, resistanceR } = config;
  const safeOmega = Math.max(0.1, omega);
  const safeR = Math.max(0.1, resistanceR);

  const period = TWO_PI / safeOmega;
  const frequency = safeOmega / TWO_PI;

  const normalizedRad = ((thetaRad % TWO_PI) + TWO_PI) % TWO_PI;
  const thetaDeg = (normalizedRad * 180) / Math.PI;
  const time = normalizedRad / safeOmega;

  const sinTheta = Math.sin(normalizedRad);
  const cosTheta = Math.cos(normalizedRad);

  const phiMax = fieldB * areaS;
  const phi = phiMax * cosTheta;

  const emfMax = turnsN * fieldB * areaS * safeOmega;
  const emfEff = emfMax * INV_SQRT2;
  const emf = emfMax * sinTheta;

  const currentMax = emfMax / safeR;
  const currentEff = currentMax * INV_SQRT2;
  const current = emf / safeR;

  const atNeutralPlane = Math.abs(sinTheta) < 0.085;
  const atParallelPlane = Math.abs(cosTheta) < 0.085;
  const currentDir: 1 | -1 | 0 = atNeutralPlane ? 0 : sinTheta > 0 ? 1 : -1;

  return {
    time,
    period,
    frequency,
    thetaRad: normalizedRad,
    thetaDeg,
    phiMax,
    phi,
    emfMax,
    emfEff,
    emf,
    currentMax,
    currentEff,
    current,
    atNeutralPlane,
    atParallelPlane,
    currentDir,
  };
}
