import {
  LeverConfig,
  LeverTelemetry,
  MAX_TILT_RAD,
  WEIGHT_MASS_KG,
} from './types';

export interface PhysicsState {
  theta: number;      // rad (+ = left down, right up)
  omega: number;      // rad/s
  leftSway: number;   // rad pendulum sway for left hanging weights
  leftSwayV: number;
  rightSway: number;  // rad pendulum sway for right hanging weights
  rightSwayV: number;
}

export const NUT_TORQUE_PER_MM = 0.22;

export function createInitialPhysicsState(): PhysicsState {
  return {
    theta: 0,
    omega: 0,
    leftSway: 0,
    leftSwayV: 0,
    rightSway: 0,
    rightSwayV: 0,
  };
}

export function computeTelemetry(
  config: LeverConfig,
  state: PhysicsState
): LeverTelemetry {
  const cosT = Math.cos(state.theta);
  const leftForceN = config.leftCount * WEIGHT_MASS_KG * config.gravity;
  const rightForceN = config.rightCount * WEIGHT_MASS_KG * config.gravity;
  const leftArmCm = config.leftDistCm * cosT;
  const rightArmCm = config.rightDistCm * cosT;
  const leftTorqueNcm = leftForceN * leftArmCm;
  const rightTorqueNcm = rightForceN * rightArmCm;
  const nutTorqueNcm =
    (config.leftNutMm - config.rightNutMm) * NUT_TORQUE_PER_MM * cosT;

  const thetaDeg = (state.theta * 180) / Math.PI;
  const nutBalanced = Math.abs(config.leftNutMm - config.rightNutMm) < 0.05;
  const netTorque = leftTorqueNcm - rightTorqueNcm + nutTorqueNcm;
  const isEmpty = config.leftCount === 0 && config.rightCount === 0;

  let status: LeverTelemetry['status'];
  if (Math.abs(netTorque) < 0.06 && Math.abs(thetaDeg) < 0.45) {
    status = 'balanced';
  } else if (isEmpty && !nutBalanced) {
    status = 'unleveled';
  } else if (netTorque > 0 || thetaDeg > 0.45) {
    status = 'left-down';
  } else {
    status = 'right-down';
  }

  return {
    thetaRad: state.theta,
    thetaDeg,
    omegaRad: state.omega,
    leftForceN,
    rightForceN,
    leftArmCm,
    rightArmCm,
    leftTorqueNcm,
    rightTorqueNcm,
    nutTorqueNcm,
    status,
  };
}

export function stepLeverPhysics(
  state: PhysicsState,
  config: LeverConfig,
  dt: number
): void {
  const clampedDt = Math.min(dt, 0.05);
  const substeps = 4;
  const h = clampedDt / substeps;

  const baseInertia = 26;
  const loadInertia =
    config.leftCount * 0.095 * config.leftDistCm * config.leftDistCm +
    config.rightCount * 0.095 * config.rightDistCm * config.rightDistCm;
  const I = baseInertia + loadInertia;

  const restoringK = 14.5;
  const dampingC = 15.5 + loadInertia * 0.14;

  const leftF = config.leftCount * WEIGHT_MASS_KG * config.gravity;
  const rightF = config.rightCount * WEIGHT_MASS_KG * config.gravity;
  const nutRaw = (config.leftNutMm - config.rightNutMm) * NUT_TORQUE_PER_MM;

  for (let i = 0; i < substeps; i++) {
    const cosT = Math.cos(state.theta);
    const sinT = Math.sin(state.theta);

    const driveTorque =
      (leftF * config.leftDistCm - rightF * config.rightDistCm + nutRaw) * cosT;
    const restoringTorque = -restoringK * sinT;
    const dampingTorque = -dampingC * state.omega;

    const alpha = (driveTorque * 5.2 + restoringTorque * 4.0 + dampingTorque) / I;

    state.omega += alpha * h;
    state.theta += state.omega * h;

    if (state.theta > MAX_TILT_RAD) {
      state.theta = MAX_TILT_RAD;
      if (state.omega > 0) state.omega *= -0.18;
    } else if (state.theta < -MAX_TILT_RAD) {
      state.theta = -MAX_TILT_RAD;
      if (state.omega < 0) state.omega *= -0.18;
    }

    const swayAccelL = -36 * state.leftSway - 6.8 * state.leftSwayV - alpha * 0.22;
    state.leftSwayV += swayAccelL * h;
    state.leftSway = Math.max(-0.18, Math.min(0.18, state.leftSway + state.leftSwayV * h));

    const swayAccelR = -36 * state.rightSway - 6.8 * state.rightSwayV - alpha * 0.22;
    state.rightSwayV += swayAccelR * h;
    state.rightSway = Math.max(-0.18, Math.min(0.18, state.rightSway + state.rightSwayV * h));
  }
}
