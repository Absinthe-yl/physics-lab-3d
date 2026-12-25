import {
  CHARGE_EXCLUSION_R_M,
  ChargeMode,
  DualChargeTelemetry,
  FIELD_X_LIMIT_M,
  FIELD_Y_LIMIT_M,
} from './types';

/**
 * Canonical high-school unit scaling:
 * Q = 1.0 uC, k = 9.0e9 N m^2 / C^2  =>  kQ = 9.0 kN m^2 / C = 9.0 kV m.
 * At r = 1.0 m: |E| = 9.0 kN/C, phi = 9.0 kV.
 */
export const KQ_UNIT = 9.0;

const SINGULARITY_EPS = 0.12;

export function getChargeSigns(mode: ChargeMode): [number, number] {
  return mode === 'opposite' ? [1, -1] : [1, 1];
}

/**
 * Evaluates exact electrostatic field (Ex, Ey, |E|) in kN/C and potential phi in kV
 * for two point charges at (-a, 0) and (+a, 0).
 */
export function evaluateField(
  x: number,
  y: number,
  a: number,
  mode: ChargeMode
): DualChargeTelemetry {
  const [q1, q2] = getChargeSigns(mode);

  const dx1 = x + a;
  const dy1 = y;
  const r1Raw = Math.hypot(dx1, dy1);
  const r1 = Math.max(r1Raw, SINGULARITY_EPS);

  const dx2 = x - a;
  const dy2 = y;
  const r2Raw = Math.hypot(dx2, dy2);
  const r2 = Math.max(r2Raw, SINGULARITY_EPS);

  const invR1Cube = 1 / (r1 * r1 * r1);
  const invR2Cube = 1 / (r2 * r2 * r2);

  const ex = KQ_UNIT * (q1 * dx1 * invR1Cube + q2 * dx2 * invR2Cube);
  const ey = KQ_UNIT * (q1 * dy1 * invR1Cube + q2 * dy2 * invR2Cube);
  const eMag = Math.hypot(ex, ey);
  const phi = KQ_UNIT * (q1 / r1 + q2 / r2);
  const eAngleDeg = eMag > 1e-4 ? (Math.atan2(ey, ex) * 180) / Math.PI : 0;

  return {
    x,
    y,
    ex,
    ey,
    eMag,
    phi,
    eAngleDeg,
    r1: r1Raw,
    r2: r2Raw,
    nearSingularity: r1Raw < CHARGE_EXCLUSION_R_M + 0.02 || r2Raw < CHARGE_EXCLUSION_R_M + 0.02,
  };
}

/**
 * Clamps probe coordinates inside the optical bench plane and outside source charge spheres.
 */
export function clampProbePosition(
  rawX: number,
  rawY: number,
  a: number
): { x: number; y: number } {
  let x = Math.max(-FIELD_X_LIMIT_M, Math.min(FIELD_X_LIMIT_M, rawX));
  let y = Math.max(-FIELD_Y_LIMIT_M, Math.min(FIELD_Y_LIMIT_M, rawY));

  const charges = [-a, a];
  for (const cx of charges) {
    const dx = x - cx;
    const dy = y;
    const dist = Math.hypot(dx, dy);
    if (dist < CHARGE_EXCLUSION_R_M) {
      if (dist < 1e-4) {
        x = cx;
        y = CHARGE_EXCLUSION_R_M;
      } else {
        x = cx + (dx / dist) * CHARGE_EXCLUSION_R_M;
        y = (dy / dist) * CHARGE_EXCLUSION_R_M;
      }
    }
  }

  x = Math.max(-FIELD_X_LIMIT_M, Math.min(FIELD_X_LIMIT_M, x));
  y = Math.max(-FIELD_Y_LIMIT_M, Math.min(FIELD_Y_LIMIT_M, y));
  return { x, y };
}

/**
 * Smooth potential height mapping (world units) for the 3D potential surface phi(x, y).
 * Preserves sign symmetry: phi = 0 maps strictly to 0; peaks saturate cleanly without clipping.
 */
export function potentialToSurfaceHeight(phiKv: number): number {
  const maxPeak = 1.65;
  const maxValley = 1.05;
  if (phiKv >= 0) {
    return maxPeak * Math.tanh(phiKv / 18.0);
  }
  return maxValley * Math.tanh(phiKv / 18.0);
}

export interface FieldLineData {
  points: { x: number; y: number }[];
  /** Mid-curve arrow markers for direction chevrons */
  chevrons: { x: number; y: number; dx: number; dy: number }[];
}

function unitFieldDir(
  x: number,
  y: number,
  a: number,
  mode: ChargeMode,
  sign: 1 | -1
): { dx: number; dy: number; mag: number } {
  const { ex, ey, eMag } = evaluateField(x, y, a, mode);
  if (eMag < 1e-5) {
    return { dx: 0, dy: 0, mag: 0 };
  }
  return {
    dx: (sign * ex) / eMag,
    dy: (sign * ey) / eMag,
    mag: eMag,
  };
}

/**
 * Traces a single electric field line via fixed-step 4th-order Runge-Kutta (RK4).
 */
function traceFieldLineRK4(
  startX: number,
  startY: number,
  a: number,
  mode: ChargeMode,
  directionSign: 1 | -1,
  maxSteps = 220,
  stepSize = 0.055
): FieldLineData {
  const pts: { x: number; y: number }[] = [{ x: startX, y: startY }];
  let x = startX;
  let y = startY;

  const stopRadius = 0.24;
  const boundX = FIELD_X_LIMIT_M + 0.08;
  const boundY = FIELD_Y_LIMIT_M + 0.08;

  for (let i = 0; i < maxSteps; i++) {
    const k1 = unitFieldDir(x, y, a, mode, directionSign);
    if (k1.mag < 1e-4) break;

    const k2 = unitFieldDir(
      x + 0.5 * stepSize * k1.dx,
      y + 0.5 * stepSize * k1.dy,
      a,
      mode,
      directionSign
    );
    const k3 = unitFieldDir(
      x + 0.5 * stepSize * k2.dx,
      y + 0.5 * stepSize * k2.dy,
      a,
      mode,
      directionSign
    );
    const k4 = unitFieldDir(
      x + stepSize * k3.dx,
      y + stepSize * k3.dy,
      a,
      mode,
      directionSign
    );

    const nx = x + (stepSize / 6) * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx);
    const ny = y + (stepSize / 6) * (k1.dy + 2 * k2.dy + 2 * k3.dy + k4.dy);

    if (Math.abs(nx) > boundX || Math.abs(ny) > boundY) {
      // Clip final segment neatly to table boundary
      const tx = Math.abs(nx - x) > 1e-6 ? (Math.sign(nx) * boundX - x) / (nx - x) : 2;
      const ty = Math.abs(ny - y) > 1e-6 ? (Math.sign(ny) * boundY - y) / (ny - y) : 2;
      const t = Math.max(0, Math.min(1, Math.min(tx > 0 ? tx : 2, ty > 0 ? ty : 2)));
      pts.push({ x: x + (nx - x) * t, y: y + (ny - y) * t });
      break;
    }

    x = nx;
    y = ny;
    pts.push({ x, y });

    // Terminate cleanly if reaching a sink charge
    const d1 = Math.hypot(x + a, y);
    const d2 = Math.hypot(x - a, y);
    if (i > 4 && (d1 < stopRadius || d2 < stopRadius)) {
      break;
    }
  }

  // If traced backward (into -Q), reverse so points always run along +E direction
  if (directionSign === -1) {
    pts.reverse();
  }

  // Compute arc length to place 1 or 2 clean direction chevrons
  const chevrons: { x: number; y: number; dx: number; dy: number }[] = [];
  if (pts.length >= 6) {
    const cumLen: number[] = [0];
    for (let i = 1; i < pts.length; i++) {
      cumLen.push(cumLen[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    }
    const totalLen = cumLen[cumLen.length - 1];
    const fracs = totalLen > 2.4 ? [0.35, 0.68] : [0.5];
    for (const frac of fracs) {
      const targetLen = totalLen * frac;
      let idx = 1;
      while (idx < cumLen.length - 1 && cumLen[idx] < targetLen) idx++;
      const pA = pts[Math.max(0, idx - 1)];
      const pB = pts[Math.min(pts.length - 1, idx + 1)];
      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const len = Math.hypot(dx, dy);
      if (len > 1e-4) {
        chevrons.push({
          x: pts[idx].x,
          y: pts[idx].y,
          dx: dx / len,
          dy: dy / len,
        });
      }
    }
  }

  return { points: pts, chevrons };
}

/**
 * Generates canonical symmetric electric field lines for opposite (+Q, -Q) or like (+Q, +Q) charges.
 */
export function computeFieldLines(a: number, mode: ChargeMode): FieldLineData[] {
  const lines: FieldLineData[] = [];
  const seedR = 0.27;

  if (mode === 'opposite') {
    // 14 rays launched uniformly from +Q at (-a, 0)
    const count = 14;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const sx = -a + Math.cos(angle) * seedR;
      const sy = Math.sin(angle) * seedR;
      lines.push(traceFieldLineRK4(sx, sy, a, mode, 1));
    }
    // Additional incoming rays terminating on -Q from the right side for visual symmetry
    const incomingAngles = [-0.62, -0.31, 0, 0.31, 0.62];
    for (const ang of incomingAngles) {
      const sx = a + Math.cos(ang) * seedR;
      const sy = Math.sin(ang) * seedR;
      lines.push(traceFieldLineRK4(sx, sy, a, mode, -1));
    }
  } else {
    // Like charges (+Q, +Q): 10 symmetric rays from each charge (avoiding exact 0/pi collision clutter)
    const offsets = [0.22, 0.56, 0.94, 1.38, 1.88, 2.46, 3.14159];
    // Left +Q at (-a, 0)
    for (const ang of offsets) {
      lines.push(traceFieldLineRK4(-a + Math.cos(ang) * seedR, Math.sin(ang) * seedR, a, mode, 1));
      if (ang > 0.01 && ang < 3.13) {
        lines.push(
          traceFieldLineRK4(-a + Math.cos(-ang) * seedR, Math.sin(-ang) * seedR, a, mode, 1)
        );
      }
    }
    // Right +Q at (+a, 0) — mirror symmetry
    for (const ang of offsets) {
      const mirrored = Math.PI - ang;
      lines.push(
        traceFieldLineRK4(a + Math.cos(mirrored) * seedR, Math.sin(mirrored) * seedR, a, mode, 1)
      );
      if (ang > 0.01 && ang < 3.13) {
        lines.push(
          traceFieldLineRK4(
            a + Math.cos(-mirrored) * seedR,
            Math.sin(-mirrored) * seedR,
            a,
            mode,
            1
          )
        );
      }
    }
  }

  return lines;
}

export interface ProfileSample {
  coord: number;
  eMag: number;
  phi: number;
  nearCharge: boolean;
}

/**
 * Samples |E| and phi along either the connecting line (x-axis, y = 0)
 * or the perpendicular bisector (y-axis, x = 0) for synchronized 2D graphs.
 */
export function sampleAxisProfile(
  axis: 'x' | 'y',
  a: number,
  mode: ChargeMode,
  samples = 160
): ProfileSample[] {
  const limit = axis === 'x' ? FIELD_X_LIMIT_M : FIELD_Y_LIMIT_M;
  const out: ProfileSample[] = [];
  for (let i = 0; i <= samples; i++) {
    const coord = -limit + (i / samples) * (2 * limit);
    const x = axis === 'x' ? coord : 0;
    const y = axis === 'y' ? coord : 0;
    const nearCharge = axis === 'x' && (Math.abs(coord + a) < 0.24 || Math.abs(coord - a) < 0.24);
    const tel = evaluateField(x, y, a, mode);
    out.push({
      coord,
      eMag: tel.eMag,
      phi: tel.phi,
      nearCharge,
    });
  }
  return out;
}
