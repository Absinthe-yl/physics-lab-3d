import { CameraPresetConfig } from '../../../core/types';

export type RecoilMode = 'boat' | 'balloon';

export type WalkProfile = 'uniform' | 'variable';

export type BoatCameraPresetId = 'front' | 'angle' | 'top';

export interface BoatRecoilConfig {
  mode: RecoilMode;
  personMassKg: number;
  carrierMassKg: number;
  relativeLengthM: number;
  walkProfile: WalkProfile;
  showVectors: boolean;
}

export interface DisplacementSample {
  t: number;
  s: number;
  xPerson: number;
  xCarrier: number;
  vPerson: number;
  vCarrier: number;
}

export interface BoatRecoilTelemetry {
  mode: RecoilMode;
  time: number;
  duration: number;
  /** Relative progress u in [0, 1] */
  progress: number;
  /** Relative displacement s = u * L (m) */
  sRel: number;
  /** Ground-frame displacement magnitude of person x人 (m) */
  xPersonDisp: number;
  /** Ground-frame displacement magnitude of boat/balloon x船 / x球 (m) */
  xCarrierDisp: number;
  /** Final displacement magnitudes when s = L */
  xPersonMax: number;
  xCarrierMax: number;
  /** Signed coordinates relative to fixed system CM (0) */
  personCoord: number;
  carrierCoord: number;
  personStartCoord: number;
  carrierStartCoord: number;
  /** Instantaneous signed velocities (m/s) */
  vPerson: number;
  vCarrier: number;
  /** Instantaneous momenta (kg m/s) */
  pPerson: number;
  pCarrier: number;
  pTotal: number;
  /** Product check m x人 and M x船 (kg m) */
  mxPerson: number;
  MxCarrier: number;
  /** Mass ratio M / m */
  ratioMtoM: number;
  /** Current phase label */
  phaseLabel: string;
  /** Curve samples for x - t chart */
  curveSamples: DisplacementSample[];
}

export const INITIAL_BOAT_RECOIL_CONFIG: BoatRecoilConfig = {
  mode: 'boat',
  personMassKg: 60,
  carrierMassKg: 120,
  relativeLengthM: 4.0,
  walkProfile: 'uniform',
  showVectors: true,
};

export const BOAT_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 3.0, 13.6],
    target: [0, 1.0, 0],
  },
  {
    id: 'angle',
    label: '斜视',
    position: [7.6, 5.2, 11.4],
    target: [0, 1.05, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0, 12.2, 3.4],
    target: [0, 0.9, 0],
  },
];

export const BALLOON_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 3.3, 14.2],
    target: [0, 2.55, 0],
  },
  {
    id: 'angle',
    label: '斜视',
    position: [7.8, 5.2, 11.6],
    target: [0, 2.55, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0.4, 11.8, 6.2],
    target: [0, 2.4, 0],
  },
];
