import { CameraPresetConfig } from '../../../core/types';

export type FluidMode = 'fountain' | 'wind-turbine';
export type CollisionMode = 'splash' | 'rebound';
export type FluidCameraPresetId = 'front' | 'angle' | 'detail';

export const WATER_DENSITY = 1000; // kg/m³
export const AIR_DENSITY = 1.2; // kg/m³
export const GRAVITY = 10; // m/s² (Chinese high-school physics standard)
export const BETZ_LIMIT_PCT = 59.3;

export const FOUNTAIN_LIMITS = {
  v0Min: 6,
  v0Max: 16,
  areaMinCm2: 2,
  areaMaxCm2: 10,
  massMinKg: 0.5,
  massMaxKg: 6.0,
  maxRulerHeightM: 13.0,
} as const;

export const WIND_LIMITS = {
  vMin: 3,
  vMax: 18,
  radiusMinM: 2,
  radiusMaxM: 10,
  effMinPct: 10,
  effMaxPct: 55,
} as const;

export interface FluidImpulseConfig {
  mode: FluidMode;
  // Fountain mode parameters
  v0: number; // m/s
  areaCm2: number; // cm²
  trayMassKg: number; // kg
  collisionMode: CollisionMode;
  // Wind turbine mode parameters
  windSpeed: number; // m/s
  bladeRadius: number; // m
  efficiencyPct: number; // % (10 - 55, strictly < 59.3%)
  // Shared visual toggle
  showVectors: boolean;
}

export const INITIAL_FLUID_CONFIG: FluidImpulseConfig = {
  mode: 'fountain',
  v0: 10,
  areaCm2: 4,
  trayMassKg: 2.5,
  collisionMode: 'splash',
  windSpeed: 10,
  bladeRadius: 5,
  efficiencyPct: 30,
  showVectors: true,
};

export interface FountainTelemetry {
  areaM2: number;
  massFlowRate: number; // dm/dt = ρ S v₀ (kg/s)
  hMaxM: number; // v₀² / (2g)
  hEqM: number; // Equilibrium hover height (m)
  canLift: boolean;
  trayHeightM: number; // Live height h (m)
  trayVelMs: number; // Live vertical velocity (m/s)
  v1Ms: number; // Water speed just before hitting tray (m/s)
  sectionRatio: number; // S₁ / S = v₀ / v₁
  impactForceN: number; // F_冲 = k ρ S v₀ v₁ (N)
  weightN: number; // Mg (N)
  netForceN: number; // F_冲 - Mg (N)
  kFactor: 1 | 2;
  maxForceN: number; // k ρ S v₀² at h = 0
}

export interface WindTelemetry {
  sweptAreaM2: number; // S = π R² (m²)
  massFlowRate: number; // dm/dt = ρ π R² v (kg/s)
  windPowerW: number; // P_风 = ½ ρ π R² v³ (W)
  electricPowerW: number; // P_电 = η P_风 (W)
  windPowerKW: number;
  electricPowerKW: number;
  efficiency: number; // 0.10 - 0.55
}

export interface FluidImpulseTelemetry {
  mode: FluidMode;
  fountain: FountainTelemetry;
  wind: WindTelemetry;
}

export const FOUNTAIN_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.2, 4.0, 14.2],
    target: [0.0, 2.85, 0],
  },
  {
    id: 'angle',
    label: '斜视',
    position: [7.6, 5.2, 10.4],
    target: [0.0, 2.65, 0],
  },
  {
    id: 'detail',
    label: '托板特写',
    position: [3.2, 3.3, 6.2],
    target: [0.0, 2.55, 0],
  },
];

export const WIND_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.4, 3.7, 13.4],
    target: [0.3, 3.1, 0],
  },
  {
    id: 'angle',
    label: '斜视',
    position: [-8.6, 5.4, 10.6],
    target: [0.2, 3.0, 0],
  },
  {
    id: 'detail',
    label: '叶轮特写',
    position: [-4.4, 4.1, 6.4],
    target: [-0.4, 3.7, 0],
  },
];

/**
 * Computes water impact speed v₁ at height h above nozzle:
 * v₁ = √(max(0, v₀² - 2 g h))
 */
export function computeJetSpeedAtHeight(v0: number, h: number): number {
  const sq = v0 * v0 - 2 * GRAVITY * Math.max(0, h);
  return sq > 0 ? Math.sqrt(sq) : 0;
}

/**
 * Computes fountain impact force at height h:
 * F_冲 = k ρ S v₀ v₁
 */
export function computeFountainForceAtHeight(
  v0: number,
  areaCm2: number,
  collisionMode: CollisionMode,
  h: number
): number {
  const k = collisionMode === 'rebound' ? 2 : 1;
  const areaM2 = areaCm2 * 1e-4;
  const v1 = computeJetSpeedAtHeight(v0, h);
  return k * WATER_DENSITY * areaM2 * v0 * v1;
}

/**
 * Solves steady-state equilibrium and instantaneous fountain telemetry at tray height h.
 */
export function solveFountain(
  config: Pick<FluidImpulseConfig, 'v0' | 'areaCm2' | 'trayMassKg' | 'collisionMode'>,
  trayHeightM?: number,
  trayVelMs = 0
): FountainTelemetry {
  const kFactor: 1 | 2 = config.collisionMode === 'rebound' ? 2 : 1;
  const areaM2 = config.areaCm2 * 1e-4;
  const massFlowRate = WATER_DENSITY * areaM2 * config.v0;
  const hMaxM = (config.v0 * config.v0) / (2 * GRAVITY);
  const weightN = config.trayMassKg * GRAVITY;
  const maxForceN = kFactor * massFlowRate * config.v0;

  let hEqM = 0;
  let canLift = false;
  if (weightN <= maxForceN && massFlowRate > 0) {
    canLift = true;
    const v1Eq = weightN / (kFactor * massFlowRate);
    hEqM = Math.max(0, (config.v0 * config.v0 - v1Eq * v1Eq) / (2 * GRAVITY));
  }

  const h = Math.max(0, trayHeightM ?? hEqM);
  const v1Ms = computeJetSpeedAtHeight(config.v0, h);
  const impactForceN = kFactor * massFlowRate * v1Ms;
  const sectionRatio = v1Ms > 0.25 ? Math.min(3.5, config.v0 / v1Ms) : 3.5;

  return {
    areaM2,
    massFlowRate,
    hMaxM,
    hEqM,
    canLift,
    trayHeightM: h,
    trayVelMs,
    v1Ms,
    sectionRatio,
    impactForceN,
    weightN,
    netForceN: impactForceN - weightN,
    kFactor,
    maxForceN,
  };
}

/**
 * Integrates 1D vertical tray motion under water jet impact, gravity, and gentle viscous damping:
 * M a = F_冲(h) - M g - c v_tray
 */
export function stepFountainTrayODE(
  h: number,
  v: number,
  dt: number,
  config: Pick<FluidImpulseConfig, 'v0' | 'areaCm2' | 'trayMassKg' | 'collisionMode'>
): { h: number; v: number } {
  const subSteps = 8;
  const subDt = Math.min(dt, 0.05) / subSteps;
  const mass = Math.max(0.1, config.trayMassKg);
  // Gentle underdamped coefficient so tray bounces 2-3 times and settles smoothly at h_eq
  const damping = 1.65 * mass;
  const minH = 0.0;
  const maxH = FOUNTAIN_LIMITS.maxRulerHeightM;

  let curH = h;
  let curV = v;

  for (let i = 0; i < subSteps; i++) {
    const fImpact = computeFountainForceAtHeight(
      config.v0,
      config.areaCm2,
      config.collisionMode,
      curH
    );
    const fGravity = mass * GRAVITY;
    const netF = fImpact - fGravity - damping * curV;
    const acc = netF / mass;

    curV += acc * subDt;
    curH += curV * subDt;

    if (curH <= minH) {
      curH = minH;
      if (curV < 0) {
        curV = -curV * 0.22;
        if (Math.abs(curV) < 0.06) curV = 0;
      }
    } else if (curH >= maxH) {
      curH = maxH;
      if (curV > 0) curV = 0;
    }
  }

  return { h: curH, v: curV };
}

/**
 * Solves wind turbine fluid power & electrical generation:
 * S = π R², dm/dt = ρ π R² v, P_风 = ½ ρ π R² v³, P_电 = η P_风
 */
export function solveWindTurbine(
  config: Pick<FluidImpulseConfig, 'windSpeed' | 'bladeRadius' | 'efficiencyPct'>
): WindTelemetry {
  const sweptAreaM2 = Math.PI * config.bladeRadius * config.bladeRadius;
  const massFlowRate = AIR_DENSITY * sweptAreaM2 * config.windSpeed;
  const windPowerW =
    0.5 * AIR_DENSITY * sweptAreaM2 * config.windSpeed * config.windSpeed * config.windSpeed;
  const efficiency = config.efficiencyPct / 100;
  const electricPowerW = efficiency * windPowerW;

  return {
    sweptAreaM2,
    massFlowRate,
    windPowerW,
    electricPowerW,
    windPowerKW: windPowerW / 1000,
    electricPowerKW: electricPowerW / 1000,
    efficiency,
  };
}

/**
 * Computes electrical output power in kW for a given wind speed v (used for P - v cubic curve).
 */
export function computeWindElectricPowerKW(
  v: number,
  bladeRadius: number,
  efficiencyPct: number
): number {
  const area = Math.PI * bladeRadius * bladeRadius;
  const eff = efficiencyPct / 100;
  return (0.5 * eff * AIR_DENSITY * area * v * v * v) / 1000;
}

export function solveFluidImpulse(
  config: FluidImpulseConfig,
  trayHeightM?: number,
  trayVelMs = 0
): FluidImpulseTelemetry {
  return {
    mode: config.mode,
    fountain: solveFountain(config, trayHeightM, trayVelMs),
    wind: solveWindTurbine(config),
  };
}
