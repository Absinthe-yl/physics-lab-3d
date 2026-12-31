import {
  BungeeConfig,
  BungeeCriticalMetrics,
  BungeePhase,
  BungeeTelemetry,
} from './types';

/**
 * Computes exact analytical critical positions, times, speeds, accelerations,
 * and energy extrema for a ball dropped from rest at O (x = 0, downward positive).
 */
export function computeCriticalMetrics(config: BungeeConfig): BungeeCriticalMetrics {
  const { l0, k, m, g } = config;
  const mg = m * g;
  const omega = Math.sqrt(k / m);

  // Stage 1 end: x = l0 (cord just becomes taut)
  const t1 = Math.sqrt((2 * l0) / g);
  const v1 = Math.sqrt(2 * g * l0);

  // Stage 2 critical: xEq = l0 + mg/k (F弹 = mg, a = 0, v reaches vMax)
  const xEq = l0 + mg / k;
  const phi = Math.atan2(g, v1 * omega); // in (0, pi/2)
  const tauEq = phi / omega;
  const tEq = t1 + tauEq;
  const vMax = Math.sqrt(2 * g * l0 + (m * g * g) / k);

  // Stage 3 end: lowest point xBottom (v = 0, upward acceleration aBottom > g)
  const deltaBottom = (mg + Math.sqrt(mg * mg + 2 * k * mg * l0)) / k;
  const xBottom = l0 + deltaBottom;
  const tauBottom = (Math.PI - Math.atan2(v1 * omega, g)) / omega;
  const tBottom = t1 + tauBottom;
  const aBottom = (k * deltaBottom - mg) / m;

  // Energy extrema on [0, xBottom] (zero gravitational PE at O)
  const ekMax = 0.5 * m * vMax * vMax;
  const epBottom = -mg * xBottom;
  const eBottom = -0.5 * k * deltaBottom * deltaBottom;

  return {
    l0,
    t1,
    v1,
    omega,
    xEq,
    tEq,
    vMax,
    xBottom,
    tBottom,
    aBottom,
    ekMax,
    epBottom,
    eBottom,
    duration: 2 * tBottom,
  };
}

/**
 * Exact descending time t in [0, tBottom] corresponding to depth x in [0, xBottom].
 */
export function depthToDescendingTime(config: BungeeConfig, xRaw: number): number {
  const m = computeCriticalMetrics(config);
  const x = Math.max(0, Math.min(m.xBottom, xRaw));

  if (x <= m.l0) {
    return Math.sqrt((2 * x) / config.g);
  }

  const amplitude = Math.max(1e-9, m.xBottom - m.xEq);
  const sinVal = Math.max(-1, Math.min(1, (x - m.xEq) / amplitude));
  const phi = Math.atan2(config.g, m.v1 * m.omega);
  const tau = Math.max(0, (phi + Math.asin(sinVal)) / m.omega);
  return Math.min(m.tBottom, m.t1 + tau);
}

/**
 * Exact state-by-depth formulas used by both the 4-graph curves and direct 3D dragging.
 */
export function evaluateGraphsAtDepth(
  config: BungeeConfig,
  xRaw: number,
  metrics?: BungeeCriticalMetrics
): {
  x: number;
  aSigned: number;
  aMag: number;
  ek: number;
  ep: number;
  eTotal: number;
  epElastic: number;
  fElastic: number;
  speed: number;
} {
  const m = metrics ?? computeCriticalMetrics(config);
  const x = Math.max(0, Math.min(m.xBottom, xRaw));
  const mg = config.m * config.g;
  const ext = Math.max(0, x - config.l0);
  const fElastic = config.k * ext;
  const aSigned = (mg - fElastic) / config.m;
  const aMag = Math.abs(aSigned);
  const ep = -mg * x;
  const epElastic = 0.5 * config.k * ext * ext;
  const ek = Math.max(0, mg * x - epElastic);
  const eTotal = ek + ep; // 0 for x <= l0, -epElastic for x > l0
  const speed = Math.sqrt((2 * ek) / config.m);

  return { x, aSigned, aMag, ek, ep, eTotal, epElastic, fElastic, speed };
}

function classifyPhase(
  x: number,
  metrics: BungeeCriticalMetrics
): {
  phase: BungeePhase;
  phaseLabel: string;
  nearCritical: 'none' | 'taut' | 'eq' | 'bottom';
} {
  const tol = Math.max(0.03, metrics.xBottom * 0.018);

  let nearCritical: 'none' | 'taut' | 'eq' | 'bottom' = 'none';
  if (Math.abs(x - metrics.xBottom) <= tol) {
    nearCritical = 'bottom';
  } else if (Math.abs(x - metrics.xEq) <= tol) {
    nearCritical = 'eq';
  } else if (Math.abs(x - metrics.l0) <= tol) {
    nearCritical = 'taut';
  }

  if (Math.abs(x - metrics.xBottom) <= tol * 0.6) {
    return { phase: 'bottom', phaseLabel: '最低点 a > g', nearCritical: 'bottom' };
  }
  if (x < metrics.l0) {
    return { phase: 'freefall', phaseLabel: '自由落体 a = g', nearCritical };
  }
  if (x <= metrics.xEq) {
    return { phase: 'accel_taut', phaseLabel: '变加速下落', nearCritical };
  }
  return { phase: 'decel_taut', phaseLabel: '变减速下落', nearCritical };
}

/**
 * Exact analytical solution at any time t in [0, 2 * tBottom].
 * Drop from O (0..tBottom) followed by symmetric elastic rebound (tBottom..2*tBottom).
 */
export function solveBungeeAtTime(
  config: BungeeConfig,
  tRaw: number,
  isDragging = false
): BungeeTelemetry {
  const metrics = computeCriticalMetrics(config);
  const t = Math.max(0, Math.min(metrics.duration, tRaw));
  const descending = t <= metrics.tBottom;
  const tEff = descending ? t : metrics.duration - t;

  let x: number;
  let vMag: number;

  if (tEff <= metrics.t1) {
    x = 0.5 * config.g * tEff * tEff;
    vMag = config.g * tEff;
  } else {
    const tau = tEff - metrics.t1;
    const wTau = metrics.omega * tau;
    const staticExt = (config.m * config.g) / config.k;
    x =
      metrics.xEq -
      staticExt * Math.cos(wTau) +
      (metrics.v1 / metrics.omega) * Math.sin(wTau);
    vMag = Math.max(
      0,
      staticExt * metrics.omega * Math.sin(wTau) + metrics.v1 * Math.cos(wTau)
    );
  }

  x = Math.max(0, Math.min(metrics.xBottom, x));
  const gState = evaluateGraphsAtDepth(config, x, metrics);
  const { phase, phaseLabel, nearCritical } = classifyPhase(x, metrics);

  return {
    time: t,
    duration: metrics.duration,
    x,
    speed: vMag,
    vSigned: descending ? vMag : -vMag,
    aSigned: gState.aSigned,
    aMag: gState.aMag,
    mg: config.m * config.g,
    fElastic: gState.fElastic,
    ek: gState.ek,
    ep: gState.ep,
    eTotal: gState.eTotal,
    epElastic: gState.epElastic,
    descending,
    isTaut: x >= config.l0 - 1e-4,
    isDragging,
    phase,
    phaseLabel,
    nearCritical,
    metrics,
  };
}
