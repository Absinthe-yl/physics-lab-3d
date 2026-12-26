import {
  KeplerFieldParams,
  KeplerSimState,
  KeplerSummary,
  SQRT3,
} from './types';

/**
 * Exact dimensionless physics solver for:
 * 2025年黑龙江、吉林、辽宁、内蒙古高考真题 第15题
 *
 * Natural units: y₀ = 1, B = 1, q = 1, k = 1, m = B²y₀³/k = 1.
 * - Speed unit: v₀ = kq / (By₀²)
 * - Time unit: t₀ = By₀³ / (kq)
 * - Force unit: F₀ = kq² / y₀²
 */
export class KeplerFieldSolver {
  public readonly params: KeplerFieldParams;
  public readonly summary: KeplerSummary;

  private readonly o1x = -SQRT3;
  private readonly o1y = 0;
  private readonly upx = SQRT3 / 2;
  private readonly upy = 0.5;
  private readonly uPerpX = -0.5;
  private readonly uPerpY = SQRT3 / 2;
  private readonly Q = 48; // -48q fixed charge magnitude

  constructor(params: KeplerFieldParams) {
    this.params = { ...params };

    const isCombined = params.mode === 'combined';
    const radiusR = 2;
    const vArc = isCombined ? 6 : 2;
    const tArc = isCombined ? Math.PI / 9 : Math.PI / 3;
    const tPost = isCombined ? (2 * SQRT3 * Math.PI) / 3 : 1.6;

    this.summary = {
      mode: params.mode,
      radiusR,
      vArc,
      tArc,
      tPost,
      totalDuration: tArc + tPost,
      a: 4,
      b: 2 * SQRT3,
      c: 2,
      e: 0.5,
      M: [0, -1],
      N: [0, 1],
      O1: [-SQRT3, 0],
      C: [-2 * SQRT3, -1],
      A: [-4 * SQRT3, -3],
      uPerigee: [SQRT3 / 2, 0.5],
      uPerp: [-0.5, SQRT3 / 2],
      vApogee: 2,
    };
  }

  /**
   * Solves Kepler's equation M = E - e sin(E) for E in [0, π] using Newton-Raphson.
   */
  private solveKeplerE(meanAnomaly: number, e: number): number {
    const M = Math.max(0, Math.min(Math.PI, meanAnomaly));
    if (M <= 1e-12) return 0;
    if (M >= Math.PI - 1e-12) return Math.PI;

    let E = M + e * Math.sin(M);
    for (let iter = 0; iter < 12; iter++) {
      const f = E - e * Math.sin(E) - M;
      const fp = 1 - e * Math.cos(E);
      const delta = f / fp;
      E -= delta;
      if (Math.abs(delta) < 1e-12) break;
    }
    return Math.max(0, Math.min(Math.PI, E));
  }

  public sample(rawTime: number): KeplerSimState {
    const { tArc, tPost, totalDuration, radiusR, vArc, a, b, e } = this.summary;
    const isCombined = this.params.mode === 'combined';
    const t = Math.max(0, Math.min(totalDuration, rawTime));

    // Stage 1: Circular arc MN in x > 0
    if (t <= tArc + 1e-9) {
      const arcProgress = tArc > 0 ? Math.min(1, t / tArc) : 1;
      const phi = -Math.PI / 6 + (Math.PI / 3) * arcProgress; // -30° -> +30°
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      const x = this.o1x + radiusR * cosP;
      const y = this.o1y + radiusR * sinP;
      const vx = -vArc * sinP;
      const vy = vArc * cosP;
      const r = radiusR;

      // Lorentz force q v x B with B into page (-z): (-vy, vx) * qB = vArc * (-cosP, -sinP)
      const fB = vArc;
      const fBx = -fB * cosP;
      const fBy = -fB * sinP;

      // Coulomb force toward O₁ in combined mode
      const fE = isCombined ? this.Q / (r * r) : 0;
      const fEx = isCombined ? -fE * cosP : 0;
      const fEy = isCombined ? -fE * sinP : 0;

      return {
        t,
        mode: this.params.mode,
        phase: 'arc',
        phaseLabel: isCombined ? '磁场圆弧 MN（复合场）' : '磁场圆弧 MN（纯磁场）',
        x,
        y,
        vx,
        vy,
        speed: vArc,
        r,
        fBx,
        fBy,
        fB,
        fEx,
        fEy,
        fE,
        eccentricAnomaly: 0,
        atApogee: false,
        arcProgress,
        postProgress: 0,
      };
    }

    const dtPost = Math.min(tPost, Math.max(0, t - tArc));
    const postProgress = tPost > 0 ? Math.min(1, dtPost / tPost) : 1;

    // Stage 2 (Mode B): Straight uniform motion in x < 0 (no negative charge)
    if (!isCombined) {
      const vx = vArc * this.uPerpX;
      const vy = vArc * this.uPerpY;
      const x = 0 + vx * dtPost;
      const y = 1 + vy * dtPost;
      const dx = x - this.o1x;
      const dy = y - this.o1y;
      const r = Math.hypot(dx, dy);

      return {
        t,
        mode: this.params.mode,
        phase: 'straight',
        phaseLabel: '无场区匀速直线',
        x,
        y,
        vx,
        vy,
        speed: vArc,
        r,
        fBx: 0,
        fBy: 0,
        fB: 0,
        fEx: 0,
        fEy: 0,
        fE: 0,
        eccentricAnomaly: 0,
        atApogee: false,
        arcProgress: 1,
        postProgress,
      };
    }

    // Stage 2 (Mode A): Exact Kepler ellipse from perigee N (E = 0) to apogee A (E = π)
    const meanAnomaly = Math.PI * postProgress;
    const E = this.solveKeplerE(meanAnomaly, e);
    const cosE = Math.cos(E);
    const sinE = Math.sin(E);

    const xi = a * (cosE - e);
    const eta = b * sinE;

    const x = this.o1x + xi * this.upx + eta * this.uPerpX;
    const y = this.o1y + xi * this.upy + eta * this.uPerpY;

    const dx = x - this.o1x;
    const dy = y - this.o1y;
    const r = Math.hypot(dx, dy);

    // Vis-viva exact speed
    const speed = Math.sqrt(Math.max(0, this.Q * (2 / r - 1 / a)));

    // Exact tangent direction d(r)/dE
    const dXi = -a * sinE;
    const dEta = b * cosE;
    const tx = dXi * this.upx + dEta * this.uPerpX;
    const ty = dXi * this.upy + dEta * this.uPerpY;
    const tLen = Math.hypot(tx, ty) || 1;
    const vx = (tx / tLen) * speed;
    const vy = (ty / tLen) * speed;

    // Pure Coulomb force toward O₁ in x < 0 (B = 0)
    const fE = this.Q / (r * r);
    const fEx = -fE * (dx / r);
    const fEy = -fE * (dy / r);

    const atApogee = postProgress >= 0.996;

    return {
      t,
      mode: this.params.mode,
      phase: 'ellipse',
      phaseLabel: atApogee ? '到达椭圆远点 A（速度反向）' : '库仑场椭圆轨道 NA',
      x,
      y,
      vx,
      vy,
      speed,
      r,
      fBx: 0,
      fBy: 0,
      fB: 0,
      fEx,
      fEy,
      fE,
      eccentricAnomaly: E,
      atApogee,
      arcProgress: 1,
      postProgress,
    };
  }

  /** Sample points along the circular arc MN (physics [x, y]) */
  public sampleArcPoints(segments = 64): [number, number][] {
    const pts: [number, number][] = [];
    const R = this.summary.radiusR;
    for (let i = 0; i <= segments; i++) {
      const phi = -Math.PI / 6 + (Math.PI / 3) * (i / segments);
      pts.push([this.o1x + R * Math.cos(phi), this.o1y + R * Math.sin(phi)]);
    }
    return pts;
  }

  /** Sample points along the ellipse for E in [eStart, eEnd] */
  public sampleEllipsePoints(
    eStart: number,
    eEnd: number,
    segments = 128
  ): [number, number][] {
    const pts: [number, number][] = [];
    const { a, b, e } = this.summary;
    for (let i = 0; i <= segments; i++) {
      const E = eStart + (eEnd - eStart) * (i / segments);
      const xi = a * (Math.cos(E) - e);
      const eta = b * Math.sin(E);
      pts.push([
        this.o1x + xi * this.upx + eta * this.uPerpX,
        this.o1y + xi * this.upy + eta * this.uPerpY,
      ]);
    }
    return pts;
  }

  /** Sample points along the straight post-N ray (magnetic-only mode) */
  public sampleStraightPoints(segments = 48): [number, number][] {
    const pts: [number, number][] = [];
    const tPost = 1.6;
    const vx = 2 * this.uPerpX;
    const vy = 2 * this.uPerpY;
    for (let i = 0; i <= segments; i++) {
      const dt = tPost * (i / segments);
      pts.push([vx * dt, 1 + vy * dt]);
    }
    return pts;
  }
}
