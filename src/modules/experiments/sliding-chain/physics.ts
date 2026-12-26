import { CameraPresetConfig } from '../../../core/types';

export type SlidingChainCameraPresetId = 'front' | 'oblique' | 'com';

export interface SlidingChainConfig {
  /** Total chain length L (m), range 0.6–2.0, default 1.0 */
  lengthM: number;
  /** Total chain mass m (kg), range 0.5–3.0, default 1.0 */
  massKg: number;
  /** Incline angle θ (deg), range 15–60, default 30 */
  angleDeg: number;
  /** Initial hanging fraction k₀ = l₀ / L, range 0.15–0.85, default 0.50 */
  initialFraction: number;
  /** Gravitational acceleration g (m/s²), default 10 */
  gravity: 10 | 9.8;
  /** Show segment-equivalence ghost preview (分段等效法) */
  showEquivalentGhost: boolean;
}

export type SlidingChainRegime =
  | 'equilibrium'
  | 'sliding-right'
  | 'sliding-left'
  | 'departed-right'
  | 'departed-left';

export interface SlidingChainTelemetry {
  time: number;
  duration: number;
  /** Current hanging length l (m), 0 <= l <= L */
  hangingLengthM: number;
  /** Current incline length L - l (m) */
  inclineLengthM: number;
  /** Current hanging fraction k = l / L */
  hangingFraction: number;
  /** Critical equilibrium fraction k_c = sinθ / (1 + sinθ) */
  criticalFraction: number;
  /** Signed velocity v = dl/dt (m/s) */
  velocity: number;
  /** Speed |v| (m/s) */
  speed: number;
  /** Theoretical speed from COM drop √(2 g Δh_C) (m/s) */
  theoreticalSpeed: number;
  /** Instantaneous acceleration a = dv/dt (m/s²) */
  acceleration: number;
  /** Center of mass horizontal coordinate x_C relative to top vertex (m, <= 0) */
  comXM: number;
  /** Center of mass vertical coordinate y_C relative to top vertex (m, <= 0) */
  comYM: number;
  /** Initial COM vertical coordinate y_C0 (m, <= 0) */
  initialComYM: number;
  /** Center of mass vertical drop Δh_C = y_C0 - y_C >= 0 (m) */
  comDropM: number;
  /** Kinetic energy E_k = ½ m v² (J) */
  kineticEnergyJ: number;
  /** Gravitational potential energy E_p (J, zero at top vertex) */
  potentialEnergyJ: number;
  /** Total mechanical energy E = E_k + E_p (J) */
  totalEnergyJ: number;
  /** Initial mechanical energy E_0 (J) */
  initialEnergyJ: number;
  /** Absolute energy drift |E - E_0| (J) */
  energyErrorJ: number;
  /** Current motion regime */
  regime: SlidingChainRegime;
  /** Human-readable Chinese regime label */
  regimeLabel: string;
}

export const INITIAL_SLIDING_CHAIN_CONFIG: SlidingChainConfig = {
  lengthM: 1.0,
  massKg: 1.0,
  angleDeg: 30,
  initialFraction: 0.5,
  gravity: 10,
  showEquivalentGhost: false,
};

export const SLIDING_CHAIN_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.1, 2.55, 8.9],
    target: [0.05, 1.45, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [4.6, 3.3, 6.2],
    target: [0.05, 1.75, 0],
  },
  {
    id: 'com',
    label: '重心特写',
    position: [0.35, 2.4, 4.7],
    target: [0.15, 2.1, 0],
  },
];

interface TrajectorySample {
  t: number;
  l: number;
  v: number;
}

export interface SlidingChainTrajectory {
  samples: TrajectorySample[];
  duration: number;
  isEquilibrium: boolean;
  direction: 1 | -1 | 0;
  initialComYM: number;
  initialEnergyJ: number;
}

export function computeCriticalFraction(angleDeg: number): number {
  const s = Math.sin((angleDeg * Math.PI) / 180);
  return s / (1 + s);
}

export function computeComPosition(
  l: number,
  L: number,
  angleDeg: number
): { xM: number; yM: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const sinT = Math.sin(rad);
  const cosT = Math.cos(rad);
  const onIncline = L - l;
  const xM = -(onIncline * onIncline * cosT) / (2 * L);
  const yM = -(l * l + onIncline * onIncline * sinT) / (2 * L);
  return { xM, yM };
}

export function computePotentialEnergy(
  l: number,
  L: number,
  m: number,
  angleDeg: number,
  g: number
): number {
  const { yM } = computeComPosition(l, L, angleDeg);
  return m * g * yM;
}

export function computeAcceleration(
  l: number,
  L: number,
  angleDeg: number,
  g: number
): number {
  const sinT = Math.sin((angleDeg * Math.PI) / 180);
  return (g / L) * ((1 + sinT) * l - L * sinT);
}

/**
 * Integrates the exact chain ODE using fixed-step RK4 (dt = 0.0005 s)
 * until the chain completely leaves the incline (l = L) or slides back down (l = 0).
 * Conserves mechanical energy ½ m v² + E_p(l) to < 1e-10 J.
 */
export function buildSlidingChainTrajectory(
  config: SlidingChainConfig
): SlidingChainTrajectory {
  const { lengthM: L, massKg: m, angleDeg, initialFraction, gravity: g } = config;
  const l0 = Math.max(0, Math.min(L, initialFraction * L));
  const kc = computeCriticalFraction(angleDeg);
  const initialCom = computeComPosition(l0, L, angleDeg);
  const initialEnergyJ = m * g * initialCom.yM;

  // Unstable equilibrium check: |k0 - kc| < 1e-4
  if (Math.abs(initialFraction - kc) < 1e-4) {
    return {
      samples: [
        { t: 0, l: l0, v: 0 },
        { t: 2.0, l: l0, v: 0 },
      ],
      duration: 2.0,
      isEquilibrium: true,
      direction: 0,
      initialComYM: initialCom.yM,
      initialEnergyJ,
    };
  }

  const direction: 1 | -1 = initialFraction > kc ? 1 : -1;
  const sinT = Math.sin((angleDeg * Math.PI) / 180);
  const accelFn = (lVal: number) => (g / L) * ((1 + sinT) * lVal - L * sinT);

  const dt = 0.0005; // 0.5 ms fixed RK4 step
  const recordEvery = 10; // sample every 5 ms
  const maxTime = 6.0;

  let t = 0;
  let l = l0;
  let v = 0;
  let stepCount = 0;
  const samples: TrajectorySample[] = [{ t: 0, l: l0, v: 0 }];

  while (t < maxTime) {
    const prevT = t;
    const prevL = l;
    const prevV = v;

    // RK4 step
    const k1l = v;
    const k1v = accelFn(l);

    const k2l = v + 0.5 * dt * k1v;
    const k2v = accelFn(l + 0.5 * dt * k1l);

    const k3l = v + 0.5 * dt * k2v;
    const k3v = accelFn(l + 0.5 * dt * k2l);

    const k4l = v + dt * k3v;
    const k4v = accelFn(l + dt * k3l);

    l = prevL + (dt / 6) * (k1l + 2 * k2l + 2 * k3l + k4l);
    v = prevV + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    t = prevT + dt;
    stepCount++;

    if (direction === 1 && l >= L) {
      const frac = Math.max(0, Math.min(1, (L - prevL) / Math.max(1e-12, l - prevL)));
      const endT = prevT + frac * dt;
      const endCom = computeComPosition(L, L, angleDeg);
      const exactDrop = Math.max(0, initialCom.yM - endCom.yM);
      const exactV = Math.sqrt(2 * g * exactDrop);
      samples.push({ t: endT, l: L, v: exactV });
      return {
        samples,
        duration: endT,
        isEquilibrium: false,
        direction: 1,
        initialComYM: initialCom.yM,
        initialEnergyJ,
      };
    }

    if (direction === -1 && l <= 0) {
      const frac = Math.max(0, Math.min(1, (0 - prevL) / Math.min(-1e-12, l - prevL)));
      const endT = prevT + frac * dt;
      const endCom = computeComPosition(0, L, angleDeg);
      const exactDrop = Math.max(0, initialCom.yM - endCom.yM);
      const exactV = -Math.sqrt(2 * g * exactDrop);
      samples.push({ t: endT, l: 0, v: exactV });
      return {
        samples,
        duration: endT,
        isEquilibrium: false,
        direction: -1,
        initialComYM: initialCom.yM,
        initialEnergyJ,
      };
    }

    if (stepCount % recordEvery === 0) {
      samples.push({ t, l, v });
    }
  }

  samples.push({ t, l, v });
  return {
    samples,
    duration: t,
    isEquilibrium: false,
    direction,
    initialComYM: initialCom.yM,
    initialEnergyJ,
  };
}

function sampleTrajectoryAtTime(
  traj: SlidingChainTrajectory,
  time: number
): { t: number; l: number; v: number; atEnd: boolean } {
  const { samples, duration } = traj;
  const clampedT = Math.max(0, Math.min(duration, time));
  const atEnd = clampedT >= duration - 1e-6;

  if (clampedT <= 0 || samples.length <= 1) {
    return { t: 0, l: samples[0].l, v: samples[0].v, atEnd: false };
  }
  if (atEnd) {
    const last = samples[samples.length - 1];
    return { t: last.t, l: last.l, v: last.v, atEnd: true };
  }

  // Binary search for surrounding samples
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= clampedT) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(1e-12, b.t - a.t);
  const u = (clampedT - a.t) / span;

  // Cubic Hermite interpolation for l (smooth position & velocity)
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;

  const l = h00 * a.l + h10 * span * a.v + h01 * b.l + h11 * span * b.v;
  const v = a.v + (b.v - a.v) * u;
  return { t: clampedT, l, v, atEnd: false };
}

export function solveSlidingChainFromTrajectory(
  config: SlidingChainConfig,
  traj: SlidingChainTrajectory,
  time: number
): SlidingChainTelemetry {
  const { lengthM: L, massKg: m, angleDeg, gravity: g } = config;
  const kc = computeCriticalFraction(angleDeg);
  const { t, l, v, atEnd } = sampleTrajectoryAtTime(traj, time);

  const clampedL = Math.max(0, Math.min(L, l));
  const inclineLengthM = Math.max(0, L - clampedL);
  const com = computeComPosition(clampedL, L, angleDeg);
  const comDropM = Math.max(0, traj.initialComYM - com.yM);

  const speed = Math.abs(v);
  const theoreticalSpeed = Math.sqrt(2 * g * comDropM);
  const acceleration =
    traj.isEquilibrium || atEnd ? 0 : computeAcceleration(clampedL, L, angleDeg, g);

  const kineticEnergyJ = 0.5 * m * v * v;
  const potentialEnergyJ = m * g * com.yM;
  const totalEnergyJ = kineticEnergyJ + potentialEnergyJ;
  const energyErrorJ = Math.abs(totalEnergyJ - traj.initialEnergyJ);

  let regime: SlidingChainRegime;
  let regimeLabel: string;
  if (traj.isEquilibrium) {
    regime = 'equilibrium';
    regimeLabel = '临界平衡';
  } else if (traj.direction === 1) {
    regime = atEnd ? 'departed-right' : 'sliding-right';
    regimeLabel = atEnd ? '已完全滑离斜面' : '向竖直侧加速滑离';
  } else {
    regime = atEnd ? 'departed-left' : 'sliding-left';
    regimeLabel = atEnd ? '已完全滑回斜面' : '沿斜面加速回滑';
  }

  return {
    time: t,
    duration: traj.duration,
    hangingLengthM: clampedL,
    inclineLengthM,
    hangingFraction: clampedL / L,
    criticalFraction: kc,
    velocity: v,
    speed,
    theoreticalSpeed,
    acceleration,
    comXM: com.xM,
    comYM: com.yM,
    initialComYM: traj.initialComYM,
    comDropM,
    kineticEnergyJ,
    potentialEnergyJ,
    totalEnergyJ,
    initialEnergyJ: traj.initialEnergyJ,
    energyErrorJ,
    regime,
    regimeLabel,
  };
}

export function solveSlidingChainAtTime(
  config: SlidingChainConfig,
  time: number
): SlidingChainTelemetry {
  const traj = buildSlidingChainTrajectory(config);
  return solveSlidingChainFromTrajectory(config, traj, time);
}
