import {
  ExitBoundary,
  HitZoneRange,
  MagneticDynamicCircleConfig,
  MagneticDynamicCircleTelemetry,
  MagneticTrajectoryResult,
} from './types';

/**
 * Specific charge q/m = 1.0 × 10^5 C/kg.
 * With v in units of 10^5 m/s and B in T:
 *   R = m v / (q B) = speedUnit / fieldBT  (m)
 *   T = 2π m / (q B) = 20π / fieldBT       (μs)
 */
export const FIELD_Y_MIN = -2.4;
export const FIELD_Y_MAX = 2.4;

export function solveMagneticTrajectory(
  config: MagneticDynamicCircleConfig,
  override?: Partial<Pick<MagneticDynamicCircleConfig, 'angleDeg' | 'speedUnit' | 'entryYM'>>
): MagneticTrajectoryResult {
  const angleDeg = override?.angleDeg ?? config.angleDeg;
  const speedUnit = override?.speedUnit ?? config.speedUnit;
  const entryYM = override?.entryYM ?? config.entryYM;
  const d = config.stripWidthM;
  const B = config.fieldBT;

  const alpha = (angleDeg * Math.PI) / 180;
  const R = speedUnit / B;
  const periodUs = (20 * Math.PI) / B;

  // Positive charge, B into screen (-z) => CCW circular arc
  const cx = -R * Math.sin(alpha);
  const cy = entryYM + R * Math.cos(alpha);
  const startPhi = alpha - Math.PI / 2;

  // Right-boundary tangency: cx + R = d => R (1 - sinα) = d
  const denom = Math.max(0.15, 1 - Math.sin(alpha));
  const criticalRadiusM = d / denom;
  const sinCrit = 1 - d / R;
  const criticalAngleDeg =
    sinCrit >= -0.96 && sinCrit <= 0.96
      ? (Math.asin(sinCrit) * 180) / Math.PI
      : null;

  const isTangentCritical = Math.abs(cx + R - d) < 0.08;

  const candidates: Array<{ theta: number; boundary: ExitBoundary }> = [];
  const pushValidTheta = (phi: number, boundary: ExitBoundary) => {
    let theta = (phi - startPhi) % (2 * Math.PI);
    if (theta < 0) theta += 2 * Math.PI;
    if (theta > 1e-4 && theta < 2 * Math.PI - 1e-4) {
      candidates.push({ theta, boundary });
    }
  };

  const addVerticalHits = (xWall: number, boundary: ExitBoundary) => {
    const cosVal = (xWall - cx) / R;
    if (cosVal >= -1 && cosVal <= 1) {
      const a = Math.acos(cosVal);
      pushValidTheta(a, boundary);
      pushValidTheta(-a, boundary);
    }
  };
  addVerticalHits(0, 'left');
  addVerticalHits(d, 'right');

  const addHorizontalHits = (yWall: number, boundary: ExitBoundary) => {
    const sinVal = (yWall - cy) / R;
    if (sinVal >= -1 && sinVal <= 1) {
      const a = Math.asin(sinVal);
      pushValidTheta(a, boundary);
      pushValidTheta(Math.PI - a, boundary);
    }
  };
  addHorizontalHits(FIELD_Y_MAX, 'top');
  addHorizontalHits(FIELD_Y_MIN, 'bottom');

  candidates.sort((a, b) => a.theta - b.theta);
  const firstHit = candidates[0] ?? { theta: Math.PI, boundary: 'left' as ExitBoundary };

  const deflectionRad = firstHit.theta;
  const deflectionDeg = (deflectionRad * 180) / Math.PI;
  const exitPhi = startPhi + deflectionRad;
  const exitX = cx + R * Math.cos(exitPhi);
  const exitY = cy + R * Math.sin(exitPhi);
  const flightTimeUs = (deflectionRad / (2 * Math.PI)) * periodUs;

  const steps = Math.max(24, Math.round((deflectionRad / Math.PI) * 48));
  const arcPoints: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const phi = startPhi + (i / steps) * deflectionRad;
    arcPoints.push({
      x: cx + R * Math.cos(phi),
      y: cy + R * Math.sin(phi),
    });
  }

  return {
    radiusM: R,
    centerX: cx,
    centerY: cy,
    startPhi,
    deflectionRad,
    deflectionDeg,
    exitX,
    exitY,
    exitBoundary: firstHit.boundary,
    isTangentCritical,
    criticalRadiusM,
    criticalAngleDeg,
    periodUs,
    flightTimeUs,
    arcPoints,
  };
}

/**
 * Computes the reachable landing y-range on the left (x=0) and right (x=d)
 * fluorescent screens across the active dynamic-circle sweep family.
 */
export function computeHitZoneRange(config: MagneticDynamicCircleConfig): HitZoneRange {
  let leftMinY: number | null = null;
  let leftMaxY: number | null = null;
  let rightMinY: number | null = null;
  let rightMaxY: number | null = null;

  const record = (t: MagneticTrajectoryResult) => {
    if (t.exitBoundary === 'left') {
      leftMinY = leftMinY === null ? t.exitY : Math.min(leftMinY, t.exitY);
      leftMaxY = leftMaxY === null ? t.exitY : Math.max(leftMaxY, t.exitY);
    } else if (t.exitBoundary === 'right') {
      rightMinY = rightMinY === null ? t.exitY : Math.min(rightMinY, t.exitY);
      rightMaxY = rightMaxY === null ? t.exitY : Math.max(rightMaxY, t.exitY);
    }
  };

  if (config.mode === 'rotate') {
    for (let deg = -60; deg <= 60; deg += 3) {
      record(solveMagneticTrajectory(config, { angleDeg: deg }));
    }
  } else if (config.mode === 'scale') {
    for (let v = 0.8; v <= 4.2; v += 0.1) {
      record(solveMagneticTrajectory(config, { speedUnit: v }));
    }
  } else {
    for (let y0 = -1.5; y0 <= 0.9; y0 += 0.08) {
      record(solveMagneticTrajectory(config, { entryYM: y0 }));
    }
  }

  return { leftMinY, leftMaxY, rightMinY, rightMaxY };
}

export function evaluateParticleAtTime(
  traj: MagneticTrajectoryResult,
  timeUs: number
): { x: number; y: number } {
  const clampedT = Math.max(0, Math.min(traj.flightTimeUs, timeUs));
  const frac = traj.flightTimeUs > 1e-6 ? clampedT / traj.flightTimeUs : 0;
  const phi = traj.startPhi + frac * traj.deflectionRad;
  return {
    x: traj.centerX + traj.radiusM * Math.cos(phi),
    y: traj.centerY + traj.radiusM * Math.sin(phi),
  };
}

export function buildMagneticTelemetry(
  config: MagneticDynamicCircleConfig,
  traj: MagneticTrajectoryResult,
  hitZone: HitZoneRange,
  timeUs: number,
  playing: boolean,
  speed: number
): MagneticDynamicCircleTelemetry {
  return {
    mode: config.mode,
    autoSweep: config.autoSweep,
    timeUs,
    durationUs: Math.max(1, traj.flightTimeUs),
    playing,
    speed,
    radiusM: traj.radiusM,
    criticalRadiusM: traj.criticalRadiusM,
    criticalAngleDeg: traj.criticalAngleDeg,
    deflectionDeg: traj.deflectionDeg,
    flightTimeUs: traj.flightTimeUs,
    periodUs: traj.periodUs,
    exitBoundary: traj.exitBoundary,
    exitY: traj.exitY,
    isTangentCritical: traj.isTangentCritical,
    angleDeg: config.angleDeg,
    speedUnit: config.speedUnit,
    entryYM: config.entryYM,
    hitZone,
  };
}
