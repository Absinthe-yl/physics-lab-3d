import {
  CIRCLE_MAX_ALPHA,
  CIRCLE_MAX_PHI,
  CIRCLE_MIN_ALPHA,
  CIRCLE_MIN_PHI,
  CircleSolution,
  DynamicEqConfig,
  DynamicEqTelemetry,
  TRIANGLE_MAX_THETA,
  TRIANGLE_MIN_THETA,
  TriangleSolution,
} from './types';

const DEG2RAD = Math.PI / 180;

export function clampConfig(raw: DynamicEqConfig): DynamicEqConfig {
  const radiusM = Math.max(0.8, Math.min(1.5, raw.radiusM));
  const minH = Math.round((radiusM + 0.4) * 10) / 10;
  const pulleyHeightM = Math.max(minH, Math.min(2.6, raw.pulleyHeightM));
  const thetaDeg = Math.max(TRIANGLE_MIN_THETA, Math.min(TRIANGLE_MAX_THETA, raw.thetaDeg));
  const alphaDeg = Math.max(CIRCLE_MIN_ALPHA, Math.min(CIRCLE_MAX_ALPHA, raw.alphaDeg));
  const maxPhi = Math.min(CIRCLE_MAX_PHI, alphaDeg - 8);
  const phiDeg = Math.max(CIRCLE_MIN_PHI, Math.min(maxPhi, raw.phiDeg));
  const massKg = Math.max(0.5, Math.min(4.0, raw.massKg));

  return {
    ...raw,
    radiusM,
    pulleyHeightM,
    thetaDeg,
    alphaDeg,
    phiDeg,
    massKg,
  };
}

/**
 * Exact analytical solution for Similar Triangles dynamic equilibrium:
 * Smooth hemisphere of radius R centered at C(0, 0), pulley O at (0, H) with H > R.
 * Ball B at polar angle θ from +Y: B = (R sinθ, R cosθ).
 * By similar triangles Δ(mg, N, T) ~ Δ(OC, CB, OB):
 *   mg / H = N / R = T / L
 *   => N = mg * (R / H)   [strictly constant!]
 *   => T = mg * (L / H)   [decreases linearly as cord OB = L shortens]
 */
export function solveTriangle(cfg: DynamicEqConfig): TriangleSolution {
  const safe = clampConfig(cfg);
  const { radiusM: R, pulleyHeightM: H, thetaDeg, massKg, gravity } = safe;
  const theta = thetaDeg * DEG2RAD;
  const weightN = massKg * gravity;

  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const ballX = R * sinT;
  const ballY = R * cosT;

  const dx = -ballX;
  const dy = H - ballY;
  const L = Math.hypot(dx, dy);

  const supportN = weightN * (R / H);
  const tensionT = weightN * (L / H);

  return {
    thetaDeg,
    R,
    H,
    L,
    weightN,
    supportN,
    tensionT,
    ballX,
    ballY,
    normalDir: [sinT, cosT],
    tensionDir: L > 1e-6 ? [dx / L, dy / L] : [0, 1],
  };
}

/**
 * Exact analytical solution for Dynamic Circle (Lami's Theorem) equilibrium:
 * Ball of weight mg suspended at O by two cords OM (F1) and ON (F2) with fixed included angle α.
 * Cord OM (F1) points at angle β = α - φ to the left of +Y: u1 = (-sin(α - φ), cos(α - φ)).
 * Cord ON (F2) points at angle φ to the right of +Y:       u2 = (sinφ, cosφ).
 * Included angle between u1 and u2 is strictly (α - φ) + φ = α.
 * Force balance:
 *   -F1 sin(α - φ) + F2 sin(φ) = 0
 *    F1 cos(α - φ) + F2 cos(φ) = mg
 * By Lami's theorem / law of sines in the closed force triangle:
 *   F1 = mg * sin(φ) / sin(α)        [increases monotonically as φ grows 0° -> 75°]
 *   F2 = mg * sin(α - φ) / sin(α)    [peaks at D = mg / sin(α) when α - φ = 90°]
 */
export function solveCircle(cfg: DynamicEqConfig): CircleSolution {
  const safe = clampConfig(cfg);
  const { phiDeg, alphaDeg, massKg, gravity } = safe;
  const weightN = massKg * gravity;

  const betaDeg = alphaDeg - phiDeg;
  const alpha = alphaDeg * DEG2RAD;
  const phi = phiDeg * DEG2RAD;
  const beta = betaDeg * DEG2RAD;

  const sinAlpha = Math.max(1e-4, Math.sin(alpha));
  const diameterN = weightN / sinAlpha;
  const f1N = diameterN * Math.sin(phi);
  const f2N = diameterN * Math.sin(beta);
  const isNearPeak = Math.abs(betaDeg - 90) <= 2.5;

  return {
    phiDeg,
    alphaDeg,
    betaDeg,
    weightN,
    f1N,
    f2N,
    diameterN,
    isNearPeak,
    f1Dir: [-Math.sin(beta), Math.cos(beta)],
    f2Dir: [Math.sin(phi), Math.cos(phi)],
  };
}

export function solveDynamicEquilibrium(cfg: DynamicEqConfig): DynamicEqTelemetry {
  const safe = clampConfig(cfg);
  return {
    mode: safe.mode,
    weightN: safe.massKg * safe.gravity,
    triangle: solveTriangle(safe),
    circle: solveCircle(safe),
  };
}
