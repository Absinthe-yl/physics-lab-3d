import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type CycloidCaseId = 'zero' | 'balanced' | 'overspeed';

export type CycloidCameraPresetId = 'front' | 'oblique' | 'closeup';

export interface CycloidConfig {
  /** Initial horizontal velocity v0 along +x in m/s (0 - 2.8) */
  v0: number;
  /** Uniform electric field E along -y in V/m (0.8 - 2.4) */
  electricFieldE: number;
  /** Uniform magnetic field B along -z (into page) in T (1.4 - 2.6) */
  magneticFieldB: number;
  /** Charge-to-mass ratio q/m in C/kg (fixed 1.0 for crisp pedagogical values) */
  qOverM: number;
  /** Show velocity-matching auxiliary circle and velocity decomposition vectors */
  showDecomposition: boolean;
}

export interface CycloidSample {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  vMatch: number;
  vCircX: number;
  vCircY: number;
  vCircMag: number;
  centerX: number;
  centerY: number;
}

export interface CycloidAnalysis {
  vMatch: number;
  vCircSigned: number;
  vCircMag: number;
  omega: number;
  period: number;
  radius: number;
  duration: number;
  extremumTime: number;
  extremumX: number;
  extremumY: number;
  extremumSpeed: number;
  maxExcursionY: number;
  caseKind: 'sub' | 'balanced' | 'super';
}

export interface CycloidTelemetry {
  time: number;
  duration: number;
  playing: boolean;
  speedScale: number;
  v0: number;
  electricFieldE: number;
  magneticFieldB: number;
  vMatch: number;
  vCircMag: number;
  radius: number;
  period: number;
  currentSpeed: number;
  currentX: number;
  currentY: number;
  extremumY: number;
  extremumSpeed: number;
  caseKind: 'sub' | 'balanced' | 'super';
}

export interface CycloidLabels {
  originHandle: ProjectedPoint;
  particleSpeed: ProjectedPoint;
  auxCenter: ProjectedPoint;
  extremumPoint: ProjectedPoint;
  fieldLegend: ProjectedPoint;
}

export const INITIAL_CYCLOID_CONFIG: CycloidConfig = {
  v0: 0,
  electricFieldE: 1.8,
  magneticFieldB: 1.5,
  qOverM: 1.0,
  showDecomposition: true,
};

export const CYCLOID_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.0, 2.65, 13.2],
    target: [0.0, 2.35, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [6.8, 5.2, 10.6],
    target: [0.0, 2.85, 0],
  },
  {
    id: 'closeup',
    label: '分解特写',
    position: [-1.2, 3.1, 6.2],
    target: [-1.2, 2.75, 0],
  },
];
