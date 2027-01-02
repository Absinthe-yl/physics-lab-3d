import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type AtomModelType = 'rutherford' | 'thomson';

export type RutherfordPresetId = 'front' | 'oblique' | 'nucleus';

export interface RutherfordConfig {
  /** 'rutherford' = nuclear model (1/r² repulsion); 'thomson' = plum-pudding contrast (tiny deflection!) */
  atomModel: AtomModelType;
  /** Highlighted probe α-particle impact parameter b (0.04 - 2.0) */
  impactParam: number;
  /** α-particle initial kinetic energy Ek0 in MeV (3.0 - 9.0 MeV) */
  kineticEnergyMev: number;
  /** Target atomic number Z (29 Cu / 47 Ag / 79 Au) */
  targetZ: number;
  /** Show multi-beam statistical scattering fan */
  showBeamFan: boolean;
}

export interface RutherfordTrajectory {
  impactParam: number;
  scatteringDeg: number;
  closestApproachFm: number;
  minEkAtClosestMev: number;
  maxEpAtClosestMev: number;
  points: Array<{ x: number; y: number }>;
}

export interface RutherfordTelemetry {
  atomModel: AtomModelType;
  impactParam: number;
  kineticEnergyMev: number;
  targetZ: number;
  scatteringDeg: number;
  closestApproachFm: number;
  headOnMinFm: number;
  minEkAtClosestMev: number;
  maxEpAtClosestMev: number;
}

export interface RutherfordLabels {
  nucleus: ProjectedPoint;
  probeGun: ProjectedPoint;
  exitAngle: ProjectedPoint;
}

export const INITIAL_RUTHERFORD_CONFIG: RutherfordConfig = {
  atomModel: 'rutherford',
  impactParam: 0.45,
  kineticEnergyMev: 5.5,
  targetZ: 79,
  showBeamFan: true,
};

export const RUTHERFORD_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.1, 2.75, 12.9],
    target: [0.1, 2.45, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [5.8, 4.6, 8.8],
    target: [0.1, 2.3, 0],
  },
  {
    id: 'nucleus',
    label: '金核近景',
    position: [0.0, 2.45, 5.2],
    target: [0.0, 2.35, 0],
  },
];
