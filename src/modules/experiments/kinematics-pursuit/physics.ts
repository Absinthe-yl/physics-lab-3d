import {
  CarState,
  PursuitConfig,
  PursuitEqualSpeedPoint,
  PursuitMeetPoint,
  PursuitSamplePoint,
  PursuitSolution,
  PursuitTelemetry,
  TRACK_LENGTH_M,
} from './types';

const EPS = 1e-6;

/**
 * 精确解析单车在任意时刻 t 的运动状态。
 * 严格处理延迟启动与刹车停稳（减速至 v = 0 后保持静止，绝不倒车）。
 */
export function evaluateCar(
  x0: number,
  v0: number,
  a: number,
  delay: number,
  t: number
): CarState {
  if (t < delay - EPS) {
    return { x: x0, v: 0, a: 0, stopped: false, waiting: true };
  }

  const tau = Math.max(0, t - delay);

  if (a < -EPS) {
    const tStop = v0 > EPS ? v0 / -a : 0;
    if (tau >= tStop - EPS) {
      const stopDisp = v0 > EPS ? (v0 * v0) / (2 * -a) : 0;
      return {
        x: x0 + stopDisp,
        v: 0,
        a: 0,
        stopped: true,
        waiting: false,
      };
    }
    return {
      x: x0 + v0 * tau + 0.5 * a * tau * tau,
      v: Math.max(0, v0 + a * tau),
      a,
      stopped: false,
      waiting: false,
    };
  }

  return {
    x: x0 + v0 * tau + 0.5 * a * tau * tau,
    v: v0 + a * tau,
    a,
    stopped: v0 <= EPS && Math.abs(a) <= EPS,
    waiting: false,
  };
}

function getStopTime(v0: number, a: number, delay: number): number | null {
  if (a < -EPS && v0 > EPS) {
    return delay + v0 / -a;
  }
  return null;
}

/**
 * 计算分段常加速度区间内的二次方程系数：
 * xA(t) - xB(t) = c2 * u^2 + c1 * u + c0，其中 u = t - tStart >= 0
 */
function solveIntervalRoots(
  c2: number,
  c1: number,
  c0: number,
  span: number
): number[] {
  const roots: number[] = [];
  if (Math.abs(c2) < 1e-9) {
    if (Math.abs(c1) > 1e-9) {
      const u = -c0 / c1;
      if (u >= -1e-5 && u <= span + 1e-5) {
        roots.push(Math.max(0, Math.min(span, u)));
      }
    }
    return roots;
  }

  const disc = c1 * c1 - 4 * c2 * c0;
  if (disc < -1e-6) return roots;
  const sqrtD = Math.sqrt(Math.max(0, disc));
  const candidates = [(-c1 - sqrtD) / (2 * c2), (-c1 + sqrtD) / (2 * c2)];
  for (const u of candidates) {
    if (u >= -1e-5 && u <= span + 1e-5) {
      roots.push(Math.max(0, Math.min(span, u)));
    }
  }
  return roots;
}

/**
 * 对完整追及过程进行分段精确解析，求取共速时刻、所有相遇点、停车点及采样曲线。
 */
export function solvePursuit(config: PursuitConfig): PursuitSolution {
  const xA0 = 0;
  const xB0 = config.initialGap;
  const tStopA = getStopTime(config.vA0, config.aA, config.delayA);
  const tStopB = getStopTime(config.vB0, config.aB, 0);

  // 先在较宽窗口内求取关键节点，再确定最适合展示的仿真时长
  const searchHorizon = 24;
  const rawBreaks = [0, config.delayA, searchHorizon];
  if (tStopA !== null && tStopA > 0 && tStopA < searchHorizon) rawBreaks.push(tStopA);
  if (tStopB !== null && tStopB > 0 && tStopB < searchHorizon) rawBreaks.push(tStopB);

  const breaks = Array.from(new Set(rawBreaks.map((v) => Math.max(0, v)))).sort(
    (a, b) => a - b
  );

  let equalSpeed: PursuitEqualSpeedPoint | null = null;
  const allMeets: PursuitMeetPoint[] = [];

  for (let i = 0; i < breaks.length - 1; i++) {
    const t0 = breaks[i];
    const t1 = breaks[i + 1];
    const span = t1 - t0;
    if (span < 1e-6) continue;

    // 使用区间中点稍微偏后一点的状态获取该段精确的常加速度
    const mid = t0 + span * 0.5;
    const sAStart = evaluateCar(xA0, config.vA0, config.aA, config.delayA, t0 + 1e-7);
    const sBStart = evaluateCar(xB0, config.vB0, config.aB, 0, t0 + 1e-7);
    const sAMid = evaluateCar(xA0, config.vA0, config.aA, config.delayA, mid);
    const sBMid = evaluateCar(xB0, config.vB0, config.aB, 0, mid);

    const aA = sAMid.a;
    const aB = sBMid.a;
    const vA = sAStart.v;
    const vB = sBStart.v;
    const xA = sAStart.x;
    const xB = sBStart.x;

    // 1. 解析共速时刻：vA + aA * u = vB + aB * u
    const dv = vA - vB;
    const da = aA - aB;
    if (!equalSpeed && Math.abs(da) > 1e-7) {
      const uEq = -dv / da;
      if (uEq >= -1e-5 && uEq <= span + 1e-5) {
        const tEq = t0 + Math.max(0, Math.min(span, uEq));
        if (tEq > 1e-4) {
          const stA = evaluateCar(xA0, config.vA0, config.aA, config.delayA, tEq);
          const stB = evaluateCar(xB0, config.vB0, config.aB, 0, tEq);
          const gap = stB.x - stA.x;
          let kind: PursuitEqualSpeedPoint['kind'] = 'equal';
          if (Math.abs(gap) < 0.08) {
            kind = 'tangent';
          } else if (da > 0) {
            // 之前 vA < vB（距离拉大），之后 vA > vB（距离缩小）=> 距离极大值
            kind = 'max-gap';
          } else {
            // 之前 vA > vB（距离缩小），之后 vA < vB（距离拉大）=> 距离极小值
            kind = 'min-gap';
          }
          equalSpeed = {
            t: tEq,
            v: stA.v,
            xA: stA.x,
            xB: stB.x,
            gap,
            kind,
          };
        }
      }
    }

    // 2. 解析相遇时刻：xA(t) - xB(t) = 0
    const c2 = 0.5 * (aA - aB);
    const c1 = vA - vB;
    const c0 = xA - xB;
    const roots = solveIntervalRoots(c2, c1, c0, span);
    for (const u of roots) {
      const tMeet = t0 + u;
      if (tMeet <= 1e-4 && Math.abs(config.initialGap) > 0.05) continue;
      if (allMeets.some((m) => Math.abs(m.t - tMeet) < 0.06)) continue;
      const stA = evaluateCar(xA0, config.vA0, config.aA, config.delayA, tMeet);
      allMeets.push({ t: tMeet, x: stA.x });
    }
  }

  allMeets.sort((a, b) => a.t - b.t);

  // 动态确定合理时长：既覆盖关键共速与相遇时刻，又尽量让两车在 0-100m 跑道内优雅演示
  let targetDuration = 10.0;
  if (equalSpeed && equalSpeed.t < 18) {
    targetDuration = Math.max(targetDuration, equalSpeed.t + 2.5);
  }
  const inTrackMeets = allMeets.filter((m) => m.x <= TRACK_LENGTH_M + 8);
  if (inTrackMeets.length > 0) {
    const lastMeet = inTrackMeets[inTrackMeets.length - 1];
    targetDuration = Math.max(targetDuration, lastMeet.t + 1.4);
  }
  if (tStopA !== null && tStopA < 16) {
    targetDuration = Math.max(targetDuration, tStopA + 1.5);
  }
  // 限制不要太长，避免两车早已冲出 100 m 刻度尺太远
  const duration = Math.min(16, Math.max(8, Number(targetDuration.toFixed(1))));

  // 过滤在仿真时长内的关键点
  const visibleMeets = allMeets.filter((m) => m.t <= duration + 1e-4);
  const visibleEqual =
    equalSpeed && equalSpeed.t <= duration + 1e-4 ? equalSpeed : null;

  // 计算临界初距（仅在存在追近后反向的共速极小值，如刹车防撞或匀速追匀加速时有明确教学意义）
  let criticalGap: number | null = null;
  if (visibleEqual && (visibleEqual.kind === 'min-gap' || visibleEqual.kind === 'tangent')) {
    const dispA = visibleEqual.xA - xA0;
    const dispB = visibleEqual.xB - xB0;
    const needed = dispA - dispB;
    if (needed > 0) {
      criticalGap = needed;
    }
  } else if (config.scenario === 'brake-avoid' && config.aA < -EPS && config.vB0 <= EPS) {
    // 追静止前车：临界安全距离 = A 车刹车总位移
    criticalGap = (config.vA0 * config.vA0) / (2 * -config.aA);
  }

  // 生成高密度曲线采样点（含精确关键点）
  const sampleCount = 160;
  const samples: PursuitSamplePoint[] = [];
  let minGap = Infinity;
  let maxGap = -Infinity;
  let maxSpeed = 10;
  let maxPos = TRACK_LENGTH_M;

  for (let i = 0; i <= sampleCount; i++) {
    const t = (i / sampleCount) * duration;
    const stA = evaluateCar(xA0, config.vA0, config.aA, config.delayA, t);
    const stB = evaluateCar(xB0, config.vB0, config.aB, 0, t);
    const gap = stB.x - stA.x;
    minGap = Math.min(minGap, gap);
    maxGap = Math.max(maxGap, gap);
    maxSpeed = Math.max(maxSpeed, stA.v, stB.v);
    maxPos = Math.max(maxPos, stA.x, stB.x);
    samples.push({ t, xA: stA.x, xB: stB.x, vA: stA.v, vB: stB.v, gap });
  }

  if (visibleEqual) {
    minGap = Math.min(minGap, visibleEqual.gap);
    maxGap = Math.max(maxGap, visibleEqual.gap);
  }
  if (visibleMeets.length > 0) {
    minGap = Math.min(minGap, 0);
  }

  return {
    duration,
    tStopA: tStopA !== null && tStopA <= duration + 0.01 ? tStopA : null,
    tStopB: tStopB !== null && tStopB <= duration + 0.01 ? tStopB : null,
    equalSpeed: visibleEqual,
    meetPoints: visibleMeets,
    minGap,
    maxGap,
    criticalGap,
    maxSpeed: Math.ceil(Math.max(maxSpeed * 1.15, 12) / 2) * 2,
    maxPos: Math.ceil(Math.max(maxPos * 1.08, TRACK_LENGTH_M) / 20) * 20,
    samples,
  };
}

export function samplePursuitAt(
  config: PursuitConfig,
  solution: PursuitSolution,
  t: number,
  playing: boolean
): PursuitTelemetry {
  const clampedT = Math.max(0, Math.min(solution.duration, t));
  const carA = evaluateCar(0, config.vA0, config.aA, config.delayA, clampedT);
  const carB = evaluateCar(config.initialGap, config.vB0, config.aB, 0, clampedT);
  const gap = carB.x - carA.x;

  let phaseLabel = '追及进行中';
  if (carA.waiting) {
    phaseLabel = 'A 车待启动';
  } else if (carA.stopped && config.aA < -EPS) {
    phaseLabel = gap >= -0.05 ? 'A 已停稳安全' : '已越过前车';
  } else if (solution.meetPoints.some((m) => Math.abs(m.t - clampedT) < 0.14)) {
    phaseLabel = '两车相遇';
  } else if (
    solution.equalSpeed &&
    Math.abs(solution.equalSpeed.t - clampedT) < 0.18
  ) {
    if (solution.equalSpeed.kind === 'max-gap') {
      phaseLabel = '共速相距最远';
    } else if (solution.equalSpeed.kind === 'min-gap') {
      phaseLabel = '共速相距最近';
    } else if (solution.equalSpeed.kind === 'tangent') {
      phaseLabel = '共速恰好相遇';
    } else {
      phaseLabel = '两车共速瞬间';
    }
  } else if (gap > 0.05) {
    phaseLabel = carA.v < carB.v - 0.05 ? '间距持续拉大' : '后车加速逼近';
  } else if (gap < -0.05) {
    phaseLabel = carA.v > carB.v + 0.05 ? 'A 车领先拉开' : 'B 车反追逼近';
  }

  return {
    t: clampedT,
    duration: solution.duration,
    playing,
    carA,
    carB,
    gap,
    phaseLabel,
  };
}
