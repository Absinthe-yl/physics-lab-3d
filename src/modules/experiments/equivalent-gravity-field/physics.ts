import {
  EquivalentFieldConfig,
  EquivalentFieldSample,
  EquivalentFieldSimulation,
  EquivalentFieldTelemetry,
  GRAVITY_G,
} from './types';

const SIM_DT = 0.002;
const PENDULUM_DURATION = 6.0;
const CIRCLE_DURATION = 4.5;

function normalizeAngleDeg(rad: number): number {
  let deg = ((rad * 180) / Math.PI) % 360;
  if (deg > 180) deg -= 360;
  if (deg <= -180) deg += 360;
  return deg;
}

/**
 * Computes equivalent gravity field quantities from mass m, charge q (uC), and horizontal field E (kV/m).
 * q (uC) * E (kV/m) = q * 1e-6 C * E * 1e3 V/m = q * E * 1e-3 N.
 */
export function computeEquivalentFieldMetrics(
  massKg: number,
  chargeUC: number,
  fieldKVm: number,
  lengthM: number
): {
  mgN: number;
  qEN: number;
  mgEffN: number;
  ax: number;
  ay: number;
  gEff: number;
  eqAngleRad: number;
  eqAngleDeg: number;
  pendulumPeriodS: number;
  vTopCritical: number;
  vBottomCritical: number;
} {
  const mgN = massKg * GRAVITY_G;
  const qEN = chargeUC * fieldKVm * 1e-3;
  const ax = qEN / massKg;
  const ay = -GRAVITY_G;
  const gEff = Math.hypot(ax, ay);
  const mgEffN = massKg * gEff;
  const eqAngleRad = Math.atan2(qEN, mgN);
  const eqAngleDeg = (eqAngleRad * 180) / Math.PI;
  const pendulumPeriodS = 2 * Math.PI * Math.sqrt(lengthM / gEff);
  const vTopCritical = Math.sqrt(gEff * lengthM);
  const vBottomCritical = Math.sqrt(5 * gEff * lengthM);

  return {
    mgN,
    qEN,
    mgEffN,
    ax,
    ay,
    gEff,
    eqAngleRad,
    eqAngleDeg,
    pendulumPeriodS,
    vTopCritical,
    vBottomCritical,
  };
}

/**
 * High-precision RK4 ODE solver for a charged ball on an insulating light string
 * in a uniform horizontal electric field + uniform vertical gravity field.
 *
 * Coordinate convention:
 * - Pivot O at (0, 0)
 * - theta = 0 at true vertical bottom (0, -L), increasing counter-clockwise
 * - x = L sin(theta), y = -L cos(theta)
 * - Equivalent lowest point is at theta = eqAngleRad = atan2(qE, mg)
 * - Equivalent highest point is at theta = eqAngleRad + pi
 * - Whenever string tension T <= 0 in the upper equivalent hemisphere (cos(theta - eqAngleRad) < 0),
 *   the string genuinely slackens and the ball detaches into projectile motion under (ax, ay),
 *   re-tensioning smoothly if r returns to L while moving outward.
 */
export function simulateEquivalentField(
  config: EquivalentFieldConfig
): EquivalentFieldSimulation {
  const L = config.lengthM;
  const m = config.massKg;
  const metrics = computeEquivalentFieldMetrics(
    m,
    config.chargeUC,
    config.fieldKVm,
    L
  );
  const {
    mgN,
    qEN,
    mgEffN,
    ax,
    ay,
    gEff,
    eqAngleRad,
    eqAngleDeg,
    pendulumPeriodS,
    vTopCritical,
    vBottomCritical,
  } = metrics;

  const duration =
    config.mode === 'pendulum' ? PENDULUM_DURATION : CIRCLE_DURATION;
  const steps = Math.round(duration / SIM_DT);
  const samples: EquivalentFieldSample[] = new Array(steps + 1);

  let theta = (config.releaseAngleDeg * Math.PI) / 180;
  const initialSpeed = config.mode === 'pendulum' ? 0 : config.v0;
  let omega = initialSpeed / L;

  let onCircle = true;
  let hasDetached = false;
  let detachTime: number | null = null;
  let detachAngleDeg: number | null = null;
  let detachX: number | null = null;
  let detachY: number | null = null;

  let px = L * Math.sin(theta);
  let py = -L * Math.cos(theta);
  let vx = initialSpeed * Math.cos(theta);
  let vy = initialSpeed * Math.sin(theta);
  let freeFlightElapsed = 0;

  let minAngleReached = theta;
  let maxAngleReached = theta;

  const calcPotential = (x: number, y: number): number => {
    // Zero potential at equivalent lowest point (L sin(eq), -L cos(eq))
    return m * (-ay * y - ax * x + gEff * L);
  };

  const alphaFn = (th: number): number => -(gEff / L) * Math.sin(th - eqAngleRad);

  for (let i = 0; i <= steps; i++) {
    const t = i * SIM_DT;

    if (onCircle) {
      px = L * Math.sin(theta);
      py = -L * Math.cos(theta);
      const speedSigned = omega * L;
      vx = speedSigned * Math.cos(theta);
      vy = speedSigned * Math.sin(theta);
      const speed = Math.abs(speedSigned);
      const relRad = theta - eqAngleRad;
      const cosRel = Math.cos(relRad);
      let tensionN = m * ((speed * speed) / L + gEff * cosRel);

      // String slackens when radial tension drops to <= 0 in upper equivalent hemisphere
      if (tensionN <= 1e-6 && cosRel < -1e-4) {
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
      } else if (tensionN < 0) {
        tensionN = 0;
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
        relAngleRad: relRad,
        relAngleDeg: normalizeAngleDeg(relRad),
        tensionN,
        onCircle,
        detached: hasDetached && !onCircle,
        energyK: 0.5 * m * speed * speed,
        energyP: Math.max(0, calcPotential(px, py)),
      };

      if (i < steps) {
        if (onCircle) {
          // 4th-order Runge-Kutta step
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
          px += vx * SIM_DT + 0.5 * ax * SIM_DT * SIM_DT;
          py += vy * SIM_DT + 0.5 * ay * SIM_DT * SIM_DT;
          vx += ax * SIM_DT;
          vy += ay * SIM_DT;
          freeFlightElapsed += SIM_DT;
        }
      }
    } else {
      // Free-flight projectile motion under constant equivalent gravity (ax, ay)
      const speed = Math.hypot(vx, vy);
      const curAngleRad = Math.atan2(px, -py);
      const relRad = curAngleRad - eqAngleRad;

      samples[i] = {
        time: t,
        x: px,
        y: py,
        vx,
        vy,
        speed,
        angleRad: curAngleRad,
        angleDeg: normalizeAngleDeg(curAngleRad),
        relAngleRad: relRad,
        relAngleDeg: normalizeAngleDeg(relRad),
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

        // Re-tension string when distance reaches L while moving outward
        const r = Math.hypot(px, py);
        if (freeFlightElapsed > 0.03 && r >= L) {
          const nx = px / r;
          const ny = py / r;
          const vr = vx * nx + vy * ny;
          if (vr >= 0) {
            theta = Math.atan2(px, -py);
            // Inelastic string snatch kills radial velocity, preserves tangential velocity
            const vt = vx * Math.cos(theta) + vy * Math.sin(theta);
            omega = vt / L;
            px = L * Math.sin(theta);
            py = -L * Math.cos(theta);
            onCircle = true;
          }
        }
      }
    }
  }

  const completesCircle =
    !hasDetached && maxAngleReached - minAngleReached >= Math.PI * 1.98;

  return {
    duration,
    dt: SIM_DT,
    samples,
    gEff,
    mgN,
    qEN,
    mgEffN,
    eqAngleRad,
    eqAngleDeg,
    pendulumPeriodS,
    vTopCritical,
    vBottomCritical,
    completesCircle,
    hasDetached,
    detachTime,
    detachAngleDeg,
    detachX,
    detachY,
  };
}

export function sampleEquivalentFieldAtTime(
  sim: EquivalentFieldSimulation,
  t: number
): EquivalentFieldSample {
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
  const relAngleRad = lerp(s0.relAngleRad, s1.relAngleRad);
  return {
    time: clamped,
    x: lerp(s0.x, s1.x),
    y: lerp(s0.y, s1.y),
    vx: lerp(s0.vx, s1.vx),
    vy: lerp(s0.vy, s1.vy),
    speed: lerp(s0.speed, s1.speed),
    angleRad,
    angleDeg: normalizeAngleDeg(angleRad),
    relAngleRad,
    relAngleDeg: normalizeAngleDeg(relAngleRad),
    tensionN: lerp(s0.tensionN, s1.tensionN),
    onCircle: s0.onCircle,
    detached: s0.detached,
    energyK: lerp(s0.energyK, s1.energyK),
    energyP: lerp(s0.energyP, s1.energyP),
  };
}

export function buildEquivalentFieldTelemetry(
  sim: EquivalentFieldSimulation,
  sample: EquivalentFieldSample
): EquivalentFieldTelemetry {
  return {
    time: sample.time,
    duration: sim.duration,
    speed: sample.speed,
    tensionN: sample.tensionN,
    mgN: sim.mgN,
    qEN: sim.qEN,
    mgEffN: sim.mgEffN,
    gEff: sim.gEff,
    eqAngleDeg: sim.eqAngleDeg,
    angleDeg: sample.angleDeg,
    relAngleDeg: sample.relAngleDeg,
    pendulumPeriodS: sim.pendulumPeriodS,
    vTopCritical: sim.vTopCritical,
    vBottomCritical: sim.vBottomCritical,
    onCircle: sample.onCircle,
    detached: sample.detached,
    detachAngleDeg: sim.detachAngleDeg,
    completesCircle: sim.completesCircle,
    energyK: sample.energyK,
    energyP: sample.energyP,
  };
}
