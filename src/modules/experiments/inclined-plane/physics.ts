import {
  BLOCK_MAX_POS_M,
  BLOCK_MIN_POS_M,
  GRAVITY,
  InclinedPlaneConfig,
  InclineInstantState,
  InclineRegime,
  SIMULATION_DURATION_S,
} from './types';

const TAN_CRITICAL_EPS = 0.015;
const ACCEL_CRITICAL_EPS = 0.12;

export function getRegimeLabel(regime: InclineRegime): string {
  switch (regime) {
    case 'static':
      return '静止平衡';
    case 'critical-rest':
      return '临界平衡';
    case 'sliding-down':
      return '加速下滑';
    case 'sliding-up':
      return '相对上滑';
    case 'critical-detach':
      return '临界脱离';
    case 'detached':
      return '脱离斜面';
  }
}

/**
 * Computes exact instantaneous kinematics, force decomposition, critical thresholds,
 * and zero-clipping time-domain trajectory for both:
 *   1. 'fixed': fixed inclined plane with friction critical angle θ临 = arctan(μ)
 *   2. 'accelerating': horizontally accelerating wedge with critical detachment a临 = g cotθ
 *      (rightward aWedge > 0) and smooth relative rest a静 = -g tanθ (leftward aWedge < 0)
 *
 * Coordinate convention (left-facing slope hinged at bottom-left, rising to top-right):
 *   e_up   = (+cosθ, +sinθ)   (along incline upward)
 *   e_down = (-cosθ, -sinθ)   (along incline downward)
 *   e_n    = (-sinθ, +cosθ)   (outward normal from incline)
 */
export function solveInclineAtTime(
  config: InclinedPlaneConfig,
  rawT: number
): InclineInstantState {
  const t = Math.max(0, Math.min(rawT, SIMULATION_DURATION_S));
  const thetaRad = (config.thetaDeg * Math.PI) / 180;
  const sinT = Math.sin(thetaRad);
  const cosT = Math.cos(thetaRad);
  const tanTheta = Math.tan(thetaRad);
  const cotTheta = cosT / Math.max(sinT, 1e-6);

  const m = config.massKg;
  const g = GRAVITY;
  const mu = config.mu;
  const aWedge = config.mode === 'accelerating' ? config.aWedge : 0;

  const weightN = m * g;
  const gxN = weightN * sinT;
  const gyN = weightN * cosT;
  const thetaCritDeg = (Math.atan(mu) * 180) / Math.PI;
  const aDetachCrit = g * cotTheta;
  const aRestCrit = g * tanTheta;

  // Normal force from wedge onto block: N = m (g cosθ - aWedge sinθ)
  const rawNormalN = m * (g * cosT - aWedge * sinT);

  let normalN = Math.max(0, rawNormalN);
  let fMaxN = mu * normalN;
  let frictionSignedN = 0; // + = up-slope, - = down-slope
  let accelAlong = 0;      // + = up-slope, - = down-slope
  let accelNormalRel = 0;  // + = away from slope along e_n
  let isDetached = false;
  let regime: InclineRegime = 'static';

  if (config.mode === 'fixed') {
    if (Math.abs(tanTheta - mu) < TAN_CRITICAL_EPS) {
      regime = 'critical-rest';
      frictionSignedN = gxN;
      accelAlong = 0;
    } else if (tanTheta < mu) {
      regime = 'static';
      frictionSignedN = gxN;
      accelAlong = 0;
    } else {
      regime = 'sliding-down';
      frictionSignedN = fMaxN;
      accelAlong = -g * (sinT - mu * cosT);
    }
  } else {
    // 'accelerating' mode
    if (aWedge >= aDetachCrit - ACCEL_CRITICAL_EPS) {
      isDetached = true;
      normalN = 0;
      fMaxN = 0;
      frictionSignedN = 0;

      if (Math.abs(aWedge - aDetachCrit) <= ACCEL_CRITICAL_EPS) {
        regime = 'critical-detach';
      } else {
        regime = 'detached';
      }

      // In wedge frame, free-falling block has relative acceleration (-aWedge, -g)
      // Project onto e_up = (cosθ, sinθ) and e_n = (-sinθ, cosθ):
      accelAlong = -aWedge * cosT - g * sinT;
      accelNormalRel = Math.max(0, aWedge * sinT - g * cosT);
    } else {
      // In contact with slope: N > 0
      // Net driving force down the slope (along e_down):
      // F_down = mg sinθ + m aWedge cosθ
      const fDownTendency = m * (g * sinT + aWedge * cosT);

      if (mu < 1e-4 && Math.abs(aWedge + aRestCrit) <= ACCEL_CRITICAL_EPS) {
        // Classic smooth incline relative-rest critical condition: aWedge = -g tanθ
        regime = 'critical-rest';
        frictionSignedN = 0;
        accelAlong = 0;
      } else if (Math.abs(fDownTendency) <= fMaxN + 1e-6) {
        regime =
          Math.abs(Math.abs(fDownTendency) - fMaxN) < 0.08 * Math.max(weightN, 1) &&
          fMaxN > 0.05
            ? 'critical-rest'
            : 'static';
        // Static friction opposes tendency (if tendency is down +, friction is up +)
        frictionSignedN = fDownTendency;
        accelAlong = 0;
      } else if (fDownTendency > fMaxN) {
        regime = 'sliding-down';
        frictionSignedN = fMaxN;
        accelAlong = -(fDownTendency - fMaxN) / m;
      } else {
        regime = 'sliding-up';
        frictionSignedN = -fMaxN;
        accelAlong = (-fDownTendency - fMaxN) / m;
      }
    }
  }

  // Time-domain trajectory in wedge frame
  let posAlongM = config.startPosM;
  let normalSepM = 0;
  let velAlong = 0;
  let hitStop = false;

  if (isDetached) {
    // Relative displacement during free fall away from the accelerating wedge
    const rawPos = config.startPosM + 0.5 * accelAlong * t * t;
    const rawSep = 0.5 * accelNormalRel * t * t;
    const rawVel = accelAlong * t;

    // Height of block center above hinge level: y_rel = posAlong * sinθ + normalSep * cosθ
    // Stop cleanly when block descends to base floor level (y_rel >= 0.25)
    const y0 = config.startPosM * sinT;
    const yFloor = 0.28;
    const tFloor = y0 > yFloor ? Math.sqrt((2 * (y0 - yFloor)) / g) : 0;

    if (t >= tFloor && tFloor > 0) {
      posAlongM = Math.max(
        BLOCK_MIN_POS_M - 0.35,
        config.startPosM + 0.5 * accelAlong * tFloor * tFloor
      );
      normalSepM = Math.min(2.6, 0.5 * accelNormalRel * tFloor * tFloor);
      velAlong = 0;
      hitStop = true;
    } else {
      posAlongM = Math.max(BLOCK_MIN_POS_M - 0.35, rawPos);
      normalSepM = Math.min(2.6, rawSep);
      velAlong = rawVel;
    }
  } else if (Math.abs(accelAlong) > 1e-6) {
    const rawPos = config.startPosM + 0.5 * accelAlong * t * t;
    if (accelAlong < 0 && rawPos <= BLOCK_MIN_POS_M) {
      posAlongM = BLOCK_MIN_POS_M;
      velAlong = 0;
      hitStop = true;
    } else if (accelAlong > 0 && rawPos >= BLOCK_MAX_POS_M) {
      posAlongM = BLOCK_MAX_POS_M;
      velAlong = 0;
      hitStop = true;
    } else {
      posAlongM = rawPos;
      velAlong = accelAlong * t;
    }
  }

  const speedRel = isDetached && !hitStop
    ? Math.hypot(velAlong, accelNormalRel * t)
    : Math.abs(velAlong);

  // Smoothly bounded visual horizontal shift for the wedge on its linear track
  // so students see clear acceleration direction without the apparatus flying off screen
  const rawWedgeDisp = 0.5 * aWedge * t * t;
  const wedgeVisualOffsetX =
    config.mode === 'accelerating'
      ? Math.tanh(rawWedgeDisp / 4.2) * 1.45
      : 0;

  return {
    t,
    posAlongM,
    normalSepM,
    velAlong,
    speedRel,
    accelAlong,
    accelNormalRel,
    weightN,
    gxN,
    gyN,
    normalN,
    frictionSignedN,
    frictionMagN: Math.abs(frictionSignedN),
    fMaxN,
    thetaCritDeg,
    tanTheta,
    aDetachCrit,
    aRestCrit,
    isDetached,
    hitStop,
    regime,
    wedgeVisualOffsetX,
  };
}
