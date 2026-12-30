import { OscilloscopeConfig, OscilloscopeTelemetry } from './types';

// World geometry along X axis (in world units, 1 unit = 5 cm scale)
export const GUN_X = -3.4;
export const Y_PLATE_START = -2.2;
export const Y_PLATE_END = -0.9; // L = 1.3
export const X_PLATE_START = -0.35;
export const X_PLATE_END = 0.95; // L = 1.3
export const SCREEN_X = 3.2;
export const TUBE_CENTER_Y = 2.15;
export const SCREEN_RADIUS = 1.35;

export interface BeamPoint3D {
  x: number;
  y: number;
  z: number;
}

export interface OscilloscopeBeamSolution {
  points: BeamPoint3D[];
  screenY: number; // local y relative to TUBE_CENTER_Y
  screenZ: number; // local z (horizontal on screen)
  yExitSlope: number;
  yMidpointX: number;
  yDeflectionDeg: number;
}

/**
 * Exact electron-optics piecewise parabolic/linear trajectory:
 *   Inside Y-plates: y'' = k * Uy / U1 => parabolic in y
 *   Inside X-plates: z'' = k * Ux / U1 => parabolic in z
 *   Drift regions: straight line, backward extension intersects plate midpoint!
 */
export function computeOscilloscopeBeam(
  accelVoltageV: number,
  uyV: number,
  uxV: number
): OscilloscopeBeamSolution {
  // Normalized deflection gain calibrated so ±120 V at 800 V sweeps ~±1.05 world units on screen
  const kGain = 1.48;
  const ay = (kGain * uyV) / Math.max(200, accelVoltageV);
  const az = (kGain * uxV) / Math.max(200, accelVoltageV);

  const ly = Y_PLATE_END - Y_PLATE_START;
  const lx = X_PLATE_END - X_PLATE_START;

  const yAtYEnd = 0.5 * ay * ly * ly;
  const vyAtYEnd = ay * ly;

  const zAtXEnd = 0.5 * az * lx * lx;
  const vzAtXEnd = az * lx;

  const evalYZ = (x: number): { y: number; z: number } => {
    let y = 0;
    if (x > Y_PLATE_START && x <= Y_PLATE_END) {
      const dx = x - Y_PLATE_START;
      y = 0.5 * ay * dx * dx;
    } else if (x > Y_PLATE_END) {
      y = yAtYEnd + vyAtYEnd * (x - Y_PLATE_END);
    }

    let z = 0;
    if (x > X_PLATE_START && x <= X_PLATE_END) {
      const dx = x - X_PLATE_START;
      z = 0.5 * az * dx * dx;
    } else if (x > X_PLATE_END) {
      z = zAtXEnd + vzAtXEnd * (x - X_PLATE_END);
    }
    return { y, z };
  };

  const points: BeamPoint3D[] = [];
  const totalSteps = 60;
  for (let i = 0; i <= totalSteps; i++) {
    const x = GUN_X + (i / totalSteps) * (SCREEN_X - GUN_X);
    const { y, z } = evalYZ(x);
    points.push({ x, y: TUBE_CENTER_Y + y, z });
  }

  const end = evalYZ(SCREEN_X);
  const clampedY = Math.max(-SCREEN_RADIUS * 0.9, Math.min(SCREEN_RADIUS * 0.9, end.y));
  const clampedZ = Math.max(-SCREEN_RADIUS * 0.9, Math.min(SCREEN_RADIUS * 0.9, end.z));

  return {
    points,
    screenY: clampedY,
    screenZ: clampedZ,
    yExitSlope: vyAtYEnd,
    yMidpointX: (Y_PLATE_START + Y_PLATE_END) / 2,
    yDeflectionDeg: (Math.atan(vyAtYEnd) * 180) / Math.PI,
  };
}

export function buildOscilloscopeTelemetry(
  config: OscilloscopeConfig,
  uyV: number,
  uxV: number,
  beam: OscilloscopeBeamSolution
): OscilloscopeTelemetry {
  return {
    mode: config.mode,
    accelVoltageV: config.accelVoltageV,
    uyV,
    uxV,
    screenYCm: beam.screenY * 4.0,
    screenXCm: -beam.screenZ * 4.0,
    yDeflectionDeg: beam.yDeflectionDeg,
  };
}
