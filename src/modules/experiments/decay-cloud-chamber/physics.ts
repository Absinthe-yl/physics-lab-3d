import {
  CloudChamberDerived,
  CloudChamberParams,
  CloudChamberSimState,
  DECAY_SPECS,
  TIMELINE_DURATION,
} from './types';

/**
 * Analytical solver for stationary parent nucleus decay inside a uniform
 * vertically downward magnetic field B = (0, -B, 0) (into-plane ⊗ from top view).
 *
 * Momentum conservation: p_light + p_heavy = 0 => p_light = p_heavy = p.
 * Cyclotron radius: R = p / (|q| B) ∝ 1 / |q|.
 *
 * Coordinate convention (Three.js right-handed):
 * - +X: right, +Y: up, +Z: front (down in top view)
 * - B = (0, -B, 0)
 * - Lorentz force: F = q (v × B)
 *
 * Mode 1: α decay (both q > 0)
 * - α (+2e): v0 = (0, 0, +v) => v × B = (+vB, 0, 0) => F0 along +X => center (+R_light, 0)
 *   x(θ) = R_light (1 - cos θ), z(θ) = +R_light sin θ
 * - Daughter (+Z1 e): v0 = (0, 0, -v) => v × B = (-vB, 0, 0) => F0 along -X => center (-R_heavy, 0)
 *   x(φ) = -R_heavy (1 - cos φ), z(φ) = -R_heavy sin φ
 * => Externally tangent circles (外切圆) at (0, 0).
 *
 * Mode 2: β decay (q_light = -e < 0, q_heavy = +Z1 e > 0)
 * - β (-e): v0 = (0, 0, -v) => v × B = (-vB, 0, 0) => q(v × B) along +X => center (+R_light, 0)
 *   x(θ) = R_light (1 - cos θ), z(θ) = -R_light sin θ
 * - Daughter (+Z1 e): v0 = (0, 0, +v) => v × B = (+vB, 0, 0) => q(v × B) along +X => center (+R_heavy, 0)
 *   x(φ) = R_heavy (1 - cos φ), z(φ) = +R_heavy sin φ
 * => Internally tangent circles (内切圆) at (0, 0), both on +X side.
 */
export class CloudChamberPhysics {
  public readonly params: CloudChamberParams;
  public readonly derived: CloudChamberDerived;

  constructor(params: CloudChamberParams) {
    this.params = { ...params };
    this.derived = CloudChamberPhysics.computeDerived(this.params);
  }

  private static computeDerived(params: CloudChamberParams): CloudChamberDerived {
    const spec = DECAY_SPECS[params.mode];
    const isAlpha = params.mode === 'alpha';

    const displayRatio =
      params.scaleMode === 'schematic'
        ? spec.schematicRatio
        : Math.max(2, Math.min(12, Math.round(params.customChargeRatio)));

    const theoreticalRatio =
      params.scaleMode === 'schematic' ? spec.exactRadiusRatio : displayRatio;

    // Base light-particle radius at B = 1.0 B0, chosen so 2*rLight <= 3.7 < 4.2 even at B = 0.75
    const baseRLight = isAlpha ? 1.32 : 1.38;
    const rLight = baseRLight / params.bField;
    const rHeavy = rLight / displayRatio;

    const centerLightX = rLight;
    const centerHeavyX = isAlpha ? -rHeavy : rHeavy;

    const lightInitDirZ = isAlpha ? 1 : -1;
    const heavyInitDirZ = isAlpha ? -1 : 1;

    const lightForceDirX = 1;
    const heavyForceDirX = isAlpha ? -1 : 1;

    return {
      spec,
      displayRatio,
      theoreticalRatio,
      rLight,
      rHeavy,
      centerLightX,
      centerHeavyX,
      lightInitDirZ,
      heavyInitDirZ,
      lightForceDirX,
      heavyForceDirX,
    };
  }

  public sample(rawTime: number): CloudChamberSimState {
    const t = Math.max(0, Math.min(TIMELINE_DURATION, rawTime));
    const progress = t / TIMELINE_DURATION;
    const decayed = t > 1e-4;
    const decayFlash = decayed ? Math.max(0, 1 - t / 0.45) : 0;

    const angle = progress * Math.PI * 2;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const { rLight, rHeavy } = this.derived;
    const isAlpha = this.params.mode === 'alpha';

    // Light particle (always centered at +rLight)
    const lx = rLight * (1 - cosA);
    const lz = isAlpha ? rLight * sinA : -rLight * sinA;
    // Unit tangent velocity direction
    const lvx = sinA;
    const lvz = isAlpha ? cosA : -cosA;
    // Unit radial Lorentz force direction (toward center (+rLight, 0))
    const lfx = cosA;
    const lfz = isAlpha ? -sinA : sinA;

    // Heavy daughter nucleus
    const hx = isAlpha ? -rHeavy * (1 - cosA) : rHeavy * (1 - cosA);
    const hz = isAlpha ? -rHeavy * sinA : rHeavy * sinA;
    // Unit tangent velocity direction
    const hvx = isAlpha ? -sinA : sinA;
    const hvz = isAlpha ? -cosA : cosA;
    // Unit radial Lorentz force direction (toward center (-rHeavy, 0) for alpha, (+rHeavy, 0) for beta)
    const hfx = isAlpha ? -cosA : cosA;
    const hfz = isAlpha ? sinA : -sinA;

    return {
      t,
      decayed,
      decayFlash,
      progress,
      light: {
        x: lx,
        z: lz,
        vx: lvx,
        vz: lvz,
        fx: lfx,
        fz: lfz,
        angleRad: angle,
      },
      heavy: {
        x: hx,
        z: hz,
        vx: hvx,
        vz: hvz,
        fx: hfx,
        fz: hfz,
        angleRad: angle,
      },
    };
  }

  /**
   * Generates dense 3D trajectory points for one full revolution (0 .. 2π).
   */
  public buildCirclePoints(
    which: 'light' | 'heavy',
    segments: number
  ): { x: number; z: number }[] {
    const pts: { x: number; z: number }[] = [];
    for (let i = 0; i <= segments; i++) {
      const frac = i / segments;
      const state = this.sample(frac * TIMELINE_DURATION);
      const p = which === 'light' ? state.light : state.heavy;
      pts.push({ x: p.x, z: p.z });
    }
    return pts;
  }
}
