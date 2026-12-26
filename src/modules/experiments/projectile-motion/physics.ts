import {
  HorizontalSnapshot,
  ProjectileConfig,
  ProjectileTelemetry,
  StrobePoint,
  VerticalPhase,
  VerticalUpSnapshot,
} from './types';

const RAD_TO_DEG = 180 / Math.PI;

/**
 * Exact analytical solution for horizontal projectile motion:
 *   x(t) = v0 * t
 *   y(t) = H - 0.5 * g * t^2
 *   tLand = sqrt(2H / g)
 *   tan(alpha) = |vy| / vx = g*t / v0
 *   tan(beta)  = (H - y) / x = 0.5*g*t / v0
 *   tan(alpha) / tan(beta) = 2 (exact identity for all t > 0)
 *   Backward velocity extension intersects y = H at xMid = x(t) / 2.
 */
export function solveHorizontalAt(
  config: ProjectileConfig,
  t: number
): HorizontalSnapshot {
  const { heightM: H, v0Horizontal: v0, g } = config;
  const tLand = Math.sqrt((2 * H) / g);
  const tClamped = Math.max(0, Math.min(t, tLand));

  const xM = v0 * tClamped;
  const dropM = 0.5 * g * tClamped * tClamped;
  const yM = Math.max(0, H - dropM);

  const vx = v0;
  const vy = -g * tClamped;
  const speed = Math.hypot(vx, vy);

  const hasElapsed = tClamped > 1e-6;
  const tanAlpha = hasElapsed ? Math.abs(vy) / vx : 0;
  const tanBeta = hasElapsed ? dropM / xM : 0;
  const alphaDeg = Math.atan(tanAlpha) * RAD_TO_DEG;
  const betaDeg = Math.atan(tanBeta) * RAD_TO_DEG;
  const tanRatio = tanBeta > 1e-6 ? tanAlpha / tanBeta : 2;

  // Exact intersection of backward velocity extension with y = H:
  // xMid = xM + (H - yM) * vx / vy = xM - (0.5 * g * t^2) * v0 / (g * t) = xM / 2
  const xMidM = hasElapsed ? xM + ((H - yM) * vx) / vy : 0;

  return {
    t: tClamped,
    tLand,
    rangeM: v0 * tLand,
    xM,
    yM,
    dropM,
    vx,
    vy,
    speed,
    alphaDeg,
    betaDeg,
    tanAlpha,
    tanBeta,
    tanRatio,
    xMidM,
    landed: t >= tLand - 1e-5,
  };
}

/**
 * Exact analytical solution for vertical upward throw:
 *   y(t)  = v0 * t - 0.5 * g * t^2
 *   vy(t) = v0 - g * t
 *   tUp   = v0 / g
 *   Hmax  = v0^2 / (2g)
 *   tTotal = 2 * v0 / g
 */
export function solveVerticalUpAt(
  config: ProjectileConfig,
  t: number
): VerticalUpSnapshot {
  const { v0Vertical: v0, g } = config;
  const tUp = v0 / g;
  const tTotal = (2 * v0) / g;
  const hMaxM = (v0 * v0) / (2 * g);
  const tClamped = Math.max(0, Math.min(t, tTotal));

  const yM = Math.max(0, v0 * tClamped - 0.5 * g * tClamped * tClamped);
  const vy = v0 - g * tClamped;
  const speed = Math.abs(vy);

  let phase: VerticalPhase;
  if (tClamped >= tTotal - 1e-5 && t > 1e-4) {
    phase = 'landed';
  } else if (Math.abs(tClamped - tUp) < 0.018) {
    phase = 'apex';
  } else if (vy > 0) {
    phase = 'rising';
  } else {
    phase = 'falling';
  }

  const symmetricTimeS = Math.max(0, tTotal - tClamped);
  const symmetricVy = -vy;
  const transitDeltaTS = Math.abs(tClamped - tUp);

  return {
    t: tClamped,
    tUp,
    tTotal,
    hMaxM,
    yM,
    vy,
    speed,
    phase,
    symmetricTimeS,
    symmetricVy,
    transitDeltaTS,
  };
}

export function getModeDuration(config: ProjectileConfig): number {
  if (config.mode === 'horizontal') {
    return Math.sqrt((2 * config.heightM) / config.g);
  }
  return (2 * config.v0Vertical) / config.g;
}

export function buildTelemetry(
  config: ProjectileConfig,
  timeS: number,
  playing: boolean
): ProjectileTelemetry {
  const horizontal = solveHorizontalAt(config, timeS);
  const vertical = solveVerticalUpAt(config, timeS);
  const durationS =
    config.mode === 'horizontal' ? horizontal.tLand : vertical.tTotal;
  return {
    mode: config.mode,
    timeS: Math.max(0, Math.min(timeS, durationS)),
    durationS,
    playing,
    horizontal,
    vertical,
  };
}

export function sampleHorizontalStrobe(
  config: ProjectileConfig,
  maxTimeS: number
): StrobePoint[] {
  const dt = Math.max(0.05, config.strobeIntervalS);
  const tLand = Math.sqrt((2 * config.heightM) / config.g);
  const limit = Math.min(maxTimeS, tLand);
  const points: StrobePoint[] = [];

  for (let i = 0; i <= 24; i++) {
    const t = i * dt;
    if (t > limit + 1e-6) break;
    const snap = solveHorizontalAt(config, t);
    points.push({
      t: snap.t,
      xM: snap.xM,
      yM: snap.yM,
      vx: snap.vx,
      vy: snap.vy,
      speed: snap.speed,
    });
  }
  return points;
}

export function sampleVerticalStrobe(
  config: ProjectileConfig,
  maxTimeS: number
): StrobePoint[] {
  const tTotal = (2 * config.v0Vertical) / config.g;
  // Choose an interval that gives crisp symmetric strobe markers around apex
  const dt = Math.max(0.1, config.strobeIntervalS * 1.5);
  const limit = Math.min(maxTimeS, tTotal);
  const points: StrobePoint[] = [];

  for (let i = 0; i <= 24; i++) {
    const t = i * dt;
    if (t > limit + 1e-6) break;
    const snap = solveVerticalUpAt(config, t);
    points.push({
      t: snap.t,
      xM: 0,
      yM: snap.yM,
      vx: 0,
      vy: snap.vy,
      speed: snap.speed,
    });
  }
  return points;
}
