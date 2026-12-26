import {
  CONVEYOR_MAX_S_M,
  CONVEYOR_MIN_S_M,
  CONVEYOR_START_S_M,
  ConveyorMotionPhase,
  ConveyorSimulationState,
  ConveyorSummary,
  InclinedConveyorConfig,
} from './types';

const EPS = 1e-6;

/**
 * Computes exact analytical kinematics, phase transitions, and total duration
 * for a block on an inclined upward-moving conveyor belt.
 * Upward along the incline is the positive axis.
 */
export function computeConveyorSummary(
  config: InclinedConveyorConfig
): ConveyorSummary {
  const thetaRad = (config.angleDeg * Math.PI) / 180;
  const sinT = Math.sin(thetaRad);
  const cosT = Math.cos(thetaRad);
  const { massKg: m, gravity: g, mu, beltSpeed: vBelt, initialVelocity: v0 } = config;

  const normalForceN = m * g * cosT;
  const kineticFrictionN = mu * normalForceN;
  const gravityAlongN = m * g * sinT;
  const slipAccel = g * (mu * cosT - sinT);
  const canAccelerateUp = slipAccel > EPS;

  const s0 = CONVEYOR_START_S_M;

  // Determine exact exit time or sync time
  let tTurn: number | null = null;
  let tSync: number | null = null;
  let totalDuration = 4.6;

  if (Math.abs(vBelt - v0) <= EPS) {
    // Already synced at t = 0
    if (mu * cosT >= sinT - EPS) {
      tSync = 0;
      const tTop = (CONVEYOR_MAX_S_M - s0) / Math.max(vBelt, 0.1);
      totalDuration = Math.min(tTop, 3.6);
    } else {
      // Static friction insufficient -> immediately slips downward with a < 0
      const disc = v0 * v0 - 2 * slipAccel * (s0 - CONVEYOR_MIN_S_M);
      const tBot = disc >= 0 ? (-v0 - Math.sqrt(disc)) / slipAccel : 4.0;
      totalDuration = Math.max(0.2, Math.min(tBot, 5.5));
    }
  } else if (canAccelerateUp) {
    // a > 0: block accelerates upward until reaching v_belt
    const rawTSync = (vBelt - v0) / slipAccel;
    const rawTTurn = v0 < -EPS ? -v0 / slipAccel : null;

    // Check if block hits lower boundary before turning around
    let exitedBottomBeforeTurn = false;
    if (rawTTurn !== null) {
      const sAtTurn = s0 + v0 * rawTTurn + 0.5 * slipAccel * rawTTurn * rawTTurn;
      if (sAtTurn <= CONVEYOR_MIN_S_M + EPS) {
        exitedBottomBeforeTurn = true;
        const disc = Math.max(0, v0 * v0 - 2 * slipAccel * (s0 - CONVEYOR_MIN_S_M));
        const tBot = (-v0 - Math.sqrt(disc)) / slipAccel;
        totalDuration = Math.max(0.2, tBot);
      } else {
        tTurn = rawTTurn;
      }
    }

    if (!exitedBottomBeforeTurn) {
      const sAtSync = s0 + v0 * rawTSync + 0.5 * slipAccel * rawTSync * rawTSync;
      if (sAtSync >= CONVEYOR_MAX_S_M - EPS) {
        // Exits upper end before syncing
        const disc = Math.max(0, v0 * v0 + 2 * slipAccel * (CONVEYOR_MAX_S_M - s0));
        const tTop = (-v0 + Math.sqrt(disc)) / slipAccel;
        totalDuration = Math.max(0.2, tTop);
        if (tTurn !== null && tTurn >= totalDuration) {
          tTurn = null;
        }
      } else {
        tSync = rawTSync;
        const tTop = rawTSync + (CONVEYOR_MAX_S_M - sAtSync) / Math.max(vBelt, 0.1);
        totalDuration = Math.min(tTop, rawTSync + 1.6);
      }
    }
  } else if (slipAccel < -EPS) {
    // a < 0 (μ < tanθ): block slides downward continuously without ever syncing
    const disc = Math.max(0, v0 * v0 - 2 * slipAccel * (s0 - CONVEYOR_MIN_S_M));
    const tBot = (-v0 - Math.sqrt(disc)) / slipAccel;
    if (v0 > EPS) {
      const rawTTurn = -v0 / slipAccel;
      const sPeak = s0 + v0 * rawTTurn + 0.5 * slipAccel * rawTTurn * rawTTurn;
      if (sPeak >= CONVEYOR_MAX_S_M - EPS) {
        const discTop = Math.max(0, v0 * v0 + 2 * slipAccel * (CONVEYOR_MAX_S_M - s0));
        totalDuration = Math.max(0.2, (-v0 - Math.sqrt(discTop)) / slipAccel);
      } else {
        tTurn = rawTTurn < tBot ? rawTTurn : null;
        totalDuration = Math.max(0.2, Math.min(tBot, 5.5));
      }
    } else {
      totalDuration = Math.max(0.2, Math.min(tBot, 5.5));
    }
  } else {
    // a ≈ 0 (μ ≈ tanθ): uniform velocity v₀ while belt moves at v_belt
    if (v0 < -EPS) {
      totalDuration = Math.max(0.2, Math.min((CONVEYOR_MIN_S_M - s0) / v0, 5.5));
    } else if (v0 > EPS) {
      totalDuration = Math.max(0.2, Math.min((CONVEYOR_MAX_S_M - s0) / v0, 5.5));
    } else {
      totalDuration = 4.0;
    }
  }

  const endState = sampleConveyorStateInternal(config, {
    thetaRad,
    kineticFrictionN,
    gravityAlongN,
    normalForceN,
    slipAccel,
    canAccelerateUp,
    tTurn,
    tSync,
    totalDuration,
    maxScratchM: 0,
    s0,
  }, totalDuration);

  return {
    thetaRad,
    kineticFrictionN,
    gravityAlongN,
    normalForceN,
    slipAccel,
    canAccelerateUp,
    tTurn,
    tSync,
    totalDuration,
    maxScratchM: endState.scratchLenM,
    s0,
  };
}

function sampleConveyorStateInternal(
  config: InclinedConveyorConfig,
  summary: ConveyorSummary,
  rawT: number
): ConveyorSimulationState {
  const t = Math.max(0, Math.min(summary.totalDuration, rawT));
  const { massKg: m, gravity: g, beltSpeed: vBelt, initialVelocity: v0 } = config;
  const {
    thetaRad,
    kineticFrictionN: fk,
    gravityAlongN,
    normalForceN,
    slipAccel: a,
    tSync,
    s0,
  } = summary;

  const sinT = Math.sin(thetaRad);
  const weightN = m * g;
  const beltTravelM = vBelt * t;

  let blockDispM: number;
  let velocity: number;
  let acceleration: number;
  let frictionN: number;
  let isSlipping: boolean;
  let scratchLenM: number;
  let phase: ConveyorMotionPhase;
  let motorWorkJ: number;

  if (tSync !== null && t > tSync) {
    // Uniform co-motion after syncing
    const dispAtSync = v0 * tSync + 0.5 * a * tSync * tSync;
    const dtSync = t - tSync;
    const syncDisp = vBelt * dtSync;

    blockDispM = dispAtSync + syncDisp;
    velocity = vBelt;
    acceleration = 0;
    frictionN = gravityAlongN; // Static friction balances mg sinθ
    isSlipping = false;
    scratchLenM = Math.max(0, vBelt * tSync - dispAtSync);
    phase = 'synced';
    // Exact motor work: f_k * (v_belt * t_sync) + (mg sinθ) * syncDisp
    motorWorkJ = fk * (vBelt * tSync) + gravityAlongN * syncDisp;
  } else {
    // Slipping phase (v <= v_belt)
    blockDispM = v0 * t + 0.5 * a * t * t;
    velocity = v0 + a * t;
    const syncedAtExactBoundary = tSync !== null && Math.abs(t - tSync) <= EPS;
    acceleration = syncedAtExactBoundary ? 0 : a;
    frictionN = syncedAtExactBoundary ? gravityAlongN : fk;
    isSlipping = !syncedAtExactBoundary;
    scratchLenM = Math.max(0, beltTravelM - blockDispM);
    motorWorkJ = fk * beltTravelM;

    if (syncedAtExactBoundary) {
      phase = 'synced';
    } else if (a > EPS) {
      phase = velocity < -EPS ? 'decel_down' : 'accel_up';
    } else if (a < -EPS) {
      phase = 'sliding_down';
    } else {
      phase = 'uniform_slip';
    }
  }

  const s = s0 + blockDispM;
  // Since v <= v_belt throughout slipping, scratch always lies strictly ahead (+s) of the block
  const scratchStartM = s;
  const scratchEndM = s + scratchLenM;

  const heatJ = fk * scratchLenM;
  const deltaEpJ = m * g * blockDispM * sinT;
  const deltaEkJ = 0.5 * m * (velocity * velocity - v0 * v0);

  return {
    t,
    s,
    blockDispM,
    beltTravelM,
    scratchLenM,
    scratchStartM,
    scratchEndM,
    velocity,
    acceleration,
    frictionN,
    normalForceN,
    weightN,
    isSlipping,
    phase,
    heatJ,
    deltaEpJ,
    deltaEkJ,
    motorWorkJ,
  };
}

export function sampleConveyorState(
  config: InclinedConveyorConfig,
  summary: ConveyorSummary,
  t: number
): ConveyorSimulationState {
  return sampleConveyorStateInternal(config, summary, t);
}

export function getPhaseLabel(phase: ConveyorMotionPhase): string {
  switch (phase) {
    case 'decel_down':
      return '向下减速';
    case 'accel_up':
      return '向上加速';
    case 'synced':
      return '匀速共速';
    case 'sliding_down':
      return '向下打滑';
    case 'uniform_slip':
      return '匀速滑行';
  }
}
