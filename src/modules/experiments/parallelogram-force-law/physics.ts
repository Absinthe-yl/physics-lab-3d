import {
  MAX_DYNAMOMETER_N,
  MAX_RESULTANT_N,
  MIN_COMPONENT_N,
  MIN_RESULTANT_N,
  ParallelogramConfig,
  ParallelogramTelemetry,
  Vec2XZ,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function vecLength(v: Vec2XZ): number {
  return Math.hypot(v.x, v.z);
}

/**
 * Clamps configuration so both dynamometers stay within physical 0–5 N limits
 * and knot O remains strictly balanced at (0, 0).
 */
export function clampConfig(raw: ParallelogramConfig): ParallelogramConfig {
  const resultantN = round2(clamp(raw.resultantN, MIN_RESULTANT_N, MAX_RESULTANT_N));
  const phiDeg = clamp(raw.phiDeg, 0, 90);

  // In rotate90 mode, keep F₂ < F合 so Fa decreases cleanly all the way to φ = 90°
  const maxF2ForRotate = Math.max(MIN_COMPONENT_N, round2(resultantN - 0.5));
  const maxF2 = raw.mode === 'rotate90' ? Math.min(4.2, maxF2ForRotate) : 4.2;
  let f2MagN = round2(clamp(raw.f2MagN, MIN_COMPONENT_N, maxF2));
  let f2AngleDeg = clamp(raw.f2AngleDeg, -65, 82);

  // Ensure partner force F₁ = F合 - F₂ stays within [0.5, MAX_DYNAMOMETER_N] in dual mode
  if (raw.mode === 'dual') {
    const rad = (f2AngleDeg * Math.PI) / 180;
    const f2x = f2MagN * Math.cos(rad);
    const f2z = f2MagN * Math.sin(rad);
    const f1Mag = Math.hypot(-f2x, resultantN - f2z);
    if (f1Mag > MAX_DYNAMOMETER_N) {
      // Scale F₂ down smoothly until |F合 - F₂| <= MAX_DYNAMOMETER_N
      const sinA = Math.sin(rad);
      const disc =
        resultantN * resultantN * sinA * sinA -
        (resultantN * resultantN - MAX_DYNAMOMETER_N * MAX_DYNAMOMETER_N);
      if (disc >= 0) {
        const safeMax = resultantN * sinA + Math.sqrt(disc);
        f2MagN = round2(clamp(f2MagN, MIN_COMPONENT_N, Math.max(MIN_COMPONENT_N, safeMax - 0.02)));
      } else {
        f2AngleDeg = Math.max(0, f2AngleDeg);
      }
    }
  }

  return {
    ...raw,
    resultantN,
    f2MagN,
    f2AngleDeg,
    phiDeg,
  };
}

/**
 * Given a user-dragged F₁ vector (dynamometer a) in dual mode,
 * computes the corresponding F₂ = F合 - F₁ and returns a valid config patch.
 */
export function patchFromDraggedF1(
  config: ParallelogramConfig,
  f1Vec: Vec2XZ
): Partial<ParallelogramConfig> {
  const f1Len = Math.max(MIN_COMPONENT_N, Math.min(MAX_DYNAMOMETER_N, vecLength(f1Vec)));
  const scale = f1Len / Math.max(1e-5, vecLength(f1Vec));
  const clampedF1: Vec2XZ = { x: f1Vec.x * scale, z: f1Vec.z * scale };

  let f2x = -clampedF1.x;
  let f2z = config.resultantN - clampedF1.z;
  let f2Len = Math.hypot(f2x, f2z);

  if (f2Len < MIN_COMPONENT_N) {
    const s = MIN_COMPONENT_N / Math.max(1e-5, f2Len);
    f2x *= s;
    f2z *= s;
    f2Len = MIN_COMPONENT_N;
  } else if (f2Len > 4.2) {
    const s = 4.2 / f2Len;
    f2x *= s;
    f2z *= s;
    f2Len = 4.2;
  }

  // Keep b on the right half-plane (+X) for clear non-crossing topology
  if (f2x < 0.22) {
    f2x = 0.22;
    f2Len = Math.hypot(f2x, f2z);
  }

  const f2AngleDeg = clamp((Math.atan2(f2z, f2x) * 180) / Math.PI, -65, 82);
  return {
    f2MagN: round2(clamp(f2Len, MIN_COMPONENT_N, 4.2)),
    f2AngleDeg,
  };
}

/**
 * Given a user-dragged F₂ vector (dynamometer b) in dual mode,
 * returns a valid config patch keeping knot O strictly balanced.
 */
export function patchFromDraggedF2(
  config: ParallelogramConfig,
  f2Vec: Vec2XZ
): Partial<ParallelogramConfig> {
  let f2x = f2Vec.x;
  const f2z = f2Vec.z;
  if (f2x < 0.2) f2x = 0.2;

  const angleDeg = clamp((Math.atan2(f2z, f2x) * 180) / Math.PI, -65, 82);
  const mag = clamp(Math.hypot(f2x, f2z), MIN_COMPONENT_N, 4.2);

  // Verify F₁ = F合 - F₂ stays within dynamometer range
  const rad = (angleDeg * Math.PI) / 180;
  const f1Mag = Math.hypot(-mag * Math.cos(rad), config.resultantN - mag * Math.sin(rad));
  if (f1Mag > MAX_DYNAMOMETER_N || f1Mag < 0.5) {
    // Clamp magnitude along the requested angle
    const safeMag = clamp(mag, MIN_COMPONENT_N, 3.6);
    return {
      f2MagN: round2(safeMag),
      f2AngleDeg: angleDeg,
    };
  }

  return {
    f2MagN: round2(mag),
    f2AngleDeg: angleDeg,
  };
}

/**
 * Analytical force solver for all 3 modes.
 * Coordinate convention on horizontal board (XZ plane):
 *   +X = right (east), +Z = down (south, along PO from P(0,-1.6) to O(0,0)).
 */
export function solveParallelogram(rawConfig: ParallelogramConfig): ParallelogramTelemetry {
  const cfg = clampConfig(rawConfig);
  const fRes = cfg.resultantN;
  const fResultantVec: Vec2XZ = { x: 0, z: fRes };

  const activeAngleDeg = cfg.mode === 'rotate90' ? cfg.phiDeg : cfg.f2AngleDeg;
  const activeRad = (activeAngleDeg * Math.PI) / 180;

  const f2Vec: Vec2XZ = {
    x: cfg.f2MagN * Math.cos(activeRad),
    z: cfg.f2MagN * Math.sin(activeRad),
  };
  const f2N = vecLength(f2Vec);

  const f1Vec: Vec2XZ = {
    x: -f2Vec.x,
    z: fRes - f2Vec.z,
  };
  const f1N = vecLength(f1Vec);
  const f1AngleDeg = (Math.atan2(f1Vec.z, f1Vec.x) * 180) / Math.PI;

  // Angle α between F₁ and F₂
  const dot = f1Vec.x * f2Vec.x + f1Vec.z * f2Vec.z;
  const cosAlpha = clamp(dot / Math.max(1e-6, f1N * f2N), -1, 1);
  const angleBetweenDeg = (Math.acos(cosAlpha) * 180) / Math.PI;

  // Law of cosines verification
  const cosineCheckN = Math.sqrt(
    Math.max(0, f1N * f1N + f2N * f2N + 2 * f1N * f2N * cosAlpha)
  );

  // Rotate-90° endpoints: φ = 0° -> √(F合² + F₂²), φ = 90° -> |F合 - F₂|
  const faStartN = Math.hypot(fRes, cfg.f2MagN);
  const faEndN = Math.abs(fRes - cfg.f2MagN);

  const nearLimit = f1N >= 4.65 || f2N >= 4.65;

  return {
    mode: cfg.mode,
    fResultantN: fRes,
    fResultantVec,
    f1N,
    f1Vec,
    f1AngleDeg,
    f2N,
    f2Vec,
    f2AngleDeg: activeAngleDeg,
    angleBetweenDeg,
    cosineCheckN,
    phiDeg: cfg.phiDeg,
    faStartN,
    faEndN,
    nearLimit,
  };
}

/**
 * Samples |Fa(φ)| curve for φ ∈ [0°, 90°] in rotate90 mode.
 */
export function sampleRotate90Curve(
  resultantN: number,
  f2MagN: number,
  steps = 45
): { phiDeg: number; faN: number }[] {
  const pts: { phiDeg: number; faN: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const phiDeg = (i / steps) * 90;
    const rad = (phiDeg * Math.PI) / 180;
    const faN = Math.sqrt(
      Math.max(0, resultantN * resultantN + f2MagN * f2MagN - 2 * resultantN * f2MagN * Math.sin(rad))
    );
    pts.push({ phiDeg, faN });
  }
  return pts;
}
