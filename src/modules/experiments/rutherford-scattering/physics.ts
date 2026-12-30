import {
  AtomModelType,
  RutherfordConfig,
  RutherfordTelemetry,
  RutherfordTrajectory,
} from './types';

export function solveRutherfordPath(
  impactParam: number,
  kineticEnergyMev: number,
  targetZ: number,
  atomModel: AtomModelType = 'rutherford'
): RutherfordTrajectory {
  const bAbs = Math.max(0.025, Math.abs(impactParam));
  const bSign = impactParam >= 0 ? 1 : -1;
  const d0Fm = (2.88 * targetZ) / kineticEnergyMev;

  if (atomModel === 'thomson') {
    // Thomson plum-pudding contrast: diffuse positive charge => tiny deflection (< 2°)
    const tinyDeg = Math.min(2.2, 1.8 * Math.exp(-bAbs * 0.7));
    const rad = (tinyDeg * Math.PI) / 180;
    const points: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 48; i++) {
      const f = i / 48;
      const x = -3.4 + f * 6.8;
      const bend = x > 0 ? Math.tan(rad) * x * bSign : 0;
      points.push({ x, y: bSign * bAbs + bend });
    }
    return {
      impactParam,
      scatteringDeg: tinyDeg,
      closestApproachFm: Math.max(10, bAbs * 120),
      minEkAtClosestMev: kineticEnergyMev * 0.99,
      maxEpAtClosestMev: kineticEnergyMev * 0.01,
      points,
    };
  }

  // Rutherford nuclear model: exact 1/r² Coulomb repulsion
  const headOnVisual = 0.48 * (targetZ / 79) * (5.5 / kineticEnergyMev);
  const a = headOnVisual / 2;
  const thetaRad = 2 * Math.atan(a / bAbs);
  const scatteringDeg = (thetaRad * 180) / Math.PI;
  const closestApproachFm =
    (d0Fm / 2) * (1 + 1 / Math.max(0.01, Math.sin(thetaRad / 2)));

  // Energy conservation at closest approach: Ep_max = Ek0 * (d0 / r_min)
  const epFrac = Math.min(0.99, d0Fm / Math.max(d0Fm, closestApproachFm));
  const maxEpAtClosestMev = kineticEnergyMev * epFrac;
  const minEkAtClosestMev = kineticEnergyMev - maxEpAtClosestMev;

  const kCou = headOnVisual * 0.5;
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
    const a2 = accel(x + 0.5 * dt * vx, y + 0.5 * dt * vy);
    const a3 = accel(
      x + 0.5 * dt * (vx + 0.5 * dt * a1.ax),
      y + 0.5 * dt * (vy + 0.5 * dt * a1.ay)
    );
    const a4 = accel(
      x + dt * (vx + 0.5 * dt * a2.ax),
      y + dt * (vy + 0.5 * dt * a2.ay)
    );
    x += (dt / 6) * (vx + 2 * (vx + 0.5 * dt * a1.ax) + 2 * (vx + 0.5 * dt * a2.ax) + (vx + dt * a3.ax));
    y += (dt / 6) * (vy + 2 * (vy + 0.5 * dt * a1.ay) + 2 * (vy + 0.5 * dt * a2.ay) + (vy + dt * a3.ay));
    vx += (dt / 6) * (a1.ax + 2 * a2.ax + 2 * a3.ax + a4.ax);
    vy += (dt / 6) * (a1.ay + 2 * a2.ay + 2 * a3.ay + a4.ay);
    points.push({ x, y });
    if (Math.hypot(x, y) > 3.55) break;
  }

  return {
    impactParam,
    scatteringDeg,
    closestApproachFm,
    minEkAtClosestMev,
    maxEpAtClosestMev,
    points,
  };
}

export function buildRutherfordTelemetry(
  config: RutherfordConfig,
  probe: RutherfordTrajectory
): RutherfordTelemetry {
  return {
    atomModel: config.atomModel,
    impactParam: config.impactParam,
    kineticEnergyMev: config.kineticEnergyMev,
    targetZ: config.targetZ,
    scatteringDeg: probe.scatteringDeg,
    closestApproachFm: probe.closestApproachFm,
    headOnMinFm: (2.88 * config.targetZ) / config.kineticEnergyMev,
    minEkAtClosestMev: probe.minEkAtClosestMev,
    maxEpAtClosestMev: probe.maxEpAtClosestMev,
  };
}
