import {
  GRAVITY_G,
  VerticalCircleConfig,
  VerticalCircleSample,
  VerticalCircleSimulation,
  VerticalCircleTelemetry,
} from './types';

const SIM_DT = 0.002;
const SIM_DURATION = 4.2;

function normalizeAngleDeg(rad: number): number {
  let deg = ((rad * 180) / Math.PI) % 360;
  if (deg > 180) deg -= 360;
  if (deg <= -180) deg += 360;
  return deg;
}

/**
 * Computes effective gravity magnitude and equilibrium angle (lowest point in equivalent field).
 */
export function computeEquivalentField(fieldRatio: number): {
  gEff: number;
  eqAngleRad: number;
  eqAngleDeg: number;
  ax: number;
  ay: number;
} {
  const ax = fieldRatio * GRAVITY_G;
  const ay = -GRAVITY_G;
  const gEff = Math.hypot(ax, ay);
  const eqAngleRad = Math.atan2(fieldRatio, 1);
  return {
    gEff,
    eqAngleRad,
    eqAngleDeg: (eqAngleRad * 180) / Math.PI,
    ax,
    ay,
  };
}

/**
 * Computes analytical critical speeds for the given mode, radius, and equivalent gravity field.
 */
export function computeCriticalSpeeds(
  mode: VerticalCircleConfig['mode'],
  radiusM: number,
  gEff: number
): { vTopCritical: number; vBottomCritical: number } {
  if (mode === 'string') {
    return {
      vTopCritical: Math.sqrt(gEff * radiusM),
      vBottomCritical: Math.sqrt(5 * gEff * radiusM),
    };
  }
  return {
    vTopCritical: 0,
    vBottomCritical: 2 * Math.sqrt(gEff * radiusM),
  };
}

/**
 * High-precision RK4 ODE solver for vertical circular motion under gravity and optional
 * horizontal electric field (equivalent gravity field).
 *
 * Coordinate convention:
 * - Pivot at (0, 0)
 * - theta = 0 at bottom (0, -R), increasing counter-clockwise
 * - x = R sin(theta), y = -R cos(theta)
 * - In 'string' mode, when radial tension T <= 0 in the upper equivalent hemisphere,
 *   the ball seamlessly detaches into parabolic free-flight under (qE/m, -g) and
 *   re-tensions if r returns to R.
 */
export function simulateVerticalCircle(
  config: VerticalCircleConfig
): VerticalCircleSimulation {
  const R = config.radiusM;
  const m = config.massKg;
  const { gEff, eqAngleRad, eqAngleDeg, ax, ay } = computeEquivalentField(
    config.fieldRatio
  );
  const { vTopCritical, vBottomCritical } = computeCriticalSpeeds(
    config.mode,
    R,
    gEff
  );

  let theta = (config.releaseAngleDeg * Math.PI) / 180;
  let omega = config.v0 / R;

  let onCircle = true;
  let hasDetached = false;
  let detachTime: number | null = null;
  let detachAngleDeg: number | null = null;
  let detachX: number | null = null;
  let detachY: number | null = null;

  // Free-flight state when detached
  let px = R * Math.sin(theta);
  let py = -R * Math.cos(theta);
  let vx = config.v0 * Math.cos(theta);
  let vy = config.v0 * Math.sin(theta);
  let freeFlightElapsed = 0;

  let minAngleReached = theta;
  let maxAngleReached = theta;
  let maxTension = -Infinity;
  let minTension = Infinity;

  const steps = Math.round(SIM_DURATION / SIM_DT);
  const samples: VerticalCircleSample[] = new Array(steps + 1);

  const calcPotential = (x: number, y: number): number => {
    // Zero potential at equivalent lowest point (R sin(eq), -R cos(eq))
    return m * (-ay * y - ax * x + gEff * R);
  };

  const alphaFn = (th: number): number => -(gEff / R) * Math.sin(th - eqAngleRad);

  for (let i = 0; i <= steps; i++) {
    const t = i * SIM_DT;

    if (onCircle) {
      px = R * Math.sin(theta);
      py = -R * Math.cos(theta);
      const speedSigned = omega * R;
      vx = speedSigned * Math.cos(theta);
      vy = speedSigned * Math.sin(theta);
      const speed = Math.abs(speedSigned);
      const cosRel = Math.cos(theta - eqAngleRad);
      let tensionN = m * ((speed * speed) / R + gEff * cosRel);

      // Check detachment in string mode
      if (config.mode === 'string' && tensionN <= 0 && cosRel < -1e-4) {
        onCircle = false;
        freeFlightElapsed = 0;
        tensionN = 0;
        if (!hasDetached) {
          hasDetached = true;
          detachTime = t;
          detachAngleDeg = normalizeAngleDeg(theta);
          detachX = px;
          detachY = py;
        }
      }

      if (onCircle) {
        if (tensionN > maxTension) maxTension = tensionN;
        if (tensionN < minTension) minTension = tensionN;
      }

      samples[i] = {
        time: t,
        x: px,
        y: py,
        vx,
        vy,
        speed,
        angleRad: theta,
        angleDeg: normalizeAngleDeg(theta),
        tensionN,
        onCircle,
        detached: hasDetached && !onCircle,
        energyK: 0.5 * m * speed * speed,
        energyP: Math.max(0, calcPotential(px, py)),
      };

      if (i < steps) {
        if (onCircle) {
          // RK4 step for (theta, omega)
          const k1Th = omega;
          const k1Om = alphaFn(theta);

          const k2Th = omega + 0.5 * SIM_DT * k1Om;
          const k2Om = alphaFn(theta + 0.5 * SIM_DT * k1Th);

          const k3Th = omega + 0.5 * SIM_DT * k2Om;
          const k3Om = alphaFn(theta + 0.5 * SIM_DT * k2Th);

          const k4Th = omega + SIM_DT * k3Om;
          const k4Om = alphaFn(theta + SIM_DT * k3Th);

          theta += (SIM_DT / 6) * (k1Th + 2 * k2Th + 2 * k3Th + k4Th);
          omega += (SIM_DT / 6) * (k1Om + 2 * k2Om + 2 * k3Om + k4Om);

          if (theta > maxAngleReached) maxAngleReached = theta;
          if (theta < minAngleReached) minAngleReached = theta;
        } else {
          // Advance first free-flight step
          px += vx * SIM_DT + 0.5 * ax * SIM_DT * SIM_DT;
          py += vy * SIM_DT + 0.5 * ay * SIM_DT * SIM_DT;
          vx += ax * SIM_DT;
          vy += ay * SIM_DT;
          freeFlightElapsed += SIM_DT;
        }
      }
    } else {
      // Parabolic projectile motion inside the circle
      const speed = Math.hypot(vx, vy);
      const curAngleRad = Math.atan2(px, -py);

      samples[i] = {
        time: t,
        x: px,
        y: py,
        vx,
        vy,
        speed,
        angleRad: curAngleRad,
        angleDeg: normalizeAngleDeg(curAngleRad),
        tensionN: 0,
        onCircle: false,
        detached: true,
        energyK: 0.5 * m * speed * speed,
        energyP: Math.max(0, calcPotential(px, py)),
      };

      if (i < steps) {
        px += vx * SIM_DT + 0.5 * ax * SIM_DT * SIM_DT;
        py += vy * SIM_DT + 0.5 * ay * SIM_DT * SIM_DT;
        vx += ax * SIM_DT;
        vy += ay * SIM_DT;
        freeFlightElapsed += SIM_DT;

        // Check string re-tensioning when r reaches R while moving outward
        const r = Math.hypot(px, py);
        if (freeFlightElapsed > 0.04 && r >= R) {
          const nx = px / r;
          const ny = py / r;
          const vr = vx * nx + vy * ny;
          if (vr >= 0) {
            theta = Math.atan2(px, -py);
            // Tangent unit vector (cos theta, sin theta)
            const vt = vx * Math.cos(theta) + vy * Math.sin(theta);
            omega = vt / R;
            px = R * Math.sin(theta);
            py = -R * Math.cos(theta);
            onCircle = true;
          }
        }
      }
    }
  }

  const completesCircle = !hasDetached && maxAngleReached - minAngleReached >= Math.PI * 1.98;
  const deltaF = completesCircle
    ? 6 * m * gEff
    : maxTension > -Infinity && minTension < Infinity
      ? Math.max(0, maxTension - minTension)
      : 0;

  return {
    duration: SIM_DURATION,
    dt: SIM_DT,
    samples,
    gEff,
    eqAngleRad,
    eqAngleDeg,
    vTopCritical,
    vBottomCritical,
    deltaF,
    completesCircle,
    hasDetached,
    detachTime,
    detachAngleDeg,
    detachX,
    detachY,
  };
}

/**
 * Evaluates interpolated state at any continuous time t in [0, sim.duration].
 */
export function sampleSimulationAtTime(
  sim: VerticalCircleSimulation,
  t: number
): VerticalCircleSample {
  const clamped = Math.max(0, Math.min(sim.duration, t));
  const fIdx = clamped / sim.dt;
  const i0 = Math.min(sim.samples.length - 1, Math.floor(fIdx));
  const i1 = Math.min(sim.samples.length - 1, i0 + 1);
  const a = fIdx - i0;

  const s0 = sim.samples[i0];
  const s1 = sim.samples[i1];
  if (i0 === i1 || s0.onCircle !== s1.onCircle) {
    return s0;
  }

  const lerp = (u: number, v: number) => u + (v - u) * a;
  const angleRad = lerp(s0.angleRad, s1.angleRad);
  return {
    time: clamped,
    x: lerp(s0.x, s1.x),
    y: lerp(s0.y, s1.y),
    vx: lerp(s0.vx, s1.vx),
    vy: lerp(s0.vy, s1.vy),
    speed: lerp(s0.speed, s1.speed),
    angleRad,
    angleDeg: normalizeAngleDeg(angleRad),
    tensionN: lerp(s0.tensionN, s1.tensionN),
    onCircle: s0.onCircle,
    detached: s0.detached,
    energyK: lerp(s0.energyK, s1.energyK),
    energyP: lerp(s0.energyP, s1.energyP),
  };
}

export function buildTelemetry(
  sim: VerticalCircleSimulation,
  sample: VerticalCircleSample
): VerticalCircleTelemetry {
  return {
    time: sample.time,
    duration: sim.duration,
    angleDeg: sample.angleDeg,
    speed: sample.speed,
    vTopCritical: sim.vTopCritical,
    vBottomCritical: sim.vBottomCritical,
    tensionN: sample.tensionN,
    deltaF: sim.deltaF,
    onCircle: sample.onCircle,
    detached: sample.detached,
    detachAngleDeg: sim.detachAngleDeg,
    energyK: sample.energyK,
    energyP: sample.energyP,
    gEff: sim.gEff,
    eqAngleDeg: sim.eqAngleDeg,
    completesCircle: sim.completesCircle,
  };
}
