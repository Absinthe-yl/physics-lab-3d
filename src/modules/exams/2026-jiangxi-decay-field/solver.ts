import {
  CAPACITOR_LENGTH_D,
  CYLINDER_LENGTH_D,
  DecayExamParams,
  DecaySimState,
  SolvedDecaySummary,
  SPEED_RATIO_ALPHA_TO_TH,
} from './types';

/**
 * Exact 3D analytical solver for 2026 江西名校联盟高三教学质量监测卷（一）第14题.
 *
 * Dimensionless natural units:
 * - Length unit = d (cylinder inner diameter = capacitor plate separation = 1.0)
 * - Nominal cyclotron frequency of Th-234 at B = B0: omega0 = 1.0
 * - Nominal launch speed of Th-234 (at exact wall tangency R = d/4): v1 = 0.25 / sin(theta)
 * - Launch speed of alpha particle (momentum conservation): v_alpha = 58.5 * v1 = 14.625 / sin(theta)
 * - Nominal electric acceleration of alpha (at exact upper plate tangency y_max = d/2):
 *     a_alpha0 = (v_alpha * sin(theta))^2 / d = 14.625^2 = 213.890625
 *
 * Coordinate system (in units of d):
 * - Origin (0, 0, 0) : Decay point on centerline at junction of cylinder (x < 0) and capacitor (x > 0)
 * - Magnetic field   : B = (-B, 0, 0) inside cylinder x in [-CYLINDER_LENGTH_D, 0], y^2 + z^2 <= 0.25
 * - Electric field   : E = (0, -E, 0) inside capacitor x in [0, CAPACITOR_LENGTH_D], |y| <= 0.5
 */
export class DecayFieldSolver {
  public readonly params: DecayExamParams;
  public readonly summary: SolvedDecaySummary;

  private readonly v1: number;
  private readonly vAlpha: number;
  private readonly aAlpha: number;
  private readonly omega1: number;
  private readonly thRadius: number;
  private readonly alphaTimeScale: number;

  constructor(params: DecayExamParams) {
    this.params = { ...params };
    const thetaRad = (params.thetaDeg * Math.PI) / 180;
    const sinT = Math.sin(thetaRad);
    const cosT = Math.cos(thetaRad);
    const cotT = cosT / sinT;

    // Exact launch velocities in dimensionless units (d = 1, omega0 = 1)
    this.v1 = 0.25 / sinT;
    this.vAlpha = SPEED_RATIO_ALPHA_TO_TH * this.v1;

    // Magnetic field effect on Th-234
    this.omega1 = params.bRatio;
    this.thRadius = (this.v1 * sinT) / this.omega1; // = 0.25 / bRatio

    // Electric field effect on alpha
    const aAlpha0 = (this.vAlpha * sinT) * (this.vAlpha * sinT); // exact y_max = 0.5 when eRatio = 1
    this.aAlpha = aAlpha0 * params.eRatio;

    // --- Daughter Th-234 key event & end time ---
    const thMaxRadialD = 2 * this.thRadius;
    const thVxMag = this.v1 * cosT;
    const thExitTime = CYLINDER_LENGTH_D / Math.max(thVxMag, 1e-4);

    let thStatus: 'tangent' | 'inside' | 'hit-wall';
    let thKeyPhaseRad: number;
    let thEndTime: number;

    if (Math.abs(params.bRatio - 1.0) < 0.015) {
      thStatus = 'tangent';
      thKeyPhaseRad = Math.PI;
      thEndTime = Math.min(thExitTime, (4.2 * Math.PI) / this.omega1);
    } else if (params.bRatio > 1.0) {
      thStatus = 'inside';
      thKeyPhaseRad = Math.PI;
      thEndTime = Math.min(thExitTime, (4.2 * Math.PI) / this.omega1);
    } else {
      // 2R > 0.5 => hits cylinder wall when 2R * sin(phi/2) = 0.5
      thStatus = 'hit-wall';
      const sinHalf = Math.min(1, 0.5 / thMaxRadialD);
      thKeyPhaseRad = 2 * Math.asin(sinHalf);
      const hitT = thKeyPhaseRad / this.omega1;
      thEndTime = Math.min(thExitTime, hitT);
    }

    const thKeyTime = thKeyPhaseRad / this.omega1;
    const thKeyXD = -thVxMag * thKeyTime;
    const thKeyYD = -this.thRadius * Math.sin(thKeyPhaseRad);
    const thKeyZD = -this.thRadius * (1 - Math.cos(thKeyPhaseRad));
    const thPitchD = thVxMag * ((2 * Math.PI) / this.omega1);

    // --- Alpha particle key event & end time (in real omega0*t units) ---
    const vy0 = this.vAlpha * sinT;
    const vx0 = this.vAlpha * cosT;
    const alphaPeakYD = (vy0 * vy0) / (2 * this.aAlpha); // 0.5 / eRatio

    let alphaStatus: 'tangent' | 'below' | 'hit-plate';
    let alphaKeyRealT: number;
    let alphaEndRealT: number;
    const tCapExit = CAPACITOR_LENGTH_D / Math.max(vx0, 1e-4);

    if (Math.abs(params.eRatio - 1.0) < 0.015) {
      alphaStatus = 'tangent';
      alphaKeyRealT = vy0 / this.aAlpha;
      // Hits lower plate y = -0.5 when vy0*t - 0.5*a*t^2 = -0.5
      const tLower = (vy0 + Math.sqrt(vy0 * vy0 + this.aAlpha)) / this.aAlpha;
      alphaEndRealT = Math.min(tCapExit, tLower);
    } else if (params.eRatio > 1.0) {
      alphaStatus = 'below';
      alphaKeyRealT = vy0 / this.aAlpha;
      const tLower = (vy0 + Math.sqrt(vy0 * vy0 + this.aAlpha)) / this.aAlpha;
      alphaEndRealT = Math.min(tCapExit, tLower);
    } else {
      // Hits upper plate y = +0.5 before reaching peak
      alphaStatus = 'hit-plate';
      const disc = Math.max(0, vy0 * vy0 - this.aAlpha);
      alphaKeyRealT = (vy0 - Math.sqrt(disc)) / this.aAlpha;
      alphaEndRealT = Math.min(tCapExit, alphaKeyRealT);
    }

    const alphaKeyXD = vx0 * alphaKeyRealT;

    // --- Timeline mapping ---
    // Animation duration ~ 8.0s (clean scrubber units)
    const syncedAlphaFactor = thKeyTime / Math.max(alphaKeyRealT, 1e-6);
    this.alphaTimeScale =
      params.timeMode === 'synced' ? 1 / syncedAlphaFactor : 1.0;

    // Total timeline duration in animation time units (scaled to Th real time)
    const totalDuration = Math.max(thEndTime, 1.5) + 0.35;
    const tAlphaKey =
      params.timeMode === 'synced' ? thKeyTime : alphaKeyRealT;

    this.summary = {
      thetaRad,
      sinTheta: sinT,
      cosTheta: cosT,
      cotTheta: cotT,
      thRadiusD: this.thRadius,
      thMaxRadialD,
      thPitchD,
      thOmega: this.omega1,
      thSpeed: this.v1,
      thStatus,
      thKeyPhaseRad,
      tThKey: thKeyTime,
      thKeyXD,
      thKeyYD,
      thKeyZD,
      thEndTime,
      alphaPeakYD,
      alphaStatus,
      alphaKeyXD,
      alphaKeyRealT,
      alphaEndRealT,
      tAlphaKey,
      totalDuration,
      syncedAlphaFactor,
    };
  }

  public sample(rawT: number): DecaySimState {
    const t = Math.max(0, Math.min(rawT, this.summary.totalDuration));
    const {
      sinTheta,
      cosTheta,
      thEndTime,
      thStatus,
      tThKey,
      alphaEndRealT,
      alphaKeyRealT,
      alphaStatus,
    } = this.summary;

    const decayed = t > 1e-5;
    const decayFlash = decayed && t < 0.45 ? 1 - t / 0.45 : 0;

    // 1. Daughter Th-234 state
    const tTh = Math.min(t, thEndTime);
    const phi = this.omega1 * tTh;
    const thX = -this.v1 * cosTheta * tTh;
    const thY = -this.thRadius * Math.sin(phi);
    const thZ = -this.thRadius * (1 - Math.cos(phi));
    const thRadialD = Math.hypot(thY, thZ);

    const thActive = decayed && t < thEndTime - 1e-5;
    const thVx = -this.v1 * cosTheta;
    const thVy = -this.v1 * sinTheta * Math.cos(phi);
    const thVz = -this.v1 * sinTheta * Math.sin(phi);

    // Lorentz force F = q (v x B), with B along -x:
    // (thVx, thVy, thVz) x (-1, 0, 0) = (0, +thVz, -thVy)
    const fMag = Math.hypot(thVz, -thVy);
    const thFx = 0;
    const thFy = fMag > 1e-6 ? thVz / fMag : 0;
    const thFz = fMag > 1e-6 ? -thVy / fMag : -1;

    const thReachedKey = t >= tThKey - 1e-4;
    let thPhaseLabel = '静止铀-238核';
    if (decayed) {
      if (!thActive) {
        thPhaseLabel = thStatus === 'hit-wall' ? '撞击圆筒内壁' : '穿出圆筒左端';
      } else if (Math.abs(t - tThKey) < 0.14 && thStatus === 'tangent') {
        thPhaseLabel = '与圆筒内壁相切';
      } else {
        thPhaseLabel = '磁场等距螺旋';
      }
    }

    // 2. Alpha He-4 state
    const tAlphaReal = Math.min(t * this.alphaTimeScale, alphaEndRealT);
    const alphaX = this.vAlpha * cosTheta * tAlphaReal;
    const alphaY =
      this.vAlpha * sinTheta * tAlphaReal - 0.5 * this.aAlpha * tAlphaReal * tAlphaReal;

    const alphaVx = this.vAlpha * cosTheta;
    const alphaVy = this.vAlpha * sinTheta - this.aAlpha * tAlphaReal;
    const alphaActive = decayed && t * this.alphaTimeScale < alphaEndRealT - 1e-6;
    const alphaReachedKey = t * this.alphaTimeScale >= alphaKeyRealT - 1e-6;

    let alphaPhaseLabel = '静止铀-238核';
    if (decayed) {
      if (!alphaActive) {
        alphaPhaseLabel =
          alphaStatus === 'hit-plate'
            ? '撞击上极板'
            : alphaY <= -0.49
              ? '抵达下极板'
              : '飞出电容器';
      } else if (Math.abs(t * this.alphaTimeScale - alphaKeyRealT) < alphaKeyRealT * 0.08) {
        alphaPhaseLabel = alphaStatus === 'tangent' ? '与上极板相切' : '到达最高点';
      } else if (alphaVy > 0) {
        alphaPhaseLabel = '电场斜上减速';
      } else {
        alphaPhaseLabel = '电场斜下加速';
      }
    }

    return {
      t,
      decayed,
      decayFlash,
      thX,
      thY,
      thZ,
      thVx,
      thVy,
      thVz,
      thFx,
      thFy,
      thFz,
      thRadialD,
      thPhaseRad: phi,
      thActive,
      thPhaseLabel,
      thReachedKey,
      alphaX,
      alphaY,
      alphaVx,
      alphaVy,
      alphaActive,
      alphaPhaseLabel,
      alphaReachedKey,
    };
  }

  /**
   * Precomputes exact 3D points along the full Th-234 helix and alpha parabola.
   */
  public sampleFullTrajectories(steps = 220): {
    thPoints: Array<{ x: number; y: number; z: number; t: number }>;
    alphaPoints: Array<{ x: number; y: number; z: number; t: number }>;
  } {
    const thPoints: Array<{ x: number; y: number; z: number; t: number }> = [];
    const alphaPoints: Array<{ x: number; y: number; z: number; t: number }> = [];
    const { thEndTime, alphaEndRealT, sinTheta, cosTheta } = this.summary;

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const tTh = u * thEndTime;
      const phi = this.omega1 * tTh;
      thPoints.push({
        x: -this.v1 * cosTheta * tTh,
        y: -this.thRadius * Math.sin(phi),
        z: -this.thRadius * (1 - Math.cos(phi)),
        t: tTh,
      });

      const tA = u * alphaEndRealT;
      alphaPoints.push({
        x: this.vAlpha * cosTheta * tA,
        y: this.vAlpha * sinTheta * tA - 0.5 * this.aAlpha * tA * tA,
        z: 0,
        t: tA / this.alphaTimeScale,
      });
    }

    return { thPoints, alphaPoints };
  }
}
