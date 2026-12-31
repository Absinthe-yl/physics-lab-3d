import {
  DiscType,
  DriveState,
  EddyConfig,
  EddyTelemetry,
  GRAVITY_MS2,
  MAGNET_MASS_KG,
  TUBE_LENGTH_M,
  TubeKind,
  TubeMagnetState,
} from './types';

/**
 * Calibrated damping coefficient k0 (N s / (m T^2)) for a closed copper tube.
 * At B = 0.80 T, sigma = 1.0: c = 2.55 * 0.64 = 1.632 N s/m
 * Terminal velocity vt = mg / c = 0.392 / 1.632 = 0.240 m/s (~4.2 s for 1.00 m fall)
 */
const CLOSED_TUBE_K0 = 2.55;
/** Slotted copper tube breaks the macroscopic circumferential loop; only tiny local eddies remain */
const SLOTTED_TUBE_RATIO = 0.035;

/**
 * Electromagnetic drive parameters for the U-magnet + aluminum disc apparatus.
 * Disc inertia I = 1.2e-4 kg m^2; steady-state ratio at B = 0.80 T:
 * Solid disc: kd * B^2 / (kd * B^2 + bAir) ~= 0.78
 * Slotted disc: 0.09 * kd * B^2 / (...) ~= 0.24
 */
const DISC_INERTIA_KGM2 = 1.2e-4;
const DRIVE_K0_NM_S_T2 = 2.2e-4;
const DRIVE_AIR_DAMPING_NM_S = 3.9e-5;
const SLOTTED_DISC_EFFICIENCY = 0.09;
const MAGNET_COAST_DAMPING = 1.15; // 1/s gentle bearing decay when auto-spin is off

export function getTubeDampingCoeff(
  kind: TubeKind,
  magneticFieldT: number,
  conductivityScale: number
): number {
  const b2 = magneticFieldT * magneticFieldT;
  if (kind === 'closedCopper') {
    return CLOSED_TUBE_K0 * b2 * conductivityScale;
  }
  if (kind === 'slottedCopper') {
    return CLOSED_TUBE_K0 * SLOTTED_TUBE_RATIO * b2 * conductivityScale;
  }
  return 0;
}

export function getTerminalVelocityMs(
  kind: TubeKind,
  magneticFieldT: number,
  conductivityScale: number
): number {
  const c = getTubeDampingCoeff(kind, magneticFieldT, conductivityScale);
  if (c <= 1e-6) return Infinity;
  return (MAGNET_MASS_KG * GRAVITY_MS2) / c;
}

export function createInitialTubeStates(config: EddyConfig): Record<TubeKind, TubeMagnetState> {
  const make = (kind: TubeKind): TubeMagnetState => ({
    kind,
    dropM: 0,
    velocityMs: 0,
    dampingForceN: 0,
    terminalSpeedMs: getTerminalVelocityMs(kind, config.magneticFieldT, config.conductivityScale),
    fallTimeS: 0,
    landed: false,
    dragging: false,
  });

  return {
    closedCopper: make('closedCopper'),
    slottedCopper: make('slottedCopper'),
    plastic: make('plastic'),
  };
}

export function computeDriveCoupling(
  magneticFieldT: number,
  conductivityScale: number,
  discType: DiscType
): { coupling: number; steadyRatio: number } {
  const eff = discType === 'solid' ? 1.0 : SLOTTED_DISC_EFFICIENCY;
  const coupling = DRIVE_K0_NM_S_T2 * magneticFieldT * magneticFieldT * conductivityScale * eff;
  const steadyRatio = coupling / (coupling + DRIVE_AIR_DAMPING_NM_S);
  return { coupling, steadyRatio };
}

export function createInitialDriveState(config: EddyConfig): DriveState {
  const { steadyRatio } = computeDriveCoupling(
    config.magneticFieldT,
    config.conductivityScale,
    config.discType
  );
  const initMagnetOmega = config.driveAutoSpin ? config.driveTargetOmega : 0;
  return {
    magnetAngleRad: 0,
    magnetOmegaRadS: initMagnetOmega,
    discAngleRad: 0,
    discOmegaRadS: initMagnetOmega * steadyRatio * 0.25,
    slipOmegaRadS: initMagnetOmega * (1 - steadyRatio * 0.25),
    driveTorqueMNm: 0,
    steadyRatio,
    draggingMagnet: false,
  };
}

/**
 * Exact exponential integrator for magnet falling inside a vertical tube under
 * gravity and linear electromagnetic damping F_damp = c * v.
 * Zero jitter, zero overshoot, and exact across any frame delta.
 */
export function stepTubeMagnet(
  state: TubeMagnetState,
  config: EddyConfig,
  dt: number
): void {
  const c = getTubeDampingCoeff(state.kind, config.magneticFieldT, config.conductivityScale);
  state.terminalSpeedMs = c <= 1e-6 ? Infinity : (MAGNET_MASS_KG * GRAVITY_MS2) / c;

  if (state.dragging) {
    state.dampingForceN = c * state.velocityMs;
    state.landed = state.dropM >= TUBE_LENGTH_M - 1e-4;
    return;
  }

  if (state.landed || dt <= 0) {
    state.velocityMs = 0;
    state.dampingForceN = 0;
    return;
  }

  const prevDrop = state.dropM;
  const prevV = state.velocityMs;
  let nextDrop: number;
  let nextV: number;

  if (c <= 1e-6) {
    nextDrop = prevDrop + prevV * dt + 0.5 * GRAVITY_MS2 * dt * dt;
    nextV = prevV + GRAVITY_MS2 * dt;
  } else {
    const tau = MAGNET_MASS_KG / c;
    const vt = GRAVITY_MS2 * tau;
    const expTerm = Math.exp(-dt / tau);
    nextV = vt + (prevV - vt) * expTerm;
    nextDrop = prevDrop + vt * dt + (prevV - vt) * tau * (1 - expTerm);
  }

  if (nextDrop >= TUBE_LENGTH_M) {
    // Interpolate landing time fraction for crisp chronometer readout
    const denom = Math.max(1e-6, nextDrop - prevDrop);
    const frac = Math.max(0, Math.min(1, (TUBE_LENGTH_M - prevDrop) / denom));
    state.fallTimeS += dt * frac;
    state.dropM = TUBE_LENGTH_M;
    state.velocityMs = 0;
    state.dampingForceN = 0;
    state.landed = true;
  } else {
    state.fallTimeS += dt;
    state.dropM = Math.max(0, nextDrop);
    state.velocityMs = nextV;
    state.dampingForceN = c * nextV;
    state.landed = false;
  }
}

/**
 * Exact exponential step for the electromagnetic drive aluminum disc:
 * I * d(omegaDisc)/dt = coupling * (omegaMagnet - omegaDisc) - bAir * omegaDisc
 */
export function stepDriveSystem(
  drive: DriveState,
  config: EddyConfig,
  dt: number
): void {
  const { coupling, steadyRatio } = computeDriveCoupling(
    config.magneticFieldT,
    config.conductivityScale,
    config.discType
  );
  drive.steadyRatio = steadyRatio;

  if (dt <= 0) return;

  if (!drive.draggingMagnet) {
    if (config.driveAutoSpin) {
      const target = config.driveTargetOmega;
      const alpha = 1 - Math.exp(-dt * 4.2);
      drive.magnetOmegaRadS += (target - drive.magnetOmegaRadS) * alpha;
    } else {
      drive.magnetOmegaRadS *= Math.exp(-dt * MAGNET_COAST_DAMPING);
      if (Math.abs(drive.magnetOmegaRadS) < 0.01) {
        drive.magnetOmegaRadS = 0;
      }
    }
    drive.magnetAngleRad += drive.magnetOmegaRadS * dt;
  }

  const totalDamp = coupling + DRIVE_AIR_DAMPING_NM_S;
  const omegaEq = (coupling / totalDamp) * drive.magnetOmegaRadS;
  const rate = totalDamp / DISC_INERTIA_KGM2;
  const expTerm = Math.exp(-rate * dt);

  drive.discOmegaRadS = omegaEq + (drive.discOmegaRadS - omegaEq) * expTerm;
  if (Math.abs(drive.discOmegaRadS) < 0.005 && Math.abs(drive.magnetOmegaRadS) < 0.01) {
    drive.discOmegaRadS = 0;
  }

  drive.discAngleRad += drive.discOmegaRadS * dt;
  drive.slipOmegaRadS = drive.magnetOmegaRadS - drive.discOmegaRadS;
  drive.driveTorqueMNm = coupling * drive.slipOmegaRadS * 1000;
}

export function buildTelemetrySnapshot(
  config: EddyConfig,
  tubes: Record<TubeKind, TubeMagnetState>,
  drive: DriveState
): EddyTelemetry {
  return {
    mode: config.mode,
    tubes: {
      closedCopper: { ...tubes.closedCopper },
      slottedCopper: { ...tubes.slottedCopper },
      plastic: { ...tubes.plastic },
    },
    drive: { ...drive },
    magnetWeightN: MAGNET_MASS_KG * GRAVITY_MS2,
  };
}
