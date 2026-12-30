import {
  ChargedParticleType,
  OscilloscopeConfig,
  OscilloscopeTelemetry,
} from './types';

// World geometry scale: 1.0 world unit = 4.5 cm
export const CM_TO_W = 1 / 4.5;
export const GUN_X = -3.4;
export const Y_PLATE_START = -2.2;
export const TUBE_CENTER_Y = 2.15;
export const SCREEN_RADIUS = 1.35;

export const PARTICLE_SPECS: Record<
  ChargedParticleType,
  { label: string; qOverMLabel: string; sign: number }
> = {
  electron: { label: '电子 e⁻', qOverMLabel: '1.76×10¹¹ C/kg', sign: 1 },
  proton: { label: '质子 ¹H⁺', qOverMLabel: '9.58×10⁷ C/kg', sign: 1 },
  alpha: { label: 'α 粒子 ⁴He²⁺', qOverMLabel: '4.79×10⁷ C/kg', sign: 1 },
};

export interface BeamPoint3D {
  x: number;
  y: number;
  z: number;
}

export interface OscilloscopeBeamSolution {
  points: BeamPoint3D[];
  yPlateEnd: number;
  xPlateStart: number;
  xPlateEnd: number;
  screenX: number;
  yExitCm: number;
  screenY: number;
  screenZ: number;
  yMidpointX: number;
  yDeflectionDeg: number;
  hitYPlate: boolean;
  hitXWorld: number | null;
  maxSafeUyV: number;
}

/**
 * Exact textbook electron-optics equations:
 *   Accelerating: q U1 = 1/2 m v0²
 *   Y-plate deflection: y(x) = (Uy / (4 d U1)) x²  (independent of q/m!)
 *   Plate-collision cutoff: |y(L)| >= d/2  <=>  |Uy| >= 2 d² U1 / L²
 *   Screen total offset: Y = (Uy L / (2 d U1)) * (L/2 + D)
 */
export function computeOscilloscopeBeam(
  config: OscilloscopeConfig,
  uyV: number,
  uxV: number
): OscilloscopeBeamSolution {
  const L = config.plateLengthCm;
  const d = config.plateSpacingCm;
  const D = config.screenDistCm;
  const U1 = Math.max(200, config.accelVoltageV);

  const lWorld = L * CM_TO_W;
  const dWorld = d * CM_TO_W;
  const yPlateEnd = Y_PLATE_START + lWorld;
  const xPlateStart = yPlateEnd + 0.35;
  const xPlateEnd = xPlateStart + 1.05;
  const screenX = Math.min(3.85, yPlateEnd + D * CM_TO_W);

  // Exact physics coefficient: y_cm(s_cm) = (Uy / (4 d U1)) * s_cm²
  const coeffY = uyV / (4 * d * U1);
  const yExitCm = coeffY * L * L;
  const tanThetaY = (uyV * L) / (2 * d * U1);
  const maxSafeUyV = (2 * d * d * U1) / (L * L);

  // Check if beam hits top/bottom Y-plate inside [0, L]
  let hitYPlate = false;
  let hitSCm = L;
  if (Math.abs(yExitCm) >= d / 2) {
    hitYPlate = true;
    hitSCm = Math.sqrt((d / 2) / Math.max(1e-9, Math.abs(coeffY)));
  }
  const hitXWorld = hitYPlate ? Y_PLATE_START + hitSCm * CM_TO_W : null;

  // X-plate deflection (fixed geometric length 4.7 cm, spacing 3.6 cm)
  const lxCm = 4.7;
  const coeffX = uxV / (4 * 3.6 * U1);
  const zExitCm = coeffX * lxCm * lxCm;
  const tanThetaX = (uxV * lxCm) / (2 * 3.6 * U1);

  const evalYZ = (xWorld: number): { yCm: number; zCm: number } => {
    let yCm = 0;
    if (xWorld > Y_PLATE_START && xWorld <= yPlateEnd) {
      const s = (xWorld - Y_PLATE_START) / CM_TO_W;
      yCm = coeffY * s * s;
    } else if (xWorld > yPlateEnd) {
      const drift = (xWorld - yPlateEnd) / CM_TO_W;
      yCm = yExitCm + tanThetaY * drift;
    }

    let zCm = 0;
    if (xWorld > xPlateStart && xWorld <= xPlateEnd) {
      const s = (xWorld - xPlateStart) / CM_TO_W;
      zCm = coeffX * s * s;
    } else if (xWorld > xPlateEnd) {
      const drift = (xWorld - xPlateEnd) / CM_TO_W;
      zCm = zExitCm + tanThetaX * drift;
    }
    return { yCm, zCm };
  };

  const stopX = hitXWorld !== null ? hitXWorld : screenX;
  const points: BeamPoint3D[] = [];
  const totalSteps = 60;
  for (let i = 0; i <= totalSteps; i++) {
    const x = GUN_X + (i / totalSteps) * (stopX - GUN_X);
    const { yCm, zCm } = evalYZ(x);
    const yW = Math.max(-dWorld / 2, Math.min(dWorld / 2, yCm * CM_TO_W));
    points.push({
      x,
      y: TUBE_CENTER_Y + (x <= yPlateEnd ? yW : yCm * CM_TO_W),
      z: zCm * CM_TO_W,
    });
  }

  const end = evalYZ(screenX);
  const clampedY = Math.max(-SCREEN_RADIUS * 0.9, Math.min(SCREEN_RADIUS * 0.9, end.yCm * CM_TO_W));
  const clampedZ = Math.max(-SCREEN_RADIUS * 0.9, Math.min(SCREEN_RADIUS * 0.9, end.zCm * CM_TO_W));

  return {
    points,
    yPlateEnd,
    xPlateStart,
    xPlateEnd,
    screenX,
    yExitCm,
    screenY: clampedY,
    screenZ: clampedZ,
    yMidpointX: (Y_PLATE_START + yPlateEnd) / 2,
    yDeflectionDeg: (Math.atan(tanThetaY) * 180) / Math.PI,
    hitYPlate,
    hitXWorld,
    maxSafeUyV,
  };
}

export function buildOscilloscopeTelemetry(
  config: OscilloscopeConfig,
  uyV: number,
  uxV: number,
  beam: OscilloscopeBeamSolution
): OscilloscopeTelemetry {
  const spec = PARTICLE_SPECS[config.particleType];
  return {
    mode: config.mode,
    particleLabel: spec.label,
    specificChargeLabel: spec.qOverMLabel,
    accelVoltageV: config.accelVoltageV,
    uyV,
    uxV,
    yExitCm: beam.yExitCm,
    screenYCm: beam.screenY / CM_TO_W,
    screenXCm: -beam.screenZ / CM_TO_W,
    yDeflectionDeg: beam.yDeflectionDeg,
    hitYPlate: beam.hitYPlate,
    maxSafeUyV: beam.maxSafeUyV,
    xSweepEnabled: config.xSweepEnabled,
  };
}
