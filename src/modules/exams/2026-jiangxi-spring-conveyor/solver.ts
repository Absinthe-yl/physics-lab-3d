import {
  BlockAPhase,
  BlockBPhase,
  BounceEvent,
  ExamParams,
  KeyMoment,
  SimulationState,
  SolvedExamSummary,
} from './types';

/**
 * Exact analytical solver for 2026 江西名校联盟高三教学质量监测卷（一）第15题.
 *
 * Coordinate system (physical meters):
 * - X = 0        : Left edge of elevated platform (flush with right edge of conveyor belt)
 * - X = L        : Right edge of elevated platform (L = 0.289 m for default exam parameters)
 * - X < 0        : Conveyor belt (moving rightward at v0 = omega * r)
 * - X > L        : Drop zone & horizontal ground
 * - Y = 0        : Horizontal ground surface
 * - Y = H        : Elevated platform & conveyor top surface (H = 0.8 m)
 */

interface InternalSpringData {
  k: number;
  omegaS: number;
  sEq: number;
  deltaX0: number;
  tSpring: number;
  x1: number;
  x2: number;
  L: number;
  va: number;
  vb: number;
  fShared: number;
}

/**
 * Solves exact spring release kinematics.
 * Under the exam condition mu1*m1*g == mu2*m2*g (= 5 N), net external force is strictly zero,
 * momentum is conserved at every instant, and relative extension s(t) = x1 + x2 follows exact SHM.
 *
 * Notice the exam fixes the compressed spring displacement deltaX0 = 0.24 m (so L = 0.289 m),
 * and for Ep = 4.2 J this uniquely determines k = 2*Ep / deltaX0^2 = 145.8333 N/m, yielding
 * exact va = 2.0 m/s, vb = 1.0 m/s. When user adjusts Ep, we keep the spring's physical natural
 * length L = 0.289 m (deltaX0 = 0.24 m) constant and scale spring stiffness k = 2*Ep / deltaX0^2
 * so Ep changes the launch velocities smoothly and intuitively while keeping platform geometry fixed.
 */
function solveSpringRelease(params: ExamParams): InternalSpringData {
  const { m1, m2, l, mu1, mu2, Ep, g } = params;
  const f1 = mu1 * m1 * g;
  const f2 = mu2 * m2 * g;
  const fShared = 0.5 * (f1 + f2);

  // Natural extension from compressed state (0.24 m for default exam: x1 = 0.16 m, x2 = 0.08 m)
  const deltaX0 = 0.24;
  const x1 = (m2 / (m1 + m2)) * deltaX0;
  const x2 = (m1 / (m1 + m2)) * deltaX0;
  const L = l + deltaX0;

  // Friction dissipation during expansion
  const qFric = f1 * x1 + f2 * x2;
  const k = (2 * Ep) / (deltaX0 * deltaX0);
  const mRed = (m1 * m2) / (m1 + m2);
  const omegaS = Math.sqrt(k / mRed);
  const sEq = deltaX0 - fShared / k;

  // Ensure sufficient Ep to overcome friction and fully expand
  const usableEk = Math.max(0.05, Ep - qFric);
  const sDotFinal = Math.sqrt((2 * usableEk) / mRed);
  const va = (m2 / (m1 + m2)) * sDotFinal;
  const vb = (m1 / (m1 + m2)) * sDotFinal;

  // Exact SHM time to reach s = deltaX0
  const cosVal = Math.max(-1, Math.min(1, 1 - deltaX0 / Math.max(sEq, deltaX0 * 0.501)));
  const tSpring = Math.acos(cosVal) / omegaS;

  return { k, omegaS, sEq, deltaX0, tSpring, x1, x2, L, va, vb, fShared };
}

export class ExamPhysicsSolver {
  public readonly params: ExamParams;
  public readonly summary: SolvedExamSummary;
  private readonly spr: InternalSpringData;

  constructor(params: ExamParams) {
    this.params = { ...params };
    this.spr = solveSpringRelease(this.params);
    this.summary = this.computeSummary();
  }

  private computeSummary(): SolvedExamSummary {
    const { H, r, mu1, mu3, omega, restitution, g } = this.params;
    const { k, deltaX0, x1, x2, L, tSpring, va, vb } = this.spr;
    const v0 = omega * r;
    const aFric = mu1 * g;

    // --- Block a timeline ---
    const dtDecel = va / aFric;
    const tATurn = tSpring + dtDecel;
    const aMaxBeltDist = (va * va) / (2 * aFric);

    let tASync: number;
    let tAReturn: number;
    let vReturn: number;

    if (v0 < va) {
      // Accelerates from 0 to v0 before reaching X = 0, then rides belt at v0
      const dtAccel = v0 / aFric;
      const distAccel = (v0 * v0) / (2 * aFric);
      const distSync = Math.max(0, aMaxBeltDist - distAccel);
      tASync = tATurn + dtAccel;
      tAReturn = tASync + distSync / Math.max(v0, 1e-6);
      vReturn = v0;
    } else {
      // Belt is faster than va: a accelerates all the way back to X = 0 with exit speed = va
      const dtBack = Math.sqrt((2 * aMaxBeltDist) / aFric);
      tASync = tATurn + dtBack;
      tAReturn = tASync;
      vReturn = va;
    }

    const stopDistOnPlatform = (vReturn * vReturn) / (2 * aFric);
    const aOvershoot = stopDistOnPlatform > L + 1e-4;
    let tAStop: number;
    let aFinalX: number;

    if (!aOvershoot) {
      tAStop = tAReturn + vReturn / aFric;
      aFinalX = Math.min(L, stopDistOnPlatform);
    } else {
      // Reaches right edge X = L with residual speed vEdge > 0, then drops
      const vEdge = Math.sqrt(Math.max(0, vReturn * vReturn - 2 * aFric * L));
      const dtPlat = (vReturn - vEdge) / aFric;
      const dtFall = Math.sqrt((2 * H) / g);
      tAStop = tAReturn + dtPlat + dtFall;
      aFinalX = L + vEdge * dtFall;
    }

    // --- Block b timeline ---
    const tDrop = Math.sqrt((2 * H) / g);
    const d1 = vb * tDrop;
    const vyLand0 = g * tDrop;

    const bounces: BounceEvent[] = [];
    let curT = tSpring + tDrop;
    let curD = d1;
    let curVx = vb;
    let curVyDown = vyLand0;
    let tBHorizStop = curT;
    let horizStopped = false;

    for (let i = 0; i < 14; i++) {
      const vyAfter = curVyDown * restitution;
      if (vyAfter < 0.015) {
        break;
      }
      const maxDeltaVx = mu3 * (curVyDown + vyAfter);
      const vxAfter = Math.max(0, curVx - maxDeltaVx);
      const nextPeakHeight = (vyAfter * vyAfter) / (2 * g);
      const nextFlightTime = (2 * vyAfter) / g;
      const nextDeltaX = vxAfter * nextFlightTime;

      bounces.push({
        index: i + 1,
        time: curT,
        dFromEdge: curD,
        vyBefore: curVyDown,
        vyAfter,
        vxBefore: curVx,
        vxAfter,
        maxDeltaVx,
        nextPeakHeight,
        nextFlightTime,
        nextDeltaX,
      });

      if (!horizStopped && vxAfter <= 1e-6) {
        tBHorizStop = curT;
        horizStopped = true;
      }

      curT += nextFlightTime;
      curD += nextDeltaX;
      curVx = vxAfter;
      curVyDown = vyAfter;
    }

    const d0 = curD;
    const tBFullStop = curT;
    const totalDuration = Math.max(tAStop, tBFullStop) + 0.18;

    const b1Time = bounces[0]?.time ?? tSpring + tDrop;
    const b2Time = bounces[1]?.time ?? b1Time;
    const b3Time = bounces[2]?.time ?? tBHorizStop;

    const keyMoments: KeyMoment[] = [
      { id: 'start', label: '烧断细线', subQuestion: 1, time: 0, camera: 'platform' },
      { id: 'release', label: '弹簧原长分离', subQuestion: 1, time: tSpring, camera: 'platform' },
      { id: 'impact1', label: 'b 首次碰地 / a 停于传送带', subQuestion: 1, time: b1Time, camera: 'overview' },
      { id: 'sync', label: 'a 与传送带共速', subQuestion: 2, time: tASync, camera: 'conveyor' },
      { id: 'impact2', label: 'b 第2次碰地', subQuestion: 3, time: b2Time, camera: 'bounce' },
      { id: 'impact3', label: 'b 第3次碰地水平停', subQuestion: 3, time: b3Time, camera: 'bounce' },
      { id: 'a-stop', label: 'a 恰停高台右端', subQuestion: 2, time: tAStop, camera: 'platform' },
    ];

    return {
      k,
      deltaX0,
      x1,
      x2,
      L,
      tSpring,
      va,
      vb,
      v0,
      tATurn,
      aMaxBeltDist,
      tASync,
      tAReturn,
      tAStop,
      aFinalX,
      aOvershoot,
      tDrop,
      d1,
      bounces,
      d0,
      tBHorizStop,
      tBFullStop,
      totalDuration,
      keyMoments,
    };
  }

  public sample(rawT: number): SimulationState {
    const t = Math.max(0, Math.min(rawT, this.summary.totalDuration));
    const { H, m1, m2, l, r, mu1, mu2, g } = this.params;
    const { k, omegaS, sEq, deltaX0, tSpring, x1, L, va, vb } = this.spr;
    const { v0, tATurn, aMaxBeltDist, tASync, tAReturn, tAStop, aOvershoot, bounces } = this.summary;
    const aFric = mu1 * g;

    const beltTravel = v0 * t;
    const rollerAngle = beltTravel / r;

    // 1. Spring state
    const stringIntact = t <= 1e-5;
    const springActive = t <= tSpring + 1e-6;
    let springLength = L;
    let springForce = 0;

    // 2. Block a state
    let ax = x1;
    let ay = H;
    let avx = 0;
    let avy = 0;
    let aFriction = 0;
    let aPhase: BlockAPhase = 'spring';
    let aPhaseLabel = '弹簧弹开';

    if (t <= tSpring) {
      const s = Math.min(deltaX0, sEq * (1 - Math.cos(omegaS * t)));
      const sDot = sEq * omegaS * Math.sin(omegaS * t);
      const dispA = (m2 / (m1 + m2)) * s;
      ax = x1 - dispA;
      avx = -(m2 / (m1 + m2)) * sDot;
      springLength = l + s;
      springForce = Math.max(0, k * (deltaX0 - s));
      aFriction = t > 1e-5 ? mu1 * m1 * g : 0; // Rightward resisting leftward motion
      aPhase = 'spring';
      aPhaseLabel = t <= 1e-5 ? '压缩静止' : '弹簧弹开';
    } else if (t <= tATurn) {
      const dt = t - tSpring;
      ax = -va * dt + 0.5 * aFric * dt * dt;
      avx = -va + aFric * dt;
      aFriction = mu1 * m1 * g; // Rightward
      aPhase = 'belt-decel';
      aPhaseLabel = '传送带向左减速';
    } else if (t <= tASync) {
      const dt = t - tATurn;
      ax = -aMaxBeltDist + 0.5 * aFric * dt * dt;
      avx = aFric * dt;
      aFriction = mu1 * m1 * g; // Rightward
      aPhase = 'belt-accel';
      aPhaseLabel = '传送带向右加速';
    } else if (t <= tAReturn) {
      const dt = t - tASync;
      const distAccel = (v0 * v0) / (2 * aFric);
      ax = -aMaxBeltDist + distAccel + v0 * dt;
      avx = v0;
      aFriction = 0;
      aPhase = 'belt-sync';
      aPhaseLabel = '与传送带共速返回';
    } else if (!aOvershoot) {
      const vReturn = Math.min(v0, va);
      if (t <= tAStop) {
        const dt = t - tAReturn;
        ax = vReturn * dt - 0.5 * aFric * dt * dt;
        avx = Math.max(0, vReturn - aFric * dt);
        aFriction = -mu1 * m1 * g; // Leftward opposing rightward motion on platform
        aPhase = 'platform-decel';
        aPhaseLabel = '高台向右减速';
      } else {
        ax = this.summary.aFinalX;
        avx = 0;
        aFriction = 0;
        aPhase = 'stopped';
        aPhaseLabel = Math.abs(ax - L) < 0.005 ? '恰停高台右端' : '停在高台上';
      }
    } else {
      const vReturn = Math.min(v0, va);
      const vEdge = Math.sqrt(Math.max(0, vReturn * vReturn - 2 * aFric * L));
      const dtPlat = (vReturn - vEdge) / aFric;
      const tEdge = tAReturn + dtPlat;
      if (t <= tEdge) {
        const dt = t - tAReturn;
        ax = vReturn * dt - 0.5 * aFric * dt * dt;
        avx = vReturn - aFric * dt;
        aFriction = -mu1 * m1 * g;
        aPhase = 'platform-decel';
        aPhaseLabel = '高台向右减速';
      } else if (t <= tAStop) {
        const dt = t - tEdge;
        ax = L + vEdge * dt;
        ay = Math.max(0, H - 0.5 * g * dt * dt);
        avx = vEdge;
        avy = -g * dt;
        aFriction = 0;
        aPhase = 'overshoot-fall';
        aPhaseLabel = '冲出高台平抛';
      } else {
        ax = this.summary.aFinalX;
        ay = 0;
        avx = 0;
        avy = 0;
        aFriction = 0;
        aPhase = 'stopped';
        aPhaseLabel = '落至地面';
      }
    }

    // 3. Block b state
    let bx = L - this.spr.x2;
    let by = H;
    let bvx = 0;
    let bvy = 0;
    let bFriction = 0;
    let bPhase: BlockBPhase = 'spring';
    let bPhaseLabel = '弹簧弹开';
    let impactsDone = 0;
    let impactFlash = 0;
    let lastImpactIndex = -1;

    const firstImpactTime = tSpring + this.summary.tDrop;

    if (t <= tSpring) {
      const s = Math.min(deltaX0, sEq * (1 - Math.cos(omegaS * t)));
      const sDot = sEq * omegaS * Math.sin(omegaS * t);
      const dispB = (m1 / (m1 + m2)) * s;
      bx = L - this.spr.x2 + dispB;
      by = H;
      bvx = (m1 / (m1 + m2)) * sDot;
      bvy = 0;
      bFriction = t > 1e-5 ? -mu2 * m2 * g : 0; // Leftward resisting rightward motion
      bPhase = 'spring';
      bPhaseLabel = t <= 1e-5 ? '压缩静止' : '弹簧弹开';
    } else if (t < firstImpactTime) {
      const dt = t - tSpring;
      bx = L + vb * dt;
      by = Math.max(0, H - 0.5 * g * dt * dt);
      bvx = vb;
      bvy = -g * dt;
      bPhase = 'projectile';
      bPhaseLabel = '离开高台平抛';
    } else {
      // Find active bounce interval
      let activeIdx = -1;
      for (let i = 0; i < bounces.length; i++) {
        const ev = bounces[i];
        if (t >= ev.time) {
          impactsDone = i + 1;
          lastImpactIndex = i;
          const dtSinceHit = t - ev.time;
          if (dtSinceHit < 0.08) {
            impactFlash = Math.max(impactFlash, 1 - dtSinceHit / 0.08);
          }
          if (dtSinceHit < ev.nextFlightTime) {
            activeIdx = i;
            break;
          }
        }
      }

      if (activeIdx >= 0) {
        const ev = bounces[activeIdx];
        const dt = t - ev.time;
        bx = L + ev.dFromEdge + ev.vxAfter * dt;
        by = Math.max(0, ev.vyAfter * dt - 0.5 * g * dt * dt);
        bvx = ev.vxAfter;
        bvy = ev.vyAfter - g * dt;
        if (ev.vxAfter > 1e-5) {
          bPhase = 'bounce-arc';
          bPhaseLabel = `第${ev.index}次弹跳`;
        } else {
          bPhase = 'vertical-bounce';
          bPhaseLabel = '原地竖直弹跳';
        }
      } else {
        bx = L + this.summary.d0;
        by = 0;
        bvx = 0;
        bvy = 0;
        bPhase = 'stopped';
        bPhaseLabel = '静止于地面';
      }
    }

    const bDistFromEdge = Math.max(0, bx - L);

    return {
      t,
      springActive,
      stringIntact,
      springLength,
      springForce,
      ax,
      ay,
      avx,
      avy,
      aFriction,
      aPhase,
      aPhaseLabel,
      bx,
      by,
      bvx,
      bvy,
      bDistFromEdge,
      bFriction,
      bPhase,
      bPhaseLabel,
      impactsDone,
      impactFlash,
      lastImpactIndex,
      beltTravel,
      rollerAngle,
    };
  }

  /**
   * Generates dense sample points for v-t charts and 3D trajectory curves.
   */
  public sampleCurve(numPoints = 220): SimulationState[] {
    const pts: SimulationState[] = [];
    const dur = this.summary.totalDuration;
    for (let i = 0; i <= numPoints; i++) {
      pts.push(this.sample((i / numPoints) * dur));
    }
    return pts;
  }
}
