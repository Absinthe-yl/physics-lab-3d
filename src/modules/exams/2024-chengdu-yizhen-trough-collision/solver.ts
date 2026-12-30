import {
  CollisionEvent,
  GLineCrossingEvent,
  H_PHYS,
  OMEGA0_EXACT,
  SolvedTroughSummary,
  TroughExamParams,
  TroughSimState,
  V_B_LAND_EXACT,
} from './types';

const TABLE_STEPS = 2000;

interface PendulumTable {
  phi: Float64Array;
  omega: Float64Array;
}

let cachedTable: PendulumTable | null = null;

/**
 * Precomputes exact nonlinear pendulum motion phi'' = -omega0^2 sin(phi)
 * from phi(0) = -pi/2, phi'(0) = 0 over u in [0, 1] using 4th-order Runge-Kutta.
 * With omega0 = 2 * K(1/sqrt(2)), phi(1) = +pi/2 and phi'(1) = 0 to machine precision.
 */
function getPendulumTable(): PendulumTable {
  if (cachedTable) return cachedTable;

  const phi = new Float64Array(TABLE_STEPS + 1);
  const omega = new Float64Array(TABLE_STEPS + 1);
  const w2 = OMEGA0_EXACT * OMEGA0_EXACT;
  const dt = 1 / TABLE_STEPS;

  let p = -Math.PI / 2;
  let w = 0;
  phi[0] = p;
  omega[0] = w;

  for (let i = 0; i < TABLE_STEPS; i++) {
    const k1p = w;
    const k1w = -w2 * Math.sin(p);

    const p2 = p + 0.5 * dt * k1p;
    const w2v = w + 0.5 * dt * k1w;
    const k2p = w2v;
    const k2w = -w2 * Math.sin(p2);

    const p3 = p + 0.5 * dt * k2p;
    const w3v = w + 0.5 * dt * k2w;
    const k3p = w3v;
    const k3w = -w2 * Math.sin(p3);

    const p4 = p + dt * k3p;
    const w4v = w + dt * k3w;
    const k4p = w4v;
    const k4w = -w2 * Math.sin(p4);

    p += (dt / 6) * (k1p + 2 * k2p + 2 * k3p + k4p);
    w += (dt / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);

    phi[i + 1] = p;
    omega[i + 1] = w;
  }

  // Enforce exact endpoints
  phi[TABLE_STEPS] = Math.PI / 2;
  omega[TABLE_STEPS] = 0;

  cachedTable = { phi, omega };
  return cachedTable;
}

/**
 * Evaluates exact horizontal arc angle phi(t) and angular speed omega(t)
 * for any t >= 0 with zero drift via symmetric mirroring of [0, 1].
 */
export function sampleHorizontalArc(t: number): { phi: number; omega: number } {
  const table = getPendulumTable();
  const clamped = Math.max(0, t);
  const cycle = Math.floor(clamped);
  const u = clamped - cycle;

  const fIdx = u * TABLE_STEPS;
  const i0 = Math.min(TABLE_STEPS - 1, Math.floor(fIdx));
  const frac = fIdx - i0;

  const p0 = table.phi[i0] + (table.phi[i0 + 1] - table.phi[i0]) * frac;
  const w0 = table.omega[i0] + (table.omega[i0 + 1] - table.omega[i0]) * frac;

  if (cycle % 2 === 0) {
    return { phi: p0, omega: w0 };
  }
  return { phi: -p0, omega: -w0 };
}

/** Precomputed 5 exact collision events for Q3 */
const Q3_COLLISIONS: CollisionEvent[] = [1, 2, 3, 4, 5].map((k) => ({
  index: k,
  t: 2 * k - 1,
  y: 0.25 + 1.5 * (k - 1) * k,
  vyABefore: (3 * k - 2) / 2,
  vyBBefore: (3 * k - 1) / 2,
  vyAAfter: (3 * k - 1) / 2,
  vyBAfter: (3 * k - 2) / 2,
}));

/** Precomputed 5 exact G1G2 crossings for Q2 */
const Q2_G_CROSSINGS: GLineCrossingEvent[] = [1, 2, 3, 4, 5].map((k) => {
  const t = k - 0.5;
  return {
    index: k,
    t,
    y: 0.25 * t * t,
    vy: 0.5 * t,
  };
});

/** Exact landing times in Q3 after 5th collision at t = 9, y = 30.25 */
const T_LAND_A_Q3 = 9 + 2 * (Math.sqrt(58.75) - 7); // ≈ 10.3297097
const T_LAND_B_Q3 = 9 + (Math.sqrt(247) - 13) / 2; // ≈ 10.3581207

/**
 * Exact analytical + RK4-table solver for 2024级成都一诊 第15题.
 * Supports sub-questions (1), (2), and (3) with exact arbitrary-time seeking.
 */
export class TroughCollisionSolver {
  public readonly params: TroughExamParams;
  public readonly summary: SolvedTroughSummary;

  constructor(params: TroughExamParams) {
    this.params = { ...params };
    const mode = params.mode;

    if (mode === 'q1') {
      this.summary = {
        mode,
        totalDuration: 2.0,
        hasBallB: false,
        eyRatioLabel: 'Ey = Ey0 = mg / q',
        aVerticalLabel: 'a竖 = 0',
        collisions: [],
        gCrossings: Q2_G_CROSSINGS.slice(0, 2).map((c) => ({ ...c, y: 0, vy: 0 })),
        tLandA: Infinity,
        tLandB: Infinity,
        vBLand: 0,
      };
    } else if (mode === 'q2') {
      this.summary = {
        mode,
        totalDuration: 5.0,
        hasBallB: false,
        eyRatioLabel: 'Ey = ½ Ey0',
        aVerticalLabel: 'a竖 = g / 2',
        collisions: [],
        gCrossings: Q2_G_CROSSINGS,
        tLandA: Math.sqrt(4 * H_PHYS), // sqrt(160) ≈ 12.649
        tLandB: Infinity,
        vBLand: 0,
      };
    } else {
      this.summary = {
        mode,
        totalDuration: T_LAND_B_Q3,
        hasBallB: true,
        eyRatioLabel: 'Ey = ½ Ey0',
        aVerticalLabel: 'a甲 = g / 2，a乙 = g',
        collisions: Q3_COLLISIONS,
        gCrossings: Q2_G_CROSSINGS,
        tLandA: T_LAND_A_Q3,
        tLandB: T_LAND_B_Q3,
        vBLand: V_B_LAND_EXACT,
      };
    }
  }

  public sample(tRaw: number): TroughSimState {
    const mode = this.params.mode;
    const t = Math.max(0, Math.min(tRaw, this.summary.totalDuration));

    if (mode === 'q1') {
      const { phi, omega } = sampleHorizontalArc(t);
      const gCrossingsDone = (t >= 0.5 ? 1 : 0) + (t >= 1.5 ? 1 : 0);
      return {
        t,
        mode,
        phiA: phi,
        omegaA: omega,
        yA: 0,
        vyA: 0,
        landedA: false,
        hasBallB: false,
        yB: 0,
        vyB: 0,
        landedB: false,
        collisionsDone: 0,
        gCrossingsDone,
        activeCollisionIndex: 0,
        collisionFlash: 0,
        phaseLabel:
          t < 1.0
            ? '竖直平衡 沿 A₁G₁B₁ 向右滑行'
            : '竖直平衡 沿 B₁G₁A₁ 折返',
      };
    }

    if (mode === 'q2') {
      const { phi, omega } = sampleHorizontalArc(t);
      const yA = 0.25 * t * t;
      const vyA = 0.5 * t;
      let gCrossingsDone = 0;
      for (const c of Q2_G_CROSSINGS) {
        if (t >= c.t - 1e-4) gCrossingsDone = c.index;
      }
      const nearFifth = Math.abs(t - 4.5) < 0.08;
      return {
        t,
        mode,
        phiA: phi,
        omegaA: omega,
        yA,
        vyA,
        landedA: false,
        hasBallB: false,
        yB: 0,
        vyB: 0,
        landedB: false,
        collisionsDone: 0,
        gCrossingsDone,
        activeCollisionIndex: 0,
        collisionFlash: nearFifth ? 1 - Math.abs(t - 4.5) / 0.08 : 0,
        phaseLabel: nearFifth
          ? '第 5 次通过 G₁G₂ 连线'
          : `已通过 G₁G₂ ${gCrossingsDone} 次`,
      };
    }

    // Mode q3: exact piecewise analytical solution with 5 elastic collisions
    let yA = 0;
    let vyA = 0;
    let yB = -0.25;
    let vyB = 0;
    let landedA = false;
    let landedB = false;
    let collisionsDone = 0;

    if (t < 1) {
      yA = 0.25 * t * t;
      vyA = 0.5 * t;
      yB = -0.25 + 0.5 * t * t;
      vyB = t;
      collisionsDone = 0;
    } else if (t < 9) {
      // Interval k in {1, 2, 3, 4}: t in [2k - 1, 2k + 1)
      const k = Math.min(4, Math.floor((t + 1) / 2));
      const c = Q3_COLLISIONS[k - 1];
      const tau = t - c.t;
      yA = c.y + c.vyAAfter * tau + 0.25 * tau * tau;
      vyA = c.vyAAfter + 0.5 * tau;
      yB = c.y + c.vyBAfter * tau + 0.5 * tau * tau;
      vyB = c.vyBAfter + tau;
      collisionsDone = k;
    } else {
      // After 5th collision at t = 9, y = 30.25
      const c = Q3_COLLISIONS[4];
      collisionsDone = 5;

      if (t >= T_LAND_A_Q3) {
        yA = H_PHYS;
        vyA = 0;
        landedA = true;
      } else {
        const tauA = t - c.t;
        yA = c.y + c.vyAAfter * tauA + 0.25 * tauA * tauA;
        vyA = c.vyAAfter + 0.5 * tauA;
      }

      if (t >= T_LAND_B_Q3 - 1e-6) {
        yB = H_PHYS;
        vyB = V_B_LAND_EXACT; // report landing-instant speed
        landedB = true;
      } else {
        const tauB = t - c.t;
        yB = c.y + c.vyBAfter * tauB + 0.5 * tauB * tauB;
        vyB = c.vyBAfter + tauB;
      }
    }

    const tHorA = landedA ? T_LAND_A_Q3 : t;
    const { phi: phiA, omega: omegaA } = sampleHorizontalArc(tHorA);

    // Check active collision flash window
    let activeCollisionIndex = 0;
    let collisionFlash = 0;
    for (const c of Q3_COLLISIONS) {
      const dt = Math.abs(t - c.t);
      if (dt < 0.16) {
        activeCollisionIndex = c.index;
        collisionFlash = Math.max(0, 1 - dt / 0.16);
        break;
      }
    }

    let gCrossingsDone = 0;
    for (let k = 1; k <= 10; k++) {
      if (tHorA >= k - 0.5) gCrossingsDone = k;
    }

    let phaseLabel = '初次下落 同步趋近 B₁B₂';
    if (landedB) {
      phaseLabel = '乙球落地前瞬间 v乙 = √247 g t₀ / 2';
    } else if (activeCollisionIndex > 0) {
      phaseLabel = `第 ${activeCollisionIndex} 次弹性碰撞 竖直速度互换`;
    } else if (collisionsDone === 5) {
      phaseLabel = '第 5 碰结束 双球加速落向地面';
    } else if (collisionsDone > 0) {
      phaseLabel = `第 ${collisionsDone} 碰后 甲折返 2 t₀ 再遇乙`;
    }

    return {
      t,
      mode,
      phiA,
      omegaA: landedA ? 0 : omegaA,
      yA,
      vyA,
      landedA,
      hasBallB: true,
      yB,
      vyB,
      landedB,
      collisionsDone,
      gCrossingsDone,
      activeCollisionIndex,
      collisionFlash,
      phaseLabel,
    };
  }
}
