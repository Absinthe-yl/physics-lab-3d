import {
  BeamRayTrajectory,
  MagneticFocusingConfig,
  MagneticFocusingTelemetry,
  MagneticParticleSpecies,
} from './types';

export const RAY_COUNT = 7;

export const SPECIES_SPECS: Record<
  MagneticParticleSpecies,
  { label: string; qOverMRel: number }
> = {
  proton: { label: '质子 ¹H⁺ (q/m = 1)', qOverMRel: 1.0 },
  deuteron: { label: '氘核 ²H⁺ (q/m = 1/2)', qOverMRel: 0.5 },
  alpha: { label: 'α粒子 ⁴He²⁺ (q/m = 1/2)', qOverMRel: 0.5 },
};

export function computeOrbitRadiusM(config: MagneticFocusingConfig): number {
  const qm = SPECIES_SPECS[config.species].qOverMRel;
  // R = v / ((q/m) * B)
  return config.speedUnit / (qm * Math.max(0.2, config.fieldBT));
}

export function solveFocusingBeams(
  config: MagneticFocusingConfig
): BeamRayTrajectory[] {
  const R0 = config.fieldRadiusM;
  const R = computeOrbitRadiusM(config);
  const rays: BeamRayTrajectory[] = [];

  for (let i = 0; i < RAY_COUNT; i++) {
    const frac = (i / (RAY_COUNT - 1)) * 2 - 1;

    let entryX: number;
    let entryY: number;
    let alpha: number;

    if (config.mode === 'focus') {
      entryY = frac * R0 * 0.78;
      entryX = -Math.sqrt(Math.max(0.01, R0 * R0 - entryY * entryY));
      alpha = 0;
    } else {
      entryX = 0;
      entryY = -R0;
      alpha = Math.PI / 2 + frac * 0.68;
    }

    const cx = entryX - R * Math.sin(alpha);
    const cy = entryY + R * Math.cos(alpha);
    const startPhi = alpha - Math.PI / 2;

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
      if (cands.length > 0) deflectionRad = Math.min(...cands);
    }

    const exitPhi = startPhi + deflectionRad;
    const exitX = cx + R * Math.cos(exitPhi);
    const exitY = cy + R * Math.sin(exitPhi);
    const exitAngleRad = alpha + deflectionRad;

    const preLen = config.mode === 'focus' ? 1.55 : 0;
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
  const spec = SPECIES_SPECS[config.species];
  const R = computeOrbitRadiusM(config);
  const ratio = R / config.fieldRadiusM;
  const isPerfectCondition = Math.abs(ratio - 1) < 0.025;
  const requiredFocusBT = config.speedUnit / (spec.qOverMRel * config.fieldRadiusM);
  const sel = rays[config.selectedRayIndex] ?? rays[0];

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
    speciesLabel: spec.label,
    qOverMRelative: spec.qOverMRel,
    speedUnit: config.speedUnit,
    fieldBT: config.fieldBT,
    fieldRadiusM: config.fieldRadiusM,
    orbitRadiusM: R,
    requiredFocusBT,
    ratioRToR0: ratio,
    isPerfectCondition,
    selectedRayIndex: config.selectedRayIndex,
    selectedDeflectionDeg: sel ? sel.deflectionDeg : 90,
    focusSpreadM: spread,
    playing,
    timeFrac,
  };
}
