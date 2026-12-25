import {
  DryingRackConfig,
  DryingRackTelemetry,
  RACK_MAX_HEIGHT_M,
  RACK_MAX_SPAN_M,
  RACK_MIN_HEIGHT_M,
  RACK_MIN_SPAN_M,
} from './types';

/**
 * Exact analytical equilibrium solver for the high-school physics Drying Rack Model (晾衣杆模型).
 *
 * 1. Slip-knot mode (活结 / 光滑挂钩):
 *    - Continuous rope of fixed total length L between A(-d/2, hA) and B(+d/2, hB).
 *    - Smooth hook enforces T1 = T2 = T => theta1 = theta2 = theta (angle with vertical).
 *    - sin(theta) = d / L, cos(theta) = sqrt(L^2 - d^2) / L.
 *    - Vertical height difference dh = hB - hA shifts the hook along the rope:
 *        L1 = (L - dh / cos(theta)) / 2,  L2 = (L + dh / cos(theta)) / 2
 *        xO = -dh * tan(theta) / 2,       yO = (hA + hB)/2 - (L/2)*cos(theta)
 *    - Crucially, T = mg / (2 cos(theta)) = mgL / (2 sqrt(L^2 - d^2)) is COMPLETELY
 *      independent of hA and hB as long as |hB - hA| < sqrt(L^2 - d^2)!
 *
 * 2. Fixed-knot mode (死结):
 *    - Rope segments L1 = fixedRatio * L and L2 = (1 - fixedRatio) * L are fixed.
 *    - Hook sits at the lower circle-circle intersection of (A, L1) and (B, L2).
 *    - Tensions T1 and T2 are solved exactly from 2D static equilibrium:
 *        T1 sin(theta1) = T2 sin(theta2)
 *        T1 cos(theta1) + T2 cos(theta2) = mg
 */

export function clampSpanForRope(spanM: number, ropeLengthM: number): number {
  const maxAllowed = Math.min(RACK_MAX_SPAN_M, ropeLengthM - 0.16);
  return Math.max(RACK_MIN_SPAN_M, Math.min(maxAllowed, Math.round(spanM * 100) / 100));
}

export function getMaxAllowedDeltaH(spanM: number, ropeLengthM: number): number {
  const maxGeo = Math.sqrt(Math.max(0.04, ropeLengthM * ropeLengthM - spanM * spanM));
  // Leave a clean safety margin so the hook never hits ring A or ring B
  return Math.max(0.05, maxGeo - 0.24);
}

export function clampHeightPair(
  leftHeightM: number,
  rightHeightM: number,
  spanM: number,
  ropeLengthM: number,
  moving: 'left' | 'right' = 'right'
): { leftHeightM: number; rightHeightM: number } {
  let hA = Math.max(RACK_MIN_HEIGHT_M, Math.min(RACK_MAX_HEIGHT_M, leftHeightM));
  let hB = Math.max(RACK_MIN_HEIGHT_M, Math.min(RACK_MAX_HEIGHT_M, rightHeightM));
  const maxDh = getMaxAllowedDeltaH(spanM, ropeLengthM);

  if (Math.abs(hB - hA) > maxDh) {
    if (moving === 'right') {
      hB = hA + Math.sign(hB - hA) * maxDh;
    } else {
      hA = hB + Math.sign(hA - hB) * maxDh;
    }
  }
  return {
    leftHeightM: Math.round(hA * 100) / 100,
    rightHeightM: Math.round(hB * 100) / 100,
  };
}

export function solveDryingRack(config: DryingRackConfig): DryingRackTelemetry {
  const L = Math.max(config.ropeLengthM, 1.5);
  const d = clampSpanForRope(config.spanM, L);
  const { leftHeightM: yA, rightHeightM: yB } = clampHeightPair(
    config.leftHeightM,
    config.rightHeightM,
    d,
    L,
    'right'
  );

  const xA = -d / 2;
  const xB = d / 2;
  const weightN = config.massKg * config.gravity;

  if (config.knotMode === 'slip') {
    const sinTheta = Math.min(0.992, d / L);
    const cosTheta = Math.sqrt(Math.max(1e-4, 1 - sinTheta * sinTheta));
    const tanTheta = sinTheta / cosTheta;
    const dh = yB - yA;

    const L1 = Math.max(0.08, 0.5 * (L - dh / cosTheta));
    const L2 = Math.max(0.08, L - L1);

    const hookX = xA + L1 * sinTheta;
    const hookY = yA - L1 * cosTheta;

    const thetaDeg = (Math.asin(sinTheta) * 180) / Math.PI;
    const tensionN = weightN / (2 * cosTheta);
    const txN = tensionN * sinTheta;
    const tyN = tensionN * cosTheta;

    // Extension of AO meets x = xB at y = yA - d / tanTheta
    const proofPointY = yA - d / tanTheta;

    return {
      hookX,
      hookY,
      leftX: xA,
      rightX: xB,
      leftY: yA,
      rightY: yB,
      leftLenM: L1,
      rightLenM: L2,
      theta1Deg: thetaDeg,
      theta2Deg: thetaDeg,
      t1N: tensionN,
      t2N: tensionN,
      weightN,
      t1xN: txN,
      t2xN: txN,
      t1yN: tyN,
      t2yN: tyN,
      proofPointY,
      valid: true,
    };
  }

  // Fixed-knot mode (死结): exact circle-circle intersection for fixed segment lengths L1, L2
  const L1 = L * config.fixedRatio;
  const L2 = L - L1;
  const abDx = xB - xA;
  const abDy = yB - yA;
  const distAB = Math.hypot(abDx, abDy);

  if (distAB >= L1 + L2 - 0.01 || distAB <= Math.abs(L1 - L2) + 0.01) {
    // Fallback to slip-knot if geometry becomes degenerate
    return solveDryingRack({ ...config, knotMode: 'slip' });
  }

  const a = (L1 * L1 - L2 * L2 + distAB * distAB) / (2 * distAB);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const midX = xA + (a / distAB) * abDx;
  const midY = yA + (a / distAB) * abDy;

  // Lower intersection (hanging under gravity)
  const perpX = abDy / distAB;
  const perpY = -abDx / distAB;
  const hookX = midX + h * perpX;
  const hookY = midY + h * perpY;

  // Unit vectors along OA and OB
  const u1x = (xA - hookX) / L1;
  const u1y = (yA - hookY) / L1;
  const u2x = (xB - hookX) / L2;
  const u2y = (yB - hookY) / L2;

  // Solve: T1*u1x + T2*u2x = 0, T1*u1y + T2*u2y = G
  const det = u1x * u2y - u2x * u1y;
  const valid = Math.abs(det) > 1e-4;
  const t1N = valid ? (-u2x * weightN) / det : 0;
  const t2N = valid ? (u1x * weightN) / det : 0;

  // Angles with the vertical (+Y)
  const theta1Deg = (Math.acos(Math.max(-1, Math.min(1, u1y))) * 180) / Math.PI;
  const theta2Deg = (Math.acos(Math.max(-1, Math.min(1, u2y))) * 180) / Math.PI;

  return {
    hookX,
    hookY,
    leftX: xA,
    rightX: xB,
    leftY: yA,
    rightY: yB,
    leftLenM: L1,
    rightLenM: L2,
    theta1Deg,
    theta2Deg,
    t1N: Math.max(0, t1N),
    t2N: Math.max(0, t2N),
    weightN,
    t1xN: Math.abs(t1N * u1x),
    t2xN: Math.abs(t2N * u2x),
    t1yN: t1N * u1y,
    t2yN: t2N * u2y,
    proofPointY: hookY,
    valid: valid && t1N > 0 && t2N > 0,
  };
}

/**
 * Computes ellipse parameters for a taut rope of fixed length L anchored at A(xA, yA) and B(xB, yB),
 * plus the exact gravity equilibrium angle phiEq in (0, pi).
 */
export function getTautRopeEllipse(
  xA: number,
  yA: number,
  xB: number,
  yB: number,
  L: number
): {
  cx: number;
  cy: number;
  ux: number;
  uy: number;
  vx: number;
  vy: number;
  a: number;
  b: number;
  phiEq: number;
} {
  const dx = xB - xA;
  const dy = yB - yA;
  const dist = Math.max(1e-4, Math.hypot(dx, dy));
  const c = dist / 2;
  const a = Math.max(c + 0.02, L / 2);
  const b = Math.sqrt(Math.max(1e-5, a * a - c * c));
  const ux = dx / dist;
  const uy = dy / dist;
  // Downward perpendicular unit vector
  const vx = uy;
  const vy = -ux;
  const cx = (xA + xB) / 2;
  const cy = (yA + yB) / 2;
  // Gravity equilibrium maximizes downward depth -P_y = -cy + a*uy*cos(phi) + b*ux*sin(phi)
  const phiEq = Math.atan2(b * ux, a * uy);
  return { cx, cy, ux, uy, vx, vy, a, b, phiEq };
}

/**
 * Evaluates hook position (x, y) and instantaneous tension/angle telemetry for a given ellipse angle phi
 * (used when the user drags the garment off-equilibrium along the taut rope and releases it to glide back).
 */
export function solveSlipRopeAtPhi(
  config: DryingRackConfig,
  phi: number
): DryingRackTelemetry {
  const base = solveDryingRack(config);
  const ell = getTautRopeEllipse(
    base.leftX,
    base.leftY,
    base.rightX,
    base.rightY,
    config.ropeLengthM
  );
  const clampedPhi = Math.max(0.24, Math.min(Math.PI - 0.24, phi));
  const hookX =
    ell.cx - ell.a * Math.cos(clampedPhi) * ell.ux + ell.b * Math.sin(clampedPhi) * ell.vx;
  const hookY =
    ell.cy - ell.a * Math.cos(clampedPhi) * ell.uy + ell.b * Math.sin(clampedPhi) * ell.vy;

  const L1 = Math.hypot(base.leftX - hookX, base.leftY - hookY);
  const L2 = Math.hypot(base.rightX - hookX, base.rightY - hookY);
  const u1x = (base.leftX - hookX) / Math.max(L1, 1e-4);
  const u1y = (base.leftY - hookY) / Math.max(L1, 1e-4);
  const u2x = (base.rightX - hookX) / Math.max(L2, 1e-4);
  const u2y = (base.rightY - hookY) / Math.max(L2, 1e-4);

  const theta1Deg = (Math.acos(Math.max(-1, Math.min(1, u1y))) * 180) / Math.PI;
  const theta2Deg = (Math.acos(Math.max(-1, Math.min(1, u2y))) * 180) / Math.PI;

  // Instantaneous tension magnitude while held / gliding back
  const det = u1x * u2y - u2x * u1y;
  const valid = Math.abs(det) > 1e-4;
  const t1N = valid ? Math.max(0, (-u2x * base.weightN) / det) : base.t1N;
  const t2N = valid ? Math.max(0, (u1x * base.weightN) / det) : base.t2N;

  return {
    ...base,
    hookX,
    hookY,
    leftLenM: L1,
    rightLenM: L2,
    theta1Deg,
    theta2Deg,
    t1N,
    t2N,
    t1xN: Math.abs(t1N * u1x),
    t2xN: Math.abs(t2N * u2x),
    t1yN: t1N * u1y,
    t2yN: t2N * u2y,
  };
}

/**
 * Computes slip-knot tension T(d) for plotting the exact T-d curve.
 */
export function computeSlipTension(d: number, L: number, weightN: number): number {
  const ratio = Math.min(0.96, d / L);
  const cosTheta = Math.sqrt(Math.max(1e-4, 1 - ratio * ratio));
  return weightN / (2 * cosTheta);
}
