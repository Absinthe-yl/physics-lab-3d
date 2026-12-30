import {
  RutherfordConfig,
  RutherfordTelemetry,
  RutherfordTrajectory,
} from './types';

/**
 * Exact Rutherford hyperbolic scattering integrator (RK4 in Coulomb 1/r² repulsion)
 * + exact analytical scattering angle θ = 2 arctan(a / b) and closest approach r_min.
 * Real head-on distance for α (2e) on Au (Z=79) at Ek (MeV):
 *   d0 = 2 * Z * e² / (4πε0 Ek) ≈ 2.88 * Z / Ek (fm)
 */
export function solveRutherfordPath(
  impactParam: number,
  kineticEnergyMev: number,
  targetZ: number
): RutherfordTrajectory {
  // Visual Coulomb strength scaled cleanly so b = 0.45 at Z=79, Ek=5.5 gives ~90° deflection
  const headOnVisual = 0.48 * (targetZ / 79) * (5.5 / kineticEnergyMev);
  const a = headOnVisual / 2;
  const bAbs = Math.max(0.025, Math.abs(impactParam));
  const bSign = impactParam >= 0 ? 1 : -1;

  const thetaRad = 2 * Math.atan(a / bAbs);
  const scatteringDeg = (thetaRad * 180) / Math.PI;

  // Real physical closest approach in fm
  const d0Fm = (2.88 * targetZ) / kineticEnergyMev;
  const closestApproachFm =
    (d0Fm / 2) * (1 + 1 / Math.max(0.01, Math.sin(thetaRad / 2)));

  // Integrate exact 2D Coulomb repulsive trajectory with fixed-step RK4
  const kCou = headOnVisual * 0.5; // With v0 = 1, 1/2 v0² = 0.5 = kCou / headOnVisual
  let x = -3.4;
  let y = bSign * bAbs;
  let vx = 1.0;
  let vy = 0.0;
  const dt = 0.04;
  const points: Array<{ x: number; y: number }> = [{ x, y }];

  const accel = (px: number, py: number) => {
    const r2 = Math.max(0.008, px * px + py * py);
    const r3 = r2 * Math.sqrt(r2);
    return { ax: (kCou * px) / r3, ay: (kCou * py) / r3 };
  };

  for (let i = 0; i < 240; i++) {
    const a1 = accel(x, y);
    const k1x = vx;
    const k1y = vy;
    const k1vx = a1.ax;
    const k1vy = a1.ay;

    const a2 = accel(x + 0.5 * dt * k1x, y + 0.5 * dt * k1y);
    const k2x = vx + 0.5 * dt * k1vx;
    const k2y = vy + 0.5 * dt * k1vy;
    const k2vx = a2.ax;
    const k2vy = a2.ay;

    const a3 = accel(x + 0.5 * dt * k2x, y + 0.5 * dt * k2y);
    const k3x = vx + 0.5 * dt * k2vx;
    const k3y = vy + 0.5 * dt * k2vy;
    const k3vx = a3.ax;
    const k3vy = a3.ay;

    const a4 = accel(x + dt * k3x, y + dt * k3y);
    const k4x = vx + dt * k3vx;
    const k4y = vy + dt * k3vy;
    const k4vx = a4.ax;
    const k4vy = a4.ay;

    x += (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
    y += (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
    vx += (dt / 6) * (k1vx + 2 * k2vx + 2 * k3vx + k4vx);
    vy += (dt / 6) * (k1vy + 2 * k2vy + 2 * k3vy + k4vy);

    points.push({ x, y });
    if (Math.hypot(x, y) > 3.55) break;
  }

  return {
    impactParam,
    scatteringDeg,
    closestApproachFm,
    points,
  };
}

export function buildRutherfordTelemetry(
  config: RutherfordConfig,
  probe: RutherfordTrajectory
): RutherfordTelemetry {
  const headOnMinFm = (2.88 * config.targetZ) / config.kineticEnergyMev;
  const halfRad = ((Math.max(8, probe.scatteringDeg) * Math.PI) / 180) / 2;
  const relativeCountFactor = 1 / Math.pow(Math.sin(halfRad), 4);
  return {
    impactParam: config.impactParam,
    kineticEnergyMev: config.kineticEnergyMev,
    targetZ: config.targetZ,
    scatteringDeg: probe.scatteringDeg,
    closestApproachFm: probe.closestApproachFm,
    headOnMinFm,
    relativeCountFactor,
  };
}
