import {
  BulletBlockRampConfig,
  BulletBlockRampTelemetry,
  MotionOutcome,
  MotionPhase,
  VelocityCurveSample,
} from './types';

interface RampSample {
  t: number;
  phase: MotionPhase;
  x1: number;
  y1: number;
  x2: number;
  v1x: number;
  v1y: number;
  v2: number;
  phiRad: number;
}

export interface BulletRampSimulation {
  config: BulletBlockRampConfig;
  duration: number;
  outcome: MotionOutcome;
  vCommon: number;
  xNeed: number;
  hMaxM: number;
  tHit: number;
  tKey: number;
  tEnd: number;
  v1Out: number;
  v2Out: number;
  approachDistM: number;
  rampSamples: RampSample[];
  curveSamples: VelocityCurveSample[];
}

/**
 * Exact analytical solver for Mode 1 (Bullet & Wooden Block) and
 * RK4 Lagrangian ODE solver for Mode 2 (Slider & Smooth Quarter-Circle Ramp).
 * Supports arbitrary-time scrubbing with zero jitter.
 */
export function buildSimulation(config: BulletBlockRampConfig): BulletRampSimulation {
  if (config.mode === 'bullet') {
    return buildBulletSimulation(config);
  }
  return buildRampSimulation(config);
}

function buildBulletSimulation(config: BulletBlockRampConfig): BulletRampSimulation {
  const m = config.bulletMassKg;
  const M = config.blockMassKg;
  const v0 = config.bulletV0;
  const d = config.blockLengthM;
  const f = config.frictionN;

  const vCommon = (m * v0) / (m + M);
  const a1 = -f / m;
  const a2 = f / M;
  const aRel = f * (1 / m + 1 / M);

  // Penetration required to reach common velocity
  const xNeed = (M * m * v0 * v0) / (2 * f * (m + M));
  const embeds = xNeed <= d + 1e-9;
  const outcome: MotionOutcome = embeds ? 'embed' : 'pierce';

  const approachDistM = 0.55;
  const tHit = approachDistM / v0;

  let dtInteract: number;
  let v1Out: number;
  let v2Out: number;

  if (embeds) {
    dtInteract = (m * M * v0) / (f * (m + M));
    v1Out = vCommon;
    v2Out = vCommon;
  } else {
    const disc = Math.max(0, v0 * v0 - 2 * aRel * d);
    dtInteract = (v0 - Math.sqrt(disc)) / aRel;
    v1Out = v0 + a1 * dtInteract;
    v2Out = a2 * dtInteract;
  }

  const tEnd = tHit + dtInteract;
  const tKey = tEnd;

  // Keep post-interaction motion well within the laboratory air-track
  const x1AtEnd = v0 * dtInteract + 0.5 * a1 * dtInteract * dtInteract;
  const maxPostTravel = embeds ? 1.1 : 0.95;
  const leadSpeed = Math.max(v1Out, v2Out, 0.8);
  const dtPost = Math.min(0.45, Math.max(0.14, (maxPostTravel - Math.max(0, x1AtEnd - d)) / leadSpeed));
  const duration = tEnd + dtPost;

  const curveSamples: VelocityCurveSample[] = [];
  const totalSteps = 120;
  for (let i = 0; i <= totalSteps; i++) {
    const t = (i / totalSteps) * duration;
    let v1x: number;
    let v2: number;
    if (t <= tHit) {
      v1x = v0;
      v2 = 0;
    } else if (t <= tEnd) {
      const tau = t - tHit;
      v1x = v0 + a1 * tau;
      v2 = a2 * tau;
    } else {
      v1x = v1Out;
      v2 = v2Out;
    }
    curveSamples.push({ t, v1x, v2 });
  }

  return {
    config,
    duration,
    outcome,
    vCommon,
    xNeed,
    hMaxM: 0,
    tHit,
    tKey,
    tEnd,
    v1Out,
    v2Out,
    approachDistM,
    rampSamples: [],
    curveSamples,
  };
}

function buildRampSimulation(config: BulletBlockRampConfig): BulletRampSimulation {
  const m = config.bulletMassKg;
  const M = config.blockMassKg;
  const v0 = config.rampV0;
  const R = config.rampRadiusM;
  const g = config.gravity;

  const vCommon = (m * v0) / (m + M);
  const hMaxM = (M * v0 * v0) / (2 * g * (m + M));
  const overtops = hMaxM > R + 1e-6;
  const outcome: MotionOutcome = overtops ? 'overtop' : 'climb';

  // Exact elastic separation velocities upon returning to phi = 0
  const v1Out = ((m - M) / (m + M)) * v0;
  const v2Out = ((2 * m) / (m + M)) * v0;

  const approachDistM = 0.55;
  const tHit = approachDistM / v0;

  const samples: RampSample[] = [];

  // 1) Approach phase
  const approachSteps = 20;
  for (let i = 0; i <= approachSteps; i++) {
    const t = (i / approachSteps) * tHit;
    samples.push({
      t,
      phase: 'approach',
      x1: -approachDistM + v0 * t,
      y1: 0,
      x2: 0,
      v1x: v0,
      v1y: 0,
      v2: 0,
      phiRad: 0,
    });
  }

  // Exact Lagrangian ODE: ((m+M) - m cos^2 phi) R phi'' + m R sin phi cos phi (phi')^2 + (m+M) g sin phi = 0
  const phiAccel = (phi: number, omega: number): number => {
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const denom = (m + M - m * cosP * cosP) * R;
    const num = -(m * R * sinP * cosP * omega * omega + (m + M) * g * sinP);
    return num / denom;
  };

  const pushArcSample = (t: number, phi: number, omega: number, x2Base: number, tBase: number) => {
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const x2 = x2Base + vCommon * (t - tBase) - (m / (m + M)) * R * sinP;
    const x1 = x2 + R * sinP;
    const y1 = R * (1 - cosP);
    const v2 = vCommon - (m / (m + M)) * R * omega * cosP;
    const v1x = vCommon + (M / (m + M)) * R * omega * cosP;
    const v1y = R * omega * sinP;
    samples.push({ t, phase: 'interact', x1, y1, x2, v1x, v1y, v2, phiRad: phi });
  };

  // 2) Integrate ascending arc with RK4
  const dt = 0.002;
  let tCur = tHit;
  let phi = 0;
  let omega = v0 / R;
  let tKey = tHit;
  const maxSteps = 4000;
  let enteredFlight = false;

  for (let step = 0; step < maxSteps; step++) {
    const k1p = omega;
    const k1w = phiAccel(phi, omega);

    const p2 = phi + 0.5 * dt * k1p;
    const w2 = omega + 0.5 * dt * k1w;
    const k2p = w2;
    const k2w = phiAccel(p2, w2);

    const p3 = phi + 0.5 * dt * k2p;
    const w3 = omega + 0.5 * dt * k2w;
    const k3p = w3;
    const k3w = phiAccel(p3, w3);

    const p4 = phi + dt * k3p;
    const w4 = omega + dt * k3w;
    const k4p = w4;
    const k4w = phiAccel(p4, w4);

    const nextPhi = phi + (dt / 6) * (k1p + 2 * k2p + 2 * k3p + k4p);
    const nextOmega = omega + (dt / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);

    // Check if slider reaches top edge phi = pi/2 while moving upward -> free flight above ramp
    if (nextPhi >= Math.PI / 2 && omega > 0) {
      const frac = Math.max(0, Math.min(1, (Math.PI / 2 - phi) / Math.max(1e-9, nextPhi - phi)));
      const tTop = tCur + frac * dt;
      const omegaTop = omega + frac * (nextOmega - omega);
      pushArcSample(tTop, Math.PI / 2, omegaTop, 0, tHit);

      // Exact free vertical flight above top edge: both share horizontal speed vCommon!
      const vyExit = R * omegaTop;
      const tApex = vyExit / g;
      tKey = tTop + tApex;
      const tFlightTotal = 2 * tApex;
      const flightSteps = Math.max(16, Math.ceil(tFlightTotal / 0.01));
      const x2Top = vCommon * (tTop - tHit) - (m / (m + M)) * R;

      for (let j = 1; j <= flightSteps; j++) {
        const tau = (j / flightSteps) * tFlightTotal;
        const tF = tTop + tau;
        const x2F = x2Top + vCommon * tau;
        const y1F = R + vyExit * tau - 0.5 * g * tau * tau;
        const vyF = vyExit - g * tau;
        samples.push({
          t: tF,
          phase: 'flight',
          x1: x2F + R,
          y1: Math.max(R, y1F),
          x2: x2F,
          v1x: vCommon,
          v1y: vyF,
          v2: vCommon,
          phiRad: Math.PI / 2,
        });
      }

      // Re-enter top of quarter-circle symmetrically
      tCur = tTop + tFlightTotal;
      phi = Math.PI / 2;
      omega = -omegaTop;
      enteredFlight = true;
      continue;
    }

    // Detect apex (omega crosses from positive to negative) when staying on ramp
    if (!enteredFlight && omega > 0 && nextOmega <= 0) {
      const frac = omega / Math.max(1e-9, omega - nextOmega);
      tKey = tCur + frac * dt;
    }

    // Check return to bottom phi = 0 while sliding down
    if (nextPhi <= 0 && omega < 0) {
      const frac = Math.max(0, Math.min(1, phi / Math.max(1e-9, phi - nextPhi)));
      const tExit = tCur + frac * dt;
      const x2Exit = vCommon * (tExit - tHit);
      samples.push({
        t: tExit,
        phase: 'interact',
        x1: x2Exit,
        y1: 0,
        x2: x2Exit,
        v1x: v1Out,
        v1y: 0,
        v2: v2Out,
        phiRad: 0,
      });
      tCur = tExit;
      break;
    }

    tCur += dt;
    phi = nextPhi;
    omega = nextOmega;

    // Record every 4th step (~8ms) for smooth interpolation
    if (step % 4 === 0) {
      pushArcSample(tCur, phi, omega, 0, tHit);
    }
  }

  const tEnd = tCur;
  const x2AtEnd = samples[samples.length - 1]?.x2 ?? 0;

  // 3) Post-separation uniform glide
  const dtPost = Math.min(0.42, 0.72 / Math.max(Math.abs(v1Out), Math.abs(v2Out), 1.0));
  const postSteps = 16;
  for (let i = 1; i <= postSteps; i++) {
    const tau = (i / postSteps) * dtPost;
    const t = tEnd + tau;
    samples.push({
      t,
      phase: 'post',
      x1: x2AtEnd + v1Out * tau,
      y1: 0,
      x2: x2AtEnd + v2Out * tau,
      v1x: v1Out,
      v1y: 0,
      v2: v2Out,
      phiRad: 0,
    });
  }

  const duration = tEnd + dtPost;

  // Downsample curve for SVG v-t graph (~120 points)
  const curveSamples: VelocityCurveSample[] = [];
  const curveCount = 120;
  for (let i = 0; i <= curveCount; i++) {
    const t = (i / curveCount) * duration;
    const s = interpolateRampSamples(samples, t);
    curveSamples.push({ t, v1x: s.v1x, v2: s.v2 });
  }

  return {
    config,
    duration,
    outcome,
    vCommon,
    xNeed: 0,
    hMaxM,
    tHit,
    tKey,
    tEnd,
    v1Out,
    v2Out,
    approachDistM,
    rampSamples: samples,
    curveSamples,
  };
}

function interpolateRampSamples(samples: RampSample[], t: number): RampSample {
  if (samples.length === 0) {
    return { t: 0, phase: 'approach', x1: 0, y1: 0, x2: 0, v1x: 0, v1y: 0, v2: 0, phiRad: 0 };
  }
  if (t <= samples[0].t) return samples[0];
  const last = samples[samples.length - 1];
  if (t >= last.t) return last;

  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= t) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(1e-9, b.t - a.t);
  const u = (t - a.t) / span;

  return {
    t,
    phase: u < 0.5 ? a.phase : b.phase,
    x1: a.x1 + (b.x1 - a.x1) * u,
    y1: a.y1 + (b.y1 - a.y1) * u,
    x2: a.x2 + (b.x2 - a.x2) * u,
    v1x: a.v1x + (b.v1x - a.v1x) * u,
    v1y: a.v1y + (b.v1y - a.v1y) * u,
    v2: a.v2 + (b.v2 - a.v2) * u,
    phiRad: a.phiRad + (b.phiRad - a.phiRad) * u,
  };
}

export function sampleSimulation(
  sim: BulletRampSimulation,
  rawTime: number
): BulletBlockRampTelemetry {
  const { config } = sim;
  const t = Math.max(0, Math.min(sim.duration, rawTime));
  const m = config.bulletMassKg;
  const M = config.blockMassKg;

  if (config.mode === 'bullet') {
    const v0 = config.bulletV0;
    const f = config.frictionN;
    const d = config.blockLengthM;
    const a1 = -f / m;
    const a2 = f / M;

    let phase: MotionPhase;
    let phaseLabel: string;
    let x1: number;
    let x2: number;
    let v1x: number;
    let v2: number;
    let xRel: number;

    if (t <= sim.tHit) {
      phase = 'approach';
      phaseLabel = '匀速接近';
      x1 = -sim.approachDistM + v0 * t;
      x2 = 0;
      v1x = v0;
      v2 = 0;
      xRel = 0;
    } else if (t <= sim.tEnd) {
      phase = 'interact';
      phaseLabel = '穿入减速';
      const tau = t - sim.tHit;
      x1 = v0 * tau + 0.5 * a1 * tau * tau;
      x2 = 0.5 * a2 * tau * tau;
      v1x = v0 + a1 * tau;
      v2 = a2 * tau;
      xRel = Math.max(0, Math.min(d, x1 - x2));
    } else {
      phase = 'post';
      phaseLabel = sim.outcome === 'embed' ? '嵌入共速' : '击穿分离';
      const dtInt = sim.tEnd - sim.tHit;
      const x1End = v0 * dtInt + 0.5 * a1 * dtInt * dtInt;
      const x2End = 0.5 * a2 * dtInt * dtInt;
      const tauPost = t - sim.tEnd;
      x1 = x1End + sim.v1Out * tauPost;
      x2 = x2End + sim.v2Out * tauPost;
      v1x = sim.v1Out;
      v2 = sim.v2Out;
      xRel = sim.outcome === 'embed' ? sim.xNeed : d;
    }

    const p0 = m * v0;
    const p1 = m * v1x;
    const p2 = M * v2;
    const ek1 = 0.5 * m * v1x * v1x;
    const ek2 = 0.5 * M * v2 * v2;
    const qHeat = f * xRel;
    const eTotal = 0.5 * m * v0 * v0;

    return {
      mode: 'bullet',
      time: t,
      duration: sim.duration,
      phase,
      phaseLabel,
      outcome: sim.outcome,
      v1: Math.abs(v1x),
      v1x,
      v1y: 0,
      v2,
      vCommon: sim.vCommon,
      x1,
      y1: 0,
      x2,
      xRel,
      xNeed: sim.xNeed,
      phiRad: 0,
      heightM: 0,
      hMaxM: 0,
      p1,
      p2,
      pTotal: p1 + p2,
      p0,
      ek1,
      ek2,
      qHeat,
      ep: 0,
      eTotal,
      tHit: sim.tHit,
      tKey: sim.tKey,
      tEnd: sim.tEnd,
      v1Out: sim.v1Out,
      v2Out: sim.v2Out,
      curveSamples: sim.curveSamples,
    };
  }

  // Mode 2: Smooth curved ramp
  const s = interpolateRampSamples(sim.rampSamples, t);
  const v0 = config.rampV0;
  const g = config.gravity;
  const v1Mag = Math.hypot(s.v1x, s.v1y);

  let phaseLabel: string;
  if (s.phase === 'approach') {
    phaseLabel = '匀速冲入';
  } else if (s.phase === 'flight') {
    phaseLabel = s.v1y >= 0 ? '脱离上抛' : '落回曲面';
  } else if (s.phase === 'post') {
    phaseLabel = '弹性分离';
  } else {
    phaseLabel = t <= sim.tKey ? '沿曲面上滑' : '沿曲面下滑';
  }

  const p0 = m * v0;
  const p1 = m * s.v1x;
  const p2 = M * s.v2;
  const ek1 = 0.5 * m * (s.v1x * s.v1x + s.v1y * s.v1y);
  const ek2 = 0.5 * M * s.v2 * s.v2;
  const ep = m * g * s.y1;
  const eTotal = 0.5 * m * v0 * v0;

  return {
    mode: 'ramp',
    time: t,
    duration: sim.duration,
    phase: s.phase,
    phaseLabel,
    outcome: sim.outcome,
    v1: v1Mag,
    v1x: s.v1x,
    v1y: s.v1y,
    v2: s.v2,
    vCommon: sim.vCommon,
    x1: s.x1,
    y1: s.y1,
    x2: s.x2,
    xRel: Math.max(0, s.x1 - s.x2),
    xNeed: 0,
    phiRad: s.phiRad,
    heightM: s.y1,
    hMaxM: sim.hMaxM,
    p1,
    p2,
    pTotal: p1 + p2,
    p0,
    ek1,
    ek2,
    qHeat: 0,
    ep,
    eTotal,
    tHit: sim.tHit,
    tKey: sim.tKey,
    tEnd: sim.tEnd,
    v1Out: sim.v1Out,
    v2Out: sim.v2Out,
    curveSamples: sim.curveSamples,
  };
}
