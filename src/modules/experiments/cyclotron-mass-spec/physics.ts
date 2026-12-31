import {
  CYCLOTRON_PARTICLES,
  CyclotronMassSpecConfig,
  CyclotronOrbitStep,
  CyclotronTelemetry,
  MASS_SPEC_IONS,
  MASS_SPEC_SCREEN_MAX_CM,
  MassSpecIonResult,
  MassSpecTelemetry,
  ParticleSpecies,
} from './types';

export const ELEMENTARY_CHARGE = 1.602176634e-19; // C
export const PROTON_MASS = 1.67262192369e-27; // kg
export const SPEED_OF_LIGHT = 2.99792458e8; // m/s

export function getCyclotronParticle(id: string): ParticleSpecies {
  return CYCLOTRON_PARTICLES.find((p) => p.id === id) ?? CYCLOTRON_PARTICLES[0];
}

/**
 * Exact analytical solution for the cyclotron:
 * - Period T = 2*pi*m / (q*B)
 * - Radius after n gap crossings: R_n = (1/B) * sqrt(2*n*m*U / q)
 * - Max kinetic energy at rim R: Ek_max = q^2 * B^2 * R^2 / (2*m)
 *   (Strictly independent of accelerating voltage U!)
 */
export function solveCyclotron(
  config: CyclotronMassSpecConfig,
  simProgressTurns = 0
): CyclotronTelemetry {
  const particle = getCyclotronParticle(config.particleId);
  const m = particle.massNumber * PROTON_MASS;
  const q = particle.chargeNumber * ELEMENTARY_CHARGE;
  const B = config.cyclotronB;
  const U = config.cyclotronUKv * 1e3; // Volts
  const R = config.cyclotronRM;

  const periodS = (2 * Math.PI * m) / (q * B);
  const periodNs = periodS * 1e9;
  const frequencyMhz = 1 / (periodS * 1e6);

  const maxEnergyJ = (q * q * B * B * R * R) / (2 * m);
  const maxEnergyMev = maxEnergyJ / (ELEMENTARY_CHARGE * 1e6);
  const maxSpeedMs = (q * B * R) / m;
  const maxSpeedC = maxSpeedMs / SPEED_OF_LIGHT;

  // Number of gap accelerations before reaching D-box outer radius R
  const exactN = maxEnergyJ / (q * U);
  const totalAccelerations = Math.max(1, Math.min(36, Math.floor(exactN)));

  // First radius R1
  const r1 = (1 / B) * Math.sqrt((2 * m * U) / q);
  // Offset initial z0 by +0.75 * r1 so alternating semicircular centers stay centered near z = 0
  let currentZ = 0.75 * r1;

  const steps: CyclotronOrbitStep[] = [];
  for (let n = 1; n <= totalAccelerations; n++) {
    const radiusM = (1 / B) * Math.sqrt((2 * n * m * U) / q);
    const side: 'right' | 'left' = n % 2 === 1 ? 'right' : 'left';
    const startZM = currentZ;
    // With B pointing down (-Y):
    // In right D-box (moving +X initially), Lorentz force is toward -Z -> center at startZ - radius
    // In left D-box (moving -X initially), Lorentz force is toward +Z -> center at startZ + radius
    const centerZM = side === 'right' ? startZM - radiusM : startZM + radiusM;
    const endZM = side === 'right' ? startZM - 2 * radiusM : startZM + 2 * radiusM;
    const energyMev = (n * q * U) / (ELEMENTARY_CHARGE * 1e6);

    steps.push({
      n,
      radiusM,
      centerZM,
      startZM,
      endZM,
      side,
      energyMev,
    });
    currentZ = endZM;
  }

  const clampedTurn = Math.max(0, Math.min(totalAccelerations, simProgressTurns));
  const currentStepIndex = Math.min(
    steps.length - 1,
    Math.max(0, Math.floor(clampedTurn))
  );
  const extracted = simProgressTurns >= totalAccelerations;
  const activeStep = steps[currentStepIndex];

  // Electric field alternates every half-period (matches odd/even crossing)
  const phaseStep = Math.floor(clampedTurn);
  const electricDir: 1 | -1 = phaseStep % 2 === 0 ? 1 : -1;

  return {
    particle,
    periodNs,
    frequencyMhz,
    maxEnergyMev,
    maxSpeedC,
    totalAccelerations,
    currentStep: extracted ? totalAccelerations : currentStepIndex + 1,
    currentRadiusM: extracted ? R : (activeStep?.radiusM ?? 0),
    currentEnergyMev: extracted ? maxEnergyMev : (activeStep?.energyMev ?? 0),
    electricDir,
    steps,
    extracted,
  };
}

/**
 * Exact analytical solution for the mass spectrometer:
 * - Velocity selector: qE = q v B1 => v0 = E / B1
 * - Deflection chamber B2: r = m v0 / (q B2), diameter d = 2 r = 2 m v0 / (q B2)
 */
export function solveMassSpectrometer(
  config: CyclotronMassSpecConfig
): MassSpecTelemetry {
  const E = config.selectorEKvm * 1e3; // V/m
  const B1 = config.selectorB1;
  const B2 = config.deflectB2;

  const selectedVelocityMs = E / B1;
  const selectedVelocityKms = selectedVelocityMs / 1e3;

  const ions: MassSpecIonResult[] = MASS_SPEC_IONS.map((ion) => {
    const m = ion.massNumber * PROTON_MASS;
    const q = ion.chargeNumber * ELEMENTARY_CHARGE;
    const radiusM = (m * selectedVelocityMs) / (q * B2);
    const radiusCm = radiusM * 100;
    const diameterCm = radiusCm * 2;
    return {
      ion,
      radiusCm,
      diameterCm,
      inRange: diameterCm <= MASS_SPEC_SCREEN_MAX_CM,
      specificChargeRatio: ion.massNumber / ion.chargeNumber,
    };
  });

  // Inverse inference at probe cursor position d (cm):
  // d = 2 (m/q) v0 / B2 => (m/q) = d * B2 / (2 * v0)
  const dMeters = config.probePosCm / 100;
  const mqSi = (dMeters * B2) / (2 * selectedVelocityMs);
  const probeMassChargeUnit = mqSi / (PROTON_MASS / ELEMENTARY_CHARGE);

  // Check if probe is close to any ion impact spot (within 0.45 cm)
  let matchedIonSymbol: string | null = null;
  for (const res of ions) {
    if (res.inRange && Math.abs(res.diameterCm - config.probePosCm) < 0.45) {
      matchedIonSymbol = `${res.ion.symbol} ${res.ion.name}`;
      break;
    }
  }

  return {
    selectedVelocityKms,
    selectedVelocityMs,
    ions,
    probePosCm: config.probePosCm,
    probeMassChargeUnit,
    matchedIonSymbol,
  };
}
