import {
  BeamRayTrajectory,
  MagneticFocusingConfig,
  MagneticFocusingTelemetry,
} from './types';

export const RAY_COUNT = 7;

/**
 * Exact analytical ray-circle magnetic trajectory solver for a circular uniform B-field
 * centered at (0, 0) with radius R0 (B into screen -z => CCW circular arc for q > 0).
 */
export function solveFocusingBeams(
  config: MagneticFocusingConfig
): BeamRayTrajectory[] {
  const R0 = config.fieldRadiusM;
  const R = config.orbitRadiusM;
  const rays: BeamRayTrajectory[] = [];

  for (let i = 0; i < RAY_COUNT; i++) {
    const frac = (i / (RAY_COUNT - 1)) * 2 - 1; // -1 .. +1

    let entryX: number;
    let entryY: number;
    let alpha: number; // velocity angle at entry

    if (config.mode === 'focus') {
      // Parallel horizontal beam (+x) entering left semicircle of circle (0,0,R0)
      entryY = frac * R0 * 0.78;
      entryX = -Math.sqrt(Math.max(0.01, R0 * R0 - entryY * entryY));
      alpha = 0;
    } else {
      // Point source at bottom of circle (0, -R0) emitting fan upward
      entryX = 0;
      entryY = -R0;
      alpha = Math.PI / 2 + frac * 0.68; // ±39° around +y
    }

    // CCW orbit center O'
    const cx = entryX - R * Math.sin(alpha);
    const cy = entryY + R * Math.cos(alpha);
    const startPhi = alpha - Math.PI / 2;

    // Solve intersection of orbit circle (cx, cy, R) with field boundary (0, 0, R0)
    // |C + R u|² = R0² => C² + R² + 2 R (cx cosφ + cy sinφ) = R0²
    const distC = Math.hypot(cx, cy);
    let deflectionRad = Math.PI / 2;
    if (distC > 1e-5) {
      const cosDelta = Math.max(
        -1,
        Math.min(1, (R0 * R0 - distC * distC - R * R) / (2 * R * distC))
      );
      const baseAngle = Math.atan2(cy, cx);
      const dAngle = Math.acos(cosDelta);
      const phi1 = baseAngle + dAngle;
      const phi2 = baseAngle - dAngle;

      const normalizePos = (p: number) => {
        let d = (p - startPhi) % (2 * Math.PI);
        if (d < 0) d += 2 * Math.PI;
        return d;
      };
      const cands = [normalizePos(phi1), normalizePos(phi2)].filter(
        (d) => d > 0.04 && d < 2 * Math.PI - 0.04
      );
      if (cands.length > 0) {
        deflectionRad = Math.min(...cands);
      }
    }

    const exitPhi = startPhi + deflectionRad;
    const exitX = cx + R * Math.cos(exitPhi);
    const exitY = cy + R * Math.sin(exitPhi);
    const exitAngleRad = alpha + deflectionRad;

    const preLen = config.mode === 'focus' ? 1.55 : 0.0;
    const prePoints: Array<{ x: number; y: number }> =
      preLen > 0
        ? [
            { x: entryX - Math.cos(alpha) * preLen, y: entryY - Math.sin(alpha) * preLen },
            { x: entryX, y: entryY },
          ]
        : [];

    const steps = 36;
    const inFieldPoints: Array<{ x: number; y: number }> = [];
    for (let s = 0; s <= steps; s++) {
      const phi = startPhi + (s / steps) * deflectionRad;
      inFieldPoints.push({
        x: cx + R * Math.cos(phi),
        y: cy + R * Math.sin(phi),
      });
    }

    const postLen = 1.65;
    const postPoints: Array<{ x: number; y: number }> = [
      { x: exitX, y: exitY },
      { x: exitX + Math.cos(exitAngleRad) * postLen, y: exitY + Math.sin(exitAngleRad) * postLen },
    ];

    rays.push({
      index: i,
      entryX,
      entryY,
      exitX,
      exitY,
      centerX: cx,
      centerY: cy,
      entryAngleRad: alpha,
      exitAngleRad,
      deflectionDeg: (deflectionRad * 180) / Math.PI,
      inFieldPoints,
      prePoints,
      postPoints,
    });
  }

  return rays;
}

export function buildFocusingTelemetry(
  config: MagneticFocusingConfig,
  rays: BeamRayTrajectory[],
  playing: boolean,
  timeFrac: number
): MagneticFocusingTelemetry {
  const ratio = config.orbitRadiusM / config.fieldRadiusM;
  const isPerfectCondition = Math.abs(ratio - 1) < 0.025;
  const sel = rays[config.selectedRayIndex] ?? rays[0];

  // Spread at exit (distance spread for focus mode, angle spread for diverge mode)
  let spread = 0;
  if (config.mode === 'focus') {
    let maxD = 0;
    for (let i = 0; i < rays.length; i++) {
      for (let j = i + 1; j < rays.length; j++) {
        const d = Math.hypot(rays[i].exitX - rays[j].exitX, rays[i].exitY - rays[j].exitY);
        if (d > maxD) maxD = d;
      }
    }
    spread = maxD;
  } else {
    const angles = rays.map((r) => r.exitAngleRad);
    spread = ((Math.max(...angles) - Math.min(...angles)) * 180) / Math.PI;
  }

  return {
    mode: config.mode,
    fieldRadiusM: config.fieldRadiusM,
    orbitRadiusM: config.orbitRadiusM,
    ratioRToR0: ratio,
    isPerfectCondition,
    selectedRayIndex: config.selectedRayIndex,
    selectedDeflectionDeg: sel ? sel.deflectionDeg : 90,
    focusSpreadM: spread,
    playing,
    timeFrac,
  };
}
